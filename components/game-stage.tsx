"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useMutation } from "convex/react";
import { ArrowRight, Check, ChevronDownIcon, LockKeyholeIcon, X } from "lucide-react";
import { Reading, Reveal, RoundBook, roundReasons } from "./reveal";
import { Mark, readPick, rememberPick } from "./mark";
import { sound } from "./table-sound";
import { Face } from "@/app/avatar";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { gameError, gameErrorCode } from "@/lib/game-error";
import type { GameView } from "@/lib/game-types";
import { BusyIcon, ConfirmDialog, ErrorNotice, Scoreboard } from "@/components/game-ui";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";

type GameStageProps = {
  game: GameView;
  token: string;
  host: boolean;
  online: boolean;
  viewerId: string;
  roomId: Id<"rooms">;
  members: string[];
};
type Action = "submit" | "vote" | "advance";
type ActionError = { action: Action; message: string; field?: boolean };

export function GameStage(props: GameStageProps) {
  const { game, viewerId } = props;
  return <Deal key={`${game.gameId}:${game.round}:${viewerId}`} {...props} />;
}

function Deal(props: GameStageProps) {
  const { game, viewerId } = props;
  const key = `poppycock:mark:${game.gameId}:${game.round}:${viewerId}`;
  const [pick, setPick] = useState(() => readPick(key));
  const readingKey = key + ":read";
  const [read, setRead] = useState(() => readPick(readingKey) === "yes");
  const hintKey = `poppycock:hint:${viewerId}`;
  const [hintOpen, setHintOpen] = useState(() => readPick(hintKey) !== "dismissed");
  return (
    <RoundPhase
      reading={read}
      setReading={(value) => {
        setRead(value);
        rememberPick(readingKey, value ? "yes" : "");
      }}
      hintOpen={hintOpen}
      onDismissHint={() => {
        setHintOpen(false);
        rememberPick(hintKey, "dismissed");
        sound("touch");
      }}
      key={game.phase}
      {...props}
      pick={pick}
      onPick={(id) => {
        setPick(id);
        rememberPick(key, id);
      }}
    />
  );
}

