import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getDayPart, getGreeting } from "@/lib/greeting";
import { formatLocalTime } from "@/lib/utils";
import { buildAccessHeaders } from "@/services/accessService";
import type { ChangeInsight, GeneratedBriefing } from "@/types/intel";

/**
 * Reads the generated brief aloud.
 *
 * - "natural": a human-sounding narrator (OpenAI text-to-speech via our /api/speech route). Audio is
 *   requested one section at a time, only after the listener presses play, and the next section is
 *   fetched while the current one plays so there is no gap. Pause is a true pause.
 * - "device": the browser's built-in voice (Web Speech API). Used when the natural voice is
 *   unavailable, or when the listener picks it. Free and offline, but more synthetic.
 */

export type SpeechSegment = {
  title: string;
  text: string;
};

export type SpeechEngine = "natural" | "device";
export type SpeechStatus = "idle" | "loading" | "playing" | "paused" | "error";

export type VoiceOption = { id: string; label: string; engine: SpeechEngine };

export const SPEECH_RATES = [0.9, 1, 1.15, 1.3] as const;

const NATURAL_VOICES: VoiceOption[] = [
  { id: "coral", label: "Coral", engine: "natural" },
  { id: "sage", label: "Sage", engine: "natural" },
  { id: "ash", label: "Ash", engine: "natural" },
  { id: "ballad", label: "Ballad", engine: "natural" },
  { id: "verse", label: "Verse", engine: "natural" },
];

const rateKey = "nexus-brief-speech-rate:v1";
const voiceKey = "nexus-brief-speech-voice:v2";
const MAX_SEGMENT_CHARS = 3_000;

/* ------------------------------------------------------------------ */
/* Script: written to be heard, not read.                              */
/* ------------------------------------------------------------------ */

const SPOKEN_TERMS: Array<[RegExp, string]> = [
  [/\bBTC\s*\/\s*ETH\b/g, "Bitcoin and Ether"],
  [/\bSPY\s*\/\s*QQQ\b/g, "the S&P 500 and the Nasdaq"],
  [/\bBTC\b/g, "Bitcoin"],
  [/\bETH\b/g, "Ether"],
  [/\bSOL\b/g, "Solana"],
  [/\bXAU\b/g, "gold"],
  [/\bSPY\b/g, "the S&P 500"],
  [/\bSPX\b/g, "the S&P 500"],
  [/\bQQQ\b/g, "the Nasdaq"],
  [/\bNDX\b/g, "the Nasdaq 100"],
  [/\bDXY\b/g, "the dollar index"],
  [/\bGLD\b/g, "gold"],
  [/\b24h\b/gi, "24-hour"],
  [/\bvs\.?\s/gi, "versus "],
  [/\be\.g\.,?\s/gi, "for example, "],
  [/\bi\.e\.,?\s/gi, "that is, "],
  [/\bYoY\b/g, "year over year"],
  [/\bQoQ\b/g, "quarter over quarter"],
];

export function buildBriefingScript(
  briefing: GeneratedBriefing,
  changeInsights: ChangeInsight[] = [],
  now: Date = new Date(),
): SpeechSegment[] {
  const segments: SpeechSegment[] = [];
  const add = (title: string, text: string) => {
    splitLong(speakable(text)).forEach((part, index) => {
      if (part) segments.push({ title: index ? `${title}, continued` : title, text: part });
    });
  };

  const day = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(now);
  // The player greets once, here. The brief itself also carries a "Greeting" section and the AI
  // sometimes opens other lines with "Good evening, Ram"; those are skipped or trimmed below.
  add(
    "Headline",
    `${greetingFor(now)}. Here's your NEXUS brief for ${day}, put together at ${formatLocalTime(briefing.generatedAt)}. ${sentence(withoutGreeting(briefing.headline))}`,
  );

  // Every sentence is read once: anything already said (or nearly the same) is skipped later on.
  const said: string[] = [];
  const fresh = (text: string) =>
    splitSentences(text).filter((part) => {
      const key = sentenceKey(part);
      if (!key || said.some((other) => isNearDuplicate(key, other))) return false;
      said.push(key);
      return true;
    });
  fresh(withoutGreeting(briefing.headline));

  const changes = changeInsights
    .slice(0, 3)
    .map((insight) => sentence(insight.text))
    .filter(Boolean)
    .filter((text) => fresh(text).length);
  if (changes.length) {
    const joined =
      changes.length === 1
        ? changes[0]
        : `${changes.slice(0, -1).join(" ")} And ${lowerFirst(changes[changes.length - 1])}`;
    add("What changed", `First, what's changed since you last checked. ${joined}`);
  }

  const spokenSections = briefing.sections
    .filter((section) => !GREETING_SECTION.test(section.title.trim()))
    .map((section) => ({
      title: section.title,
      items: section.items
        .map(withoutGreeting)
        .map(sentence)
        .filter(Boolean)
        // App notices ("Personal context is not set yet…") stay on screen but are not read out.
        .filter((item) => !/personal context is not set/i.test(item))
        .flatMap((item) => fresh(item)),
    }))
    .filter((section) => section.items.length);

  spokenSections.forEach((section, index) => {
    add(section.title, `${transitionFor(spokenName(section.title), index, spokenSections.length)} ${section.items.join(" ")}`);
  });

  add("Sign-off", `That's your brief. ${getDayPart(now) === "evening" ? "Have a good evening." : "Have a good day."}`);
  return segments;
}

