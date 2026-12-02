import type { Metadata } from "next";
import { Suspense } from "react";
import { LiveApp } from "./LiveApp";

export const metadata: Metadata = { title: "Session en cours" };

export default function LivePage() {
  return (
    <Suspense>
      <LiveApp />
    </Suspense>
  );
}
