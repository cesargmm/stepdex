package expo.modules.walktracker

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.appwidget.AppWidgetProviderInfo
import android.content.ComponentName
import android.content.Context
import android.content.res.ColorStateList
import android.os.Build
import android.util.Log
import android.view.View
import android.widget.RemoteViews

/**
 * The partner and today's steps; the wide one, its level too. It only reads what the step service keeps, so it is
 * right with the app closed; colours and words are the ones the app chose. A tap opens the app.
 */
abstract class PartnerWidget(private val layout: Int) : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    if (ids.isEmpty()) return
    val views = try {
      draw(context, layout)
    } catch (error: Exception) {
      // Whatever goes wrong here must not break the launcher.
      Log.w("Stepdex", "widget", error)
      RemoteViews(context.packageName, layout)
    }
    manager.updateAppWidget(ids, views)
  }

  companion object {
    private val KINDS = listOf(PartnerSmallWidget::class.java to R.layout.partner_widget_small, PartnerWideWidget::class.java to R.layout.partner_widget_wide)

    fun refreshAll(context: Context) {
      val manager = AppWidgetManager.getInstance(context) ?: return
      for ((kind, layout) in KINDS) {
        val ids = manager.getAppWidgetIds(ComponentName(context, kind))
        if (ids.isEmpty()) continue
        try {
          manager.updateAppWidget(ids, draw(context, layout))
        } catch (error: Exception) {
          Log.w("Stepdex", "widget", error)
        }
      }
    }

    /**
     * Shows the user's own partner in the launcher's list of widgets, from Android 15 on. The system
     * takes only a couple of these an hour and ignores the rest, so it is asked once per partner.
     */
    fun updatePreviews(context: Context) {
      val species = WalkStore.of(context).world?.partner?.species ?: return
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM || species == previewed) return
      previewed = species
      val manager = AppWidgetManager.getInstance(context) ?: return
      for ((kind, layout) in KINDS) {
        try {
          manager.setWidgetPreview(ComponentName(context, kind), AppWidgetProviderInfo.WIDGET_CATEGORY_HOME_SCREEN, draw(context, layout))
        } catch (error: Exception) {
          Log.w("Stepdex", "widget preview", error)
        }
      }
    }

    private var previewed: Int? = null

    private fun draw(context: Context, layout: Int): RemoteViews {
      val views = RemoteViews(context.packageName, layout)
      WalkService.openApp(context)?.let { views.setOnClickPendingIntent(android.R.id.background, it) }
      val walk = WalkStore.of(context).snapshot()
      val texts = walk.world?.texts
      val steps = WalkService.formatNumber(walk.stepsToday, texts)
      val label = texts?.get("stepsLabel") ?: context.getString(R.string.walk_widget_steps)
      views.setTextViewText(R.id.widget_steps, steps)

      val partner = walk.partner
      // The empty edge of the drawing would make it smaller than the widget allows.
      val sprite = partner?.let { Sprites.pokemon(context, it.species, walk.world?.spriteMode ?: 3, it.shiny) }?.let(Sprites::trimmed)
      views.setImageViewBitmap(R.id.widget_sprite, sprite)
      if (layout == R.layout.partner_widget_small) {
        views.setContentDescription(R.id.widget_steps, "$steps $label")
      } else {
        views.setTextViewText(R.id.widget_steps_label, label)
        views.setViewVisibility(R.id.widget_partner, if (partner == null) View.INVISIBLE else View.VISIBLE)
        if (partner != null) {
          val level = "Lv${WalkEngine.levelOf(walk.partnerExp, partner.levels)}"
          views.setTextViewText(R.id.widget_name, partner.name)
          views.setTextViewText(R.id.widget_level, level)
          views.setProgressBar(R.id.widget_exp, 100, WalkEngine.levelProgress(walk.partnerExp, partner.levels), false)
          views.setContentDescription(R.id.widget_exp, level)
        }
      }
      walk.world?.colors?.let { paint(views, it, layout) }
      return views
    }

    /** Both of the app's colours go in, so the launcher changes them with night mode on its own. */
    private fun paint(views: RemoteViews, colors: Map<String, Pair<Int, Int>>, layout: Int) {
      fun text(id: Int, name: String) = colors[name]?.let { (light, dark) -> views.setColorInt(id, "setTextColor", light, dark) }
      fun tint(id: Int, method: String, name: String) = colors[name]?.let { (light, dark) ->
        views.setColorStateList(id, method, ColorStateList.valueOf(light), ColorStateList.valueOf(dark))
      }
      tint(android.R.id.background, "setBackgroundTintList", "surface")
      text(R.id.widget_steps, "text")
      if (layout == R.layout.partner_widget_small) return
      text(R.id.widget_name, "text")
      text(R.id.widget_steps_label, "muted")
      text(R.id.widget_level, "surface")
      tint(R.id.widget_level, "setBackgroundTintList", "text")
      tint(R.id.widget_exp, "setProgressTintList", "exp")
      tint(R.id.widget_exp, "setProgressBackgroundTintList", "track")
    }
  }
}

/** 2×2. */
class PartnerSmallWidget : PartnerWidget(R.layout.partner_widget_small)

/** 4×2, or wider. */
class PartnerWideWidget : PartnerWidget(R.layout.partner_widget_wide)
