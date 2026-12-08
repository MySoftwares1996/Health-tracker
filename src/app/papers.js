import React from 'react';
import Hub from '../ui/Hub';
import Documents from './documents';
import Insurance from './insurance';

export default function Papers() {
  return <Hub sub="Passport, licence and policies, with reminders" tabs={[{ key: 'd', label: 'Papers', Page: Documents }, { key: 'i', label: 'Insurance', Page: Insurance }]} />;
}
