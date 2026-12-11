// Everything Hannah keeps lives in this phone's browser (localStorage).
// Stage 2 moves conversations to an online store; the keys here stay readable for that move.

const KEY_SETTINGS = 'hannah.settings.v1';
const KEY_SESSIONS = 'hannah.sessions.v1';
const KEY_COSTS = 'hannah.costs.v1';
const MAX_SESSIONS = 100;

const DEFAULTS = {
  apiKey: '',
  userName: '',
  voiceURI: '',
  rate: 0.9,
  model: 'claude-opus-5-5',
  topic: 'surprise',
};

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadSettings() {
  const stored = read(KEY_SETTINGS, {});
  return { ...DEFAULTS, ...(stored && typeof stored === 'object' ? stored : {}) };
}

export function saveSettings(settings) {
  return write(KEY_SETTINGS, settings);
}

export function loadSessions() {
  const list = read(KEY_SESSIONS, []);
  return Array.isArray(list) ? list : [];
}

export function saveSession(session) {
  const list = loadSessions().filter((s) => s.id !== session.id);
  list.push(session);
  while (list.length > MAX_SESSIONS) list.shift();
  return write(KEY_SESSIONS, list);
}

export function clearHistory() {
  try {
    localStorage.removeItem(KEY_SESSIONS);
    localStorage.removeItem(KEY_COSTS);
  } catch {
    /* storage unavailable: nothing to clear */
  }
}

function monthKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function addCost(usd) {
  if (!(usd > 0)) return;
  const costs = read(KEY_COSTS, {});
  const k = monthKey();
  costs[k] = (Number(costs[k]) || 0) + usd;
  write(KEY_COSTS, costs);
}

export function costThisMonth() {
  return Number(read(KEY_COSTS, {})[monthKey()]) || 0;
}
