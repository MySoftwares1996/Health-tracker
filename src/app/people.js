import React from 'react';
import Hub from '../ui/Hub';
import Family from './family';
import Emergency from './emergency';

export default function People() {
  return <Hub sub="Everyone in one place, and who to call" tabs={[{ key: 'f', label: 'Family', Page: Family }, { key: 'e', label: 'Emergency', Page: Emergency }]} />;
}
