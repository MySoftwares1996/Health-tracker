package expo.modules.alarmtone

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** An alarm time came: start the ringing service. */
class AlarmReceiver : BroadcastReceiver() {
  override fun onReceive(ctx: Context, intent: Intent) {
    if (intent.action != AlarmStore.ACTION_RING) return
    AlarmStore.fired(ctx, intent.getStringExtra("id") ?: "")
    val svc = Intent(ctx, AlarmService::class.java).setAction(AlarmService.ACTION_RING)
    svc.putExtras(intent)
    try { ctx.startForegroundService(svc) } catch (_: Exception) { }
  }
}

/** After a restart or an app update the saved alarms are booked again. */
class BootReceiver : BroadcastReceiver() {
  override fun onReceive(ctx: Context, intent: Intent) { try { AlarmStore.rebook(ctx) } catch (_: Exception) { } }
}
