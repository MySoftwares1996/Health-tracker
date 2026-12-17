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
    private const val NOTE_ID = 7301
    const val SNOOZE_MIN = 10
  }

  private var player: MediaPlayer? = null
  private val handler = Handler(Looper.getMainLooper())
  private var title = ""
  private var body = ""
  private var uri = ""
  private var ml = 250
  private var loopSec = 120

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_DONE -> { finish(); return START_NOT_STICKY }
      ACTION_SNOOZE -> {
        val at = System.currentTimeMillis() + SNOOZE_MIN * 60000L
        AlarmStore.scheduleOne(this, JSONObject().put("id", "snooze").put("at", at).put("title", title).put("body", body).put("uri", uri).put("ml", ml).put("loopSec", loopSec))
        finish(); return START_NOT_STICKY
      }
      ACTION_QUIET -> {                      // an amount was picked: the sound stops while the person drinks
        handler.removeCallbacksAndMessages(null)
        stopSound()
        handler.postDelayed({ finish() }, 120000L)
        return START_NOT_STICKY
      }
      ACTION_DRANK -> { AlarmStore.queueDrink(this, intent.getIntExtra("ml", ml)); finish(); return START_NOT_STICKY }
    }
    title = intent?.getStringExtra("title") ?: "Time for water"
    body = intent?.getStringExtra("body") ?: ""
    uri = intent?.getStringExtra("uri") ?: ""
    ml = intent?.getIntExtra("ml", 250) ?: 250
    loopSec = intent?.getIntExtra("loopSec", 120) ?: 120
    startRinging()
    return START_NOT_STICKY
  }

  private fun action(act: String, label: String, code: Int): Notification.Action {
    val pi = PendingIntent.getService(this, code, Intent(this, AlarmService::class.java).setAction(act), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    @Suppress("DEPRECATION")
    return Notification.Action.Builder(android.R.drawable.ic_lock_idle_alarm, label, pi).build()
  }

  private fun startRinging() {
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (nm.getNotificationChannel(CHANNEL) == null) {
      val ch = NotificationChannel(CHANNEL, "Water alarm ringing", NotificationManager.IMPORTANCE_HIGH)
      ch.setSound(null, null)
      ch.enableVibration(false)
      nm.createNotificationChannel(ch)
    }
    val full = PendingIntent.getActivity(this, 1,
      Intent(this, AlarmActivity::class.java).putExtra("title", title).putExtra("body", body).putExtra("ml", ml).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val note = Notification.Builder(this, CHANNEL)
      .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
      .setContentTitle(title).setContentText(body)
      .setCategory(Notification.CATEGORY_ALARM)
      .setOngoing(true)
      .setContentIntent(full)
      .setFullScreenIntent(full, true)
      .addAction(action(ACTION_DRANK, "I drank", 2))
      .addAction(action(ACTION_SNOOZE, "Snooze", 3))
      .addAction(action(ACTION_DONE, "Done", 4))
      .build()
    if (Build.VERSION.SDK_INT >= 29) startForeground(NOTE_ID, note, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK) else startForeground(NOTE_ID, note)

    // While the phone is in use a full-screen intent only shows a banner; with "Display over other apps" allowed the screen can open itself.
    try {
      startActivity(Intent(this, AlarmActivity::class.java).putExtra("title", title).putExtra("body", body).putExtra("ml", ml)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT))
    } catch (_: Exception) { }
    try {
      val mp = MediaPlayer()
      mp.setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
      mp.setDataSource(this, if (uri.isEmpty()) RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM) else Uri.parse(uri))
      mp.isLooping = true
      mp.prepare()
      mp.start()
      player = mp
    } catch (_: Exception) { }
    try {
      val v = getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
      v.vibrate(VibrationEffect.createWaveform(longArrayOf(0, 600, 600), 0))
    } catch (_: Exception) { }
    handler.removeCallbacksAndMessages(null)
    handler.postDelayed({ finish() }, loopSec * 1000L)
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
