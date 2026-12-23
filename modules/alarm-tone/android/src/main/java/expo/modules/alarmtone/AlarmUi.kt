package expo.modules.alarmtone

import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.os.CountDownTimer
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONObject

/** The alarm screen's colours and sizes in one place. */
private object Look {
  const val BACKGROUND = "#0A2540"
  const val GOOD = "#1E9E5A"
  const val SNOOZE = "#3A6EA5"
  const val NEUTRAL = "#5B6770"
  const val ICON_SIZE = 72f
  const val TITLE_SIZE = 26f
  const val BODY_SIZE = 17f
  const val PAD = 24
}

/**
 * The alarm screen's content, used both by the full-screen activity (phone locked / screen off) and by the overlay window the
 * service draws directly on top of whatever is open (phone in use). Pick an amount: the sound stops and a drinking timer runs;
 * when it ends (or "I finished") the drink is logged. [send] takes an AlarmService action and an amount; [close] closes the screen.
 */
class AlarmUi(private val ctx: Context, private val item: JSONObject, private val send: (String, Int) -> Unit, private val close: () -> Unit) {
  val root = FrameLayout(ctx)
  private var timer: CountDownTimer? = null
  private var logged = false
  private var drinkingMl = 0

  init {
    root.setBackgroundColor(Color.parseColor(Look.BACKGROUND))
    if (item.optString("kind") == "dose") showDose() else showChoices()
  }

  private fun ui(key: String, def: String): String = item.optJSONObject("ui")?.optString(key, def)?.ifEmpty { def } ?: def
  private fun drinkSeconds() = item.optInt("drinkSec", 60).coerceIn(10, 300)
  private fun snoozeMinutes() = item.optInt("snoozeMin", 10).coerceIn(1, 120)
  private fun amounts(): List<Int> {
    val a = item.optJSONArray("amounts")
    val out = ArrayList<Int>()
    if (a != null) for (k in 0 until a.length()) { val v = a.optInt(k); if (v in 10..2000) out.add(v) }
    return if (out.isEmpty()) listOf(250, 350, 500) else out.take(4)
  }

  private fun dp(v: Int) = (v * ctx.resources.displayMetrics.density).toInt()

  private fun label(s: String, size: Float, bold: Boolean, alpha: Float = 1f): TextView {
    val t = TextView(ctx); t.text = s; t.textSize = size; t.setTextColor(Color.WHITE); t.alpha = alpha; t.gravity = Gravity.CENTER
    if (bold) t.setTypeface(null, Typeface.BOLD)
    t.setPadding(0, 0, 0, dp(10)); return t
  }

  private fun button(text: String, color: String, h: Int = 56, size: Float = 19f, onClick: () -> Unit): Button {
    val b = Button(ctx); b.text = text; b.textSize = size; b.isAllCaps = false; b.setTextColor(Color.WHITE); b.setBackgroundColor(Color.parseColor(color))
    b.contentDescription = text
    b.minimumHeight = dp(48)
    b.setOnClickListener { onClick() }
    b.layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(h)).also { it.topMargin = dp(12) }
    return b
  }

  private fun column(): LinearLayout {
    val col = LinearLayout(ctx)
    col.orientation = LinearLayout.VERTICAL
    col.gravity = Gravity.CENTER
    col.setPadding(dp(Look.PAD), dp(Look.PAD), dp(Look.PAD), dp(Look.PAD))
    return col
  }

  private fun show(v: View) {
    root.removeAllViews()
    // Scrollable, so every button stays reachable on a short screen (landscape, large text).
    val sv = android.widget.ScrollView(ctx)
    sv.isFillViewport = true
    sv.addView(v, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT))
    root.addView(sv, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
  }

  private fun showChoices() {
    val col = column()
    col.addView(label("💧", 72f, false))
    col.addView(label(item.optString("title", "Time for water"), 26f, true))
    col.addView(label(item.optString("body"), 17f, false, 0.85f))
    col.addView(label(ui("question", "How much will you drink?"), 16f, true).also { it.setPadding(0, dp(18), 0, dp(4)) })
    val row = LinearLayout(ctx)
    row.orientation = LinearLayout.HORIZONTAL
    for (ml in amounts()) {
      val b = button("$ml ml", Look.GOOD, 72, 20f) { startDrinking(ml) }
      b.layoutParams = LinearLayout.LayoutParams(0, dp(72), 1f).also { it.marginStart = dp(4); it.marginEnd = dp(4); it.topMargin = dp(12) }
      row.addView(b)
    }
    col.addView(row)
    col.addView(label(ui("hint", "You get {s} seconds to drink, then it is added to your water.").replace("{s}", drinkSeconds().toString()), 13f, false, 0.7f).also { it.setPadding(0, dp(8), 0, dp(14)) })
    col.addView(button(ui("snooze", "Snooze {n} min").replace("{n}", snoozeMinutes().toString()), Look.SNOOZE) { logged = true; send(AlarmService.ACTION_SNOOZE, 0); close() })
    col.addView(button(ui("done", "Done"), Look.NEUTRAL) { logged = true; send(AlarmService.ACTION_DONE, 0); close() })
    show(col)
  }

  /** A medicine dose: Taken / Skip / Snooze. The answer is kept by the phone until the app has saved it. */
  private fun showDose() {
    val col = column()
    col.addView(label("💊", Look.ICON_SIZE, false))
    col.addView(label(item.optString("title", "Time for your medicine"), Look.TITLE_SIZE, true))
    col.addView(label(item.optString("body"), Look.BODY_SIZE, false, 0.85f))
    col.addView(button(ui("taken", "Taken"), Look.GOOD, 64, 22f) { logged = true; send(AlarmService.ACTION_TAKEN, 0); close() })
    col.addView(button(ui("skip", "Skip"), Look.NEUTRAL) { logged = true; send(AlarmService.ACTION_SKIP, 0); close() })
    col.addView(button(ui("snooze", "Snooze {n} min").replace("{n}", snoozeMinutes().toString()), Look.SNOOZE) { logged = true; send(AlarmService.ACTION_SNOOZE, 0); close() })
    show(col)
  }

  private fun finishDrink() {
    if (logged) return
    logged = true
    timer?.cancel()
    send(AlarmService.ACTION_DRANK, drinkingMl)
    close()
  }

  private fun startDrinking(ml: Int) {
    drinkingMl = ml
    send(AlarmService.ACTION_QUIET, 0)
    val col = column()
    col.addView(label("💧", 64f, false))
    col.addView(label("${ui("drink", "Drink")} $ml ml", 26f, true))
    val secs = label(drinkSeconds().toString(), 88f, true)
    col.addView(secs)
    col.addView(label(ui("sip", "seconds · sip slowly"), 16f, false, 0.8f))
    col.addView(button(ui("finished", "I finished"), Look.GOOD) { finishDrink() })
    col.addView(button(ui("cancel", "Cancel"), Look.NEUTRAL) { logged = true; timer?.cancel(); send(AlarmService.ACTION_DONE, 0); close() })
    show(col)
    timer = object : CountDownTimer(drinkSeconds() * 1000L, 1000L) {
      override fun onTick(ms: Long) { secs.text = ((ms + 999) / 1000).toString() }
      override fun onFinish() { secs.text = "0"; finishDrink() }
    }.start()
  }

  /** Back (or the screen going away) while drinking does not drop the drink: it counts as finished. */
  fun leave(logDrink: Boolean) {
    timer?.cancel()
    if (logDrink && drinkingMl > 0 && !logged) { logged = true; send(AlarmService.ACTION_DRANK, drinkingMl) }
  }
}
