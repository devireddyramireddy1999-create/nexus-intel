import crypto from "node:crypto";

// Natural-sounding narration for the daily brief, via OpenAI's text-to-speech model.
// Called only when the listener presses play; results are cached so replays cost nothing.

const OPENAI_SPEECH_URL = "https://api.openai.com/v1/audio/speech";
const SPEECH_MODEL = process.env.OPENAI_TTS_MODEL ?? "gpt-4o-mini-tts";
const SPEECH_TIMEOUT_MS = 30_000;
const MAX_INPUT_CHARS = 3_500;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const CACHE_MAX_ENTRIES = 80;

export const SPEECH_VOICES = ["coral", "sage", "ash", "ballad", "verse"];
const DEFAULT_VOICE = "coral";

const NARRATOR_INSTRUCTIONS = [
  "Voice: a warm, composed morning-news presenter talking to one person they know.",
  "Pace: unhurried and conversational. Take a natural breath between ideas and a slightly longer pause between topics.",
  "Tone: calm, confident and plain-spoken. Never dramatic, never salesy, no exaggerated excitement.",
  "Numbers: say prices and percentages clearly, the way a person reads them aloud.",
  "Emphasis: lean lightly on the one thing in each sentence that matters most.",
].join(" ");

const cache = new Map();

export class SpeechError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

export async function synthesizeSpeech({ text, voice }) {
  const input = String(text ?? "").trim();
  if (!input) throw new SpeechError("Nothing to read.", 400);
  if (input.length > MAX_INPUT_CHARS) throw new SpeechError("This section is too long to read aloud.", 413);

  const selectedVoice = SPEECH_VOICES.includes(voice) ? voice : DEFAULT_VOICE;
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new SpeechError("Natural voice is not set up: OPENAI_API_KEY is missing.", 503);

  const key = crypto.createHash("sha256").update(`${SPEECH_MODEL}|${selectedVoice}|${input}`).digest("hex");
  const cached = cache.get(key);
  if (cached && Date.now() - cached.createdAt < CACHE_TTL_MS) {
    return { audio: cached.audio, cached: true };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SPEECH_TIMEOUT_MS);

  try {
    const response = await fetch(OPENAI_SPEECH_URL, {
      body: JSON.stringify({
        input,
        instructions: NARRATOR_INSTRUCTIONS,
        model: SPEECH_MODEL,
        response_format: "mp3",
        voice: selectedVoice,
      }),
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      method: "POST",
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new SpeechError(`The voice service returned ${response.status}.`);
    }

    const audio = Buffer.from(await response.arrayBuffer());
    remember(key, audio);
    return { audio, cached: false };
  } catch (error) {
    if (error instanceof SpeechError) throw error;
    throw new SpeechError(controller.signal.aborted ? "The voice service timed out." : "The voice service could not be reached.");
  } finally {
    clearTimeout(timeout);
  }
}

function remember(key, audio) {
  cache.set(key, { audio, createdAt: Date.now() });
  while (cache.size > CACHE_MAX_ENTRIES) {
    cache.delete(cache.keys().next().value);
  }
}
