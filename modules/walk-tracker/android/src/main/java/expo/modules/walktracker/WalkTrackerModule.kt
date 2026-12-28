package expo.modules.walktracker

import android.Manifest
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorManager
import android.provider.Settings
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** What the app can ask of the step service. Everything it returns comes from [WalkStore]. */
class WalkTrackerModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw IllegalStateException("React context is not available")
  private val store: WalkStore
    get() = WalkStore.of(context)

  override fun definition() = ModuleDefinition {
    Name("WalkTracker")

    Function("getState") {
      val store = store
      val walk = store.snapshot()
      val sensors = context.getSystemService(SensorManager::class.java)
      mapOf(
        "running" to WalkService.running,
        "hasStepSensor" to (sensors.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) != null),
        "stepsToday" to walk.stepsToday.toDouble(),
        "zone" to walk.zone,
        "terrain" to walk.terrain,
        "cell" to walk.cell?.let { listOf(it.q, it.r) },
        "pendingSteps" to walk.pendingSteps.toDouble(),
        "pendingEncounters" to walk.pendingEncounters,
        "glyph" to store.glyph,
        "items" to walk.treasures.map {
          mapOf("id" to it.id, "q" to it.cell.q, "r" to it.cell.r, "zone" to walk.world?.zones?.getOrNull(it.zone).orEmpty(), "here" to (it.cell == walk.cell))
        },
        "noticeHidden" to WalkService.isNoticeHidden(context),
      )
    }

    Function("start") {
      val allowed = ContextCompat.checkSelfPermission(context, Manifest.permission.ACTIVITY_RECOGNITION) ==
        PackageManager.PERMISSION_GRANTED
      if (allowed) {
        store.enabled = true
        WalkService.start(context, WalkService.CAUSE_APP)
      }
      allowed
    }

    Function("isEnabled") { store.enabled }

    Function("stop") {
      store.enabled = false
      context.stopService(Intent(context, WalkService::class.java))
      store.pause()
    }

    Function("setWorld") { json: String ->
      store.setWorld(json)
      WalkService.refresh(context, force = true)
      PartnerWidget.updatePreviews(context)
    }

    Function("takeBatches") { store.takeBatches() }

    Function("confirmBatches") { ids: List<String> -> store.confirmBatches(ids) }

    Function("collect") {
      store.collect()?.item?.also { context.getSystemService(NotificationManager::class.java).cancel(WalkService.ITEM_ID) }
    }

    Function("openNoticeSettings") {
      context.startActivity(
        Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS)
          .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
          .putExtra(Settings.EXTRA_CHANNEL_ID, WalkService.CHANNEL_SERVICE)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      )
      null
    }

    Function("setRoster") { json: String -> store.setRoster(json) }

    Function("takeGifts") { store.takeGifts() }

    Function("confirmGifts") { ids: List<String> -> store.confirmGifts(ids) }

    Function("readMissedSteps") { PhoneSteps.read(context) }

    Function("resetGame") {
      store.resetGame()
      WalkService.refresh(context, force = true)
    }

    Function("clearAlerts") { WalkService.clearAlerts(context) }

    Function("setGlyph") { zone: String -> store.glyph = zone }

    Function("lightGlyph") {
      val store = store
      GlyphLight.on(context, store.glyph) { store.record("glyph", "app open: $it") }
      // Function results must be something JavaScript can hold.
      null
    }

    Function("glyphOff") {
      GlyphLight.off()
      null
    }

    Function("testEncounter") { delayMs: Int ->
      if (WalkService.running) WalkService.test(context, delayMs.toLong())
    }

    Function("readLog") { store.readLog() }

    Function("clearLog") { store.clearLog() }
  }
}
