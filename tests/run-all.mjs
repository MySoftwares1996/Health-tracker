/**
 * Runs every suite in tests/suites, each in its own node process (same loader as tests/one.mjs).
 * The logic bundle was cut out of the larger My Personal Tracker app, and some of its suites also check files that
 * stayed behind there (screens, notification booking, backup). A suite that stops because such a file is missing is
 * reported as "skipped" rather than failed; any real failed check fails the run.
 */
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const suites = readdirSync(path.join(here, 'suites')).filter((f) => f.endsWith('.mjs')).sort();
let passed = 0; let failed = 0; const skipped = []; const broken = [];
for (const s of suites) {
  const r = spawnSync(process.execPath, [path.join(here, 'one.mjs'), `suites/${s}`], { encoding: 'utf8' });
  const out = `${r.stdout}\n${r.stderr}`;
  const sum = /(\d+) passed, (\d+) failed/.exec(out);
  const missing = /ERR_MODULE_NOT_FOUND|ENOENT: no such file/.test(out);
  if (sum) {
    passed += Number(sum[1]); failed += Number(sum[2]);
    const fails = out.split('\n').filter((l) => l.startsWith('  FAIL'));
    console.log(`${Number(sum[2]) ? 'FAIL' : 'ok  '} ${s}: ${sum[1]} passed, ${sum[2]} failed`);
    fails.forEach((l) => console.log(`       ${l.trim()}`));
    if (Number(sum[2])) broken.push(s);
  } else if (missing) {
    const m = /Cannot find module '([^']+)'|no such file or directory, open '([^']+)'/.exec(out);
    skipped.push(s);
    console.log(`skip ${s}: needs ${path.relative(path.join(here, '..'), m?.[1] || m?.[2] || 'a file from the main app')}`);
  } else {
    broken.push(s);
    console.log(`FAIL ${s}: crashed\n${out.split('\n').slice(-12).join('\n')}`);
  }
}
console.log(`\n${passed} checks passed, ${failed} failed; ${skipped.length} suite(s) skipped (need files from the main app)`);
if (broken.length) { console.log(`Failing suites: ${broken.join(', ')}`); process.exit(1); }
