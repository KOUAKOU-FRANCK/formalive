import type { Metadata } from "next";
import { FormationsList } from "./FormationsList";

export const metadata: Metadata = { title: "Mes formations" };

export default function Page() {
  return <FormationsList />;
}
