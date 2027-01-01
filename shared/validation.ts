import type { EndCondition, GameVariant } from './types.js';

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export const PLAYER_AVATARS = [
  '🦊',
  '🐙',
  '🦉',
  '🐸',
  '🦁',
  '🐝',
  '🦄',
  '🦖',
  '🐻',
  '🐧',
  '🌵',
  '🃏',
] as const;

export const PLAYER_COLORS = [
  '#C84B31',
  '#3A6B7C',
  '#467855',
  '#B87A1D',
  '#7A4B8A',
  '#2E7D6F',
  '#B44C63',
  '#4B64A6',
  '#7B6D38',
  '#5A5D66',
  '#A65336',
  '#2D6A4F',
] as const;

export function generateRoomCode(length = 4): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export function normalizePlayerName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, 20);
}

export function canPlaceCardOnTarget(
  variant: GameVariant,
  fromPlayerId: string,
  targetPlayerId: string,
): boolean {
  if (variant === 'blind') {
    return fromPlayerId !== targetPlayerId;
  }
  return true;
}

export function sanitizeEndCondition(input: EndCondition | undefined): EndCondition {
  if (!input) return { type: 'free' };
  if (input.type === 'points') {
    const target = Math.max(5, Math.min(100, Math.round(Number(input.target) || 15)));
    return { type: 'points', target };
  }
  if (input.type === 'rounds') {
    const target = Math.max(1, Math.min(50, Math.round(Number(input.target) || 10)));
    return { type: 'rounds', target };
  }
  if (input.type === 'duration') {
    const minutes = Math.max(5, Math.min(180, Math.round(Number(input.minutes) || 30)));
    return { type: 'duration', minutes };
  }
  return { type: 'free' };
}

export function pickPlayerColor(index: number): string {
  return PLAYER_COLORS[Math.abs(index) % PLAYER_COLORS.length];
}

export function pickUnusedAvatar(used: Set<string>): string {
  for (const avatar of PLAYER_AVATARS) {
    if (!used.has(avatar)) return avatar;
  }
  return PLAYER_AVATARS[used.size % PLAYER_AVATARS.length];
}
