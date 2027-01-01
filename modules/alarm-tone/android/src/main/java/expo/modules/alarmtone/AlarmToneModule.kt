package expo.modules.alarmtone

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.net.Uri
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Alarm sound for the water reminders: the phone's own tones (alarm, notification, ringtone), the alarm volume,
 * a preview, and a notification channel that rings as an alarm with the chosen tone.
 * Tones are { uri, title, kind }. The alarm volume is a percent (0-100) of the phone's alarm stream.
 */
class AlarmToneModule : Module() {
  private var player: MediaPlayer? = null
  private fun ctx(): Context? = appContext.reactContext

  private fun stop() {
    try { player?.stop() } catch (_: Exception) { }
    try { player?.release() } catch (_: Exception) { }
    player = null
  }

  override fun definition() = ModuleDefinition {
    Name("AlarmTone")

    Function("defaultUri") { RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)?.toString() ?: "" }

    Function("listTones") {
      val c = ctx()
      val out = ArrayList<Map<String, String>>()
      if (c != null) {
        for ((type, kind) in listOf(RingtoneManager.TYPE_ALARM to "Alarm", RingtoneManager.TYPE_NOTIFICATION to "Notification", RingtoneManager.TYPE_RINGTONE to "Ringtone")) {
          try {
            val rm = RingtoneManager(c)
            rm.setType(type)
            val cur = rm.cursor
            while (cur.moveToNext()) {
              val id = cur.getLong(RingtoneManager.ID_COLUMN_INDEX)
              val base = cur.getString(RingtoneManager.URI_COLUMN_INDEX)
              out.add(mapOf("uri" to "$base/$id", "title" to cur.getString(RingtoneManager.TITLE_COLUMN_INDEX), "kind" to kind))
            }
          } catch (_: Exception) { }
        }
      }
      out
    }

    Function("titleOf") { uri: String ->
      val c = ctx()
      try { if (c == null) "" else RingtoneManager.getRingtone(c, Uri.parse(uri))?.getTitle(c) ?: "" } catch (_: Exception) { "" }
    }

    Function("getVolume") {
      val am = ctx()?.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
      if (am == null) 100 else {
        val max = am.getStreamMaxVolume(AudioManager.STREAM_ALARM)
        if (max <= 0) 100 else Math.round(am.getStreamVolume(AudioManager.STREAM_ALARM) * 100f / max)
      }
    }

    Function("setVolume") { percent: Int ->
      val am = ctx()?.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
      if (am != null) {
        val max = am.getStreamMaxVolume(AudioManager.STREAM_ALARM)
        val idx = Math.round(percent.coerceIn(0, 100) * max / 100f).coerceIn(if (percent > 0) 1 else 0, max)
        try { am.setStreamVolume(AudioManager.STREAM_ALARM, idx, 0) } catch (_: Exception) { }
      }
    }

    Function("preview") { uri: String ->
      val c = ctx()
      if (c != null) {
        stop()
        try {
          val mp = MediaPlayer()
          mp.setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
          mp.setDataSource(c, Uri.parse(uri))
          mp.setOnCompletionListener { stop() }
          mp.prepare()
          mp.start()
          player = mp
        } catch (_: Exception) { stop() }
      }
    }

    Function("stopPreview") { stop() }

