#!/usr/bin/env node
// Version rules:  new APK build  -> 1.1.0, 1.2.0, 1.3.0 ...   (minor +1, patch back to 0)
//                 OTA update    -> 1.0.1, 1.0.2, 1.0.3 ...   (patch +1)
// version.json is the one source of truth. This script also writes app.json and src/version.js.
// The runtime version only changes with a new APK ("<major>.<minor>.0"), so every OTA update
// still reaches the APK it was built for.
//   node scripts/bump-version.js apk | ota | show
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (f) => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
const kind = process.argv[2] || 'show';
const v = read('version.json');

if (kind === 'apk') { v.minor += 1; v.patch = 0; }
else if (kind === 'ota') { v.patch += 1; }
else if (kind !== 'show') { console.error('Use: apk | ota | show'); process.exit(1); }

const version = `${v.major}.${v.minor}.${v.patch}`;
const runtime = `${v.major}.${v.minor}.0`;

if (kind !== 'show') {
  fs.writeFileSync(path.join(root, 'version.json'), `${JSON.stringify(v)}\n`);
  const app = read('app.json');
  app.expo.version = version;
  app.expo.runtimeVersion = runtime;
  fs.writeFileSync(path.join(root, 'app.json'), `${JSON.stringify(app, null, 2)}\n`);
  fs.writeFileSync(path.join(root, 'src/version.js'),
    `// Written by scripts/bump-version.js. Bundled with every update, so it shows the version you really run.\nexport const APP_VERSION = '${version}';\nexport const RUNTIME_VERSION = '${runtime}';\n`);
}
console.log(version);
