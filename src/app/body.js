import React from 'react';
import Hub from '../ui/Hub';
import Measures from './measures';
import Dashboard from './dashboard';
import Guide from './guide';

export default function Body() {
  return <Hub sub="Readings, charts and what is normal" tabs={[{ key: 'r', label: 'Readings', Page: Measures }, { key: 'c', label: 'Charts', Page: Dashboard }, { key: 'g', label: 'Guide', Page: Guide }]} />;
}
