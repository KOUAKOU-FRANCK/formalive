/** Nom du canal Realtime d'une session (partagé entre serveur et navigateur) */
export const channelName = (code: string) => `formalive-session-${code.toUpperCase()}`;

export type Scope = "tous" | "formateur";
