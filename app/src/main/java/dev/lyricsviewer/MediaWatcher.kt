package dev.lyricsviewer

import android.content.Context
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import org.json.JSONObject

/**
 * Follows the YouTube Music media session (or, failing that, whichever app
 * is playing) and reports track + playback changes as JSON.
 *
 * Position is never polled: PlaybackState carries a position sampled at
 * lastPositionUpdateTime plus a speed, so the current time is extrapolated.
 */
class MediaWatcher(
    private val context: Context,
    private val onTrack: (JSONObject?) -> Unit,
    private val onPlayback: (JSONObject) -> Unit,
) {
    companion object {
        const val YT_MUSIC = "com.google.android.apps.youtube.music"
    }

    private val main = Handler(Looper.getMainLooper())
    private val manager = context.getSystemService(MediaSessionManager::class.java)
    private var controller: MediaController? = null
    private var running = false

    var lastTrack: JSONObject? = null
        private set

    private val sessionsListener =
        MediaSessionManager.OnActiveSessionsChangedListener { list -> pick(list.orEmpty()) }

    private val callback = object : MediaController.Callback() {
        override fun onMetadataChanged(metadata: MediaMetadata?) = emitTrack()
        override fun onPlaybackStateChanged(state: PlaybackState?) {
            emitPlayback()
            // Another app may have started playing; re-evaluate the choice.
            refresh()
        }
        override fun onSessionDestroyed() = refresh()
    }

    /** Returns false when notification access has not been granted yet. */
    fun start(): Boolean {
        if (running) return true
        val component = LyricsNotificationListener.component(context)
        return try {
            manager.addOnActiveSessionsChangedListener(sessionsListener, component, main)
            running = true
            refresh()
            true
        } catch (_: SecurityException) {
            false
        }
    }

    fun stop() {
        if (!running) return
        manager.removeOnActiveSessionsChangedListener(sessionsListener)
        controller?.unregisterCallback(callback)
        controller = null
        running = false
    }

    val controls: MediaController.TransportControls?
        get() = controller?.transportControls

    fun seekTo(ms: Long) {
        controls?.seekTo(ms)
    }

    /** Re-sends the current state (used when the web page finishes loading). */
    fun resend() {
        emitTrack(force = true)
        emitPlayback()
    }

    private fun refresh() {
        if (!running) return
        try {
            pick(manager.getActiveSessions(LyricsNotificationListener.component(context)))
        } catch (_: SecurityException) {
            stop()
        }
    }

    private fun pick(sessions: List<MediaController>) {
        val playing = { c: MediaController -> c.playbackState?.state == PlaybackState.STATE_PLAYING }
        val chosen =
            sessions.firstOrNull { it.packageName == YT_MUSIC && playing(it) }
                ?: sessions.firstOrNull(playing)
                ?: sessions.firstOrNull { it.packageName == YT_MUSIC }
                ?: sessions.firstOrNull()

        if (chosen?.sessionToken == controller?.sessionToken) return

        controller?.unregisterCallback(callback)
        controller = chosen
        chosen?.registerCallback(callback, main)
        emitTrack()
        emitPlayback()
    }

    private fun emitTrack(force: Boolean = false) {
        val c = controller
        val m = c?.metadata
        val json = if (c == null || m == null) null else JSONObject().apply {
            val title = m.getString(MediaMetadata.METADATA_KEY_TITLE)
                ?: m.getString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE).orEmpty()
            val artist = m.getString(MediaMetadata.METADATA_KEY_ARTIST)
                ?: m.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST)
                ?: m.getString(MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE).orEmpty()
            put("title", title)
            put("artist", artist)
            put("album", m.getString(MediaMetadata.METADATA_KEY_ALBUM) ?: JSONObject.NULL)
            put("durationMs", m.getLong(MediaMetadata.METADATA_KEY_DURATION))
            put("packageName", c.packageName)
        }

        // Metadata callbacks fire repeatedly (artwork loads etc.); only forward real changes.
        if (!force && json?.toString() == lastTrack?.toString()) return
        lastTrack = json
        onTrack(json)
    }

    private fun emitPlayback() {
        val state = controller?.playbackState
        val json = JSONObject()
        if (state == null) {
            json.put("positionMs", 0).put("speed", 0).put("playing", false)
        } else {
            val playing = state.state == PlaybackState.STATE_PLAYING
            var pos = state.position
            if (playing && state.lastPositionUpdateTime > 0) {
                pos += ((SystemClock.elapsedRealtime() - state.lastPositionUpdateTime) *
                    state.playbackSpeed).toLong()
            }
            json.put("positionMs", pos.coerceAtLeast(0))
                .put("speed", if (playing) state.playbackSpeed.toDouble() else 0.0)
                .put("playing", playing)
        }
        onPlayback(json)
    }
}
