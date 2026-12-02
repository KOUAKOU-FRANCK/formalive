import type { Metadata } from "next";
import { Suspense } from "react";
import { Report } from "./Report";

export const metadata: Metadata = { title: "Rapport de session" };

export default function Page() {
  return (
    <Suspense>
      <Report />
    </Suspense>
  );
}
