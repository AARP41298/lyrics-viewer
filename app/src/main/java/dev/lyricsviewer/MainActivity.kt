package dev.lyricsviewer

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.provider.Settings
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.Toast
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import kotlin.concurrent.thread

class MainActivity : Activity() {
    private lateinit var webView: WebView
    private lateinit var watcher: MediaWatcher
    private var pageReady = false

    /** Backup text waiting for the "save as" picker to return a location. */
    private var pendingExport: String? = null

    /** Text of the picked backup, handed to the page once via takeImport(). */
    @Volatile private var importedText: String? = null

    // Served from a real https origin so fetch() to lrclib.net works like on desktop.
    private val assetLoader by lazy {
        WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        watcher = MediaWatcher(
            this,
            onTrack = { send("onTrack", it?.toString() ?: "null") },
            onPlayback = { send("onPlayback", it.toString()) },
        )

        webView = WebView(this).apply {
            setBackgroundColor(Color.BLACK)
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            addJavascriptInterface(Bridge(), "AndroidBridge")
            webViewClient = object : WebViewClient() {
                // Links (credits) open in the browser instead of replacing the app page.
                override fun shouldOverrideUrlLoading(
                    view: WebView,
                    request: WebResourceRequest,
                ): Boolean {
                    if (request.url.host == "appassets.androidplatform.net") return false
                    runCatching { startActivity(Intent(Intent.ACTION_VIEW, request.url)) }
                    return true
                }

                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest,
                ): WebResourceResponse? {
                    var url = request.url
                    // The build gunzips *.gz assets, so the kuromoji dictionary
                    // ships as *.dat.gzip (see web/scripts/copy-assets.mjs).
                    if (url.host == "appassets.androidplatform.net" &&
                        url.path.orEmpty().endsWith(".dat.gz")
                    ) {
                        url = url.buildUpon().path(url.path + "ip").build()
                    }
                    return assetLoader.shouldInterceptRequest(url)
                }
            }
        }
        // A WebView ignores its own padding, so the insets go on a container.
        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.BLACK)
            addView(webView)
        }
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout(),
            )
            // Edge-to-edge apps aren't resized for the keyboard, so pad for it
            // ourselves; otherwise it covers the lyrics search box.
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            v.setPadding(bars.left, bars.top, bars.right, maxOf(bars.bottom, ime.bottom))
            WindowInsetsCompat.CONSUMED
        }
        setContentView(root)
        webView.loadUrl("https://appassets.androidplatform.net/assets/web/index.html")
    }

    override fun onResume() {
        super.onResume()
        // The user may have just come back from the notification-access screen.
        val ok = watcher.start()
        send("onPermission", JSONObject().put("granted", ok).toString())
    }

    override fun onDestroy() {
        watcher.stop()
        webView.destroy()
        super.onDestroy()
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        @Suppress("DEPRECATION")
        super.onActivityResult(requestCode, resultCode, data)
        val uri = data?.data.takeIf { resultCode == RESULT_OK }
        when (requestCode) {
            REQ_EXPORT -> {
                val text = pendingExport
                pendingExport = null
                if (uri == null || text == null) return send("onExportDone", fileResult(false, cancelled = true))
                thread {
                    val ok = runCatching {
                        contentResolver.openOutputStream(uri, "wt")!!.use { it.write(text.toByteArray()) }
                    }.isSuccess
                    runOnUiThread { send("onExportDone", fileResult(ok)) }
                }
            }
            REQ_IMPORT -> {
                if (uri == null) return send("onImportReady", fileResult(false, cancelled = true))
                thread {
                    val text = runCatching {
                        contentResolver.openInputStream(uri)!!.use { it.readBytes().toString(Charsets.UTF_8) }
                    }.getOrNull()
                    importedText = text
                    runOnUiThread { send("onImportReady", fileResult(text != null)) }
                }
            }
        }
    }

    private fun fileResult(ok: Boolean, cancelled: Boolean = false) =
        JSONObject().put("ok", ok).put("cancelled", cancelled).toString()

    private fun send(fn: String, json: String) {
        if (!pageReady) return
        webView.evaluateJavascript("window.__native&&window.__native.$fn($json)", null)
    }

    private inner class Bridge {
        @JavascriptInterface
        fun ready() = runOnUiThread {
            pageReady = true
            val ok = watcher.start()
            send("onPermission", JSONObject().put("granted", ok).toString())
            if (ok) watcher.resend()
        }

        @JavascriptInterface
        fun seekTo(ms: Double) = runOnUiThread { watcher.seekTo(ms.toLong()) }

        @JavascriptInterface
        fun play() = runOnUiThread { watcher.controls?.play() }

        @JavascriptInterface
        fun pause() = runOnUiThread { watcher.controls?.pause() }

        @JavascriptInterface
        fun skipNext() = runOnUiThread { watcher.controls?.skipToNext() }

        @JavascriptInterface
        fun skipPrevious() = runOnUiThread { watcher.controls?.skipToPrevious() }

        /** Android share sheet: WhatsApp, Telegram, Messages, etc. */
        @JavascriptInterface
        fun share(text: String, chooserTitle: String) = runOnUiThread {
            val send = Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"
                putExtra(Intent.EXTRA_TEXT, text)
            }
            startActivity(Intent.createChooser(send, chooserTitle))
        }

        /** System "save as" picker, so the backup can go to Drive, Downloads, etc. */
        @JavascriptInterface
        fun exportFile(text: String, fileName: String) = runOnUiThread {
            pendingExport = text
            val pick = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = "application/json"
                putExtra(Intent.EXTRA_TITLE, fileName)
            }
            @Suppress("DEPRECATION")
            startActivityForResult(pick, REQ_EXPORT)
        }

        @JavascriptInterface
        fun importFile() = runOnUiThread {
            val pick = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                // Some providers (Drive, WhatsApp) don't label .json files as JSON.
                type = "*/*"
                putExtra(
                    Intent.EXTRA_MIME_TYPES,
                    arrayOf("application/json", "text/plain", "application/octet-stream"),
                )
            }
            @Suppress("DEPRECATION")
            startActivityForResult(pick, REQ_IMPORT)
        }

        @JavascriptInterface
        fun takeImport(): String? = importedText.also { importedText = null }

        @JavascriptInterface
        fun appVersion(): String =
            packageManager.getPackageInfo(packageName, 0).versionName.orEmpty()

        @JavascriptInterface
        fun toast(text: String) = runOnUiThread {
            Toast.makeText(this@MainActivity, text, Toast.LENGTH_LONG).show()
        }

        @JavascriptInterface
        fun openPermissionSettings() = runOnUiThread {
            startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
        }
    }

    private companion object {
        const val REQ_EXPORT = 1
        const val REQ_IMPORT = 2
    }
}
