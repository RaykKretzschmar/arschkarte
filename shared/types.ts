export type GameVariant = 'blind' | 'open';

export type AnswerMode = 'digital' | 'cards_only';

export type EndCondition =
  | { type: 'free' }
  | { type: 'points'; target: number }
  | { type: 'rounds'; target: number }
  | { type: 'duration'; minutes: number };

export type RoomPhase =
  | 'lobby'
  | 'collect_v1'
  | 'collect_answers_v2'
  | 'place_cards_v2'
  | 'evaluate'
  | 'round_result'
  | 'game_over';

export interface Player {
  id: string;
  name: string;
  avatar: string;
  color: string;
  isHost: boolean;
  isPlaying: boolean; // false when host acts purely as moderator
  connected: boolean;
  joinedAt: number;
  disconnectedAt: number | null;
}

export interface RoomSettings {
  variant: GameVariant;
  answerMode: AnswerMode;
  hostPlays: boolean;
  endCondition: EndCondition;
}

export interface RoundSubmission {
  rawAnswer: string | null;
  parsedNumeric: number | null;
  cardTargetPlayerId: string | null;
  isReady: boolean;
  submittedAt: number;
}

export interface ManualOverrides {
  enabled: boolean;
  exactPlayerIds: string[];
  closestPlayerIds: string[];
  farthestPlayerIds: string[];
}

export interface PlayerRoundScore {
  playerId: string;
  rawAnswer: string | null;
  parsedNumeric: number | null;
  distance: number | null;
  cardTargetPlayerId: string | null;
  isExact: boolean;
  isClosest: boolean;
  isFarthest: boolean;
  answerPoints: number;
  cardPoint: number;
  totalRoundPoints: number;
  cardsReceivedFrom: string[];
}

export interface RoundResult {
  roundNumber: number;
  variant: GameVariant;
  answerMode: AnswerMode;
  questionText: string;
  solutionRaw: string;
  solutionNumeric: number | null;
  scoringMode: 'auto_numeric' | 'manual';
  exactPlayerIds: string[];
  closestPlayerIds: string[];
  farthestPlayerIds: string[];
  cardPointWinnerIds: string[];
  perPlayer: Record<string, PlayerRoundScore>;
  completedAt: number;
}

export interface RoundState {
  roundNumber: number;
  questionText: string;
  participantIds: string[];
  submissions: Record<string, RoundSubmission>;
}

export interface LeaderboardEntry {
  playerId: string;
  name: string;
  avatar: string;
  color: string;
  rank: number;
  totalPoints: number;
  exactHits: number;
  closestHits: number;
  successfulCards: number;
  timesFarthest: number;
  cardsReceived: number;
  lastRoundDelta: number;
  roundsPlayed: number;
}

export interface GameAward {
  id: 'sharpshooter' | 'card_pro' | 'card_magnet';
  title: string;
  subtitle: string;
  emoji: string;
  playerIds: string[];
  valueLabel: string;
}

export interface SanitizedSubmission {
  hasAnswer: boolean;
  hasCard: boolean;
  isReady: boolean;
  rawAnswer?: string | null;
  parsedNumeric?: number | null;
  cardTargetPlayerId?: string | null;
}

export interface ClientRoomState {
  code: string;
  phase: RoomPhase;
  settings: RoomSettings;
  selfPlayerId: string;
  players: Player[];
  currentRound: {
    roundNumber: number;
    questionText: string;
    participantIds: string[];
    submissions: Record<string, SanitizedSubmission>;
  } | null;
  lastRoundResult: RoundResult | null;
  history: RoundResult[];
  leaderboard: LeaderboardEntry[];
  awards: GameAward[];
  gameStartedAt: number | null;
  endsAtTimestamp: number | null;
  endReason: string | null;
  serverTime: number;
}

export interface SessionInfo {
  code: string;
  playerId: string;
  playerToken: string;
  playerName: string;
  avatar: string;
}

export interface NetworkInfo {
  lanIp: string | null;
  lanOrigin: string;
  port: number;
}

export type AckResult<T = object> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

export interface ClientToServerEvents {
  'room:create': (
    payload: { name: string; avatar: string },
    ack: (res: AckResult<{ code: string; playerId: string; playerToken: string; state: ClientRoomState }>) => void,
  ) => void;
  'room:join': (
    payload: { code: string; name: string; avatar: string },
    ack: (res: AckResult<{ code: string; playerId: string; playerToken: string; state: ClientRoomState }>) => void,
  ) => void;
  'room:rejoin': (
    payload: { code: string; playerToken: string },
    ack: (res: AckResult<{ code: string; playerId: string; state: ClientRoomState }>) => void,
  ) => void;
  'room:sync': (ack?: (res: AckResult<{ state: ClientRoomState }>) => void) => void;
  'room:leave': (ack?: (res: AckResult) => void) => void;
  'room:updateSettings': (
    payload: Partial<RoomSettings>,
    ack?: (res: AckResult) => void,
  ) => void;
  'room:removePlayer': (
    payload: { targetPlayerId: string },
    ack?: (res: AckResult) => void,
  ) => void;
  'room:transferHost': (
    payload: { targetPlayerId: string },
    ack?: (res: AckResult) => void,
  ) => void;
  'room:claimHost': (ack?: (res: AckResult) => void) => void;
  'game:start': (ack?: (res: AckResult) => void) => void;
  'game:setQuestion': (payload: { text: string }, ack?: (res: AckResult) => void) => void;
  'round:submitAnswer': (payload: { rawAnswer: string }, ack?: (res: AckResult) => void) => void;
  'round:placeCard': (payload: { targetPlayerId: string }, ack?: (res: AckResult) => void) => void;
  'round:setReady': (payload: { ready: boolean }, ack?: (res: AckResult) => void) => void;
  'round:advance': (ack?: (res: AckResult) => void) => void;
  'round:commitEvaluation': (
    payload: { solutionRaw: string; manualOverrides?: ManualOverrides },
    ack?: (res: AckResult) => void,
  ) => void;
  'round:reopenEvaluation': (ack?: (res: AckResult) => void) => void;
  'game:nextRound': (ack?: (res: AckResult) => void) => void;
  'game:end': (ack?: (res: AckResult) => void) => void;
  'game:restart': (ack?: (res: AckResult) => void) => void;
}

export interface ServerToClientEvents {
  'room:state': (state: ClientRoomState) => void;
  'room:kicked': (payload: { reason: string }) => void;
  'room:toast': (payload: { message: string; tone?: 'info' | 'success' | 'warning' }) => void;
}
