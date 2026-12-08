import React, { useState } from 'react';
import { Screen, T, Choice, NestedContext } from './kit';

/** One page that holds a few related tools, switched with a segmented control. tabs: [{ key, label, Page }] */
export default function Hub({ sub, tabs }) {
  const [key, setKey] = useState(tabs[0].key);
  const Page = (tabs.find((x) => x.key === key) || tabs[0]).Page;
  return (
    <Screen edges={[]}>
      {sub ? <T dim style={{ marginBottom: 12 }}>{sub}</T> : null}
      <Choice options={tabs.map((x) => ({ key: x.key, label: x.label }))} value={key} onChange={setKey} />
      <NestedContext.Provider value><Page /></NestedContext.Provider>
    </Screen>
  );
}
