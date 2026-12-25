// @vitest-environment happy-dom
import { createElement } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { GamePlayer, GameView } from "@/lib/game-types";
import { buildPodium, buildRevealFlows, rankPlayers } from "@/lib/standings";
import { Scoreboard } from "@/components/game-ui";
import { Reveal, roundReasons } from "@/components/reveal";

afterEach(cleanup);

function sixPlayerRevealGame(): GameView {
  return {
    gameId: "game-6p",
    matchId: "match-6p",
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
      question: "What was a 19th-century 'muffineer'?",
    },
    truth: "A perforated metal shaker for sprinkling salt or sugar on toasted muffins.",
    source: {
      title: "Oxford English Dictionary",
      url: "https://www.oed.com/dictionary/muffineer_n",
      note: "Recorded in British English from the early 1800s.",
    },
    ownText: "A tin warmer tucked inside a winter coat pocket.",
    ownVoteId: "opt-truth",
    canAdvance: true,
    players: [
      { playerId: "p-ada", name: "Ada", seatIndex: 0, score: 11, roundPoints: 4 },
      { playerId: "p-bea", name: "Bea", seatIndex: 1, score: 9, roundPoints: 2 },
      { playerId: "p-cy", name: "Cy", seatIndex: 2, score: 5, roundPoints: 0 },
      { playerId: "p-dax", name: "Dax", seatIndex: 3, score: 9, roundPoints: 3 },
      { playerId: "p-eli", name: "Eli", seatIndex: 4, score: 6, roundPoints: 0 },
      { playerId: "p-fey", name: "Fey", seatIndex: 5, score: 3, roundPoints: 0 },
    ],
    options: [
      {
        id: "opt-truth",
        text: "A perforated metal shaker for sprinkling salt or sugar on toasted muffins.",
        own: false,
        truth: true,
        authors: ["p-bea"],
        voters: ["p-ada", "p-dax"],
      },
      {
        id: "opt-ada",
        text: "A tin warmer tucked inside a winter coat pocket.",
        own: true,
        truth: false,
        authors: ["p-ada"],
        voters: ["p-cy", "p-fey"],
      },
      {
        id: "opt-dax",
        text: "A street boy who swept crumbs outside bakeries.",
        own: false,
        truth: false,
        authors: ["p-dax"],
        voters: ["p-eli"],
      },
      {
        id: "opt-eli",
        text: "A brass bell rung to summon the breakfast cart.",
        own: false,
        truth: false,
        authors: ["p-eli"],
        voters: [],
      },
      {
        id: "opt-cy",
        text: "A thick wool glove for lifting iron griddles.",
        own: false,
        truth: false,
        authors: ["p-cy"],
        voters: [],
      },
      {
        id: "opt-fey",
        text: "A baker's apprentice who only worked Sundays.",
        own: false,
        truth: false,
        authors: ["p-fey"],
        voters: [],
      },
    ],
  };
}

