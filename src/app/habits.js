import React, { useEffect, useState } from 'react';
import { Alert, Platform, View } from 'react-native';
import { useSection } from '../state/store';
import { Screen, Card, T, Row, Btn, Chip, Choice, Field, ListItem, Stat, Pill, useTheme, t } from '../ui/kit';
import Detail from '../ui/Detail';
import { Glyph } from '../ui/icons';
import { KINDS, ICONS, RADII, makeHabit, makePlace, mark, statusOn, streak, bestStreak, lastDays, pruneLog, dayKey, alertsFor } from '../logic/habitCore';
import { askPlacesPermission, hereNow, readPlaceAlerts } from '../services/places';
import { weekdayShort } from '../logic/dateText';

/** Ideas for a first habit; each fills in the form below. */
const STARTERS = [
  { name: 'No smoking', icon: '🚭', kind: 'quit' },
  { name: 'Less sugar', icon: '🍬', kind: 'quit' },
  { name: 'Walk 20 minutes', icon: '🏃', kind: 'build' },
  { name: 'Read 10 pages', icon: '📖', kind: 'build' },
  { name: 'Sleep by 11 pm', icon: '😴', kind: 'build' },
  { name: 'Phone off at night', icon: '📵', kind: 'quit' },
];

export default function Habits() {
  const [habits, setHabits] = useSection('habits');
  const c = useTheme();
  const [view, setView] = useState(null);
  const [form, setForm] = useState({ name: '', icon: '🚭', kind: 'quit' });
  const [error, setError] = useState('');
  const [place, setPlace] = useState(null);          // the place form: { habitId, label, radius, message, lat, lng }
  const [placeMsg, setPlaceMsg] = useState('');
  const [alerts, setAlerts] = useState([]);
  useEffect(() => { readPlaceAlerts().then(setAlerts); }, []);
  const hb = { items: [], places: [], log: {}, ...(habits || {}) };
  const today = dayKey();

  const add = () => {
    const r = makeHabit(form);
    if (r.error) { setError(t(r.error)); return; }
    setHabits((x) => ({ ...hb, ...(x || {}), items: [...(x?.items || []), r.habit] }));
    setForm({ name: '', icon: form.icon, kind: form.kind });
    setError('');
  };
  const remove = (h) => Alert.alert(t('Delete this habit?'), h.name, [
    { text: t('Cancel'), style: 'cancel' },
    { text: t('Delete'), style: 'destructive', onPress: () => setHabits((x) => { const items = (x.items || []).filter((i) => i.id !== h.id); return { ...x, items, places: (x.places || []).filter((p) => p.habitId !== h.id), log: pruneLog(x.log, items) }; }) },
  ]);
  const DOT = { ok: c.ok, slip: c.danger };

  const locate = async () => {
    setPlaceMsg(t('Finding where you are…'));
    try { const here = await hereNow(); if (here) { setPlace((p) => ({ ...p, ...here })); setPlaceMsg(t('Location set to where you are now.')); } else setPlaceMsg(t('Location is off or not allowed.')); }
    catch { setPlaceMsg(t('Could not get your location. Try again outside or near a window.')); }
  };
  const savePlace = async () => {
    const r = makePlace(place);
    if (r.error) { setPlaceMsg(t(r.error)); return; }
    let allowed = false;
    try { allowed = await askPlacesPermission(); } catch { allowed = false; }
    setHabits((x) => ({ ...x, places: [...(x.places || []), r.place] }));
    setPlace(null);
    setPlaceMsg(allowed ? '' : t('Saved. To be warned when you arrive, allow location "Always" for this app in the phone settings.'));
  };

  return (
    <Screen edges={[]}>
      {hb.items.length ? hb.items.map((h) => {
        const st = statusOn(hb.log, h.id, today);
        const set = (v) => setHabits((x) => ({ ...x, log: mark(x.log, h.id, today, v) }));
        return (
          <Card key={h.id}>
            <ListItem icon={h.icon} title={h.name} sub={`${t(h.kind === 'quit' ? 'Quitting' : 'Building')} · 🔥 ${streak(h.id, hb.log, today)} ${t('days')} · ${t('best')} ${bestStreak(h.id, hb.log)}`}
              onPress={() => setView(h)} right={<Glyph name="chevron-forward" size={18} color={c.dim} />} />
            <Row style={{ justifyContent: 'space-between', marginVertical: 8 }}>
              {lastDays(h.id, hb.log, today, 7).map((d) => {
                const [y, m, dd] = d.key.split('-').map(Number);
                return (
                  <View key={d.key} style={{ alignItems: 'center' }}>
                    <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: DOT[d.status] || c.track }} />
                    <T small dim>{weekdayShort(new Date(y, m - 1, dd).getDay())}</T>
                  </View>
                );
              })}
            </Row>
            {(hb.places || []).filter((p) => p.habitId === h.id).map((p) => (
              <ListItem key={p.id} icon="📍" title={p.label} sub={`${p.radius} m · ${alertsFor(alerts, p.id)} ${t('alerts in 7 days')}${p.message ? ` · ${p.message}` : ''}`}
                right={(
                  <Row>
                    <Btn small kind={p.enabled !== false ? 'primary' : 'plain'} title={p.enabled !== false ? 'On' : 'Off'} onPress={() => setHabits((x) => ({ ...x, places: x.places.map((y) => (y.id === p.id ? { ...y, enabled: y.enabled === false } : y)) }))} />
                    <Btn small kind="plain" title="✕" onPress={() => setHabits((x) => ({ ...x, places: x.places.filter((y) => y.id !== p.id) }))} />
                  </Row>
                )} />
            ))}
            {place?.habitId === h.id ? (
              <View style={{ marginTop: 8 }}>
                <Field label="Place name" value={place.label} onChangeText={(v) => setPlace((p) => ({ ...p, label: v }))} placeholder="e.g. Tea shop" />
                <Row style={{ marginBottom: 8 }}>
                  <Btn small kind="plain" title={place.lat ? '📍 Location set ✓' : '📍 Use where I am now'} onPress={locate} />
                  {RADII.map((r) => <Chip key={r} label={`${r} m`} on={place.radius === r} onPress={() => setPlace((p) => ({ ...p, radius: r }))} />)}
                </Row>
                <Field label="Message (optional)" value={place.message} onChangeText={(v) => setPlace((p) => ({ ...p, message: v }))} />
                <Row><Btn small title="Save place" onPress={savePlace} /><Btn small kind="plain" title="Cancel" onPress={() => { setPlace(null); setPlaceMsg(''); }} /></Row>
              </View>
            ) : Platform.OS !== 'web' ? <Btn small kind="plain" title="+ Warn me at a place" onPress={() => { setPlace({ habitId: h.id, label: '', radius: RADII[1], message: '' }); setPlaceMsg(''); }} style={{ alignSelf: 'flex-start', marginBottom: 8 }} /> : null}
            {placeMsg && (place?.habitId === h.id || !place) ? <T small dim>{placeMsg}</T> : null}
            <Row>
              <Btn style={{ flex: 1 }} kind={st === 'ok' ? 'primary' : 'plain'} title={h.kind === 'quit' ? 'Stayed clean today' : 'Done today'} onPress={() => set('ok')} />
              <Btn style={{ flex: 1 }} kind={st === 'slip' ? 'danger' : 'plain'} title={h.kind === 'quit' ? 'Slipped' : 'Missed'} onPress={() => set('slip')} />
            </Row>
          </Card>
        );
      }) : (
        <Card title="Start with one">
          <T dim style={{ marginBottom: 10 }}>Small, clear habits stick best. Tap one to fill it in below, then change it if you like.</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {STARTERS.map((x) => <Chip key={x.name} label={`${x.icon} ${x.name}`} on={form.name === x.name} onPress={() => setForm(x)} />)}
          </View>
        </Card>
      )}

      <Card title="New habit">
        <Choice options={KINDS} value={form.kind} onChange={(v) => setForm((f) => ({ ...f, kind: v }))} />
        <Field label="Name" value={form.name} onChangeText={(v) => setForm((f) => ({ ...f, name: v }))} placeholder={form.kind === 'quit' ? 'e.g. Smoking' : 'e.g. Morning walk'} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
          {ICONS.map((i) => <Chip key={i} label={i} on={form.icon === i} onPress={() => setForm((f) => ({ ...f, icon: i }))} />)}
        </View>
        {error ? <T color={c.danger}>{error}</T> : null}
        <Btn title="Add habit" onPress={add} />
      </Card>
      <Detail open={!!view} title={view?.name || 'Habit'} onClose={() => setView(null)}>
        {view ? (() => {
          const h = hb.items.find((x) => x.id === view.id) || view;
          const days = lastDays(h.id, hb.log, today, 28);
          const okDays = days.filter((d) => d.status === 'ok').length;
          const slips = days.filter((d) => d.status === 'slip').length;
          const places = (hb.places || []).filter((p) => p.habitId === h.id);
          return (
            <>
              <Card>
                <Row style={{ marginBottom: 12 }}><Pill text={h.kind === 'quit' ? 'Quitting' : 'Building'} tone="info" /></Row>
                <Row><Stat label="Days in a row" value={String(streak(h.id, hb.log, today))} /><Stat label="Best run" value={String(bestStreak(h.id, hb.log))} /></Row>
              </Card>
              <Card title="Last 4 weeks">
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {days.map((d) => <View key={d.key} accessibilityLabel={`${d.key}: ${d.status || 'not marked'}`} style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: d.status === 'ok' ? c.ok : d.status === 'slip' ? c.danger : c.chip, alignItems: 'center', justifyContent: 'center' }}><T small color={d.status ? '#fff' : c.dim}>{Number(d.key.slice(8))}</T></View>)}
                </View>
                <T dim small style={{ marginTop: 10 }}>{`${okDays} good days · ${slips} ${h.kind === 'quit' ? 'slips' : 'missed'} in the last 4 weeks. Green is good, red is a slip, grey is not marked.`}</T>
              </Card>
              {places.length ? <Card title="Places that warn you">{places.map((p) => <ListItem key={p.id} icon="📍" title={p.label} sub={`${p.radius} m · ${p.enabled !== false ? 'On' : 'Off'}`} />)}</Card> : null}
              <Btn kind="danger" title="Delete this habit" onPress={() => { setView(null); remove(h); }} />
            </>
          );
        })() : null}
      </Detail>
    </Screen>
  );
}
