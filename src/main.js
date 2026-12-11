import { loadSettings, saveSettings, loadSessions, saveSession, clearHistory, addCost, costThisMonth } from './store.js';
import { MODELS, DEFAULT_MODEL, makeClient, checkKey, Conversation, openingMessage, wrapUpNote, translateToGerman, describeError } from './hannah.js';
import { Listener, Speaker, canListen, canSpeak, englishVoices, onVoicesChanged } from './speech.js';
import { avatarSVG } from './avatar.js';

const $ = (sel) => document.querySelector(sel);
const WRAP_UP_MINUTES = 13;

const TOPICS = [
  { id: 'surprise', label: 'Überrasch mich', hint: 'anything light and everyday; you choose' },
  { id: 'travel', label: 'Urlaub & Reisen', hint: 'holidays and travel: past trips, dream places, the trip they are planning for next year' },
  { id: 'xmas', label: 'Weihnachten & Silvester', hint: 'Christmas and New Year: plans, traditions, food, presents', months: [11, 12, 1] },
  { id: 'daily', label: 'Mein Alltag', hint: 'everyday life: their day, routines, the weekend' },
  { id: 'food', label: 'Essen & Trinken', hint: 'food and drink: favourite dishes, cooking, restaurants' },
  { id: 'free', label: 'Hobbys & Freizeit', hint: 'hobbies and free time' },
  { id: 'plans', label: 'Pläne & Wünsche', hint: 'plans, wishes and goals for the coming months' },
];

let settings = loadSettings();
const speaker = new Speaker();
let talk = null; // the running conversation
const live = Object.assign(document.createElement('li'), { className: 'msg me live', hidden: true }); // what the microphone hears right now

const money = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

function show(id) {
  for (const view of document.querySelectorAll('.view')) view.hidden = view.id !== id;
  window.scrollTo(0, 0);
}

function applySpeakerSettings() {
  speaker.voiceURI = settings.voiceURI;
  speaker.rate = Number(settings.rate) || 0.9;
}

function persist() {
  if (!saveSettings(settings)) toast('Einstellungen konnten nicht gespeichert werden (privates Surfen?).');
}

