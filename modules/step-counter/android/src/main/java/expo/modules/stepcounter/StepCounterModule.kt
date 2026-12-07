package expo.modules.stepcounter

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Handler
import android.os.Looper
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Reads the phone's running step total (TYPE_STEP_COUNTER: steps since the phone last started).
 * The sensor keeps counting while the app is closed, so the app can ask for the total on opening and
 * bank the difference from the last total it saw. Resolves null when the sensor or its permission is missing.
 */
class StepCounterModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("StepCounter")

    AsyncFunction("readTotalAsync") { promise: Promise ->
      val context = appContext.reactContext
      val manager = context?.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
      val sensor = manager?.getDefaultSensor(Sensor.TYPE_STEP_COUNTER)
      if (manager == null || sensor == null) {
        promise.resolve(null)
      } else {
        val handler = Handler(Looper.getMainLooper())
        var finished = false
        lateinit var listener: SensorEventListener
        val finish = { value: Double? ->
          if (!finished) {
            finished = true
            manager.unregisterListener(listener)
            handler.removeCallbacksAndMessages(null)
            promise.resolve(value)
          }
        }
        listener = object : SensorEventListener {
          override fun onSensorChanged(event: SensorEvent) {
            finish(event.values[0].toDouble())
          }
          override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}
        }
        val registered = manager.registerListener(listener, sensor, SensorManager.SENSOR_DELAY_NORMAL, 0, handler)
        if (!registered) {
          finish(null)
        } else {
          handler.postDelayed({ finish(null) }, 3000)
        }
      }
    }
  }
}
