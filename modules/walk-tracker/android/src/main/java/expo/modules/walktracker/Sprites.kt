package expo.modules.walktracker

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory

/** The sprites the app bundles, read from its resources: there is no other copy of them. */
object Sprites {
  private const val LAST_OF_GEN_1 = 151
  private const val LAST_OF_GEN_2 = 251

  /** The drawing of the chosen generation, or of the species' own when it is newer. Null in a development build. */
  @SuppressLint("DiscouragedApi")
  fun pokemon(context: Context, species: Int, mode: Int, shiny: Boolean = false): Bitmap? {
    val own = if (species <= LAST_OF_GEN_1) 1 else if (species <= LAST_OF_GEN_2) 2 else 3
    // How React Native names a bundled asset: its path, with underscores.
    // The first generation had no shiny ones: those are drawn as in the second.
    val drawing = if (shiny) "gen${maxOf(mode, own, 2)}shiny" else "gen${maxOf(mode, own)}"
    val id = context.resources.getIdentifier("assets_sprites_${drawing}_$species", "drawable", context.packageName)
    if (id == 0) return null
    return BitmapFactory.decodeResource(context.resources, id, BitmapFactory.Options().apply { inScaled = false })
  }

  /** Without the transparent edge around the drawing. */
  fun trimmed(sprite: Bitmap): Bitmap {
    val (width, height) = sprite.width to sprite.height
    val pixels = IntArray(width * height).also { sprite.getPixels(it, 0, width, 0, 0, width, height) }
    val drawn = pixels.indices.filter { pixels[it] ushr 24 != 0 }
    if (drawn.isEmpty()) return sprite
    val (left, right) = drawn.minOf { it % width } to drawn.maxOf { it % width }
    val (top, bottom) = drawn.first() / width to drawn.last() / width
    return Bitmap.createBitmap(sprite, left, top, right - left + 1, bottom - top + 1)
  }
}
