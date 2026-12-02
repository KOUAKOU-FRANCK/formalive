import type { Metadata } from "next";
import { Suspense } from "react";
import { Projection } from "./Projection";

export const metadata: Metadata = { title: "Projection" };

export default function Page() {
  return (
    <Suspense>
      <Projection />
    </Suspense>
  );
}
