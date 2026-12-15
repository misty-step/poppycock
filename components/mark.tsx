"use client";

import { Check, Crosshair } from "lucide-react";
import type { GamePlayer } from "@/lib/game-types";
import { Face } from "@/app/avatar";
import { sound } from "./table-sound";

export function readPick(key: string) {
  try {
    return sessionStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}
export function rememberPick(key: string, value: string) {
  try {
    if (value) sessionStorage.setItem(key, value);
    else sessionStorage.removeItem(key);
  } catch {
    /* Use component state in browsers with storage disabled. */
  }
}

export function Mark({
  players,
  pick,
  onPick,
}: {
  players: GamePlayer[];
  pick: string;
  onPick: (id: string) => void;
}) {
  if (!players.length) return null;
  return (
    <fieldset className="mark">
      <legend>
        <Crosshair aria-hidden="true" size={18} /> Who’ll buy your bluff?
      </legend>
      <p>Pick a friend for bragging rights. Optional and private.</p>
      <div className="picks">
        {players.map((player) => (
          <button
            type="button"
            className="pick"
            key={player.playerId}
            aria-pressed={player.playerId === pick}
            onClick={() => {
              sound("pick");
              onPick(player.playerId === pick ? "" : player.playerId);
            }}
          >
            <Face small playerId={player.playerId} seat={player.seatIndex} />
            <span>{player.name}</span>
            {pick === player.playerId && <Check size={16} aria-hidden="true" />}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
