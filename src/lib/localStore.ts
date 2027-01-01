import { parseGermanNumber } from '../../shared/numberParser.js';
import {
  checkGameEnd,
  computeAwards,
  computeLeaderboard,
  evaluateRound,
} from '../../shared/scoring.js';
import type {
  GameAward,
  LeaderboardEntry,
  ManualOverrides,
  Player,
  RoomPhase,
  RoomSettings,
  RoundResult,
} from '../../shared/types.js';
import {
  canPlaceCardOnTarget,
  normalizePlayerName,
  pickPlayerColor,
  pickUnusedAvatar,
  sanitizeEndCondition,
} from '../../shared/validation.js';

export type LocalInputMode = 'pass_and_play' | 'moderator';

export interface LocalSubmission {
  rawAnswer: string | null;
  parsedNumeric: number | null;
  cardTargetPlayerId: string | null;
  done: boolean;
}

export interface LocalGameState {
  phase: RoomPhase;
  inputMode: LocalInputMode;
  settings: RoomSettings;
  players: Player[];
  currentRound: {
    roundNumber: number;
    questionText: string;
    submissions: Record<string, LocalSubmission>;
    activePlayerIndex: number;
    curtainOpen: boolean;
  } | null;
  history: RoundResult[];
  gameStartedAt: number | null;
  endsAtTimestamp: number | null;
  endReason: string | null;
}

export function createInitialLocalGameState(): LocalGameState {
  return {
    phase: 'lobby',
    inputMode: 'pass_and_play',
    settings: {
      variant: 'blind',
      answerMode: 'digital',
      hostPlays: true,
      endCondition: { type: 'free' },
    },
    players: [
      {
        id: 'local-1',
        name: 'Spieler 1',
        avatar: '🦊',
        color: pickPlayerColor(0),
        isHost: true,
        isPlaying: true,
        connected: true,
        joinedAt: Date.now(),
        disconnectedAt: null,
      },
      {
        id: 'local-2',
        name: 'Spieler 2',
        avatar: '🐙',
        color: pickPlayerColor(1),
        isHost: false,
        isPlaying: true,
        connected: true,
        joinedAt: Date.now(),
        disconnectedAt: null,
      },
    ],
    currentRound: null,
    history: [],
    gameStartedAt: null,
    endsAtTimestamp: null,
    endReason: null,
  };
}

export function localAddPlayer(state: LocalGameState, rawName: string, avatar?: string): LocalGameState {
  if (state.players.length >= 12) return state;
  const name = normalizePlayerName(rawName) || `Spieler ${state.players.length + 1}`;
  const used = new Set(state.players.map((p) => p.avatar));
  const id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const next: Player = {
    id,
    name,
    avatar: avatar?.trim() || pickUnusedAvatar(used),
    color: pickPlayerColor(state.players.length),
    isHost: false,
    isPlaying: true,
    connected: true,
    joinedAt: Date.now(),
    disconnectedAt: null,
  };
  return { ...state, players: [...state.players, next] };
}

export function localRemovePlayer(state: LocalGameState, playerId: string): LocalGameState {
  if (state.players.length <= 2) return state;
  const remaining = state.players.filter((p) => p.id !== playerId);
  if (!remaining.some((p) => p.isHost) && remaining.length > 0) {
    remaining[0] = { ...remaining[0], isHost: true };
  }
  return { ...state, players: remaining };
}

export function localRenamePlayer(state: LocalGameState, playerId: string, rawName: string): LocalGameState {
  const name = rawName.slice(0, 20);
  return {
    ...state,
    players: state.players.map((p) => (p.id === playerId ? { ...p, name } : p)),
  };
}

export function localSetPlayerAvatar(state: LocalGameState, playerId: string, avatar: string): LocalGameState {
  return {
    ...state,
    players: state.players.map((p) => (p.id === playerId ? { ...p, avatar } : p)),
  };
}

function emptySubmissions(players: Player[]): Record<string, LocalSubmission> {
  const map: Record<string, LocalSubmission> = {};
  for (const p of players) {
    map[p.id] = {
      rawAnswer: null,
      parsedNumeric: null,
      cardTargetPlayerId: null,
      done: false,
    };
  }
  return map;
}

