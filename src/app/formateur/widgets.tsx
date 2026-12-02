"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { IconPause, IconPlay } from "@/components/Icons";
import { formatClock } from "@/lib/client";

/** Anneau de progression SVG */
export function Ring({
  value,
  size = 120,
  stroke = 12,
  color = "var(--color-brand-500)",
  track = "var(--color-line)",
  children,
}: {
  value: number; // 0..1
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.max(0, Math.min(1, value)))}
          style={{ transition: "stroke-dashoffset .5s" }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}

/** Donut à trois segments : compris / à revoir / perdu */
export function MeteoDonut({ compris, aRevoir, perdu, size = 130 }: { compris: number; aRevoir: number; perdu: number; size?: number }) {
  const stroke = 16;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const segs = [
    { v: compris, color: "var(--color-ok)" },
    { v: aRevoir, color: "var(--color-warn)" },
    { v: perdu, color: "var(--color-bad)" },
  ];
  let offset = 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" role="img" aria-label={`${compris} % compris`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-line)" strokeWidth={stroke} />
        {segs.map((s, i) => {
          const len = (c * s.v) / 100;
          const el = (
            <circle
              key={i}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={s.color}
              strokeWidth={stroke}
              strokeDasharray={`${len} ${c - len}`}
              strokeDashoffset={-offset}
            />
          );
          offset += len;
          return el;
        })}
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-2xl font-semibold">{compris} %</div>
    </div>
  );
}

/**
 * Minuteur du formateur. Il ne concerne que l'écran du formateur :
 * son état est gardé dans ce navigateur (par session).
 */
export function SessionTimer({ sessionId, defaultMinutes }: { sessionId: string; defaultMinutes: number }) {
  const key = `formalive:timer:${sessionId}`;
  type T = { duration: number; remaining: number; startedAt: number | null };
  const [t, setT] = useState<T>(() => {
    const fresh = { duration: defaultMinutes * 60, remaining: defaultMinutes * 60, startedAt: null };
    if (typeof window === "undefined") return fresh;
    try {
      return JSON.parse(localStorage.getItem(key) ?? "") as T;
    } catch {
      return fresh;
    }
  });
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(t));
    } catch {
      /* stockage indisponible */
    }
  }, [key, t]);

  useEffect(() => {
    if (!t.startedAt) return;
    const i = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(i);
  }, [t.startedAt]);

  const remaining = t.startedAt ? Math.max(0, t.remaining - Math.max(0, Math.floor((now - t.startedAt) / 1000))) : t.remaining;
  const running = Boolean(t.startedAt) && remaining > 0;

  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <p className={`font-mono text-5xl font-semibold tracking-tight ${remaining === 0 ? "text-bad" : ""}`}>
          {formatClock(remaining)}
        </p>
        <div className="mt-2 flex gap-3 text-sm text-muted">
          <button
            className="hover:text-ink"
            onClick={() => setT({ duration: t.duration, remaining: t.duration, startedAt: null })}
          >
            Réinitialiser
          </button>
          <button
            className="hover:text-ink"
            onClick={() => {
              const m = Number(prompt("Durée du minuteur (minutes)", String(Math.round(t.duration / 60))));
              if (Number.isFinite(m) && m > 0) setT({ duration: m * 60, remaining: m * 60, startedAt: null });
            }}
          >
            Durée…
          </button>
        </div>
      </div>
      <Ring value={t.duration ? remaining / t.duration : 0} size={104} stroke={10}>
        <button
          className="flex h-16 w-16 items-center justify-center rounded-full text-brand-600 hover:bg-brand-50"
          aria-label={running ? "Mettre en pause" : "Démarrer le minuteur"}
          onClick={() =>
            setT(running ? { ...t, remaining, startedAt: null } : remaining > 0 ? { ...t, startedAt: Date.now() } : t)
          }
        >
          {running ? <IconPause size={30} /> : <IconPlay size={30} />}
        </button>
      </Ring>
    </div>
  );
}

export function joinUrl(code: string) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}/rejoindre?code=${code}`;
}

export function SessionCode({ code, size = 120 }: { code: string; size?: number }) {
  return (
    <div className="flex items-center gap-4">
      <div className="rounded-xl bg-white p-2 ring-1 ring-line">
        <QRCodeSVG value={joinUrl(code)} size={size} marginSize={0} />
      </div>
      <div>
        <p className="text-sm text-muted">Code de session</p>
        <p className="font-mono text-3xl font-bold tracking-widest text-brand-700">{code}</p>
      </div>
    </div>
  );
}

export const TYPE_LABEL: Record<string, string> = {
  flash: "Question flash",
  vrai_faux: "Vrai ou faux",
  quiz: "Quiz",
  ouverte: "Question ouverte",
  auto_evaluation: "Auto-évaluation",
};
