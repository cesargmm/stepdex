package expo.modules.walktracker

import kotlin.random.Random
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

private const val DAY = "2026-12-21"
private const val LAT = 41.65
private const val LON = -0.88

/** Level n at n³, as the medium-fast species. */
private val LEVELS = (0..100).map { if (it < 2) 0L else it.toLong() * it * it }

class WalkEngineTest {
  private var ids = 0
  private val newId = { "id${ids++}" }

  private fun world(
    needs: Map<Int, Int> = mapOf(16 to 1, 19 to 1),
    caught: Set<Int> = emptySet(),
    // Something every hundred steps, unless a test asks for the real odds.
    luck: Luck = Luck(100, pokemon = 1.0, trainer = 0.0, shiny = 0.0, trainersPerDay = 5),
    partner: String = "p1",
    city: String = "c1",
    cells: Map<Cell, Place> = mapOf(Cell(0, 0) to Place(0, 0)),
    closed: Set<Cell> = emptySet(),
    finds: Finds? = null,
  ) = World(
    cityId = city, cityName = "Zaragoza", lat = LAT, lon = LON, zones = listOf("Centro"),
    cells = cells,
    tables = mapOf("0:0" to listOf(Entry(16, 5, 10.0), Entry(19, 5, 10.0))),
    needs = needs, caught = caught, finds = finds, closed = closed, bands = listOf(3 to 10), luck = luck,
    partner = Partner(partner, "Mudkip", 258, 125, levels = LEVELS),
  )

  private fun state(world: World) = WalkState(batch = Batch(newId(), world.partner?.id, world.cityId))
  private fun engine(state: WalkState, world: World, seed: Int = 1) = WalkEngine(state, world, Random(seed), newId)

  @Test
  fun firstReadingOnlySetsTheBaseline() {
    val world = world()
    val state = state(world)
    assertTrue(engine(state, world).addReading(50_000, DAY, 0).pokemon.isEmpty())
    assertEquals(50_000L, state.sensor)
    assertTrue(state.batch.isEmpty)
  }

  @Test
  fun stepsFromBeforeCountingComeFromThePhoneOnce() {
    val world = world()
    val state = state(world)
    val engine = engine(state, world)
    engine.addReading(50_000, DAY, now = 9_000, dayStart = 1_000)
    assertEquals(listOf(1_000L to 9_000L), state.gaps.map { it.from to it.to })
    engine.addReading(50_040, DAY, 9_500, 1_000)
    engine.addMissed(1_000, 1_800, DAY)
    // The phone's count arrives late: only the difference is new.
    engine.addMissed(1_000, 2_000, DAY)
    engine.addMissed(1_000, 1_900, DAY)
    assertEquals(2_040, state.today)
    assertEquals(2_040L, state.batch.steps)
    assertEquals(mapOf(DAY to 2_040L), state.batch.days)
    // Experience only: they were taken nobody knows where.
    assertEquals(0, state.since)

    state.sensor = null
    state.pausedAt = 10_000
    engine.addReading(50_300, DAY, 12_000, 1_000)
    assertEquals(10_000L to 12_000L, state.gaps.last().let { it.from to it.to })
    engine.addReading(50_310, "2026-12-22", 90_000, 80_000)
    engine.addMissed(1_000, 9_000, "2026-12-22")
    assertEquals(10, state.today)
  }

  @Test
  fun anImpossibleReadingIsIgnored() {
    val world = world()
    val state = state(world)
    val engine = engine(state, world)
    engine.addReading(Long.MIN_VALUE, DAY, 0)
    engine.addReading(100, DAY, 0)
    engine.addReading(-1, DAY, 0)
    engine.addReading(130, DAY, 0)
    assertEquals(30, state.today)
  }

  @Test
  fun stepsGoToTheirDayAndSurviveARestartOfThePhone() {
    val world = world()
    val state = state(world).apply { sensor = 1_000 }
    val engine = engine(state, world)
    engine.addReading(1_040, DAY, 0)
    engine.addReading(12, DAY, 0)
    assertEquals(52, state.today)
    engine.addReading(20, "2026-12-22", 0)
    assertEquals(8, state.today)
    assertEquals(mapOf(DAY to 52L, "2026-12-22" to 8L), state.batch.days.toMap())
    assertEquals(125L + 60, engine.partnerExp())
  }

