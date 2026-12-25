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
  if (reasons) {
    const ranked = rankPlayers(game.players);
    return (
      <section
        id="round-scores"
        tabIndex={-1}
        className="surface-panel scoreboard deal-scoreboard"
        aria-labelledby={id}
      >
        <div className="deal-score-head">
          <div className="min-w-0">
            <p className="deal-kicker">
              Round {game.round} of {game.totalRounds} · Standings
            </p>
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
          {ranked.map(({ player, rank, tied, rankLabel, leader }) => {
            const parts = reasons.get(player.playerId) ?? ["No points this round"];
            const delta = player.roundPoints;
            const isYou = player.playerId === viewerId;
            return (
              <li
                className="deal-score-row"
                data-leader={leader || undefined}
                data-tied={tied || undefined}
                data-you={isYou || undefined}
                key={player.playerId}
              >
                <span
                  className="deal-score-rank"
                  data-leader={leader || undefined}
                  data-tied={tied || undefined}
                >
                  <span className="sr-only">{tied ? `Tied for rank ${rank}` : `Rank ${rank}`}</span>
                  <span aria-hidden="true">{rankLabel}</span>
                </span>
                <Face small playerId={player.playerId} seat={player.seatIndex} />
                <div className="deal-score-who">
                  <p className="deal-score-name">
                    <b>{player.name}</b>
                    {isYou && <span className="deal-you">you</span>}
                    {tied && <span className="deal-tied">Tied</span>}
                  </p>
                </div>
                <div className="deal-score-delta" data-zero={delta === 0 || undefined}>
                  {delta > 0 ? `+${delta}` : "0"}
                  <span className="sr-only"> this round</span>
                </div>
                <div className="deal-score-total">
                  <b>{player.score}</b>
                  <span className="sr-only"> total</span>
                </div>
                <p className="deal-score-why">{parts.join(" · ")}</p>
              </li>
            );
          })}
        </ol>
        <p className="deal-legend">
          +2 for finding or writing the exact truth · +1 for every player a bluff fools.
        </p>
      </section>
    );
  }

  if (final) {
    const { podium, rest, leaders, extraLeaders, maxScore } = buildPodium(game.players);
    return (
      <section className="surface-panel scoreboard finale-scoreboard" aria-labelledby={id}>
        <div className="finale-score-head">
          <div className="min-w-0">
            <h2 id={id} className="section-title flex items-center gap-2">
              <Trophy className="size-5 shrink-0 text-primary" aria-hidden="true" />
              Final standings
            </h2>
          </div>
          <span className="finale-score-meta">
            {game.players.length} players · {game.totalRounds} rounds
          </span>
        </div>

        <div className="podium-stage">
          <ol className="podium-steps" data-count={podium.length} aria-label="Podium finishers">
            {podium.map(({ player, rank, tied, ordinalLabel, leader, tier, slotOrder }) => {
              const isYou = player.playerId === viewerId;
              return (
                <li
                  key={player.playerId}
                  className="podium-slot"
                  data-tier={tier}
                  data-slot={slotOrder}
                  data-leader={leader || undefined}
                  data-tied={tied || undefined}
                  data-you={isYou || undefined}
                >
                  <div className="podium-avatar-wrap">
                    {leader && (
                      <span className="podium-crown" aria-hidden="true">
                        <Crown size={15} strokeWidth={2.4} />
                      </span>
                    )}
                    <Face playerId={player.playerId} seat={player.seatIndex} />
                  </div>
                  <p className="podium-name">
                    <b>{player.name}</b>
                    {isYou && <span className="podium-you">you</span>}
                  </p>
                  <div className="podium-plinth">
                    <span className="podium-rank">
                      <span className="sr-only">
                        {tied ? `Tied for rank ${rank}` : `Rank ${rank}`}
                      </span>
                      <span aria-hidden="true">{ordinalLabel}</span>
                    </span>
                    <strong className="podium-pts">
                      {player.score}
                      <small>{player.score === 1 ? "pt" : "pts"}</small>
                    </strong>
                  </div>
                </li>
              );
            })}
          </ol>
          {extraLeaders > 0 && (
            <p className="podium-tie-note">
              {leaders.length}-way tie for 1st — all co-champions highlighted below.
            </p>
          )}
        </div>

        {rest.length > 0 && (
          <ol className="score-list podium-rest" aria-label="Remaining players">
            {rest.map(({ player, rank, tied, rankLabel, leader }) => {
              const isYou = player.playerId === viewerId;
              const pct =
                maxScore > 0 ? Math.max(8, Math.round((player.score / maxScore) * 100)) : 0;
              return (
                <li
                  className="score-row podium-rest-row"
                  data-leader={leader ? "true" : undefined}
                  data-tied={tied ? "true" : undefined}
                  data-you={isYou ? "true" : undefined}
                  key={player.playerId}
                >
                  <span className="podium-rest-rank" data-tied={tied || undefined}>
                    <span className="sr-only">
                      {tied ? `Tied for rank ${rank}` : `Rank ${rank}`}
                    </span>
                    <span aria-hidden="true">{rankLabel}</span>
                  </span>
                  <Face small playerId={player.playerId} seat={player.seatIndex} />
                  <div className="min-w-0 flex-1">
                    <p className="podium-rest-name">
                      <b>{player.name}</b>
                      {isYou && <span className="podium-you">you</span>}
                      {tied && <span className="podium-tied-tag">Tied</span>}
                    </p>
                    {maxScore > 0 && (
                      <div className="podium-meter" aria-hidden="true">
                        <span style={{ width: `${pct}%` }} />
                      </div>
                    )}
                  </div>
                  <strong className="score-total podium-rest-pts tabular-nums">
                    {player.score}
                    <span className="sr-only"> points</span>
                  </strong>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    );
  }

  const ranked = rankPlayers(game.players);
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
        {ranked.map(({ player, rank, tied, rankLabel }) => {
          const isYou = player.playerId === viewerId;
          return (
            <li className="score-row" data-you={isYou || undefined} key={player.playerId}>
              <span className="w-7 shrink-0 text-center text-sm font-bold tabular-nums">
                <span className="sr-only">{tied ? `Tied for rank ${rank}` : `Rank ${rank}`}</span>
                <span aria-hidden="true">{rankLabel}</span>
              </span>
              <Face small playerId={player.playerId} seat={player.seatIndex} />
              <div className="min-w-0 flex-1">
                <p className="font-bold wrap-anywhere">
                  {player.name}
                  {isYou && <span className="podium-you">you</span>}
                </p>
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
          );
        })}
      </ol>
    </section>
  );
}