const GREETING_SECTION = /^(greeting|greetings|welcome)$/i;

function splitSentences(text: string) {
  return text
    .split(/(?<=[.!?])\s+(?=[A-Z("'])/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function sentenceKey(text: string) {
  return text.toLowerCase().replace(/[^a-z0-9%$.]+/g, " ").replace(/\s+/g, " ").trim();
}

/** Same words in a different order, or one sentence contained in another, counts as a repeat. */
function isNearDuplicate(a: string, b: string) {
  if (a === b) return true;
  const wordsA = new Set(a.split(" ").filter((word) => word.length > 2));
  const wordsB = new Set(b.split(" ").filter((word) => word.length > 2));
  if (wordsA.size < 5 || wordsB.size < 5) return false;
  let shared = 0;
  for (const word of wordsA) if (wordsB.has(word)) shared += 1;
  return shared / Math.min(wordsA.size, wordsB.size) >= 0.8;
}

/** "Good evening, Ram. Markets slipped…" → "Markets slipped…" */
function withoutGreeting(text: string) {
  return text.replace(/^\s*(good\s+(morning|afternoon|evening|night)|hello|hi|hey)\b[\s,]*(ram\b)?[\s,.!:-]*/i, "").trim();
}

/** Section titles read aloud the way a person would say them. */
const SPOKEN_SECTION_NAMES: Record<string, string> = {
  "executive summary": "the big picture",
  "nexus read": "my read",
  "world situation": "the world",
  "geopolitical risk": "geopolitical risk",
  "market snapshot": "markets",
  "crypto watch": "crypto",
  "ai & tech signals": "AI and tech",
  "personal priority recommendation": "your priority",
  "personal command": "what this means for you",
  "action list for the day": "today's actions",
};

function spokenName(title: string) {
  return SPOKEN_SECTION_NAMES[title.trim().toLowerCase()] ?? title;
}

function greetingFor(now: Date) {
  return getGreeting(now);
}

function transitionFor(title: string, index: number, total: number) {
  const name = title.replace(/[.:]+$/, "");
  if (index === 0) return `Let's start with ${name}.`;
  if (index === total - 1 && total > 1) return `And finally, ${name}.`;
  const middle = [`Moving on to ${name}.`, `Turning to ${name}.`, `Now, ${name}.`];
  return middle[(index - 1) % middle.length];
}

function speakable(value: string) {
  let text = value
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[•*#_`>|~]/g, " ")
    .replace(/->|→/g, " to ")
    .replace(/\s+/g, " ")
    .trim();
  text = text
    // "S&P 500 (SPY) $728" → "S&P 500 $728": the fund ticker is noise when heard.
    .replace(/\s*\((?:SPY|QQQ|GLD|USO)\)/g, "")
    // A source in brackets at the end of a sentence ("… (NPR World).") is shown on screen, not read.
    .replace(/\s*\((?=[^)]*[A-Za-z])[A-Z][^()\d%$]{1,40}\)(?=[.!?]|\s*$)/g, "")
    .replace(/Confidence\s*\/\s*Data Quality:[^.]*\.?/gi, "");
  for (const [pattern, replacement] of SPOKEN_TERMS) text = text.replace(pattern, replacement);
  // A ticker swapped in at the start of a sentence ("the S&P 500 slipped") gets its capital back.
  return text.replace(/(^|[.!?]\s+)([a-z])/g, (_match, lead: string, letter: string) => lead + letter.toUpperCase());
}

function sentence(value: string) {
  const text = value.replace(/^[-–—\s]+/, "").trim();
  if (!text) return "";
  return /[.!?]$/.test(text) ? text : `${text}.`;
}

function lowerFirst(value: string) {
  // Keep proper nouns capitalised; only soften common sentence openers after "And".
  return /^(The|A|An|This|That|It|Crypto|Equities|Stocks|Markets|Risk)\b/.test(value)
    ? value.charAt(0).toLowerCase() + value.slice(1)
    : value;
}

function splitLong(text: string) {
  if (text.length <= MAX_SEGMENT_CHARS) return [text];
  const parts: string[] = [];
  let current = "";
  for (const piece of text.match(/[^.!?]+[.!?]+\s*/g) ?? [text]) {
    if ((current + piece).length > MAX_SEGMENT_CHARS && current) {
      parts.push(current.trim());
      current = "";
    }
    current += piece;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

/* ------------------------------------------------------------------ */
/* Player hook                                                         */
/* ------------------------------------------------------------------ */

export function isDeviceSpeechSupported() {
  return typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
}

function readStored(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the setting just won't persist.
  }
}

export function useBriefingSpeech(briefing: GeneratedBriefing | null, changeInsights: ChangeInsight[]) {
  const deviceSupported = isDeviceSpeechSupported();
  const segments = useMemo(
    () => (briefing ? buildBriefingScript(briefing, changeInsights) : []),
    // Re-script only when a new brief arrives, so live insight updates never reset playback mid-listen.
    [briefing?.generatedAt, briefing?.headline], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const [status, setStatus] = useState<SpeechStatus>("idle");
  const [segmentIndex, setSegmentIndex] = useState(0);
  const [segmentProgress, setSegmentProgress] = useState(0);
  const [notice, setNotice] = useState("");
  const [deviceVoices, setDeviceVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceId, setVoiceId] = useState<string>(() => readStored(voiceKey) ?? "natural:coral");
  const [naturalFailed, setNaturalFailed] = useState(false);
  const [rate, setRateState] = useState<number>(() => {
    const stored = Number(readStored(rateKey));
    return SPEECH_RATES.includes(stored as (typeof SPEECH_RATES)[number]) ? stored : 1;
  });

  // Each playback run gets an id; callbacks from a cancelled run see a stale id and do nothing.
  const runRef = useRef(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrls = useRef(new Map<string, Promise<string>>());
  // Chrome can garbage-collect an utterance mid-speech and never fire onend unless it is referenced.
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const deviceSentenceRef = useRef(0);
  const statusRef = useRef<SpeechStatus>("idle");
  statusRef.current = status;

  const [requestedEngine, requestedVoice] = voiceId.split(":") as [SpeechEngine, string];
  const engine: SpeechEngine = requestedEngine === "natural" && !naturalFailed ? "natural" : "device";
  const naturalVoice = NATURAL_VOICES.some((item) => item.id === requestedVoice) ? requestedVoice : "coral";

  const deviceVoice = useMemo(() => {
    const english = deviceVoices.filter((item) => item.lang.toLowerCase().startsWith("en"));
    const pool = english.length ? english : deviceVoices;
    return (
      pool.find((item) => requestedEngine === "device" && item.name === requestedVoice) ??
      pool.find((item) => /(premium|enhanced|natural|neural|samantha|ava|aria|jenny|google us english)/i.test(item.name)) ??
      pool.find((item) => item.default) ??
      pool[0] ??
      null
    );
  }, [deviceVoices, requestedEngine, requestedVoice]);

  const settingsRef = useRef({ rate, deviceVoice, naturalVoice, engine });
  settingsRef.current = { rate, deviceVoice, naturalVoice, engine };

  useEffect(() => {
    if (!deviceSupported) return;
    const load = () => setDeviceVoices(window.speechSynthesis.getVoices());
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", load);
  }, [deviceSupported]);

  /* ---------- shared ---------- */

  const halt = useCallback(() => {
    runRef.current += 1;
    const audio = audioRef.current;
    if (audio) {
      audio.onended = null;
      audio.ontimeupdate = null;
      audio.pause();
    }
    if (deviceSupported) window.speechSynthesis.cancel();
  }, [deviceSupported]);

  const finish = useCallback(() => {
    setStatus("idle");
    setSegmentIndex(0);
    setSegmentProgress(0);
    deviceSentenceRef.current = 0;
  }, []);

  /* ---------- natural voice ---------- */

  const fetchAudio = useCallback(
    (index: number, voice: string) => {
      const segment = segments[index];
      if (!segment) return null;
      const key = `${voice}|${segment.text}`;
      let pending = audioUrls.current.get(key);
      if (!pending) {
        pending = fetch("/api/speech", {
          method: "POST",
          headers: { "content-type": "application/json", ...buildAccessHeaders() },
          body: JSON.stringify({ text: segment.text, voice }),
        }).then(async (response) => {
          if (!response.ok) throw new Error(`speech ${response.status}`);
          return URL.createObjectURL(await response.blob());
        });
        pending.catch(() => audioUrls.current.delete(key));
        audioUrls.current.set(key, pending);
      }
      return pending;
    },
    [segments],
  );

  // The natural engine hands over to the device voice through this ref if the API fails.
  const playDeviceRef = useRef<(index: number, sentence?: number) => void>(() => undefined);

  const playNatural = useCallback(
    async (index: number) => {
      const run = runRef.current;
      const { naturalVoice: voice } = settingsRef.current;
      setSegmentIndex(index);
      setStatus("loading");

      try {
        const url = await fetchAudio(index, voice);
        if (!url || run !== runRef.current) return;
        // Warm the next section while this one plays.
        fetchAudio(index + 1, voice)?.catch(() => undefined);

        const audio = audioRef.current ?? new Audio();
        audioRef.current = audio;
        audio.src = url;
        audio.playbackRate = settingsRef.current.rate;
        audio.ontimeupdate = () => {
          if (run === runRef.current && audio.duration) setSegmentProgress(audio.currentTime / audio.duration);
        };
        audio.onended = () => {
          if (run !== runRef.current) return;
          setSegmentProgress(0);
          if (index + 1 < segments.length) void playNatural(index + 1);
          else finish();
        };
        await audio.play();
        if (run === runRef.current) setStatus("playing");
      } catch {
        if (run !== runRef.current) return;
        setNaturalFailed(true);
        if (deviceSupported) {
          setNotice("Natural voice unavailable right now, so NEXUS switched to your device voice.");
          settingsRef.current.engine = "device";
          playDeviceRef.current(index);
        } else {
          setNotice("Natural voice unavailable right now. Try again in a moment.");
          setStatus("error");
        }
      }
    },
    [deviceSupported, fetchAudio, finish, segments.length],
  );

  /* ---------- device voice ---------- */

  const playDevice = useCallback(
    (index: number, sentenceStart = 0) => {
      if (!deviceSupported) return;
      const run = runRef.current;
      setSegmentIndex(index);
      setStatus("playing");

      const sentences =
        segments[index]?.text.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g)?.map((item) => item.trim()).filter(Boolean) ?? [];
      const speak = (sentenceIndex: number) => {
        if (run !== runRef.current) return;
        if (sentenceIndex >= sentences.length) {
          deviceSentenceRef.current = 0;
          setSegmentProgress(0);
          if (index + 1 < segments.length) playDevice(index + 1);
          else finish();
          return;
        }
        deviceSentenceRef.current = sentenceIndex;
        setSegmentProgress(sentenceIndex / Math.max(1, sentences.length));
        const utterance = new SpeechSynthesisUtterance(sentences[sentenceIndex]);
        const { rate: currentRate, deviceVoice: voice } = settingsRef.current;
        utterance.rate = currentRate;
        if (voice) {
          utterance.voice = voice;
          utterance.lang = voice.lang;
        }
        utterance.onend = () => speak(sentenceIndex + 1);
        utterance.onerror = (event) => {
          if (run !== runRef.current || event.error === "interrupted" || event.error === "canceled") return;
          runRef.current += 1;
          setStatus("error");
          setNotice("Playback stopped. Press play to try again.");
        };
        utteranceRef.current = utterance;
        window.speechSynthesis.speak(utterance);
      };
      speak(sentenceStart);
    },
    [deviceSupported, finish, segments],
  );
  playDeviceRef.current = playDevice;

  /* ---------- public controls ---------- */

  const playSegment = useCallback(
    (index: number) => {
      if (!segments.length) return;
      halt();
      setNotice("");
      setSegmentProgress(0);
      deviceSentenceRef.current = 0;
      const target = Math.max(0, Math.min(index, segments.length - 1));
      if (settingsRef.current.engine === "natural") void playNatural(target);
      else playDevice(target);
    },
    [halt, playDevice, playNatural, segments.length],
  );

  const play = useCallback(() => {
    const current = statusRef.current;
    if (current === "playing" || current === "loading") return;
    if (current === "paused") {
      setNotice("");
      const audio = audioRef.current;
      if (settingsRef.current.engine === "natural" && audio?.getAttribute("src")) {
        // True resume, mid-word, from where the listener paused.
        audio
          .play()
          .then(() => setStatus("playing"))
          .catch(() => playSegment(segmentIndex));
        return;
      }
      if (settingsRef.current.engine === "natural") {
        playSegment(segmentIndex);
        return;
      }
      halt();
      playDevice(segmentIndex, deviceSentenceRef.current);
      return;
    }
    playSegment(segmentIndex);
  }, [halt, playDevice, playSegment, segmentIndex]);

  const pause = useCallback(() => {
    const current = statusRef.current;
    if (current !== "playing" && current !== "loading") return;
    if (settingsRef.current.engine === "natural" && current === "playing" && audioRef.current) {
      audioRef.current.pause();
    } else {
      // Still loading, or a device voice: cancel and remember the position.
      // (speechSynthesis.pause() is unreliable in Chrome and on Android.)
      halt();
      if (audioRef.current) audioRef.current.removeAttribute("src");
    }
    setStatus("paused");
  }, [halt]);

  const stop = useCallback(() => {
    halt();
    if (audioRef.current) audioRef.current.removeAttribute("src");
    setNotice("");
    finish();
  }, [finish, halt]);

  const skipSegment = useCallback(
    (direction: 1 | -1) => {
      const target = segmentIndex + direction;
      if (target >= segments.length) {
        stop();
        return;
      }
      const active = statusRef.current === "playing" || statusRef.current === "loading";
      if (active) {
        playSegment(Math.max(0, target));
        return;
      }
      halt();
      if (audioRef.current) audioRef.current.removeAttribute("src");
      deviceSentenceRef.current = 0;
      setSegmentProgress(0);
      setSegmentIndex(Math.max(0, target));
    },
    [halt, playSegment, segmentIndex, segments.length, stop],
  );

  const setRate = useCallback(
    (next: number) => {
      setRateState(next);
      writeStored(rateKey, String(next));
      settingsRef.current.rate = next;
      if (audioRef.current) audioRef.current.playbackRate = next;
      if (settingsRef.current.engine === "device" && statusRef.current === "playing") {
        halt();
        playDevice(segmentIndex, deviceSentenceRef.current);
      }
    },
    [halt, playDevice, segmentIndex],
  );

  const setVoice = useCallback(
    (id: string) => {
      const wasPlaying = statusRef.current === "playing" || statusRef.current === "loading";
      setVoiceId(id);
      writeStored(voiceKey, id);
      halt();
      if (audioRef.current) audioRef.current.removeAttribute("src");
      deviceSentenceRef.current = 0;
      setSegmentProgress(0);
      setNotice("");

      const [nextEngine, nextVoice] = id.split(":") as [SpeechEngine, string];
      if (nextEngine === "natural") {
        setNaturalFailed(false);
        settingsRef.current.naturalVoice = nextVoice;
      } else {
        settingsRef.current.deviceVoice =
          deviceVoices.find((item) => item.name === nextVoice) ?? settingsRef.current.deviceVoice;
      }
      settingsRef.current.engine = nextEngine;

      if (wasPlaying) {
        if (nextEngine === "natural") void playNatural(segmentIndex);
        else playDevice(segmentIndex);
      }
    },
    [deviceVoices, halt, playDevice, playNatural, segmentIndex],
  );

  // A new brief replaces the old script: stop, and free the audio fetched for the previous one.
  useEffect(() => {
    halt();
    finish();
    setNotice("");
    const urls = audioUrls.current;
    return () => {
      urls.forEach((pending) => pending.then((url) => URL.revokeObjectURL(url)).catch(() => undefined));
      urls.clear();
    };
  }, [finish, halt, segments]);

  // Leaving the dashboard stops speech so it never plays without a visible control.
  useEffect(() => () => halt(), [halt]);

  const voices = useMemo<VoiceOption[]>(() => {
    const english = deviceVoices.filter((item) => item.lang.toLowerCase().startsWith("en"));
    const device = (english.length ? english : deviceVoices).map((item) => ({
      id: `device:${item.name}`,
      label: item.name.replace(/^(Microsoft|Google)\s+/, ""),
      engine: "device" as const,
    }));
    return [...NATURAL_VOICES.map((item) => ({ ...item, id: `natural:${item.id}` })), ...device];
  }, [deviceVoices]);

  const selectedVoiceId =
    engine === "natural" ? `natural:${naturalVoice}` : deviceVoice ? `device:${deviceVoice.name}` : voiceId;

  return {
    available: segments.length > 0,
    segments,
    status,
    currentSegment: segmentIndex,
    segmentProgress,
    started: status !== "idle" || segmentIndex > 0,
    engine,
    notice,
    rate,
    voices,
    selectedVoiceId,
    play,
    pause,
    stop,
    skipSegment,
    setRate,
    setVoice,
  };
}

export type BriefingSpeech = ReturnType<typeof useBriefingSpeech>;