let toastTimer = 0;
function toast(text, ms = 4500) {
  const t = $('#toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), ms);
}

const SOUND_TIPS = `Du hörst Hannah nicht?
• Lautlos-Modus aus: Schalter oder Aktionstaste links am iPhone, oder im Kontrollzentrum die Glocke antippen.
• Lautstärke hochdrehen, während Hannah spricht.
• Bluetooth-Kopfhörer verbunden? Dann kommt der Ton dort.
• In den Einstellungen mit „Probehören“ testen.`;

/* ---------- setup ---------- */

async function onSetupSubmit(event) {
  event.preventDefault();
  const name = $('#setupName').value.trim();
  const key = $('#setupKey').value.trim();
  const msg = $('#setupMsg');
  if (!key) {
    msg.textContent = 'Bitte gib deinen API-Schlüssel ein.';
    return;
  }
  const button = $('#setupBtn');
  button.disabled = true;
  msg.textContent = 'Schlüssel wird geprüft …';
  const result = await checkKey(key);
  button.disabled = false;
  if (result === 'invalid') {
    msg.textContent = 'Dieser Schlüssel wird nicht angenommen. Bitte kopiere ihn nochmal vollständig.';
    return;
  }
  settings.apiKey = key;
  settings.userName = name;
  persist();
  msg.textContent = '';
  if (result === 'unknown') toast('Schlüssel gespeichert. Prüfen ging gerade nicht – das klärt sich beim ersten Gespräch.');
  renderHome();
}

/* ---------- home ---------- */

function visibleTopics() {
  const month = new Date().getMonth() + 1;
  return TOPICS.filter((t) => !t.months || t.months.includes(month));
}

function renderHome() {
  $('#homeTitle').textContent = settings.userName ? `Hi, ${settings.userName}!` : 'Hi!';
  const list = $('#topics');
  list.replaceChildren();
  const topics = visibleTopics();
  if (!topics.some((t) => t.id === settings.topic)) settings.topic = 'surprise';
  for (const t of topics) {
    const label = el('label', 'chip');
    const input = el('input');
    input.type = 'radio';
    input.name = 'topic';
    input.value = t.id;
    input.checked = t.id === settings.topic;
    input.addEventListener('change', () => {
      settings.topic = t.id;
      persist();
    });
    label.append(input, el('span', null, t.label));
    list.append(label);
  }
  const sessions = loadSessions();
  const last = sessions[sessions.length - 1];
  $('#homeStats').textContent = sessions.length
    ? `${sessions.length} ${sessions.length === 1 ? 'Gespräch' : 'Gespräche'} bisher · zuletzt ${dateFmt.format(new Date(last.startedAt))}`
    : 'Euer erstes Gespräch – viel Spaß!';
  $('#noMic').hidden = canListen;
  show('home');
}

/* ---------- conversation ---------- */

function setState(state, label) {
  if (!talk) return;
  talk.state = state;
  $('#talk').dataset.state = state;
  const labels = {
    idle: canListen ? 'Tippen und auf Englisch sprechen' : 'Schreib Hannah unten eine Antwort',
    listening: 'Ich höre zu … zum Senden nochmal tippen',
    'listening-de': 'Auf Deutsch … zum Senden nochmal tippen',
    thinking: 'Hannah überlegt …',
    speaking: 'Hannah spricht … tippen zum Unterbrechen',
  };
  $('#status').textContent = label || labels[state] || '';
  const mic = $('#micBtn');
  mic.disabled = state === 'thinking' || (!canListen && state === 'idle');
  mic.setAttribute('aria-label', labels[state] || 'Sprechen');
  $('#deBtn').disabled = !canListen || state === 'thinking' || state === 'speaking';
  $('#deBtn').setAttribute('aria-pressed', String(state === 'listening-de'));
}

function scrollLog() {
  const log = $('#log');
  log.scrollTop = log.scrollHeight;
}

function addHannahBubble(text) {
  const li = el('li', 'msg hannah');
  li.append(el('p', 'text', text));
  const actions = el('div', 'actions');
  const replay = el('button', 'link', 'Nochmal hören');
  replay.type = 'button';
  replay.addEventListener('click', () => {
    if (!talk || talk.state === 'thinking' || talk.state.startsWith('listening')) return;
    speaker.unlock();
    sayAloud(text);
  });
  const translate = el('button', 'link', 'Auf Deutsch');
  translate.type = 'button';
  translate.addEventListener('click', () => toggleTranslation(li, text, translate));
  actions.append(replay, translate);
  li.append(actions);
  $('#log').append(li);
  scrollLog();
  return li;
}

async function toggleTranslation(li, text, button) {
  const existing = li.querySelector('.translation');
  if (existing) {
    existing.remove();
    button.textContent = 'Auf Deutsch';
    return;
  }
  button.disabled = true;
  button.textContent = 'Übersetze …';
  try {
    const { text: german, cost } = await translateToGerman(talk?.client || makeClient(settings.apiKey), talk?.model || settings.model, text);
    addCost(cost);
    if (talk) talk.cost += cost;
    li.insertBefore(el('p', 'translation', german), li.querySelector('.actions'));
    button.textContent = 'Deutsch ausblenden';
    li.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  } catch (err) {
    button.textContent = 'Auf Deutsch';
    toast(describeError(err).text || 'Übersetzen ging gerade nicht.');
  } finally {
    button.disabled = false;
  }
}

function addMyBubble(text, german) {
  const li = el('li', 'msg me');
  if (german) li.append(el('span', 'tag', 'Auf Deutsch'));
  li.append(el('p', 'text', text));
  $('#log').append(li);
  scrollLog();
  return li;
}

function addFeedback(li, corrections, germanWords) {
  for (const c of corrections) {
    const note = el('div', 'note');
    note.append(el('span', 'label', 'Besser so'), el('p', 'better', c.better));
    if (c.explanation) note.append(el('p', 'why', c.explanation));
    li.append(note);
  }
  if (germanWords.length) {
    const words = el('div', 'words');
    for (const w of germanWords) {
      const chip = el('span', 'word');
      chip.append(el('span', 'de', w.de), document.createTextNode(' → '), el('strong', null, w.en));
      words.append(chip);
    }
    li.append(words);
  }
  scrollLog();
}

function addErrorBubble(info, retry) {
  const li = el('li', 'msg error');
  li.append(el('p', 'text', info.text));
  if (info.detail) li.append(el('p', 'detail', info.detail));
  if (retry) {
    const btn = el('button', 'link', 'Nochmal senden');
    btn.type = 'button';
    btn.addEventListener('click', () => {
      li.remove();
      retry();
    });
    li.append(btn);
  }
  $('#log').append(li);
  scrollLog();
}

function tickTimer() {
  if (!talk) return;
  const s = Math.floor((Date.now() - talk.startedAt) / 1000);
  $('#timer').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function startTalk() {
  if (!settings.apiKey) {
    show('setup');
    return;
  }
  speaker.unlock(); // inside the tap, so iOS lets Hannah speak later
  applySpeakerSettings();
  const model = MODELS[settings.model] ? settings.model : DEFAULT_MODEL;
  const client = makeClient(settings.apiKey);
  const topic = TOPICS.find((t) => t.id === settings.topic) || TOPICS[0];
  talk = {
    id: `s${Date.now()}`,
    client,
    model,
    conv: new Conversation({ client, model, userName: settings.userName }),
    topic: topic.id,
    startedAt: Date.now(),
    turns: [],
    cost: 0,
    state: 'idle',
    abort: null,
    listener: null,
    timer: setInterval(tickTimer, 1000),
  };
  $('#log').replaceChildren();
  $('#typeForm').hidden = canListen;
  $('#kbBtn').setAttribute('aria-pressed', String(!canListen));
  tickTimer();
  show('talk');
  send(openingMessage({ userName: settings.userName, topicHint: topic.hint }), { hidden: true });
}

function saveTalk() {
  if (!talk || talk.turns.length === 0) return;
  saveSession({
    id: talk.id,
    startedAt: talk.startedAt,
    endedAt: Date.now(),
    model: talk.model,
    topic: talk.topic,
    turns: talk.turns,
    cost: talk.cost,
  });
}

async function send(text, { hidden = false, german = false } = {}) {
  if (!talk) return;
  const current = talk;
  let bubble = null;
  if (!hidden) {
    bubble = addMyBubble(text, german);
    current.turns.push({ who: 'me', text, german, at: Date.now() });
  }
  const minutes = Math.floor((Date.now() - current.startedAt) / 60000);
  let payload = german ? `[Spoken in German] ${text}` : text;
  if (!hidden && minutes >= WRAP_UP_MINUTES) payload += `\n\n${wrapUpNote(minutes)}`;
  setState('thinking');
  current.abort = new AbortController();
  let result;
  try {
    result = await current.conv.turn(payload, { signal: current.abort.signal });
  } catch (err) {
    if (talk !== current) return;
    if (err?.cost) {
      addCost(err.cost);
      current.cost += err.cost;
    }
    const info = describeError(err);
    if (info.aborted) return;
    if (bubble) {
      bubble.remove();
      current.turns.pop();
    }
    addErrorBubble(info, info.fatal ? null : () => send(text, { hidden, german }));
    setState('idle');
    return;
  }
  if (talk !== current) return;
  addCost(result.cost);
  current.cost += result.cost;
  if (bubble) {
    addFeedback(bubble, result.corrections, result.germanWords);
    const mine = current.turns[current.turns.length - 1];
    mine.corrections = result.corrections;
    mine.germanWords = result.germanWords;
  }
  current.turns.push({ who: 'hannah', text: result.reply, at: Date.now() });
  saveTalk();
  addHannahBubble(result.reply);
  await sayAloud(result.reply);
}

async function sayAloud(text) {
  if (!talk) return;
  const current = talk;
  if (!canSpeak) {
    setState('idle');
    return;
  }
  setState('speaking');
  await speaker.speak(text);
  if (talk === current && talk.state === 'speaking') setState('idle');
}

function beginListening(lang) {
  const listener = new Listener({
    onText: (heard) => {
      live.textContent = heard;
      live.hidden = !heard;
      scrollLog();
    },
    onError: (code) => {
      if (!talk || talk.listener !== listener) return;
      const partial = listener.text;
      talk.listener = null;
      live.hidden = true;
      if (partial && (code === 'restart-failed' || code === 'restart-loop' || code === 'network')) {
        send(partial, { german: lang !== 'en-US' });
        return;
      }
      setState('idle');
      const messages = {
        'not-allowed': 'Hannah darf das Mikrofon nicht benutzen. Erlaube es unter Einstellungen › Apps › Safari › Mikrofon.',
        'service-not-allowed': 'Die Spracherkennung ist hier nicht verfügbar. Öffne Hannah in Safari, oder schreib unten.',
        'audio-capture': 'Kein Mikrofon gefunden.',
        network: 'Die Spracherkennung braucht eine Internetverbindung.',
      };
      toast(messages[code] || 'Die Spracherkennung hat aufgehört. Tippe nochmal aufs Mikrofon.');
    },
  });
  try {
    listener.start(lang);
  } catch {
    toast('Die Spracherkennung startet nicht. Schreib Hannah unten eine Antwort.');
    return;
  }
  talk.listener = listener;
  live.textContent = '';
  live.hidden = true;
  $('#log').append(live);
  setState(lang === 'en-US' ? 'listening' : 'listening-de');
}

async function finishListening() {
  const listener = talk.listener;
  if (!listener) return;
  talk.listener = null;
  const german = talk.state === 'listening-de';
  setState('thinking', 'Einen Moment …');
  const text = (await listener.finish()).trim();
  live.hidden = true;
  if (!talk) return;
  if (!text) {
    setState('idle');
    toast('Ich habe nichts verstanden. Tippe aufs Mikrofon und sprich etwas lauter.');
    return;
  }
  send(text, { german });
}

function onMic() {
  if (!talk) return;
  const { state } = talk;
  if (state === 'speaking') {
    speaker.stop();
    setState('idle');
    return;
  }
  if (state === 'idle') {
    speaker.stop();
    speaker.unlock();
    beginListening('en-US');
    return;
  }
  if (state === 'listening' || state === 'listening-de') finishListening();
}

function onGerman() {
  if (!talk) return;
  if (talk.state === 'listening-de') {
    finishListening();
    return;
  }
  if (talk.state === 'listening') {
    talk.listener?.cancel();
    talk.listener = null;
  } else if (talk.state !== 'idle') {
    return;
  }
  speaker.unlock();
  beginListening('de-DE');
}

function onTypeSubmit(event) {
  event.preventDefault();
  const input = $('#typeInput');
  const text = input.value.trim();
  if (!text || !talk || talk.state === 'thinking') return;
  if (talk.listener) {
    talk.listener.cancel();
    talk.listener = null;
    live.hidden = true;
  }
  speaker.stop();
  input.value = '';
  send(text);
}

function endTalk() {
  if (!talk) return;
  const ended = talk;
  talk = null;
  clearInterval(ended.timer);
  ended.abort?.abort();
  ended.listener?.cancel();
  speaker.stop();
  if (ended.turns.length) {
    saveSession({
      id: ended.id,
      startedAt: ended.startedAt,
      endedAt: Date.now(),
      model: ended.model,
      topic: ended.topic,
      turns: ended.turns,
      cost: ended.cost,
    });
  }
  renderDone(ended);
}

/* ---------- after the conversation ---------- */

function renderDone(ended) {
  const mine = ended.turns.filter((t) => t.who === 'me');
  const minutes = Math.max(1, Math.round((Date.now() - ended.startedAt) / 60000));
  $('#doneTitle').textContent = mine.length ? 'Gut gemacht!' : 'Bis zum nächsten Mal!';
  $('#doneStats').replaceChildren(
    stat(`${minutes} Min.`, 'gesprochen'),
    stat(String(mine.length), mine.length === 1 ? 'Antwort von dir' : 'Antworten von dir'),
    stat(money.format(ended.cost), 'Kosten, ca.'),
  );
  const corrections = mine.flatMap((t) => t.corrections || []);
  const words = mine.flatMap((t) => t.germanWords || []);
  const list = $('#doneCorrections');
  list.replaceChildren();
  for (const c of corrections) {
    const li = el('li', 'note');
    if (c.youSaid) li.append(el('p', 'said', c.youSaid));
    li.append(el('p', 'better', c.better));
    if (c.explanation) li.append(el('p', 'why', c.explanation));
    list.append(li);
  }
  $('#doneCorrectionsBlock').hidden = corrections.length === 0;
  const wordList = $('#doneWords');
  wordList.replaceChildren();
  for (const w of words) {
    const li = el('li', 'word');
    li.append(el('span', 'de', w.de), document.createTextNode(' → '), el('strong', null, w.en));
    wordList.append(li);
  }
  $('#doneWordsBlock').hidden = words.length === 0;
  $('#doneEmpty').hidden = corrections.length > 0 || words.length > 0 || mine.length === 0;
  show('done');
}

function stat(value, label) {
  const box = el('div', 'stat');
  box.append(el('strong', null, value), el('span', null, label));
  return box;
}

/* ---------- settings ---------- */

function fillVoices() {
  const select = $('#voice');
  const voices = englishVoices();
  select.replaceChildren();
  if (!voices.length) {
    select.append(el('option', null, 'Standardstimme'));
    select.disabled = true;
    return;
  }
  select.disabled = false;
  for (const v of voices) {
    const opt = el('option', null, v.name.replace(/\s*\(.*?\)\s*/g, ' ').trim() + (/premium|enhanced/i.test(v.voiceURI + v.name) ? ' (hohe Qualität)' : ''));
    opt.value = v.voiceURI;
    select.append(opt);
  }
  select.value = voices.some((v) => v.voiceURI === settings.voiceURI) ? settings.voiceURI : voices[0].voiceURI;
}

function renderSettings() {
  $('#setName').value = settings.userName;
  const key = settings.apiKey;
  $('#keyInfo').textContent = key ? `Gespeichert: …${key.slice(-4)}` : 'Noch kein Schlüssel gespeichert';
  $('#setKey').value = '';
  fillVoices();
  $('#rate').value = String(settings.rate);
  $('#rateOut').textContent = `${Math.round(settings.rate * 100)} %`;
  const modelSel = $('#model');
  modelSel.replaceChildren();
  for (const [id, m] of Object.entries(MODELS)) {
    const opt = el('option', null, `${m.label.replace('Claude ', '')} – ${m.hint}`);
    opt.value = id;
    modelSel.append(opt);
  }
  modelSel.value = MODELS[settings.model] ? settings.model : DEFAULT_MODEL;
  $('#monthCost').textContent = money.format(costThisMonth());
  $('#confirmClear').hidden = true;
  $('#settingsMsg').textContent = '';
  show('settings');
}

async function onSettingsSubmit(event) {
  event.preventDefault();
  const msg = $('#settingsMsg');
  const newKey = $('#setKey').value.trim();
  if (newKey) {
    msg.textContent = 'Schlüssel wird geprüft …';
    const result = await checkKey(newKey);
    if (result === 'invalid') {
      msg.textContent = 'Dieser Schlüssel wird nicht angenommen.';
      return;
    }
    settings.apiKey = newKey;
  }
  settings.userName = $('#setName').value.trim();
  if (!$('#voice').disabled) settings.voiceURI = $('#voice').value;
  settings.rate = Number($('#rate').value) || 0.9;
  settings.model = $('#model').value;
  persist();
  applySpeakerSettings();
  msg.textContent = '';
  if (!settings.apiKey) {
    show('setup');
    return;
  }
  renderHome();
}

function previewVoice() {
  speaker.unlock();
  speaker.voiceURI = $('#voice').value;
  speaker.rate = Number($('#rate').value) || 0.9;
  speaker.speak("Hi! I'm Hannah. It's so nice to talk to you today.");
}

/* ---------- start ---------- */

function init() {
  for (const slot of document.querySelectorAll('[data-avatar]')) slot.innerHTML = avatarSVG();
  speaker.onState = (s) => $('#stage').classList.toggle('speaking', s === 'speaking');
  speaker.onSilent = () => toast(SOUND_TIPS, 12000);
  applySpeakerSettings();
  onVoicesChanged(() => {
    if (!$('#settings').hidden) fillVoices();
  });

  $('#setupForm').addEventListener('submit', onSetupSubmit);
  $('#startBtn').addEventListener('click', startTalk);
  $('#openSettings').addEventListener('click', renderSettings);
  $('#micBtn').addEventListener('click', onMic);
  $('#deBtn').addEventListener('click', onGerman);
  $('#kbBtn').addEventListener('click', () => {
    const form = $('#typeForm');
    form.hidden = !form.hidden;
    $('#kbBtn').setAttribute('aria-pressed', String(!form.hidden));
    if (!form.hidden) $('#typeInput').focus();
  });
  $('#typeForm').addEventListener('submit', onTypeSubmit);
  $('#soundHelp').addEventListener('click', () => toast(SOUND_TIPS, 12000));
  $('#toast').addEventListener('click', () => ($('#toast').hidden = true));
  $('#endBtn').addEventListener('click', endTalk);
  $('#doneBtn').addEventListener('click', renderHome);
  $('#settingsForm').addEventListener('submit', onSettingsSubmit);
  $('#settingsBack').addEventListener('click', () => (settings.apiKey ? renderHome() : show('setup')));
  $('#previewVoice').addEventListener('click', previewVoice);
  $('#rate').addEventListener('input', () => ($('#rateOut').textContent = `${Math.round(Number($('#rate').value) * 100)} %`));
  $('#clearBtn').addEventListener('click', () => ($('#confirmClear').hidden = false));
  $('#clearNo').addEventListener('click', () => ($('#confirmClear').hidden = true));
  $('#clearYes').addEventListener('click', () => {
    clearHistory();
    $('#confirmClear').hidden = true;
    $('#monthCost').textContent = money.format(0);
    toast('Alle Gespräche wurden gelöscht.');
  });
  $('#forgetKey').addEventListener('click', () => {
    settings.apiKey = '';
    persist();
    $('#keyInfo').textContent = 'Noch kein Schlüssel gespeichert';
    toast('Der Schlüssel wurde von diesem Handy entfernt.');
  });
  document.addEventListener('visibilitychange', () => {
    // Leaving the app mid-sentence: stop the microphone so it does not keep running in the background.
    if (document.hidden && talk?.listener) {
      talk.listener.cancel();
      talk.listener = null;
      live.hidden = true;
      setState('idle');
    }
  });

  if (settings.apiKey) renderHome();
  else show('setup');
}

init();
