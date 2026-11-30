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

class MainActivity : Activity() {
    private lateinit var webView: WebView
    private lateinit var watcher: MediaWatcher
    private var pageReady = false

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
}
