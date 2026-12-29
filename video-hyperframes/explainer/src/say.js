// The voice, for the picture: which word is said on which frame, and how loud it is.
import voice from './data/voice.json';
import { FPS, SAID, heard } from './timing.js';

const known = new Map();
/** A line as parts (where the caption turns over), each a list of { w, f }: the word and the frame it is said on. */
export function said(id) {
  if (!known.has(id)) {
    let k = 0;
    known.set(id, SAID.find((l) => l.id === id).text.split(' | ').map((part) => part.split(/\s+/).map((w) => ({ w: w.replace('...', '…'), f: heard(id, voice.words[id][k++]) }))));
  }
  return known.get(id);
}
/** How loud the voice is on frame `x`, 0 to 1. */
export function loud(x) {
  const l = SAID.find((l) => x >= l.f && x < l.end);
  return l ? voice.level[Math.round((l.from + (x - l.f) / FPS) * FPS)] ?? 0 : 0;
}
