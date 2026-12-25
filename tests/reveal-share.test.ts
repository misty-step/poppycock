// @vitest-environment happy-dom
import { createElement } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GameView } from "@/lib/game-types";
import { Reveal, roundShareText } from "@/components/reveal";

function makeRevealGame(overrides: Partial<GameView> = {}): GameView {
  return {
    gameId: "game-1",
    matchId: "match-1",
    phase: "reveal",
    round: 1,
    totalRounds: 6,
    participant: true,
    submitted: true,
    voted: true,
    submissionCount: 3,
    voteCount: 3,
    playerCount: 3,
    prompt: {
      category: "Odd Words",
      question: "What is a snollygoster?",
    },
    truth: "A shrewd, unprincipled politician.",
    source: {
      title: "Merriam-Webster",
      url: "https://www.merriam-webster.com/dictionary/snollygoster",
      note: "19th-century American political slang.",
    },
    ownText: "A brass foghorn fitted to canal barges.",
    ownVoteId: "truth-1",
    canAdvance: true,
    players: [
      { playerId: "p-ada", name: "Ada", seatIndex: 0, score: 3, roundPoints: 3 },
      { playerId: "p-bea", name: "Bea", seatIndex: 1, score: 1, roundPoints: 1 },
      { playerId: "p-cy", name: "Cy", seatIndex: 2, score: 0, roundPoints: 0 },
    ],
    options: [
      {
        id: "truth-1",
        text: "A shrewd, unprincipled politician.",
        own: false,
        truth: true,
        authors: [],
        voters: ["p-ada"],
      },
      {
        id: "bluff-ada",
        text: "A brass foghorn fitted to canal barges.",
        own: true,
        truth: false,
        authors: ["p-ada"],
        voters: ["p-bea"],
      },
      {
        id: "bluff-bea",
        text: "A wooden mallet used to tighten barrel hoops.",
        own: false,
        truth: false,
        authors: ["p-bea"],
        voters: ["p-cy"],
      },
      {
        id: "bluff-cy",
        text: "A winter glove with two thumbs.",
        own: false,
        truth: false,
        authors: ["p-cy"],
        voters: [],
      },
    ],
    ...overrides,
  };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
  Object.defineProperty(navigator, "canShare", { value: undefined, configurable: true });
  Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
});

describe("roundShareText", () => {
  it("formats a public third-person round result with scores and deltas", () => {
    const text = roundShareText(makeRevealGame());
    expect(text).toBe(
      [
        "Poppycock · Round 1 of 6",
        "“What is a snollygoster?”",
        "Truth: A shrewd, unprincipled politician.",
        "Ada found the truth. Ada fooled Bea. Bea fooled Cy.",
        "Scores: Ada 3 (+3), Bea 1 (+1), Cy 0",
      ].join("\n"),
    );
    expect(text).not.toContain("you");
    expect(text).not.toContain("Called it");
  });

  it("credits shared bluffs and truth authors", () => {
    const sharedGame = makeRevealGame({
      round: 2,
      players: [
        { playerId: "p-ada", name: "Ada", seatIndex: 0, score: 5, roundPoints: 2 },
        { playerId: "p-bea", name: "Bea", seatIndex: 1, score: 4, roundPoints: 3 },
        { playerId: "p-cy", name: "Cy", seatIndex: 2, score: 1, roundPoints: 1 },
      ],
      options: [
        {
          id: "truth-2",
          text: "A shrewd, unprincipled politician.",
          own: false,
          truth: true,
          authors: ["p-bea"],
          voters: ["p-ada"],
        },
        {
          id: "bluff-shared",
          text: "A shared lie.",
          own: false,
          truth: false,
          authors: ["p-bea", "p-cy"],
          voters: ["p-ada"],
        },
      ],
    });
    expect(roundShareText(sharedGame)).toContain(
      "Bea wrote the truth. Ada found it. Bea and Cy fooled Ada.",
    );
  });

  it("explains skipped voting and keeps credit for exact answers", () => {
    const skippedGame = makeRevealGame({
      round: 3,
      submitted: false,
      voted: false,
      submissionCount: 0,
      voteCount: 0,
      ownText: undefined,
      ownVoteId: undefined,
      players: [
        { playerId: "p-ada", name: "Ada", seatIndex: 0, score: 3, roundPoints: 0 },
        { playerId: "p-bea", name: "Bea", seatIndex: 1, score: 1, roundPoints: 0 },
      ],
      options: [
        {
          id: "truth-3",
          text: "A shrewd, unprincipled politician.",
          own: false,
          truth: true,
          authors: [],
          voters: [],
        },
      ],
    });
    const text = roundShareText(skippedGame);
    expect(text).toContain("No bluffs, so voting was skipped.");
    expect(text).not.toContain("Nobody found the truth.");
    expect(text).toContain("Scores: Ada 3, Bea 1");

    const exactOnly = {
      ...skippedGame,
      submissionCount: 1,
      options: [{ ...skippedGame.options[0], authors: ["p-bea"] }],
    };
    expect(roundShareText(exactOnly)).toContain(
      "Bea wrote the truth. No bluffs, so voting was skipped.",
    );
  });

  it("still reports a missed truth when players voted for bluffs", () => {
    const game = makeRevealGame();
    const options = game.options.map((option) =>
      option.truth ? { ...option, voters: [] } : option,
    );
    expect(roundShareText({ ...game, options })).toContain(
      "Nobody found the truth. Ada fooled Bea.",
    );
  });
});

