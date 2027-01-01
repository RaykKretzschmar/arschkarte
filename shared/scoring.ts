import { parseGermanNumber } from './numberParser.js';
import type {
  EndCondition,
  GameAward,
  GameVariant,
  AnswerMode,
  LeaderboardEntry,
  ManualOverrides,
  Player,
  PlayerRoundScore,
  RoundResult,
} from './types.js';

export interface EvaluateRoundInput {
  roundNumber: number;
  variant: GameVariant;
  answerMode: AnswerMode;
  questionText: string;
  participantIds: string[];
  rawAnswersByPlayerId: Record<string, string | null | undefined>;
  cardTargetByPlayerId: Record<string, string | null | undefined>;
  solutionRaw: string;
  manualOverrides?: ManualOverrides | null;
  completedAt?: number;
}

const FLOAT_EPSILON = 1e-9;

function uniq(ids: string[], allowed: Set<string>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const id of ids) {
    if (allowed.has(id) && !seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  return result;
}

export function canAutoScoreNumerically(
  participantIds: string[],
  rawAnswersByPlayerId: Record<string, string | null | undefined>,
  solutionRaw: string,
  answerMode: AnswerMode,
): boolean {
  if (answerMode !== 'digital') return false;
  const solutionNum = parseGermanNumber(solutionRaw);
  if (solutionNum === null) return false;

  const answered = participantIds.filter((id) => {
    const raw = rawAnswersByPlayerId[id];
    return typeof raw === 'string' && raw.trim().length > 0;
  });
  if (answered.length === 0) return false;

  return answered.every((id) => parseGermanNumber(rawAnswersByPlayerId[id]) !== null);
}

export function evaluateRound(input: EvaluateRoundInput): RoundResult {
  const {
    roundNumber,
    variant,
    answerMode,
    questionText,
    participantIds,
    rawAnswersByPlayerId,
    cardTargetByPlayerId,
    solutionRaw,
    manualOverrides,
    completedAt = Date.now(),
  } = input;

  const allowedIds = new Set(participantIds);
  const solutionNumeric = parseGermanNumber(solutionRaw);

  const parsedByPlayer: Record<string, number | null> = {};
  const distanceByPlayer: Record<string, number | null> = {};
  const cardsReceivedByPlayer: Record<string, string[]> = {};

  for (const pid of participantIds) {
    const raw = rawAnswersByPlayerId[pid] ?? null;
    const parsed = answerMode === 'digital' ? parseGermanNumber(raw) : null;
    parsedByPlayer[pid] = parsed;
    distanceByPlayer[pid] =
      parsed !== null && solutionNumeric !== null ? Math.abs(parsed - solutionNumeric) : null;
    cardsReceivedByPlayer[pid] = [];
  }

  for (const pid of participantIds) {
    const target = cardTargetByPlayerId[pid];
    if (target && allowedIds.has(target)) {
      cardsReceivedByPlayer[target].push(pid);
    }
  }

  const autoEligible = canAutoScoreNumerically(
    participantIds,
    rawAnswersByPlayerId,
    solutionRaw,
    answerMode,
  );

  const useManual = Boolean(manualOverrides?.enabled) || !autoEligible;
  const scoringMode: 'auto_numeric' | 'manual' = useManual ? 'manual' : 'auto_numeric';

  let exactPlayerIds: string[] = [];
  let closestPlayerIds: string[] = [];
  let farthestPlayerIds: string[] = [];

  if (!useManual && solutionNumeric !== null) {
    const withDist = participantIds
      .map((id) => ({ id, dist: distanceByPlayer[id] }))
      .filter((entry): entry is { id: string; dist: number } => entry.dist !== null);

    if (withDist.length > 0) {
      const minDist = Math.min(...withDist.map((e) => e.dist));
      const maxDist = Math.max(...withDist.map((e) => e.dist));

      exactPlayerIds = withDist.filter((e) => e.dist <= FLOAT_EPSILON).map((e) => e.id);

      if (exactPlayerIds.length === 0) {
        closestPlayerIds = withDist
          .filter((e) => Math.abs(e.dist - minDist) <= FLOAT_EPSILON)
          .map((e) => e.id);
      }

      if (maxDist > FLOAT_EPSILON) {
        farthestPlayerIds = withDist
          .filter((e) => Math.abs(e.dist - maxDist) <= FLOAT_EPSILON)
          .map((e) => e.id);
      }
    }
  } else if (manualOverrides) {
    exactPlayerIds = uniq(manualOverrides.exactPlayerIds ?? [], allowedIds);
    const exactSet = new Set(exactPlayerIds);
    closestPlayerIds = uniq(manualOverrides.closestPlayerIds ?? [], allowedIds).filter(
      (id) => !exactSet.has(id),
    );
    farthestPlayerIds = uniq(manualOverrides.farthestPlayerIds ?? [], allowedIds);
  }

  const exactSet = new Set(exactPlayerIds);
  const closestSet = new Set(closestPlayerIds);
  const farthestSet = new Set(farthestPlayerIds);

  const cardPointWinnerIds: string[] = [];
  const perPlayer: Record<string, PlayerRoundScore> = {};

  for (const pid of participantIds) {
    const isExact = exactSet.has(pid);
    const isClosest = !isExact && closestSet.has(pid);
    const isFarthest = farthestSet.has(pid);
    const answerPoints = isExact ? 3 : isClosest ? 2 : 0;

    const rawTarget = cardTargetByPlayerId[pid] ?? null;
    const cardTargetPlayerId = rawTarget && allowedIds.has(rawTarget) ? rawTarget : null;
    const cardPoint = cardTargetPlayerId && farthestSet.has(cardTargetPlayerId) ? 1 : 0;
    if (cardPoint === 1) {
      cardPointWinnerIds.push(pid);
    }

    const rawAnswer = answerMode === 'digital' ? (rawAnswersByPlayerId[pid] ?? null) : null;

    perPlayer[pid] = {
      playerId: pid,
      rawAnswer,
      parsedNumeric: parsedByPlayer[pid],
      distance: distanceByPlayer[pid],
      cardTargetPlayerId,
      isExact,
      isClosest,
      isFarthest,
      answerPoints,
      cardPoint,
      totalRoundPoints: answerPoints + cardPoint,
      cardsReceivedFrom: cardsReceivedByPlayer[pid],
    };
  }

  return {
    roundNumber,
    variant,
    answerMode,
    questionText: questionText.trim(),
    solutionRaw: solutionRaw.trim(),
    solutionNumeric,
    scoringMode,
    exactPlayerIds,
    closestPlayerIds,
    farthestPlayerIds,
    cardPointWinnerIds,
    perPlayer,
    completedAt,
  };
}

export function computeLeaderboard(
  players: Player[],
  history: RoundResult[],
): LeaderboardEntry[] {
  const stats = new Map<string, LeaderboardEntry>();
  for (const p of players) {
    // Include players who are playing or have already scored in history
    const hasPlayed = history.some((r) => Boolean(r.perPlayer[p.id]));
    if (!p.isPlaying && !hasPlayed) continue;
    stats.set(p.id, {
      playerId: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      rank: 1,
      totalPoints: 0,
      exactHits: 0,
      closestHits: 0,
      successfulCards: 0,
      timesFarthest: 0,
      cardsReceived: 0,
      lastRoundDelta: 0,
      roundsPlayed: 0,
    });
  }

  const lastRound = history.length > 0 ? history[history.length - 1] : null;

  for (const round of history) {
    for (const [pid, score] of Object.entries(round.perPlayer)) {
      const entry = stats.get(pid);
      if (!entry) continue;
      entry.totalPoints += score.totalRoundPoints;
      if (score.isExact) entry.exactHits += 1;
      if (score.isClosest) entry.closestHits += 1;
      if (score.cardPoint > 0) entry.successfulCards += 1;
      if (score.isFarthest) entry.timesFarthest += 1;
      entry.cardsReceived += score.cardsReceivedFrom.length;
      entry.roundsPlayed += 1;
    }
  }

  if (lastRound) {
    for (const [pid, score] of Object.entries(lastRound.perPlayer)) {
      const entry = stats.get(pid);
      if (entry) {
        entry.lastRoundDelta = score.totalRoundPoints;
      }
    }
  }

  const sorted = Array.from(stats.values()).sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.exactHits !== a.exactHits) return b.exactHits - a.exactHits;
    if (b.closestHits !== a.closestHits) return b.closestHits - a.closestHits;
    if (b.successfulCards !== a.successfulCards) return b.successfulCards - a.successfulCards;
    return a.name.localeCompare(b.name, 'de');
  });

  // Competition ranking (1, 2, 2, 4) based strictly on totalPoints
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i].totalPoints === sorted[i - 1].totalPoints) {
      sorted[i].rank = sorted[i - 1].rank;
    } else {
      sorted[i].rank = i + 1;
    }
  }

  return sorted;
}