describe("standings ranking and podium layout", () => {
  it("ranks players with standard competition tie labels and previous scores", () => {
    const ranked = rankPlayers(sixPlayerRevealGame().players);
    expect(
      ranked.map((entry) => ({
        name: entry.player.name,
        rank: entry.rank,
        rankLabel: entry.rankLabel,
        placeLabel: entry.placeLabel,
        tied: entry.tied,
        prev: entry.previousScore,
        score: entry.player.score,
      })),
    ).toEqual([
      { name: "Ada", rank: 1, rankLabel: "1", placeLabel: "1st", tied: false, prev: 7, score: 11 },
      { name: "Bea", rank: 2, rankLabel: "T2", placeLabel: "T-2nd", tied: true, prev: 7, score: 9 },
      { name: "Dax", rank: 2, rankLabel: "T2", placeLabel: "T-2nd", tied: true, prev: 6, score: 9 },
      { name: "Eli", rank: 4, rankLabel: "4", placeLabel: "4th", tied: false, prev: 6, score: 6 },
      { name: "Cy", rank: 5, rankLabel: "5", placeLabel: "5th", tied: false, prev: 5, score: 5 },
      { name: "Fey", rank: 6, rankLabel: "6", placeLabel: "6th", tied: false, prev: 3, score: 3 },
    ]);
  });

  it("orders solo winner podium as 2nd, 1st, 3rd and computes margin", () => {
    const players: GamePlayer[] = [
      { playerId: "p-ada", name: "Ada", seatIndex: 0, score: 17, roundPoints: 3 },
      { playerId: "p-bea", name: "Bea", seatIndex: 1, score: 14, roundPoints: 2 },
      { playerId: "p-dax", name: "Dax", seatIndex: 2, score: 12, roundPoints: 1 },
      { playerId: "p-eli", name: "Eli", seatIndex: 3, score: 9, roundPoints: 0 },
      { playerId: "p-cy", name: "Cy", seatIndex: 4, score: 9, roundPoints: 1 },
      { playerId: "p-fey", name: "Fey", seatIndex: 5, score: 5, roundPoints: 0 },
    ];
    const podium = buildPodium(players);
    expect(podium.tiedForFirst).toBe(false);
    expect(podium.margin).toBe(3);
    expect(podium.slots.map((s) => [s.place, s.label, s.entries[0]!.player.name])).toEqual([
      [2, "2nd", "Bea"],
      [1, "1st", "Ada"],
      [3, "3rd", "Dax"],
    ]);
  });

  it("elevates tied co-champions equally without demoting a tied winner", () => {
    const players: GamePlayer[] = [
      { playerId: "p-ada", name: "Ada", seatIndex: 0, score: 14, roundPoints: 2 },
      { playerId: "p-bea", name: "Bea", seatIndex: 1, score: 14, roundPoints: 3 },
      { playerId: "p-cy", name: "Cy", seatIndex: 2, score: 10, roundPoints: 1 },
    ];
    const podium = buildPodium(players);
    expect(podium.tiedForFirst).toBe(true);
    expect(podium.everyoneTied).toBe(false);
    expect(podium.slots.map((s) => [s.place, s.label, s.entries[0]!.player.name])).toEqual([
      [1, "T-1st", "Ada"],
      [1, "T-1st", "Bea"],
    ]);
  });

  it("flanks solo 1st with equal-height steps when two players tie for 2nd", () => {
    const podium = buildPodium(sixPlayerRevealGame().players);
    expect(podium.tiedForFirst).toBe(false);
    expect(podium.slots.map((s) => [s.place, s.label, s.entries[0]!.player.name])).toEqual([
      [2, "T-2nd", "Bea"],
      [1, "1st", "Ada"],
      [2, "T-2nd", "Dax"],
    ]);
  });

  it("groups tied 3rd-place players together on the 3rd pedestal so none are hidden", () => {
    const players: GamePlayer[] = [
      { playerId: "p-ada", name: "Ada", seatIndex: 0, score: 17, roundPoints: 2 },
      { playerId: "p-bea", name: "Bea", seatIndex: 1, score: 14, roundPoints: 2 },
      { playerId: "p-dax", name: "Dax", seatIndex: 2, score: 11, roundPoints: 1 },
      { playerId: "p-eli", name: "Eli", seatIndex: 3, score: 11, roundPoints: 2 },
    ];
    const podium = buildPodium(players);
    const thirdSlot = podium.slots[2]!;
    expect(thirdSlot.place).toBe(3);
    expect(thirdSlot.label).toBe("T-3rd");
    expect(thirdSlot.entries.map((entry) => entry.player.name)).toEqual(["Dax", "Eli"]);
  });

  it("builds causal reveal flows separating exact-truth match, hits, and zero-vote misses", () => {
    const flows = buildRevealFlows(sixPlayerRevealGame());
    expect(flows.truth?.authors).toEqual(["p-bea"]);
    expect(flows.truth?.voters).toEqual(["p-ada", "p-dax"]);
    expect(flows.hits.map((hit) => [hit.id, hit.voters.length])).toEqual([
      ["opt-ada", 2],
      ["opt-dax", 1],
    ]);
    expect(flows.misses).toHaveLength(3);
  });
});

