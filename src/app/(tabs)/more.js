import React from 'react';
import { router } from 'expo-router';
import { useStore } from '../../state/store';
import { Screen, Title, Card, ListItem, T, t } from '../../ui/kit';
import { flagged } from '../../logic/healthMeasures';
import { todaySummary } from '../../logic/habitCore';
import { nextReminderText } from '../../logic/walkCore';
import { trf } from '../../logic/i18n';
import { normalize as emergencyOf } from '../../logic/emergencyCore';
import { summary as docSummary, withDefaults as docsOf } from '../../logic/documentCore';
import { nextRenewal, renewalWords } from '../../logic/insuranceCore';
import { familyPeople } from '../../logic/familyCore';
import * as Updates from 'expo-updates';

export default function More() {
  const { db, error } = useStore();
  const flags = flagged(db).length;
  const hs = todaySummary(db.habits);
  const e = emergencyOf(db.emergency);
  const docs = docSummary(docsOf(db.documents).items);
  const policy = nextRenewal(db.insurance?.policies || []);
  const family = familyPeople(db).length;
  const records = (db.healthRecords?.patients || []).reduce((n, p) => n + (p.doctors || []).reduce((m, d) => m + (d.prescriptions?.length || 0) + (d.reports?.length || 0) + (d.vaccinations?.length || 0), 0), 0);
  const labs = (db.healthMeasures?.reports || []).length;
  const { isUpdatePending } = Updates.useUpdates();
  const go = (p) => () => router.push(p);
  return (
    <Screen>
      <Title>More</Title>
      {error ? <Card><T color="#FF3B30">{error}</T></Card> : null}
      <Card>
        <ListItem icon="🩺" title="Health Measures" sub={flags ? `${flags} ${t('readings to watch')}` : t('Blood pressure, sugar, weight and more')} onPress={go('/measures')} />
        <ListItem icon="📈" title="Health dashboard" sub="Weeks, streaks, weight, blood pressure, sleep" onPress={go('/dashboard')} />
        <ListItem icon="🎯" title="Habits" sub={hs ? `${hs.done}/${hs.total} ${t('done today')}` : t('Quit or build a habit')} onPress={go('/habits')} />
        <ListItem icon="🚶" title="Walking reminders" sub={nextReminderText(db.walk, new Date(), t, trf)} onPress={go('/walk')} />
      </Card>
      <Card>
        <ListItem icon="🆘" title="Emergency card" sub={e.bloodGroup ? `${t('Blood group')} ${e.bloodGroup}` : t('Blood group, allergies, people to call')} onPress={go('/emergency')} />
        <ListItem icon="📄" title="Doctor report" sub="A PDF summary to share" onPress={go('/report')} />
        <ListItem icon="📚" title="Health guide" sub="What is normal for you, diabetes and heart risk" onPress={go('/guide')} />
      </Card>
      <Card>
        <ListItem icon="👨‍👩‍👧" title="Family" sub={`${family} ${t(family === 1 ? 'person' : 'people')}`} onPress={go('/family')} />
        <ListItem icon="🗂️" title="Health Records" sub={records ? `${records} ${t('records')}` : t('Prescriptions, reports, vaccinations')} onPress={go('/records')} />
        <ListItem icon="🧪" title="Lab reports" sub={labs ? `${labs} ${t('reports')}` : t('Compare two reports')} onPress={go('/labs')} />
        <ListItem icon="🪪" title="Documents" sub={docs.total ? `${docs.total}${docs.expired ? ` · ${docs.expired} ${t('expired')}` : ''}${docs.soon ? ` · ${docs.soon} ${t('expiring soon')}` : ''}` : t('Passport, licence, PUC…')} onPress={go('/documents')} />
        <ListItem icon="🛡️" title="Insurance" sub={policy ? `${[policy.insurer, policy.name].filter(Boolean).join(' ')} · ${t(renewalWords(policy))}` : t('Policies, renewals, cover check')} onPress={go('/insurance')} />
      </Card>
      <Card>
        <ListItem icon="👤" title="Profile & goals" sub="Age, height, weight, language" onPress={go('/profile')} />
        <ListItem icon="⬇️" title="App updates" sub={isUpdatePending ? t('An update is ready') : t('Check for a new version')} onPress={go('/updates')} />
      </Card>
      <T dim small style={{ textAlign: 'center' }}>Everything stays on this phone. Ranges are general guides, not a diagnosis.</T>
    </Screen>
  );
}