export function computeAwards(leaderboard: LeaderboardEntry[]): GameAward[] {
  if (leaderboard.length === 0) return [];
  const awards: GameAward[] = [];

  // 1. Scharfschütze (most exact*2 + closest)
  const sharpScores = leaderboard.map((e) => ({
    id: e.playerId,
    val: e.exactHits * 2 + e.closestHits,
    exact: e.exactHits,
    closest: e.closestHits,
  }));
  const maxSharp = Math.max(...sharpScores.map((s) => s.val));
  if (maxSharp > 0) {
    const winners = sharpScores.filter((s) => s.val === maxSharp);
    const sample = winners[0];
    awards.push({
      id: 'sharpshooter',
      title: 'Scharfschütze',
      subtitle: 'Beste Treffsicherheit',
      emoji: '🎯',
      playerIds: winners.map((w) => w.id),
      valueLabel: `${sample.exact}× Exakt · ${sample.closest}× Nächster`,
    });
  }

  // 2. Arschkarten-Profi (most successful card placements)
  const maxCards = Math.max(...leaderboard.map((e) => e.successfulCards));
  if (maxCards > 0) {
    const winners = leaderboard.filter((e) => e.successfulCards === maxCards);
    awards.push({
      id: 'card_pro',
      title: 'Arschkarten-Profi',
      subtitle: 'Meiste Volltreffer-Karten',
      emoji: '🃏',
      playerIds: winners.map((w) => w.playerId),
      valueLabel: `${maxCards} ${maxCards === 1 ? 'Treffer' : 'Treffer'}`,
    });
  }

  // 3. Arschkarten-Magnet (most times farthest)
  const maxFarthest = Math.max(...leaderboard.map((e) => e.timesFarthest));
  if (maxFarthest > 0) {
    const winners = leaderboard.filter((e) => e.timesFarthest === maxFarthest);
    awards.push({
      id: 'card_magnet',
      title: 'Arschkarten-Magnet',
      subtitle: 'Am häufigsten weit daneben',
      emoji: '🧲',
      playerIds: winners.map((w) => w.playerId),
      valueLabel: `${maxFarthest}× am weitesten`,
    });
  }

  return awards;
}

export function checkGameEnd(
  endCondition: EndCondition,
  leaderboard: LeaderboardEntry[],
  completedRounds: number,
  endsAtTimestamp: number | null,
  now = Date.now(),
): { ended: boolean; reason: string | null } {
  if (endCondition.type === 'free') {
    return { ended: false, reason: null };
  }

  if (endCondition.type === 'rounds') {
    if (completedRounds >= endCondition.target) {
      return {
        ended: true,
        reason: `Alle ${endCondition.target} Runden gespielt`,
      };
    }
    return { ended: false, reason: null };
  }

  if (endCondition.type === 'points') {
    const reached = leaderboard.find((e) => e.totalPoints >= endCondition.target);
    if (reached) {
      return {
        ended: true,
        reason: `${reached.name} hat ${endCondition.target} Punkte erreicht`,
      };
    }
    return { ended: false, reason: null };
  }

  if (endCondition.type === 'duration') {
    if (endsAtTimestamp !== null && now >= endsAtTimestamp) {
      return {
        ended: true,
        reason: `Spielzeit von ${endCondition.minutes} Min. abgelaufen`,
      };
    }
    return { ended: false, reason: null };
  }

  return { ended: false, reason: null };
}
