package expo.modules.alarmtone

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import org.json.JSONArray
import org.json.JSONObject

/**
 * The water alarms: real alarm-clock alarms (AlarmManager.setAlarmClock) that wake the phone and ring full screen.
 * Each item: { id, at (ms), title, body, uri, ml, loopSec }. Ids starting with "w" are the planned water alarms (replaced as a
 * set on every booking); "snooze" and "test" are single ones. Items are kept so they can be booked again after a restart.
 */
object AlarmStore {
  const val ACTION_RING = "expo.modules.alarmtone.RING"
  private const val PREFS = "alarm_tone_store"

  private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun load(ctx: Context): JSONArray = try { JSONArray(prefs(ctx).getString("items", "[]")) } catch (_: Exception) { JSONArray() }
  private fun save(ctx: Context, arr: JSONArray) { prefs(ctx).edit().putString("items", arr.toString()).apply() }

  private fun pending(ctx: Context, o: JSONObject): PendingIntent {
    val id = o.optString("id")
    val i = Intent(ctx, AlarmReceiver::class.java).setAction(ACTION_RING)
    i.putExtra("id", id).putExtra("title", o.optString("title")).putExtra("body", o.optString("body"))
      .putExtra("uri", o.optString("uri")).putExtra("ml", o.optInt("ml", 250)).putExtra("loopSec", o.optInt("loopSec", 120))
    return PendingIntent.getBroadcast(ctx, id.hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  private fun book(ctx: Context, o: JSONObject) {
    val at = o.optLong("at")
    if (at <= System.currentTimeMillis()) return
    val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val pi = pending(ctx, o)
    val launch = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)
    val show = if (launch != null) PendingIntent.getActivity(ctx, 0, launch, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE) else null
    try { am.setAlarmClock(AlarmManager.AlarmClockInfo(at, show), pi) }
    catch (_: SecurityException) { am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi) }
  }

  private fun unbook(ctx: Context, o: JSONObject) {
    val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    am.cancel(pending(ctx, o))
  }

  /** Replaces the planned water alarms (ids starting with "w") with [items]; other alarms stay. */
  fun scheduleWater(ctx: Context, items: JSONArray) {
    val keep = JSONArray()
    val old = load(ctx)
    for (k in 0 until old.length()) {
      val o = old.getJSONObject(k)
      if (o.optString("id").startsWith("w")) unbook(ctx, o) else keep.put(o)
    }
    for (k in 0 until items.length()) { val o = items.getJSONObject(k); book(ctx, o); keep.put(o) }
    save(ctx, keep)
  }

  fun scheduleOne(ctx: Context, o: JSONObject) {
    val keep = JSONArray()
    val old = load(ctx)
    for (k in 0 until old.length()) { val x = old.getJSONObject(k); if (x.optString("id") == o.optString("id")) unbook(ctx, x) else keep.put(x) }
    book(ctx, o); keep.put(o); save(ctx, keep)
  }

  fun cancelWater(ctx: Context) = scheduleWater(ctx, JSONArray())

  /** Drops an alarm that has rung from the saved list. */
  fun fired(ctx: Context, id: String) {
    val keep = JSONArray()
    val old = load(ctx)
    for (k in 0 until old.length()) { val o = old.getJSONObject(k); if (o.optString("id") != id) keep.put(o) }
    save(ctx, keep)
  }

  fun rebook(ctx: Context) {
    val old = load(ctx)
    val keep = JSONArray()
    val now = System.currentTimeMillis()
    for (k in 0 until old.length()) { val o = old.getJSONObject(k); if (o.optLong("at") > now) { book(ctx, o); keep.put(o) } }
    save(ctx, keep)
  }

  /** "I drank" taps while the app was closed wait here until the app reads them: [{ id, at, ml }]. */
  fun queueDrink(ctx: Context, ml: Int) {
    val q = try { JSONArray(prefs(ctx).getString("queue", "[]")) } catch (_: Exception) { JSONArray() }
    val now = System.currentTimeMillis()
    q.put(JSONObject().put("id", "alarm$now").put("at", java.time.Instant.ofEpochMilli(now).toString()).put("ml", ml))
    prefs(ctx).edit().putString("queue", q.toString()).apply()
  }

  fun takeQueue(ctx: Context): String {
    val s = prefs(ctx).getString("queue", "[]") ?: "[]"
    prefs(ctx).edit().remove("queue").apply()
    return s
  }
}
