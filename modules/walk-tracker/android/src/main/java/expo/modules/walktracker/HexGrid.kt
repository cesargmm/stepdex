package expo.modules.walktracker

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.sqrt

data class Cell(val q: Int, val r: Int)

/** Which hexagon of the city a position is in. The same arithmetic as src/domain/city/hexGrid.ts. */
object HexGrid {
  private const val RADIUS_M = 150.0
  private const val METRES_PER_DEGREE = 111_320.0

  fun cellAt(originLat: Double, originLon: Double, lat: Double, lon: Double): Cell {
    val x = (lon - originLon) * METRES_PER_DEGREE * cos(originLat * PI / 180)
    val y = (lat - originLat) * METRES_PER_DEGREE
    val q = ((sqrt(3.0) / 3) * x - y / 3) / RADIUS_M
    val r = ((2.0 / 3) * y) / RADIUS_M
    val s = -q - r
    var rq = round(q)
    var rr = round(r)
    val rs = round(s)
    val dq = abs(rq - q)
    val dr = abs(rr - r)
    val ds = abs(rs - s)
    if (dq > dr && dq > ds) rq = -rr - rs else if (dr > ds) rr = -rq - rs
    return Cell(rq.toInt(), rr.toInt())
  }

  /** Halves go up, as in JavaScript. */
  private fun round(value: Double) = floor(value + 0.5)
}
