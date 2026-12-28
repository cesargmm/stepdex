package expo.modules.walktracker

import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import android.os.PowerManager
import android.util.AtomicFile
import android.util.Log
import java.io.File
import java.time.LocalDate
import java.time.ZoneId
import org.json.JSONArray
import org.json.JSONObject

/**
 * The service's own memory, apart from the app's SQLite (which Kotlin never opens): the walk, the
 * game as the app last described it, the options and the log of measurements. The service, the
 * widgets and the app share one process, so there is a single copy behind one lock.
 */
class WalkStore private constructor(private val context: Context) {
  private val prefs = context.getSharedPreferences("walk", Context.MODE_PRIVATE)
  private val stateFile = AtomicFile(File(context.filesDir, "walk-state.json"))
  private val worldFile = AtomicFile(File(context.filesDir, "walk-world.json"))
  private val rosterFile = AtomicFile(File(context.filesDir, "roster.json"))
  private val giftsFile = AtomicFile(File(context.filesDir, "gifts.json"))
  private val log = File(context.filesDir, "walk-log.jsonl")

  @Volatile
  var world: World? = read(worldFile)?.let { text -> runCatching { World.parse(text) }.onFailure { Log.w(TAG, "world", it) }.getOrNull() }
    private set
  private var state: WalkState =
    read(stateFile)?.let { text -> runCatching { WalkState.parse(JSONObject(text)) }.onFailure { Log.w(TAG, "state", it) }.getOrNull() }
      ?: emptyState()

  /** Whether the user wants steps counted, so it resumes after a restart. */
  var enabled: Boolean
    get() = prefs.getBoolean("enabled", false)
    set(value) = prefs.edit().putBoolean("enabled", value).apply()

  var glyph: String
    get() = prefs.getString("glyph", null) ?: "B"
    set(value) = prefs.edit().putString("glyph", value).apply()

  /** What the service, the widgets and the app show. */
  class Snapshot(
    val stepsToday: Long,
    val zone: String?,
    val terrain: Int?,
    val cell: Cell?,
    val pendingSteps: Long,
    val pendingEncounters: Int,
    val partner: Partner?,
    val partnerExp: Long,
    val world: World?,
    /** Items seen and not picked up yet. */
    val treasures: List<Treasure>,
  )

  @Synchronized
  fun snapshot(): Snapshot {
    val world = world
    val place = state.cell?.let { world?.cells?.get(it) }
    return Snapshot(
      stepsToday = if (state.day == today()) state.today else 0,
      zone = place?.let { world?.zones?.getOrNull(it.zone) },
      terrain = place?.terrain,
      cell = if (place == null) null else state.cell,
      pendingSteps = state.pending.sumOf { it.steps },
      pendingEncounters = state.pending.sumOf { it.encounters.size + it.trainers.size + it.loot.size },
      partner = world?.partner,
      partnerExp = engine().partnerExp(),
      world = world,
      treasures = engine().treasures(System.currentTimeMillis()).filter { !it.taken },
    )
  }

  /** Saves a reading of the sensor. The first value is how many steps it brought. */
  @Synchronized
  fun addReading(sensor: Long): Pair<Long, Found> {
    val before = state.total
    val found = engine().addReading(sensor, today(), System.currentTimeMillis(), startOfToday())
    save()
    return (state.total - before) to found
  }

  @Synchronized
  fun addPosition(lat: Double, lon: Double): Treasure? {
    val treasure = engine().addPosition(lat, lon, System.currentTimeMillis())
    save()
    return treasure
  }

  @Synchronized
  fun collect(): Treasure? = engine().collect(System.currentTimeMillis())?.also { save() }

  // --- TrainDex's side (PokemonProvider)

  /** The user's Pokémon as the app last listed them, with what they have walked and TrainDex has given since. */
  @Synchronized
  fun roster(): String? {
    val roster = JSONObject(read(rosterFile) ?: return null)
    val gifts = gifts().groupBy { it.getString("pokemonId") }
    roster.getJSONArray("pokemon").map { getJSONObject(it) }.forEach { one ->
      val more = gifts[one.getString("id")].orEmpty().sumOf { it.getLong("exp") }
      val exp = if (one.getString("id") == world?.partner?.id) engine().partnerExp() else one.getLong("exp")
      one.put("exp", exp + more)
    }
    return roster.toString()
  }

  @Synchronized
  fun setRoster(json: String) = write(rosterFile, json)

  /** Keeps EXP for a Pokémon until the app adds it. The same gift twice is only one. False if there is no such Pokémon. */
  @Synchronized
  fun give(gift: JSONObject): Boolean {
    val (id, pokemonId, exp) = Triple(gift.getString("id"), gift.getString("pokemonId"), gift.getLong("exp"))
    val known = JSONObject(read(rosterFile) ?: return false).getJSONArray("pokemon").map { getJSONObject(it).getString("id") }
    if (exp < 0 || pokemonId !in known) return false
    val gifts = gifts()
    if (gifts.none { it.getString("id") == id } && id !in givenIds()) {
      saveGifts(gifts + JSONObject().put("id", id).put("pokemonId", pokemonId).put("exp", exp))
    }
    return true
  }