  @Test
  fun nothingAppearsOutsideTheCity() {
    val world = world()
    val state = state(world).apply { sensor = 0 }
    val engine = engine(state, world)
    engine.addPosition(LAT + 1, LON, 0)
    assertTrue(engine.addReading(5_000, DAY, 0).pokemon.isEmpty())
    assertEquals(5_000, state.batch.steps)
    assertEquals(0, state.since)
  }

  @Test
  fun aPokemonAppearsAfterEnoughStepsInTheCity() {
    val world = world()
    val state = state(world).apply { sensor = 0 }
    val engine = engine(state, world)
    engine.addPosition(LAT, LON, 7)
    assertEquals(mapOf(Cell(0, 0) to 7L), state.batch.visited.toMap())
    assertTrue(engine.addReading(90, DAY, 0).pokemon.isEmpty())
    val met = engine.addReading(130, DAY, 0).pokemon.single()
    assertTrue(met.caught && met.isNew)
    assertEquals("Centro, Zaragoza", met.place)
    assertTrue(met.level in 5..9)
    assertEquals(30, state.since)
  }

  @Test
  fun tenThousandStepsBringBetweenEightAndFifteenOnAverage() {
    val world = world(luck = Luck(100, pokemon = 0.115, trainer = 0.0625, shiny = 0.0, trainersPerDay = 5))
    val state = state(world).apply { sensor = 0 }
    val engine = engine(state, world)
    engine.addPosition(LAT, LON, 0)
    val days = (1..400).map { engine.addReading(it * 10_000L, "day $it", 0) }
    assertEquals(11.5, days.map { it.pokemon.size }.average(), 0.6)
    assertTrue(days.count { it.pokemon.size in 8..15 } > 280)
    assertEquals(5, days.maxOf { it.trainers.size })
    assertTrue(days.map { it.trainers.size }.average() > 4)
  }

  @Test
  fun noMoreThanFiveTrainersADay() {
    val world = world(luck = Luck(100, 0.0, trainer = 1.0, shiny = 0.0, trainersPerDay = 5))
    val state = state(world).apply { sensor = 0 }
    val engine = engine(state, world)
    engine.addPosition(LAT, LON, 0)
    val first = engine.addReading(3_000, DAY, 0).trainers + engine.addReading(6_000, DAY, 0).trainers
    assertEquals(5, first.size)
    assertTrue(first.all { it.low == 3 && it.high == 10 && it.place == "Centro, Zaragoza" })
    assertEquals(5, engine.addReading(9_000, "2026-12-22", 0).trainers.size)
    assertEquals(10, state.batch.trainers.size)
  }

  @Test
  fun aNewPartnerDoesNotGetTheStepsOfTheOldOne() {
    val before = world()
    val state = state(before).apply { sensor = 0 }
    engine(state, before).addReading(500, DAY, 0)
    val after = world(partner = "p2")
    val engine = engine(state, after)
    engine.follow(before)
    engine.addReading(530, DAY, 0)
    assertEquals(listOf("p1" to 500L, "p2" to 30L), state.pending.map { it.partnerId to it.steps })
    assertEquals(125L + 30, engine.partnerExp())
  }

  @Test
  fun anotherCityStartsWithoutAPosition() {
    val before = world()
    val state = state(before)
    engine(state, before).addPosition(LAT, LON, 0)
    engine(state, world(city = "c2")).follow(before)
    assertNull(state.cell)
  }

  @Test
  fun levelsComeFromTheTableOfTheSpecies() {
    assertEquals(listOf(1, 4, 5, 15, 16, 100, 100), listOf(0L, 124L, 125L, 4_095L, 4_096L, 1_000_000L, 2_000_000L).map { WalkEngine.levelOf(it, LEVELS) })
    assertEquals(0, WalkEngine.levelProgress(125, LEVELS))
    assertEquals(50, WalkEngine.levelProgress(171, LEVELS))
    assertEquals(100, WalkEngine.levelProgress(1_000_000, LEVELS))
    // A world from before the app sent it.
    assertEquals(1, WalkEngine.levelOf(5_000, emptyList()))
    assertEquals(0, WalkEngine.levelProgress(5_000, emptyList()))
  }

