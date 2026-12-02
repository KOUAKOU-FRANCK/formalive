// Vérifie la chaîne temps réel : abonnement navigateur (clé publique) + diffusion serveur (API REST).
// Usage : node scripts/test-realtime.mjs [CODE]
import "dotenv/config";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serverKey = process.env.SUPABASE_SECRET_KEY || anon;
if (!url || !anon) {
  console.error("NEXT_PUBLIC_SUPABASE_URL et NEXT_PUBLIC_SUPABASE_ANON_KEY doivent être renseignées dans .env");
  process.exit(1);
}
const topic = `formalive-session-${(process.argv[2] ?? "TEST00").toUpperCase()}`;
const supabase = createClient(url, anon, { auth: { persistSession: false } });

const received = new Promise((resolve) => {
  supabase
    .channel(topic)
    .on("broadcast", { event: "maj" }, ({ payload }) => resolve(payload))
    .subscribe(async (status, err) => {
      console.log("Abonnement :", status, err?.message ?? "");
      if (status !== "SUBSCRIBED") return;
      const t = Date.now();
      const res = await fetch(`${url}/realtime/v1/api/broadcast`, {
        method: "POST",
        headers: { apikey: serverKey, Authorization: `Bearer ${serverKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [{ topic, event: "maj", payload: { scope: "tous", t }, private: false }] }),
      });
      console.log("Diffusion serveur :", res.status, res.ok ? "acceptée" : await res.text());
    });
});

const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error("aucun signal reçu en 10 s")), 10_000));
try {
  const payload = await Promise.race([received, timeout]);
  console.log(`Signal reçu en ${Date.now() - payload.t} ms : temps réel opérationnel.`);
  process.exitCode = 0;
} catch (e) {
  console.error("Échec :", e.message);
  process.exitCode = 1;
} finally {
  await supabase.removeAllChannels();
  process.exit();
}
