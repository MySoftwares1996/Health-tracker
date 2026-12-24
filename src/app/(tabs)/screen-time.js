import React, { useEffect, useRef, useState } from 'react';
import { AppState, View, Pressable } from 'react-native';
import { useStore } from '../../state/store';
import { Screen, Title, Card, T, Row, Btn, Ring, Stat, Bars, Progress, Choice, Collapse, Note, Empty, Pill, ListItem, useTheme, fmtNum, t } from '../../ui/kit';
import { Glyph } from '../../ui/icons';
import Detail from '../../ui/Detail';
import { usageSupported, hasUsageAccess, openUsageSettings, syncScreenTime } from '../../services/screenUsage';
import { shortDate, dateYear } from '../../logic/dateText';
import {
  GOAL_CHOICES, withDefaults, series, weekCompare, byCategory, limitRows, goalStatus, duration, shortDuration, suggestions, parseKey, dayKeyOf, appHistory, setLimit,
} from '../../logic/screenTimeCore';

/** Time on the phone, by day: the days saved in the app (for example from a backup), newest first. */
export default function ScreenTime() {
  const { db, update } = useStore();
  const c = useTheme();
  const st = withDefaults(db.screenTime);
  const keys = Object.keys(st.days).sort();
  const [pick, setPick] = useState(null);
  const [appKey, setAppKey] = useState(null);
  const [selKey, setSelKey] = useState(null);
  const [access, setAccess] = useState(() => hasUsageAccess());
  const latest = useRef(db);
  useEffect(() => { latest.current = db; }, [db]);
  // Coming back from the phone's settings: check again and read the days at once.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      const ok = hasUsageAccess();
      setAccess(ok);
      if (ok) syncScreenTime(() => latest.current, update).catch(() => {});
    });
    return () => sub.remove();
  }, [update]);
  const allow = usageSupported() && !access ? (
    <Card title="Let this app see your phone use">
      <T dim style={{ marginBottom: 12 }}>Android keeps how long each app was used. Turn on Usage access for Health Tracker and your days will fill in here by themselves. Nothing leaves your phone.</T>
      <Btn title="Turn on usage access" onPress={openUsageSettings} />
    </Card>
  ) : null;

  if (!keys.length) {
    return (
      <Screen>
      <Title>Screen time</Title>
        {allow}
        <Card><Empty icon="📱">No screen time saved yet. {usageSupported() ? 'Turn on usage access above and it will fill in.' : 'Import a backup in Settings → Backup to see your days here.'}</Empty></Card>
      </Screen>
    );
  }

  const idx = pick != null && keys.includes(pick) ? keys.indexOf(pick) : keys.length - 1;
  const anchor = keys[idx];                          // the last day of the week shown in the bars
  const week = series(st, anchor, 7);
  const key = selKey && week.some((x) => x.key === selKey && x.known) ? selKey : anchor;   // the day shown above
  const day = st.days[key];
  const g = goalStatus(day.screenMs, st.goalMin);
  const cmp = weekCompare(st, anchor);
  const cats = byCategory(day);
  const apps = day.apps.filter((a) => a.pkg !== '*other').slice(0, 8);
  const limits = limitRows(st, day);
  const tips = suggestions(st, parseKey(anchor), 4);
  const hours = day.hours.map((ms) => Math.round(ms / 60000));
  const peak = hours.indexOf(Math.max(...hours));
  const step = (n) => { setSelKey(null); setPick(keys[Math.min(keys.length - 1, Math.max(0, idx + n))]); };
  const todayKey = dayKeyOf(new Date());
  const tone = g.state === 'over' ? c.danger : g.state === 'near' ? c.warn : c.ok;
  const when = parseKey(key);
  const app = appKey ? appHistory(st, appKey, anchor, 7) : null;

  return (
    <Screen>
      <Title>Screen time</Title>
      {allow}
      <Row style={{ justifyContent: 'space-between', marginBottom: 10 }}>
        <Pressable accessibilityLabel="Earlier day" disabled={idx === 0} onPress={() => step(-1)} hitSlop={10} style={{ padding: 10, opacity: idx === 0 ? 0.3 : 1 }}><Glyph name="chevron-back" size={26} color={c.accent} /></Pressable>
        <View style={{ alignItems: 'center' }}>
          <T bold style={{ fontSize: 19 }}>{key === todayKey ? 'Today' : dateYear(when)}</T>
          <T dim small>{keys.length === 1 ? '1 day saved' : `${keys.length} days saved`}</T>
        </View>
        <Pressable accessibilityLabel="Later day" disabled={idx === keys.length - 1} onPress={() => step(1)} hitSlop={10} style={{ padding: 10, opacity: idx === keys.length - 1 ? 0.3 : 1 }}><Glyph name="chevron-forward" size={26} color={c.accent} /></Pressable>
      </Row>

      <Card>
        <View style={{ alignItems: 'center' }}>
          <Ring size={220} stroke={20} value={day.screenMs} goal={st.goalMin * 60000} color={tone} label={duration(day.screenMs)} sub={`of ${duration(st.goalMin * 60000)} goal`} />
          <T bold color={tone} style={{ fontSize: 18, marginTop: 12, textAlign: 'center' }}>
            {g.state === 'over' ? `${duration(g.over)} over your goal` : `${duration(g.left)} left in your goal`}
          </T>
        </View>
        <Row style={{ marginTop: 16 }}>
          <Stat label="Phone unlocks" value={fmtNum(day.unlocks)} />
          <Stat label="Pickups" value={fmtNum(day.pickups)} />
          <Stat label="Busiest hour" value={hours[peak] ? `${String(peak).padStart(2, '0')}:00` : '–'} />
        </Row>
      </Card>

      <Card title="That week">
        <Bars values={week.map((x) => Math.round(x.ms / 60000))} labels={week.map((x) => x.weekday)} goal={st.goalMin} color={c.accent} selected={week.findIndex((x) => x.key === key)}
          onSelect={(i) => { if (week[i].known) setSelKey(week[i].key); }} />
        <T dim small style={{ marginTop: 8 }}>Tap a day to see it.</T>
        <Row style={{ marginTop: 12 }}>
          <Stat label="Average a day" value={cmp.avgMs ? shortDuration(cmp.avgMs) : '–'} />
          <Stat label="Heaviest day" value={cmp.worst ? shortDuration(cmp.worst.ms) : '–'} />
        </Row>
        {cmp.changePct != null ? <T dim small style={{ marginTop: 10 }}>{`${cmp.changePct > 0 ? 'Up' : 'Down'} ${Math.abs(cmp.changePct)}% compared with the week before.`}</T> : null}
      </Card>

      <Card title={`${t('Most used apps')} · ${shortDate(parseKey(key))}`}>
        {apps.length ? apps.map((a) => (
          <Pressable key={a.pkg} accessibilityRole="button" accessibilityLabel={`${a.label}, ${duration(a.ms)}`} onPress={() => setAppKey(a.pkg)} style={({ pressed }) => ({ marginBottom: 14, opacity: pressed ? 0.55 : 1 })}>
            <Row style={{ justifyContent: 'space-between', marginBottom: 6 }}>
              <T bold style={{ flex: 1 }}>{a.label}</T>
              <T dim>{duration(a.ms)}</T>
              <Glyph name="chevron-forward" size={16} color={c.dim} />
            </Row>
            <Progress value={a.ms} goal={day.screenMs || a.ms} color={c.accent} />
          </Pressable>
        )) : <Empty icon="📱">No app details for this day.</Empty>}
      </Card>

      {cats.length ? (
        <Card title="What you used it for">
          {cats.map((x) => <ListItem key={x.key} icon={x.icon} title={x.label} sub={duration(x.ms)} right={<Pill text={`${Math.round(x.pct * 100)}%`} tone="info" />} />)}
        </Card>
      ) : null}

      {limits.length ? (
        <Card title="App limits">
          {limits.map((l) => <ListItem key={l.pkg} title={l.label} sub={`${duration(l.ms)} of ${duration(l.limitMin * 60000)}`} right={<Pill text={l.state === 'over' ? 'Over' : l.state === 'near' ? 'Close' : 'OK'} tone={l.state === 'over' ? 'danger' : l.state === 'near' ? 'warn' : 'ok'} />} />)}
        </Card>
      ) : null}

      {tips.length ? (
        <Card title="Ways to cut down">
          {tips.map((tip) => <ListItem key={tip.id} icon={tip.icon} title={tip.title} sub={[tip.stat, tip.body].filter(Boolean).join('. ')} />)}
        </Card>
      ) : null}

      <Detail open={!!app} title={app?.label || 'App'} onClose={() => setAppKey(null)}>
        {app ? (
          <>
            <Card>
              <T dim small>Last 7 days</T>
              <T bold style={{ fontSize: 30, marginBottom: 4 }}>{duration(app.totalMs)}</T>
              <T dim>{`${duration(app.avgMs)} a day on average · used on ${app.daysUsed} of 7 days`}</T>
              {app.shareOfScreen ? <T dim>{`${Math.round(app.shareOfScreen * 100)}% of all your phone time`}</T> : null}
              {app.changePct != null ? <T dim>{`${app.changePct > 0 ? 'Up' : 'Down'} ${Math.abs(app.changePct)}% compared with the week before`}</T> : null}
            </Card>
            <Card title="Each day">
              <Bars values={app.daily.map((x) => Math.round(x.ms / 60000))} labels={app.daily.map((x) => x.weekday)} goal={app.limitMin} color={c.accent} />
              {app.peakDay ? <T dim small style={{ marginTop: 10 }}>{`Most time: ${shortDate(parseKey(app.peakDay.key))} (${duration(app.peakDay.ms)})`}</T> : null}
              {app.peakHour != null ? <T dim small>{`Busiest hour of your phone on those days: ${String(app.peakHour).padStart(2, '0')}:00`}</T> : null}
            </Card>
            <Card title="Daily limit">
              <T dim small style={{ marginBottom: 10 }}>{app.limitMin ? `Limit: ${duration(app.limitMin * 60000)} a day.` : 'No limit. Pick one and the app will show when you are close to it.'}</T>
              <Choice options={[{ key: 0, label: 'None' }, { key: 30, label: '30 min' }, { key: 60, label: '1 h' }, { key: 120, label: '2 h' }]} value={[0, 30, 60, 120].includes(app.limitMin) ? app.limitMin : -1}
                onChange={(m) => update((d) => ({ ...d, screenTime: setLimit(d.screenTime, app.pkg, app.label, m) }))} />
            </Card>
          </>
        ) : null}
      </Detail>

      <Collapse title="More details">
        <Card title="Hour by hour (minutes)">
          <Bars values={hours} labels={hours.map((_, h) => (h % 6 === 0 ? String(h) : ''))} height={100} color={c.accent} />
        </Card>
        <Card title="Your daily goal">
          <Choice options={GOAL_CHOICES.map((m) => ({ key: m, label: `${m / 60} h` }))} value={st.goalMin} onChange={(m) => update((d) => ({ ...d, screenTime: { ...withDefaults(d.screenTime), goalMin: m } }))} />
        </Card>
        <Note icon="ℹ️">On Android the app reads your phone use each time you open it, and the last 7 days are filled in at once. Days from a backup are kept too.</Note>
        <T dim small style={{ textAlign: 'center', marginTop: 8 }}>{`First day saved: ${shortDate(parseKey(keys[0]))} · last: ${shortDate(parseKey(keys[keys.length - 1]))}`}</T>
      </Collapse>
    </Screen>
  );
}
