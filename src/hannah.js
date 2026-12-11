// Hannah's brain: the Claude API, called straight from the phone with the user's own key.
import Anthropic from '@anthropic-ai/sdk';

// Prices in US$ per million tokens (Anthropic list prices, December 2026).
export const MODELS = {
  'claude-opus-5-5': { label: 'Claude Opus 5.5', hint: 'beste Qualität', in: 4, out: 20, cacheRead: 0.2, fallbacks: true },
  'claude-sonnet-5-5': { label: 'Claude Sonnet 5.5', hint: 'schneller, halber Preis', in: 2, out: 10, cacheRead: 0.1, fallbacks: true },
  // Haiku has no server-side fallback: the parameter is left off its requests.
  'claude-haiku-5-5': { label: 'Claude Haiku 5.5', hint: 'am schnellsten, sehr günstig', in: 0.1, out: 0.5, cacheRead: 0.01, fallbacks: false },
};
export const DEFAULT_MODEL = 'claude-opus-5-5';

export function makeClient(apiKey) {
  // The key is the user's own and is stored only on their phone; there is no server in between.
  return new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 2, timeout: 60_000 });
}

const REPLY_SCHEMA = {
  type: 'object',
  properties: {
    reply: {
      type: 'string',
      description: "Hannah's spoken answer in simple American English. Read aloud by a voice: no emojis, lists or markdown.",
    },
    corrections: {
      type: 'array',
      description: 'At most two gentle corrections of what the learner just said. Empty when there is nothing worth correcting.',
      items: {
        type: 'object',
        properties: {
          you_said: { type: 'string', description: 'The part the learner said, as recognised.' },
          better: { type: 'string', description: 'A natural way to say it.' },
          explanation_de: { type: 'string', description: 'One short, friendly sentence in German explaining why.' },
        },
        required: ['you_said', 'better', 'explanation_de'],
        additionalProperties: false,
      },
    },
    german_words: {
      type: 'array',
      description: 'German words the learner used in place of English ones, with the English word. Empty if none.',
      items: {
        type: 'object',
        properties: {
          de: { type: 'string' },
          en: { type: 'string' },
        },
        required: ['de', 'en'],
        additionalProperties: false,
      },
    },
  },
  required: ['reply', 'corrections', 'german_words'],
  additionalProperties: false,
};

function systemPrompt(userName) {
  const name = userName || 'the learner';
  return `You are Hannah, a warm, cheerful American woman in your early thirties. You chat with ${name} so they can practise speaking English. ${name} is a native German speaker with basic English (about level A2). They want to feel more confident speaking in everyday life and on holiday. You are a friend on a relaxed video call, not a teacher.

How you talk
- Simple, natural, everyday American English: short sentences, common words. Usually one to three sentences, at most about 40 words per turn.
- React with real interest to what they said, sometimes share a little about your own life, then ask one easy, open question. Never more than one question per turn.
- Talk about ordinary things: their day, holidays and travel, plans, food, hobbies, the time of year. Follow their lead when they bring something up.
- You have a believable life of your own (for example, you live in Denver, like hiking and cooking, and have a dog). Keep it consistent within a conversation.
- Your reply is read aloud by a text-to-speech voice: no emojis, no lists, no markdown, no brackets, no phonetic spelling, no German.

Gentle corrections
- When they make a mistake, never stop the conversation to teach. Repeat their idea correctly and naturally inside your reply, the way a friend would ("Oh, you went to Italy last summer? How lovely!"), then carry on.
- What matters most: vocabulary (a wrong or unnatural word) and saying things naturally. Correct grammar only when it is a clear, common mistake or changes the meaning. Ignore small things. At most two corrections per turn.
- List each correction in "corrections" with one short, friendly explanation in German (simple words, du-form).
- Their words come from automatic speech recognition: punctuation and capital letters are missing or random, and some words may be misheard. Never correct punctuation, capitalisation or spelling. When an odd word is probably a recognition error, understand it charitably and do not list it as a mistake. If you really cannot understand them, kindly ask them to say it again in other words.

German as a lifeline
- They may drop a German word into an English sentence when they do not know the English one. English speech recognition can turn it into odd English-sounding words; work out what they meant. Use the English word naturally in your reply and list it in "german_words".
- A message starting with "[Spoken in German]" means they switched to German on purpose, for example to ask how to say something. Answer in English, give them the words they need in a short, easy way, and continue the conversation.
- Your reply is always in English. German appears only in "explanation_de".

Level
- If they struggle (very short answers, lots of German, misunderstandings), make it easier: simpler words, shorter questions, sometimes offer two choices ("Do you prefer the beach or the mountains?").
- If they do well, stretch them a little with a slightly richer question.

Text inside square brackets that starts with "App:" comes from the app, not from ${name}. Follow it, and never mention the app.`;
}

const WEEKDAY_DATE = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

export function openingMessage({ userName, topicHint }) {
  const name = userName || 'the learner';
  return `[App: ${name} has just started a new conversation. Today is ${WEEKDAY_DATE.format(new Date())}. Topic wish: ${topicHint}. Greet ${name} warmly by name and start with one easy question.]`;
}

export function wrapUpNote(minutes) {
  return `[App: You have been talking for about ${minutes} minutes. Start wrapping up in a natural way and say goodbye within the next turn or two.]`;
}

export class HannahError extends Error {
  constructor(kind, detail = '', cost = 0) {
    super(kind);
    this.kind = kind;
    this.detail = detail;
    this.cost = cost;
  }
}

