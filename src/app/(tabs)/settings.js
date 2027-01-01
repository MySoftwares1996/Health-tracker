import React, { useEffect, useState } from 'react';
import { AppState, Platform, Text, View } from 'react-native';
import { openPage } from '../../ui/openPage';
import { APP_VERSION } from '../../version';
import { useStore, useSection } from '../../state/store';
import Logo from '../../ui/Logo';
import UpdateRow from '../../ui/UpdatesCard';
import BackupRows from '../../ui/BackupCard';
import { Group, SettingRow, SwitchRow, PickRow } from '../../ui/Rows';
import { appLockAvailable, confirmOwner } from '../../services/appLock';
import { privacyScreenSupported } from '../../services/privacyScreen';
import Detail from '../../ui/Detail';
import { TimeField } from '../../ui/Pickers';
import { Screen, Title, Card, Chip, Row, fmtNum, useTheme, t } from '../../ui/kit';
import { withDefaults, setGoal, GLASSES, INTERVALS, remindDaysOf, toggleRemindDay, ALL_DAYS } from '../../logic/water';
import { withQuiet, toolQuietOf } from '../../logic/toolQuietCore';
import { weekdayShort } from '../../logic/dateText';
import { toneSupported, listTones, defaultTone, toneTitle, previewTone, stopPreview, getAlarmVolume, setAlarmVolume, canOverlay, overlaySupported, openOverlaySettings, fullScreenSupported, canFullScreen, openFullScreenSettings, nextAlarmAt, needsAutostart, openAutostartSettings } from '../../services/alarmTone';
import { diagnose, testWaterAlarm } from '../../services/reminders';
import { recommendGoals } from '../../logic/dailyGoals';

const STEP_GOALS = [4000, 5000, 6000, 8000, 10000, 12000, 15000];
const WATER_GOALS = [1500, 2000, 2500, 3000, 3500, 4000];
const every = (m) => (m < 60 ? `${m} min` : `${m / 60} h`);

