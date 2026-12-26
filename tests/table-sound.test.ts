// @vitest-environment happy-dom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

interface FakeAudioController {
  instances: FakeAudioContext[];
}

class FakeAudioContext {
  state: AudioContextState = "suspended";
  currentTime = 0;
  sampleRate = 44_100;
  destination = {};
  oscillatorStarts: number[] = [];
  bufferStarts: number[] = [];
  resumeCalls = 0;
  private resumeDeferred: {
    resolve: () => void;
    reject: (reason?: unknown) => void;
  } | null = null;

  constructor(private readonly autoRun = false) {
    if (autoRun) this.state = "running";
  }

  createGain() {
    const node = {
      gain: {
        value: 0,
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
        setTargetAtTime: vi.fn(),
      },
      connect: vi.fn(() => node),
    };
    return node;
  }

  createOscillator() {
    const node = {
      frequency: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(() => ({ connect: vi.fn() })),
      start: vi.fn((when: number) => {
        this.oscillatorStarts.push(when);
      }),
      stop: vi.fn(),
    };
    return node;
  }

  createBuffer(_channels: number, length: number) {
    const data = new Float32Array(length);
    return { getChannelData: () => data };
  }

  createBufferSource() {
    const node = {
      buffer: null as unknown,
      connect: vi.fn(() => ({ connect: vi.fn(() => ({ connect: vi.fn() })) })),
      start: vi.fn((when: number) => {
        this.bufferStarts.push(when);
      }),
      stop: vi.fn(),
    };
    return node;
  }

  createBiquadFilter() {
    const node = {
      type: "bandpass",
      frequency: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(() => ({ connect: vi.fn() })),
    };
    return node;
  }

  resume() {
    this.resumeCalls += 1;
    return new Promise<void>((resolve, reject) => {
      this.resumeDeferred = { resolve, reject };
    });
  }

  resolveResume(nextState: AudioContextState = "running") {
    this.state = nextState;
    this.currentTime = 0.05;
    const deferred = this.resumeDeferred;
    this.resumeDeferred = null;
    deferred?.resolve();
  }

  rejectResume(error: Error) {
    const deferred = this.resumeDeferred;
    this.resumeDeferred = null;
    deferred?.reject(error);
  }
}

function installFakeAudio(autoRun = false): FakeAudioController {
  const instances: FakeAudioContext[] = [];
  class StubAudioContext extends FakeAudioContext {
    constructor() {
      super(autoRun);
      instances.push(this);
    }
  }
  vi.stubGlobal("AudioContext", StubAudioContext);
  return { instances };
}

async function flushMicrotasks() {
  await Promise.resolve();
  await Promise.resolve();
}

