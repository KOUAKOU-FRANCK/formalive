/**
 * Illustrations sombres de la page d'accueil, dessinées en HTML/SVG :
 * le tableau de bord du formateur et l'écran du participant (aucune image à charger).
 */

function Donut({ size = 92 }: { size?: number }) {
  const r = 38;
  const c = 2 * Math.PI * r;
  const segs = [
    { v: 65, color: "#22B35E" },
    { v: 25, color: "#F5AE1B" },
    { v: 10, color: "#E5484D" },
  ];
  let off = 0;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" className="-rotate-90">
      <circle cx="50" cy="50" r={r} fill="none" stroke="rgb(255 255 255 / 0.08)" strokeWidth="12" />
      {segs.map((s) => {
        const len = (c * s.v) / 100;
        const el = (
          <circle
            key={s.color}
            cx="50"
            cy="50"
            r={r}
            fill="none"
            stroke={s.color}
            strokeWidth="12"
            strokeDasharray={`${len} ${c - len}`}
            strokeDashoffset={-off}
          />
        );
        off += len;
        return el;
      })}
    </svg>
  );
}

/** Tableau de bord du formateur, en mode sombre */
export function DashboardMock() {
  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0d0f1a] shadow-2xl shadow-black/60" aria-hidden="true">
      {/* Barre de fenêtre */}
      <div className="flex items-center gap-1.5 border-b border-white/10 px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
        <span className="ml-3 hidden truncate rounded-md bg-white/5 px-3 py-0.5 text-[10px] text-white/40 sm:inline">formalive.vercel.app/formateur/session</span>
        <span className="ml-auto flex items-center gap-1.5 text-[10px] text-emerald-400">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" /> En direct · 24
        </span>
      </div>
      <div className="grid grid-cols-[1.35fr_1fr] gap-3 p-3">
        {/* Diapo en cours */}
        <div className="rounded-xl border border-white/10 bg-gradient-to-br from-[#1b1f3a] to-[#11132a] p-4">
          <p className="text-[9px] tracking-wider text-white/40 uppercase">Diapositive 3 / 12</p>
          <p className="mt-2 text-sm leading-tight font-bold text-white">Une communication efficace</p>
          <span className="mt-2 block h-0.5 w-8 rounded bg-brand-400" />
          {["Écouter activement", "Exprimer clairement", "Avancer ensemble"].map((t, i) => (
            <p key={t} className="mt-2 flex items-center gap-2 text-[10px] text-white/75">
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-brand-500 text-[8px] font-bold text-white">{i + 1}</span>
              {t}
            </p>
          ))}
          <div className="mt-4 flex gap-1.5">
            <span className="h-5 flex-1 rounded-md bg-white/5" />
            <span className="h-5 flex-1 rounded-md bg-brand-500/90" />
          </div>
        </div>
        {/* Compréhension */}
        <div className="flex flex-col gap-3">
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <p className="text-[9px] tracking-wider text-white/40 uppercase">Compréhension</p>
            <div className="mt-1 flex items-center gap-2">
              <div className="relative">
                <Donut size={64} />
                <span className="absolute inset-0 flex items-center justify-center text-[11px] font-bold text-white">65%</span>
              </div>
              <ul className="space-y-1 text-[9px] text-white/70">
                <li className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-[#22B35E]" />Comprend</li>
                <li className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-[#F5AE1B]" />Hésite</li>
                <li className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-[#E5484D]" />Perdu</li>
              </ul>
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <p className="text-[9px] tracking-wider text-white/40 uppercase">Questions (3)</p>
            {["Un autre exemple ?", "Et à distance ?"].map((q) => (
              <p key={q} className="mt-1.5 truncate rounded-md bg-white/5 px-2 py-1 text-[9px] text-white/70">{q}</p>
            ))}
          </div>
        </div>
        {/* Résultats d'activité */}
        <div className="col-span-2 rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <div className="flex items-center justify-between">
            <p className="text-[9px] tracking-wider text-white/40 uppercase">Quiz en cours · 21 / 24 réponses</p>
            <p className="font-mono text-[10px] text-white/60">00:42</p>
          </div>
          {[
            ["A", "Écoute active", 54, "bg-blue-500"],
            ["B", "Clarté du message", 25, "bg-violet-500"],
            ["C", "Empathie", 17, "bg-emerald-500"],
          ].map(([l, t, v, c], i) => (
            <div key={l as string} className="mt-2 flex items-center gap-2">
              <span className={`flex h-4 w-4 items-center justify-center rounded text-[8px] font-bold text-white ${c}`}>{l}</span>
              <span className="w-24 truncate text-[9px] text-white/70">{t}</span>
              <span className="h-1.5 flex-1 rounded-full bg-white/10">
                <span className={`fl-bar block h-1.5 rounded-full ${c}`} style={{ width: `${v}%`, animationDelay: `${0.3 + i * 0.15}s` }} />
              </span>
              <span className="w-7 text-right text-[9px] text-white/70">{v as number}%</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Téléphone du participant : une question de quiz, en mode sombre */
export function PhoneMock() {
  return (
    <div className="w-[230px] rounded-[2.2rem] border border-white/15 bg-black p-2 shadow-2xl shadow-black/70" aria-hidden="true">
      <div className="relative overflow-hidden rounded-[1.8rem] bg-[#0d0f1a] px-4 pt-7 pb-5">
        <span className="absolute top-2 left-1/2 h-4 w-20 -translate-x-1/2 rounded-full bg-black" />
        <div className="flex items-center justify-between text-[9px] text-white/50">
          <span>Quiz · question 2 / 3</span>
          <span className="rounded-full bg-white/10 px-1.5 py-0.5 font-mono text-white/80">0:18</span>
        </div>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10">
          <div className="h-full w-2/3 rounded-full bg-brand-400" />
        </div>
        <p className="mt-4 text-[13px] leading-snug font-semibold text-white">Quelle est la clé d&apos;une bonne communication ?</p>
        <div className="mt-4 space-y-2">
          {[
            ["A", "Écoute active", "bg-blue-500", true],
            ["B", "Clarté du message", "bg-violet-500", false],
            ["C", "Empathie", "bg-emerald-500", false],
            ["D", "Feedback régulier", "bg-amber-500", false],
          ].map(([l, t, c, on]) => (
            <div
              key={l as string}
              className={`flex items-center gap-2 rounded-xl px-2.5 py-2 text-[11px] ${on ? "bg-blue-500/15 text-white ring-1 ring-blue-400" : "bg-white/5 text-white/75"}`}
            >
              <span className={`flex h-5 w-5 items-center justify-center rounded-md text-[9px] font-bold text-white ${c}`}>{l}</span>
              {t}
              {on && <span className="ml-auto text-blue-300">✓</span>}
            </div>
          ))}
        </div>
        <div className="mt-4 rounded-xl bg-brand-500 py-2 text-center text-[11px] font-semibold text-white">Envoyer ma réponse</div>
      </div>
    </div>
  );
}

/** Petite carte « résultat personnel » */
export function ResultChip() {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#0d0f1a]/90 px-4 py-3 shadow-xl backdrop-blur" aria-hidden="true">
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-green-400 text-sm font-bold text-white">
        3/3
      </span>
      <div>
        <p className="text-sm font-semibold text-white">Parfait, tout est juste !</p>
        <p className="text-xs text-white/50">Votre correction · Quiz</p>
      </div>
    </div>
  );
}

/** Petite carte « alerte compréhension » */
export function AlertChip() {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-rose-500/30 bg-[#1a0d12]/90 px-4 py-3 shadow-xl backdrop-blur" aria-hidden="true">
      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-rose-500/20 text-sm font-bold text-rose-300">!</span>
      <div>
        <p className="text-sm font-semibold text-white">32 % du groupe est perdu</p>
        <p className="text-xs text-white/50">Diapo 4 · l&apos;IA propose 3 questions</p>
      </div>
    </div>
  );
}
