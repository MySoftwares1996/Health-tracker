import { register } from 'node:module'; import fs from 'node:fs';
register('../loader.mjs', import.meta.url);
const AS = (await import('../stubs/async-storage.mjs')).default;
const kv = JSON.parse(fs.readFileSync(process.env.S + '/t/kv.json', 'utf8'));
await AS.multiSet(Object.entries(kv));
const { loadAll, assemble } = await import('../../src/logic/storeCore.js');
const { core, slices, corrupt } = await loadAll(); const db = assemble(core || {}, slices);
process.stdout.write(JSON.stringify({ corrupt: Object.keys(corrupt), profile: db.profile, settings: db.settings, water: db.water, medicines: db.medicines, steps: db.steps, documents: db.documents, habits: db.habits, readings: db.healthMeasures?.readings?.length }));
