import type { Metadata } from "next";
import { Suspense } from "react";
import { TrainerShell } from "./TrainerShell";

export const metadata: Metadata = { title: { default: "Espace formateur", template: "%s · FormaLive" } };

export default function TrainerLayout({ children }: LayoutProps<"/formateur">) {
  return (
    <Suspense fallback={<div className="flex-1 bg-canvas" />}>
      <TrainerShell>{children}</TrainerShell>
    </Suspense>
  );
}
