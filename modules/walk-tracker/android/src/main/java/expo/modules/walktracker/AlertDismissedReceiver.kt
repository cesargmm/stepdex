package expo.modules.walktracker

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Turns the glyph off when the notification of a new species is swiped away. */
class AlertDismissedReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    GlyphLight.off()
  }

  companion object {
    fun intent(context: Context): PendingIntent =
      PendingIntent.getBroadcast(context, 0, Intent(context, AlertDismissedReceiver::class.java), PendingIntent.FLAG_IMMUTABLE)
  }
}
