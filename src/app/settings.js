import React from 'react';
import { Platform, View } from 'react-native';
import Constants from 'expo-constants';
import { useStore } from '../state/store';
import Logo from '../ui/Logo';
import UpdatesCard from '../ui/UpdatesCard';
import { Screen, Card, T, Row, Choice, Toggle, Note, t } from '../ui/kit';
import { LANGUAGES } from '../logic/i18n';

export default function Settings() {
  const { db, update } = useStore();
  const set = (x) => update((d) => ({ ...d, settings: { ...d.settings, ...x } }));
  return (
    <Screen edges={[]}>
      <Card>
        <Row style={{ gap: 14 }}>
          <Logo size={64} />
          <View>
            <T bold style={{ fontSize: 20 }}>Health Tracker</T>
            <T dim small>{`${t('Version')} ${Constants.expoConfig?.version || ''}`}</T>
          </View>
        </Row>
      </Card>

      <Card title="Language">
        <Choice options={LANGUAGES} value={db.settings?.language || 'en'} onChange={(v) => set({ language: v })} />
      </Card>

      <Card title="Steps">
        <Toggle label="Count my steps" value={db.settings?.countSteps !== false} onValueChange={(v) => set({ countSteps: v })} />
        {Platform.OS === 'android' ? (
          <View style={{ marginTop: 12 }}>
            <T bold>Where should steps come from?</T>
            <T small dim style={{ marginBottom: 8 }}>Pick Phone to show the same number as your phone.</T>
            <Choice options={[{ key: 'system', label: 'Phone' }, { key: 'app', label: 'This app only' }]} value={db.settings?.stepSource === 'app' ? 'app' : 'system'} onChange={(v) => set({ stepSource: v })} />
          </View>
        ) : null}
      </Card>

      <UpdatesCard />
      <Note icon="🔒">Everything you enter stays on this phone.</Note>
    </Screen>
  );
}
