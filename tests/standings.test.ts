// @vitest-environment happy-dom
import { createElement } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { GamePlayer, GameView } from "@/lib/game-types";
import { buildPodium, extractRoundMoves, rankPlayers } from "@/lib/standings";
import { Reveal, roundReasons } from "@/components/reveal";
import { Scoreboard } from "@/components/game-ui";

function makeSixPlayerRound(): GameView {
  return {
    gameId: "game-6",
    matchId: "match-6",
    phase: "reveal",
    round: 4,
    totalRounds: 6,
    participant: true,
    submitted: true,
    voted: true,
    submissionCount: 6,
    voteCount: 5,
    playerCount: 6,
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
    ownVoteId: "opt-truth",
    canAdvance: true,
    players: [
      { playerId: "p-ada", name: "Ada", seatIndex: 0, score: 11, roundPoints: 4 },
      { playerId: "p-bea", name: "Bea", seatIndex: 1, score: 9, roundPoints: 1 },
      { playerId: "p-cy", name: "Cy", seatIndex: 2, score: 6, roundPoints: 0 },
      { playerId: "p-devon", name: "Devon", seatIndex: 3, score: 9, roundPoints: 2 },
      { playerId: "p-eli", name: "Eli", seatIndex: 4, score: 6, roundPoints: 2 },
      { playerId: "p-finn", name: "Finn", seatIndex: 5, score: 4, roundPoints: 0 },
    ],
    options: [
      {
        id: "opt-bea",
        text: "A wooden mallet used to tighten barrel hoops.",
        own: false,
        truth: false,
        authors: ["p-bea"],
        voters: ["p-finn"],
      },
      {
        id: "opt-ada",
        text: "A brass foghorn fitted to canal barges.",
        own: true,
        truth: false,
        authors: ["p-ada"],
        voters: ["p-bea", "p-cy"],
      },
      {
        id: "opt-truth",
        text: "A shrewd, unprincipled politician.",
        own: false,
        truth: true,
        authors: ["p-devon"],
        voters: ["p-ada", "p-eli"],
      },
      {
        id: "opt-cy",
        text: "A winter glove stitched with two thumbs.",
        own: false,
        truth: false,
        authors: ["p-cy"],
        voters: [],
      },
      {
        id: "opt-eli",
        text: "An iron hook for lifting railway ties.",
        own: false,
        truth: false,
        authors: ["p-eli"],
        voters: [],
      },
      {
        id: "opt-finn",
        text: "A pickled herring wrapped in wax paper.",
        own: false,
        truth: false,
        authors: ["p-finn"],
        voters: [],
      },
    ],
  };
}

afterEach(() => {
  cleanup();
});

describe("rankPlayers and buildPodium", () => {
  it("computes competition ranks, ties, and seat-order tiebreaks", () => {
    const ranked = rankPlayers(makeSixPlayerRound().players);
    expect(
      ranked.map((r) => ({
        name: r.player.name,
        rank: r.rank,
        tied: r.tied,
        rankLabel: r.rankLabel,
        leader: r.leader,
      })),
    ).toEqual([
      { name: "Ada", rank: 1, tied: false, rankLabel: "1", leader: true },
      { name: "Bea", rank: 2, tied: true, rankLabel: "T-2", leader: false },
      { name: "Devon", rank: 2, tied: true, rankLabel: "T-2", leader: false },
      { name: "Cy", rank: 4, tied: true, rankLabel: "T-4", leader: false },
      { name: "Eli", rank: 4, tied: true, rankLabel: "T-4", leader: false },
      { name: "Finn", rank: 6, tied: false, rankLabel: "6", leader: false },
    ]);
  });

  it("places 1st in the center slot, shares pedestal tiers on ties, and tracks extra co-champions", () => {
    const players: GamePlayer[] = [
      { playerId: "p1", name: "Ada", seatIndex: 0, score: 16, roundPoints: 0 },
      { playerId: "p2", name: "Bea", seatIndex: 1, score: 14, roundPoints: 0 },
      { playerId: "p3", name: "Devon", seatIndex: 2, score: 12, roundPoints: 0 },
      { playerId: "p4", name: "Cy", seatIndex: 3, score: 9, roundPoints: 0 },
      { playerId: "p5", name: "Eli", seatIndex: 4, score: 9, roundPoints: 0 },
      { playerId: "p6", name: "Finn", seatIndex: 5, score: 5, roundPoints: 0 },
    ];
    const summary = buildPodium(players);
    expect(summary.margin).toBe(2);
    expect(summary.runnerUp).toBe("Bea");
    expect(summary.extraLeaders).toBe(0);
    expect(
      summary.podium.map((p) => ({
        name: p.player.name,
        tier: p.tier,
        slotOrder: p.slotOrder,
        ordinalLabel: p.ordinalLabel,
      })),
    ).toEqual([
      { name: "Ada", tier: 1, slotOrder: 2, ordinalLabel: "1st" },
      { name: "Bea", tier: 2, slotOrder: 1, ordinalLabel: "2nd" },
      { name: "Devon", tier: 3, slotOrder: 3, ordinalLabel: "3rd" },
    ]);
    expect(summary.rest.map((r) => `${r.rankLabel}:${r.player.name}`)).toEqual([
      "T-4:Cy",
      "T-4:Eli",
      "6:Finn",
    ]);

    const fourWayTie = buildPodium([
      { playerId: "a", name: "Ada", seatIndex: 0, score: 10, roundPoints: 0 },
      { playerId: "b", name: "Bea", seatIndex: 1, score: 10, roundPoints: 0 },
      { playerId: "c", name: "Cy", seatIndex: 2, score: 10, roundPoints: 0 },
      { playerId: "d", name: "Devon", seatIndex: 3, score: 10, roundPoints: 0 },
    ]);
    expect(fourWayTie.podium.every((slot) => slot.tier === 1 && slot.ordinalLabel === "T-1")).toBe(
      true,
    );
    expect(fourWayTie.extraLeaders).toBe(1);
  });
});

