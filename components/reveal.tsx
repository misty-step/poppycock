"use client";

import { useRef, useState } from "react";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ExternalLink,
  RotateCcw,
  Crosshair,
  CheckCheck,
} from "lucide-react";
import { Face } from "@/app/avatar";
import type { GameOption, GamePlayer, GameView } from "@/lib/game-types";
import type { Id } from "@/convex/_generated/dataModel";
import { api } from "@/convex/_generated/api";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "./ui/dialog";
import { sound } from "./table-sound";

type Table = { players: GamePlayer[]; viewerId: string };
type Published = FunctionReturnType<typeof api.game.recap>[number];
type Answer = Omit<GameOption, "own">;
const names = new Intl.ListFormat("en", { style: "long", type: "conjunction" });

function who(table: Table, ids: string[] = [], personal = true) {
  return names.format(
    ids.map((id) =>
      personal && id === table.viewerId
        ? "you"
        : (table.players.find((p) => p.playerId === id)?.name ?? "a former player"),
    ),
  );
}

function Faces({ table, ids }: { table: Table; ids: string[] }) {
  return (
    <span className="faces" aria-hidden="true">
      {ids.map((id) => {
        const player = table.players.find((p) => p.playerId === id);
        return player && <Face key={id} small playerId={id} seat={player.seatIndex} />;
      })}
    </span>
  );
}

function Highlights({ best, table }: { best: ReturnType<typeof bestBluffs>; table: Table }) {
  const [index, setIndex] = useState(0);
  const option = best[index];
  if (!option) return <p>Nobody fell for a bluff in six rounds.</p>;
  function deal(step: number) {
    sound("turn");
    setIndex((current) => (current + best.length + step) % best.length);
  }
  return (
    <>
      <article aria-live="polite" aria-atomic="true">
        <p className="kicker">Round {option.round}</p>
        <blockquote key={option.id}>“{option.text}”</blockquote>
        <div className="buyers">
          <Faces table={table} ids={option.authors} />
          <p>
            <strong>{who(table, option.authors, false)}</strong> fooled{" "}
            {who(table, option.voters, false)}.
          </p>
        </div>
      </article>
      {best.length > 1 && (
        <div className="highlights">
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Previous bluff"
            onClick={() => deal(-1)}
          >
            <ArrowLeft />
          </Button>
          <p>
            {index + 1} of {best.length} tied bluffs
          </p>
          <Button variant="outline" size="icon-sm" aria-label="Next bluff" onClick={() => deal(1)}>
            <ArrowRight />
          </Button>
        </div>
      )}
    </>
  );
}

function Citation({ source }: { source: NonNullable<GameView["source"]> }) {
  return (
    <div className="citation">
      <a href={source.url} target="_blank" rel="noopener noreferrer">
        {source.title} <ExternalLink aria-hidden="true" size={14} />
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
      {source.note && (
        <details>
          <summary>About this source</summary>
          <p>{source.note}</p>
        </details>
      )}
    </div>
  );
}

function Ballots({ table, options }: { table: Table; options: Answer[] }) {
  return (
    <div className="ballots">
      {options.map(({ id, authors = [], voters = [], text, truth }, index) => {
        const mine = voters.includes(table.viewerId);
        return (
          <article
            className="ballot"
            key={id}
            data-truth={truth || undefined}
            data-accepted={mine || undefined}
          >
            <div className="ballot-heading">
              <span className="letter" aria-hidden="true">
                {String.fromCharCode(65 + index)}
              </span>
              <h3 className="option-text">{text}</h3>
            </div>
            <div className="attribution">
              <div>
                {truth ? (
                  <span className="stamp true">
                    <Check aria-hidden="true" size={15} /> The truth
                  </span>
                ) : (
                  <>
                    <Faces ids={authors} table={table} />
                    <span>
                      Written by <b>{who(table, authors)}</b>
                    </span>
                  </>
                )}
              </div>
              {truth && authors.length > 0 && (
                <div>
                  <Faces ids={authors} table={table} />
                  <span>
                    Also answered by <b>{who(table, authors)}</b>
                  </span>
                </div>
              )}
              <div>
                {voters.length ? (
                  <>
                    <Faces ids={voters} table={table} />
                    <span>
                      {truth ? "Found by" : "Fooled"} <b>{who(table, voters)}</b>
                    </span>
                  </>
                ) : (
                  <span>No votes</span>
                )}
              </div>
            </div>
            {mine && (
              <span className="your-vote">
                <CheckCheck aria-hidden="true" size={15} /> Your locked vote
              </span>
            )}
          </article>
        );
      })}
    </div>
  );
}