  @Test
  fun everythingThatAppearsIsCaughtAndNewOnlyOnce() {
    val world = world(needs = mapOf(16 to 1), caught = setOf(19))
    val state = state(world).apply { sensor = 0 }
    val engine = engine(state, world)
    engine.addPosition(LAT, LON, 0)
    val met = (1..400).flatMap { engine.addReading(it * 100L, DAY, 0).pokemon }
    assertEquals(400, met.size)
    assertTrue(met.all { it.caught && it.item == null })
    assertEquals(listOf(16), met.filter { it.isNew }.map { it.species })
  }

  private val finds = Finds(every = 1_000, cellsPerItem = 10, items = listOf("potion" to 3.0, "revive" to 1.0))
  /** Forty hexagons in a row, all of one zone. */
  private val row = (0 until 40).associate { Cell(it, 0) to Place(0, 0) }

  /** Walks the row and gives what was come across. */
  private fun walk(engine: WalkEngine, now: Long) = row.keys.mapNotNull { cell -> center(cell).let { (lat, lon) -> engine.addPosition(lat, lon, now) } }

  /** Somewhere that falls in the cell: there is no need for its exact centre. */
  private fun center(cell: Cell): Pair<Double, Double> {
    for (step in 0..4_000) {
      val lon = LON + step * 0.00005
      for (up in -30..30) (LAT + up * 0.0001).let { lat -> if (HexGrid.cellAt(LAT, LON, lat, lon) == cell) return lat to lon }
    }
    error("$cell is too far")
  }

  @Test
  fun itemsWaitInTheSamePlacesUntilTheirTurnEnds() {
    val world = world(cells = row, finds = finds)
    val first = walk(engine(state(world), world), 5_100)
    assertEquals(4, first.size)
    // Another seed of luck, a restarted service: the places do not depend on them.
    assertEquals(first.map { it.id to it.item }, walk(engine(state(world), world, seed = 9), 5_900).map { it.id to it.item })
    assertTrue(first.map { it.cell } != walk(engine(state(world), world), 6_100).map { it.cell })
    assertTrue(walk(engine(state(world), world(cells = row)), 5_100).isEmpty())
  }

  @Test
  fun anItemIsPickedUpOnceAndOnlyFromItsPlace() {
    val world = world(cells = row, finds = finds)
    val state = state(world)
    val engine = engine(state, world)
    val seen = walk(engine, 5_100)
    val away = row.keys.first { cell -> seen.none { it.cell == cell } }
    val go = { cell: Cell -> center(cell).let { (lat, lon) -> engine.addPosition(lat, lon, 5_200) } }
    assertNull(go(away))
    assertNull(engine.collect(5_200))
    // Back again it says so once more, but not while standing there.
    assertEquals(seen[0].id, go(seen[0].cell)?.id)
    assertNull(go(seen[0].cell))
    assertEquals(seen[0].item, engine.collect(5_200)?.item)
    assertNull(engine.collect(5_200))
    assertEquals("Centro, Zaragoza", state.batch.loot.single().place)
    go(away)
    assertNull(go(seen[0].cell))
    assertEquals(3, engine.treasures(5_300).count { !it.taken })
    assertTrue(engine.treasures(6_000).isEmpty())
  }

  @Test
  fun nothingWaitsWhereNobodyCanGo() {
    val closed = row.keys.filter { it.q != 7 }.toSet()
    val world = world(cells = row, closed = closed, finds = finds)
    for (turn in 1L..20) assertEquals(listOf(Cell(7, 0)), walk(engine(state(world), world), turn * 1_000).map { it.cell })
  }

  /** The same values as __tests__/hexGrid.test.ts. */
  @Test
  fun cellsMatchTheApp() {
    val at = { lat: Double, lon: Double -> HexGrid.cellAt(LAT, LON, lat, lon) }
    assertEquals(Cell(0, 0), at(41.65, -0.88))
    assertEquals(Cell(1, 2), at(41.6541, -0.8737))
    assertEquals(Cell(-9, 5), at(41.66, -0.9))
    assertEquals(Cell(14, -15), at(41.62, -0.86))
  }
}
