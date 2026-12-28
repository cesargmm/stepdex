package expo.modules.walktracker

import java.util.UUID
import kotlin.math.sqrt
import kotlin.random.Random

/** The rules of walking: steps, places and what appears. No Android here, so it can be tested. */
class WalkEngine(
  private val state: WalkState,
  private val world: World?,
  private val random: Random = Random.Default,
  private val newId: () -> String = { UUID.randomUUID().toString() },
) {
  /**
   * Adds a reading of the phone's step counter, taken on `day`, which began at `dayStart`; what those
   * steps brought.
   */
  fun addReading(sensor: Long, day: String, now: Long, dayStart: Long = 0): Found {
    // The counter only goes up from zero: anything else is a fault of the sensor.
    if (sensor < 0) return NOTHING
    val last = state.sensor
    val steps = when {
      // Whatever it says is from before: those steps are looked for elsewhere (addMissed).
      last == null -> 0
      // The phone restarted and the sensor began again from zero.
      sensor < last -> sensor
      else -> sensor - last
    }
    state.sensor = sensor
    if (day != state.day) {
      state.day = day
      state.today = 0
      state.trainersToday = 0
      state.gaps.clear()
    }
    if (last == null) state.gaps.add(Gap(maxOf(state.pausedAt ?: dayStart, dayStart), now))
    if (steps == 0L) return NOTHING
    state.today += steps
    state.total += steps
    state.batch.steps += steps
    state.batch.days[day] = (state.batch.days[day] ?: 0) + steps

    val world = world ?: return NOTHING
    val place = state.cell?.let { world.cells[it] } ?: return NOTHING
    val key = "${place.zone}:${place.terrain}"
    state.tally[key] = (state.tally[key] ?: 0) + steps
    state.since += steps
    val luck = world.luck
    val pokemon = mutableListOf<Met>()
    val trainers = mutableListOf<Trainer>()
    // After hours without a reading there are many draws at once, each worth the same as any other.
    while (state.since >= luck.every) {
      state.since -= luck.every
      if (random.nextDouble() < luck.pokemon) draw(now)?.let(pokemon::add)
      if (state.trainersToday < luck.trainersPerDay && random.nextDouble() < luck.trainer) trainers.add(challenge(place, now))
    }
    if (pokemon.isNotEmpty()) state.tally.clear()
    return Found(pokemon, trainers)
  }

  /**
   * The phone counted `steps` in a gap of `day`. Its count can arrive late and grow, so only what is
   * new is added. Nobody knows where they were taken: they are experience and nothing else.
   */
  fun addMissed(from: Long, steps: Long, day: String) {
    val gap = state.gaps.firstOrNull { it.from == from } ?: return
    val more = steps - gap.steps
    if (day != state.day || more <= 0) return
    gap.steps = steps
    state.today += more
    state.batch.steps += more
    state.batch.days[day] = (state.batch.days[day] ?: 0) + more
  }

  /** Adds a position: the cell it falls in has been explored. Gives the item that waits there, on entering it. */
  fun addPosition(lat: Double, lon: Double, now: Long): Treasure? {
    val world = world ?: return null
    val before = state.cell
    val cell = HexGrid.cellAt(world.lat, world.lon, lat, lon)
    val place = world.cells[cell]
    state.cell = if (place == null) null else cell
    if (place == null) return null
    state.batch.visited.putIfAbsent(cell, now)
    val known = treasures(now).firstOrNull { it.cell == cell }
    if (known != null) return known.takeIf { !it.taken && before != cell }
    return hidden(world, place.zone, now).firstOrNull { it.cell == cell }?.also(state.treasures::add)
  }

  /** The items the user has come across that are still where they were, taken or not. */
  fun treasures(now: Long): List<Treasure> {
    val finds = world?.finds ?: return emptyList()
    state.treasures.removeAll { it.turn != now / finds.every }
    return state.treasures
  }

  /** Picks up what there is in the cell of the last steps. Null if there is nothing (left). */
  fun collect(now: Long): Treasure? {
    val treasure = treasures(now).firstOrNull { it.cell == state.cell && !it.taken } ?: return null
    treasure.taken = true
    state.batch.loot.add(Loot(newId(), now, treasure.item, placeOf(treasure.zone)))
    return treasure
  }

  /** What a zone hides in this turn. Nothing is kept: the same turn always gives the same places and items. */
  private fun hidden(world: World, zone: Int, now: Long): List<Treasure> {
    val finds = world.finds ?: return emptyList()
    val ground = world.ground[zone].orEmpty()
    val turn = now / finds.every
    val seed = "${world.cityId}:$zone:$turn"
    val lots = Random(seed.hashCode())
    return ground.shuffled(lots).take(maxOf(1, ground.size / finds.cellsPerItem)).mapNotNull { cell ->
      pick(finds.items, lots) { it.second }?.let { (item) -> Treasure("$seed:${cell.q},${cell.r}", turn, zone, cell, item) }
    }
  }

  /** The app takes what is pending: the current batch is closed so that nothing is added to it meanwhile. */
  fun closeBatch() {
    if (!state.batch.isEmpty) state.closed.add(state.batch)
    state.batch = newBatch()
  }

  /** After a new world: what is walked from now on belongs to its partner and its city. */
  fun follow(before: World?) {
    if (state.batch.partnerId != world?.partner?.id || state.batch.cityId != world?.cityId) closeBatch()
    if (before?.cityId != world?.cityId) {
      state.cell = null
      state.tally.clear()
    }
  }

  fun partnerExp(): Long {
    val partner = world?.partner ?: return 0
    val exp = partner.exp + state.pending.filter { it.partnerId == partner.id }.sumOf { it.steps }
    return minOf(partner.levels.lastOrNull() ?: Long.MAX_VALUE, exp)
  }

  private fun newBatch() = Batch(newId(), world?.partner?.id, world?.cityId)

  /**
   * Everything that lives where the last steps were taken takes part. The square root keeps a short
   * walk through a park worth something against a long one along the street.
   */
  private fun draw(now: Long): Met? {
    val world = world ?: return null
    val options = state.tally.flatMap { (key, steps) ->
      world.tables[key].orEmpty().map { entry ->
        val wanted = if (needOf(entry.species) > 0) 1.0 else REPEATED
        Triple(key, entry, entry.weight * sqrt(steps.toDouble()) * wanted)
      }
    }
    val (key, entry) = pick(options) { it.third } ?: return null
    val shiny = random.nextDouble() < world.luck.shiny
    val level = minOf(MAX_LEVEL, entry.level + random.nextInt(LEVEL_SPREAD))
    val isNew = entry.species !in world.caught && pendingCatches().none { it.species == entry.species }
    val met = Met(newId(), now, entry.species, level, caught = true, isNew, placeOf(key.substringBefore(':').toInt()), item = null, shiny)
    state.batch.encounters.add(met)
    return met
  }

  /** Who it is comes out of the seed, when the app looks (src/domain/battle/trainers.ts). */
  private fun challenge(place: Place, now: Long): Trainer {
    val (low, high) = world!!.bands[place.zone]
    val trainer = Trainer(newId(), now, placeOf(place.zone), place.terrain, random.nextInt(Int.MAX_VALUE), low, high)
    state.trainersToday += 1
    state.batch.trainers.add(trainer)
    return trainer
  }

  private fun placeOf(zone: Int) = "${world!!.zones[zone]}, ${world.cityName}"

  private fun pendingCatches() = state.pending.flatMap { it.encounters }.filter { it.caught }

  private fun needOf(species: Int): Int =
    (world?.needs?.get(species) ?: 0) - pendingCatches().count { it.species == species }

  private fun <T> pick(options: List<T>, random: Random = this.random, weight: (T) -> Double): T? {
    var left = random.nextDouble() * options.sumOf(weight)
    for (option in options) {
      left -= weight(option)
      if (left < 0) return option
    }
    return options.lastOrNull()
  }

  companion object {
    private val NOTHING = Found(emptyList(), emptyList())
    const val MAX_LEVEL = 100
    /** Weight of a species the Pokédex no longer asks for. */
    private const val REPEATED = 0.05
    /** Wild levels go from an entry's own to this many above, not included. */
    private const val LEVEL_SPREAD = 5

    /** By the table of its species; 1 while the app has not said which. */
    fun levelOf(exp: Long, levels: List<Long>): Int = levels.indexOfLast { it <= exp }.coerceAtLeast(1)

    /** Towards the next level, 0–100. */
    fun levelProgress(exp: Long, levels: List<Long>): Int {
      val level = levelOf(exp, levels)
      if (level >= levels.lastIndex) return if (levels.isEmpty()) 0 else 100
      return ((exp - levels[level]).coerceAtLeast(0) * 100 / (levels[level + 1] - levels[level])).toInt()
    }
  }
}
