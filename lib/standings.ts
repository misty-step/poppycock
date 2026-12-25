import type { GameOption, GamePlayer, GameView } from "./game-types";

export interface RankedPlayer {
  player: GamePlayer;
  rank: number;
  tied: boolean;
  rankLabel: string;
  placeLabel: string;
  previousScore: number;
}

export interface PodiumSlot {
  place: 1 | 2 | 3;
  rank: number;
  label: string;
  score: number;
  entries: RankedPlayer[];
}

export interface PodiumLayout {
  ranked: RankedPlayer[];
  champions: RankedPlayer[];
  slots: PodiumSlot[];
  tiedForFirst: boolean;
  everyoneTied: boolean;
  maxScore: number;
  margin: number;
}

export interface TruthFlow {
  text: string;
  letter?: string;
  authors: string[];
  voters: string[];
}

export interface BluffFlow {
  id: string;
  letter?: string;
  text: string;
  authors: string[];
  voters: string[];
  shared: boolean;
  own: boolean;
}

export interface RevealFlows {
  truth: TruthFlow | null;
  hits: BluffFlow[];
  misses: BluffFlow[];
}

function ordinal(rank: number): string {
  const mod100 = rank % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${rank}th`;
  const mod10 = rank % 10;
  if (mod10 === 1) return `${rank}st`;
  if (mod10 === 2) return `${rank}nd`;
  if (mod10 === 3) return `${rank}rd`;
  return `${rank}th`;
}

export function rankPlayers(players: GamePlayer[]): RankedPlayer[] {
  const sorted = [...players].sort((a, b) => b.score - a.score || a.seatIndex - b.seatIndex);
  const counts = new Map<number, number>();
  for (const player of sorted) {
    counts.set(player.score, (counts.get(player.score) ?? 0) + 1);
  }
  let rank = 0;
  return sorted.map((player, index) => {
    if (index === 0 || player.score !== sorted[index - 1]!.score) {
      rank = index + 1;
    }
    const tied = (counts.get(player.score) ?? 0) > 1;
    return {
      player,
      rank,
      tied,
      rankLabel: tied ? `T${rank}` : String(rank),
      placeLabel: tied ? `T-${ordinal(rank)}` : ordinal(rank),
      previousScore: Math.max(0, player.score - player.roundPoints),
    };
  });
}

export function buildPodium(players: GamePlayer[]): PodiumLayout {
  const ranked = rankPlayers(players);
  if (ranked.length === 0) {
    return {
      ranked: [],
      champions: [],
      slots: [],
      tiedForFirst: false,
      everyoneTied: false,
      maxScore: 0,
      margin: 0,
    };
  }
  const maxScore = ranked[0]!.player.score;
  const champions = ranked.filter((entry) => entry.rank === 1);
  const tiedForFirst = champions.length > 1;
  const everyoneTied = champions.length === ranked.length;
  const nextAfterFirst = ranked.find((entry) => entry.rank > 1);
  const margin = nextAfterFirst ? maxScore - nextAfterFirst.player.score : 0;

  if (tiedForFirst) {
    const slots: PodiumSlot[] = champions.map((entry) => ({
      place: 1,
      rank: 1,
      label: entry.placeLabel,
      score: entry.player.score,
      entries: [entry],
    }));
    return {
      ranked,
      champions,
      slots,
      tiedForFirst,
      everyoneTied,
      maxScore,
      margin,
    };
  }

  // Group players by distinct score tiers for top 3 visual pedestals (ordered 2nd, 1st, 3rd).
  const firstTier = champions;
  const secondRank = ranked.find((entry) => entry.rank > 1)?.rank;
  const secondTier = secondRank ? ranked.filter((entry) => entry.rank === secondRank) : [];
  const thirdRank = secondRank ? ranked.find((entry) => entry.rank > secondRank)?.rank : undefined;
  const thirdTier = thirdRank ? ranked.filter((entry) => entry.rank === thirdRank) : [];

  const firstSlot: PodiumSlot = {
    place: 1,
    rank: 1,
    label: firstTier[0]!.placeLabel,
    score: firstTier[0]!.player.score,
    entries: firstTier,
  };

  // If exactly two players tie for 2nd, give each their own equal-height silver step flanking 1st.
  if (secondTier.length === 2) {
    return {
      ranked,
      champions,
      slots: [
        {
          place: 2,
          rank: secondTier[0]!.rank,
          label: secondTier[0]!.placeLabel,
          score: secondTier[0]!.player.score,
          entries: [secondTier[0]!],
        },
        firstSlot,
        {
          place: 2,
          rank: secondTier[1]!.rank,
          label: secondTier[1]!.placeLabel,
          score: secondTier[1]!.player.score,
          entries: [secondTier[1]!],
        },
      ],
      tiedForFirst,
      everyoneTied,
      maxScore,
      margin,
    };
  }

  const slots: PodiumSlot[] = [];
  if (secondTier.length > 0) {
    slots.push({
      place: 2,
      rank: secondTier[0]!.rank,
      label: secondTier[0]!.placeLabel,
      score: secondTier[0]!.player.score,
      entries: secondTier,
    });
  }
  slots.push(firstSlot);
  if (thirdTier.length > 0) {
    slots.push({
      place: 3,
      rank: thirdTier[0]!.rank,
      label: thirdTier[0]!.placeLabel,
      score: thirdTier[0]!.player.score,
      entries: thirdTier,
    });
  }

  return {
    ranked,
    champions,
    slots,
    tiedForFirst,
    everyoneTied,
    maxScore,
    margin,
  };
}

export function buildRevealFlows(game: GameView): RevealFlows {
  const lettered: Array<GameOption & { letter: string }> = game.options.map((option, index) => ({
    ...option,
    letter: String.fromCharCode(65 + index),
  }));
  const truthOption = lettered.find((option) => option.truth);
  const truth: TruthFlow | null =
    truthOption || game.truth
      ? {
          text: truthOption?.text ?? game.truth ?? "",
          letter: truthOption?.letter,
          authors: truthOption?.authors ?? [],
          voters: truthOption?.voters ?? [],
        }
      : null;
  const bluffs = lettered
    .filter((option) => !option.truth)
    .map<BluffFlow>((option) => {
      const authors = option.authors ?? [];
      const voters = option.voters ?? [];
      return {
        id: option.id,
        letter: option.letter,
        text: option.text,
        authors,
        voters,
        shared: authors.length > 1,
        own: option.own,
      };
    })
    .sort((a, b) => b.voters.length - a.voters.length);
  return {
    truth,
    hits: bluffs.filter((bluff) => bluff.voters.length > 0),
    misses: bluffs.filter((bluff) => bluff.voters.length === 0),
  };
}
