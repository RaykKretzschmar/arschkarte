import { useEffect, useState } from 'react';
import { BookOpen, LogIn, Plus, RotateCcw, Smartphone, Users } from 'lucide-react';
import { PLAYER_AVATARS, normalizeRoomCode } from '../../shared/validation.ts';
import type { SessionInfo } from '../../shared/types.ts';
import { ArschkarteLogo } from '../components/ArschkarteLogo.tsx';
import { loadProfile, saveProfile } from '../lib/storage.ts';

interface HomeViewProps {
  initialJoinCode: string | null;
  savedSession: SessionInfo | null;
  errorMessage: string | null;
  busy: boolean;
  onCreateRoom: (name: string, avatar: string) => void;
  onJoinRoom: (code: string, name: string, avatar: string) => void;
  onRejoinSaved: () => void;
  onDismissSaved: () => void;
  onStartLocal: () => void;
  onOpenRules: () => void;
}

export function HomeView({
  initialJoinCode,
  savedSession,
  errorMessage,
  busy,
  onCreateRoom,
  onJoinRoom,
  onRejoinSaved,
  onDismissSaved,
  onStartLocal,
  onOpenRules,
}: HomeViewProps) {
  const initialProfile = loadProfile();
  const [mode, setMode] = useState<'menu' | 'create' | 'join'>(
    initialJoinCode ? 'join' : 'menu',
  );
  const [name, setName] = useState(initialProfile.name);
  const [avatar, setAvatar] = useState(initialProfile.avatar || '🦊');
  const [roomCode, setRoomCode] = useState(initialJoinCode ?? '');

  useEffect(() => {
    if (initialJoinCode) {
      setRoomCode(normalizeRoomCode(initialJoinCode));
      setMode('join');
    }
  }, [initialJoinCode]);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    saveProfile({ name: name.trim(), avatar });
    onCreateRoom(name.trim(), avatar);
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedCode = normalizeRoomCode(roomCode);
    if (!cleanedCode || !name.trim()) return;
    saveProfile({ name: name.trim(), avatar });
    onJoinRoom(cleanedCode, name.trim(), avatar);
  };

  return (
    <div className="ak-tabletop flex flex-col">
      <main className="ak-safe-top ak-safe-bottom mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-6">
        <div className="mb-7">
          <ArschkarteLogo />
        </div>

        {/* Rejoin banner */}
        {savedSession && mode === 'menu' && (
          <div className="ak-paper-soft animate-fade-up mb-4 flex items-center gap-3 rounded-2xl p-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#dca032]/25 text-xl">
              {savedSession.avatar}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold uppercase tracking-wider text-[#5f5b52]">
                Laufendes Spiel gefunden
              </div>
              <div className="truncate text-sm font-extrabold text-[#22252a]">
                Raum {savedSession.code} · {savedSession.playerName}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={onRejoinSaved}
                disabled={busy}
                className="ak-btn-green flex min-h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-extrabold"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Zurück
              </button>
              <button
                type="button"
                onClick={onDismissSaved}
                className="min-h-9 rounded-lg border border-[#d7c6a3] bg-white px-2 text-xs font-bold text-[#6d675b]"
                aria-label="Verwerfen"
              >
                ×
              </button>
            </div>
          </div>
        )}

        {errorMessage && (
          <div className="mb-4 rounded-xl border-2 border-[#b7281c] bg-[#fdebe9] px-3.5 py-2.5 text-sm font-bold text-[#8c1d13]">
            {errorMessage}
          </div>
        )}

        {mode === 'menu' && (
          <div className="ak-paper animate-fade-up space-y-3 rounded-3xl p-5">
            <p className="mb-1 text-center text-sm font-semibold text-[#5f5b52]">
              Wie möchtet ihr heute spielen?
            </p>

            <button
              type="button"
              onClick={() => setMode('create')}
              className="ak-btn-primary flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 text-left"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/20">
                <Plus className="h-5 w-5" />
              </span>
              <span className="flex-1">
                <span className="block text-base font-extrabold leading-tight">
                  Neuen Raum erstellen
                </span>
                <span className="block text-xs opacity-90">
                  Jedes Handy per QR-Code verbinden
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMode('join')}
              className="ak-btn-green flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 text-left"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/20">
                <LogIn className="h-5 w-5" />
              </span>
              <span className="flex-1">
                <span className="block text-base font-extrabold leading-tight">
                  Raum beitreten
                </span>
                <span className="block text-xs opacity-90">
                  Mit 4-stelligem Raumcode einsteigen
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={onStartLocal}
              className="flex min-h-14 w-full items-center gap-3 rounded-2xl border-2 border-[#d7c6a3] bg-white px-4 py-3 text-left text-[#22252a] shadow-sm active:scale-[0.99]"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ede1c7] text-[#2c4c52]">
                <Smartphone className="h-5 w-5" />
              </span>
              <span className="flex-1">
                <span className="block text-base font-extrabold leading-tight">
                  Auf einem Gerät spielen
                </span>
                <span className="block text-xs text-[#5f5b52]">
                  Handy herumreichen oder Spielleiter-Ansicht
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenRules}
              className="mt-1 flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl text-sm font-bold text-[#2c4c52] hover:bg-[#ede1c7]/60"
            >
              <BookOpen className="h-4 w-4" />
              Spielregeln anzeigen
            </button>
          </div>
        )}

        {(mode === 'create' || mode === 'join') && (
          <form
            onSubmit={mode === 'create' ? handleCreateSubmit : handleJoinSubmit}
            className="ak-paper animate-fade-up space-y-4 rounded-3xl p-5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-[#2c4c52]" />
                <h2 className="ak-display-font text-xl font-black text-[#22252a]">
                  {mode === 'create' ? 'Raum erstellen' : 'Raum beitreten'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setMode('menu')}
                className="text-xs font-bold text-[#5f5b52] underline"
              >
                Zurück
              </button>
            </div>

            {mode === 'join' && (
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#5f5b52]">
                  Raumcode
                </label>
                <input
                  type="text"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={6}
                  value={roomCode}
                  onChange={(e) => setRoomCode(normalizeRoomCode(e.target.value))}
                  placeholder="ABCD"
                  required
                  className="ak-display-font w-full rounded-xl border-2 border-[#d7c6a3] bg-white px-4 py-3 text-center text-2xl font-black tracking-[0.28em] text-[#22252a] outline-none focus:border-[#467855]"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#5f5b52]">
                Dein Name
              </label>
              <input
                type="text"
                maxLength={20}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="z. B. Anna"
                required
                className="w-full rounded-xl border-2 border-[#d7c6a3] bg-white px-4 py-3 text-base font-bold text-[#22252a] outline-none focus:border-[#467855]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#5f5b52]">
                Wähle deinen Avatar
              </label>
              <div className="grid grid-cols-6 gap-2">
                {PLAYER_AVATARS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setAvatar(item)}
                    className={`flex h-11 items-center justify-center rounded-xl border-2 text-2xl transition ${
                      avatar === item
                        ? 'scale-105 border-[#dc382a] bg-[#fdebe9] shadow'
                        : 'border-[#d7c6a3] bg-white'
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={busy || !name.trim() || (mode === 'join' && roomCode.length < 3)}
              className={`${
                mode === 'create' ? 'ak-btn-primary' : 'ak-btn-green'
              } flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl px-4 text-base font-extrabold disabled:opacity-50`}
            >
              {busy
                ? 'Verbinde…'
                : mode === 'create'
                  ? 'Raum öffnen'
                  : 'Jetzt beitreten'}
            </button>
          </form>
        )}

        <p className="mt-5 text-center text-xs font-medium text-[#f7f0e1]/75">
          Läuft im Browser auf iOS &amp; Android · Tipp: „Zum Home-Bildschirm“ für App-Feeling
        </p>
      </main>
    </div>
  );
}
