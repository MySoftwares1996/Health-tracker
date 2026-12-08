import React from 'react';
import Hub from '../ui/Hub';
import Records from './records';
import Labs from './labs';
import Report from './report';

export default function Medical() {
  return <Hub sub="Visits, blood tests and a summary for your doctor" tabs={[{ key: 'v', label: 'Visits', Page: Records }, { key: 'b', label: 'Blood tests', Page: Labs }, { key: 's', label: 'Share', Page: Report }]} />;
}
