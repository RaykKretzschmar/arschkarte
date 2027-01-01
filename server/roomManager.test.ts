import { describe, expect, it } from 'vitest';
import { RoomManager } from './roomManager.js';

describe('RoomManager', () => {
  it('runs a full Variant 1 round with secret sanitization and blocks self-cards', () => {
    const mgr = new RoomManager();
    const host = mgr.createRoom('Anna', '🦊', 'sock-a');
    expect(host.ok).toBe(true);
    if (!host.ok) return;

    const p2 = mgr.joinRoom(host.code, 'Ben', '🐙', 'sock-b');
    const p3 = mgr.joinRoom(host.code, 'Clara', '🦉', 'sock-c');
    expect(p2.ok && p3.ok).toBe(true);
    if (!p2.ok || !p3.ok) return;

    expect(mgr.startGame(host.code, host.playerId).ok).toBe(true);

    // Self-card blocked in Variant 1
    const selfCard = mgr.placeCard(host.code, host.playerId, host.playerId);
    expect(selfCard.ok).toBe(false);

    mgr.submitAnswer(host.code, host.playerId, '10');
    mgr.placeCard(host.code, host.playerId, p3.playerId);

    // Sanitization check: Ben must NOT see Anna's answer or card target during collect_v1
    const benView = mgr.getSanitizedStateForPlayer(host.code, p2.playerId);
    expect(benView?.currentRound?.submissions[host.playerId].hasAnswer).toBe(true);
    expect(benView?.currentRound?.submissions[host.playerId].rawAnswer).toBeUndefined();
    expect(benView?.currentRound?.submissions[host.playerId].cardTargetPlayerId).toBeUndefined();

    // Anna sees her own answer and card
    const annaView = mgr.getSanitizedStateForPlayer(host.code, host.playerId);
    expect(annaView?.currentRound?.submissions[host.playerId].rawAnswer).toBe('10');
    expect(annaView?.currentRound?.submissions[host.playerId].cardTargetPlayerId).toBe(p3.playerId);

    mgr.submitAnswer(host.code, p2.playerId, '12');
    mgr.placeCard(host.code, p2.playerId, p3.playerId);
    mgr.submitAnswer(host.code, p3.playerId, '99');
    mgr.placeCard(host.code, p3.playerId, host.playerId);

    // Ready flags auto-advance to evaluate
    mgr.setPlayerReady(host.code, host.playerId, true);
    mgr.setPlayerReady(host.code, p2.playerId, true);
    const last = mgr.setPlayerReady(host.code, p3.playerId, true);
    expect(last.ok && last.autoAdvanced).toBe(true);

    const evalView = mgr.getSanitizedStateForPlayer(host.code, p2.playerId);
    expect(evalView?.phase).toBe('evaluate');
    expect(evalView?.currentRound?.submissions[host.playerId].rawAnswer).toBe('10');

    const commit = mgr.commitEvaluation(host.code, host.playerId, { solutionRaw: '10' });
    expect(commit.ok).toBe(true);
    const resultView = mgr.getSanitizedStateForPlayer(host.code, host.playerId);
    expect(resultView?.phase).toBe('round_result');
    expect(resultView?.leaderboard[0].playerId).toBe(host.playerId);
    expect(resultView?.leaderboard[0].totalPoints).toBe(4);

    // Reopen evaluation rolls back score cleanly
    expect(mgr.reopenEvaluation(host.code, host.playerId).ok).toBe(true);
    const reopened = mgr.getSanitizedStateForPlayer(host.code, host.playerId);
    expect(reopened?.phase).toBe('evaluate');
    expect(reopened?.history).toHaveLength(0);
    expect(reopened?.leaderboard[0].totalPoints).toBe(0);
  });

  it('supports Variant 2 open answers with hidden cards and allows self-cards', () => {
    const mgr = new RoomManager();
    const host = mgr.createRoom('Anna', '🦊', 'sock-a');
    if (!host.ok) return;
    const p2 = mgr.joinRoom(host.code, 'Ben', '🐙', 'sock-b');
    if (!p2.ok) return;

    mgr.updateSettings(host.code, host.playerId, { variant: 'open', answerMode: 'digital' });
    mgr.startGame(host.code, host.playerId);

    mgr.submitAnswer(host.code, host.playerId, '5');
    mgr.submitAnswer(host.code, p2.playerId, '500');
    mgr.setPlayerReady(host.code, host.playerId, true);
    mgr.setPlayerReady(host.code, p2.playerId, true);

    // Answers now revealed, cards still hidden
    const step2 = mgr.getSanitizedStateForPlayer(host.code, host.playerId);
    expect(step2?.phase).toBe('place_cards_v2');
    expect(step2?.currentRound?.submissions[p2.playerId].rawAnswer).toBe('500');

    // Self-card allowed in Variant 2
    expect(mgr.placeCard(host.code, p2.playerId, p2.playerId).ok).toBe(true);
    const annaView = mgr.getSanitizedStateForPlayer(host.code, host.playerId);
    expect(annaView?.currentRound?.submissions[p2.playerId].cardTargetPlayerId).toBeUndefined();
  });

  it('reconnects player by token and respects hostPlays: false', () => {
    const mgr = new RoomManager();
    const host = mgr.createRoom('Host', '🦊', 'sock-h');
    if (!host.ok) return;
    const p2 = mgr.joinRoom(host.code, 'Ben', '🐙', 'sock-b');
    const p3 = mgr.joinRoom(host.code, 'Clara', '🦉', 'sock-c');
    if (!p2.ok || !p3.ok) return;

    mgr.updateSettings(host.code, host.playerId, { hostPlays: false });
    expect(mgr.startGame(host.code, host.playerId).ok).toBe(true);
    const state = mgr.getSanitizedStateForPlayer(host.code, host.playerId);
    expect(state?.currentRound?.participantIds).not.toContain(host.playerId);
    expect(state?.currentRound?.participantIds).toHaveLength(2);

    // Disconnect and rejoin with token
    mgr.disconnectSocket('sock-b');
    const offState = mgr.getSanitizedStateForPlayer(host.code, host.playerId);
    expect(offState?.players.find((p) => p.id === p2.playerId)?.connected).toBe(false);

    const back = mgr.rejoinRoom(host.code, p2.playerToken, 'sock-b2');
    expect(back.ok).toBe(true);
    const onState = mgr.getSanitizedStateForPlayer(host.code, host.playerId);
    expect(onState?.players.find((p) => p.id === p2.playerId)?.connected).toBe(true);
  });
});
