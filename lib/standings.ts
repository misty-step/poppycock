import type { GamePlayer, GameView } from "./game-types";

export interface RankedPlayer {
  player: GamePlayer;
  rank: number;
  tied: boolean;
  rankLabel: string;
  ordinalLabel: string;
  leader: boolean;
  gapFromLeader: number;
}

export interface PodiumSlot extends RankedPlayer {
  tier: 1 | 2 | 3;
  slotOrder: 1 | 2 | 3;
}

export interface PodiumSummary {
  ranked: RankedPlayer[];
  leaders: RankedPlayer[];
  podium: PodiumSlot[];
  rest: RankedPlayer[];
  extraLeaders: number;
  maxScore: number;
  margin: number;
  runnerUp?: string;
}

export type RoundMove =
  | {
      kind: "exact";
      actorIds: string[];
      targetIds: string[];
      points: number;
      letter?: string;
      text: string;
    }
  | {
      kind: "truth";
      actorIds: string[];
      targetIds: string[];
      points: number;
      letter?: string;
      text: string;
    }
  | {
      kind: "bluff";
      actorIds: string[];
      targetIds: string[];
      points: number;
      shared: boolean;
      letter: string;
      text: string;
    };

function ordinal(rank: number): string {
  const mod100 = rank % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${rank}th`;
  switch (rank % 10) {
    case 1:
      return `${rank}st`;
    case 2:
      return `${rank}nd`;
    case 3:
      return `${rank}rd`;
    default:
      return `${rank}th`;
  }
}

export function rankPlayers(players: GamePlayer[]): RankedPlayer[] {
  const sorted = [...players].sort((a, b) => b.score - a.score || a.seatIndex - b.seatIndex);
  const scoreCounts = new Map<number, number>();
  for (const player of sorted) {
    scoreCounts.set(player.score, (scoreCounts.get(player.score) ?? 0) + 1);
  }
  const maxScore = sorted[0]?.score ?? 0;
  let currentRank = 0;

  return sorted.map((player, index) => {
    if (index === 0 || player.score !== sorted[index - 1]?.score) {
      currentRank = index + 1;
    }
    const tied = (scoreCounts.get(player.score) ?? 0) > 1;
    return {
      player,
      rank: currentRank,
      tied,
      rankLabel: tied ? `T-${currentRank}` : String(currentRank),
      ordinalLabel: tied ? `T-${currentRank}` : ordinal(currentRank),
      leader: currentRank === 1,
      gapFromLeader: Math.max(0, maxScore - player.score),
    };
  });
}

export function buildPodium(players: GamePlayer[]): PodiumSummary {
  const ranked = rankPlayers(players);
  const leaders = ranked.filter((entry) => entry.leader);
  const podiumCount = Math.min(3, ranked.length);
  const top = ranked.slice(0, podiumCount);
  const rest = ranked.slice(podiumCount);

  // Semantic DOM order stays 1st -> 2nd -> 3rd; CSS visual order places 1st in center for 3-slot podiums.
  const orderMap: Record<number, readonly (1 | 2 | 3)[]> = {
    1: [1],
    2: [1, 2],
    3: [2, 1, 3],
  };
  const slotOrders = orderMap[podiumCount] ?? [2, 1, 3];

  const podium: PodiumSlot[] = top.map((entry, index) => ({
    ...entry,
    tier: (entry.rank <= 1 ? 1 : entry.rank === 2 ? 2 : 3) as 1 | 2 | 3,
    slotOrder: slotOrders[index] ?? 3,
  }));

  const podiumLeaderCount = podium.filter((entry) => entry.leader).length;
  const maxScore = ranked[0]?.player.score ?? 0;
  const runnerUpEntry = leaders.length === 1 ? ranked[1] : undefined;
  const margin = runnerUpEntry ? maxScore - runnerUpEntry.player.score : 0;

  return {
    ranked,
    leaders,
    podium,
    rest,
    extraLeaders: Math.max(0, leaders.length - podiumLeaderCount),
    maxScore,
    margin,
    runnerUp: runnerUpEntry?.player.name,
  };
}

export function extractRoundMoves(game: GameView): RoundMove[] {
  const moves: RoundMove[] = [];
  const lettered = game.options.map((option, index) => ({
    ...option,
    letter: String.fromCharCode(65 + index),
  }));

  const truth = lettered.find((option) => option.truth);
  if (truth) {
    const authors = truth.authors ?? [];
    const voters = truth.voters ?? [];
    if (authors.length > 0) {
      moves.push({
        kind: "exact",
        actorIds: authors,
        targetIds: [],
        points: 2,
        letter: truth.letter,
        text: truth.text,
      });
    }
    if (voters.length > 0) {
      moves.push({
        kind: "truth",
        actorIds: voters,
        targetIds: [],
        points: 2,
        letter: truth.letter,
        text: truth.text,
      });
    }
  }

  const bluffs = lettered
    .filter((option) => !option.truth && (option.voters?.length ?? 0) > 0)
    .sort((a, b) => (b.voters?.length ?? 0) - (a.voters?.length ?? 0));

  for (const bluff of bluffs) {
    const authors = bluff.authors ?? [];
    const voters = bluff.voters ?? [];
    moves.push({
      kind: "bluff",
      actorIds: authors,
      targetIds: voters,
      points: voters.length,
      shared: authors.length > 1,
      letter: bluff.letter,
      text: bluff.text,
    });
  }

  return moves;
}
