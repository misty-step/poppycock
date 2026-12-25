"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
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
  Share2,
} from "lucide-react";
import { Face } from "@/app/avatar";
import type { GameOption, GamePlayer, GameView } from "@/lib/game-types";
import { buildRevealFlows, rankPlayers } from "@/lib/standings";
import type { Id } from "@/convex/_generated/dataModel";
import { api } from "@/convex/_generated/api";
import { Button } from "./ui/button";
import { Textarea } from "./ui/textarea";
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

export function roundReasons(game: GameView, viewerId: string) {
  const table = { players: game.players, viewerId };
  const reasons = new Map<string, string[]>(game.players.map((player) => [player.playerId, []]));
  for (const option of game.options) {
    const authors = option.authors ?? [];
    const voters = option.voters ?? [];
    if (option.truth) {
      for (const playerId of authors) reasons.get(playerId)?.push("Wrote the truth +2");
      for (const playerId of voters) reasons.get(playerId)?.push("Found the truth +2");
      continue;
    }
    for (const playerId of voters) reasons.get(playerId)?.push(`Fooled by ${who(table, authors)}`);
    for (const playerId of authors) {
      const coauthors = authors.filter((id) => id !== playerId);
      if (voters.length) {
        reasons
          .get(playerId)
          ?.push(
            coauthors.length
              ? `Shared bluff with ${who(table, coauthors)} · fooled ${who(table, voters)} +${voters.length}`
              : `Fooled ${who(table, voters)} +${voters.length}`,
          );
      } else {
        reasons
          .get(playerId)
          ?.push(
            coauthors.length
              ? `Shared bluff with ${who(table, coauthors)} · nobody bit`
              : "Nobody bit",
          );
      }
    }
  }
  for (const player of game.players) {
    const list = reasons.get(player.playerId);
    if (list && list.length === 0) list.push("No answer or vote");
  }
  return reasons;
}

function sharedPayoff(game: GameView, table: Table) {
  const parts: string[] = [];
  const truth = game.options.find((option) => option.truth);
  if (truth) {
    const authors = truth.authors ?? [];
    const voters = truth.voters ?? [];
    if (authors.length && voters.length)
      parts.push(
        `${who(table, authors, false)} wrote the truth. ${who(table, voters, false)} found it.`,
      );
    else if (authors.length) parts.push(`${who(table, authors, false)} wrote the truth.`);
    else if (voters.length) parts.push(`${who(table, voters, false)} found the truth.`);
    else parts.push("Nobody found the truth.");
  }
  for (const option of game.options) {
    if (option.truth || !option.voters?.length) continue;
    parts.push(`${who(table, option.authors, false)} fooled ${who(table, option.voters, false)}.`);
  }
  return parts.join(" ");
}

