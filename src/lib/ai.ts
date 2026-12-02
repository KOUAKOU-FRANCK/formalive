import Anthropic from "@anthropic-ai/sdk";
import { ApiError as GeminiApiError, GoogleGenAI } from "@google/genai";
import { z } from "zod";

/**
 * Assistant IA de FormaLive.
 * - transformer un texte en diaporama ;
 * - proposer des questions et évaluations à partir du contenu des diapos.
 * Les propositions ne sont jamais enregistrées directement : le formateur les relit et les valide.
 *
 * Deux fournisseurs possibles (variable AI_PROVIDER, sinon choix automatique) :
 * - "gemini" : Google Gemini, offre gratuite (clé GEMINI_API_KEY sur aistudio.google.com) ;
 * - "claude" : API Claude d'Anthropic, payante à l'usage (clé ANTHROPIC_API_KEY).
 */
const CLAUDE_MODEL = "claude-opus-5-5";
// Modèles Gemini gratuits, du meilleur au plus léger (le suivant sert de repli si le premier est saturé)
const GEMINI_MODELS = (process.env.GEMINI_MODEL || "gemini-3.8-flash,gemini-3.5-flash-lite")
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);

export class AiError extends Error {
  constructor(message: string, public status = 502) {
    super(message);
  }
}

type Provider = "gemini" | "claude";

const geminiKey = () => process.env.GEMINI_API_KEY?.trim() ?? "";
const claudeKey = () => process.env.ANTHROPIC_API_KEY?.trim() ?? "";
// Clés AI Studio : « AIza… » (ancien format) ou « AQ.… » (nouveau format)
const geminiOk = () => /^[\w.-]{30,}$/.test(geminiKey());
/** Clé au bon format (une commande collée par erreur n'est pas une clé) */
const claudeOk = () => /^sk-ant-[\w-]{20,}$/.test(claudeKey());

export function aiProvider(): Provider | null {
  const forced = process.env.AI_PROVIDER?.trim().toLowerCase();
  if (forced === "gemini") return geminiOk() ? "gemini" : null;
  if (forced === "claude") return claudeOk() ? "claude" : null;
  if (geminiOk()) return "gemini";
  if (claudeOk()) return "claude";
  return null;
}

export function aiConfigured() {
  return aiProvider() !== null;
}

/** Libellé affiché au formateur (transparence sur l'envoi des contenus) */
export function aiProviderLabel() {
  const p = aiProvider();
  return p === "gemini" ? "Google Gemini (offre gratuite)" : p === "claude" ? "Claude (Anthropic)" : null;
}

let claude: Anthropic | null = null;
let gemini: GoogleGenAI | null = null;