describe("Reveal Share result action", () => {
  it("uses the native share sheet when available and announces success", async () => {
    const share = vi.fn(async () => {});
    const canShare = vi.fn(() => true);
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    Object.defineProperty(navigator, "canShare", { value: canShare, configurable: true });

    const game = makeRevealGame();
    const user = userEvent.setup();
    render(createElement(Reveal, { game, viewerId: "p-ada", pick: "p-bea" }));

    await user.click(screen.getByRole("button", { name: "Share result" }));

    expect(share).toHaveBeenCalledTimes(1);
    expect(share).toHaveBeenCalledWith({
      title: "Poppycock · Round 1 of 6",
      text: roundShareText(game),
    });
    expect(await screen.findByRole("button", { name: "Result shared" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("Round result shared.");
    expect(screen.queryByLabelText("Copy this round result")).toBeNull();
  });

  it("ignores AbortError when the player dismisses the native share sheet", async () => {
    const abort = new DOMException("Share canceled", "AbortError");
    const user = userEvent.setup();
    const share = vi.fn(async () => {
      throw abort;
    });
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    render(createElement(Reveal, { game: makeRevealGame(), viewerId: "p-ada", pick: "" }));

    await user.click(screen.getByRole("button", { name: "Share result" }));

    expect(share).toHaveBeenCalledTimes(1);
    expect(writeText).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Share result" })).toBeTruthy();
    expect(screen.queryByLabelText("Copy this round result")).toBeNull();
  });

  it("copies to the clipboard when native share is unavailable or fails", async () => {
    const user = userEvent.setup();
    const share = vi.fn(async () => {
      throw new DOMException("Not allowed", "NotAllowedError");
    });
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const game = makeRevealGame();
    render(createElement(Reveal, { game, viewerId: "p-ada", pick: "p-bea" }));

    await user.click(screen.getByRole("button", { name: "Share result" }));

    expect(writeText).toHaveBeenCalledWith(roundShareText(game));
    expect(await screen.findByRole("button", { name: "Result copied" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("Round result copied.");
  });

  it("opens a selectable manual copy box when neither share nor clipboard is available", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn(async () => {
      throw new Error("Blocked");
    });
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const game = makeRevealGame();
    const { rerender } = render(createElement(Reveal, { game, viewerId: "p-ada", pick: "" }));

    await user.click(screen.getByRole("button", { name: "Share result" }));

    const field = (await screen.findByLabelText("Copy this round result")) as HTMLTextAreaElement;
    expect(field.readOnly).toBe(true);
    expect(field.value).toBe(roundShareText(game));
    expect(screen.getByRole("status").textContent).toBe("Select and copy the round result below.");
    await waitFor(() => expect(document.activeElement).toBe(field));

    rerender(
      createElement(Reveal, {
        game: makeRevealGame({ round: 2 }),
        viewerId: "p-ada",
        pick: "",
      }),
    );
    expect(screen.queryByLabelText("Copy this round result")).toBeNull();
  });

  it("explains clearly when voting was skipped because no bluffs were submitted", () => {
    const skipped = makeRevealGame({
      submissionCount: 0,
      voteCount: 0,
      ownText: undefined,
      ownVoteId: undefined,
      players: [
        { playerId: "p-ada", name: "Ada", seatIndex: 0, score: 0, roundPoints: 0 },
        { playerId: "p-bea", name: "Bea", seatIndex: 1, score: 0, roundPoints: 0 },
        { playerId: "p-cy", name: "Cy", seatIndex: 2, score: 0, roundPoints: 0 },
      ],
      options: [
        {
          id: "truth-1",
          text: "Planetary geologist Eugene Shoemaker, carried aboard NASA's Lunar Prospector.",
          own: false,
          truth: true,
          authors: [],
          voters: [],
        },
      ],
      truth: "Planetary geologist Eugene Shoemaker, carried aboard NASA's Lunar Prospector.",
    });
    render(createElement(Reveal, { game: skipped, viewerId: "p-ada", pick: "" }));
    expect(screen.getByText("No bluffs, so voting was skipped.")).toBeTruthy();
    expect(screen.queryByText("Nobody found the truth.")).toBeNull();
    expect(screen.getByText("No bluffs were submitted, so voting was skipped.")).toBeTruthy();
    expect(screen.getByText("Voting skipped — no bluffs submitted.")).toBeTruthy();
    expect(
      screen.getByText(
        "Planetary geologist Eugene Shoemaker, carried aboard NASA's Lunar Prospector.",
      ),
    ).toBeTruthy();
  });
});
