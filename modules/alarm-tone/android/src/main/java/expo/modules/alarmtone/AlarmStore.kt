package expo.modules.alarmtone

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * The water alarms: real alarm-clock alarms (AlarmManager.setAlarmClock) that wake the phone and ring full screen.
 * Each item: { id, at (ms), title, body, uri, ml, loopSec, volume, amounts[], drinkSec, snoozeMin, ui{labels},
 * dayKey, goalMl, baseMl, stopAtGoal }. Ids starting with "w" are the planned water alarms (replaced as a set on every booking);
 * "snooze-…" and "test" are single ones. kind "dose" (ids "m…") is a medicine dose: { med, day, time }. Items are kept so they can be booked again after a restart.
 * Every read-change-write of the saved lists runs under one lock (booking from the app and a ringing alarm run on different threads).
 */
object AlarmStore {
  const val ACTION_RING = "expo.modules.alarmtone.RING"
  private const val PREFS = "alarm_tone_store"
  private val lock = Any()

  private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  private fun loadItems(ctx: Context): JSONArray = try { JSONArray(prefs(ctx).getString("items", "[]")) } catch (_: Exception) { JSONArray() }
  private fun saveItems(ctx: Context, arr: JSONArray) { prefs(ctx).edit().putString("items", arr.toString()).apply() }

  private fun pending(ctx: Context, o: JSONObject): PendingIntent {
    val id = o.optString("id")
    val i = Intent(ctx, AlarmReceiver::class.java).setAction(ACTION_RING)
    i.putExtra("id", id).putExtra("item", o.toString())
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

  /** Replaces the planned alarms whose ids start with [prefix] ("w" water, "m" medicine doses) with [items]; other alarms stay. */
  private fun scheduleSet(ctx: Context, prefix: String, items: JSONArray) = synchronized(lock) {
    val keep = JSONArray()
    val old = loadItems(ctx)
    for (k in 0 until old.length()) {
      val o = old.getJSONObject(k)
      if (o.optString("id").startsWith(prefix)) unbook(ctx, o) else keep.put(o)
    }
    for (k in 0 until items.length()) { val o = items.getJSONObject(k); book(ctx, o); keep.put(o) }
    saveItems(ctx, keep)
  }

  fun scheduleWater(ctx: Context, items: JSONArray) = scheduleSet(ctx, "w", items)
  fun scheduleDoses(ctx: Context, items: JSONArray) = scheduleSet(ctx, "m", items)

  fun scheduleOne(ctx: Context, o: JSONObject) = synchronized(lock) {
    val keep = JSONArray()
    val old = loadItems(ctx)
    for (k in 0 until old.length()) { val x = old.getJSONObject(k); if (x.optString("id") == o.optString("id")) unbook(ctx, x) else keep.put(x) }
    book(ctx, o); keep.put(o); saveItems(ctx, keep)
  }

  /** Removes one booked alarm (a snoozed dose that was marked in the app meanwhile). */
  fun cancelOne(ctx: Context, id: String) = synchronized(lock) {
    val keep = JSONArray()
    val old = loadItems(ctx)
    for (k in 0 until old.length()) { val o = old.getJSONObject(k); if (o.optString("id") == id) unbook(ctx, o) else keep.put(o) }
    saveItems(ctx, keep)
  }

  /** The id a snooze is booked under: one for water, and one for each medicine dose, so snoozing two medicines keeps both. */
  fun snoozeId(item: JSONObject): String =
    if (item.optString("kind") == "dose") "snooze-${item.optString("med")}-${item.optString("day")}-${item.optString("time")}" else "snooze-water"

  /** Doses that will ring again after a Snooze: [{ id, med, day, time, at }]. */
  fun snoozedDoses(ctx: Context): String = synchronized(lock) {
    val out = JSONArray()
    val all = loadItems(ctx)
    val now = System.currentTimeMillis()
    for (k in 0 until all.length()) {
      val o = all.getJSONObject(k)
      if (o.optString("id").startsWith("snooze-") && o.optString("kind") == "dose" && o.optLong("at") > now)
        out.put(JSONObject().put("id", o.optString("id")).put("med", o.optString("med")).put("day", o.optString("day")).put("time", o.optString("time")).put("at", o.optLong("at")))
    }
    return out.toString()
  }

  fun cancelWater(ctx: Context) = scheduleWater(ctx, JSONArray())
  fun cancelDoses(ctx: Context) = scheduleDoses(ctx, JSONArray())

  /** Drops an alarm that has rung from the saved list. */
  fun fired(ctx: Context, id: String) = synchronized(lock) {
    val keep = JSONArray()
    val old = loadItems(ctx)
    for (k in 0 until old.length()) { val o = old.getJSONObject(k); if (o.optString("id") != id) keep.put(o) }
    saveItems(ctx, keep)
  }

  fun rebook(ctx: Context) = synchronized(lock) {
    val old = loadItems(ctx)
    val keep = JSONArray()
    val now = System.currentTimeMillis()
    for (k in 0 until old.length()) { val o = old.getJSONObject(k); if (o.optLong("at") > now) { book(ctx, o); keep.put(o) } }
    saveItems(ctx, keep)
  }

  // ---- the words on the alarm screen are kept once, not in each of the booked alarms ----
  fun setUi(ctx: Context, json: String) { prefs(ctx).edit().putString("ui", json).apply() }
  fun ui(ctx: Context): JSONObject = try { JSONObject(prefs(ctx).getString("ui", "{}") ?: "{}") } catch (_: Exception) { JSONObject() }

  /** The time (ms) of the soonest booked alarm, or 0 when none is booked. */
  fun nextAt(ctx: Context): Long = synchronized(lock) {
    var best = 0L
    val now = System.currentTimeMillis()
    val all = loadItems(ctx)
    for (k in 0 until all.length()) { val at = all.getJSONObject(k).optLong("at"); if (at > now && (best == 0L || at < best)) best = at }
    return best
  }

  // ---- the alarm that is ringing (kept so Snooze still works if the service was restarted) ----
  fun setCurrent(ctx: Context, item: JSONObject) { prefs(ctx).edit().putString("current", item.toString()).apply() }
  fun current(ctx: Context): JSONObject = try { JSONObject(prefs(ctx).getString("current", "{}") ?: "{}") } catch (_: Exception) { JSONObject() }

  // ---- drinks tapped on the alarm while the app was closed: [{ id, at, ml, day }] until the app has saved them ----
  private fun loadQueue(ctx: Context, key: String = "queue"): JSONArray = try { JSONArray(prefs(ctx).getString(key, "[]")) } catch (_: Exception) { JSONArray() }

  fun queueDrink(ctx: Context, ml: Int) = synchronized(lock) {
    val q = loadQueue(ctx)
    val now = System.currentTimeMillis()
    val day = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(now))
    q.put(JSONObject().put("id", "alarm$now").put("at", java.time.Instant.ofEpochMilli(now).toString()).put("ml", ml).put("day", day))
    prefs(ctx).edit().putString("queue", q.toString()).apply()
  }

