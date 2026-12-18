package expo.modules.alarmtone

import android.app.Activity
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Color
import android.graphics.Typeface
import android.os.Build
import android.os.Bundle
import android.os.CountDownTimer
import android.view.Gravity
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

/**
 * The full-screen alarm: shows over the lock screen and over other apps. Pick how much you drink (250 / 350 / 500 ml): the
 * sound stops and a 60 second drinking timer runs; when it ends (or "I finished") the drink is logged. Snooze and Done too.
 */
class AlarmActivity : Activity() {
  companion object {
    const val ACTION_CLOSE = "expo.modules.alarmtone.CLOSE_ALARM"
  }

  private val closer = object : BroadcastReceiver() { override fun onReceive(c: Context?, i: Intent?) { finish() } }
  private var timer: CountDownTimer? = null
  private var logged = false
  private var drinkingMl = 0
  private var item = org.json.JSONObject()

  private fun ui(key: String, def: String): String = item.optJSONObject("ui")?.optString(key, def)?.ifEmpty { def } ?: def
  private fun drinkSeconds() = item.optInt("drinkSec", 60).coerceIn(10, 300)
  private fun snoozeMinutes() = item.optInt("snoozeMin", 10).coerceIn(1, 120)
  private fun amounts(): List<Int> {
    val a = item.optJSONArray("amounts")
    val out = ArrayList<Int>()
    if (a != null) for (k in 0 until a.length()) { val v = a.optInt(k); if (v in 10..2000) out.add(v) }
    return if (out.isEmpty()) listOf(250, 350, 500) else out.take(4)
  }

  private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()

  private fun send(act: String, ml: Int = 0) {
    val i = Intent(this, AlarmService::class.java).setAction(act)
    if (ml > 0) i.putExtra("ml", ml)
    startService(i)
  }

  private fun label(s: String, size: Float, bold: Boolean, alpha: Float = 1f): TextView {
    val t = TextView(this); t.text = s; t.textSize = size; t.setTextColor(Color.WHITE); t.alpha = alpha; t.gravity = Gravity.CENTER
    if (bold) t.setTypeface(null, Typeface.BOLD)
    t.setPadding(0, 0, 0, dp(10)); return t
  }

  private fun button(label: String, color: String, h: Int = 56, size: Float = 19f, onClick: () -> Unit): Button {
    val b = Button(this); b.text = label; b.textSize = size; b.isAllCaps = false; b.setTextColor(Color.WHITE); b.setBackgroundColor(Color.parseColor(color))
    b.setOnClickListener { onClick() }
    b.layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(h)).also { it.topMargin = dp(12) }
    return b
  }

  private fun column(): LinearLayout {
    val col = LinearLayout(this)
    col.orientation = LinearLayout.VERTICAL
    col.gravity = Gravity.CENTER
    col.setBackgroundColor(Color.parseColor("#0A2540"))
    col.setPadding(dp(24), dp(24), dp(24), dp(24))
    return col
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true) }
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    item = try { org.json.JSONObject(intent.getStringExtra("item") ?: "{}") } catch (_: Exception) { org.json.JSONObject() }
    showChoices()
    val f = IntentFilter(ACTION_CLOSE)
    if (Build.VERSION.SDK_INT >= 33) registerReceiver(closer, f, Context.RECEIVER_NOT_EXPORTED) else registerReceiver(closer, f)
  }

  /** A newer alarm while this screen is open: show it from the start. */
  override fun onNewIntent(i: Intent) {
    super.onNewIntent(i)
    setIntent(i)
    timer?.cancel(); drinkingMl = 0; logged = false
    item = try { org.json.JSONObject(i.getStringExtra("item") ?: "{}") } catch (_: Exception) { org.json.JSONObject() }
    showChoices()
  }

  private fun showChoices() {
    val col = column()
    col.addView(label("💧", 72f, false))
    col.addView(label(item.optString("title", "Time for water"), 26f, true))
    col.addView(label(item.optString("body"), 17f, false, 0.85f))
    col.addView(label(ui("question", "How much will you drink?"), 16f, true).also { it.setPadding(0, dp(18), 0, dp(4)) })
    val row = LinearLayout(this)
    row.orientation = LinearLayout.HORIZONTAL
    for (ml in amounts()) {
      val b = button("$ml ml", "#1E9E5A", 72, 20f) { startDrinking(ml) }
      b.layoutParams = LinearLayout.LayoutParams(0, dp(72), 1f).also { it.marginStart = dp(4); it.marginEnd = dp(4); it.topMargin = dp(12) }
      row.addView(b)
    }
    col.addView(row)
    col.addView(label(ui("hint", "You get {s} seconds to drink, then it is added to your water.").replace("{s}", drinkSeconds().toString()), 13f, false, 0.7f).also { it.setPadding(0, dp(8), 0, dp(14)) })
    col.addView(button(ui("snooze", "Snooze {n} min").replace("{n}", snoozeMinutes().toString()), "#3A6EA5") { send(AlarmService.ACTION_SNOOZE); finish() })
    col.addView(button(ui("done", "Done"), "#5B6770") { send(AlarmService.ACTION_DONE); finish() })
    setContentView(col)
  }

  private fun startDrinking(ml: Int) {
    drinkingMl = ml
    send(AlarmService.ACTION_QUIET)
    val col = column()
    col.addView(label("💧", 64f, false))
    col.addView(label("${ui("drink", "Drink")} $ml ml", 26f, true))
    val secs = label(drinkSeconds().toString(), 88f, true)
    col.addView(secs)
    col.addView(label(ui("sip", "seconds · sip slowly"), 16f, false, 0.8f))
    fun finishDrink() {
      if (logged) return
      logged = true
      timer?.cancel()
      send(AlarmService.ACTION_DRANK, ml)
      finish()
    }
    col.addView(button(ui("finished", "I finished"), "#1E9E5A") { finishDrink() })
    col.addView(button(ui("cancel", "Cancel"), "#5B6770") { logged = true; timer?.cancel(); send(AlarmService.ACTION_DONE); finish() })
    setContentView(col)
    timer = object : CountDownTimer(drinkSeconds() * 1000L, 1000L) {
      override fun onTick(ms: Long) { secs.text = ((ms + 999) / 1000).toString() }
      override fun onFinish() { secs.text = "0"; finishDrink() }
    }.start()
  }

  /** While drinking, Back does not drop the drink: it counts as finished. */
  @Suppress("DEPRECATION")
  override fun onBackPressed() {
    if (drinkingMl > 0 && !logged) { logged = true; timer?.cancel(); send(AlarmService.ACTION_DRANK, drinkingMl) }
    super.onBackPressed()
  }

  override fun onDestroy() {
    if (drinkingMl > 0 && !logged && !isChangingConfigurations) { logged = true; send(AlarmService.ACTION_DRANK, drinkingMl) }
    timer?.cancel()
    try { unregisterReceiver(closer) } catch (_: Exception) { }
    super.onDestroy()
  }
}
