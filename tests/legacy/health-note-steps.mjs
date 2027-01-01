import fs from 'node:fs';
import { HEALTH_DISCLAIMER } from '../../src/logic/playCore.js';
import { STEPS_TITLE, STEPS_TEXT } from '../../src/logic/disclosureCore.js';
import { RELEASES } from '../../src/logic/releaseNotes.js';

const src = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

/** Play: a "not medical advice" note on the health screens, and the step disclosure before Android's dialog. */
export async function run({ ck, section }) {
  section('Health note on every health screen');
  ck('the note says it is not medical advice and to talk to a doctor', /not medical advice/.test(HEALTH_DISCLAIMER) && /doctor/.test(HEALTH_DISCLAIMER));
  for (const f of ['HealthDashboard', 'HealthMeasures', 'HealthRecords', 'Medicines']) {
    ck(`${f} shows the health note`, /<HealthNote \/>/.test(src(`src/screens/${f}.js`)));
  }
  ck('HealthRecords shows it on the family list and on a person\'s page', (src('src/screens/HealthRecords.js').match(/<HealthNote \/>/g) || []).length >= 2);

  section('Step-counting disclosure before Android\'s "Physical activity" dialog');
  ck('the disclosure says what, why, when closed and where the data goes', /step/.test(STEPS_TITLE.toLowerCase()) && /app is closed/.test(STEPS_TEXT) && /on this phone/.test(STEPS_TEXT) && /nothing is sent/.test(STEPS_TEXT));
  const d = src('src/disclosure.js');
  const body = d.slice(d.indexOf('export async function askActivityPermission'));
  ck('the disclosure comes before the system request, and only when not yet allowed', body.indexOf('PermissionsAndroid.check') < body.indexOf('askDisclosure(STEPS_TITLE') && body.indexOf('askDisclosure(STEPS_TITLE') < body.indexOf('PermissionsAndroid.request'));
  const direct = ['src/stepCounter.js', 'src/tracker.js', 'src/screens/Steps.js', 'src/screens/Settings.js'].filter((f) => /request\(PermissionsAndroid\.PERMISSIONS\.ACTIVITY_RECOGNITION/.test(src(f)));
  ck('nothing asks for ACTIVITY_RECOGNITION without the disclosure', direct.length === 0 || (console.log('   direct:', direct), false));
  ck('the Steps screen asks once per app run, not on every visit', /askedThisRun/.test(src('src/screens/Steps.js')));
  ck('Screen time explains usage access in the app before opening Android\'s page', /Allow usage access/.test(src('src/screens/ScreenTime.js')) && /nothing is sent anywhere/.test(src('src/screens/ScreenTime.js')));
  ck('What\'s new: the health note entry is among the newest', RELEASES.some((r) => r.id === '2027-01-21-health-note-steps-disclosure'));
}