  /** A dose marked Taken / Skipped on the alarm: [{ id, med, day, time, status }] until the app has saved it. */
  fun queueDose(ctx: Context, med: String, day: String, time: String, status: String) = synchronized(lock) {
    val q = loadQueue(ctx, "doseQueue")
    q.put(JSONObject().put("id", "dose-$med-$day-$time-$status").put("med", med).put("day", day).put("time", time).put("status", status))
    prefs(ctx).edit().putString("doseQueue", q.toString()).apply()
  }

  /** The queue as it is; it is cleared only when the app says the drinks are saved (ackQueue). */
  fun peekQueue(ctx: Context, key: String = "queue"): String = synchronized(lock) { prefs(ctx).getString(key, "[]") ?: "[]" }

  fun ackQueue(ctx: Context, ids: JSONArray, key: String = "queue") = synchronized(lock) {
    val gone = HashSet<String>()
    for (k in 0 until ids.length()) gone.add(ids.optString(k))
    val keep = JSONArray()
    val q = loadQueue(ctx, key)
    for (k in 0 until q.length()) { val o = q.getJSONObject(k); if (!gone.contains(o.optString("id"))) keep.put(o) }
    prefs(ctx).edit().putString(key, keep.toString()).apply()
  }

  private fun queuedMl(ctx: Context, day: String): Int {
    var sum = 0
    val q = loadQueue(ctx)
    for (k in 0 until q.length()) { val o = q.getJSONObject(k); if (o.optString("day") == day) sum += o.optInt("ml") }
    return sum
  }

  /** True when the day's goal is already reached (drunk at booking time plus drinks tapped on alarms since): this reminder stays quiet. */
  fun goalReached(ctx: Context, item: JSONObject): Boolean = synchronized(lock) {
    if (!item.optBoolean("stopAtGoal", false)) return false
    val goal = item.optInt("goalMl", 0)
    if (goal <= 0) return false
    return item.optInt("baseMl", 0) + queuedMl(ctx, item.optString("dayKey")) >= goal
  }
}