function RoundPhase({
  game,
  token,
  host,
  online,
  viewerId,
  roomId,
  members,
  pick,
  onPick,
  reading,
  setReading,
  hintOpen,
  onDismissHint,
}: GameStageProps & {
  reading: boolean;
  setReading: (value: boolean) => void;
  hintOpen: boolean;
  onDismissHint: () => void;
  pick: string;
  onPick: (id: string) => void;
}) {
  const submit = useMutation(api.game.submit);
  const vote = useMutation(api.game.vote);
  const advance = useMutation(api.game.advance);
  const storageKey = `poppycock:draft:${game.gameId}:${game.round}`;
  const [text, setText] = useState(() => game.ownText ?? readPick(storageKey));
  const [selected, setSelected] = useState<string | null>(game.ownVoteId ?? null);
  const [pending, setPending] = useState<Action | null>(null);
  const [error, setError] = useState<ActionError | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const stage = useRef<HTMLElement>(null);
  const [receiptHeight, setReceiptHeight] = useState<number>();
  const heading = useRef<HTMLHeadingElement>(null);
  const answer = useRef<HTMLTextAreaElement>(null);
  const hostTrigger = useRef<HTMLElement | null>(null);
  const active = useRef(false);
  const inFlight = useRef(false);
  const id = useId();
  const headingId = `${id}-heading`;
  const errorId = `${id}-error`;
  const formId = `${id}-answer-form`;
  const unfinished = game.phase === "writing" || game.phase === "voting";
  const reveal = game.phase === "reveal";
  const narrating = reveal && reading && game.voteCount > 0;
  const canWrite = game.phase === "writing" && game.participant && !game.submitted;
  const canVote = game.phase === "voting" && game.participant && !game.voted;
  const exactTruth = game.phase === "voting" && game.participant && game.voted && !game.ownVoteId;
  const readyToContinue = unfinished && !host && game.participant && game.canAdvance;
  const primaryAction: Action | null = canWrite
    ? "submit"
    : canVote
      ? "vote"
      : (reveal && !narrating && game.participant) || readyToContinue
        ? "advance"
        : null;
  const continueLabel = reveal
    ? game.round === game.totalRounds
      ? "Final scores"
      : "Next round"
    : game.phase === "writing"
      ? "Open voting"
      : "Reveal answers";
  const primaryLabel =
    primaryAction === "submit"
      ? "Submit answer"
      : primaryAction === "vote"
        ? "Lock vote"
        : continueLabel;
  const phaseTitle =
    game.phase === "writing"
      ? game.submitted
        ? "Answer submitted"
        : game.participant
          ? "Write a bluff"
          : "Writing"
      : game.phase === "voting"
        ? game.ownVoteId
          ? "Vote locked"
          : exactTruth
            ? "No vote needed"
            : game.participant
              ? "Find the truth"
              : "Voting"
        : reveal
          ? narrating
            ? "Who sold it?"
            : "Round results"
          : game.phase === "finished"
            ? "Final scores"
            : "Game ended";
  const visibleError =
    error &&
    !((error.action === "submit" && game.submitted) || (error.action === "vote" && game.voted))
      ? error
      : null;
  const selectedIndex = game.options.findIndex((option) => option.id === selected && !option.own);
  const viewer = game.players.find((player) => player.playerId === viewerId);
  const viewerSeat = viewer?.seatIndex ?? 0;
  const reasons = reveal && !narrating ? roundReasons(game, viewerId) : undefined;
  const promptNumber = String(game.round).padStart(2, "0");
  const voteTitle =
    game.phase === "voting"
      ? game.ownVoteId
        ? "Vote locked."
        : exactTruth
          ? "You wrote the truth."
          : game.participant
            ? "Pick the true card."
            : "Voting is open."
      : "";
  const voteHint =
    game.phase === "voting"
      ? exactTruth
        ? "You get 2 points and sit this vote out. Keep it secret until the reveal."
        : game.ownVoteId
          ? "Your vote stays private until the cards turn."
          : game.participant
            ? "Choose a card, then lock your vote. Find the truth for 2 points."
            : "You're watching this game. These answers are read-only while the players vote."
      : "";

  const hostUnavailable = !host
    ? "The host has changed. Only the current host can do this."
    : !online
      ? "Reconnect before moving the table on."
      : !game.canAdvance
        ? "This part of the round can no longer be ended."
        : undefined;
  const actionStatus = !online
    ? pending
      ? "Connection lost. Your action is still pending. Keep this page open."
      : canWrite
        ? "You can keep writing. Reconnect to submit your answer."
        : canVote
          ? "You can keep choosing. Reconnect to lock your vote."
          : "Reconnect before continuing."
    : pending === "submit"
      ? "Submitting your answer."
      : pending === "vote"
        ? "Locking your vote."
        : pending === "advance"
          ? "Moving to the next step."
          : null;

  // Keep pending-action cleanup independent of server receipt updates.
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  // Each phase has its own component. Return to the top for a new screen,
  // but leave a player reading a receipt at their current position.
  useLayoutEffect(() => {
    if (window.scrollY) window.scrollTo(0, 0);
  }, [narrating]);

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    if (game.submitted || game.phase !== "writing") rememberPick(storageKey, "");
  }, [game.submitted, game.ownVoteId, storageKey, game.phase, narrating]);

  const rememberHostTrigger = useCallback((node: HTMLButtonElement | null) => {
    // A host change removes the trigger while its confirmation may still be open.
    hostTrigger.current = node ?? heading.current;
  }, []);

  async function perform(action: Action, hostOverride = false) {
    if (inFlight.current || !online || !game.participant) return;
    if (action === "submit" && !canWrite) return;
    if (action === "vote" && (!canVote || selectedIndex < 0 || !selected)) return;
    if (action === "advance" && (!game.canAdvance || (hostOverride && !host))) return;
    // A short receipt replaces the form and its action dock. Keep enough
    // height for this viewport so the browser won't clamp a phone's scroll.
    if (action !== "advance" && stage.current && window.scrollY > 0) {
      setReceiptHeight(window.innerHeight - stage.current.getBoundingClientRect().top);
    }
    inFlight.current = true;
    setPending(action);
    setError(null);
    try {
      const args = { gameId: game.gameId as Id<"games">, guestToken: token, round: game.round };
      if (action === "submit") await submit({ ...args, text });
      else if (action === "vote") await vote({ ...args, optionId: selected as Id<"options"> });
      else await advance({ ...args, phase: game.phase });
      if (active.current && action === "advance") setConfirmOpen(false);
    } catch (cause) {
      if (!active.current) return;
      setReceiptHeight(undefined);
      const code = gameErrorCode(cause);
      const field = action === "submit" && Boolean(code?.startsWith("BLUFF_"));
      setError({ action, message: gameError(cause), field });
      if (field) answer.current?.focus();
    } finally {
      inFlight.current = false;
      if (active.current) setPending(null);
    }
  }

  const mark =
    game.participant && (canWrite || game.submitted) && !exactTruth ? (
      <Mark
        players={game.players.filter(
          (player) =>
            player.playerId !== viewerId &&
            (members.includes(player.playerId) || player.playerId === pick),
        )}
        pick={pick}
        onPick={onPick}
      />
    ) : null;
  const question = (
    <section className="deal-qcard" aria-label="This round's question">
      <div className="deal-qcard-top">
        <span>Prompt {promptNumber}</span>
        <span>{game.prompt.category}</span>
      </div>
      <h2 className="deal-qtitle">{game.prompt.question}</h2>
      <div className="deal-qcard-bottom">
        <span>{game.playerCount} players</span>
        <span>No timer</span>
      </div>
    </section>
  );
  const choiceRows =
    game.phase === "voting"
      ? game.options.map((option, index) => {
          const choiceId = `${id}-choice-${index}`;
          const locked = game.ownVoteId === option.id;
          const chosen = (game.ownVoteId ?? selected) === option.id;
          const note = option.own
            ? exactTruth
              ? "Your answer — you can't vote for it"
              : canVote
                ? "Your bluff — you can't vote for it"
                : "Your bluff"
            : locked
              ? "Your locked vote"
              : null;
          const classes = "option deal-card";
          const content = (
            <>
              <span id={`${choiceId}-letter`} className="deal-letter">
                <span className="sr-only">Answer </span>
                {String.fromCharCode(65 + index)}
              </span>
              <span className="deal-card-copy">
                <span id={`${choiceId}-text`} className="option-text deal-card-text">
                  {option.text}
                </span>
                {note && (
                  <span id={`${choiceId}-note`} className="deal-card-note">
                    {locked && <LockKeyholeIcon size={13} aria-hidden="true" />}
                    {note}
                  </span>
                )}
              </span>
            </>
          );
          return canVote ? (
            <label
              key={option.id}
              htmlFor={choiceId}
              className={`${classes} ${option.own || pending ? "deal-card-still" : ""}`}
              data-own={option.own || undefined}
              data-selected={chosen || undefined}
            >
              {content}
              <RadioGroupItem
                id={choiceId}
                value={option.id}
                disabled={option.own}
                aria-labelledby={`${choiceId}-letter ${choiceId}-text`}
                aria-describedby={note ? `${choiceId}-note` : undefined}
                className="deal-pin"
              />
            </label>
          ) : (
            <article
              key={option.id}
              className={classes}
              data-own={option.own || undefined}
              data-selected={chosen || undefined}
              data-accepted={locked || undefined}
              aria-labelledby={`${choiceId}-letter ${choiceId}-text`}
              aria-describedby={note ? `${choiceId}-note` : undefined}
            >
              {content}
              <span className="deal-pin" aria-hidden="true">
                {chosen && <Check size={13} strokeWidth={3} />}
              </span>
            </article>
          );
        })
      : null;

  return (
    <section
      ref={stage}
      style={{ minHeight: receiptHeight }}
      className="stage deal-stage"
      data-layout="cards"
      aria-labelledby={headingId}
      data-phase={game.phase}
      data-round={game.round}
    >
      <div className="deal-wrap">
        <header className="deal-head">
          <div className="deal-brand">
            <img
              className="deal-bird"
              src="/brand/rooster.webp"
              width="46"
              height="46"
              alt=""
              draggable={false}
            />
            <div>
              <p className="deal-kicker">A Poppycock table</p>
              <p className="deal-title">The Deal</p>
            </div>
          </div>
          <div className="deal-round" aria-label={`Round ${game.round} of ${game.totalRounds}`}>
            <span>Round</span>
            <b>
              {game.round}
              <small>/{game.totalRounds}</small>
            </b>
          </div>
        </header>

        {!narrating && <ScoreRail game={game} viewerId={viewerId} />}

        {!narrating && (game.round > 1 || (unfinished && host && game.participant)) && (
          <div className="deal-tools">
            {game.round > 1 && (
              <RoundBook roomId={roomId} token={token} game={game} viewerId={viewerId} />
            )}
            {unfinished && host && game.participant && (
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={<Button ref={rememberHostTrigger} size="sm" variant="ghost" />}
                >
                  Host controls <ChevronDownIcon aria-hidden="true" />
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-64 max-w-[calc(100vw-2rem)]"
                  finalFocus={confirmOpen ? false : hostTrigger}
                >
                  <DropdownMenuItem
                    disabled={Boolean(pending) || Boolean(hostUnavailable)}
                    onClick={() => {
                      setError(null);
                      setConfirmOpen(true);
                    }}
                  >
                    {game.phase === "writing" ? "End writing" : "Reveal answers"}
                  </DropdownMenuItem>
                  {(hostUnavailable || pending) && (
                    <p className="supporting-copy px-3 py-2">
                      {hostUnavailable ?? "Wait for your current action to finish."}
                    </p>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        )}

        <h1
          ref={heading}
          id={headingId}
          tabIndex={-1}
          className="sr-only"
          aria-describedby={`${id}-round`}
          aria-live="polite"
          aria-atomic="true"
        >
          {phaseTitle}
        </h1>
        <p id={`${id}-round`} className="sr-only">
          Round {game.round} of {game.totalRounds}
        </p>

        {unfinished && (
          <div className="deal-stack">
            {question}
            {canWrite && game.round === 1 && hintOpen && <NewcomerHint onDismiss={onDismissHint} />}
            <section
              className="deal-turn"
              aria-label={game.phase === "writing" ? "Writing turn" : "Answers"}
            >
              {game.phase === "writing" ? (
                <>
                  {canWrite ? (
                    <form
                      id={formId}
                      className="deal-write"
                      aria-busy={pending === "submit"}
                      onSubmit={(event) => {
                        event.preventDefault();
                        void perform("submit");
                      }}
                    >
                      <div className="deal-write-top">
                        <label htmlFor="bluff" className="deal-write-label">
                          <span aria-hidden="true">Write your bluff</span>
                          <span className="sr-only">Your answer</span>
                        </label>
                        <span className="deal-chip-in">
                          {game.submissionCount} of {game.playerCount} in
                        </span>
                      </div>
                      <Textarea
                        ref={answer}
                        id="bluff"
                        name="bluff"
                        className="deal-bluff"
                        value={text}
                        rows={4}
                        placeholder="Something plausible…"
                        required
                        maxLength={180}
                        readOnly={Boolean(pending)}
                        aria-invalid={visibleError?.field || undefined}
                        aria-describedby={`${id}-answer-hint ${id}-answer-count${visibleError ? ` ${errorId}` : ""}`}
                        onChange={(event) => {
                          setText(event.target.value);
                          rememberPick(storageKey, event.target.value);
                          if (error?.action === "submit") setError(null);
                        }}
                      />
                      <div className="deal-write-foot">
                        <p id={`${id}-answer-hint`} className="supporting-copy">
                          Submitting locks your answer. Earn one point for each player your bluff
                          hooks.
                        </p>
                        <p
                          id={`${id}-answer-count`}
                          className="deal-counter"
                          aria-label={`${text.length} of 180 characters used`}
                        >
                          {text.length} / 180
                        </p>
                      </div>
                    </form>
                  ) : game.submitted ? (
                    <div className="deal-receipt sealed">
                      <div className="deal-receipt-top">
                        <span className="lock-stamp">
                          <Check size={12} aria-hidden="true" /> Answer submitted
                        </span>
                        <span className="deal-chip-in">
                          {game.submissionCount} of {game.playerCount} in
                        </span>
                      </div>
                      <div className="deal-receipt-who">
                        <Face playerId={viewerId} seat={viewerSeat} small />
                        <p>Your answer is locked. Next, find the truth among the bluffs.</p>
                      </div>
                      {game.ownText && <blockquote>“{game.ownText}”</blockquote>}
                    </div>
                  ) : (
                    <div className="deal-receipt watching">
                      <p>You're watching this game. The answers appear when voting opens.</p>
                    </div>
                  )}
                  <p className={game.participant ? "sr-only" : "deal-count"} role="status">
                    {game.submissionCount} {game.submissionCount === 1 ? "answer" : "answers"}{" "}
                    submitted.
                  </p>
                </>
              ) : (
                <>
                  <div className="deal-vote-head">
                    <p className="deal-kicker">Round {game.round} · The vote</p>
                    <h2 className="deal-vote-title">{voteTitle}</h2>
                    <p id={`${id}-vote-hint`} className="deal-vote-sub">
                      {voteHint}
                    </p>
                  </div>
                  {exactTruth && (
                    <div className="deal-receipt">
                      <div className="deal-receipt-top">
                        <span className="lock-stamp">Truth written</span>
                      </div>
                      <blockquote>“{game.ownText}”</blockquote>
                    </div>
                  )}
                  {game.ownVoteId && (
                    <div className="deal-receipt">
                      <div className="deal-receipt-top">
                        <span className="lock-stamp">
                          <LockKeyholeIcon size={12} aria-hidden="true" /> Vote locked
                        </span>
                      </div>
                      <blockquote>
                        “{game.options.find((option) => option.id === game.ownVoteId)?.text ?? ""}”
                      </blockquote>
                      <small>When voting ends, everyone sees who picked what.</small>
                    </div>
                  )}
                  <p className="deal-count" role="status">
                    {game.voteCount} {game.voteCount === 1 ? "vote" : "votes"} locked.
                  </p>
                  <label className="read-choice deal-read-choice">
                    <input
                      type="checkbox"
                      checked={reading}
                      onChange={(event) => {
                        setReading(event.target.checked);
                        sound("pick");
                      }}
                    />
                    <span>
                      <strong>Turn over one vote at a time</strong>
                      <small>Read them aloud when voting ends. Only this screen changes.</small>
                    </span>
                  </label>
                  {canVote ? (
                    <RadioGroup
                      name="vote"
                      value={selected ?? ""}
                      readOnly={Boolean(pending)}
                      required
                      aria-labelledby={headingId}
                      aria-describedby={`${id}-vote-hint${visibleError ? ` ${errorId}` : ""}`}
                      className="deal-hand"
                      onValueChange={(value) => {
                        if (typeof value !== "string" || pending) return;
                        if (!game.options.some((option) => option.id === value && !option.own))
                          return;
                        sound("pick");
                        setSelected(value);
                        if (error?.action === "vote") setError(null);
                      }}
                    >
                      {choiceRows}
                    </RadioGroup>
                  ) : (
                    <div className="deal-hand">{choiceRows}</div>
                  )}
                </>
              )}
            </section>
            {mark && <div className="deal-mark-panel">{mark}</div>}
          </div>
        )}

        {narrating && (
          <section className="first-reading deal-reading">
            <p>{game.prompt.question}</p>
            <p className="deal-narrate">Read the votes aloud. Only your screen changes.</p>
            <Reading
              options={game.options}
              table={{ players: game.players, viewerId }}
              finish={() => {
                setReading(false);
                sound("turn");
              }}
            />
          </section>
        )}
        {reveal && !narrating && (
          <>
            <Reveal game={game} viewerId={viewerId} pick={pick} />
            <Scoreboard game={game} reasons={reasons} viewerId={viewerId} />
            {!game.participant && (
              <p className="supporting-copy deal-watch-note">
                {game.round === game.totalRounds
                  ? "A player will open the final scores when the table is ready."
                  : "A player will start the next round when the table is ready."}
              </p>
            )}
          </>
        )}

        {game.phase === "finished" && <Scoreboard game={game} final />}
        {game.phase === "abandoned" && (
          <div className="deal-receipt watching">
            <p>
              This game ended before all six rounds were completed. You can start another game at
              the table.
            </p>
          </div>
        )}

        {visibleError && !confirmOpen && !primaryAction && (
          <ErrorNotice id={errorId} message={visibleError.message} />
        )}
        {primaryAction && (
          <div
            className="action-dock deal-dock space-y-3"
            data-ready={(canVote && selectedIndex >= 0) || (canWrite && !!text.trim()) || undefined}
            aria-busy={Boolean(pending)}
          >
            {visibleError && !confirmOpen && (
              <ErrorNotice id={errorId} message={visibleError.message} />
            )}
            {actionStatus && (
              <p className="supporting-copy deal-dock-status" role="status">
                {actionStatus}
              </p>
            )}
            {primaryAction === "advance" && !game.canAdvance && (
              <p className="supporting-copy">This game can no longer advance.</p>
            )}
            {reveal && game.participant && (
              <p className="deal-next-note">
                {game.round === game.totalRounds
                  ? "When everyone’s ready, any player can show the final scores."
                  : "When everyone’s ready, any player can deal the next round."}
              </p>
            )}
            <div className="deal-dock-line">
              {canVote && (
                <p id={`${id}-selection`} className="supporting-copy" role="status">
                  {selectedIndex < 0
                    ? "No answer selected."
                    : `Answer ${String.fromCharCode(65 + selectedIndex)} selected, not locked.`}
                </p>
              )}
              <div className="deal-dock-buttons">
                {readyToContinue && primaryAction !== "advance" && (
                  <Button
                    variant="outline"
                    disabled={Boolean(pending) || !online}
                    onClick={() => void perform("advance")}
                  >
                    {pending === "advance" && <BusyIcon />}
                    {continueLabel}
                  </Button>
                )}
                <Button
                  type={canWrite ? "submit" : "button"}
                  form={canWrite ? formId : undefined}
                  className="deal-submit-btn"
                  disabled={
                    Boolean(pending) ||
                    !online ||
                    (canVote && selectedIndex < 0) ||
                    (primaryAction === "advance" && !game.canAdvance)
                  }
                  aria-describedby={canVote ? `${id}-vote-hint ${id}-selection` : undefined}
                  onClick={canWrite ? undefined : () => void perform(primaryAction)}
                >
                  {pending === primaryAction && <BusyIcon />}
                  {primaryAction === "vote" && !pending && <LockKeyholeIcon aria-hidden="true" />}
                  {primaryLabel}
                  {primaryAction !== "vote" && !pending && <ArrowRight aria-hidden="true" />}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>

      {unfinished && (
        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={(open) => {
            if (pending) return;
            setConfirmOpen(open);
            if (!open) setError(null);
          }}
          title={
            game.phase === "writing"
              ? game.submissionCount === 0
                ? "End writing with no answers?"
                : "End writing for everyone?"
              : "Reveal answers now?"
          }
          description={
            game.phase === "writing"
              ? game.submissionCount === 0
                ? "No answers have been submitted yet. Ending writing now will skip voting and reveal the truth with no points awarded."
                : "Anyone still writing won’t be able to submit. If all submitted answers match the truth, voting is skipped and each writer earns 2 points."
              : "Show the truth and score the locked votes. Anyone still choosing won't be able to vote this round."
          }
          confirmLabel={
            game.phase === "writing"
              ? game.submissionCount === 0
                ? "Skip to reveal"
                : "End writing"
              : "Reveal answers"
          }
          cancelLabel={game.phase === "writing" ? "Keep writing" : "Keep voting"}
          onConfirm={() => void perform("advance", true)}
          busy={pending === "advance"}
          error={error?.action === "advance" ? error.message : undefined}
          unavailable={hostUnavailable}
          returnFocus={hostTrigger}
        />
      )}
    </section>
  );
}

function ScoreRail({ game, viewerId }: { game: GameView; viewerId: string }) {
  return (
    <div className="deal-chips" tabIndex={0} role="group" aria-label="Table totals">
      {game.players.map((player) => (
        <div
          className="deal-chip"
          key={player.playerId}
          data-you={player.playerId === viewerId || undefined}
        >
          <Face small playerId={player.playerId} seat={player.seatIndex} />
          <span className="deal-chip-copy">
            <b>
              {player.name}
              {player.playerId === viewerId && <span className="deal-chip-you">you</span>}
            </b>
            <small>
              {player.score} {player.score === 1 ? "pt" : "pts"}
            </small>
          </span>
        </div>
      ))}
    </div>
  );
}

function NewcomerHint({ onDismiss }: { onDismiss: () => void }) {
  return (
    <aside className="deal-hint" aria-label="How a round works">
      <button
        type="button"
        className="deal-hint-x"
        aria-label="Dismiss instructions"
        onClick={onDismiss}
      >
        <X size={18} aria-hidden="true" />
      </button>
      <p className="deal-hint-kicker">New at the table?</p>
      <ol>
        <li>
          <b>Write a bluff.</b> Make it sound real.
        </li>
        <li>
          <b>Find the truth.</b> +2 for the right vote.
        </li>
        <li>
          <b>Fool a friend.</b> +1 for each person you fool.
        </li>
      </ol>
      <button type="button" className="deal-hint-ok" onClick={onDismiss}>
        Got it
      </button>
    </aside>
  );
}
