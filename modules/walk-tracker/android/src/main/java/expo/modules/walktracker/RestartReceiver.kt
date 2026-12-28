package expo.modules.walktracker

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Counts again after the phone restarts or the app is updated, if it was counting before. */
class RestartReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val cause = when (intent.action) {
      Intent.ACTION_BOOT_COMPLETED -> "boot"
      Intent.ACTION_MY_PACKAGE_REPLACED -> "update"
      else -> return
    }
    val store = WalkStore.of(context)
    if (!store.enabled) return
    try {
      WalkService.start(context, cause)
    } catch (error: RuntimeException) {
      store.record("error", "$cause: ${error.javaClass.simpleName} ${error.message}")
    }
  }
}
