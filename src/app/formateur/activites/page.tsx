import type { Metadata } from "next";
import { ActivitiesPage } from "./ActivitiesPage";

export const metadata: Metadata = { title: "Activités en direct" };

export default function Page() {
  return <ActivitiesPage />;
}
