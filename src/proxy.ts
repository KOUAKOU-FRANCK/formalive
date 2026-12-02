import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/** Contrôle rapide : sans cookie de session, l'espace formateur renvoie vers la connexion */
export function proxy(request: NextRequest) {
  if (!request.cookies.has("fl_session")) {
    const url = new URL("/connexion", request.url);
    url.searchParams.set("suite", request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/formateur/:path*"] };