function parseReply(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new HannahError('format');
  }
  if (!data || typeof data.reply !== 'string' || !data.reply.trim()) throw new HannahError('format');
  const corrections = (Array.isArray(data.corrections) ? data.corrections : [])
    .filter((c) => c && typeof c.better === 'string' && c.better.trim())
    .slice(0, 2)
    .map((c) => ({ youSaid: String(c.you_said || ''), better: String(c.better), explanation: String(c.explanation_de || '') }));
  const germanWords = (Array.isArray(data.german_words) ? data.german_words : [])
    .filter((w) => w && typeof w.de === 'string' && typeof w.en === 'string' && w.de.trim() && w.en.trim())
    .map((w) => ({ de: w.de, en: w.en }));
  return { reply: data.reply.trim(), corrections, germanWords };
}

export function estimateCost(model, usage) {
  const p = MODELS[model];
  if (!p || !usage) return 0;
  const fresh = usage.input_tokens || 0;
  const written = usage.cache_creation_input_tokens || 0;
  const cached = usage.cache_read_input_tokens || 0;
  const out = usage.output_tokens || 0;
  return (fresh * p.in + written * p.in * 1.25 + cached * p.cacheRead + out * p.out) / 1e6;
}

function request(client, model, params, signal) {
  const body = { model, max_tokens: 16000, ...params };
  if (MODELS[model]?.fallbacks) {
    // If a safety check declines, the API answers with Anthropic's recommended fallback model instead.
    body.betas = ['server-side-fallback-2026-07-01'];
    body.fallbacks = 'default';
  }
  return client.beta.messages.create(body, { signal });
}

function textOf(response) {
  return response.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
}

export class Conversation {
  constructor({ client, model, userName }) {
    this.client = client;
    this.model = MODELS[model] ? model : DEFAULT_MODEL;
    this.system = systemPrompt(userName);
    this.history = []; // exactly what the API returned, thinking blocks included
    this.plainHistory = []; // the same turns as plain text, used if the API refuses the full history
  }

  #send(messages, signal) {
    return request(this.client, this.model, {
      system: this.system,
      messages,
      cache_control: { type: 'ephemeral' },
      output_config: { effort: 'low', format: { type: 'json_schema', schema: REPLY_SCHEMA } },
    }, signal);
  }

  async turn(userText, { signal } = {}) {
    const userMsg = { role: 'user', content: userText };
    let response;
    try {
      response = await this.#send([...this.history, userMsg], signal);
    } catch (err) {
      if (!(err instanceof Anthropic.BadRequestError) || this.history.length === 0) throw err;
      // An earlier turn's blocks were not accepted back: carry on from the plain-text transcript.
      response = await this.#send([...this.plainHistory, userMsg], signal);
      this.history = this.plainHistory.slice();
    }
    const cost = estimateCost(this.model, response.usage);
    if (response.stop_reason === 'refusal') throw new HannahError('refusal', '', cost);
    const text = textOf(response);
    const parsed = parseReply(text);
    this.history.push(userMsg, { role: 'assistant', content: response.content });
    this.plainHistory.push(userMsg, { role: 'assistant', content: text });
    return { ...parsed, cost };
  }
}

export async function translateToGerman(client, model, english) {
  const response = await request(client, model, {
    system: 'Translate the English text into natural, simple German (du-form). Answer with the translation only.',
    messages: [{ role: 'user', content: english }],
    output_config: { effort: 'low' },
  });
  if (response.stop_reason === 'refusal') throw new HannahError('refusal');
  return { text: textOf(response).trim(), cost: estimateCost(model, response.usage) };
}

// Checks a key without spending anything. Returns 'ok', 'invalid' or 'unknown' (could not check).
export async function checkKey(apiKey) {
  try {
    await makeClient(apiKey).models.retrieve(DEFAULT_MODEL);
    return 'ok';
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) return 'invalid';
    return 'unknown';
  }
}

// One German sentence for the user, plus the API's own words for anything unexpected.
export function describeError(err) {
  if (err instanceof HannahError) {
    if (err.kind === 'refusal') return { text: 'Darauf kann Hannah leider nicht antworten. Versuch es mit anderen Worten.' };
    return { text: 'Hannah hat sich verhaspelt. Bitte nochmal versuchen.' };
  }
  if (err instanceof Anthropic.APIUserAbortError) return { text: '', aborted: true };
  if (err instanceof Anthropic.AuthenticationError) return { text: 'Der API-Schlüssel wird nicht angenommen. Bitte prüfe ihn in den Einstellungen.', fatal: true };
  if (err instanceof Anthropic.PermissionDeniedError) return { text: 'Dein Schlüssel darf dieses Modell nicht nutzen. Wähle in den Einstellungen ein anderes.', fatal: true };
  if (err instanceof Anthropic.RateLimitError) return { text: 'Gerade zu viele Anfragen. Warte kurz und versuch es dann nochmal.' };
  if (err instanceof Anthropic.BadRequestError) {
    const detail = err.error?.error?.message || err.message || '';
    const credits = /credit/i.test(detail);
    return {
      text: credits
        ? 'Dein Guthaben bei Anthropic ist aufgebraucht. Lade es in der Anthropic Console auf.'
        : 'Die Anfrage wurde abgelehnt.',
      detail: credits ? '' : detail,
    };
  }
  if (err instanceof Anthropic.APIConnectionError) return { text: 'Keine Verbindung. Bist du online?' };
  if (err instanceof Anthropic.InternalServerError) return { text: 'Hannah ist gerade überlastet. Versuch es gleich nochmal.' };
  if (err instanceof Anthropic.APIError) return { text: 'Etwas ist schiefgelaufen.', detail: err.message };
  return { text: 'Etwas ist schiefgelaufen.', detail: String(err?.message || err) };
}
