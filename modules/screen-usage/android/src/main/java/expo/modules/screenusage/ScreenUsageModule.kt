package expo.modules.screenusage

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.os.Build
import android.os.Process
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.TimeZone

/**
 * Time on the phone, from Android's usage statistics (needs the "Usage access" special permission, which the person
 * switches on in the phone's settings). readDay(from, to) returns, for that window in milliseconds:
 * { screenMs, unlocks, pickups, hours: [24 x ms], apps: [{ pkg, label, ms, cat }] }.
 */
class ScreenUsageModule : Module() {
  private fun context(): Context? = appContext.reactContext

  private fun hasAccess(ctx: Context): Boolean {
    val ops = ctx.getSystemService(Context.APP_OPS_SERVICE) as? AppOpsManager ?: return false
    val mode = if (Build.VERSION.SDK_INT >= 29) {
      ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.packageName)
    } else {
      @Suppress("DEPRECATION")
      ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.packageName)
    }
    return mode == AppOpsManager.MODE_ALLOWED
  }

  /** Adds the part of [a, b) inside [from, to) to the 24 hour buckets (local time). */
  private fun addHours(hours: DoubleArray, a0: Long, b0: Long, from: Long, to: Long) {
    var a = maxOf(a0, from)
    val b = minOf(b0, to)
    val tz = TimeZone.getDefault()
    while (a < b) {
      val local = a + tz.getOffset(a)
      val hourStart = a - (local % 3600000L + 3600000L) % 3600000L
      val end = minOf(b, hourStart + 3600000L)
      val h = (((local / 3600000L) % 24) + 24).toInt() % 24
      hours[h] += (end - a).toDouble()
      a = end
    }
  }

  override fun definition() = ModuleDefinition {
    Name("ScreenUsage")

    Function("hasAccess") {
      val ctx = context()
      ctx != null && hasAccess(ctx)
    }

    Function("openAccessSettings") {
      val ctx = context()
      if (ctx != null) {
        val intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        ctx.startActivity(intent)
      }
    }

    AsyncFunction("readDay") { from: Double, to: Double ->
      val ctx = context()
      if (ctx == null || !hasAccess(ctx)) return@AsyncFunction null
      val usm = ctx.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
      val f = from.toLong()
      val t = to.toLong()
      // Start a little early so a session already open at midnight is seen, then cut it to the window.
      val events = usm.queryEvents(f - 6 * 3600000L, t)
      val ev = UsageEvents.Event()
      val open = HashMap<String, Long>()
      val perApp = HashMap<String, Double>()
      val hours = DoubleArray(24)
      var screenOnSince: Long? = null
      var screenMs = 0.0
      var unlocks = 0
      var pickups = 0
      fun closeApp(pkg: String, at: Long) {
        val start = open.remove(pkg) ?: return
        val a = maxOf(start, f)
        val b = minOf(at, t)
        if (b > a) perApp[pkg] = (perApp[pkg] ?: 0.0) + (b - a)
      }
      while (events.hasNextEvent()) {
        events.getNextEvent(ev)
        val at = ev.timeStamp
        when (ev.eventType) {
          UsageEvents.Event.ACTIVITY_RESUMED -> { open[ev.packageName] = at }
          UsageEvents.Event.ACTIVITY_PAUSED -> closeApp(ev.packageName, at)
          UsageEvents.Event.SCREEN_INTERACTIVE -> { screenOnSince = at; if (at in f until t) pickups++ }
          UsageEvents.Event.SCREEN_NON_INTERACTIVE -> {
            val s = screenOnSince
            if (s != null) {
              val a = maxOf(s, f); val b = minOf(at, t)
              if (b > a) { screenMs += (b - a); addHours(hours, a, b, f, t) }
              screenOnSince = null
            }
          }
          UsageEvents.Event.KEYGUARD_HIDDEN -> if (at in f until t) unlocks++
        }
      }
      // Still open at the end of the window (an app in front, or the screen still on).
      for (pkg in open.keys.toList()) closeApp(pkg, t)
      val s = screenOnSince
      if (s != null) {
        val a = maxOf(s, f)
        if (t > a) { screenMs += (t - a); addHours(hours, a, t, f, t) }
      }
      val pm = ctx.packageManager
      val apps = perApp.entries.filter { it.value >= 1000 }.sortedByDescending { it.value }.take(60).map { (pkg, ms) ->
        var label = pkg.substringAfterLast('.')
        var cat = -1
        try {
          val info = pm.getApplicationInfo(pkg, 0)
          label = pm.getApplicationLabel(info).toString()
          if (Build.VERSION.SDK_INT >= 26) cat = if (info.category == ApplicationInfo.CATEGORY_UNDEFINED) -1 else info.category
        } catch (e: PackageManager.NameNotFoundException) {}
        mapOf("pkg" to pkg, "label" to label, "ms" to ms, "cat" to cat)
      }
      mapOf("screenMs" to screenMs, "unlocks" to unlocks, "pickups" to pickups, "hours" to hours.toList(), "apps" to apps)
    }
  }
}
