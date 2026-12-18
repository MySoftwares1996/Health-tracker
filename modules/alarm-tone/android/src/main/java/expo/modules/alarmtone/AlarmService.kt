package expo.modules.alarmtone

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import org.json.JSONObject

/** Rings the alarm tone in a loop (alarm volume) with vibration, shows the full-screen alarm, and handles Done / Snooze / I drank. */
class AlarmService : Service() {
  companion object {
    const val ACTION_RING = "expo.modules.alarmtone.SERVICE_RING"
    const val ACTION_DONE = "expo.modules.alarmtone.DONE"
    const val ACTION_SNOOZE = "expo.modules.alarmtone.SNOOZE"
    const val ACTION_DRANK = "expo.modules.alarmtone.DRANK"
    const val ACTION_QUIET = "expo.modules.alarmtone.QUIET"
    private const val CHANNEL = "water-alarm-ring"
    private const val FALLBACK = "water-alarm-fallback"
    private const val NOTE_ID = 7301

    /** Used when Android will not start the service: a loud alarm-sound notification that opens the app. */
    fun fallbackNotify(ctx: Context, itemJson: String) {
      try {
        val item = JSONObject(itemJson)
        val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (nm.getNotificationChannel(FALLBACK) == null) {
          val ch = NotificationChannel(FALLBACK, "Water alarm", NotificationManager.IMPORTANCE_HIGH)
          ch.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM), AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build())
          ch.enableVibration(true)
          nm.createNotificationChannel(ch)
        }
        val launch = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)
        val pi = if (launch != null) PendingIntent.getActivity(ctx, 5, launch, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE) else null
        nm.notify(NOTE_ID + 1, Notification.Builder(ctx, FALLBACK).setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
          .setContentTitle(item.optString("title")).setContentText(item.optString("body")).setCategory(Notification.CATEGORY_ALARM)
          .setContentIntent(pi).setAutoCancel(true).build())
      } catch (_: Exception) { }
    }
  }

  private var player: MediaPlayer? = null
  private val handler = Handler(Looper.getMainLooper())
  private var item = JSONObject()

  private fun ui(key: String, def: String): String = item.optJSONObject("ui")?.optString(key, def)?.ifEmpty { def } ?: def
  private fun ml() = item.optInt("ml", 250)

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_DONE -> { finish(); return START_NOT_STICKY }
      ACTION_SNOOZE -> {
        val min = item.optInt("snoozeMin", 10).coerceIn(1, 120)
        try { AlarmStore.scheduleOne(this, JSONObject(item.toString()).put("id", "snooze").put("at", System.currentTimeMillis() + min * 60000L)) } catch (_: Exception) { }
        finish(); return START_NOT_STICKY
      }
      ACTION_QUIET -> {                      // an amount was picked: the sound stops while the person drinks
        handler.removeCallbacksAndMessages(null)
        stopSound()
        handler.postDelayed({ finish() }, (item.optInt("drinkSec", 60) + 60) * 1000L)
        return START_NOT_STICKY
      }
      ACTION_DRANK -> { AlarmStore.queueDrink(this, intent.getIntExtra("ml", ml())); finish(); return START_NOT_STICKY }
    }
    item = try { JSONObject(intent?.getStringExtra("item") ?: "{}") } catch (_: Exception) { JSONObject() }
    startRinging()
    return START_NOT_STICKY
  }

  private fun action(act: String, label: String, code: Int): Notification.Action {
    val pi = PendingIntent.getService(this, code, Intent(this, AlarmService::class.java).setAction(act), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    @Suppress("DEPRECATION")
    return Notification.Action.Builder(android.R.drawable.ic_lock_idle_alarm, label, pi).build()
  }

  private fun screenIntent() = Intent(this, AlarmActivity::class.java).putExtra("item", item.toString())

  private fun startRinging() {
    stopSound()                                   // a second alarm while one is ringing replaces it
    val title = item.optString("title", "Time for water")
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (nm.getNotificationChannel(CHANNEL) == null) {
      val ch = NotificationChannel(CHANNEL, "Water alarm ringing", NotificationManager.IMPORTANCE_HIGH)
      ch.setSound(null, null)
      ch.enableVibration(false)
      nm.createNotificationChannel(ch)
    }
    val full = PendingIntent.getActivity(this, 1, screenIntent().addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val note = Notification.Builder(this, CHANNEL)
      .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
      .setContentTitle(title).setContentText(item.optString("body"))
      .setCategory(Notification.CATEGORY_ALARM)
      .setOngoing(true)
      .setContentIntent(full)
      .setFullScreenIntent(full, true)
      .addAction(action(ACTION_DRANK, ui("iDrank", "I drank"), 2))
      .addAction(action(ACTION_SNOOZE, ui("snoozeShort", "Snooze"), 3))
      .addAction(action(ACTION_DONE, ui("done", "Done"), 4))
      .build()
    if (Build.VERSION.SDK_INT >= 29) startForeground(NOTE_ID, note, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK) else startForeground(NOTE_ID, note)

    // The chosen ringing volume is applied each time, so a lowered phone volume cannot silence the alarm.
    val vol = item.optInt("volume", -1)
    if (vol > 0) {
      try {
        val am = getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val max = am.getStreamMaxVolume(AudioManager.STREAM_ALARM)
        am.setStreamVolume(AudioManager.STREAM_ALARM, Math.round(vol.coerceAtMost(100) * max / 100f).coerceIn(1, max), 0)
      } catch (_: Exception) { }
    }
    // While the phone is in use a full-screen intent only shows a banner; with "Display over other apps" allowed the screen opens itself.
    try { startActivity(screenIntent().addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)) } catch (_: Exception) { }
    try {
      val uri = item.optString("uri")
      val mp = MediaPlayer()
      mp.setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
      mp.setDataSource(this, if (uri.isEmpty()) RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM) else Uri.parse(uri))
      mp.isLooping = true
      mp.prepare()
      mp.start()
      player = mp
    } catch (_: Exception) {
      // The chosen tone cannot be played (removed or moved): ring the phone's default alarm instead of staying silent.
      try {
        val mp = MediaPlayer()
        mp.setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build())
        mp.setDataSource(this, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM))
        mp.isLooping = true
        mp.prepare()
        mp.start()
        player = mp
      } catch (_: Exception) { }
    }
    try {
      val v = getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
      v.vibrate(VibrationEffect.createWaveform(longArrayOf(0, 600, 600), 0))
    } catch (_: Exception) { }
    handler.removeCallbacksAndMessages(null)
    handler.postDelayed({ finish() }, item.optInt("loopSec", 120).coerceIn(5, 600) * 1000L)
  }

  private fun stopSound() {
    try { player?.stop() } catch (_: Exception) { }
    try { player?.release() } catch (_: Exception) { }
    player = null
    try { (getSystemService(Context.VIBRATOR_SERVICE) as Vibrator).cancel() } catch (_: Exception) { }
  }

  private fun finish() {
    handler.removeCallbacksAndMessages(null)
    stopSound()
    sendBroadcast(Intent(AlarmActivity.ACTION_CLOSE).setPackage(packageName))
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  override fun onDestroy() {
    handler.removeCallbacksAndMessages(null)
    try { player?.release() } catch (_: Exception) { }
    player = null
    super.onDestroy()
  }
}
