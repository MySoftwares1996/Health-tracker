import React from 'react';
import { Platform } from 'react-native';
import { Row, Btn } from './kit';
import { pickAttachment } from '../services/files';

/** Camera / Photos / File buttons; calls onPicked({ uri, name, kind }). */
export default function AttachButtons({ onPicked, title }) {
  const pick = (src) => async () => { const a = await pickAttachment(src); if (a) onPicked(a); };
  return (
    <Row style={{ flexWrap: 'wrap', marginBottom: 8 }}>
      {Platform.OS !== 'web' ? <Btn small kind="plain" title={`📷 ${title || 'Camera'}`} onPress={pick('camera')} /> : null}
      <Btn small kind="plain" title="🖼️ Photos" onPress={pick('photos')} />
      <Btn small kind="plain" title="📎 PDF / file" onPress={pick('file')} />
    </Row>
  );
}