beforeEach(() => {
  vi.resetModules();
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("first-tap audio replay queue", () => {
  it("queues the first-tap cue while AudioContext is suspended and replays it when resume() resolves", async () => {
    const audio = installFakeAudio(false);
    const { TableSound } = await import("../components/table-sound");

    render(
      createElement(
        "div",
        null,
        createElement(TableSound),
        createElement("button", { type: "button" }, "Deal"),
      ),
    );

    const button = screen.getByRole("button", { name: "Deal" });
    fireEvent.pointerDown(button, { button: 0, isPrimary: true });

    expect(audio.instances).toHaveLength(1);
    const ctx = audio.instances[0]!;
    expect(ctx.resumeCalls).toBe(1);
    // Suspended context must NOT schedule oscillators before resume() resolves.
    expect(ctx.oscillatorStarts).toHaveLength(0);
    expect(ctx.bufferStarts).toHaveLength(0);

    ctx.resolveResume("running");
    await flushMicrotasks();

    // "touch" schedules 1 strike oscillator + 1 paper brush buffer.
    expect(ctx.oscillatorStarts).toHaveLength(1);
    expect(ctx.bufferStarts).toHaveLength(1);

    // Subsequent tap while already running plays immediately without re-resuming.
    fireEvent.pointerDown(button, { button: 0, isPrimary: true });
    expect(ctx.resumeCalls).toBe(1);
    expect(ctx.oscillatorStarts).toHaveLength(2);
    expect(ctx.bufferStarts).toHaveLength(2);
  });

  it("does not replay an older tap if a newer cue plays before the resume callback", async () => {
    const audio = installFakeAudio();
    const { TableSound, sound } = await import("../components/table-sound");
    render(
      createElement("div", null, createElement(TableSound), createElement("button", null, "Play")),
    );
    fireEvent.pointerDown(screen.getByRole("button", { name: "Play" }), {
      button: 0,
      isPrimary: true,
    });

    const ctx = audio.instances[0]!;
    ctx.resolveResume();
    sound("seal");
    await flushMicrotasks();

    expect(ctx.oscillatorStarts).toHaveLength(2);
    expect(ctx.bufferStarts).toHaveLength(1);
  });

  it("cancels a queued first-tap cue cleanly if the player mutes before resume() resolves", async () => {
    const audio = installFakeAudio(false);
    const { TableSound, SoundButton } = await import("../components/table-sound");

    render(
      createElement(
        "div",
        null,
        createElement(TableSound),
        createElement(SoundButton),
        createElement("button", { type: "button" }, "Submit"),
      ),
    );

    fireEvent.pointerDown(screen.getByRole("button", { name: "Submit" }), {
      button: 0,
      isPrimary: true,
    });
    const ctx = audio.instances[0]!;
    expect(ctx.oscillatorStarts).toHaveLength(0);

    // Player mutes before AudioContext.resume() resolves.
    fireEvent.click(screen.getByRole("button", { name: "Mute sound" }));
    ctx.resolveResume("running");
    await flushMicrotasks();

    expect(ctx.oscillatorStarts).toHaveLength(0);
    expect(ctx.bufferStarts).toHaveLength(0);
  });

  it("replays the unmute chime when SoundButton enables sound on a suspended AudioContext", async () => {
    localStorage.setItem("poppycock:sound", "off");
    const audio = installFakeAudio(false);
    const { TableSound, SoundButton } = await import("../components/table-sound");

    render(createElement("div", null, createElement(TableSound), createElement(SoundButton)));

    fireEvent.click(screen.getByRole("button", { name: "Turn sound on" }));
    expect(audio.instances).toHaveLength(1);
    const ctx = audio.instances[0]!;
    expect(ctx.oscillatorStarts).toHaveLength(0);

    ctx.resolveResume("running");
    await flushMicrotasks();

    // "turn" plays 1 brush + 1 pluck (3 harmonic oscillators).
    expect(ctx.oscillatorStarts).toHaveLength(3);
    expect(ctx.bufferStarts).toHaveLength(1);
  });

  it("coalesces rapid taps while resuming and drops stale cues or rejected resumes cleanly", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-25T12:00:00Z") });
    const audio = installFakeAudio(false);
    const { TableSound, sound } = await import("../components/table-sound");

    render(
      createElement(
        "div",
        null,
        createElement(TableSound),
        createElement("button", { type: "button" }, "Card A"),
      ),
    );

    // First gesture opens AudioContext and queues "touch"; second cue replaces it with "seal".
    fireEvent.pointerDown(screen.getByRole("button", { name: "Card A" }), {
      button: 0,
      isPrimary: true,
    });
    sound("seal");
    const ctx = audio.instances[0]!;
    expect(ctx.resumeCalls).toBe(1);

    ctx.resolveResume("running");
    await flushMicrotasks();

    // Only the latest queued cue ("seal": 2 strikes + 1 brush) fires, not both.
    expect(ctx.oscillatorStarts).toHaveLength(2);
    expect(ctx.bufferStarts).toHaveLength(1);

    // If AudioContext suspends again and resume() takes longer than the freshness window, drop it.
    ctx.state = "suspended";
    sound("pick");
    vi.advanceTimersByTime(600);
    ctx.resolveResume("running");
    await flushMicrotasks();
    expect(ctx.oscillatorStarts).toHaveLength(2);

    // Rejected resume() clears the pending cue without throwing.
    ctx.state = "suspended";
    sound("touch");
    ctx.rejectResume(new Error("Autoplay blocked"));
    await flushMicrotasks();
    expect(ctx.oscillatorStarts).toHaveLength(2);
  });
});
