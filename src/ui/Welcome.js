import React, { useState } from 'react';
import { View } from 'react-native';
import { useStore } from '../state/store';
import Logo from './Logo';
import { Screen, Card, T, Row, Btn, Choice, Field, Note, t } from './kit';
import { LANGUAGES, setLanguage } from '../logic/i18n';
import { dobFromAge } from '../logic/healthStandards';

const STEPS = 3;

/** Shown once, before anything else: a name, a little about the person (so goals fit), and what the app will ask for. */
export default function Welcome() {
  const { update } = useStore();
  const [step, setStep] = useState(0);
  const [lang, setLang] = useState('en');
  const [name, setName] = useState('');
  const [gender, setGender] = useState('');
  const [age, setAge] = useState('');
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');

  const pickLang = (v) => { setLang(v); setLanguage(v); };
  const finish = () => {
    const years = Number(age);
    update((d) => ({
      ...d,
      profile: { ...d.profile, displayName: name.trim() || d.profile?.displayName || '', ...(gender ? { gender } : {}), ...(years > 0 && years < 120 ? { dob: dobFromAge(years, 'years').slice(0, 10) } : {}) },
      steps: { ...d.steps, ...(Number(height) > 0 ? { heightCm: Number(height) } : {}), ...(Number(weight) > 0 ? { weightKg: Number(weight) } : {}) },
      settings: { ...d.settings, language: lang, welcomed: true },
    }));
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={{ alignItems: 'center', marginTop: 12, marginBottom: 8 }}>
        <Logo size={88} />
        <T dim style={{ marginTop: 12 }}>{`${step + 1} / ${STEPS}`}</T>
      </View>

      {step === 0 ? (
        <Card>
          <T bold style={{ fontSize: 26, marginBottom: 6 }}>Welcome!</T>
          <T dim style={{ marginBottom: 16 }}>This app helps you look after your health every day: steps, water, medicines and more.</T>
          <Field label="What should we call you?" value={name} onChangeText={setName} placeholder="Your name" />
          <T bold style={{ marginBottom: 8 }}>Language</T>
          <Choice options={LANGUAGES} value={lang} onChange={pickLang} />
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
            <View style={{ flex: 1 }}><Field label="Height (cm)" value={height} onChangeText={setHeight} keyboardType="decimal-pad" /></View>
            <View style={{ flex: 1 }}><Field label="Weight (kg)" value={weight} onChangeText={setWeight} keyboardType="decimal-pad" /></View>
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
        {step > 0 ? <Btn kind="plain" title="Back" onPress={() => setStep(step - 1)} style={{ flex: 1 }} /> : null}
        {step < STEPS - 1
          ? <Btn title={step === 1 && !age && !gender ? 'Skip' : 'Next'} onPress={() => setStep(step + 1)} style={{ flex: 2 }} />
          : <Btn kind="good" title="Start" onPress={finish} style={{ flex: 2 }} />}
      </Row>
      <T dim small style={{ textAlign: 'center', marginTop: 12 }}>{t('You can change all of this later.')}</T>
    </Screen>
  );
}
