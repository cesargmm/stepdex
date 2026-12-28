package expo.modules.walktracker

import android.Manifest
import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.location.LocationListener
import android.location.LocationManager
import android.location.LocationRequest
import android.os.BatteryManager
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import java.text.NumberFormat
import java.util.Locale

/**
 * Counts steps and brings Pokémon for as long as the user wants, app closed or not. Steps arrive in
 * batches, so the phone can sleep in between, and the location is only read while they keep arriving.
 */
class WalkService : Service(), SensorEventListener {
  private lateinit var store: WalkStore
  private val main = Handler(Looper.getMainLooper())
  /** Kept in a field: Android releases a lock that nothing refers to any more. */
  private val wakeLock by lazy {
    getSystemService(PowerManager::class.java)
      .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "stepdex:encounter")
      .apply { setReferenceCounted(false) }
  }
  private var lastBattery = -1

  /** Elapsed time at which the current location request ends by itself. */
  private var locatingUntil = 0L
  private var waitingForFix = false
  private var locationFailed = false

  /** Steps since `strollFrom`. */
  private var stroll = 0L
  private var strollFrom = 0L

  private val onLocation = LocationListener { location ->
    // In a car or on a bus the counter still picks up a few steps: those streets were not walked.
    if (location.hasSpeed() && location.speed > MAX_WALKING_SPEED) return@LocationListener
    if (location.hasAccuracy() && location.accuracy > MAX_ERROR_M) return@LocationListener
    if (waitingForFix) {
      waitingForFix = false
      // How good it is, never where it is.
      store.record("fix", "±${location.accuracy.toInt()} m")
    }
    store.addPosition(location.latitude, location.longitude)?.let(::treasure)
  }

  private val onBattery = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
      val level = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
      if (level == lastBattery) return
      lastBattery = level
      store.record("battery")
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    store = WalkStore.of(this)
    createChannels(this)
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    // Android starts it again without an intent after killing it.
    val cause = intent?.getStringExtra(EXTRA_CAUSE) ?: "system"
    if (!store.enabled || !goForeground(fromApp = cause == CAUSE_APP)) {
      stopSelf()
      return START_NOT_STICKY
    }
    if (!running) {
      val listening = listen()
      running = true
      registerReceiver(onBattery, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
      store.record("start", cause)
      if (!listening) store.record("error", "no step sensor")
    }
    if (intent?.action == ACTION_TEST) scheduleTest(intent.getLongExtra(EXTRA_DELAY, 0))
    return START_STICKY
  }

  override fun onDestroy() {
    getSystemService(SensorManager::class.java).unregisterListener(this)
    getSystemService(LocationManager::class.java).removeUpdates(onLocation)
    runCatching { unregisterReceiver(onBattery) }
    main.removeCallbacksAndMessages(null)
    GlyphLight.off()
    if (running) store.record("stop")
    running = false
    super.onDestroy()
  }

  /** Android refuses a type whose permission is missing, so only the allowed ones are asked for. */
  private fun goForeground(fromApp: Boolean): Boolean {
    if (!granted(Manifest.permission.ACTIVITY_RECOGNITION)) return false
    var types = ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH
    if (canLocate() && (fromApp || granted(Manifest.permission.ACCESS_BACKGROUND_LOCATION))) {
      types = types or ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
    }
    return try {
      ServiceCompat.startForeground(this, SERVICE_ID, serviceNotification(this), types)
      true
    } catch (error: RuntimeException) {
      store.record("error", "foreground: ${error.javaClass.simpleName} ${error.message}")
      false
    }
  }

  // --- Steps

  private fun listen(): Boolean {
    val manager = getSystemService(SensorManager::class.java)
    // The wake-up version delivers its batch with the phone asleep instead of waiting for it.
    val sensor = manager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER, true)
      ?: manager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER)
      ?: return false
    store.record("sensor", if (sensor.isWakeUpSensor) "wake-up" else "not wake-up")
    return manager.registerListener(this, sensor, SensorManager.SENSOR_DELAY_NORMAL, BATCH_US)
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

  override fun onSensorChanged(event: SensorEvent) {
    val (walked, found) = store.addReading(event.values[0].toLong())
    if (isWalk(walked)) locate()
    found.pokemon.forEach(::encounter)
    found.trainers.forEach(::challenge)
    refresh(this)
  }

  /** Whether the steps of the last minute add up to a walk: a few across a room are not worth the GPS. */
  private fun isWalk(steps: Long): Boolean {
    val now = SystemClock.elapsedRealtime()
    if (now - strollFrom > STROLL_MS) {
      strollFrom = now
      stroll = 0
    }
    stroll += steps
    return stroll >= STROLL_STEPS
  }

  // --- Location

  /**
   * Asks for positions for a few minutes, and again while steps keep coming. The request expires on
   * its own: a timer of ours would not run with the phone asleep, and the GPS would stay on.
   */
  @SuppressLint("MissingPermission")
  private fun locate() {
    val now = SystemClock.elapsedRealtime()
    if (!canLocate() || locatingUntil - now > LOCATE_MS / 3) return
    val manager = getSystemService(LocationManager::class.java)
    val provider = listOf(LocationManager.FUSED_PROVIDER, LocationManager.GPS_PROVIDER)
      .firstOrNull { manager.allProviders.contains(it) && manager.isProviderEnabled(it) } ?: return
    val request = LocationRequest.Builder(LOCATION_INTERVAL_MS)
      .setQuality(LocationRequest.QUALITY_HIGH_ACCURACY)
      .setDurationMillis(LOCATE_MS)
      .build()
    try {
      if (locatingUntil <= now) waitingForFix = true
      manager.requestLocationUpdates(provider, request, mainExecutor, onLocation)
      store.addGpsTime(now + LOCATE_MS - maxOf(now, locatingUntil))
      locatingUntil = now + LOCATE_MS
      locationFailed = false
    } catch (error: SecurityException) {
      if (!locationFailed) store.record("error", "location: ${error.message}")
      locationFailed = true
    }
  }

  // --- Encounters

  private fun encounter(met: Met) {
    val world = store.world ?: return
    store.record("encounter", "caught")
    val text = world.texts[if (met.shiny) "shiny" else if (met.isNew) "new" else "caught"].orEmpty().replace("{name}", world.nameOf(met.species))
    val level = world.texts["level"].orEmpty().replace("{level}", met.level.toString())
    notifyEncounter(
      // Several can wait in the shade, each with its own notification.
      id = ENCOUNTER_ID + (met.id.hashCode() and 0xFFFF),
      channel = if (met.isNew || met.shiny) CHANNEL_ENCOUNTERS else CHANNEL_REPEATED,
      title = text,
      text = "$level · ${met.place}",
      picture = Sprites.pokemon(this, met.species, world.spriteMode, met.shiny),
      lightsGlyph = met.isNew,
    )
    if (met.isNew) lightGlyph()
  }

  private fun challenge(trainer: Trainer) {
    val texts = store.world?.texts ?: return
    store.record("trainer")
    val levels = texts["levels"].orEmpty().replace("{low}", trainer.low.toString()).replace("{high}", trainer.high.toString())
    notifyEncounter(ENCOUNTER_ID + (trainer.id.hashCode() and 0xFFFF), CHANNEL_ENCOUNTERS, texts["trainer"].orEmpty(), "$levels · ${trainer.place}", null, lightsGlyph = false)
  }

  /** What it is stays a secret until it is picked up. */
  private fun treasure(treasure: Treasure) {
    val world = store.world ?: return
    store.record("item")
    val zone = world.zones.getOrNull(treasure.zone).orEmpty()
    val text = world.texts["itemBody"].orEmpty().replace("{place}", zone)
    notifyEncounter(ITEM_ID, CHANNEL_ENCOUNTERS, world.texts["item"].orEmpty(), text, null, lightsGlyph = false) {
      addAction(0, world.texts["collect"].orEmpty(), CollectReceiver.intent(this@WalkService))
    }
  }

  /** What a new species does, without one: to try the glyph, the vibration and the notification. */
  private fun scheduleTest(delayMs: Long) {
    stayAwake(delayMs + ALERT_MS)
    main.postDelayed({
      store.record("test")
      notifyEncounter(ENCOUNTER_ID - 1, CHANNEL_ENCOUNTERS, getString(R.string.walk_test_title), null, null, lightsGlyph = true)
      lightGlyph()
    }, delayMs)
  }

  private fun lightGlyph() {
    stayAwake(ALERT_MS)
    GlyphLight.on(this, store.glyph) { store.record("glyph", it) }
  }

  /** Lets go by itself, so nothing can leave the phone awake. */
  private fun stayAwake(ms: Long) = wakeLock.acquire(ms)

  // --- Notifications

  private fun notifyEncounter(id: Int, channel: String, title: String, text: String?, picture: Bitmap?, lightsGlyph: Boolean, more: NotificationCompat.Builder.() -> Unit = {}) = notify(
    id,
    NotificationCompat.Builder(this, channel)
      .setSmallIcon(R.drawable.walk_notification)
      .setLargeIcon(picture)
      .setContentTitle(title)
      .setContentText(text)
      .setAutoCancel(true)
      .setContentIntent(openApp(this))
      .apply { if (lightsGlyph) setDeleteIntent(AlertDismissedReceiver.intent(this@WalkService)) }
      .apply(more)
      .build(),
  )

  @SuppressLint("MissingPermission")
  private fun notify(id: Int, notification: Notification) {
    if (granted(Manifest.permission.POST_NOTIFICATIONS)) {
      NotificationManagerCompat.from(this).notify(id, notification)
    }
  }

  private fun canLocate() =
    granted(Manifest.permission.ACCESS_FINE_LOCATION) || granted(Manifest.permission.ACCESS_COARSE_LOCATION)

  private fun granted(permission: String) =
    ContextCompat.checkSelfPermission(this, permission) == PackageManager.PERMISSION_GRANTED

  companion object {
    private const val ACTION_TEST = "expo.modules.walktracker.TEST"
    private const val EXTRA_CAUSE = "cause"
    private const val EXTRA_DELAY = "delay"
    const val CAUSE_APP = "app"

    private const val SERVICE_ID = 5201
    const val ITEM_ID = 5202
    private const val ENCOUNTER_ID = 10_000
    const val CHANNEL_SERVICE = "walk-service"
    private const val CHANNEL_ENCOUNTERS = "walk-encounters"
    const val CHANNEL_REPEATED = "walk-repeated"

    /** Longest wait before the sensor hands over its steps. */
    private const val BATCH_US = 30_000_000
    private const val STROLL_MS = 60_000L
    private const val STROLL_STEPS = 25
    private const val LOCATION_INTERVAL_MS = 20_000L
    private const val LOCATE_MS = 180_000L
    /** In m/s: faster than running. */
    private const val MAX_WALKING_SPEED = 5f
    /** A position this vague could be in the next neighbourhood. */
    private const val MAX_ERROR_M = 100f
    /** Time to connect with the glyph and vibrate before the phone may sleep again. */
    private const val ALERT_MS = 10_000L

    var running = false
      private set
    private var shownSteps = -1L

    fun start(context: Context, cause: String) =
      ContextCompat.startForegroundService(context, intent(context, cause))

    fun test(context: Context, delayMs: Long) = ContextCompat.startForegroundService(
      context,
      intent(context, CAUSE_APP).setAction(ACTION_TEST).putExtra(EXTRA_DELAY, delayMs),
    )

    /** The user is looking at the app: the glyph and the encounters in the shade have done their job. */
    fun clearAlerts(context: Context) {
      GlyphLight.off()
      val manager = context.getSystemService(NotificationManager::class.java)
      manager.activeNotifications.filter { it.id != SERVICE_ID && it.id != ITEM_ID && it.notification.channelId in ENCOUNTER_CHANNELS }.forEach { manager.cancel(it.id) }
    }

    /** Puts the current figures in the widgets, if they changed. The notification is left alone: swiped away, it stays away. */
    fun refresh(context: Context, force: Boolean = false) {
      val steps = WalkStore.of(context).snapshot().stepsToday
      if (steps == shownSteps && !force) return
      shownSteps = steps
      PartnerWidget.refreshAll(context)
    }

    private val ENCOUNTER_CHANNELS = setOf(CHANNEL_ENCOUNTERS, CHANNEL_REPEATED)

    /** Android asks for one while steps are counted; only the user can switch its channel off, and then the count goes on without it. */
    private fun serviceNotification(context: Context): Notification =
      NotificationCompat.Builder(context, CHANNEL_SERVICE)
        .setSmallIcon(R.drawable.walk_notification)
        .setContentTitle(WalkStore.of(context).world?.texts?.get("walking") ?: context.getString(R.string.walk_channel_service))
        .setSilent(true)
        .setShowWhen(false)
        .setContentIntent(openApp(context))
        .build()

    /** Whether the user has switched the service's notification off. */
    fun isNoticeHidden(context: Context): Boolean =
      context.getSystemService(NotificationManager::class.java).getNotificationChannel(CHANNEL_SERVICE)?.importance == NotificationManager.IMPORTANCE_NONE

    /** Grouped only from 10,000 up, like the app's own numbers. */
    fun formatNumber(value: Long, texts: Map<String, String>?): String =
      NumberFormat.getIntegerInstance(texts?.get("locale")?.let(Locale::forLanguageTag) ?: Locale.getDefault())
        .apply { isGroupingUsed = value >= 10_000 }
        .format(value)

    /** Without a service to do it: from the button of a notification. */
    @SuppressLint("MissingPermission")
    fun say(context: Context, id: Int, title: String) {
      val manager = NotificationManagerCompat.from(context)
      if (!manager.areNotificationsEnabled()) return
      manager.notify(
        id,
        NotificationCompat.Builder(context, CHANNEL_REPEATED).setSmallIcon(R.drawable.walk_notification).setContentTitle(title).setAutoCancel(true).setContentIntent(openApp(context)).build(),
      )
    }

    fun openApp(context: Context): PendingIntent? {
      val intent = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return null
      return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    private fun intent(context: Context, cause: String) =
      Intent(context, WalkService::class.java).putExtra(EXTRA_CAUSE, cause)

    private fun createChannels(context: Context) {
      val manager = context.getSystemService(NotificationManager::class.java)
      fun add(id: String, name: Int, importance: Int, change: NotificationChannel.() -> Unit) =
        manager.createNotificationChannel(NotificationChannel(id, context.getString(name), importance).apply(change))
      add(CHANNEL_SERVICE, R.string.walk_channel_service, NotificationManager.IMPORTANCE_LOW) { setShowBadge(false) }
      add(CHANNEL_REPEATED, R.string.walk_channel_repeated, NotificationManager.IMPORTANCE_LOW) { setShowBadge(false) }
      add(CHANNEL_ENCOUNTERS, R.string.walk_channel_encounters, NotificationManager.IMPORTANCE_HIGH) {
        setSound(null, null)
        enableVibration(true)
        vibrationPattern = longArrayOf(0, 250, 120, 250, 120, 500)
      }
    }
  }
}
