import React from 'react';
import { View } from 'react-native';
import { openPage } from '../../ui/openPage';
import { Screen, Title, Tile } from '../../ui/kit';

const go = (path) => () => openPage(path);
const Grid = ({ children }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 6 }}>{children}</View>;

/** Everything the app can do, in plain words, in big buttons. */
export default function Others() {
  return (
    <Screen>
      <Title sub="Tap what you need">Others</Title>

      <Grid>
        <Tile icon="🎯" title="Habits" sub="Build good habits, quit bad ones" onPress={go('/habits')} />
        <Tile icon="💊" title="Medicines" sub="Doses, reminders and stock" onPress={go('/medicines')} />
        <Tile icon="🩺" title="Body health" sub="Readings, charts, what is normal" onPress={go('/body')} />
        <Tile icon="🗂️" title="Medical records" sub="Visits, blood tests, doctor summary" onPress={go('/medical')} />
        <Tile icon="👨‍👩‍👧" title="Family and emergency" sub="Everyone in one place, who to call" onPress={go('/people')} />
        <Tile icon="🪪" title="Papers and insurance" sub="Passport, licence, policies" onPress={go('/papers')} />
      </Grid>
    </Screen>
  );
}
