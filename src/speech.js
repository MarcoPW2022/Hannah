// Listening and speaking with the phone's own speech features (free, built into Safari).

const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition || null;
export const canListen = Boolean(Recognition);
export const canSpeak = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

function join(a, b) {
  const x = (a || '').trim();
  const y = (b || '').trim();
  return x && y ? `${x} ${y}` : x || y;
}

// Tap to start, tap again to finish. iOS ends recognition by itself after a pause;
// the listener then starts a new round and keeps what was already heard.
export class Listener {
  constructor({ onText = () => {}, onError = () => {} } = {}) {
    this.onText = onText;
    this.onError = onError;
    this.rec = null;
    this.active = false;
  }

  start(lang = 'en-US') {
    this.lang = lang;
    this.committed = '';
    this.current = '';
    this.active = true;
    this.finishing = false;
    this.quickEnds = 0;
    this.resolveFinish = null;
    this.#spawn(); // throws if the browser refuses; the caller shows the message
  }

  get text() {
    return join(this.committed, this.current);
  }

  #spawn() {
    const rec = new Recognition();
    rec.lang = this.lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    const startedAt = Date.now();

    rec.onresult = (event) => {
      let heard = '';
      for (let i = 0; i < event.results.length; i++) heard += event.results[i][0].transcript;
      this.current = heard;
      this.onText(this.text);
    };

    rec.onerror = (event) => {
      if (event.error === 'no-speech' || event.error === 'aborted') return;
      if (this.finishing) return;
      this.active = false;
      this.onError(event.error || 'unknown');
    };

    rec.onend = () => {
      if (this.rec !== rec) return;
      this.committed = join(this.committed, this.current);
      this.current = '';
      if (this.finishing) {
        this.#settle();
        return;
      }
      if (!this.active) return;
      // Guard against a browser that ends every round at once.
      this.quickEnds = Date.now() - startedAt < 400 ? this.quickEnds + 1 : 0;
      if (this.quickEnds >= 3) {
        this.active = false;
        this.onError('restart-loop');
        return;
      }
      try {
        this.#spawn();
      } catch {
        this.active = false;
        this.onError('restart-failed');
      }
    };

    this.rec = rec;
    rec.start();
  }

  #settle() {
    const resolve = this.resolveFinish;
    this.resolveFinish = null;
    if (resolve) resolve(this.text);
  }

  // Stops listening and resolves with everything heard.
  finish() {
    return new Promise((resolve) => {
      this.resolveFinish = resolve;
      this.finishing = true;
      this.active = false;
      try {
        this.rec?.stop();
      } catch {
        this.#settle();
      }
      // Some iOS versions never fire "end" after stop().
      setTimeout(() => this.#settle(), 1800);
    });
  }

  cancel() {
    this.active = false;
    this.finishing = false;
    this.resolveFinish = null;
    const rec = this.rec;
    this.rec = null;
    try {
      rec?.abort();
    } catch {
      /* already stopped */
    }
  }
}

const NOVELTY = /Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Junior|Ralph|Fred|Kathy|Grandma|Grandpa|Rocko|Shelley|Flo|Eddy|Reed|Sandy/i;
const PREFERRED = ['Ava', 'Samantha', 'Allison', 'Susan', 'Zoe', 'Nicky', 'Joelle', 'Noelle', 'Google US English', 'Aria', 'Jenny'];

function voiceScore(v) {
  const id = `${v.name} ${v.voiceURI}`;
  let score = 0;
  const i = PREFERRED.findIndex((p) => id.includes(p));
  if (i >= 0) score += 100 - i;
  if (/premium/i.test(id)) score += 60;
  else if (/enhanced/i.test(id)) score += 40;
  if (v.localService) score += 5;
  return score;
}

export function englishVoices() {
  if (!canSpeak) return [];
  return speechSynthesis
    .getVoices()
    .filter((v) => /^en[-_]US/i.test(v.lang) && !NOVELTY.test(v.name))
    .sort((a, b) => voiceScore(b) - voiceScore(a) || a.name.localeCompare(b.name));
}

export function onVoicesChanged(fn) {
  if (canSpeak) speechSynthesis.addEventListener?.('voiceschanged', fn);
}

export class Speaker {
  constructor() {
    this.voiceURI = '';
    this.rate = 0.9;
    this.onState = () => {};
    this.onSilent = () => {};
  }

  #voice() {
    const voices = englishVoices();
    return voices.find((v) => v.voiceURI === this.voiceURI) || voices[0] || null;
  }

  // iOS only lets a page speak after a tap: call this inside the tap handler.
  unlock() {
    if (!canSpeak) return;
    try {
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      speechSynthesis.speak(u);
    } catch {
      /* not fatal: the text is still on screen */
    }
  }

  speak(text) {
    return new Promise((resolve) => {
      if (!canSpeak || !text) {
        resolve();
        return;
      }
      const token = {};
      this.current = token;
      let done = false;
      let startCheck = 0;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(guard);
        clearTimeout(startCheck);
        // A cancelled earlier utterance must not switch off the one now speaking.
        if (this.current === token) {
          this.current = null;
          this.finishCurrent = null;
          this.onState('idle');
        }
        resolve();
      };
      this.finishCurrent = finish;

      const say = (withVoice) => {
        if (done || this.current !== token) return;
        const u = new SpeechSynthesisUtterance(text);
        const voice = withVoice ? this.#voice() : null;
        try {
          if (voice) u.voice = voice;
        } catch {
          /* keep the default voice */
        }
        u.lang = voice?.lang || 'en-US';
        u.rate = this.rate;
        let started = false;
        u.onstart = () => {
          started = true;
        };
        u.onend = () => {
          if (this.utterance === u) finish();
        };
        u.onerror = () => {
          if (this.utterance !== u) return;
          if (!started && withVoice && voice) say(false);
          else finish();
        };
        this.utterance = u;
        try {
          speechSynthesis.speak(u);
        } catch {
          finish();
          return;
        }
        // Nothing to hear after a while: the chosen voice may not work on this phone. Try the default voice once.
        clearTimeout(startCheck);
        startCheck = setTimeout(() => {
          if (done || started || this.utterance !== u || speechSynthesis.speaking) return;
          if (withVoice && voice) {
            this.utterance = null;
            speechSynthesis.cancel();
            setTimeout(() => say(false), 200);
          } else {
            this.onSilent();
            finish();
          }
        }, 2500);
      };

      // Safari sometimes never reports the end of an utterance.
      const guard = setTimeout(finish, 9000 + (text.length * 110) / this.rate);
      this.onState('speaking');
      // Speaking straight after cancel() is unreliable in Safari: wait a moment if something was still playing.
      if (speechSynthesis.speaking || speechSynthesis.pending) {
        speechSynthesis.cancel();
        setTimeout(() => say(true), 200);
      } else {
        say(true);
      }
    });
  }

  stop() {
    this.finishCurrent?.();
    this.utterance = null;
    if (canSpeak && (speechSynthesis.speaking || speechSynthesis.pending)) speechSynthesis.cancel();
  }
}
