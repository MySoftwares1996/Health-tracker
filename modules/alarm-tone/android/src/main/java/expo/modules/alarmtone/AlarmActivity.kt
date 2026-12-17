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
    private const val DRINK_SECONDS = 60
    private val AMOUNTS = intArrayOf(250, 350, 500)
  }

  private val closer = object : BroadcastReceiver() { override fun onReceive(c: Context?, i: Intent?) { finish() } }
  private var timer: CountDownTimer? = null
  private var logged = false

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
    showChoices()
    val f = IntentFilter(ACTION_CLOSE)
    if (Build.VERSION.SDK_INT >= 33) registerReceiver(closer, f, Context.RECEIVER_NOT_EXPORTED) else registerReceiver(closer, f)
  }

  private fun showChoices() {
    val col = column()
    col.addView(label("💧", 72f, false))
    col.addView(label(intent.getStringExtra("title") ?: "Time for water", 26f, true))
    col.addView(label(intent.getStringExtra("body") ?: "", 17f, false, 0.85f))
    col.addView(label("How much will you drink?", 16f, true).also { it.setPadding(0, dp(18), 0, dp(4)) })
    val row = LinearLayout(this)
    row.orientation = LinearLayout.HORIZONTAL
    for (ml in AMOUNTS) {
      val b = button("$ml ml", "#1E9E5A", 72, 20f) { startDrinking(ml) }
      b.layoutParams = LinearLayout.LayoutParams(0, dp(72), 1f).also { it.marginStart = dp(4); it.marginEnd = dp(4); it.topMargin = dp(12) }
      row.addView(b)
    }
    col.addView(row)
    col.addView(label("You get $DRINK_SECONDS seconds to drink, then it is added to your water.", 13f, false, 0.7f).also { it.setPadding(0, dp(8), 0, dp(14)) })
    col.addView(button("Snooze ${AlarmService.SNOOZE_MIN} min", "#3A6EA5") { send(AlarmService.ACTION_SNOOZE); finish() })
    col.addView(button("Done", "#5B6770") { send(AlarmService.ACTION_DONE); finish() })
    setContentView(col)
  }

  private fun startDrinking(ml: Int) {
    send(AlarmService.ACTION_QUIET)
    val col = column()
    col.addView(label("💧", 64f, false))
    col.addView(label("Drink $ml ml", 26f, true))
    val secs = label("$DRINK_SECONDS", 88f, true)
    col.addView(secs)
    col.addView(label("seconds · sip slowly", 16f, false, 0.8f))
    fun finishDrink() {
      if (logged) return
      logged = true
      timer?.cancel()
      send(AlarmService.ACTION_DRANK, ml)
      finish()
    }
    col.addView(button("I finished", "#1E9E5A") { finishDrink() })
    col.addView(button("Cancel", "#5B6770") { logged = true; timer?.cancel(); send(AlarmService.ACTION_DONE); finish() })
    setContentView(col)
    timer = object : CountDownTimer(DRINK_SECONDS * 1000L, 1000L) {
      override fun onTick(ms: Long) { secs.text = ((ms + 999) / 1000).toString() }
      override fun onFinish() { secs.text = "0"; finishDrink() }
    }.start()
  }

  override fun onDestroy() {
    timer?.cancel()
    try { unregisterReceiver(closer) } catch (_: Exception) { }
    super.onDestroy()
  }
}
