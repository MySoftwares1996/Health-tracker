package expo.modules.alarmtone

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** An alarm time came: start the ringing service (or, if Android refuses that, a loud alarm notification). */
class AlarmReceiver : BroadcastReceiver() {
  override fun onReceive(ctx: Context, intent: Intent) {
    if (intent.action != AlarmStore.ACTION_RING) return
    AlarmStore.fired(ctx, intent.getStringExtra("id") ?: "")
    var item = intent.getStringExtra("item") ?: "{}"
    try {                                                 // the words are stored once; an alarm without its own gets them here
      val o = org.json.JSONObject(item)
      if (!o.has("ui")) { o.put("ui", AlarmStore.ui(ctx)); item = o.toString() }
    } catch (_: Exception) { }
    // The goal was reached by drinks tapped on earlier alarms: no more reminders for today.
    try { if (AlarmStore.goalReached(ctx, org.json.JSONObject(item))) return } catch (_: Exception) { }
    val svc = Intent(ctx, AlarmService::class.java).setAction(AlarmService.ACTION_RING).putExtra("item", item)
    try { ctx.startForegroundService(svc) } catch (_: Exception) { AlarmService.fallbackNotify(ctx, item) }
  }
}

/** After a restart or an app update the saved alarms are booked again. */
class BootReceiver : BroadcastReceiver() {
  override fun onReceive(ctx: Context, intent: Intent) { try { AlarmStore.rebook(ctx) } catch (_: Exception) { } }
}
