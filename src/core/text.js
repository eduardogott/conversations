import { STOPWORDS } from './stopwords.js';

const URL_RE = /\b(?:https?:\/\/|www\.)\S+/gi;
const WORD_RE = /(?<![\p{N}\p{L}\p{M}])[\p{L}\p{M}][\p{L}\p{M}\p{N}'’]*/gu;
const EMOJI_RE = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
const SKIN_AND_VS = /[\u{1F3FB}-\u{1F3FF}️]/gu;
const EMOJI_PRESENTATION = /^\p{Emoji_Presentation}/u;
const NOT_EMOJI =new Set(['©', '®', '™', '‼', '⁉', '↔', '↕', '▪', '▫', '◻', '◼', '☑']);

const segmenter =
  typeof Intl !== 'undefined' && Intl.Segmenter
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : null;

/** Fold laughter variants together so "kkkkkk" and "kkk" count as one word. */
export function canonicalWord(w) {
  if (/^k{3,}$/.test(w)) return 'kkkk';
  // Keyboard-smash laughter: "kakakakak", "kkajskaka", "kaksksks"
  if (/^[kajsh]{5,}$/.test(w) && (w.split('k').length > 3 || (w.length >= 7 && w.split('k').length > 2))) return 'kkkk';
  if (/^(?:h[aeiu]){2,}h?$/.test(w)) return 'haha';
  if (/^(?:rs){2,}$/.test(w)) return 'rsrs';
  if (/^(?:ks){2,}k?$/.test(w)) return 'ksks';
  if (/^(?:j[ae]){2,}j?$/.test(w)) return 'jaja';
  if (/^l+o+l+$/.test(w)) return 'lol';
  return w.replace(/’/g, "'").replace(/^'+|'+$/g, '');
}

export function tokenize(text) {
  if (!text) return [];
  const clean = text.replace(URL_RE, ' ').toLowerCase();
  const out = [];
  for (const m of clean.matchAll(WORD_RE)) {
    const w = canonicalWord(m[0]);
    if (w.length >= 1) out.push(w);
  }
  return out;
}

export function isStopword(w) {
  return STOPWORDS.has(w) || w.length < 2;
}

export function extractEmojis(text) {
  if (!text || !EMOJI_RE.test(text)) return [];
  const out = [];
  const graphemes = segmenter ? Array.from(segmenter.segment(text), (s) => s.segment) : Array.from(text);
  for (const g of graphemes) {
    if (!EMOJI_RE.test(g)) continue;
    let base = g.replace(SKIN_AND_VS, '');
    if (!base || NOT_EMOJI.has(base)) continue;
    // Pictographs drawn as text by default need the emoji selector to be drawn in color,
    // also inside sequences such as 🤦‍♀️
    base = Array.from(base, (ch) => (EMOJI_RE.test(ch) && !EMOJI_PRESENTATION.test(ch) ? ch + '\uFE0F' : ch)).join('');
    out.push(base);
  }
  return out;
}

export function extractUrls(text) {
  return text ? text.match(URL_RE) || [] : [];
}

/** Text with invisible direction marks removed and odd spaces made normal. */
export function cleanInvisible(s) {
  return s.replace(/[‎‏‪-‮⁦-⁩﻿]/g, '').replace(/[  ]/g, ' ');
}
