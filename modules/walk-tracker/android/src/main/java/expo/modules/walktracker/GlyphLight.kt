package expo.modules.walktracker

import android.content.ComponentName
import android.content.Context
import android.os.Handler
import android.os.Looper
import com.nothing.ketchum.Common
import com.nothing.ketchum.Glyph
import com.nothing.ketchum.GlyphManager

/**
 * Keeps one glyph zone (A, B or C) lit until it is told to stop. The light lasts as long as the
 * session with Nothing's service, so the session stays open meanwhile. On a phone without those
 * zones it reports so and does nothing.
 */
object GlyphLight {
  private const val CONNECT_TIMEOUT_MS = 5_000L

  private val main = Handler(Looper.getMainLooper())
  private var manager: GlyphManager? = null

  /** `report` gets one line on how it went, for the log. */
  fun on(context: Context, zone: String, report: (String) -> Unit) = main.post {
    val device = device()
    when {
      device == null -> report("no glyph on this phone")
      manager != null -> report("already on")
      else -> connect(context.applicationContext, device, zone, report)
    }
  }

  fun off() = main.post {
    val open = manager ?: return@post
    manager = null
    runCatching { open.turnOff() }
    runCatching { open.closeSession() }
    runCatching { open.unInit() }
  }

  /** The phones with A, B and C zones. */
  private fun device(): String? = try {
    when {
      Common.is23111() -> Glyph.DEVICE_23111
      Common.is23113() -> Glyph.DEVICE_23113
      Common.is24111() -> Glyph.DEVICE_24111
      else -> null
    }
  } catch (error: Throwable) {
    null
  }

  private fun connect(context: Context, device: String, zone: String, report: (String) -> Unit) {
    val opened = GlyphManager.getInstance(context)
    manager = opened
    var answered = false

    fun fail(reason: String) {
      report(reason)
      if (manager === opened) off()
    }

    val callback = object : GlyphManager.Callback {
      override fun onServiceConnected(name: ComponentName) {
        main.post {
          // Turned off before it had time to connect.
          if (answered || manager !== opened) return@post
          answered = true
          try {
            val registered = opened.register(device)
            opened.openSession()
            val builder = opened.glyphFrameBuilder
            when (zone) {
              "A" -> builder.buildChannelA()
              "C" -> builder.buildChannelC()
              else -> builder.buildChannelB()
            }
            opened.toggle(builder.build())
            report("zone $zone on, registered=$registered")
          } catch (error: Throwable) {
            fail("error: ${error.javaClass.simpleName} ${error.message}")
          }
        }
      }

      override fun onServiceDisconnected(name: ComponentName) {
        main.post { if (manager === opened) fail("disconnected") }
      }
    }

    try {
      opened.init(callback)
      main.postDelayed({ if (!answered && manager === opened) fail("no answer from the glyph service") }, CONNECT_TIMEOUT_MS)
    } catch (error: Throwable) {
      fail("error: ${error.javaClass.simpleName} ${error.message}")
    }
  }
}
