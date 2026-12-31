import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import * as Speech from "expo-speech";

// Warmer, more natural voices first; names differ per device and browser
const PREFERRED = ["natural", "neural", "enhanced", "premium", "samantha", "serena", "aria", "jenny", "google uk english female"];
export const PAUSE_MS = 800; // a breath between sentences

let run = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let voice: string | undefined;
let playing: AudioPlayer | undefined;

async function pickVoice() {
  const english = (await Speech.getAvailableVoicesAsync()).filter((v) => v.language.startsWith("en"));
  const label = (v: Speech.Voice) => `${v.name} ${v.identifier} ${v.quality}`.toLowerCase();
  for (const want of PREFERRED) {
    const match = english.find((v) => label(v).includes(want));
    if (match) return match.identifier;
  }
}

// The picked voice is English, so Indian-language text asks for its own language instead
const SCRIPTS: [RegExp, string][] = [[/[\u0900-\u097F]/, "hi-IN"], [/[\u0B80-\u0BFF]/, "ta-IN"], [/[\u0C00-\u0C7F]/, "te-IN"]];

/**
 * How many words have been started once `fraction` of a line has been read. Recordings carry no
 * word timings, so each word takes time by its length, plus a rest after punctuation.
 */
export function wordsSpoken(text: string, fraction: number) {
  const weights = text.split(" ").map((w) => w.length + 1 + (/[.!?]$/.test(w) ? 8 : /,$/.test(w) ? 4 : 0));
  const reached = fraction * weights.reduce((a, b) => a + b, 0);
  let start = 0;
  return weights.filter((w) => (start += w) - w < reached).length;
}

export function stopCalm() {
  run += 1;
  clearTimeout(timer);
  playing?.remove();
  playing = undefined;
  Speech.stop();
}

/**
 * Plays the recorded `clip`; without one, or if it fails, the device voice reads `text`
 * slowly, one sentence at a time. onDone runs once, and never after stopCalm().
 */
export async function speakCalm(text: string, onDone: () => void, clip?: number, onProgress?: (fraction: number) => void) {
  stopCalm();
  const mine = run;

  if (clip !== undefined) {
    try {
      const player = createAudioPlayer(clip, { updateInterval: 100 });
      playing = player;
      player.addListener("playbackStatusUpdate", (status) => {
        if (mine === run && status.duration > 0) onProgress?.(status.currentTime / status.duration);
        if (status.didJustFinish && mine === run) {
          stopCalm();
          onDone();
        }
      });
      player.play();
      return;
    } catch (e) {
      console.warn("Voice recording unavailable, using the device voice:", e);
    }
  }

  voice ??= await pickVoice().catch(() => undefined);
  const language = SCRIPTS.find(([script]) => script.test(text))?.[1];
  const sentences = text.match(/[^.!?।]+[.!?।]*/g) ?? [text];

  const say = (i: number) => {
    if (mine !== run) return;
    if (i >= sentences.length) return onDone();
    const next = () => {
      if (mine !== run) return;
      timer = setTimeout(() => say(i + 1), PAUSE_MS);
    };
    onProgress?.(sentences.slice(0, i + 1).join("").length / text.length);
    Speech.speak(sentences[i].trim(), { ...(language ? { language } : { voice }), rate: 0.9, pitch: 1, onDone: next, onError: next });
  };
  say(0);
}
