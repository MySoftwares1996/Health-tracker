package expo.modules.alarmtone

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.KeyguardManager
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
import android.os.PowerManager
import android.provider.Settings
import android.graphics.PixelFormat
import android.view.WindowManager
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
    const val ACTION_TAKEN = "expo.modules.alarmtone.TAKEN"
    const val ACTION_SKIP = "expo.modules.alarmtone.SKIP"
    private const val CHANNEL = "water-alarm-ring"
    private const val QUIET = "water-alarm-quiet"
    private const val FALLBACK = "water-alarm-fallback"
    private const val NOTE_ID = 7301
    private const val NOTE_ID_NEXT = 7303      // alarms in a row use the two in turn: a new notification opens the screen again, a changed one does not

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
        nm.notify(7302, Notification.Builder(ctx, FALLBACK).setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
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

  private var overlay: AlarmUi? = null
  private var ringing = false
  private var drinking = false
  private val waiting = ArrayList<JSONObject>()     // alarms that came while one was on screen: they ring next, none is lost
  private var noteId = NOTE_ID
  private var note: Notification? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val act = intent?.action
    if (act == ACTION_RING || act == null) {
      val next = try { JSONObject(intent?.getStringExtra("item") ?: "{}") } catch (_: Exception) { JSONObject() }
      if (ringing && !isSame(next, item)) {
        foreground()                                // Android wants this answer to every start, also when the alarm has to wait
        // A medicine does not wait behind a water reminder (unless the person is drinking right now).
        if (isDose(next) && !isDose(item) && !drinking) { queueUp(item); item = next; startRinging() } else queueUp(next)
      } else { item = next; startRinging() }
    } else {
      // An answer belongs to the alarm it was given on: a second quick tap must not answer the next medicine.
      val of = intent.getStringExtra("for") ?: ""
      if (!ringing) item = AlarmStore.current(this)  // the service was restarted: the ringing alarm is read back
      if (of.isEmpty() || of == item.optString("id")) handle(act, intent.getIntExtra("ml", 0)) else if (!ringing) stopSelf()
    }
    return START_NOT_STICKY
  }

  private fun isDose(o: JSONObject) = o.optString("kind") == "dose"
  /** The same reminder again (a snooze or a follow-up of the dose on screen, or another water reminder). */
  private fun isSame(a: JSONObject, b: JSONObject): Boolean =
    if (isDose(a) != isDose(b)) false else if (!isDose(a)) !drinking else a.optString("med") == b.optString("med") && a.optString("day") == b.optString("day") && a.optString("time") == b.optString("time")

  private fun queueUp(o: JSONObject) {
    waiting.removeAll { (isDose(it) && isDose(o) && isSame(it, o)) || (!isDose(it) && !isDose(o)) }
    if (isDose(o)) waiting.add(waiting.indexOfLast { isDose(it) } + 1, o) else waiting.add(o)      // medicines first
  }

  private fun foreground() {
    val n = note ?: return
    if (Build.VERSION.SDK_INT >= 29) startForeground(noteId, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK) else startForeground(noteId, n)
  }

  /** What a button asked for: from the notification, the alarm activity, or the overlay. */
  private fun handle(act: String, mlArg: Int) {
    when (act) {
      ACTION_DONE -> finish()
      ACTION_SNOOZE -> {
        val min = item.optInt("snoozeMin", 10).coerceIn(1, 120)
        try { AlarmStore.scheduleOne(this, JSONObject(item.toString()).put("id", AlarmStore.snoozeId(item)).put("at", System.currentTimeMillis() + min * 60000L)) } catch (_: Exception) { }
        finish()
      }
      ACTION_QUIET -> {                      // an amount was picked: the sound stops while the person drinks
        drinking = true
        handler.removeCallbacksAndMessages(null)
        stopSound()
        handler.postDelayed({ finish() }, (item.optInt("drinkSec", 60) + 60) * 1000L)
      }
      ACTION_TAKEN, ACTION_SKIP -> {          // a medicine dose answered on the alarm: kept until the app has saved it
        AlarmStore.queueDose(this, item.optString("med"), item.optString("day"), item.optString("time"), if (act == ACTION_TAKEN) "taken" else "skipped")
        finish()
      }
      ACTION_DRANK -> { AlarmStore.queueDrink(this, if (mlArg > 0) mlArg else ml()); finish() }
    }
  }

  /** While the phone is in use: draw the alarm screen directly over whatever is open. Needs "Display over other apps". */
  /** True when the phone is in use and unlocked and "Display over other apps" is allowed: the alarm screen can be drawn directly. */
  private fun canShowOverlay(): Boolean {
    if (!Settings.canDrawOverlays(this)) return false
    val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
    val km = getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
    return pm.isInteractive && !km.isKeyguardLocked
  }

  private fun showOverlay(): Boolean {
    removeOverlay()
    if (!canShowOverlay()) return false
    return try {
      val wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager
      val id = item.optString("id")
      val ui = AlarmUi(this, item, { a, m -> if (id == item.optString("id")) handle(a, m) }, { if (id == item.optString("id")) removeOverlay() })
      val lp = WindowManager.LayoutParams(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
        WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
        PixelFormat.OPAQUE)
      wm.addView(ui.root, lp)
      overlay = ui
      true
    } catch (_: Exception) { overlay = null; false }
  }

  private fun removeOverlay() {
    val ui = overlay ?: return
    overlay = null
    ui.leave(false)
    try { (getSystemService(Context.WINDOW_SERVICE) as WindowManager).removeView(ui.root) } catch (_: Exception) { }
  }

  private fun action(act: String, label: String, code: Int): Notification.Action {
    val id = item.optString("id")
    val pi = PendingIntent.getService(this, code + 10 * (id.hashCode() and 0xFFFFFF), Intent(this, AlarmService::class.java).setAction(act).putExtra("for", id), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    @Suppress("DEPRECATION")
    return Notification.Action.Builder(android.R.drawable.ic_lock_idle_alarm, label, pi).build()
  }

  private fun screenIntent() = Intent(this, AlarmActivity::class.java).putExtra("item", item.toString())

  private fun startRinging() {
    ringing = true
    drinking = false
    noteId = if (noteId == NOTE_ID) NOTE_ID_NEXT else NOTE_ID
    AlarmStore.setCurrent(this, item)
    stopSound()                                   // a second alarm while one is ringing replaces it
    val title = item.optString("title", if (item.optString("kind") == "dose") "Time for your medicine" else "Time for water")
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (nm.getNotificationChannel(CHANNEL) == null) {
      val ch = NotificationChannel(CHANNEL, "Water alarm ringing", NotificationManager.IMPORTANCE_HIGH)
      ch.setSound(null, null)
      ch.enableVibration(false)
      nm.createNotificationChannel(ch)
    }
    if (nm.getNotificationChannel(QUIET) == null) {
      val q = NotificationChannel(QUIET, "Water alarm (screen is open)", NotificationManager.IMPORTANCE_LOW)   // never a banner
      q.setSound(null, null)
      q.enableVibration(false)
      nm.createNotificationChannel(q)
    }
    val full = PendingIntent.getActivity(this, 1, screenIntent().addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val dose = item.optString("kind") == "dose"
    // [pop]: the loud notification with a full-screen intent (opens the screen when the phone is locked or off). When the alarm screen
    // is drawn right away over the open app, the notification stays quiet, so there is one screen, not a banner on top of it.
    fun buildNote(pop: Boolean): Notification {
      val b = Notification.Builder(this, if (pop) CHANNEL else QUIET)
        .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
        .setContentTitle(title).setContentText(item.optString("body"))
        .setCategory(Notification.CATEGORY_ALARM)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setContentIntent(full)
      if (pop) b.setFullScreenIntent(full, true)
      if (dose) {
        b.addAction(action(ACTION_TAKEN, ui("taken", "Taken"), 5)).addAction(action(ACTION_SKIP, ui("skip", "Skip"), 6)).addAction(action(ACTION_SNOOZE, ui("snoozeShort", "Snooze"), 3))
      } else {
        b.addAction(action(ACTION_DRANK, ui("iDrank", "I drank"), 2)).addAction(action(ACTION_SNOOZE, ui("snoozeShort", "Snooze"), 3)).addAction(action(ACTION_DONE, ui("done", "Done"), 4))
      }
      return b.build()
    }
    val overlayFirst = canShowOverlay()
    val built = buildNote(!overlayFirst)
    note = built
    foreground()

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
    if (!showOverlay()) {
      if (overlayFirst) nm.notify(noteId, buildNote(true))     // the overlay could not open after all: the loud notification opens the screen instead
      try { startActivity(screenIntent().addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)) } catch (_: Exception) { }
    }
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

  /** The alarm on screen is done: the next one waiting rings, or the service ends. */
  private fun finish() {
    if (!ringing) { stopSelf(); return }            // answered already
    ringing = false
    handler.removeCallbacksAndMessages(null)
    removeOverlay()
    stopSound()
    val next = if (waiting.isEmpty()) null else waiting.removeAt(0)
    sendBroadcast(Intent(AlarmActivity.ACTION_CLOSE).setPackage(packageName).putExtra("keep", next?.optString("id") ?: ""))
    if (next != null) { item = next; startRinging(); return }
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  override fun onDestroy() {
    removeOverlay()
    handler.removeCallbacksAndMessages(null)
    try { player?.release() } catch (_: Exception) { }
    player = null
    super.onDestroy()
  }
}
