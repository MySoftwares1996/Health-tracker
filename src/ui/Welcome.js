import React, { useState } from 'react';
import { plausibleHeight, plausibleWeight, canTypeHeight, canTypeWeight } from '../logic/bodyLimits';
import { Alert, Pressable, View } from 'react-native';
import { useStore } from '../state/store';
import Logo from './Logo';
import { Screen, Card, T, Row, Btn, Choice, Field, Note, Beat, t } from './kit';
import { dobFromAge } from '../logic/healthStandards';
import { pickBackup, prepareImport, chooseBackupFolder, readNewestBackup, restoreFolderSupported } from '../services/backup';
import { usePasswordPrompt } from './PasswordPrompt';
import { applyBackup } from '../logic/backupFile';

const STEPS = 3;

/** Shown once, before anything else: start fresh or bring a saved backup back; then a name, a little about the person (so goals fit), and what the app will ask for. */
export default function Welcome() {
  const { update, blocked, unblock } = useStore();
  const { ask, element } = usePasswordPrompt();
  const askOpen = () => ask({ title: 'This backup has a password', message: 'Type the password you chose when you made it.', okText: 'Open' });
  const [mode, setMode] = useState('choose');          // 'choose' (start fresh or restore) | 'setup'
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [gender, setGender] = useState('');
  const [age, setAge] = useState('');
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');

  /** Brings a saved backup back and skips the questions. `folder` (when the backup came from a folder) stays the automatic backup folder. */
  const bringBack = async (read, folder = null) => {
    setProblem('');
    try {
      const got = await read();
      if (!got) return;
      setBusy(true);
      const { data } = await prepareImport(got);
      if (blocked) unblock();
      update((d) => ({ ...applyBackup(d, data, 'replace'), settings: { ...d.settings, welcomed: true, ...(folder ? { backupFolder: folder, backupAuto: 'daily', backupFiles: [], backupError: '' } : {}) } }));
    } catch (e) {
      setProblem(e?.message || 'Could not read the backup. Pick the file you saved with Save a backup.');
      setBusy(false);
    }
  };
  const restore = () => bringBack(() => pickBackup(askOpen));
  /** Pick the folder the backups were saved in: the newest one comes back, and the folder keeps backing up from now on. */
  // With data that could not be read, a fresh start replaces it (a copy of the unreadable data stays in the app's files), so it asks first.
  const startFresh = () => {
    if (!blocked) { setMode('setup'); return; }
    Alert.alert(t('Start over?'), t('Your saved data could not be read. Starting fresh lets the app save again, but the unreadable data is replaced. A copy of it stays in the app files.'), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Start fresh'), style: 'destructive', onPress: () => { unblock(); setMode('setup'); } },
    ]);
  };
  const restoreFolder = async () => {
    setProblem('');
    try {
      const folder = await chooseBackupFolder(null);
      if (folder) await bringBack(() => readNewestBackup(folder, askOpen), folder);
    } catch (e) { setProblem(e?.message || 'Could not open the folder.'); }
  };

  const finish = () => {
    const years = Number(age);
    update((d) => ({
      ...d,
      profile: { ...d.profile, displayName: name.trim() || d.profile?.displayName || '', ...(gender ? { gender } : {}), ...(years > 0 && years < 120 ? { dob: dobFromAge(years, 'years').slice(0, 10) } : {}) },
      steps: { ...d.steps, ...(plausibleHeight(height) ? { heightCm: plausibleHeight(height) } : {}), ...(plausibleWeight(weight) ? { weightKg: plausibleWeight(weight) } : {}) },
      settings: { ...d.settings, welcomed: true },
    }));
  };

  if (mode === 'choose') {
    return (
      <Screen edges={['top', 'bottom']}>
        <View style={{ alignItems: 'center', marginTop: 12, marginBottom: 8 }}><Beat><Logo size={88} /></Beat></View>
        <T bold style={{ fontSize: 32, marginBottom: 6 }}>{`${t('Welcome')} 👋`}</T>
        <T dim style={{ marginBottom: 18 }}>Your health, every day: steps, water, medicines and more. How would you like to begin?</T>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Start fresh')} disabled={busy} onPress={startFresh}>
          <Card>
            <T bold style={{ fontSize: 22, marginBottom: 4 }}>✨ Start fresh</T>
            <T dim>A new setup: your name, a little about you, and the permissions the app needs.</T>
          </Card>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Restore from backup')} disabled={busy} onPress={restore}>
          <Card>
            <T bold style={{ fontSize: 22, marginBottom: 4 }}>{busy ? '⏳ Restoring…' : '♻️ Restore from backup'}</T>
            <T dim>Pick your backup file (for example health-backup-….json from Google Drive). Your readings, medicines, records and settings come back as they were.</T>
          </Card>
        </Pressable>
        {restoreFolderSupported() ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Restore the newest backup from a folder" disabled={busy} onPress={restoreFolder}>
            <Card>
              <T bold style={{ fontSize: 20, marginBottom: 4 }}>📁 Newest backup from a folder</T>
              <T dim>Pick the folder (Google Drive or the phone). The latest backup in it comes back, and the folder keeps backing up from now on.</T>
            </Card>
          </Pressable>
        ) : null}
        {problem ? <Note tone="danger">{problem}</Note> : null}
        {element}
        <T dim small style={{ textAlign: 'center', marginTop: 6 }}>You will still be asked to allow steps and notifications afterwards: the phone never restores permissions from a backup.</T>
      </Screen>
    );
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={{ alignItems: 'center', marginTop: 12, marginBottom: 8 }}>
        <Beat><Logo size={88} /></Beat>
        <T dim style={{ marginTop: 12 }}>{`${step + 1} / ${STEPS}`}</T>
      </View>

      {step === 0 ? (
        <Card>
          <T bold style={{ fontSize: 26, marginBottom: 6 }}>Welcome!</T>
          <T dim style={{ marginBottom: 16 }}>This app helps you look after your health every day: steps, water, medicines and more.</T>
          <Field label="What should we call you?" value={name} onChangeText={setName} placeholder="Your name" />
        </Card>
      ) : null}

      {step === 1 ? (
        <Card>
          <T bold style={{ fontSize: 26, marginBottom: 6 }}>A little about you</T>
          <T dim style={{ marginBottom: 16 }}>This helps the app suggest a good daily goal for steps and water. You can skip it and fill it in later.</T>
          <T bold style={{ marginBottom: 8 }}>I am</T>
          <Choice options={[{ key: 'male', label: 'Male' }, { key: 'female', label: 'Female' }]} value={gender} onChange={setGender} />
          <Field label="Age (years)" value={age} onChangeText={setAge} keyboardType="number-pad" />
          <Row>
            <View style={{ flex: 1 }}><Field label="Height (cm)" value={height} onChangeText={(v) => { if (canTypeHeight(v)) setHeight(v); }} keyboardType="decimal-pad" /></View>
            <View style={{ flex: 1 }}><Field label="Weight (kg)" value={weight} onChangeText={(v) => { if (canTypeWeight(v)) setWeight(v); }} keyboardType="decimal-pad" /></View>
          </Row>
        </Card>
      ) : null}

      {step === 2 ? (
        <Card>
          <T bold style={{ fontSize: 26, marginBottom: 6 }}>Almost ready</T>
          <T dim style={{ marginBottom: 16 }}>The phone will now ask you for two permissions. Please tap Allow for both.</T>
          <Note icon="👣">To count your steps. Tap Allow for physical activity and for Health Connect.</Note>
          <Note icon="🔔">To remind you about medicines and water.</Note>
          <T dim small>Everything you enter stays on this phone.</T>
        </Card>
      ) : null}

      <Row style={{ marginTop: 6 }}>
        <Btn kind="plain" title="Back" onPress={() => (step > 0 ? setStep(step - 1) : setMode('choose'))} style={{ flex: 1 }} />
        {step < STEPS - 1
          ? <Btn title={step === 1 && !age && !gender ? 'Skip' : 'Next'} onPress={() => setStep(step + 1)} style={{ flex: 2 }} />
          : <Btn kind="good" title="Start" onPress={finish} style={{ flex: 2 }} />}
      </Row>
      <T dim small style={{ textAlign: 'center', marginTop: 12 }}>{t('You can change all of this later.')}</T>
    </Screen>
  );
}
