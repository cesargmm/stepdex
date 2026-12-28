package expo.modules.walktracker

import org.json.JSONArray
import org.json.JSONObject

/** A Pokémon that appeared. */
data class Met(
  val id: String,
  val at: Long,
  val species: Int,
  val level: Int,
  val caught: Boolean,
  /** The first of its species. */
  val isNew: Boolean,
  val place: String,
  val item: String?,
  val shiny: Boolean = false,
)

/** A trainer who wants to fight, with the levels of the zone. */
data class Trainer(val id: String, val at: Long, val place: String, val terrain: Int, val seed: Int, val low: Int, val high: Int)

/** Something picked up on the map. */
data class Loot(val id: String, val at: Long, val item: String, val place: String)

/** An item the user has come across. It is gone when its turn ends, picked up or not. */
class Treasure(val id: String, val turn: Long, val zone: Int, val cell: Cell, val item: String, var taken: Boolean = false)

/** What some steps brought. */
class Found(val pokemon: List<Met>, val trainers: List<Trainer>)

/** What happened between two visits to the app, which adds it to its database once and then discards it. */
class Batch(
  val id: String,
  val partnerId: String?,
  val cityId: String?,
  var steps: Long = 0,
  val days: MutableMap<String, Long> = linkedMapOf(),
  val visited: MutableMap<Cell, Long> = linkedMapOf(),
  val encounters: MutableList<Met> = mutableListOf(),
  val trainers: MutableList<Trainer> = mutableListOf(),
  val loot: MutableList<Loot> = mutableListOf(),
) {
  val isEmpty get() = steps == 0L && visited.isEmpty() && encounters.isEmpty() && trainers.isEmpty() && loot.isEmpty()

  fun toJson(): JSONObject = JSONObject()
    .put("id", id)
    .put("partnerId", partnerId ?: JSONObject.NULL)
    .put("cityId", cityId ?: JSONObject.NULL)
    .put("steps", steps)
    .put("days", JSONObject(days.toMap()))
    .put("visited", JSONArray(visited.map { (cell, at) -> JSONObject().put("q", cell.q).put("r", cell.r).put("at", at) }))
    .put(
      "encounters",
      JSONArray(
        encounters.map {
          JSONObject().put("id", it.id).put("at", it.at).put("species", it.species).put("level", it.level)
            .put("caught", it.caught).put("isNew", it.isNew).put("place", it.place).put("item", it.item ?: JSONObject.NULL).put("shiny", it.shiny)
        },
      ),
    )
    .put(
      "trainers",
      JSONArray(
        trainers.map {
          JSONObject().put("id", it.id).put("at", it.at).put("place", it.place).put("terrain", it.terrain)
            .put("seed", it.seed).put("low", it.low).put("high", it.high)
        },
      ),
    )
    .put("loot", JSONArray(loot.map { JSONObject().put("id", it.id).put("at", it.at).put("item", it.item).put("place", it.place) }))

  companion object {
    fun parse(o: JSONObject) = Batch(
      id = o.getString("id"),
      partnerId = o.textOrNull("partnerId"),
      cityId = o.textOrNull("cityId"),
      steps = o.getLong("steps"),
      days = o.getJSONObject("days").entries { days, day -> days.getLong(day) }.toMutableMap(),
      visited = o.getJSONArray("visited").map { i -> getJSONObject(i).let { Cell(it.getInt("q"), it.getInt("r")) to it.getLong("at") } }
        .toMap(linkedMapOf()),
      encounters = o.getJSONArray("encounters").map { i ->
        getJSONObject(i).let {
          Met(
            it.getString("id"), it.getLong("at"), it.getInt("species"), it.getInt("level"),
            it.getBoolean("caught"), it.getBoolean("isNew"), it.getString("place"), it.textOrNull("item"),
            it.optBoolean("shiny"),
          )
        }
      }.toMutableList(),
      // There were none in the first versions of this file.
      trainers = o.optJSONArray("trainers")?.map { i ->
        getJSONObject(i).let {
          Trainer(it.getString("id"), it.getLong("at"), it.getString("place"), it.getInt("terrain"), it.getInt("seed"), it.getInt("low"), it.getInt("high"))
        }
      }.orEmpty().toMutableList(),
      loot = o.optJSONArray("loot")?.map { i ->
        getJSONObject(i).let { Loot(it.getString("id"), it.getLong("at"), it.getString("item"), it.getString("place")) }
      }.orEmpty().toMutableList(),
    )
  }
}

