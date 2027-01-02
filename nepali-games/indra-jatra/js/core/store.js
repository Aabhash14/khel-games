// Progress, kept in localStorage. Works (without saving) when storage is blocked.
const KEY = 'indra-jatra-v2';
export const save = { lang: 'ne', mute: false, best: {}, done: {}, notes: [], memory: null, lucky: false };
try {
  if (localStorage.getItem('khel.lang') === 'en') save.lang = 'en'; // the language picked on the Khel home page
  const old = JSON.parse(localStorage.getItem('indra-jatra-v1') || 'null');
  const cur = JSON.parse(localStorage.getItem(KEY) || 'null');
  Object.assign(save, old ? { lang: old.lang, mute: old.mute, notes: old.notes } : {}, cur || {});
} catch (e) { /* storage blocked or damaged: play without the old progress */ }
// a damaged save must not stop the game
const isMap = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
if (!isMap(save.best)) save.best = {};
if (!isMap(save.done)) save.done = {};
if (!Array.isArray(save.notes)) save.notes = [];

export function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* storage blocked */ }
}