describe("Round-end reveal and game-over podium UI", () => {
  it("places ranked scoreboard with tie tags and deltas above the answer card stack", () => {
    const game = sixPlayerRevealGame();
    const reasons = roundReasons(game, "p-ada");
    const { container } = render(
      createElement(Reveal, {
        game,
        viewerId: "p-ada",
        pick: "p-cy",
        scoreboard: createElement(Scoreboard, { game, reasons, viewerId: "p-ada" }),
      }),
    );

    // Compact verdict shows delta and before->after score math
    expect(container.querySelector(".deal-verdict-standing")?.textContent).toContain("1st");
    expect(container.querySelector(".deal-math-trail")?.textContent).toContain("7 → 11 pts");

    // Who fooled whom shows exact match and causal bluff chains
    const flowText = container.querySelector(".deal-flow-list")?.textContent ?? "";
    expect(flowText).toContain("Exact match");
    expect(flowText).toContain("Bea wrote the truth");
    expect(flowText).toContain("Cy and Fey");

    // Scoreboard sits BEFORE #reveal-cards so players don't scroll past 6 cards for scores
    const scoreboardEl = container.querySelector("#round-scores");
    const cardsEl = container.querySelector("#reveal-cards");
    expect(scoreboardEl).toBeTruthy();
    expect(cardsEl).toBeTruthy();
    expect(
      scoreboardEl!.compareDocumentPosition(cardsEl!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Smoke-test contracts: .deal-score-delta and .deal-score-total b
    const rows = Array.from(container.querySelectorAll(".deal-score-row"));
    expect(rows).toHaveLength(6);
    expect(rows[0]!.querySelector(".deal-score-delta")?.textContent).toBe("+4 this round");
    expect(rows[0]!.querySelector(".deal-score-total b")?.textContent).toBe("11");
    expect(rows[1]!.querySelector(".deal-score-rank")?.textContent).toContain("T2");
    expect(rows[2]!.querySelector(".deal-score-rank")?.textContent).toContain("T2");
    expect(rows[3]!.querySelector(".deal-score-delta")?.textContent).toBe("0 this round");
  });

  it("renders a visible game-over podium and full ranked final standings with ties", () => {
    const finalGame: GameView = {
      ...sixPlayerRevealGame(),
      phase: "finished",
      round: 6,
      players: [
        { playerId: "p-ada", name: "Ada", seatIndex: 0, score: 17, roundPoints: 3 },
        { playerId: "p-bea", name: "Bea", seatIndex: 1, score: 14, roundPoints: 2 },
        { playerId: "p-dax", name: "Dax", seatIndex: 3, score: 12, roundPoints: 2 },
        { playerId: "p-eli", name: "Eli", seatIndex: 4, score: 9, roundPoints: 0 },
        { playerId: "p-cy", name: "Cy", seatIndex: 2, score: 9, roundPoints: 1 },
        { playerId: "p-fey", name: "Fey", seatIndex: 5, score: 5, roundPoints: 0 },
      ],
    };

    const { container } = render(
      createElement(Scoreboard, { game: finalGame, final: true, viewerId: "p-ada" }),
    );

    expect(screen.getByRole("heading", { name: "Final scores" })).toBeTruthy();
    const podiumSlots = container.querySelectorAll(".podium-slot");
    expect(podiumSlots).toHaveLength(3);
    expect(container.querySelector(".podium-margin")?.textContent).toBe("Won by 3 pts over Bea");

    const rows = Array.from(container.querySelectorAll(".podium-row"));
    expect(rows).toHaveLength(6);
    expect(rows[0]!.getAttribute("data-leader")).toBe("true");
    expect(rows[0]!.querySelector(".podium-row-score")?.textContent).toContain("17");
    expect(rows[3]!.querySelector(".podium-rank")?.textContent).toContain("T4");
    expect(rows[4]!.querySelector(".podium-rank")?.textContent).toContain("T4");
  });
});