    // Real alarms: [{ id, at (ms), title, body, uri, ml, loopSec }] replaces the planned water alarms.
    Function("scheduleAlarms") { json: String ->
      val c = ctx()
      if (c != null) { try { AlarmStore.scheduleWater(c, org.json.JSONArray(json)) } catch (_: Exception) { } }
    }
    Function("scheduleOne") { json: String ->
      val c = ctx()
      if (c != null) { try { AlarmStore.scheduleOne(c, org.json.JSONObject(json)) } catch (_: Exception) { } }
    }
    Function("canOverlay") { val c = ctx(); c != null && android.provider.Settings.canDrawOverlays(c) }
    Function("openOverlaySettings") {
      val c = ctx()
      if (c != null) {
        val i = android.content.Intent(android.provider.Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + c.packageName))
        i.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
        try { c.startActivity(i) } catch (_: Exception) { }
      }
    }
    Function("canFullScreen") {
      val c = ctx()
      if (c == null || android.os.Build.VERSION.SDK_INT < 34) true else (c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).canUseFullScreenIntent()
    }
    Function("openFullScreenSettings") {
      val c = ctx()
      if (c != null && android.os.Build.VERSION.SDK_INT >= 34) {
        val i = android.content.Intent(android.provider.Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + c.packageName))
        i.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
        try { c.startActivity(i) } catch (_: Exception) { }
      }
    }
    Function("setUi") { json: String -> val c = ctx(); if (c != null) AlarmStore.setUi(c, json) }
    Function("nextAlarmAt") { val c = ctx(); if (c == null) 0.0 else AlarmStore.nextAt(c).toDouble() }
    Function("manufacturer") { android.os.Build.MANUFACTURER ?: "" }
    // Some phones (Xiaomi, Oppo, Vivo...) stop an app's alarms after a restart until "Autostart" is allowed.
    Function("openAutostartSettings") {
      val c = ctx()
      if (c != null) {
        val tries = listOf(
          android.content.Intent().setClassName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"),
          android.content.Intent().setClassName("com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity"),
          android.content.Intent().setClassName("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity"),
          android.content.Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + c.packageName)))
        for (i in tries) {
          i.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
          try { c.startActivity(i); break } catch (_: Exception) { }
        }
      }
    }
    Function("cancelAlarms") { val c = ctx(); if (c != null) { try { AlarmStore.cancelWater(c) } catch (_: Exception) { } } }
    Function("scheduleDoseAlarms") { json: String -> val c = ctx(); if (c != null) { try { AlarmStore.scheduleDoses(c, org.json.JSONArray(json)) } catch (_: Exception) { } } }
    Function("snoozedDoses") { val c = ctx(); if (c == null) "[]" else AlarmStore.snoozedDoses(c) }
    Function("cancelOne") { id: String -> val c = ctx(); if (c != null) { try { AlarmStore.cancelOne(c, id) } catch (_: Exception) { } } }
    Function("cancelDoseAlarms") { val c = ctx(); if (c != null) { try { AlarmStore.cancelDoses(c) } catch (_: Exception) { } } }
    Function("peekDoses") { val c = ctx(); if (c == null) "[]" else AlarmStore.peekQueue(c, "doseQueue") }
    Function("ackDoses") { json: String -> val c = ctx(); if (c != null) { try { AlarmStore.ackQueue(c, org.json.JSONArray(json), "doseQueue") } catch (_: Exception) { } } }
    Function("peekQueued") { val c = ctx(); if (c == null) "[]" else AlarmStore.peekQueue(c) }
    Function("ackQueued") { json: String -> val c = ctx(); if (c != null) { try { AlarmStore.ackQueue(c, org.json.JSONArray(json)) } catch (_: Exception) { } } }


    // A channel's sound cannot change once made, so each tone gets its own channel id; the caller passes it to the notification.
    Function("makeChannel") { id: String, name: String, uri: String ->
      val c = ctx()
      if (c != null) {
        val nm = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        for (ch in nm.notificationChannels) if (ch.id.startsWith("water-alarm-") && ch.id != id) nm.deleteNotificationChannel(ch.id)
        if (nm.getNotificationChannel(id) == null) {
          val ch = NotificationChannel(id, name, NotificationManager.IMPORTANCE_HIGH)
          val sound = if (uri.isEmpty()) RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM) else Uri.parse(uri)
          ch.setSound(sound, AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
          ch.enableVibration(true)
          nm.createNotificationChannel(ch)
        }
      }
    }
  }
}