function initialRoundPhase(settings: RoomSettings): RoomPhase {
  if (settings.variant === 'blind') return 'collect_v1';
  return settings.answerMode === 'digital' ? 'collect_answers_v2' : 'place_cards_v2';
}

export function localStartGame(state: LocalGameState): LocalGameState {
  const cleanedPlayers = state.players.map((p, idx) => ({
    ...p,
    name: normalizePlayerName(p.name) || `Spieler ${idx + 1}`,
    isPlaying: true,
  }));
  const now = Date.now();
  const settings: RoomSettings = {
    ...state.settings,
    endCondition: sanitizeEndCondition(state.settings.endCondition),
  };
  return {
    ...state,
    phase: initialRoundPhase(settings),
    settings,
    players: cleanedPlayers,
    history: [],
    gameStartedAt: now,
    endsAtTimestamp:
      settings.endCondition.type === 'duration'
        ? now + settings.endCondition.minutes * 60 * 1000
        : null,
    endReason: null,
    currentRound: {
      roundNumber: 1,
      questionText: '',
      submissions: emptySubmissions(cleanedPlayers),
      activePlayerIndex: 0,
      curtainOpen: false,
    },
  };
}

export function localSetQuestion(state: LocalGameState, text: string): LocalGameState {
  if (!state.currentRound) return state;
  return {
    ...state,
    currentRound: {
      ...state.currentRound,
      questionText: text.slice(0, 220),
    },
  };
}

export function localSetAnswer(state: LocalGameState, playerId: string, rawAnswer: string): LocalGameState {
  if (!state.currentRound) return state;
  const trimmed = rawAnswer.slice(0, 100);
  const existing = state.currentRound.submissions[playerId] ?? {
    rawAnswer: null,
    parsedNumeric: null,
    cardTargetPlayerId: null,
    done: false,
  };
  return {
    ...state,
    currentRound: {
      ...state.currentRound,
      submissions: {
        ...state.currentRound.submissions,
        [playerId]: {
          ...existing,
          rawAnswer: trimmed.trim().length > 0 ? trimmed : null,
          parsedNumeric: trimmed.trim().length > 0 ? parseGermanNumber(trimmed) : null,
        },
      },
    },
  };
}

export function localPlaceCard(
  state: LocalGameState,
  fromPlayerId: string,
  targetPlayerId: string,
): LocalGameState {
  if (!state.currentRound) return state;
  if (!canPlaceCardOnTarget(state.settings.variant, fromPlayerId, targetPlayerId)) {
    return state;
  }
  const existing = state.currentRound.submissions[fromPlayerId] ?? {
    rawAnswer: null,
    parsedNumeric: null,
    cardTargetPlayerId: null,
    done: false,
  };
  return {
    ...state,
    currentRound: {
      ...state.currentRound,
      submissions: {
        ...state.currentRound.submissions,
        [fromPlayerId]: {
          ...existing,
          cardTargetPlayerId: targetPlayerId,
        },
      },
    },
  };
}

export function localOpenCurtain(state: LocalGameState): LocalGameState {
  if (!state.currentRound) return state;
  return {
    ...state,
    currentRound: {
      ...state.currentRound,
      curtainOpen: true,
    },
  };
}

export function localConfirmActivePlayer(state: LocalGameState): LocalGameState {
  if (!state.currentRound) return state;
  const activePlayer = state.players[state.currentRound.activePlayerIndex];
  if (!activePlayer) return state;

  const updatedSubs = {
    ...state.currentRound.submissions,
    [activePlayer.id]: {
      ...state.currentRound.submissions[activePlayer.id],
      done: true,
    },
  };

  const nextIdx = state.currentRound.activePlayerIndex + 1;
  if (nextIdx < state.players.length) {
    return {
      ...state,
      currentRound: {
        ...state.currentRound,
        submissions: updatedSubs,
        activePlayerIndex: nextIdx,
        curtainOpen: false,
      },
    };
  }

  // Everyone completed this step -> transition phase
  if (state.phase === 'collect_answers_v2') {
    const resetSubs: Record<string, LocalSubmission> = {};
    for (const p of state.players) {
      resetSubs[p.id] = { ...updatedSubs[p.id], done: false };
    }
    return {
      ...state,
      phase: 'place_cards_v2',
      currentRound: {
        ...state.currentRound,
        submissions: resetSubs,
        activePlayerIndex: 0,
        curtainOpen: false,
      },
    };
  }

  return {
    ...state,
    phase: 'evaluate',
    currentRound: {
      ...state.currentRound,
      submissions: updatedSubs,
      activePlayerIndex: 0,
      curtainOpen: false,
    },
  };
}

