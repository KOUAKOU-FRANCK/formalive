import Link from "next/link";
import { Logo } from "@/components/Logo";
import {
  IconBook,
  IconBroadcast,
  IconChart,
  IconCheck,
  IconChevronRight,
  IconMessage,
  IconPoll,
  IconQr,
  IconStar,
  IconUserOff,
} from "@/components/Icons";
import { HomeJoin } from "./HomeJoin";
import { HomeTestimonials } from "./HomeTestimonials";
import { AlertChip, DashboardMock, PhoneMock, ResultChip } from "./HomeIllustrations";

const ETAPES = [
  { n: "01", titre: "Le formateur prépare", texte: "Import PowerPoint, texte transformé en diapos par l'IA, ou éditeur intégré." },
  { n: "02", titre: "La salle rejoint", texte: "QR code ou code à 6 caractères : ni compte, ni application à installer." },
  { n: "03", titre: "Chacun progresse", texte: "Quiz, questions et météo de compréhension en direct ; chacun reçoit sa correction." },
];

export default function Home() {
  return (
    <div className="flex flex-1 flex-col overflow-x-hidden bg-[#07080d] text-white selection:bg-brand-500/40">
      {/* En-tête */}
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#07080d]/75 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-6 py-3.5">
          <Link href="/" aria-label="FormaLive, accueil">
            <Logo size={32} light />
          </Link>
          <nav className="hidden flex-1 justify-center gap-8 text-sm text-white/60 md:flex" aria-label="Navigation">
            <a href="#fonctionnalites" className="transition hover:text-white">Fonctionnalités</a>
            <a href="#comment" className="transition hover:text-white">Comment ça marche</a>
            <a href="#temoignages" className="transition hover:text-white">Témoignages</a>
          </nav>
          <div className="ml-auto flex items-center gap-2 md:ml-0">
            <Link href="/formateur" className="hidden rounded-xl px-4 py-2 text-sm font-medium text-white/80 transition hover:bg-white/5 hover:text-white sm:inline-flex">
              Espace formateur
            </Link>
            <Link href="/rejoindre" className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-[#07080d] transition hover:bg-white/90">
              Rejoindre
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* ---------------- Bandeau principal ---------------- */}
        <section className="relative overflow-hidden">
          <div className="fl-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]" />
          <div className="fl-glow pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-brand-600/30 blur-[120px]" />
          <div className="pointer-events-none absolute top-60 -right-40 h-[380px] w-[380px] rounded-full bg-violet-600/20 blur-[110px]" />

          <div className="relative mx-auto max-w-6xl px-5 pt-14 pb-16 text-center sm:px-6 sm:pt-20 sm:pb-24 md:pt-28">
            <p className="mx-auto inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-xs font-medium text-white/70 backdrop-blur">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              <span className="sm:hidden">Formations interactives en direct</span>
              <span className="hidden sm:inline">Formations en présentiel · interactives · en temps réel</span>
            </p>
            <h1 className="mx-auto mt-6 max-w-4xl text-[2.6rem] leading-[1.04] font-bold tracking-tight sm:mt-7 sm:text-7xl sm:leading-[1.02]">
              La formation,
              <br />
              <span className="bg-gradient-to-r from-brand-300 via-violet-300 to-white bg-clip-text text-transparent">vécue en direct.</span>
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base text-white/60 sm:mt-6 sm:text-xl">
              Diaporama sur chaque téléphone, quiz, questions de la salle et météo de compréhension : le formateur voit en un coup d&apos;œil qui suit, qui hésite et qui décroche.
            </p>

            <div className="mx-auto mt-10 flex max-w-md flex-col items-center">
              <HomeJoin dark />
              <p className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-1 text-sm text-white/45">
                <span className="flex items-center gap-1.5"><IconUserOff size={15} /> Aucun compte requis</span>
                <span className="flex items-center gap-1.5"><IconQr size={15} /> ou scannez le QR code</span>
              </p>
            </div>

            {/* Illustration (téléphone) : version mobile */}
            <div className="relative mx-auto mt-12 flex flex-col items-center md:hidden">
              <div className="pointer-events-none absolute inset-x-6 top-10 h-72 rounded-full bg-brand-500/25 blur-[70px]" />
              <div className="fl-float relative text-left">
                <PhoneMock />
              </div>
              <div className="relative -mt-8 text-left">
                <ResultChip />
              </div>
            </div>

            {/* Illustration principale : version ordinateur */}
            <div className="relative mx-auto mt-16 hidden max-w-5xl md:block">
              <div className="pointer-events-none absolute inset-x-10 -bottom-10 h-40 rounded-full bg-brand-500/25 blur-[80px]" />
              <div className="relative text-left md:mr-28">
                <DashboardMock />
              </div>
              <div className="fl-float absolute -right-2 -bottom-16 hidden text-left md:block">
                <PhoneMock />
              </div>
              <div className="fl-float-slow absolute -top-6 -left-4 hidden text-left lg:block">
                <AlertChip />
              </div>
              <div className="fl-float absolute right-60 -bottom-10 hidden text-left lg:block">
                <ResultChip />
              </div>
            </div>
          </div>
        </section>

        {/* ---------------- Chiffres ---------------- */}
        <section className="border-y border-white/[0.06] bg-white/[0.015]">
          <div className="mx-auto grid max-w-6xl grid-cols-2 divide-white/[0.06] px-6 md:grid-cols-4 md:divide-x">
            {[
              ["30 s", "pour rejoindre une session"],
              ["0", "compte ni application"],
              ["5", "types d'activités"],
              ["100 %", "des avis publiés avec accord"],
            ].map(([v, l]) => (
              <div key={l} className="px-4 py-8 text-center">
                <p className="text-3xl font-bold tracking-tight">{v}</p>
                <p className="mt-1 text-sm text-white/45">{l}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ---------------- Fonctionnalités (bento) ---------------- */}
        <section id="fonctionnalites" className="scroll-mt-20 py-16 sm:py-24">
          <div className="mx-auto max-w-6xl px-5 sm:px-6">
            <p className="text-sm font-semibold tracking-widest text-brand-300 uppercase">Fonctionnalités</p>
            <h2 className="mt-3 max-w-2xl text-3xl font-bold tracking-tight sm:text-5xl">Tout ce qu&apos;il faut pour animer une salle.</h2>

            <div className="mt-12 grid gap-4 md:grid-cols-6">
              {/* Grande carte : météo de compréhension */}
              <article className="group relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-white/[0.06] to-white/[0.01] p-6 sm:p-7 md:col-span-4">
                <div className="pointer-events-none absolute -top-20 -right-20 h-60 w-60 rounded-full bg-emerald-500/15 blur-3xl" />
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300"><IconChart size={22} /></span>
                <h3 className="mt-5 text-2xl font-semibold">La météo de compréhension</h3>
                <p className="mt-2 max-w-md text-white/55">« Compris », « À revoir », « Perdu » : à chaque diapo, le formateur voit où le groupe décroche, avec une alerte au-delà du seuil.</p>
                <div className="mt-7 flex h-3 max-w-md overflow-hidden rounded-full">
                  <span className="fl-bar w-[65%] bg-emerald-500" />
                  <span className="fl-bar w-[25%] bg-amber-400" style={{ animationDelay: ".2s" }} />
                  <span className="fl-bar w-[10%] bg-rose-500" style={{ animationDelay: ".4s" }} />
                </div>
                <div className="mt-2 flex max-w-md justify-between text-xs text-white/45">
                  <span>65 % comprennent</span><span>25 % hésitent</span><span>10 % perdus</span>
                </div>
              </article>

              <article className="rounded-3xl border border-white/10 bg-white/[0.03] p-6 sm:p-7 md:col-span-2">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-500/15 text-brand-300"><IconBroadcast size={22} /></span>
                <h3 className="mt-5 text-xl font-semibold">Le diaporama sur chaque téléphone</h3>
                <p className="mt-2 text-white/55">Chacun suit la diapo, revient en arrière et prend ses notes.</p>
              </article>

              <article className="rounded-3xl border border-white/10 bg-white/[0.03] p-6 sm:p-7 md:col-span-2">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300"><IconPoll size={22} /></span>
                <h3 className="mt-5 text-xl font-semibold">Quiz et activités</h3>
                <p className="mt-2 text-white/55">Flash, vrai/faux, quiz, question ouverte, auto-évaluation. Chacun reçoit sa correction.</p>
              </article>

              <article className="rounded-3xl border border-white/10 bg-white/[0.03] p-6 sm:p-7 md:col-span-2">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300"><IconMessage size={22} /></span>
                <h3 className="mt-5 text-xl font-semibold">Les questions de la salle</h3>
                <p className="mt-2 text-white/55">Posées anonymement si besoin, classées par votes « moi aussi ».</p>
              </article>

              <article className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-brand-600/25 to-violet-600/10 p-6 sm:p-7 md:col-span-2">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 text-white"><IconStar size={22} /></span>
                <h3 className="mt-5 text-xl font-semibold">Un assistant IA</h3>
                <p className="mt-2 text-white/65">Un texte devient un diaporama ; l&apos;IA propose des questions que vous validez.</p>
              </article>

              <article className="rounded-3xl border border-white/10 bg-white/[0.03] p-6 sm:p-7 md:col-span-6 lg:flex lg:items-center lg:gap-10">
                <div className="lg:flex-1">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300"><IconBook size={22} /></span>
                  <h3 className="mt-5 text-xl font-semibold">Feuille de présence, rapport et témoignages</h3>
                  <p className="mt-2 max-w-xl text-white/55">
                    Présence en PDF A4 avec signatures, compréhension par diapo, réussite aux quiz, satisfaction : tout est prêt à la fin de la session.
                  </p>
                </div>
                <ul className="mt-6 grid gap-2 text-sm text-white/70 sm:grid-cols-2 lg:mt-0 lg:w-[420px]">
                  {["Feuille de présence PDF", "Rapport de session", "Avis publiés avec accord", "Export PowerPoint"].map((t) => (
                    <li key={t} className="flex items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2.5">
                      <IconCheck size={16} className="text-emerald-400" /> {t}
                    </li>
                  ))}
                </ul>
              </article>
            </div>
          </div>
        </section>

        {/* ---------------- Comment ça marche ---------------- */}
        <section id="comment" className="relative scroll-mt-20 overflow-hidden border-t border-white/[0.06] py-16 sm:py-24">
          <div className="pointer-events-none absolute -bottom-40 -left-40 h-[420px] w-[420px] rounded-full bg-brand-600/20 blur-[120px]" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-16 px-6 lg:grid-cols-[1fr_auto]">
            <div>
              <p className="text-sm font-semibold tracking-widest text-brand-300 uppercase">Comment ça marche</p>
              <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-5xl">Former, échanger, progresser ensemble.</h2>
              <ol className="relative mt-12 space-y-10 border-l border-white/10 pl-8">
                {ETAPES.map((e) => (
                  <li key={e.n} className="relative">
                    <span className="absolute top-0 -left-[49px] flex h-8 w-8 items-center justify-center rounded-full border border-brand-400/40 bg-[#07080d] font-mono text-xs text-brand-300">
                      {e.n}
                    </span>
                    <h3 className="text-xl font-semibold">{e.titre}</h3>
                    <p className="mt-1.5 max-w-lg text-white/55">{e.texte}</p>
                  </li>
                ))}
              </ol>
            </div>
            <div className="relative mx-auto hidden md:block">
              <div className="pointer-events-none absolute inset-0 rounded-full bg-brand-500/20 blur-[70px]" />
              <div className="fl-float relative">
                <PhoneMock />
              </div>
              <div className="absolute -bottom-20 -left-32 hidden sm:block">
                <ResultChip />
              </div>
            </div>
          </div>
        </section>

        <HomeTestimonials />

        {/* ---------------- Appel à l'action ---------------- */}
        <section className="px-5 pb-16 sm:px-6 sm:pb-24">
          <div className="relative mx-auto max-w-5xl overflow-hidden rounded-[2rem] border border-white/10 bg-gradient-to-br from-brand-600 via-brand-700 to-[#1b1240] px-5 py-12 text-center sm:px-6 sm:py-16">
            <div className="fl-grid pointer-events-none absolute inset-0 opacity-40" />
            <div className="relative">
              <h2 className="text-3xl font-bold tracking-tight sm:text-5xl">Une session commence&nbsp;?</h2>
              <p className="mx-auto mt-4 max-w-xl text-lg text-white/75">Entrez le code affiché à l&apos;écran pour rejoindre la formation.</p>
              <div className="mx-auto mt-8 flex max-w-md justify-center">
                <HomeJoin dark />
              </div>
              <Link href="/formateur" className="mt-8 inline-flex items-center gap-1 font-medium text-white/80 transition hover:text-white">
                Vous animez une formation ? Espace formateur <IconChevronRight size={16} />
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Pied de page */}
      <footer className="border-t border-white/[0.06]">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 py-8 text-sm text-white/45 sm:flex-row">
          <Logo size={26} light />
          <nav className="flex flex-wrap justify-center gap-6" aria-label="Liens">
            <Link href="/rejoindre" className="hover:text-white">Rejoindre une session</Link>
            <Link href="/formateur" className="hover:text-white">Espace formateur</Link>
            <Link href="/temoignages" className="hover:text-white">Témoignages</Link>
          </nav>
          <p>Former · Échanger · Progresser ensemble</p>
        </div>
      </footer>
    </div>
  );
}