/** A stretch of today without the sensor, and how many of its steps the phone's own count has given so far. */
class Gap(val from: Long, val to: Long, var steps: Long = 0)

/** Everything the service remembers between steps. */
class WalkState(
  /** The sensor's own figure, counted since the phone started; null before the first reading. */
  var sensor: Long? = null,
  var day: String = "",
  var today: Long = 0,
  /** Since the measurements were last cleared. */
  var total: Long = 0,
  var gpsMs: Long = 0,
  /** Steps in the city since the last draw. */
  var since: Long = 0,
  var trainersToday: Int = 0,
  /** Steps since the last Pokémon by "zone:terrain": where the next Pokémon will come from. */
  val tally: MutableMap<String, Long> = linkedMapOf(),
  /** The last cell of the city walked on; null outside it. */
  var cell: Cell? = null,
  var batch: Batch,
  val closed: MutableList<Batch> = mutableListOf(),
  /** When counting was last stopped; null if it never was. */
  var pausedAt: Long? = null,
  /** Of today only. */
  val gaps: MutableList<Gap> = mutableListOf(),
  /** Of the current turn, taken or not. */
  val treasures: MutableList<Treasure> = mutableListOf(),
) {
  /** Not yet in the app's database. */
  val pending: List<Batch> get() = closed + batch

  fun toJson(): JSONObject = JSONObject()
    .put("sensor", sensor ?: JSONObject.NULL)
    .put("day", day)
    .put("today", today)
    .put("total", total)
    .put("gpsMs", gpsMs)
    .put("since", since)
    .put("trainersToday", trainersToday)
    .put("tally", JSONObject(tally.toMap()))
    .put("cell", cell?.let { JSONArray(listOf(it.q, it.r)) } ?: JSONObject.NULL)
    .put("batch", batch.toJson())
    .put("closed", JSONArray(closed.map { it.toJson() }))
    .put("pausedAt", pausedAt ?: JSONObject.NULL)
    .put("gaps", JSONArray(gaps.map { JSONObject().put("from", it.from).put("to", it.to).put("steps", it.steps) }))
    .put(
      "treasures",
      JSONArray(
        treasures.map {
          JSONObject().put("id", it.id).put("turn", it.turn).put("zone", it.zone).put("q", it.cell.q).put("r", it.cell.r).put("item", it.item).put("taken", it.taken)
        },
      ),
    )

  companion object {
    fun parse(o: JSONObject) = WalkState(
      sensor = if (o.isNull("sensor")) null else o.getLong("sensor"),
      day = o.getString("day"),
      today = o.getLong("today"),
      total = o.getLong("total"),
      gpsMs = o.getLong("gpsMs"),
      since = o.getLong("since"),
      trainersToday = o.optInt("trainersToday"),
      tally = o.getJSONObject("tally").entries { tally, key -> tally.getLong(key) }.toMutableMap(),
      cell = o.optJSONArray("cell")?.let { Cell(it.getInt(0), it.getInt(1)) },
      batch = Batch.parse(o.getJSONObject("batch")),
      closed = o.getJSONArray("closed").map { Batch.parse(getJSONObject(it)) }.toMutableList(),
      // Both came later than the first version of this file.
      pausedAt = if (o.isNull("pausedAt")) null else o.getLong("pausedAt"),
      gaps = o.optJSONArray("gaps")?.map { i -> getJSONObject(i).let { Gap(it.getLong("from"), it.getLong("to"), it.getLong("steps")) } }
        .orEmpty().toMutableList(),
      treasures = o.optJSONArray("treasures")?.map { i ->
        getJSONObject(i).let {
          Treasure(it.getString("id"), it.getLong("turn"), it.getInt("zone"), Cell(it.getInt("q"), it.getInt("r")), it.getString("item"), it.getBoolean("taken"))
        }
      }.orEmpty().toMutableList(),
    )
  }
}

private fun JSONObject.textOrNull(key: String): String? = if (isNull(key)) null else getString(key)