/** Schéma JSON sans les bornes que zod ajoute aux entiers (non prises en charge partout) */
const UNSUPPORTED = ["$schema", "minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "minLength", "maxLength", "pattern", "minItems", "maxItems"];
function strip(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(strip);
  if (node && typeof node === "object") {
    return Object.fromEntries(
      Object.entries(node).filter(([k]) => !UNSUPPORTED.includes(k)).map(([k, v]) => [k, strip(v)]),
    );
  }
  return node;
}
function jsonSchema(schema: z.ZodType) {
  return strip(z.toJSONSchema(schema, { target: "draft-7" })) as Record<string, unknown>;
}

type Call = {
  system: string;
  prompt: string;
  schema: Record<string, unknown>;
  effort: "low" | "medium" | "high";
  maxTokens: number;
};

// ---- Claude (Anthropic) -----------------------------------------------------
async function callClaude(c: Call): Promise<string> {
  claude ??= new Anthropic({ apiKey: claudeKey(), timeout: 240_000, maxRetries: 2 });
  let response: Anthropic.Beta.BetaMessage;
  try {
    response = await claude.beta.messages.create({
      model: CLAUDE_MODEL,
      max_tokens: c.maxTokens,
      // Si le modèle décline la demande, l'API la relance sur un modèle de repli adapté
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: c.system,
      messages: [{ role: "user", content: c.prompt }],
      output_config: { effort: c.effort, format: { type: "json_schema", schema: c.schema } },
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new AiError("Clé API Anthropic invalide.", 503);
    if (e instanceof Anthropic.PermissionDeniedError) throw new AiError("Accès refusé par l'API Anthropic.", 503);
    if (e instanceof Anthropic.RateLimitError) throw new AiError("L'assistant IA est très sollicité : réessayez dans un instant.", 429);
    if (e instanceof Anthropic.BadRequestError) {
      if (/credit balance/i.test(e.message)) {
        throw new AiError(
          "Crédit épuisé sur le compte Anthropic : ajoutez des crédits (platform.claude.com, rubrique Billing) pour utiliser l'assistant IA.",
          402,
        );
      }
      console.error("[ia] requête refusée :", e.message);
      throw new AiError("L'assistant IA a refusé la demande. Réessayez ou réduisez le contenu.", 400);
    }
    if (e instanceof Anthropic.APIConnectionError) throw new AiError("Impossible de joindre l'assistant IA.", 502);
    if (e instanceof Anthropic.APIError) throw new AiError(`Erreur de l'assistant IA (${e.status}).`, 502);
    throw e;
  }
  if (response.stop_reason === "refusal") {
    throw new AiError("L'assistant a décliné cette demande. Reformulez ou modifiez le contenu.", 422);
  }
  if (response.stop_reason === "max_tokens") {
    throw new AiError("Le contenu demandé est trop long : réduisez le texte ou le nombre d'éléments.", 422);
  }
  return response.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
}

// ---- Google Gemini (offre gratuite) -----------------------------------------
const BLOCKED = ["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "RECITATION", "SPII"];

async function callGemini(c: Call): Promise<string> {
  gemini ??= new GoogleGenAI({ apiKey: geminiKey() });
  let last: AiError | null = null;
  for (const model of GEMINI_MODELS) {
    try {
      const res = await gemini.models.generateContent({
        model,
        contents: c.prompt,
        config: {
          systemInstruction: c.system,
          responseMimeType: "application/json",
          responseJsonSchema: c.schema,
          maxOutputTokens: c.maxTokens,
          httpOptions: { timeout: 240_000 },
        },
      });
      const reason = String(res.candidates?.[0]?.finishReason ?? "");
      if (reason === "MAX_TOKENS") {
        throw new AiError("Le contenu demandé est trop long : réduisez le texte ou le nombre d'éléments.", 422);
      }
      if (BLOCKED.includes(reason) || res.promptFeedback?.blockReason) {
        throw new AiError("L'assistant a décliné cette demande. Reformulez ou modifiez le contenu.", 422);
      }
      return res.text ?? "";
    } catch (e) {
      if (e instanceof AiError) throw e;
      if (e instanceof GeminiApiError) {
        if (e.status === 400 && /api key/i.test(e.message)) throw new AiError("Clé GEMINI_API_KEY invalide.", 503);
        if (e.status === 401 || e.status === 403) throw new AiError("Clé GEMINI_API_KEY refusée par Google.", 503);
        // Quota gratuit atteint, modèle saturé ou retiré : on essaie le modèle suivant
        if (e.status === 429 || e.status === 503 || e.status === 404) {
          console.warn(`[ia] ${model} indisponible (${e.status}), essai du modèle suivant`);
          last =
            e.status === 429
              ? new AiError(
                  "Limite gratuite de l'assistant IA atteinte : réessayez dans une minute (ou demain si la limite du jour est atteinte).",
                  429,
                )
              : new AiError("L'assistant IA est momentanément indisponible : réessayez dans un instant.", 503);
          continue;
        }
        console.error("[ia] Gemini :", e.status, e.message);
        throw new AiError(`Erreur de l'assistant IA (${e.status}).`, 502);
      }
      console.error("[ia] Gemini :", e);
      throw new AiError("Impossible de joindre l'assistant IA.", 502);
    }
  }
  throw last ?? new AiError("L'assistant IA est momentanément indisponible.", 503);
}

/** Appel structuré : la réponse respecte le schéma JSON, puis est validée par zod */
async function structured<T extends z.ZodType>(opts: {
  system: string;
  prompt: string;
  schema: T;
  effort?: "low" | "medium" | "high";
  maxTokens?: number;
}): Promise<z.infer<T>> {
  const provider = aiProvider();
  if (!provider) {
    throw new AiError(
      "L'assistant IA n'est pas configuré : ajoutez une clé GEMINI_API_KEY (gratuite, aistudio.google.com) ou ANTHROPIC_API_KEY.",
      503,
    );
  }
  const call: Call = {
    system: opts.system,
    prompt: opts.prompt,
    schema: jsonSchema(opts.schema),
    effort: opts.effort ?? "medium",
    maxTokens: opts.maxTokens ?? 16000,
  };
  const text = provider === "gemini" ? await callGemini(call) : await callClaude(call);

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new AiError("Réponse de l'assistant illisible : réessayez.", 502);
  }
  const parsed = opts.schema.safeParse(data);
  if (!parsed.success) throw new AiError("Réponse de l'assistant incomplète : réessayez.", 502);
  return parsed.data;
}

// ---------------------------------------------------------------------------
//  1. Texte -> diaporama
// ---------------------------------------------------------------------------
const SlidesSchema = z.strictObject({
  diapos: z.array(
    z.strictObject({
      titre: z.string(),
      introduction: z.string(),
      points: z.array(z.string()),
      notes_formateur: z.string(),
      mesurer_comprehension: z.boolean(),
    }),
  ),
});
export type GeneratedSlide = z.infer<typeof SlidesSchema>["diapos"][number];

export async function textToSlides(input: {
  texte: string;
  formation: { titre: string; public_vise?: string | null; objectifs?: string | null };
  nbDiapos?: number | null;
  consignes?: string | null;
}) {
  const system = [
    "Tu es concepteur pédagogique. Tu transformes un contenu de formation en diaporama clair pour une formation en présentiel, en français.",
    "Chaque diapo : un titre court (8 mots maximum), une phrase d'introduction facultative (chaîne vide sinon), de 0 à 5 points clés courts (12 mots maximum chacun), et des notes pour le formateur (ce qu'il doit dire, exemples, question à poser à la salle).",
    "Commence par une diapo de titre et termine par une diapo de synthèse « À retenir ». Ne mesure pas la compréhension sur ces deux diapos (mesurer_comprehension = false), mesure-la sur les diapos de contenu.",
    "Reste fidèle au texte fourni : n'invente ni chiffres, ni références, ni citations absentes du texte.",
  ].join("\n");
  const prompt = [
    `Formation : ${input.formation.titre}`,
    input.formation.public_vise ? `Public visé : ${input.formation.public_vise}` : "",
    input.formation.objectifs ? `Objectifs : ${input.formation.objectifs}` : "",
    input.nbDiapos
      ? `Nombre de diapos souhaité : environ ${input.nbDiapos}.`
      : "Choisis un nombre de diapos adapté au contenu (en général entre 6 et 15).",
    input.consignes ? `Consignes du formateur : ${input.consignes}` : "",
    "",
    "<contenu>",
    input.texte,
    "</contenu>",
  ]
    .filter((l) => l !== "")
    .join("\n");

  const out = await structured({ system, prompt, schema: SlidesSchema, effort: "medium" });
  if (!out.diapos.length) throw new AiError("L'assistant n'a proposé aucune diapo.", 502);
  return out.diapos.slice(0, 60).map((d) => ({
    titre: d.titre.slice(0, 255),
    introduction: d.introduction.trim(),
    points: d.points.map((p) => p.trim()).filter(Boolean).slice(0, 8),
    notes_formateur: d.notes_formateur.trim(),
    mesurer_comprehension: d.mesurer_comprehension,
  }));
}

/** Format du champ « contenu » d'une diapo : introduction, puis une ligne « - » par point */
export function toContenu(d: { introduction: string; points: string[] }) {
  return [d.introduction, ...d.points.map((p) => `- ${p}`)].filter(Boolean).join("\n");
}

// ---------------------------------------------------------------------------
//  2. Propositions de questions / évaluations
// ---------------------------------------------------------------------------
export const AI_TYPES = ["flash", "vrai_faux", "quiz", "ouverte", "auto_evaluation"] as const;

const ProposalsSchema = z.strictObject({
  propositions: z.array(
    z.strictObject({
      type: z.enum(AI_TYPES),
      titre: z.string(),
      objectif: z.string(),
      diapo_ordre: z.number().int(),
      questions: z.array(
        z.strictObject({
          enonce: z.string(),
          choix: z.array(z.strictObject({ libelle: z.string(), est_correct: z.boolean() })),
          explication: z.string(),
        }),
      ),
    }),
  ),
});
export type Proposal = z.infer<typeof ProposalsSchema>["propositions"][number];

export type SlideForAi = {
  ordre: number;
  titre: string | null;
  contenu: string | null;
  notes: string | null;
  difficulte?: { perdu: number; aRevoir: number; avis: number } | null;
};

const TYPE_RULES = `Types possibles :
- "flash" : 1 question, 3 ou 4 choix, une seule bonne réponse marquée est_correct = true.
- "vrai_faux" : 1 affirmation, choix exactement [{"libelle":"Vrai"},{"libelle":"Faux"}] avec la bonne réponse marquée.
- "quiz" : 3 à 5 questions à la suite, 3 ou 4 choix chacune, exactement une bonne réponse par question. Sert d'évaluation.
- "ouverte" : 1 question de réflexion ou d'application, choix = [].
- "auto_evaluation" : 1 affirmation que le participant note de 1 (pas du tout) à 5 (tout à fait), ex. « Je sais expliquer… », choix = [].`;

export async function proposeQuestions(input: {
  formation: { titre: string; public_vise?: string | null; objectifs?: string | null };
  diapos: SlideForAi[];
  nombre: number;
  types: (typeof AI_TYPES)[number][];
  focus?: string | null;
}) {
  const system = [
    "Tu es formateur expert en évaluation des apprentissages. Tu proposes, en français, des activités pour vérifier le niveau de compréhension des participants pendant une formation en présentiel.",
    "Les questions portent uniquement sur le contenu des diapos fournies : pas de connaissances extérieures, pas de pièges sur des détails sans importance.",
    "Les mauvaises réponses (distracteurs) sont plausibles et correspondent à des erreurs de compréhension courantes. Formulation courte, lisible sur un téléphone.",
    "Pour chaque question, « explication » dit en une phrase pourquoi la bonne réponse est correcte (pour le formateur).",
    "« objectif » dit en une phrase ce que l'activité permet d'évaluer. « diapo_ordre » est le numéro de la diapo principale concernée (0 si l'activité couvre toute la formation).",
    TYPE_RULES,
  ].join("\n");

  const slides = input.diapos
    .map((d) => {
      const diff =
        d.difficulte && d.difficulte.avis > 0
          ? `\n[Compréhension mesurée : ${d.difficulte.perdu} % perdus, ${d.difficulte.aRevoir} % à revoir, sur ${d.difficulte.avis} avis]`
          : "";
      return `<diapo numero="${d.ordre}">\nTitre : ${d.titre ?? ""}\n${d.contenu ?? ""}${d.notes ? `\nNotes du formateur : ${d.notes}` : ""}${diff}\n</diapo>`;
    })
    .join("\n");

  const prompt = [
    `Formation : ${input.formation.titre}`,
    input.formation.public_vise ? `Public visé : ${input.formation.public_vise}` : "",
    input.formation.objectifs ? `Objectifs : ${input.formation.objectifs}` : "",
    `Propose ${input.nombre} activité(s), de types parmi : ${input.types.join(", ")}.`,
    input.focus ? `Priorité : ${input.focus}` : "",
    "",
    slides,
  ]
    .filter((l) => l !== "")
    .join("\n");

  const out = await structured({ system, prompt, schema: ProposalsSchema, effort: "medium" });
  return out.propositions
    .filter((p) => input.types.includes(p.type) && p.questions.length > 0)
    .slice(0, Math.max(input.nombre, 1) + 2)
    .map((p) => normalizeProposal(p));
}

/** Remet chaque proposition aux règles de la base (choix, bonnes réponses) */
function normalizeProposal(p: Proposal): Proposal {
  const questions = (p.type === "quiz" ? p.questions.slice(0, 10) : p.questions.slice(0, 1)).map((q) => {
    let choix = q.choix.filter((c) => c.libelle.trim()).slice(0, 6);
    if (p.type === "vrai_faux") {
      const vrai = choix.find((c) => /^vrai$/i.test(c.libelle.trim()))?.est_correct ?? false;
      const faux = choix.find((c) => /^faux$/i.test(c.libelle.trim()))?.est_correct ?? !vrai;
      choix = [
        { libelle: "Vrai", est_correct: vrai && !faux },
        { libelle: "Faux", est_correct: faux && !vrai },
      ];
    } else if (p.type === "ouverte" || p.type === "auto_evaluation") {
      choix = [];
    } else {
      // une seule bonne réponse au plus
      let seen = false;
      choix = choix.map((c) => {
        const ok = c.est_correct && !seen;
        if (ok) seen = true;
        return { ...c, est_correct: ok };
      });
    }
    return { ...q, choix };
  });
  return { ...p, titre: p.titre.slice(0, 255), questions };
}