// One person can narrate the vote on their phone. Nothing here advances
// the table or changes a score. Only render from an already public result.
export function Reading({
  options,
  table,
  finish,
}: {
  options: Answer[];
  table: Table;
  finish: () => void;
}) {
  const votes = options.flatMap((option) =>
    (option.voters ?? []).map((voter) => ({ option, voter })),
  );
  const [index, setIndex] = useState(0);
  const [turned, setTurned] = useState(false);
  const vote = votes[index];
  if (!vote) return null;
  const { option, voter } = vote;
  const last = index === votes.length - 1;
  return (
    <div className="reading">
      <div className="replay-card" aria-live="polite" aria-atomic="true">
        <p className="kicker">
          Vote {index + 1} of {votes.length}
        </p>
        <Faces table={table} ids={[voter]} />
        <p>
          <strong>{who(table, [voter], false)}</strong> picked
        </p>
        <blockquote>“{option.text}”</blockquote>
        <div className="turnover" key={index + String(turned)}>
          {turned ? (
            option.truth ? (
              <>
                <span className="stamp true">The truth</span>
                <p>Two points for {who(table, [voter], false)}.</p>
              </>
            ) : (
              <>
                <Faces table={table} ids={option.authors ?? []} />
                <p>
                  <b>{who(table, option.authors, false)}</b> fooled {who(table, [voter], false)}!
                </p>
              </>
            )
          ) : (
            <div className="card-back" aria-hidden="true">
              ?
            </div>
          )}
        </div>
      </div>
      <Button
        onClick={() => {
          if (!turned) {
            setTurned(true);
            sound("reveal");
            return;
          }
          if (last) {
            finish();
            return;
          }
          setTurned(false);
          setIndex(index + 1);
          sound("turn");
        }}
      >
        {!turned ? "Turn it over" : last ? "Show all results" : "Next vote"}
        <ArrowRight aria-hidden="true" />
      </Button>
      {!(turned && last) && (
        <Button variant="ghost" onClick={finish}>
          Show all results
        </Button>
      )}
    </div>
  );
}

