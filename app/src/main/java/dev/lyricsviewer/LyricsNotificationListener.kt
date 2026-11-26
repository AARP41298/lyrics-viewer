package dev.lyricsviewer

import android.content.ComponentName
import android.content.Context
import android.provider.Settings
import android.service.notification.NotificationListenerService

/**
 * Empty on purpose: the system only gives media sessions of other apps to
 * an app whose notification listener is enabled. See [MediaWatcher].
 */
class LyricsNotificationListener : NotificationListenerService() {
    companion object {
        fun component(context: Context) =
            ComponentName(context, LyricsNotificationListener::class.java)

        fun isEnabled(context: Context): Boolean {
            val enabled = Settings.Secure.getString(
                context.contentResolver,
                "enabled_notification_listeners",
            ) ?: return false
            val me = component(context)
            return enabled.split(':').any {
                ComponentName.unflattenFromString(it) == me
            }
        }
    }
}
