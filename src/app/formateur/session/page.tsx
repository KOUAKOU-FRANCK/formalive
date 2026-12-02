import type { Metadata } from "next";
import { SessionDashboard } from "./SessionDashboard";

export const metadata: Metadata = { title: "Session en cours" };

export default function Page() {
  return <SessionDashboard />;
}
