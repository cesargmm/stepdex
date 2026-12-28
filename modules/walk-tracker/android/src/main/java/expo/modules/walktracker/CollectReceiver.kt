package expo.modules.walktracker

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Picks up an item from its notification, without opening the app. */
class CollectReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val store = WalkStore.of(context)
    val world = store.world ?: return
    val item = store.collect()?.item
    val text = if (item == null) world.texts["tooFar"] else world.texts["collected"]?.replace("{item}", world.itemNames[item] ?: item)
    WalkService.say(context, WalkService.ITEM_ID, text.orEmpty())
  }

  companion object {
    fun intent(context: Context): PendingIntent =
      PendingIntent.getBroadcast(context, 1, Intent(context, CollectReceiver::class.java), PendingIntent.FLAG_IMMUTABLE)
  }
}
