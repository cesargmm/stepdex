package expo.modules.walktracker

import java.io.File
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** The files both sides are tested against: the app's half is in __tests__/world.test.ts. */
class ContractTest {
  private fun contract(name: String) = File("../contract/$name").readText()

  /** Comparable whatever the order of the keys and the size of the numbers. */
  private fun plain(value: Any?): Any? = when (value) {
    is JSONObject -> value.keys().asSequence().associateWith { plain(value.get(it)) }
    is JSONArray -> List(value.length()) { plain(value.get(it)) }
    is Number -> value.toDouble()
    else -> value
  }

  @Test
  fun readsTheWorldTheAppWrites() {
    val world = World.parse(contract("world.json"))
    assertTrue(world.cells.isNotEmpty() && world.zones.isNotEmpty())
    assertTrue(world.cells.values.all { it.zone in world.zones.indices })
    assertEquals(world.zones.size, world.bands.size)
    assertEquals(5, world.luck.trainersPerDay)
    assertTrue(world.tables.keys.isNotEmpty() && world.tables.values.all { it.isNotEmpty() })
    assertEquals("Mudkip", world.partner?.name)
    assertEquals("Bulbasaur", world.nameOf(1))
    assertEquals(386, world.names.size)
    assertEquals(101, world.partner?.levels?.size)
    assertTrue(world.finds!!.let { it.every == 28_800_000L && it.items.all { (key, weight) -> weight > 0 && key in world.itemNames } })
    assertTrue(world.texts.getValue("new").contains("{name}"))
    assertEquals(0xFFFFFFFF.toInt(), world.colors.getValue("surface").first)
  }

  /** What is on the phone when the app is updated from the versions without battles and without items. */
  @Test
  fun readsAWorldFromBeforeBattles() {
    val old = JSONObject(contract("world.json"))
    listOf("luck", "bands", "finds").forEach(old::remove)
    old.getJSONObject("city").remove("closed")
    old.getJSONObject("partner").remove("levels")
    val world = World.parse(old.toString())
    assertEquals(0, world.luck.trainersPerDay)
    assertTrue(world.luck.pokemon > 0)
    assertEquals(null, world.finds)
  }

  @Test
  fun writesTheBatchesTheAppReads() {
    val batches = JSONArray(contract("batches.json"))
    for (i in 0 until batches.length()) {
      val batch = batches.getJSONObject(i)
      assertEquals(plain(batch), plain(Batch.parse(batch).toJson()))
    }
  }

  @Test
  fun theStateSurvivesBeingSaved() {
    val batch = Batch.parse(JSONArray(contract("batches.json")).getJSONObject(0))
    val state = WalkState(sensor = 12, day = "2026-12-21", today = 5, since = 3, trainersToday = 2, tally = mutableMapOf("0:1" to 3L), cell = Cell(-2, 4), batch = batch, pausedAt = 7, gaps = mutableListOf(Gap(1, 2, 3)), treasures = mutableListOf(Treasure("t", 4, 0, Cell(1, 2), "potion", true)))
    val saved = state.toJson()
    assertEquals(plain(saved), plain(WalkState.parse(JSONObject(saved.toString())).toJson()))
    assertEquals(null, WalkState.parse(JSONObject(WalkState(batch = batch).toJson().toString())).sensor)
  }
}