export function roundShareText(game: GameView) {
  const table = { players: game.players, viewerId: "" };
  const summary = sharedPayoff(game, table);
  const sorted = [...game.players].sort((a, b) => b.score - a.score || a.seatIndex - b.seatIndex);
  const lines = [`Poppycock · Round ${game.round} of ${game.totalRounds}`];
  const question = game.prompt.question.trim();
  if (question) lines.push(`“${question}”`);
  const truth = game.truth?.trim();
  if (truth) lines.push(`Truth: ${truth}`);
  if (summary) lines.push(summary);
  if (sorted.length) {
    lines.push(
      `Scores: ${sorted
        .map((player) =>
          player.roundPoints > 0
            ? `${player.name} ${player.score} (+${player.roundPoints})`
            : `${player.name} ${player.score}`,
        )
        .join(", ")}`,
    );
  }
  return lines.join("\n");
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
                  <b>{who(table, option.authors, false)}</b> fooled {who(table, [voter], false)}! +1
                  point{(option.authors?.length ?? 0) > 1 ? " each" : ""}.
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
  scoreboard,
}: {
  game: GameView;
  viewerId: string;
  pick: string;
  scoreboard?: ReactNode;
}) {
  const table = { players: game.players, viewerId };
  const chosen = game.options.find((option) => option.id === game.ownVoteId);
  const own = game.options.find((option) => option.own);
  const ranked = rankPlayers(game.players);
  const meEntry = ranked.find((entry) => entry.player.playerId === viewerId);
  const me = meEntry?.player;
  const fooled = own?.voters ?? [];
  const ownCoauthors = (own?.authors ?? []).filter((id) => id !== viewerId);
  const headline = !me
    ? "The truth is out."
    : own?.truth
      ? "You wrote the truth!"
      : chosen?.truth
        ? fooled.length
          ? `You found the truth — and ${who(table, fooled)} bought your bluff!`
          : "You found the truth!"
        : chosen
          ? `${who(table, chosen.authors, false)} fooled you!`
          : fooled.length
            ? `${who(table, fooled)} bought your bluff!`
            : own
              ? "Nobody bought your bluff."
              : "The truth is out.";
  const mark = game.players.find((player) => player.playerId === pick);
  const flows = buildRevealFlows(game);
  const lettered = game.options.map((option, index) => ({
    ...option,
    letter: String.fromCharCode(65 + index),
  }));
  const truth = lettered.find((option) => option.truth);
  const truthAuthors = truth?.authors ?? [];
  const truthVoters = truth?.voters ?? [];
  const bluffs = lettered
    .filter((option) => !option.truth)
    .sort((a, b) => (b.voters?.length ?? 0) - (a.voters?.length ?? 0));
  const shareText = roundShareText(game);
  const shareId = useId();
  const shareBox = useRef<HTMLTextAreaElement>(null);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [shareState, setShareState] = useState<"idle" | "shared" | "copied" | "manual">("idle");

  useEffect(() => {
    if (shareState !== "manual") return;
    shareBox.current?.focus();
    shareBox.current?.select();
  }, [shareState]);

  useEffect(() => {
    setShareState("idle");
    if (resetTimer.current) {
      clearTimeout(resetTimer.current);
      resetTimer.current = null;
    }
    return () => {
      if (resetTimer.current) {
        clearTimeout(resetTimer.current);
        resetTimer.current = null;
      }
    };
  }, [game.gameId, game.round]);

  function finishShare(next: "shared" | "copied") {
    setShareState(next);
    sound("turn");
    if (resetTimer.current) clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => {
      setShareState("idle");
      resetTimer.current = null;
    }, 3500);
  }

  async function shareResult() {
    const payload = {
      title: `Poppycock · Round ${game.round} of ${game.totalRounds}`,
      text: shareText,
    };
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function" &&
      (typeof navigator.canShare !== "function" || navigator.canShare(payload))
    ) {
      try {
        await navigator.share(payload);
        finishShare("shared");
        return;
      } catch (error) {
        if (
          typeof error === "object" &&
          error !== null &&
          "name" in error &&
          error.name === "AbortError"
        ) {
          return;
        }
      }
    }
    try {
      if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
        throw new Error("Clipboard unavailable");
      }
      await navigator.clipboard.writeText(shareText);
      finishShare("copied");
    } catch {
      if (resetTimer.current) {
        clearTimeout(resetTimer.current);
        resetTimer.current = null;
      }
      if (shareState === "manual") {
        shareBox.current?.focus();
        shareBox.current?.select();
      } else {
        setShareState("manual");
      }
    }
  }

  return (
    <>
      <section className="payoff deal-payoff">
        <div className="verdict deal-verdict">
          <div className="deal-verdict-top">
            <p className="deal-kicker">
              Round {game.round} of {game.totalRounds} · Revealed
            </p>
            {meEntry && (
              <span className="deal-verdict-standing">
                <strong>{meEntry.placeLabel}</strong> · {meEntry.player.score}{" "}
                {meEntry.player.score === 1 ? "pt" : "pts"}
              </span>
            )}
          </div>
          <div className="verdict-copy deal-verdict-copy">
            <h2 className="deal-verdict-title">{headline}</h2>
            {me && meEntry && (
              <div className="deal-verdict-math">
                <div className="deal-bigpoints" data-zero={me.roundPoints === 0 || undefined}>
                  <b>{me.roundPoints > 0 ? `+${me.roundPoints}` : "0"}</b>
                  <span>this round</span>
                </div>
                <span className="deal-math-trail">
                  {meEntry.previousScore} → <b>{me.score}</b> pts
                </span>
              </div>
            )}
            {me && (
              <ul className="deal-verdict-tags" aria-label="Your round breakdown">
                {own?.truth && (
                  <li className="deal-vtag truth">
                    <Check aria-hidden="true" size={12} /> Exact match +2
                  </li>
                )}
                {chosen?.truth && (
                  <li className="deal-vtag truth">
                    <Check aria-hidden="true" size={12} /> Found truth +2
                  </li>
                )}
                {chosen && !chosen.truth && (
                  <li className="deal-vtag miss">
                    Picked {who(table, chosen.authors, false)}’s bluff · 0
                  </li>
                )}
                {own && !own.truth && fooled.length > 0 && (
                  <li className="deal-vtag bluff">
                    <Faces table={table} ids={fooled} />
                    <span>
                      Fooled {who(table, fooled)} +{fooled.length}
                      {ownCoauthors.length ? " ea" : ""}
                    </span>
                  </li>
                )}
                {own && !own.truth && fooled.length === 0 && (
                  <li className="deal-vtag neutral">Nobody bought your bluff · 0</li>
                )}
              </ul>
            )}
            {mark && (
              <p className="prediction">
                <Crosshair aria-hidden="true" size={14} />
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
      </section>

      <section className="deal-recap" aria-label="Who fooled whom">
        <div className="deal-recap-head">
          <h2 className="deal-sec">Who fooled whom</h2>
          <a className="deal-jump" href={scoreboard ? "#reveal-cards" : "#round-scores"}>
            {scoreboard ? "All answers ↓" : "See points ↓"}
          </a>
        </div>

        <div className="deal-flow-list">
          {flows.truth && (
            <div className="deal-flow-row truth">
              <div className="deal-flow-truth-head">
                <span className="deal-flow-badge truth">
                  {flows.truth.authors.length > 0 ? "Exact match" : "The truth"}
                </span>
                {flows.truth.letter && (
                  <span className="deal-flow-letter">{flows.truth.letter}</span>
                )}
                <p className="deal-flow-quote">“{flows.truth.text}”</p>
              </div>
              <div className="deal-flow-credits">
                {flows.truth.authors.length > 0 && (
                  <div className="deal-flow-credit">
                    <Faces table={table} ids={flows.truth.authors} />
                    <span>
                      <b>{who(table, flows.truth.authors)}</b> wrote the truth
                    </span>
                    <strong className="deal-flow-pts truth">
                      +2{flows.truth.authors.length > 1 ? " ea" : ""}
                    </strong>
                  </div>
                )}
                {flows.truth.voters.length > 0 ? (
                  <div className="deal-flow-credit">
                    <Faces table={table} ids={flows.truth.voters} />
                    <span>
                      <b>{who(table, flows.truth.voters)}</b> found it
                    </span>
                    <strong className="deal-flow-pts truth">
                      +2{flows.truth.voters.length > 1 ? " ea" : ""}
                    </strong>
                  </div>
                ) : (
                  flows.truth.authors.length === 0 && (
                    <div className="deal-flow-credit muted">
                      <span>Nobody found the truth</span>
                      <strong className="deal-flow-pts zero">0</strong>
                    </div>
                  )
                )}
              </div>
            </div>
          )}

          {flows.hits.length > 0 ? (
            flows.hits.map((bluff) => (
              <div className="deal-flow-row bluff" key={bluff.id}>
                <div className="deal-flow-chain">
                  <span className="deal-flow-party author">
                    <Faces table={table} ids={bluff.authors} />
                    <b>{who(table, bluff.authors)}</b>
                  </span>
                  <span className="deal-flow-arrow" aria-label="fooled">
                    <ArrowRight aria-hidden="true" size={13} />
                  </span>
                  <span className="deal-flow-party voters">
                    <Faces table={table} ids={bluff.voters} />
                    <span>{who(table, bluff.voters)}</span>
                  </span>
                </div>
                <strong className="deal-flow-pts bluff">
                  +{bluff.voters.length}
                  {bluff.shared ? " ea" : ""}
                </strong>
              </div>
            ))
          ) : (
            <p className="deal-flow-empty">No bluffs landed this round.</p>
          )}
        </div>

        <div className="deal-recap-actions">
          <Replay table={table} options={game.options} />
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-done={shareState === "shared" || shareState === "copied" || undefined}
            onClick={() => void shareResult()}
          >
            {shareState === "shared" || shareState === "copied" ? (
              <Check aria-hidden="true" />
            ) : (
              <Share2 aria-hidden="true" />
            )}
            {shareState === "shared"
              ? "Result shared"
              : shareState === "copied"
                ? "Result copied"
                : "Share result"}
          </Button>
        </div>
        <p className="sr-only" role="status">
          {shareState === "shared"
            ? "Round result shared."
            : shareState === "copied"
              ? "Round result copied."
              : shareState === "manual"
                ? "Select and copy the round result below."
                : ""}
        </p>
        {shareState === "manual" && (
          <div className="deal-share-fallback">
            <label htmlFor={shareId}>Copy this round result</label>
            <Textarea
              ref={shareBox}
              id={shareId}
              value={shareText}
              rows={4}
              readOnly
              onFocus={(event) => event.target.select()}
            />
          </div>
        )}
      </section>

      {scoreboard}

      <section id="reveal-cards" className="deal-reveal-cards" aria-label="Every answer, face up">
        <div className="deal-cards-head">
          <h2 className="deal-sec">Every answer, face up</h2>
          <span className="deal-cards-count">{lettered.length} cards</span>
        </div>
        <section
          className="truth-slip deal-rcard truth"
          data-truth="true"
          data-accepted={truthVoters.includes(viewerId) || undefined}
        >
          <div className="deal-rcard-top">
            <span>{truthAuthors.length > 0 ? "The truth · Exact match" : "The truth"}</span>
            <span>{truth?.letter}</span>
          </div>
          <p className="deal-rcard-question">{game.prompt.question}</p>
          <h3 className="deal-rcard-text">{game.truth}</h3>
          {game.source && <Citation source={game.source} />}
          <div className="deal-rcard-foot">
            {truthAuthors.length > 0 && (
              <div className="deal-rcard-result">
                <Faces table={table} ids={truthAuthors} />
                <p>
                  Exact match by <b>{who(table, truthAuthors)}</b> · +2
                  {truthAuthors.length > 1 && " each"}
                </p>
              </div>
            )}
            <div className="deal-rcard-result">
              {truthVoters.length > 0 && <Faces table={table} ids={truthVoters} />}
              <p>
                {truthVoters.length > 0 ? (
                  <>
                    Found by <b>{who(table, truthVoters)}</b> · +2
                    {truthVoters.length > 1 && " each"}
                  </>
                ) : (
                  "No votes for the truth."
                )}
              </p>
            </div>
            {truthVoters.includes(viewerId) && (
              <span className="your-vote">
                <CheckCheck aria-hidden="true" size={15} /> Your locked vote
              </span>
            )}
          </div>
        </section>
        {bluffs.map((option) => {
          const authors = option.authors ?? [];
          const voters = option.voters ?? [];
          const shared = authors.length > 1;
          return (
            <article
              className="deal-rcard bluff"
              key={option.id}
              data-accepted={voters.includes(viewerId) || undefined}
              data-empty={voters.length === 0 || undefined}
            >
              <div className="deal-rcard-top">
                <span className="deal-rcard-author">
                  <Faces table={table} ids={authors} />
                  {shared ? "Shared bluff" : "Bluff"} · {who(table, authors, false)}
                </span>
                <span>{option.letter}</span>
              </div>
              <p className="deal-rcard-text option-text">{option.text}</p>
              <div className="deal-rcard-foot">
                <div className="deal-rcard-result">
                  {voters.length > 0 && <Faces table={table} ids={voters} />}
                  <p>
                    {voters.length > 0 ? (
                      <>
                        Fooled <b>{who(table, voters)}</b>
                      </>
                    ) : (
                      "Nobody bought it."
                    )}
                  </p>
                </div>
                {voters.length > 0 && (
                  <p className="deal-rcard-points">
                    {shared
                      ? `+${voters.length} each to ${who(table, authors)}`
                      : `+${voters.length} to ${who(table, authors)}`}
                  </p>
                )}
                {option.own && <span className="your-vote">Your bluff</span>}
                {voters.includes(viewerId) && (
                  <span className="your-vote">
                    <CheckCheck aria-hidden="true" size={15} /> Your locked vote
                  </span>
                )}
              </div>
            </article>
          );
        })}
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