  @Synchronized
  fun takeGifts(): String = JSONArray(gifts()).toString()

  @Synchronized
  fun confirmGifts(ids: List<String>) {
    prefs.edit().putString("given", JSONArray((givenIds() + ids).takeLast(MAX_GIVEN)).toString()).apply()
    saveGifts(gifts().filter { it.getString("id") !in ids })
  }

  private fun gifts(): List<JSONObject> = read(giftsFile)?.let { JSONArray(it).map { i -> getJSONObject(i) } }.orEmpty()
  private fun saveGifts(gifts: List<JSONObject>) = write(giftsFile, JSONArray(gifts).toString())
  private fun givenIds(): List<String> = JSONArray(prefs.getString("given", null) ?: "[]").map { getString(it) }

  /** Counting stops: the next reading sets a new baseline, and what is in between is a gap. */
  @Synchronized
  fun pause() {
    if (state.sensor != null) state.pausedAt = System.currentTimeMillis()
    state.sensor = null
    save()
  }

  /** Today's stretches without the sensor, as from–to in milliseconds. */
  @Synchronized
  fun gaps(): List<Pair<Long, Long>> = if (state.day == today()) state.gaps.map { it.from to it.to } else emptyList()

  @Synchronized
  fun addMissed(from: Long, steps: Long) {
    engine().addMissed(from, steps, today())
    save()
  }

  @Synchronized
  fun addGpsTime(ms: Long) {
    state.gpsMs += ms
    save()
  }

  // --- The app's side

  @Synchronized
  fun setWorld(json: String) {
    val next = World.parse(json)
    val before = world
    write(worldFile, json)
    world = next
    engine().follow(before)
    save()
  }

  /** Everything the app has not confirmed yet, as a JSON array. */
  @Synchronized
  fun takeBatches(): String {
    engine().closeBatch()
    save()
    return JSONArray(state.closed.map { it.toJson() }).toString()
  }

  @Synchronized
  fun confirmBatches(ids: List<String>) {
    state.closed.removeAll { it.id in ids }
    save()
  }

  /** Forgets the game, not the options or the steps of today: before restoring a backup or starting over. */
  @Synchronized
  fun resetGame() {
    world = null
    worldFile.delete()
    rosterFile.delete()
    giftsFile.delete()
    state = emptyState().also {
      it.sensor = state.sensor
      it.day = state.day
      it.today = state.today
      it.trainersToday = state.trainersToday
      it.total = state.total
      it.gpsMs = state.gpsMs
      it.pausedAt = state.pausedAt
      it.gaps.addAll(state.gaps)
    }
    save()
  }

  // --- Log

  /** Adds a line with the state of the phone. It never holds a position, so it can be shared. */
  @Synchronized
  fun record(type: String, detail: String? = null) {
    val battery = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
    val level = battery?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
    val scale = battery?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
    val line = JSONObject()
      .put("t", System.currentTimeMillis())
      .put("type", type)
      .put("battery", if (level < 0) JSONObject.NULL else level * 100 / scale)
      .put("charging", (battery?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0) != 0)
      .put("screenOn", context.getSystemService(PowerManager::class.java).isInteractive)
      .put("steps", state.total)
      .put("gpsMs", state.gpsMs)
    if (detail != null) line.put("detail", detail)
    // It runs for months: past this size it starts over.
    if (log.length() > MAX_LOG_BYTES) log.delete()
    log.appendText("$line\n")
  }

  @Synchronized
  fun readLog(): String = if (log.exists()) log.readText() else ""

  @Synchronized
  fun clearLog() {
    log.delete()
    state.gpsMs = 0
    state.total = 0
    save()
  }

  // --- Files

  private fun engine() = WalkEngine(state, world)
  private fun emptyState() = WalkState(batch = Batch(java.util.UUID.randomUUID().toString(), world?.partner?.id, world?.cityId))
  private fun save() = write(stateFile, state.toJson().toString())

  private fun read(file: AtomicFile): String? = runCatching { String(file.readFully()) }.getOrNull()

  /** All or nothing: a crash half-way leaves the previous file. */
  private fun write(file: AtomicFile, text: String) {
    val stream = file.startWrite()
    try {
      stream.write(text.toByteArray())
      file.finishWrite(stream)
    } catch (error: java.io.IOException) {
      file.failWrite(stream)
      Log.w(TAG, "write", error)
    }
  }

  private fun today(): String = LocalDate.now().toString()
  private fun startOfToday(): Long = LocalDate.now().atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli()

  companion object {
    private const val TAG = "Stepdex"
    /** Gifts remembered so that none counts twice. The app's database remembers them all. */
    private const val MAX_GIVEN = 500
    private const val MAX_LOG_BYTES = 1_000_000L

    @Volatile
    private var shared: WalkStore? = null

    fun of(context: Context): WalkStore =
      shared ?: synchronized(this) { shared ?: WalkStore(context.applicationContext).also { shared = it } }
  }
}
