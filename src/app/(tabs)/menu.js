import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Screen, Title, Section, Tile } from '../../ui/kit';

const go = (path) => () => router.push(path);
const Grid = ({ children }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 6 }}>{children}</View>;

/** Everything the app can do, in plain words, in big buttons. */
export default function Menu() {
  return (
    <Screen>
      <Title sub="Tap what you need">Menu</Title>

      <Section>Every day</Section>
      <Grid>
        <Tile icon="🎯" title="Habits" sub="Build good habits, quit bad ones" onPress={go('/habits')} />
        <Tile icon="🚶" title="Walking reminders" sub="A nudge to go for a walk" onPress={go('/walk')} />
      </Grid>

      <Section>My health</Section>
      <Grid>
        <Tile icon="🩺" title="Body readings" sub="Blood pressure, sugar, weight" onPress={go('/measures')} />
        <Tile icon="🧪" title="Blood test results" sub="Compare two reports" onPress={go('/labs')} />
        <Tile icon="🗂️" title="Doctor visits" sub="Prescriptions, reports, vaccines" onPress={go('/records')} />
        <Tile icon="📈" title="Health charts" sub="How the last weeks went" onPress={go('/dashboard')} />
        <Tile icon="📚" title="What is normal for me" sub="Simple health guide" onPress={go('/guide')} />
        <Tile icon="📄" title="Share with my doctor" sub="Make a PDF summary" onPress={go('/report')} />
      </Grid>

      <Section>Family and papers</Section>
      <Grid>
        <Tile icon="👨‍👩‍👧" title="Family" sub="Everyone in one place" onPress={go('/family')} />
        <Tile icon="🆘" title="Emergency info" sub="Blood group, allergies, who to call" onPress={go('/emergency')} />
        <Tile icon="🪪" title="Important papers" sub="Passport, licence… with reminders" onPress={go('/documents')} />
        <Tile icon="🛡️" title="Insurance" sub="Policies and renewal dates" onPress={go('/insurance')} />
      </Grid>

      <Section>App</Section>
      <Grid>
        <Tile icon="👤" title="About me" sub="Age, height, weight, goals" onPress={go('/profile')} />
        <Tile icon="⚙️" title="Settings" sub="Language, steps, updates" onPress={go('/settings')} />
      </Grid>
    </Screen>
  );
}