/** Every setting in one place: short rows with the chosen value on the right. Tap a row to change it. */
export default function Settings() {
  const { db, update } = useStore();
  const c = useTheme();
  const [water, setWater] = useSection('water');
  const [note, setNote] = useState('');
  const [hours, setHours] = useState(false);
  const [tones, setTones] = useState(false);
  const [alarmOpen, setAlarmOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [lockOk, setLockOk] = useState(false);
  useEffect(() => { appLockAvailable().then(setLockOk); }, []);
  const lockApp = async (v) => { if (v && !(await confirmOwner(t('Turn on the app lock')))) return; set({ appLock: v }); };
  const [testNote, setTestNote] = useState('');
  const [, setBack] = useState(0);
  useEffect(() => { const sub = AppState.addEventListener('change', (st) => { if (st === 'active') setBack((n) => n + 1); }); return () => sub.remove(); }, []);   // re-read the "Display over other apps" state after the phone's settings page
  const [vol, setVol] = useState(() => getAlarmVolume());
  const set = (x) => update((d) => ({ ...d, settings: { ...d.settings, ...x } }));
  const setSteps = (patch) => update((d) => ({ ...d, steps: { ...d.steps, ...patch } }));
  const w = withDefaults(water);
  const remind = (patch) => setWater((x) => { const cur = withDefaults(x); return { ...cur, remind: { ...cur.remind, ...patch } }; });
  const alarm = (patch) => setWater((x) => { const cur = withDefaults(x); return { ...cur, alarm: { ...cur.alarm, ...patch } }; });
  const toneName = w.alarm.title || toneTitle(w.alarm.uri) || 'Phone default alarm';
  const rec = recommendGoals(db, new Date());
  const stepAuto = db.steps?.autoGoal !== false;
  const stepGoal = rec.steps && stepAuto ? rec.steps.goal : db.steps?.goal || 8000;
  const waterAuto = w.autoGoal !== false;
  const waterGoal = rec.water && waterAuto ? rec.water.goalMl : w.goalMl;
  const name = db.profile?.displayName;

  return (
    <Screen>
      <Title>Settings</Title>

      <Group>
        <SettingRow title={name || 'About me'} sub="Name, age, height and weight" onPress={() => openPage('/profile')}
          right={<View style={{ marginRight: 12 }}><Logo size={40} /></View>} />
      </Group>

      <Group title="Daily goals">
        <PickRow icon="👣" title="Steps goal" sheetTitle="Steps goal per day" value={stepAuto ? 'auto' : stepGoal} display={`${fmtNum(stepGoal)}${stepAuto ? ' · auto' : ''}`}
          options={[{ key: 'auto', label: 'Choose for me', sub: rec.steps ? `${fmtNum(rec.steps.goal)} steps, from your age` : 'Add your age in About me' }, ...STEP_GOALS.map((g) => ({ key: g, label: `${fmtNum(g)} steps` }))]}
          onSelect={(k) => (k === 'auto' ? setSteps({ autoGoal: true }) : setSteps({ goal: k, autoGoal: false }))} />
        <PickRow icon="💧" title="Water goal" sheetTitle="Water goal per day" value={waterAuto ? 'auto' : w.goalMl} display={`${fmtNum(waterGoal)} ml${waterAuto ? ' · auto' : ''}`}
          options={[{ key: 'auto', label: 'Choose for me', sub: rec.water ? `${fmtNum(rec.water.goalMl)} ml, from your weight and age` : 'Add your weight and age in About me' }, ...WATER_GOALS.map((g) => ({ key: g, label: `${g / 1000} L` }))]}
          onSelect={(k) => (k === 'auto' ? setWater((x) => ({ ...withDefaults(x), autoGoal: true })) : setWater((x) => ({ ...setGoal(x, k), autoGoal: false })))} />
        <PickRow icon="🥛" title="Glass size" value={w.glassMl} display={`${w.glassMl} ml`} options={GLASSES.map((g) => ({ key: g, label: `${g} ml` }))}
          onSelect={(g) => setWater((x) => ({ ...withDefaults(x), glassMl: g }))} />
      </Group>

      <Group title="Steps" footer={Platform.OS === 'android' ? 'Phone shows the same number as your phone’s own step counter.' : undefined}>
        <SwitchRow icon="🚶" title="Count my steps" value={db.settings?.countSteps !== false} onChange={(v) => set({ countSteps: v })} />
        {Platform.OS === 'android' ? (
          <PickRow icon="📲" title="Steps come from" value={db.settings?.stepSource === 'app' ? 'app' : 'system'} options={[{ key: 'system', label: 'Phone' }, { key: 'app', label: 'This app only' }]}
            onSelect={(v) => set({ stepSource: v })} />
        ) : null}
      </Group>

      <Group title="Reminders">
        <SwitchRow icon="🔔" title="Remind me to drink" value={w.remind.enabled} onChange={(v) => remind({ enabled: v })} />
        {w.remind.enabled ? <PickRow icon="⏰" title="How often" value={w.remind.everyMin} display={every(w.remind.everyMin)} options={INTERVALS.map((m) => ({ key: m, label: every(m) }))} onSelect={(m) => remind({ everyMin: m })} /> : null}
        {w.remind.enabled ? <SettingRow icon="🕗" title="Hours and days" sub="When reminders may ring" value={`${w.remind.from}–${w.remind.to}`} onPress={() => setHours(true)} /> : null}
        {toneSupported() ? <SettingRow icon="⏰" title="Alarm and sound" sub="Ring like an alarm, ringtone, volume, snooze" value={w.alarm.enabled ? 'On' : 'Off'} onPress={() => setAlarmOpen(true)} /> : null}
        {w.remind.enabled ? <SettingRow icon="🧪" title="Test the reminder" sub={testNote || 'Rings in 5 seconds and checks permissions'} chevron={false} onPress={async () => { setTestNote('Checking...'); const ok = await testWaterAlarm(db); setTestNote(`${ok ? 'Test sent: wait 5 seconds. ' : 'Could not send the test. '}${await diagnose()}`); }} /> : null}
        <SettingRow icon="🚶" title="Walking reminders" sub="A nudge to go for a walk" onPress={() => openPage('/walk')} />
      </Group>

      <Detail open={alarmOpen} title="Alarm and sound" onClose={() => setAlarmOpen(false)}>
        <Group footer="Water reminders ring like an alarm, and so do medicines you set to Alarm. They use this tone and volume.">
        {toneSupported() ? <SwitchRow icon="⏰" title="Ring as an alarm" sub="Water reminders ring full screen, like the clock" value={w.alarm.enabled} onChange={(v) => { alarm({ enabled: v }); if (v && overlaySupported() && !canOverlay()) openOverlaySettings(); }} /> : null}
        {toneSupported() && w.alarm.enabled ? <SettingRow icon="⏭️" title="Next alarm" sub={nextAlarmAt() ? 'Booked on this phone' : 'None booked: check the hours, days and goal'} value={nextAlarmAt() ? new Date(nextAlarmAt()).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : '-'} chevron={false} /> : null}
        {toneSupported() && w.alarm.enabled && needsAutostart() ? <SettingRow icon="🚀" title="Allow Autostart" sub="This phone may stop alarms after a restart until it is allowed" onPress={openAutostartSettings} /> : null}
        {toneSupported() && w.alarm.enabled ? <SettingRow icon="🎵" title="Alarm ringtone" sub="Water and medicine alarms" value={toneName} onPress={() => { setAlarmOpen(false); setTones(true); }} /> : null}
        {overlaySupported() && w.alarm.enabled ? <SettingRow icon="📱" title="Full screen while I use the phone" sub={canOverlay() ? 'Allowed: the alarm opens over whatever you are doing' : 'Needed: tap, then allow "Display over other apps"'} value={canOverlay() ? 'On' : 'Off'} onPress={openOverlaySettings} /> : null}
        {fullScreenSupported() && w.alarm.enabled && !canFullScreen() ? <SettingRow icon="🔒" title="Full screen on the lock screen" sub='Needed: tap, then allow full screen notifications' value="Off" onPress={openFullScreenSettings} /> : null}
        {toneSupported() && w.alarm.enabled ? <PickRow icon="🥤" title="Drinking time" value={w.alarm.drinkSec} display={`${w.alarm.drinkSec} s`} options={[30, 60, 90, 120].map((x) => ({ key: x, label: `${x} s` }))} onSelect={(x) => alarm({ drinkSec: x })} /> : null}
        {toneSupported() && w.alarm.enabled ? <PickRow icon="😴" title="Snooze" value={w.alarm.snoozeMin} display={`${w.alarm.snoozeMin} min`} options={[5, 10, 15, 30].map((x) => ({ key: x, label: `${x} min` }))} onSelect={(x) => alarm({ snoozeMin: x })} /> : null}
        {toneSupported() && w.alarm.enabled ? <SwitchRow icon="🔁" title="Keep ringing" sub="Rings until you tap a button (up to 2 minutes); off: 20 seconds" value={w.alarm.repeat} onChange={(v) => alarm({ repeat: v })} /> : null}
        {toneSupported() && w.alarm.enabled ? <PickRow icon="🔊" title="Alarm volume" value={w.alarm.volume > 0 ? Math.max(25, Math.min(100, Math.round(vol / 25) * 25)) : 0} display={w.alarm.volume > 0 ? `${vol}%` : 'Phone setting'} options={[{ key: 0, label: "Don't change my phone's alarm volume" }, ...[25, 50, 75, 100].map((p) => ({ key: p, label: `${p}%` }))]} onSelect={(p) => { if (p > 0) { setAlarmVolume(p); setVol(p); } alarm({ volume: p }); previewTone(w.alarm.uri); }} /> : null}
        </Group>
      </Detail>

      <Detail open={hours} title="Reminder hours and days" onClose={() => setHours(false)}>
        {(() => {
          const q = toolQuietOf(w.quiet);
          return (
            <>
              <Card>
                <Row>
                  <View style={{ flex: 1 }}><TimeField label="From" value={w.remind.from} onChange={(v) => remind({ from: v })} /></View>
                  <View style={{ flex: 1 }}><TimeField label="Until" value={w.remind.to} onChange={(v) => remind({ to: v })} /></View>
                </Row>
                <Text style={{ color: c.text, fontWeight: '600', fontSize: 15, marginBottom: 8 }}>On which days?</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {ALL_DAYS.map((d) => <Chip key={d} label={weekdayShort(d)} on={remindDaysOf(w).includes(d)} onPress={() => setWater((x) => toggleRemindDay(x, d))} />)}
                </View>
              </Card>
              <Group>
                <SwitchRow title="Stop once I reach my goal" value={w.remind.stopAtGoal} onChange={(v) => remind({ stopAtGoal: v })} />
                <SwitchRow title="Quiet time" sub={q.enabled ? `${q.from} – ${q.to}` : 'No reminders late at night'} value={q.enabled} onChange={(v) => setWater((x) => ({ ...withDefaults(x), quiet: withQuiet(x?.quiet, { enabled: v }) }))} />
                {q.enabled ? <PickRow title="Quiet from" value={q.from} options={['20:00', '21:00', '22:00', '23:00'].map((x) => ({ key: x, label: x }))} onSelect={(v) => setWater((x) => ({ ...withDefaults(x), quiet: withQuiet(x?.quiet, { from: v }) }))} /> : null}
                {q.enabled ? <PickRow title="Quiet until" value={q.to} options={['05:00', '06:00', '07:00', '08:00'].map((x) => ({ key: x, label: x }))} onSelect={(v) => setWater((x) => ({ ...withDefaults(x), quiet: withQuiet(x?.quiet, { to: v }) }))} /> : null}
              </Group>
            </>
          );
        })()}
      </Detail>

      <Detail open={tones} title="Ringtone" onClose={() => { stopPreview(); setTones(false); setAlarmOpen(true); }}>
        <Group footer="Tap a tone to hear it and use it. Changes the phone's alarm volume too.">
          <SettingRow title="Phone default alarm" value={!w.alarm.uri ? '✓' : ''} chevron={false} onPress={() => { previewTone(defaultTone()); alarm({ uri: '', title: '' }); }} />
          {listTones().map((x) => (
            <SettingRow key={x.uri} title={x.title} sub={x.kind} value={w.alarm.uri === x.uri ? '✓' : ''} chevron={false} onPress={() => { previewTone(x.uri); alarm({ uri: x.uri, title: x.title }); }} />
          ))}
        </Group>
      </Detail>

      <Group title="Your data" footer="Everything you enter stays on this phone.">
        {privacyScreenSupported() ? <SwitchRow icon="🙈" title="Hide in screenshots and recent apps" sub="Blocks screenshots and blanks the app's preview. Turn it off to take screenshots" value={!!db.settings?.privacyScreen} onChange={(v) => set({ privacyScreen: v })} /> : null}
        {lockOk || db.settings?.appLock ? <SwitchRow icon="🔒" title="Lock the app" sub="Ask for your fingerprint, face or phone PIN when the app opens" value={!!db.settings?.appLock} onChange={lockApp} /> : null}
        <SettingRow icon="💾" title="Backup and restore" sub={db.settings?.backupLast ? `Last backup ${new Date(db.settings.backupLast).toLocaleDateString([], { day: 'numeric', month: 'short' })}` : 'Save your data, or bring it back'} onPress={() => setBackupOpen(true)} />
      </Group>

      <Detail open={backupOpen} title="Backup and restore" onClose={() => { setBackupOpen(false); setNote(''); }}>
        <Group footer={note || 'Backups hold everything, with photos. You can lock them with a password.'}>
          <BackupRows onMessage={setNote} />
        </Group>
      </Detail>

      <Group title="App">
        <SettingRow icon="❤️" title="Health Tracker" value={`Version ${APP_VERSION}`} chevron={false} />
        <UpdateRow onMessage={setNote} />
      </Group>
      <View><Text style={{ color: c.dim, fontSize: 13, textAlign: 'center' }}>{t('These are general guides, not medical advice.')}</Text></View>
    </Screen>
  );
}
