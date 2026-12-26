"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { Volume2, VolumeX } from "lucide-react";
import type { GameView } from "@/lib/game-types";
import { Button } from "./ui/button";

const preference = "poppycock:sound";
const QUEUE_WINDOW_MS = 500;
const listeners = new Set<() => void>();
let muted = false;
let ctx: AudioContext | undefined;
let output: GainNode | undefined;
let paper: AudioBuffer | undefined;
let pendingCue: { cue: Cue; at: number } | undefined;
let resuming = false;

function setMuted(value: boolean) {
  muted = value;
  if (muted) pendingCue = undefined;
  if (ctx && output) output.gain.setTargetAtTime(muted ? 0 : 0.46, ctx.currentTime, 0.005);
  listeners.forEach((fn) => fn());
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function resumeAndFlush() {
  if (!ctx || muted || resuming || ctx.state === "running") return;
  const engine = ctx;
  resuming = true;
  void engine
    .resume()
    .then(() => {
      resuming = false;
      const queued = pendingCue;
      pendingCue = undefined;
      if (
        queued &&
        !muted &&
        !document.hidden &&
        ctx === engine &&
        engine.state === "running" &&
        Date.now() - queued.at <= QUEUE_WINDOW_MS
      ) {
        play(queued.cue);
      }
    })
    .catch(() => {
      resuming = false;
      pendingCue = undefined;
    });
}

// Create the instrument only in response to a user gesture. No downloads,
// microphone or data from the deck. Audio is never a prerequisite for play.
function unlock() {
  if (muted || !window.AudioContext) return;
  try {
    if (!ctx) {
      const engine = new AudioContext();
      output = engine.createGain();
      output.gain.value = 0.46;
      output.connect(engine.destination);
      paper = engine.createBuffer(1, Math.ceil(engine.sampleRate * 0.25), engine.sampleRate);
      const samples = paper.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = 2 * Math.random() - 1;
      ctx = engine;
    }
    if (ctx.state !== "running") resumeAndFlush();
  } catch {
    /* The visual feedback is complete without audio. */
  }
}

type Cue = "touch" | "pick" | "deal" | "seal" | "reveal" | "win" | "turn";

export function sound(cue: Cue) {
  if (!ctx || !output || !paper || muted || document.hidden) return;
  if (ctx.state !== "running") {
    pendingCue = { cue, at: Date.now() };
    resumeAndFlush();
    return;
  }
  // The context can be running before the resume callback drains the queue.
  pendingCue = undefined;
  play(cue);
}

function play(cue: Cue) {
  if (!ctx || !output || !paper || muted || document.hidden || ctx.state !== "running") return;
  const engine = ctx,
    bus = output,
    stock = paper;
  const now = engine.currentTime;
  function strike(freq: number, delay: number, duration: number, volume: number, end = freq) {
    const t = now + delay;
    const tone = engine.createOscillator(),
      gain = engine.createGain();
    tone.frequency.setValueAtTime(freq, t);
    tone.frequency.exponentialRampToValueAtTime(end, t + duration);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    tone.connect(gain).connect(bus);
    tone.start(t);
    tone.stop(t + duration + 0.01);
  }
  function brush(delay: number, duration: number, pitch: number) {
    const t = now + delay;
    const noise = engine.createBufferSource(),
      filter = engine.createBiquadFilter(),
      gain = engine.createGain();
    noise.buffer = stock;
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(pitch, t);
    filter.frequency.exponentialRampToValueAtTime(0.42 * pitch, t + duration);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.18, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    noise.connect(filter).connect(gain).connect(bus);
    noise.start(t);
    noise.stop(t + duration);
  }
  function pluck(hz: number, delay: number) {
    strike(hz, delay, 0.37, 0.14);
    strike(hz * 2.01, delay, 0.12, 0.044);
    strike(hz * 3.98, delay, 0.06, 0.017);
  }
  switch (cue) {
    case "touch":
      strike(380, 0, 0.042, 0.14, 162);
      brush(0, 0.029, 2900);
      break;
    case "pick":
      brush(0, 0.08, 3700);
      strike(610, 0.012, 0.09, 0.09, 720);
      break;
    case "turn":
      brush(0, 0.17, 3200);
      pluck(523.25, 0.06);
      break;
    case "deal":
      [0, 0.065, 0.13].forEach((d, i) => brush(d, 0.14, 3900 - i * 420));
      strike(280, 0.14, 0.1, 0.17, 146);
      break;
    case "seal":
      brush(0, 0.08, 1800);
      strike(270, 0, 0.15, 0.38, 74);
      strike(720, 0.035, 0.085, 0.08, 590);
      break;
    case "reveal":
      brush(0, 0.19, 4500);
      [293.66, 440, 554.37, 659.25].forEach((n, i) => pluck(n, i * 0.082));
      break;
    case "win":
      [293.66, 440, 587.33, 739.99, 880, 1174.66].forEach((n, i) =>
        pluck(n, [0, 0.09, 0.18, 0.33, 0.42, 0.57][i]!),
      );
      strike(146.83, 0.57, 0.62, 0.19);
      break;
  }
}

export function TableSound() {
  useEffect(() => {
    function sync() {
      try {
        setMuted(localStorage.getItem(preference) === "off");
      } catch {}
    }
    function press(event: PointerEvent | KeyboardEvent) {
      if (event instanceof KeyboardEvent && (event.repeat || !["Enter", " "].includes(event.key)))
        return;
      if (event instanceof PointerEvent && (event.button !== 0 || !event.isPrimary)) return;
      if (!(event.target instanceof Element)) return;
      const target = event.target.closest(
        "button, summary, [role=radio], [role=tab], [role=menuitem], label.option",
      );
      if (
        !target ||
        target.matches(":disabled,[aria-disabled=true],[data-sound-switch],[data-own]")
      )
        return;
      unlock();
      sound("touch");
    }
    sync();
    window.addEventListener("storage", sync);
    document.addEventListener("pointerdown", press, true);
    document.addEventListener("keydown", press, true);
    return () => {
      document.removeEventListener("pointerdown", press, true);
      document.removeEventListener("keydown", press, true);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return null;
}

export function useMuted() {
  return useSyncExternalStore(
    subscribe,
    () => muted,
    () => false,
  );
}

export function SoundButton() {
  const silent = useMuted();
  const Icon = silent ? VolumeX : Volume2;
  const label = silent ? "Turn sound on" : "Mute sound";
  return (
    <Button
      data-sound-switch=""
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      title={label}
      onClick={() => {
        setMuted(!muted);
        try {
          localStorage.setItem(preference, muted ? "off" : "on");
        } catch {}
        if (!muted) {
          unlock();
          sound("turn");
        }
      }}
    >
      <Icon aria-hidden="true" />
    </Button>
  );
}

// Compare server receipts between frames. Presence updates, failed mutations
// and a cold reload must never sound like a newly locked answer.
export function useDealSounds(game: GameView | null | undefined) {
  const previous = useRef<GameView | null | undefined>(undefined);
  useEffect(() => {
    const last = previous.current;
    previous.current = game;
    if (!game || last === undefined) return;
    if (!last || game.gameId !== last.gameId || game.round !== last.round) sound("deal");
    else if (last.phase !== game.phase) {
      if (game.phase === "finished") sound("win");
      if (game.phase === "reveal") sound("reveal");
      if (game.phase === "voting") sound("deal");
    } else if ((!last.submitted && game.submitted) || (!last.ownVoteId && game.ownVoteId))
      sound("seal");
  }, [game]);
}