describe("extractRoundMoves", () => {
  it("orders exact match, truth finders, and successful bluffs by votes fooled", () => {
    const moves = extractRoundMoves(makeSixPlayerRound());
    expect(
      moves.map((m) => ({
        kind: m.kind,
        actors: m.actorIds,
        targets: m.targetIds,
        points: m.points,
      })),
    ).toEqual([
      { kind: "exact", actors: ["p-devon"], targets: [], points: 2 },
      { kind: "truth", actors: ["p-ada", "p-eli"], targets: [], points: 2 },
      { kind: "bluff", actors: ["p-ada"], targets: ["p-bea", "p-cy"], points: 2 },
      { kind: "bluff", actors: ["p-bea"], targets: ["p-finn"], points: 1 },
    ]);
  });
});

describe("Round reveal and final podium rendering", () => {
  it("renders Who fooled whom moves, exact-match badge, and standings before all bluffs", () => {
    const game = makeSixPlayerRound();
    const reasons = roundReasons(game, "p-ada");
    const { container } = render(
      createElement(Reveal, {
        game,
        viewerId: "p-ada",
        pick: "p-bea",
        scoreboard: createElement(Scoreboard, { game, reasons, viewerId: "p-ada" }),
      }),
    );

    expect(screen.getByText("Exact match +2")).toBeTruthy();
    expect(screen.getByText("1st · 11 pts")).toBeTruthy();
    expect(container.querySelectorAll(".deal-move")).toHaveLength(4);
    expect(container.querySelector(".deal-shared")?.textContent).toContain(
      "Ada fooled Bea and Cy.",
    );
    expect(container.querySelector(".truth-slip h2")?.textContent).toBe(
      "A shrewd, unprincipled politician.",
    );

    // Standings must appear before the full bluff cards list so players do not scroll past bluffs.
    const scoreboardEl = container.querySelector("#round-scores");
    const bluffsEl = container.querySelector(".deal-reveal-cards");
    expect(scoreboardEl).toBeTruthy();
    expect(bluffsEl).toBeTruthy();
    expect(
      scoreboardEl!.compareDocumentPosition(bluffsEl!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Verify tied ranks and deltas appear cleanly.
    const ranks = [...container.querySelectorAll(".deal-score-rank")].map((el) =>
      el.textContent?.trim(),
    );
    expect(ranks).toEqual([
      "Rank 11",
      "Tied for rank 2T-2",
      "Tied for rank 2T-2",
      "Tied for rank 4T-4",
      "Tied for rank 4T-4",
      "Rank 66",
    ]);
  });

  it("renders the 3-step game-over podium and remaining tied players without duplication", () => {
    const game: GameView = {
      ...makeSixPlayerRound(),
      phase: "finished",
      round: 6,
      players: [
        { playerId: "p-ada", name: "Ada", seatIndex: 0, score: 16, roundPoints: 0 },
        { playerId: "p-bea", name: "Bea", seatIndex: 1, score: 14, roundPoints: 0 },
        { playerId: "p-devon", name: "Devon", seatIndex: 3, score: 12, roundPoints: 0 },
        { playerId: "p-cy", name: "Cy", seatIndex: 2, score: 9, roundPoints: 0 },
        { playerId: "p-eli", name: "Eli", seatIndex: 4, score: 9, roundPoints: 0 },
        { playerId: "p-finn", name: "Finn", seatIndex: 5, score: 5, roundPoints: 0 },
      ],
    };

    const { container } = render(
      createElement(Scoreboard, { game, final: true, viewerId: "p-ada" }),
    );

    const podiumSlots = [...container.querySelectorAll(".podium-slot")];
    const restRows = [...container.querySelectorAll(".podium-rest-row")];
    expect(podiumSlots).toHaveLength(3);
    expect(restRows).toHaveLength(3);
    expect(podiumSlots.map((el) => el.getAttribute("data-tier"))).toEqual(["1", "2", "3"]);
    expect(podiumSlots.map((el) => el.getAttribute("data-slot"))).toEqual(["2", "1", "3"]);
    expect(podiumSlots[0]?.querySelector(".podium-you")?.textContent).toBe("you");
    expect(restRows.filter((el) => el.getAttribute("data-tied") === "true")).toHaveLength(2);
  });
});
