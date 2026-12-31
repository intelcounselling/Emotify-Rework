import { existsSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { JPMR_STEPS } from "../components/jpmr/jpmrData";

const spoken: string[] = [];
const languages: (string | undefined)[] = [];
vi.mock("expo-audio", () => ({
  createAudioPlayer: () => { throw new Error("no audio"); },
}));
vi.mock("expo-speech", () => ({
  getAvailableVoicesAsync: async () => [],
  speak: (text: string, opts: { onDone: () => void; language?: string }) => { spoken.push(text); languages.push(opts.language); opts.onDone(); },
  stop: () => {},
}));

import { PAUSE_MS, speakCalm, stopCalm, wordsSpoken } from "../utils/calmVoice";

describe("speakCalm", () => {
  afterEach(() => { spoken.length = 0; vi.useRealTimers(); });

  it("pauses between sentences and finishes once", async () => {
    vi.useFakeTimers();
    const done = vi.fn();
    await speakCalm("Let go. Breathe.", done);
    expect(spoken).toEqual(["Let go."]);
    await vi.advanceTimersByTimeAsync(PAUSE_MS * 2);
    expect(spoken).toEqual(["Let go.", "Breathe."]);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("falls back to the device voice when a recording fails", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await speakCalm("Let go.", vi.fn(), 1);
    expect(spoken).toEqual(["Let go."]);
    stopCalm();
  });

  it("asks for the language the text is written in", async () => {
    languages.length = 0;
    await speakCalm("\u0928\u092e\u0938\u094d\u0924\u0947\u0964", vi.fn());
    await speakCalm("Hello.", vi.fn());
    stopCalm();
    expect(languages).toEqual(["hi-IN", undefined]);
  });

  it("says nothing more once stopped", async () => {
    vi.useFakeTimers();
    const done = vi.fn();
    await speakCalm("Let go. Breathe.", done);
    stopCalm();
    await vi.advanceTimersByTimeAsync(PAUSE_MS * 3);
    expect(spoken).toEqual(["Let go."]);
    expect(done).not.toHaveBeenCalled();
  });
});

it("has an up-to-date recording for every relaxation script", () => {
  const recorded = JSON.parse(readFileSync("assets/audio/jpmr/scripts.json", "utf-8"));
  expect(recorded).toEqual(JPMR_STEPS.map((s) => ({ tense: s.tenseScript, release: s.releaseScript })));
  recorded.forEach((_: unknown, i: number) => {
    for (const phase of ["tense", "release"]) {
      expect(existsSync(`assets/audio/jpmr/${String(i).padStart(2, "0")}-${phase}.mp3`)).toBe(true);
    }
  });
});

it("reveals words in step with the voice", () => {
  const line = "Let go. Breathe slowly now.";
  expect([0, 0.01, 1].map((f) => wordsSpoken(line, f))).toEqual([0, 1, 5]);
  expect(wordsSpoken(line, 0.5)).toBeLessThan(4);
});
