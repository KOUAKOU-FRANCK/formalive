export type Niveau = "compris" | "a_revoir" | "perdu";
export type TypeActivite = "flash" | "vrai_faux" | "quiz" | "ouverte" | "auto_evaluation";

export type DiapoPublique = {
  id: string;
  ordre: number;
  type: "importee" | "creee";
  titre: string | null;
  contenu: string | null;
  image_url: string | null;
  mesurer_comprehension: boolean;
  mise_en_page?: unknown;
};

export type Resultats = {
  participants: number;
  questions: {
    id: string;
    ordre: number;
    enonce: string;
    total: number;
    choix: { id: string; lettre: string; libelle: string; count: number; pct: number; est_correct?: boolean }[];
    echelle: { valeur: number; count: number; pct: number }[];
    moyenne: number | null;
    textes: string[];
    reussite: number | null;
  }[];
};

export type ActiviteLive = {
  lancement_id: string;
  type: TypeActivite;
  titre: string;
  lance_le: string;
  duree_secondes: number | null;
  questions: { id: string; enonce: string; choix: { id: string; lettre: string; libelle: string }[] }[];
  mesReponses: {
    question_id: string;
    choix_id: string | null;
    texte_libre: string | null;
    valeur_echelle: number | null;
    est_correcte: boolean | null;
  }[];
  resultats: Resultats | null;
};

type Base = {
  code: string;
  statut: "planifiee" | "en_cours" | "terminee" | "annulee";
  titre: string;
  titre_groupe: string | null;
  formateur: string;
  index: number;
  nbDiapos: number;
  presents: number;
  activite: ActiviteLive | null;
};

export type PublicState = Base & { diapo: DiapoPublique | null };

export type LiveState = Base & {
  diapos: DiapoPublique[];
  moi: {
    nom: string;
    niveaux: Record<string, Niveau>;
    notes: Record<string, string>;
    temoignageEnvoye: boolean;
  };
  questions: {
    id: string;
    texte: string;
    auteur: string | null;
    miennes: boolean;
    traitee: boolean;
    votes: number;
    aVote: boolean;
    posee_le: string;
  }[];
  resultatsVersion: string | null;
};

/** Correction personnelle d'une activité terminée */
export type MonResultat = {
  lancement_id: string;
  type: TypeActivite;
  titre: string;
  lance_le: string;
  termine: boolean;
  participants: number;
  score: { repondues: number; total: number; notees: number; bonnes: number };
  questions: {
    id: string;
    enonce: string;
    repondu: boolean;
    correcte: boolean | null;
    choix: { id: string; lettre: string; libelle: string; count: number; pct: number; est_correct?: boolean; mien: boolean }[];
    monTexte: string | null;
    maValeur: number | null;
    moyenne: number | null;
    echelle: { valeur: number; count: number; pct: number }[];
    textes: string[];
    total: number;
  }[];
};
