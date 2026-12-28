# Health Tracker

A native iOS and Android app (Expo SDK 58 / React Native 0.88) built on the **health logic bundle** from My Personal Tracker.
The rules and calculations in `src/logic/` are the bundle's files **unchanged**. The app adds screens, storage, the step
counter and notifications around them.

## What's in the app

| Tab / screen | Built on |
| --- | --- |
| **Today**: step and water rings, "your day so far", pace warning, doses due, habits, readings to watch | `healthCheckinCore`, `stepPaceCore`, `water`, `medicineCore`, `habitCore`, `healthMeasures.flagged` |
| **Steps**: live count, km/kcal, 7d/10d/30d/12-month charts, by hour, 26-week goal grid, Auto goal, correct a day | `stepAlgo` (incl. the `StepDetector` fallback), `stepPaceCore.goalGrid`, `stepMilestoneCore`, `dailyGoals` |
| **Water**: tea/coffee/milk counted at their water share, quick amounts, by hour, 7-day streak, plant, Auto goal, reminders, quiet hours | `water`, `waterLiveCore`, `toolQuietCore`, `dailyGoals` |
| **Medicines**: Taken / Skip, missed doses, adherence %, stock and refill, pause, share list | `medicineCore` |
| **Health Measures**: 18 vitals and labs for you and your family, judged by age and sex, ranges, history | `healthMeasures`, `healthStandards`, `healthRisk` |
| **Health dashboard**: 12 weeks of steps and water, streaks, weight/BMI, BP, sleep | `healthDashboard` |
| **Habits**: quit or build, daily check-in, streaks, warnings on arriving at a place (e.g. the tea shop) | `habitCore` |
| **Documents**: passport, licence, PUC, Aadhaar…, usual expiry, scans, renew, reminders before expiry | `documentCore` |
| **Insurance**: health, life, vehicle policies, premiums and renewals, a cover check against your needs | `insuranceCore` |
| **Health records**: per person and doctor, prescriptions, reports, vaccinations, with photos or PDFs, by month | `healthRecordsCore` |
| **Lab reports**: enter a report's tests, see what got better or worse since the last one; standard tests go to Health Measures | `labReports`, `healthMeasures` |
| **Family**: everyone the app knows about across the tools, and a health pack PDF for each person | `familyCore` |
| **Walking reminders**: quick set-ups, skip if you already walked, stop at goal | `walkCore` |
| **Emergency card**: blood group, allergies, one-tap calls | `emergencyCore` |
| **Doctor report**: PDF and 7/30-day summary, via the share sheet | `doctorReport`, `healthSummary`, `simplePdf` |
| **Health guide**: Indian Diabetes Risk Score, LAI heart risk and LDL target, daily needs | `healthRisk`, `healthStandards` |
| **Profile & goals**: age, sex, height, weight, activity, climate, pregnancy | `dailyGoals`, `i18n` |
| **Widgets** (home screen): *Today* (steps, water, medicines due) and *Water* (progress and ml to go) | `src/widgets/` (`expo-widgets`) |

**Notifications** (`src/services/reminders.js`) are booked from the logic's own schedules: water reminders, each dose
plus one follow-up 30 minutes later, the low-stock warning, walking reminders, and document and policy renewals. Doses get **Taken / Skip** buttons and
water reminders an **I drank a glass** button. Bookings are refreshed whenever the data changes or the app is opened. iOS
allows 64 pending notifications per app, so the soonest 60 are booked
(up to 12 of them kept for renewals, which are far off).

**Steps** (`src/services/steps.js`): on iOS the motion co-processor's count since midnight, hour by hour. On Android the
step-counter sensor while the app is open. With no step sensor, the accelerometer feeds the bundle's `StepDetector`.

**Habit places** (`src/services/places.js`): the phone's own geofencing watches the places tied to a habit
(expo-location + expo-task-manager), so the warning comes with the app closed. It needs location "Always" and a
development build. At most one warning per place every 30 minutes.

**App updates** (`expo-updates`, EAS Update): the installed app checks for a new version each time it opens and
applies it on the next start; Settings → App updates checks by hand. Publish one with the *Publish app update* GitHub
workflow (or `npx eas-cli update --channel preview --message "..."`). An update reaches APKs of the same
runtime version (`1.N.0`) and channel; changing native code or permissions needs a new APK.

**Versions** (`version.json`, bumped by `scripts/bump-version.js`): a new APK goes 1.1.0, 1.2.0, 1.3.0 …; an OTA update goes
1.0.1, 1.0.2, 1.0.3 … and the next APK resets the last number to 0. Settings shows the version you are really running.
Builds use the `preview`, `production` and `development` channels.

**Widgets** (`src/widgets/`, `expo-widgets`): the app pushes the day's numbers to the widgets whenever the data or step count changes, every 15 minutes, and when it goes to the background (`sync.js`). Layouts are per platform (`*.android.js` Jetpack Compose, `*.ios.js` SwiftUI) and run in an isolated runtime, so they only draw the props from `props.js`. They need a development or release build (not Expo Go) and a new APK, since they add native code.

**Data** stays on the phone in AsyncStorage, saved with the bundle's own split-key layout (`storeCore`).

## Run it

```bash
npm install
npx expo start          # then press i / a; Expo Go works except the Android step counter
npm test                # the logic bundle's suites + the app's own (tests/run-all.mjs)
npx expo lint
```

The Android step counter (`ACTIVITY_RECOGNITION`) needs a development build, not Expo Go:

```bash
npx eas-cli@latest build --profile development --platform android   # or: npx expo run:android
npx eas-cli@latest build --profile production --platform all        # store builds
```

## Layout

```
src/app/         screens (Expo Router): (tabs)/ index, steps, water, medicines, more + stack screens
src/logic/       the health logic bundle, unchanged (+ alertTr.js, a small helper healthSummary.js expects)
src/assets/fonts Noto Sans, Telugu, Devanagari (SIL OFL), for the PDFs
src/services/    step counting, notifications
src/state/       the store (load, save, Auto goals)
src/ui/kit.js    shared components, light and dark
tests/           the bundle's tests (paths now point at src/logic) + suites/app-reminders.mjs
```

## Not wired up yet

- Some original suites need files that stayed in the main app (`backup.js`, `medicineNotify.js`, `stepCounter.js`,
  screens...). `npm test` lists them as skipped.
- Screen time: needs a native usage-access module, so it has no screen yet.
- Lab reports are typed in by hand. Reading values off a photo (`labOffline.js`) was not in the bundle.
- Counting steps while the app is closed (on Android this needs a background service), and alarm-style full-screen rings.
  Reminders are normal notifications.

## Look and feel

English only. Big text and buttons, a Home screen that is a short to-do for the day, and an Others tab of big tiles for the remaining tools, and a Settings tab with every setting.
Icons are one vector set (Ionicons) with a colour each: any emoji the logic or the screens name is drawn as its icon
(`src/ui/icons.js`). Movement uses the built-in `Animated` API (`src/ui/kit.js`): rings and bars fill, numbers count up,
cards slide in, buttons answer touch, the logo beats, a green dot pulses while steps are counted, and "+250 ml" floats up
when you drink.

## Screen time

`modules/screen-usage` (Kotlin, autolinked) reads Android's usage statistics: time per app, unlocks, pickups, hours.
The person switches on *Usage access* for the app once (the screen has a button); `src/services/screenUsage.js` then keeps
`db.screenTime` up to date. Needs a new APK (permissions `PACKAGE_USAGE_STATS`, `QUERY_ALL_PACKAGES`).