function Replay({ options, table }: { options: Answer[]; table: Table }) {
  const [open, setOpen] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  if (!options.some((option) => option.voters?.length)) return null;
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) sound("deal");
      }}
    >
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        <RotateCcw aria-hidden="true" /> Replay votes
      </DialogTrigger>
      <DialogContent className="replay" initialFocus={title}>
        <DialogTitle ref={title} tabIndex={-1} className="outline-none">
          Who sold it?
        </DialogTitle>
        <DialogDescription>Read the votes aloud. Only your screen changes.</DialogDescription>
        <Reading options={options} table={table} finish={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

export function Reveal({
  game,
  viewerId,
  pick,
}: {
  game: GameView;
  viewerId: string;
  pick: string;
}) {
  const table = { players: game.players, viewerId };
  const chosen = game.options.find((o) => o.id === game.ownVoteId);
  const own = game.options.find((o) => o.own);
  const me = game.players.find((p) => p.playerId === viewerId);
  const fooled = own?.voters ?? [];
  const headline = !me
    ? "The truth is out."
    : own?.truth
      ? "You wrote the truth!"
      : chosen?.truth
        ? "You found the truth!"
        : chosen
          ? who(table, chosen.authors, false) + " fooled you!"
          : fooled.length
            ? "They bought it!"
            : "The truth is out.";
  const mark = game.players.find((p) => p.playerId === pick);
  return (
    <>
      <section className="payoff">
        <div className="verdict">
          <div className="verdict-copy">
            {me && (
              <p className="kicker">
                +{me.roundPoints} {me.roundPoints === 1 ? "point" : "points"} this round
              </p>
            )}
            <h2 className="screen-title">{headline}</h2>
            {(chosen?.truth || own?.truth) && (
              <p>Two points for {chosen?.truth ? "finding" : "writing"} the truth.</p>
            )}
            {chosen && !chosen.truth && <p>You picked “{chosen.text}”.</p>}
            {own && !own.truth && <blockquote className="my-bluff">“{own.text}”</blockquote>}
            {own && !own.truth && (
              <div className="buyers">
                {fooled.length > 0 && <Faces table={table} ids={fooled} />}
                <p>
                  {fooled.length ? (
                    <>
                      <strong>You fooled {who(table, fooled)}.</strong> +{fooled.length}{" "}
                      {fooled.length === 1 ? "point" : "points"}
                    </>
                  ) : (
                    "Nobody bought your bluff."
                  )}
                </p>
              </div>
            )}
            {mark && (
              <p className="prediction">
                <Crosshair aria-hidden="true" size={17} />
                {!own
                  ? "No answer submitted. Prediction skipped."
                  : own.truth
                    ? "You wrote the truth, so your prediction is off."
                    : fooled.includes(pick)
                      ? "Called it! " + mark.name + " took the bait."
                      : own.authors?.includes(pick)
                        ? mark.name + " wrote the same bluff."
                        : mark.name + " didn’t bite."}
              </p>
            )}
          </div>
          <span
            aria-hidden="true"
            className={`bird ${own?.truth || chosen?.truth ? "winner" : "laugh"}`}
          />
        </div>
        <div className="truth-slip">
          <p className="stamp true">
            <Check size={16} aria-hidden="true" />
            The truth
          </p>
          <p>{game.prompt.question}</p>
          <h2 className="section-title">{game.truth}</h2>
          {game.source && <Citation source={game.source} />}
        </div>
      </section>
      <section className="tally">
        <div className="tally-title">
          <h2 className="section-title">Who fooled whom</h2>
          <Replay table={table} options={game.options} />
        </div>
        <Ballots table={table} options={game.options} />
      </section>
    </>
  );
}

export function bestBluffs(rounds: Published[]) {
  const all = rounds.flatMap((round) =>
    round.options.flatMap((option) =>
      option.truth || !option.voters.length ? [] : [{ ...option, round: round.round }],
    ),
  );
  const best = Math.max(0, ...all.map((o) => o.voters.length));
  return all.filter((o) => o.voters.length === best);
}

export function RoundBook({
  roomId,
  token,
  game,
  viewerId,
  final = false,
}: {
  roomId: Id<"rooms">;
  token: string;
  game: GameView;
  viewerId: string;
  final?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<number>();
  const title = useRef<HTMLHeadingElement>(null);
  const history = useQuery(api.game.recap, open || final ? { roomId, guestToken: token } : "skip");
  const current = history?.find((r) => r.round === selected) ?? history?.at(-1);
  const table = { players: game.players, viewerId };
  const best = final && history ? bestBluffs(history) : [];
  const trigger = (
    <Dialog
      open={open}
      onOpenChange={(show) => {
        setOpen(show);
        if (show) {
          setSelected(undefined);
          sound("turn");
        }
      }}
    >
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        <BookOpen aria-hidden="true" /> Round book
      </DialogTrigger>
      <DialogContent className="round-book max-w-2xl" initialFocus={title}>
        <DialogTitle ref={title} tabIndex={-1} className="outline-none">
          Round book
        </DialogTitle>
        <DialogDescription>Every revealed answer and vote from this game.</DialogDescription>
        {!current ? (
          <p role="status">Opening the book…</p>
        ) : (
          <>
            <div role="group" aria-label="Choose a round" className="book-tabs">
              {history?.map((r) => (
                <Button
                  key={r.round}
                  aria-pressed={r.round === current.round}
                  variant={r.round === current.round ? "secondary" : "outline"}
                  size="icon-sm"
                  aria-label={"Round " + r.round}
                  onClick={() => {
                    setSelected(r.round);
                    sound("turn");
                  }}
                >
                  {r.round}
                </Button>
              ))}
            </div>
            <div key={current.round} className="space-y-4">
              <section className="truth-slip" aria-live="polite">
                <p className="kicker">Round {current.round}</p>
                <p>{current.question}</p>
                <h3 className="section-title">{current.truth}</h3>
                <Citation source={current.source} />
              </section>
              <Replay table={table} options={current.options} />
              <Ballots table={table} options={current.options} />
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
  if (!final) return trigger;
  return (
    <section className="best-bluffs">
      <div className="tally-title">
        <h2 className="section-title">
          {best.length > 1
            ? "Bluffs of the night"
            : best.length
              ? "Bluff of the night"
              : "The story of the game"}
        </h2>
        {trigger}
      </div>
      {history && <Highlights best={best} table={table} />}
    </section>
  );
}
