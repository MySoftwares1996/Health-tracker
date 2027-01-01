/**
 * One icon set for the whole app. The logic bundle and the screens name icons with emoji; every emoji they use is
 * shown here as a clean vector icon (Ionicons), each with its own colour. An emoji with no entry is shown as it is.
 */
import React from 'react';
import { Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

const BLUE = '#0A6CF0', SKY = '#1E9BE8', RED = '#E5484D', GREEN = '#1E9E4A', AMBER = '#D98B00', VIOLET = '#7C5CF0', TEAL = '#0E9F9A', SLATE = '#5B6B8C', PINK = '#E04C94', BROWN = '#92400E', ORANGE = '#F26B1D';

const MAP = {
  '💧': ['water', SKY], '👣': ['footsteps', BLUE], '👟': ['footsteps', BLUE], '💊': ['medical', RED], '📄': ['document-text', SLATE], '🛡': ['shield-checkmark', GREEN],
  '😴': ['moon', VIOLET], '🌙': ['moon', VIOLET], '🎯': ['flag', VIOLET], '🖼': ['image', VIOLET], '📎': ['attach', SLATE], '⚠': ['warning', AMBER],
  '🧪': ['flask', TEAL], '📤': ['share-outline', BLUE], '📥': ['download-outline', BLUE], '⚖': ['scale', VIOLET], '🚭': ['ban', RED], '📍': ['location', RED], '🩺': ['pulse', RED], '🪪': ['id-card', BLUE], '🔔': ['notifications', AMBER],
  '⏰': ['alarm', AMBER], '🚶': ['walk', GREEN], '🏥': ['medkit', RED], '🫀': ['heart', RED], '❤': ['heart', RED], '💓': ['heart', RED], '🔥': ['flame', ORANGE],
  '📞': ['call', GREEN], '📈': ['trending-up', BLUE], '📊': ['bar-chart', BLUE], '👤': ['person', BLUE], '🏠': ['home', BLUE], '⏱': ['timer', SLATE], '✅': ['checkmark-circle', GREEN],
  '🍬': ['ice-cream', PINK], '☕': ['cafe', BROWN], '🍵': ['cafe', GREEN], '🏃': ['barbell', BLUE], '🌱': ['leaf', GREEN], '🌿': ['leaf', GREEN], '🌳': ['leaf', GREEN], '🪴': ['flower', GREEN],
  '🌰': ['ellipse', BROWN], '🩹': ['bandage', RED], '🚗': ['car', SLATE], '✈': ['airplane', SKY], '🛂': ['id-card', SKY], '🥛': ['beaker', SLATE], '🧃': ['beaker', ORANGE], '📷': ['camera', SLATE],
  '🔵': ['ellipse', BLUE], '🔒': ['lock-closed', SLATE], '💉': ['eyedrop', RED], '📲': ['phone-portrait', SLATE], '📱': ['phone-portrait', SLATE], '🗂': ['folder-open', AMBER], '📚': ['book', VIOLET],
  '📖': ['book', VIOLET], '👨‍👩‍👧': ['people', BLUE], '⚙': ['settings', SLATE], '💡': ['bulb', AMBER], '☰': ['menu', SLATE], '🎊': ['sparkles', AMBER], '✨': ['sparkles', AMBER], '🎉': ['sparkles', AMBER],
  '⭐': ['star', AMBER], '🫁': ['body', RED], '🌬': ['cloud', SKY], '💨': ['cloud', SKY], '🌡': ['thermometer', RED], '📏': ['resize', SLATE], '🍽': ['restaurant', SLATE], '🎲': ['dice', SLATE],
  '🩸': ['water', RED], '🧈': ['cube', AMBER], '🔻': ['caret-down', RED], '🔺': ['caret-up', GREEN], '🛢': ['cube', SLATE], '🫘': ['ellipse', BROWN], '🍺': ['beer', AMBER], '📵': ['phone-portrait', RED],
  '🍟': ['fast-food', ORANGE], '🧘': ['body', TEAL], '🥗': ['nutrition', GREEN], '🎮': ['game-controller', VIOLET], '🎧': ['headset', VIOLET], '🎬': ['film', VIOLET], '💬': ['chatbubble', BLUE],
  '📰': ['newspaper', SLATE], '🗺': ['map', GREEN], '🧰': ['briefcase', SLATE], '♿': ['accessibility', BLUE], '🚧': ['construct', AMBER], '🖐': ['hand-left', AMBER], '💼': ['briefcase', SLATE],
  '💳': ['card', BLUE], '🗳': ['checkbox', BLUE], '🆘': ['alert-circle', RED], '⏳': ['hourglass', AMBER], '🙈': ['eye-off', SLATE], '❤‍🩹': ['heart', RED],
};

// One emoji, with its optional variation selector, or a joined family of them.
const ONE = '[\\u{1F170}-\\u{1F251}\\u{1F300}-\\u{1FAFF}\\u2600-\\u2712\\u2714\\u2716\\u2718-\\u27BF\\u2B50\\u23F0-\\u23F3\\u2705\\u274C\\u2B06\\u2B07]\\uFE0F?';
const EMOJI = new RegExp(`(${ONE}(?:\\u200D${ONE})*)`, 'u');
const keyOf = (e) => e.replace(/️/g, '');

export const hasEmoji = (s) => typeof s === 'string' && EMOJI.test(s);
export const stripEmoji = (s) => (typeof s === 'string' ? s.split(EMOJI).filter((_, i) => i % 2 === 0).join('').replace(/\s{2,}/g, ' ').trim() : s);

/** One emoji as a vector icon. */
export function Icon({ e, size = 22, color }) {
  const hit = MAP[keyOf(e)];
  if (!hit) return <Text style={{ fontSize: size * 0.9 }}>{e}</Text>;
  return <Ionicons name={hit[0]} size={size} color={color || hit[1]} />;
}

/** An icon on a soft coloured square: for lists, tiles and cards. */
export const colorOf = (e) => (MAP[keyOf(e)] ? MAP[keyOf(e)][1] : '#5B6B8C');

export function IconBadge({ e, size = 46 }) {
  const hit = MAP[keyOf(e)];
  const col = hit ? hit[1] : '#5B6B8C';
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: `${col}1F`, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
      <Icon e={e} size={size * 0.54} />
    </View>
  );
}

/** Text with its emoji turned into icons, as pieces a <Text> can hold. */
export function rich(str, size = 18, color) {
  if (!hasEmoji(str)) return str;
  return str.split(EMOJI).map((part, i) => (i % 2 ? <Icon key={i} e={part} size={size} color={color} /> : part));
}

/** A plain Ionicons icon by name (tabs, buttons). */
export const Glyph = ({ name, size = 24, color }) => <Ionicons name={name} size={size} color={color} />;
