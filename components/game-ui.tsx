"use client";

import { useId, useRef, type ReactNode, type RefObject } from "react";
import { CircleAlert, CircleHelp, Crown, LoaderCircle, Trophy } from "lucide-react";
import type { GameView } from "@/lib/game-types";
import { buildPodium, rankPlayers } from "@/lib/standings";
import { Face } from "@/app/avatar";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export function Brand() {
  return (
    <span className="wordmark" aria-label="Poppycock">
      <img
        className="rooster-mark"
        src="/brand/rooster.webp"
        width="192"
        height="192"
        alt=""
        draggable={false}
      />
      Poppycock
    </span>
  );
}

export function BusyIcon() {
  return <LoaderCircle className="size-4 shrink-0 motion-safe:animate-spin" aria-hidden="true" />;
}

export function ErrorNotice({ message, id }: { message: string; id?: string }) {
  return (
    <div className="error-notice" role="alert" id={id}>
      <CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <p>{message}</p>
    </div>
  );
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  onConfirm,
  busy = false,
  error,
  unavailable,
  destructive = false,
  cancelLabel = "Cancel",
  returnFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  busy?: boolean;
  error?: string;
  unavailable?: string;
  destructive?: boolean;
  cancelLabel?: string;
  returnFocus?: RefObject<HTMLElement | null>;
}) {
  const cancel = useRef<HTMLButtonElement>(null);
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) onOpenChange(next);
      }}
    >
      <AlertDialogContent initialFocus={cancel} finalFocus={returnFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription render={<div />} className="space-y-3">
            {description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && <ErrorNotice message={error} />}
        {unavailable && (
          <p className="text-sm text-muted-foreground" role="status">
            {unavailable}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel ref={cancel} disabled={busy}>
            {cancelLabel}
          </AlertDialogCancel>
          <AlertDialogAction
            variant={destructive ? "destructive" : "default"}
            disabled={busy || Boolean(unavailable)}
            aria-busy={busy}
            onClick={onConfirm}
          >
            {busy && <BusyIcon />}
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function RulesDialog({
  open,
  onOpenChange,
  returnFocus,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  returnFocus?: RefObject<HTMLElement | null>;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open === undefined && (
        <DialogTrigger render={<Button variant="ghost" size="sm" />}>
          <CircleHelp className="hidden min-[360px]:block" aria-hidden="true" />
          How to play
        </DialogTrigger>
      )}
      <DialogContent initialFocus={title} finalFocus={returnFocus}>
        <DialogHeader>
          <DialogTitle ref={title} tabIndex={-1} className="outline-none">
            How to play
          </DialogTitle>
          <DialogDescription>3–12 players. Six untimed rounds.</DialogDescription>
        </DialogHeader>
        <ol className="rules-steps">
          <li>
            <span aria-hidden="true">1</span>
            <div>
              <h3>Write an answer</h3>
              <p>
                Everyone gets the same question. Invent a believable answer and submit it. You can't
                change it afterward. For bragging rights, privately pick a friend you think will
                fall for it.
              </p>
            </div>
          </li>
          <li>
            <span aria-hidden="true">2</span>
            <div>
              <h3>Find the truth</h3>
              <p>
                The real answer is mixed with everyone's bluffs. Choose one, then lock your vote.
                You can't vote for your own bluff.
              </p>
            </div>
          </li>
          <li>
            <span aria-hidden="true">3</span>
            <div>
              <h3>See who you fooled</h3>
              <p>
                Reveal the truth, the bluffs, and the scores. Any player can start the next round
                when the table is ready. Revisit earlier votes in the round book.
              </p>
            </div>
          </li>
        </ol>
        <div className="rounded-md bg-secondary p-4">
          <h3 className="mb-2 font-bold">Scoring</h3>
          <dl className="grid grid-cols-[minmax(0,1fr)_max-content] items-baseline gap-x-4 gap-y-3 text-sm wrap-anywhere [&_dd]:text-right [&_dd]:font-bold [&_dd]:tabular-nums">
            <dt>Vote for the truth</dt>
            <dd>+2 points</dd>
            <dt>Each player you fool</dt>
            <dd>+1 point</dd>
            <dt>Write the exact truth (you sit out the vote)</dt>
            <dd>+2 points</dd>
          </dl>
        </div>
        <details className="help-disclosure">
          <summary>A few special cases</summary>
          <div className="space-y-3 pt-3 text-sm text-muted-foreground">
            <p>
              Write the exact truth? You earn 2 points and don't vote that round. Matching ignores
              case, spacing, and final punctuation—not differences in meaning.
            </p>
            <p>
              Matching bluffs appear as one choice. Every author earns a point for each player
              fooled. Tied final scores share the win.
            </p>
            <p>
              Writing and voting end when everyone eligible finishes. The host can also end either
              step, skipping unfinished answers or votes. Players who join mid-game watch until the
              next game.
            </p>
          </div>
        </details>
      </DialogContent>
    </Dialog>
  );
}

const podiumNames = new Intl.ListFormat("en", { style: "short", type: "conjunction" });

export function Scoreboard({
  game,
  final = false,
  reasons,
  viewerId,
}: {
  game: GameView;
  final?: boolean;
  reasons?: Map<string, string[]>;
  viewerId?: string;
}) {
  const id = useId();
  const ranked = rankPlayers(game.players);

  if (reasons) {
    return (
      <section
        id="round-scores"
        tabIndex={-1}
        className="surface-panel scoreboard deal-scoreboard"
        aria-labelledby={id}
      >
        <div className="deal-score-head">
          <div className="min-w-0">
            <h2 id={id} className="deal-sec">
              Why points moved
            </h2>
          </div>
          <div className="deal-score-columns" aria-hidden="true">
            <span>Round</span>
            <span>Total</span>
          </div>
        </div>
        <ol className="deal-score-list">
          {ranked.map(({ player, rank, tied, rankLabel }) => {
            const parts = reasons.get(player.playerId) ?? ["No points this round"];
            const delta = player.roundPoints;
            const isLeader = rank === 1 && player.score > 0;
            const isYou = player.playerId === viewerId;
            return (
              <li
                className="deal-score-row"
                key={player.playerId}
                data-leader={isLeader ? "true" : undefined}
                data-you={isYou ? "true" : undefined}
                data-tied={tied ? "true" : undefined}
              >
                <span
                  className="deal-score-rank"
                  data-leader={isLeader ? "true" : undefined}
                  data-tied={tied ? "true" : undefined}
                >
                  <span className="sr-only">{tied ? `Tied for rank ${rank}` : `Rank ${rank}`}</span>
                  <span aria-hidden="true">{rankLabel}</span>
                </span>
                <Face small playerId={player.playerId} seat={player.seatIndex} />
                <div className="deal-score-who">
                  <p className="deal-score-name">
                    <b>{player.name}</b>
                    {isYou && <span className="deal-you">you</span>}
                    {tied && <span className="deal-tie-tag">Tie</span>}
                  </p>
                  <p className="deal-score-why">{parts.join(" · ")}</p>
                </div>
                <div className="deal-score-delta" data-zero={delta === 0 || undefined}>
                  <span className="deal-delta-pill">{delta > 0 ? `+${delta}` : "0"}</span>
                  <span className="sr-only"> this round</span>
                </div>
                <div className="deal-score-total">
                  <b>{player.score}</b>
                  <span className="sr-only"> total</span>
                </div>
              </li>
            );
          })}
        </ol>
        <p className="deal-legend">
          +2 truth found or exact match · +1 per player fooled by your bluff.
        </p>
      </section>
    );
  }

  if (final) {
    const podium = buildPodium(game.players);
    const maxScore = Math.max(1, podium.maxScore);
    const runnerUp = podium.ranked.find((entry) => entry.rank > 1);
    const summaryLine = podium.everyoneTied
      ? `Everyone tied at ${podium.maxScore} ${podium.maxScore === 1 ? "pt" : "pts"}`
      : podium.tiedForFirst
        ? `Shared 1st place at ${podium.maxScore} ${podium.maxScore === 1 ? "pt" : "pts"}`
        : runnerUp
          ? `Won by ${podium.margin} ${podium.margin === 1 ? "pt" : "pts"} over ${runnerUp.player.name}`
          : `Finished with ${podium.maxScore} ${podium.maxScore === 1 ? "pt" : "pts"}`;

    return (
      <section className="podium-wrap" aria-labelledby={id}>
        <div className="podium-card" data-tied-first={podium.tiedForFirst ? "true" : undefined}>
          <div className="podium-sparks" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
          </div>
          <div
            className="podium-deck"
            role="list"
            aria-label="Top finishers podium"
            data-count={podium.slots.length}
          >
            {podium.slots.map((slot) => {
              const isFirst = slot.place === 1;
              const isYouSlot = slot.entries.some((entry) => entry.player.playerId === viewerId);
              const names = podiumNames.format(slot.entries.map((entry) => entry.player.name));
              const slotKey = slot.entries.map((entry) => entry.player.playerId).join("-");
              return (
                <div
                  key={slotKey}
                  role="listitem"
                  className="podium-slot"
                  data-place={slot.place}
                  data-you={isYouSlot ? "true" : undefined}
                >
                  {isFirst && (
                    <span className="podium-crown" aria-hidden="true">
                      <Crown size={18} strokeWidth={2.4} />
                    </span>
                  )}
                  <div
                    className="podium-avatars"
                    data-multi={slot.entries.length > 1 ? "true" : undefined}
                  >
                    {slot.entries.map((entry) => (
                      <Face
                        key={entry.player.playerId}
                        playerId={entry.player.playerId}
                        seat={entry.player.seatIndex}
                        small={!isFirst || slot.entries.length > 1}
                      />
                    ))}
                  </div>
                  <p className="podium-name">
                    <strong>{names}</strong>
                    {isYouSlot && slot.entries.length === 1 && (
                      <span className="deal-you">you</span>
                    )}
                  </p>
                  <p className="podium-pts">
                    {slot.score} <span>{slot.score === 1 ? "pt" : "pts"}</span>
                  </p>
                  <div className="podium-step" aria-hidden="true">
                    <span>{slot.label}</span>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="podium-margin">{summaryLine}</p>
        </div>

        <div className="surface-panel scoreboard podium-standings">
          <div className="podium-standings-head">
            <h2 id={id} className="deal-sec flex items-center gap-2">
              <Trophy className="size-4 shrink-0" aria-hidden="true" />
              Final scores
            </h2>
            <span className="podium-col-label" aria-hidden="true">
              Total
            </span>
          </div>
          <ol className="score-list podium-list">
            {podium.ranked.map(({ player, rank, tied, rankLabel }) => {
              const isLeader = rank === 1;
              const isYou = player.playerId === viewerId;
              const widthPct =
                podium.maxScore > 0 ? Math.max(6, Math.round((player.score / maxScore) * 100)) : 0;
              return (
                <li
                  className="score-row podium-row"
                  data-leader={isLeader ? "true" : undefined}
                  data-you={isYou ? "true" : undefined}
                  data-tied={tied ? "true" : undefined}
                  key={player.playerId}
                >
                  <span
                    className="podium-rank"
                    data-leader={isLeader ? "true" : undefined}
                    data-tied={tied ? "true" : undefined}
                  >
                    <span className="sr-only">
                      {tied ? `Tied for rank ${rank}` : `Rank ${rank}`}
                    </span>
                    <span aria-hidden="true">{rankLabel}</span>
                  </span>
                  <Face small playerId={player.playerId} seat={player.seatIndex} />
                  <div className="podium-row-main">
                    <p className="podium-row-name">
                      <b>{player.name}</b>
                      {isYou && <span className="deal-you">you</span>}
                      {tied && <span className="deal-tie-tag">Tie</span>}
                    </p>
                    <div className="podium-bar" aria-hidden="true">
                      <span style={{ width: `${widthPct}%` }} />
                    </div>
                  </div>
                  <strong className="score-total podium-row-score tabular-nums">
                    {player.score}
                    <span className="sr-only"> points</span>
                  </strong>
                </li>
              );
            })}
          </ol>
        </div>
      </section>
    );
  }

  return (
    <section className="surface-panel scoreboard" aria-labelledby={id}>
      <div className="mb-4 flex items-end justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <h2 id={id} className="section-title flex items-center gap-2">
            <Trophy className="size-6 shrink-0 text-primary" aria-hidden="true" />
            Scores
          </h2>
        </div>
        <span className="shrink-0 text-sm text-muted-foreground">Points</span>
      </div>
      <ol className="score-list">
        {ranked.map(({ player, rank, tied, rankLabel }) => (
          <li className="score-row" key={player.playerId}>
            <span className="w-6 shrink-0 text-center text-sm font-bold tabular-nums">
              <span className="sr-only">{tied ? `Tied for rank ${rank}` : `Rank ${rank}`}</span>
              <span aria-hidden="true">{rankLabel}</span>
            </span>
            <Face small playerId={player.playerId} seat={player.seatIndex} />
            <div className="min-w-0 flex-1">
              <p className="font-bold wrap-anywhere">{player.name}</p>
              {player.roundPoints > 0 && (
                <p className="text-sm font-bold text-success tabular-nums">
                  +{player.roundPoints} this round
                </p>
              )}
            </div>
            <strong className="score-total text-2xl tabular-nums">
              {player.score}
              <span className="sr-only"> points</span>
            </strong>
          </li>
        ))}
      </ol>
    </section>
  );
}
