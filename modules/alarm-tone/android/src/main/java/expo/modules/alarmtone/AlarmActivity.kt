package expo.modules.alarmtone

import android.app.Activity
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import org.json.JSONObject

/** The full-screen alarm for a locked or switched-off screen (shown over the lock screen). While the phone is in use the service draws the same screen as an overlay. */
class AlarmActivity : Activity() {
  companion object { const val ACTION_CLOSE = "expo.modules.alarmtone.CLOSE_ALARM" }

  private val closer = object : BroadcastReceiver() { override fun onReceive(c: Context?, i: Intent?) { if (showing.isEmpty() || i?.getStringExtra("keep") != showing) finish() } }
  private var ui: AlarmUi? = null
  private var showing = ""             // the id of the alarm on this screen

  private fun build(i: Intent) {
    ui?.leave(false)
    val item = try { JSONObject(i.getStringExtra("item") ?: "{}") } catch (_: Exception) { JSONObject() }
    val id = item.optString("id")
    showing = id
    val u = AlarmUi(this, item, { act, ml ->
      val s = Intent(this, AlarmService::class.java).setAction(act).putExtra("for", id)
      if (ml > 0) s.putExtra("ml", ml)
      startService(s)
    }, { if (showing == id) finish() })
    ui = u
    setContentView(u.root)
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true) }
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    build(intent)
    val f = IntentFilter(ACTION_CLOSE)
    if (Build.VERSION.SDK_INT >= 33) registerReceiver(closer, f, Context.RECEIVER_NOT_EXPORTED) else registerReceiver(closer, f)
  }

  /** A newer alarm while this screen is open: show it from the start. */
  override fun onNewIntent(i: Intent) { super.onNewIntent(i); setIntent(i); build(i) }

  @Suppress("DEPRECATION")
  override fun onBackPressed() { ui?.leave(true); super.onBackPressed() }

  override fun onDestroy() {
    ui?.leave(!isChangingConfigurations)
    try { unregisterReceiver(closer) } catch (_: Exception) { }
    super.onDestroy()
  }
}