export function localAdvancePhase(state: LocalGameState): LocalGameState {
  if (!state.currentRound) return state;
  if (state.phase === 'collect_answers_v2') {
    return {
      ...state,
      phase: 'place_cards_v2',
      currentRound: {
        ...state.currentRound,
        activePlayerIndex: 0,
        curtainOpen: false,
      },
    };
  }
  return {
    ...state,
    phase: 'evaluate',
    currentRound: {
      ...state.currentRound,
      activePlayerIndex: 0,
      curtainOpen: false,
    },
  };
}

export function localCommitEvaluation(
  state: LocalGameState,
  solutionRaw: string,
  manualOverrides?: ManualOverrides,
): LocalGameState {
  if (!state.currentRound) return state;
  const rawAnswersByPlayerId: Record<string, string | null> = {};
  const cardTargetByPlayerId: Record<string, string | null> = {};
  for (const p of state.players) {
    rawAnswersByPlayerId[p.id] = state.currentRound.submissions[p.id]?.rawAnswer ?? null;
    cardTargetByPlayerId[p.id] = state.currentRound.submissions[p.id]?.cardTargetPlayerId ?? null;
  }

  const result = evaluateRound({
    roundNumber: state.currentRound.roundNumber,
    variant: state.settings.variant,
    answerMode: state.settings.answerMode,
    questionText: state.currentRound.questionText,
    participantIds: state.players.map((p) => p.id),
    rawAnswersByPlayerId,
    cardTargetByPlayerId,
    solutionRaw,
    manualOverrides: manualOverrides ?? null,
    completedAt: Date.now(),
  });

  return {
    ...state,
    phase: 'round_result',
    history: [...state.history, result],
  };
}

export function localReopenEvaluation(state: LocalGameState): LocalGameState {
  if (state.phase !== 'round_result' || state.history.length === 0) return state;
  return {
    ...state,
    phase: 'evaluate',
    history: state.history.slice(0, -1),
  };
}

export function localNextRound(state: LocalGameState): LocalGameState {
  const leaderboard = computeLeaderboard(state.players, state.history);
  const endCheck = checkGameEnd(
    state.settings.endCondition,
    leaderboard,
    state.history.length,
    state.endsAtTimestamp,
  );
  if (endCheck.ended) {
    return {
      ...state,
      phase: 'game_over',
      endReason: endCheck.reason,
    };
  }
  return {
    ...state,
    phase: initialRoundPhase(state.settings),
    currentRound: {
      roundNumber: state.history.length + 1,
      questionText: '',
      submissions: emptySubmissions(state.players),
      activePlayerIndex: 0,
      curtainOpen: false,
    },
  };
}

export function localEndGame(state: LocalGameState): LocalGameState {
  return {
    ...state,
    phase: 'game_over',
    endReason: 'Spiel beendet',
  };
}

export function localRestartGame(state: LocalGameState): LocalGameState {
  return {
    ...state,
    phase: 'lobby',
    currentRound: null,
    history: [],
    gameStartedAt: null,
    endsAtTimestamp: null,
    endReason: null,
  };
}

export function localDerivedStats(state: LocalGameState): {
  leaderboard: LeaderboardEntry[];
  awards: GameAward[];
} {
  const leaderboard = computeLeaderboard(state.players, state.history);
  const awards = state.phase === 'game_over' ? computeAwards(leaderboard) : [];
  return { leaderboard, awards };
}
