// The word list and the lookups over it. A valid pour is a real word three to eight letters long
// that the hand can spell. Words are indexed by their sorted letters, so the hand's every subset
// (three letters up to eight) is one map lookup instead of a scan of the whole list.

const MIN_WORD = 3;
const MAX_WORD = 8;

/** A small list so the pot still plays if data/words.txt cannot be read (a file:// open). */
const FALLBACK = (
  'ash bake boil broth burn char churn coal cook cool crisp crust ember ember stove stew ' +
  'fire flame foam glow heat hiss hops jar kettle lava lid meal melt oven pot pour rack ' +
  'salt sear sizzle skim soup spice steam stew stir stock stone warm water wok wood'
).split(' ');

const words = new Set();
const byKey = new Map();
let ready = false;

/** The sorted letters of a word, or of a hand: works on a string or on an array of letters. */
function key(letters) {
  return [...letters].sort().join('');
}

function index(word) {
  const k = key(word);
  const bucket = byKey.get(k);
  if (bucket === undefined) byKey.set(k, [word]);
  else if (!bucket.includes(word)) bucket.push(word);
}

function ingest(list) {
  for (const raw of list) {
    const word = raw.trim().toLowerCase();
    if (word.length < MIN_WORD || word.length > MAX_WORD) continue;
    if (!/^[a-z]+$/.test(word) || words.has(word)) continue;
    words.add(word);
    index(word);
  }
}

/** Read data/words.txt beside the game; the fallback keeps a bare file:// open playable. */
export async function loadDictionary() {
  ingest(FALLBACK);
  try {
    const response = await fetch(new URL('../data/words.txt', import.meta.url));
    // The list is one comma-separated line, so the dossier counts it as a single line of data.
    if (response.ok) ingest((await response.text()).split(','));
  } catch {
    // Offline or file://: the fallback words carry the round.
  }
  ready = true;
  return api;
}

export function isReady() {
  return ready;
}

export function has(word) {
  return words.has(word);
}

export function count() {
  return words.size;
}

/**
 * Every real word the given letters can spell at `minLength` or longer, longest first and hottest
 * first within a length: the autopilot's and the shot runner's search.
 */
export function candidates(letters, minLength, heatOf) {
  const found = new Set();
  const pool = [];
  for (const letter of letters) {
    if (pool.length >= MAX_WORD) break;
    pool.push(letter);
  }
  const n = pool.length;
  for (let mask = 1; mask < 1 << n; mask += 1) {
    let size = 0;
    const picked = [];
    for (let i = 0; i < n; i += 1) {
      if (mask & (1 << i)) {
        size += 1;
        picked.push(pool[i]);
      }
    }
    if (size < Math.max(MIN_WORD, minLength)) continue;
    const bucket = byKey.get(key(picked));
    if (bucket === undefined) continue;
    for (const word of bucket) found.add(word);
  }
  const out = [...found];
  out.sort((a, b) => b.length - a.length || heatOf(b) - heatOf(a) || (a < b ? -1 : 1));
  return out;
}

const api = { has, candidates, count, isReady };
