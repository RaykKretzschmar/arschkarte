import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Share2, X, Wifi } from 'lucide-react';
import type { NetworkInfo } from '../../shared/types.ts';

interface QRInviteModalProps {
  code: string;
  open: boolean;
  onClose: () => void;
}

export function useJoinUrl(code: string | null) {
  const [joinUrl, setJoinUrl] = useState<string>('');
  const [isLan, setIsLan] = useState(false);

  useEffect(() => {
    if (!code) return;
    let active = true;
    const fallbackOrigin = window.location.origin;
    const fallbackUrl = `${fallbackOrigin}/?room=${encodeURIComponent(code)}`;
    setJoinUrl(fallbackUrl);

    const port = window.location.port || (window.location.protocol === 'https:' ? '443' : '80');
    fetch(`/api/network-info?port=${encodeURIComponent(port)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((info: NetworkInfo | null) => {
        if (!active || !info?.lanOrigin) return;
        const url = `${info.lanOrigin}/?room=${encodeURIComponent(code)}`;
        setJoinUrl(url);
        setIsLan(Boolean(info.lanIp && info.lanOrigin !== fallbackOrigin));
      })
      .catch(() => {
        // Keep fallback origin
      });

    return () => {
      active = false;
    };
  }, [code]);

  return { joinUrl, isLan };
}

export function QRInviteModal({ code, open, onClose }: QRInviteModalProps) {
  const { joinUrl, isLan } = useJoinUrl(open ? code : null);
  const [qrSvg, setQrSvg] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || !joinUrl) return;
    let cancelled = false;
    QRCode.toString(joinUrl, {
      type: 'svg',
      margin: 1,
      width: 240,
      color: { dark: '#22252a', light: '#ffffff' },
    })
      .then((svg) => {
        if (!cancelled) setQrSvg(svg);
      })
      .catch(() => {
        if (!cancelled) setQrSvg('');
      });
    return () => {
      cancelled = true;
    };
  }, [open, joinUrl]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored
    }
  };

  const handleShare = async () => {
    if (!navigator.share) return handleCopy();
    try {
      await navigator.share({
        title: `Arschkarte – Raum ${code}`,
        text: `Tritt meinem Arschkarte-Raum ${code} bei:`,
        url: joinUrl,
      });
    } catch {
      // User cancelled
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="ak-paper animate-fade-up w-full max-w-sm rounded-2xl p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-extrabold text-[#22252a]">Mitspieler einladen</h2>
            <p className="text-xs text-[#5f5b52]">QR-Code mit der Handykamera scannen</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#d7c6a3] bg-[#ede1c7] text-[#22252a]"
            aria-label="Schließen"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-4 flex flex-col items-center rounded-xl border border-[#d7c6a3] bg-white p-4">
          {qrSvg ? (
            <div
              className="h-52 w-52 [&>svg]:h-full [&>svg]:w-full"
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
          ) : (
            <div className="flex h-52 w-52 items-center justify-center text-sm text-[#5f5b52]">
              QR-Code wird erstellt…
            </div>
          )}
          <div className="mt-3 flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#5f5b52]">
              Raumcode
            </span>
            <span className="ak-display-font rounded-lg bg-[#2c4c52] px-3 py-1 text-xl font-black tracking-[0.22em] text-[#f7f0e1]">
              {code}
            </span>
          </div>
          {isLan && (
            <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-[#e6f2ea] px-2.5 py-0.5 text-[11px] font-medium text-[#2b4f36]">
              <Wifi className="h-3 w-3" /> WLAN-Adresse automatisch erkannt
            </p>
          )}
        </div>

        <div className="mb-3 truncate rounded-lg border border-[#d7c6a3] bg-[#ede1c7]/70 px-3 py-2 text-center text-xs font-mono text-[#3a3630]">
          {joinUrl}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleCopy}
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border-2 border-[#d7c6a3] bg-white px-3 text-sm font-bold text-[#22252a]"
          >
            {copied ? <Check className="h-4 w-4 text-[#467855]" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Kopiert!' : 'Link kopieren'}
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="ak-btn-green flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-bold"
          >
            <Share2 className="h-4 w-4" />
            Teilen
          </button>
        </div>
      </div>
    </div>
  );
}
