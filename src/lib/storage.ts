import type { SessionInfo } from '../../shared/types.ts';

const SESSION_KEY = 'arschkarte_session_v1';
const PROFILE_KEY = 'arschkarte_profile_v1';
const LOCAL_GAME_KEY = 'arschkarte_local_game_v1';

export interface SavedProfile {
  name: string;
  avatar: string;
}

export function loadSession(): SessionInfo | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SessionInfo;
    if (!parsed?.code || !parsed?.playerToken) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveSession(session: SessionInfo): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore
  }
}

export function loadProfile(): SavedProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return { name: '', avatar: '🦊' };
    const parsed = JSON.parse(raw) as SavedProfile;
    return {
      name: typeof parsed?.name === 'string' ? parsed.name : '',
      avatar: typeof parsed?.avatar === 'string' ? parsed.avatar : '🦊',
    };
  } catch {
    return { name: '', avatar: '🦊' };
  }
}

export function saveProfile(profile: SavedProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore
  }
}

export function loadLocalGameRaw<T>(): T | null {
  try {
    const raw = localStorage.getItem(LOCAL_GAME_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function saveLocalGameRaw<T>(data: T): void {
  try {
    localStorage.setItem(LOCAL_GAME_KEY, JSON.stringify(data));
  } catch {
    // Ignore
  }
}

export function clearLocalGameRaw(): void {
  try {
    localStorage.removeItem(LOCAL_GAME_KEY);
  } catch {
    // Ignore
  }
}
