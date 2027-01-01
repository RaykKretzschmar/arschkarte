import { describe, expect, it } from 'vitest';
import {
  checkGameEnd,
  computeAwards,
  computeLeaderboard,
  evaluateRound,
} from './scoring.js';
import type { Player } from './types.js';

const players: Player[] = [
  { id: 'a', name: 'Anna', avatar: '🦊', color: '#111', isHost: true, isPlaying: true, connected: true, joinedAt: 1, disconnectedAt: null },
  { id: 'b', name: 'Ben', avatar: '🐙', color: '#222', isHost: false, isPlaying: true, connected: true, joinedAt: 2, disconnectedAt: null },
  { id: 'c', name: 'Clara', avatar: '🦉', color: '#333', isHost: false, isPlaying: true, connected: true, joinedAt: 3, disconnectedAt: null },
  { id: 'd', name: 'David', avatar: '🐸', color: '#444', isHost: false, isPlaying: true, connected: true, joinedAt: 4, disconnectedAt: null },
];

describe('evaluateRound', () => {
  it('awards +3 for exact, suppresses closest for others, and +1 for correct card', () => {
    const result = evaluateRound({
      roundNumber: 1,
      variant: 'blind',
      answerMode: 'digital',
      questionText: 'Testfrage',
      participantIds: ['a', 'b', 'c'],
      rawAnswersByPlayerId: { a: '10', b: '11', c: '25' },
      cardTargetByPlayerId: { a: 'c', b: 'c', c: 'b' },
      solutionRaw: '10',
    });

    expect(result.scoringMode).toBe('auto_numeric');
    expect(result.exactPlayerIds).toEqual(['a']);
    expect(result.closestPlayerIds).toEqual([]);
    expect(result.farthestPlayerIds).toEqual(['c']);

    // Exact (+3) + card on farthest (+1) = 4
    expect(result.perPlayer.a.totalRoundPoints).toBe(4);
    expect(result.perPlayer.b.totalRoundPoints).toBe(1);
    expect(result.perPlayer.c.totalRoundPoints).toBe(0);
  });

  it('handles closest tie (+2 each) and farthest tie (+1 for cards on either)', () => {
    const result = evaluateRound({
      roundNumber: 1,
      variant: 'blind',
      answerMode: 'digital',
      questionText: '',
      participantIds: ['a', 'b', 'c', 'd'],
      rawAnswersByPlayerId: { a: '2', b: '6', c: '10', d: '-2' },
      cardTargetByPlayerId: { a: 'c', b: 'd', c: 'a', d: 'b' },
      solutionRaw: '4',
    });

    expect(result.exactPlayerIds).toEqual([]);
    expect(result.closestPlayerIds).toEqual(['a', 'b']); // dist 2
    expect(result.farthestPlayerIds).toEqual(['c', 'd']); // dist 6
    expect(result.perPlayer.a.totalRoundPoints).toBe(3); // +2 closest +1 card on c
    expect(result.perPlayer.b.totalRoundPoints).toBe(3); // +2 closest +1 card on d
    expect(result.perPlayer.c.totalRoundPoints).toBe(0);
    expect(result.perPlayer.d.totalRoundPoints).toBe(0);
  });

  it('allows self-carding in Variant 2 when player is farthest (+1)', () => {
    const result = evaluateRound({
      roundNumber: 1,
      variant: 'open',
      answerMode: 'digital',
      questionText: '',
      participantIds: ['a', 'b', 'c'],
      rawAnswersByPlayerId: { a: '10', b: '12', c: '999' },
      cardTargetByPlayerId: { a: 'c', b: 'c', c: 'c' },
      solutionRaw: '10',
    });

    expect(result.perPlayer.c.isFarthest).toBe(true);
    expect(result.perPlayer.c.cardPoint).toBe(1);
    expect(result.perPlayer.c.totalRoundPoints).toBe(1);
  });

  it('gives no farthest / card points when everyone guesses exact', () => {
    const result = evaluateRound({
      roundNumber: 1,
      variant: 'blind',
      answerMode: 'digital',
      questionText: '',
      participantIds: ['a', 'b'],
      rawAnswersByPlayerId: { a: '42', b: '42,0' },
      cardTargetByPlayerId: { a: 'b', b: 'a' },
      solutionRaw: '42',
    });

    expect(result.exactPlayerIds).toEqual(['a', 'b']);
    expect(result.farthestPlayerIds).toEqual([]);
    expect(result.cardPointWinnerIds).toEqual([]);
    expect(result.perPlayer.a.totalRoundPoints).toBe(3);
    expect(result.perPlayer.b.totalRoundPoints).toBe(3);
  });

  it('supports manual fallback / cards_only mode with automatic card points', () => {
    const result = evaluateRound({
      roundNumber: 1,
      variant: 'blind',
      answerMode: 'cards_only',
      questionText: '',
      participantIds: ['a', 'b', 'c'],
      rawAnswersByPlayerId: {},
      cardTargetByPlayerId: { a: 'c', b: 'a', c: 'b' },
      solutionRaw: 'Paris',
      manualOverrides: {
        enabled: true,
        exactPlayerIds: [],
        closestPlayerIds: ['b'],
        farthestPlayerIds: ['c'],
      },
    });

    expect(result.scoringMode).toBe('manual');
    expect(result.perPlayer.a.totalRoundPoints).toBe(1); // card on c
    expect(result.perPlayer.b.totalRoundPoints).toBe(2); // closest
    expect(result.perPlayer.c.totalRoundPoints).toBe(0);
  });
});

describe('computeLeaderboard, computeAwards, checkGameEnd', () => {
  it('assigns shared competition ranks on ties (1, 2, 2, 4)', () => {
    const r1 = evaluateRound({
      roundNumber: 1,
      variant: 'blind',
      answerMode: 'digital',
      questionText: '',
      participantIds: ['a', 'b', 'c', 'd'],
      rawAnswersByPlayerId: { a: '10', b: '15', c: '15', d: '100' },
      cardTargetByPlayerId: { a: 'd', b: 'd', c: 'd', d: 'a' },
      solutionRaw: '10',
    });

    const board = computeLeaderboard(players, [r1]);
    // a=4, b=1, c=1, d=0 -> ranks 1, 2, 2, 4
    expect(board.map((e) => [e.playerId, e.totalPoints, e.rank])).toEqual([
      ['a', 4, 1],
      ['b', 1, 2],
      ['c', 1, 2],
      ['d', 0, 4],
    ]);

    const awards = computeAwards(board);
    expect(awards.some((a) => a.id === 'sharpshooter' && a.playerIds.includes('a'))).toBe(true);
    expect(awards.some((a) => a.id === 'card_magnet' && a.playerIds.includes('d'))).toBe(true);
  });

  it('evaluates all game end conditions', () => {
    const board = computeLeaderboard(players, []);
    expect(checkGameEnd({ type: 'free' }, board, 99, null).ended).toBe(false);
    expect(checkGameEnd({ type: 'rounds', target: 5 }, board, 5, null).ended).toBe(true);
    expect(checkGameEnd({ type: 'rounds', target: 5 }, board, 4, null).ended).toBe(false);
    expect(checkGameEnd({ type: 'duration', minutes: 10 }, board, 1, 1000, 1500).ended).toBe(true);
    expect(checkGameEnd({ type: 'duration', minutes: 10 }, board, 1, 2000, 1500).ended).toBe(false);
  });
});
