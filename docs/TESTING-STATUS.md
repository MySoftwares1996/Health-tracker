# Complete phone test: paused

Paused on 29 December 2026 at the owner's request.

**In one line:** seven faults were found by reading the code and fixed, but the bulk test on the virtual phone has **not run yet**, so nothing is proven on Android.

## Do not release yet

Do not start an OTA update or an APK from this branch until the phone test is done.

- What people have now: APK 1.19.0 with OTA update 1.19.4. None of the fixes below are in it.
- Fixes 1, 2 and 5 are in the Android part, so they need a **new APK**. The others could go out as an OTA update.
- No APK was built for the owner, no update was published and no pull request was opened.

## Where each step stands

| Step | State |
|---|---|
| 1. List everything | Done: 6 tabs, 19 more pages, alarms, notifications, permissions, app lock |
| 2. Read the code | Partly: all four Android modules (alarm, steps, screen time, folder backup), the phone services, and the settings, welcome and medicine pages. Not read again line by line: the other pages |
| 3. Checks on the computer | Done: lint clean, 429 checks passed, 0 failed |
| 4. Missing tests | Done for the seven faults: `tests/suites/phone-test.mjs` (12 checks) |
| 5. Virtual phone | Not ready: it was still starting when the work was paused |
| 6. Bulk test | Written (`tests/phone/bulk.py`), **never run**. The script itself may need small corrections on its first run |
| 7. Fix what failed | Waiting for step 6 |
| 8. Report | Waiting for step 7 |

The old version (1.19.4) and the fixed version were both built for the virtual phone, so the Android changes do compile.

## Faults found by reading, all fixed in commit `f29fd7b`

None of them was reproduced on a phone, before or after the fix.

| # | How bad | Fault | Fix | Where |
|---|---|---|---|---|
| 1 | High | An alarm that rings while another is ringing replaces it, so a medicine may never be asked about | It waits its turn; a medicine goes before a water reminder; an answer counts only for the alarm it was given on | `AlarmService.kt`, `AlarmActivity.kt` |
| 2 | High | Snoozing a second medicine deletes the first one's snooze | Each dose has its own snooze | `AlarmStore.kt` |
| 3 | High | Two quick taps on Taken clear the dose again, or mark the next medicine | Two taps within 0.6 s on the same button count as one (not the drink buttons) | `calmTap.js`, `kit.js` |
| 4 | High | With the app lock on and the phone's own screen lock removed, the owner cannot get in | The app opens when the phone has no lock left to ask for | `appLock.js` |
| 5 | Low | A snoozed medicine still rings after it is marked Taken in the app | Its alarm is cancelled | `reminders.js`, `AlarmStore.kt` |
| 6 | Low | Two quick taps on Save add the same thing twice; on a tile they open the page twice | Same as 3 | `calmTap.js`, `openPage.js` |
| 7 | Low | All data is saved every 5 seconds although nobody walked | An unchanged step total is not saved | `steps.js` |

## Go on from here

The work folder, the Android tools and both builds were on a temporary machine and may be gone. Everything needed to make them again is in `tests/phone/`.

1. **Tools.** `source tests/phone/env.sh`. Install Java 17 (`apt-get install openjdk-17-jdk-headless`) and Android's command line tools into `$S/sdk/cmdline-tools/latest`. Then `sdkmanager "platform-tools" "emulator" "system-images;android-35;default;x86_64"`.
2. **Two versions.** Copy the project with `node_modules` to `$S/app`, run `npx expo prebuild -p android --no-install` there, then `bash tests/phone/build-apk.sh`. Do it once with `src` and `modules` from commit `3bdfe51` (old) and once from this branch (fixed). The first build takes about 15 minutes, the second about 3.
3. **Phone.** 720 x 1600, density 320, 4 GB of memory. Start it only when no build is running.
4. **Bulk test on the old version:** install it, then `python3 tests/phone/bulk.py`. One line per check: `PASS`, `FAIL` or `LOOK`. Pictures and results go to `$S/t/out`.
5. **Fix** what else it finds, build once, install the fixed version **over** the old one (the data must stay), and run only what failed: `python3 tests/phone/bulk.py "part of the name|another"`. Then the three things people do most.
6. **Report** in five lines: works, fixed, open, you, next.

Still to be added to the script: alarms after a phone restart, saving and bringing back a backup, split screen, the camera and file picker.

## What was learned about the virtual phone

- This machine has no `/dev/kvm`. The emulator needs `ANDROID_I_WANT_MY_TCG=yes` and `-accel off`.
- It used one processor core of four until started with `-qemu -accel tcg,thread=multi` at the end of the command.
- The Google image (`google_apis`) said it had started after 23 minutes, then restarted itself: Android's watchdog took the slowness for a freeze. Hence the lighter `default` image and, as soon as `adb root` works and before the system server starts, `adb shell setprop ro.hw_timeout_multiplier 30`. That setting was accepted just before the pause; whether the phone then starts fully is not known.
- If `adb devices` keeps saying `offline`, `adb kill-server` helps.
- A build and the phone at the same time use up 16 GB of memory, and the phone stops.
- Maven Central answered "429 Too Many Requests"; `mirror.gradle` uses Google's mirror of it.

## Only a real phone can show

How smooth it feels, alarms on the owner's own phone (battery saving, autostart), fingerprint, camera, and battery use over a day.

## Open question for the owner

About 25 unused data sections from the older, larger app are still in the saved data. May they be removed? Nothing is deleted without a yes.
