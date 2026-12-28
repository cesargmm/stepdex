package expo.modules.walktracker

import org.json.JSONArray
import org.json.JSONObject

data class Place(val zone: Int, val terrain: Int)
data class Entry(val species: Int, val level: Int, val weight: Double)

/** Every `every` steps, how likely a Pokémon and a trainer are; and how likely a Pokémon is to be shiny. */
data class Luck(val every: Int, val pokemon: Double, val trainer: Double, val shiny: Double, val trainersPerDay: Int)
data class Partner(
  val id: String,
  val name: String,
  val species: Int,
  val exp: Long,
  val shiny: Boolean = false,
  /** EXP at which each level starts, by level: every species grows in its own way (src/domain/game/levels.ts). */
  val levels: List<Long> = emptyList(),
)

/** Items hidden on the map: how long they last, how many cells there are for each one, and what they can be. */
data class Finds(val every: Long, val cellsPerItem: Int, val items: List<Pair<String, Double>>)

/**
 * What the app last told the service about the game (src/services/walk/world.ts): enough to resolve
 * encounters and draw the widgets without the app or its database.
 */
class World(
  val cityId: String,
  val cityName: String,
  val lat: Double,
  val lon: Double,
  val zones: List<String>,
  val cells: Map<Cell, Place>,
  /** By "zone:terrain". */
  val tables: Map<String, List<Entry>>,
  /** How many more of each species the Pokédex asks for: those come more often. */
  val needs: Map<Int, Int>,
  val caught: Set<Int>,
  /** Lowest and highest level of the trainers of each zone. */
  val bands: List<Pair<Int, Int>>,
  val partner: Partner?,
  val luck: Luck,
  /** Nobody can walk there, so nothing waits there. */
  val closed: Set<Cell> = emptySet(),
  /** Null in a file from before there were any. */
  val finds: Finds? = null,
  val spriteMode: Int = 3,
  val names: List<String> = emptyList(),
  val itemNames: Map<String, String> = emptyMap(),
  val texts: Map<String, String> = emptyMap(),
  /** Light and dark, by name. */
  val colors: Map<String, Pair<Int, Int>> = emptyMap(),
) {
  /** The cells of each zone where something can wait, always in the same order. */
  val ground: Map<Int, List<Cell>> by lazy {
    cells.entries.filter { it.key !in closed }.groupBy({ it.value.zone }, { it.key }).mapValues { (_, all) -> all.sortedWith(compareBy(Cell::q, Cell::r)) }
  }

  fun nameOf(species: Int): String = names.getOrNull(species - 1) ?: "#$species"

  companion object {
    fun parse(json: String): World {
      val o = JSONObject(json)
      val city = o.getJSONObject("city")
      val flat = city.getJSONArray("cells")
      val cells = HashMap<Cell, Place>(flat.length() / 2)
      for (i in 0 until flat.length() step 4) {
        cells[Cell(flat.getInt(i), flat.getInt(i + 1))] = Place(flat.getInt(i + 2), flat.getInt(i + 3))
      }
      // A file from before battles has neither: Pokémon go on, trainers wait for the app to write it again.
      val luck = o.optJSONObject("luck")
      return World(
        cityId = city.getString("id"),
        cityName = city.getString("name"),
        lat = city.getDouble("lat"),
        lon = city.getDouble("lon"),
        zones = city.getJSONArray("zones").map { getString(it) },
        cells = cells,
        tables = o.getJSONObject("tables").entries { table, key ->
          table.getJSONArray(key).map { i -> getJSONArray(i).let { Entry(it.getInt(0), it.getInt(1), it.getDouble(2)) } }
        },
        needs = o.getJSONObject("needs").entries { needs, key -> needs.getInt(key) }.mapKeys { it.key.toInt() },
        caught = o.getJSONArray("caught").map { getInt(it) }.toSet(),
        bands = o.optJSONArray("bands")?.map { i -> getJSONArray(i).let { it.getInt(0) to it.getInt(1) } }.orEmpty(),
        partner = o.optJSONObject("partner")?.let {
          Partner(it.getString("id"), it.getString("name"), it.getInt("species"), it.getLong("exp"), it.optBoolean("shiny"), it.optJSONArray("levels")?.map { i -> getLong(i) }.orEmpty())
        },
        luck = luck?.let {
          Luck(it.getInt("every"), it.getDouble("pokemon"), it.getDouble("trainer"), it.getDouble("shiny"), it.getInt("trainersPerDay"))
        } ?: Luck(every = 100, pokemon = 0.115, trainer = 0.0, shiny = 0.0, trainersPerDay = 0),
        closed = city.optJSONArray("closed")?.let { flat -> (0 until flat.length() step 2).map { Cell(flat.getInt(it), flat.getInt(it + 1)) }.toSet() }.orEmpty(),
        finds = o.optJSONObject("finds")?.let {
          Finds(it.getLong("every"), it.getInt("cellsPerItem"), it.getJSONArray("items").map { i -> getJSONArray(i).let { one -> one.getString(0) to one.getDouble(1) } })
        },
        spriteMode = o.getInt("spriteMode"),
        names = o.getJSONArray("names").map { getString(it) },
        itemNames = o.getJSONObject("itemNames").entries { items, key -> items.getString(key) },
        texts = o.getJSONObject("texts").entries { texts, key -> texts.getString(key) },
        colors = o.getJSONObject("colors").entries { colors, key ->
          colors.getJSONArray(key).let { argb(it.getString(0)) to argb(it.getString(1)) }
        },
      )
    }
  }
}

/** "#RRGGBB", opaque. */
private fun argb(hex: String): Int = 0xFF000000.toInt() or hex.drop(1).toInt(16)

internal fun <T> JSONArray.map(read: JSONArray.(Int) -> T): List<T> = List(length()) { read(it) }

internal fun <T> JSONObject.entries(read: (JSONObject, String) -> T): Map<String, T> =
  keys().asSequence().associateWith { read(this, it) }
