import type { Metadata } from "next";
import { Suspense } from "react";
import { FormationEditor } from "./FormationEditor";

export const metadata: Metadata = { title: "Préparer la formation" };

export default function Page() {
  return (
    <Suspense>
      <FormationEditor />
    </Suspense>
  );
}
