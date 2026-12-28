package expo.modules.walktracker

import android.app.Activity
import android.os.Bundle
import android.widget.TextView

/** Why the app wants the phone's steps. Health Connect shows it from its own screens and gives no permission without it. */
class PhoneStepsReasonActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    val space = (24 * resources.displayMetrics.density).toInt()
    setTitle(R.string.walk_health_title)
    setContentView(
      TextView(this).apply {
        setText(R.string.walk_health_reason)
        textSize = 16f
        setPadding(space, space / 2, space, space)
      },
    )
  }
}
