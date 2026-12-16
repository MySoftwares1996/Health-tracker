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
import android.view.Gravity
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

/** The full-screen alarm: shows over the lock screen with "I drank", "Snooze 10 min" and "Done". */
class AlarmActivity : Activity() {
  companion object { const val ACTION_CLOSE = "expo.modules.alarmtone.CLOSE_ALARM" }

  private val closer = object : BroadcastReceiver() { override fun onReceive(c: Context?, i: Intent?) { finish() } }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true) }
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    val col = LinearLayout(this)
    col.orientation = LinearLayout.VERTICAL
    col.gravity = Gravity.CENTER
    col.setBackgroundColor(Color.parseColor("#0A2540"))
    col.setPadding(48, 48, 48, 48)
    fun text(s: String, size: Float, bold: Boolean): TextView {
      val t = TextView(this); t.text = s; t.textSize = size; t.setTextColor(Color.WHITE); t.gravity = Gravity.CENTER
      if (bold) t.setTypeface(null, Typeface.BOLD)
      t.setPadding(0, 0, 0, 24); return t
    }
    col.addView(text("💧", 72f, false))
    col.addView(text(intent.getStringExtra("title") ?: "Time for water", 28f, true))
    col.addView(text(intent.getStringExtra("body") ?: "", 18f, false))
    fun btn(label: String, act: String, color: String) {
      val b = Button(this); b.text = label; b.textSize = 20f; b.setTextColor(Color.WHITE); b.setBackgroundColor(Color.parseColor(color))
      val lp = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 160); lp.topMargin = 24; b.layoutParams = lp
      b.setOnClickListener { startService(Intent(this, AlarmService::class.java).setAction(act)); finish() }
      col.addView(b)
    }
    btn("I drank a glass", AlarmService.ACTION_DRANK, "#1E9E5A")
    btn("Snooze ${AlarmService.SNOOZE_MIN} min", AlarmService.ACTION_SNOOZE, "#3A6EA5")
    btn("Done", AlarmService.ACTION_DONE, "#5B6770")
    setContentView(col)
    val f = IntentFilter(ACTION_CLOSE)
    if (Build.VERSION.SDK_INT >= 33) registerReceiver(closer, f, Context.RECEIVER_NOT_EXPORTED) else registerReceiver(closer, f)
  }

  override fun onDestroy() { try { unregisterReceiver(closer) } catch (_: Exception) { }; super.onDestroy() }
}
