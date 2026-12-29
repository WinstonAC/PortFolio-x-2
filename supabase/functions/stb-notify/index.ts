// GET returns the public key phones subscribe with. POST {code} sends the alerts the database has queued for that table.
// A caller can't choose who is alerted or what an alert says.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import webpush from "npm:web-push@3.6.7";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "apikey, content-type, authorization",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Content-Type": "application/json",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });

let keys: { pub: string; priv: string } | null = null;
async function getKeys() {
  if (keys) return keys;
  const read = () => db.from("stb_keys").select("pub, priv").maybeSingle();
  let { data, error } = await read();
  if (error) throw error;
  if (!data) {
    // made once, here, and kept only in the database
    const k = webpush.generateVAPIDKeys();
    await db.from("stb_keys").insert({ pub: k.publicKey, priv: k.privateKey });
    ({ data, error } = await read());
    if (error || !data) throw error ?? new Error("no keys");
  }
  return (keys = data);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  try {
    const k = await getKeys();
    if (req.method === "GET") return reply({ key: k.pub });
    const { code } = await req.json().catch(() => ({}));
    if (typeof code !== "string" || !/^[A-HJ-NP-Z2-9]{6}$/.test(code)) return reply({ error: "bad code" }, 400);
    const { data, error } = await db.rpc("stb_drain", { p_code: code });
    if (error) throw error;
    webpush.setVapidDetails("https://billycampbell.dev", k.pub, k.priv);
    let sent = 0, gone = 0, failed = 0;
    await Promise.all((data as { endpoint: string; p256dh: string; auth: string; body: string }[]).map(async (m) => {
      try {
        await webpush.sendNotification({ endpoint: m.endpoint, keys: { p256dh: m.p256dh, auth: m.auth } },
          JSON.stringify({ title: "Shut the box", body: m.body, code }), { TTL: 3600, urgency: "high" });
        sent++;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) { gone++; await db.from("stb_subs").delete().eq("endpoint", m.endpoint); }
        else { failed++; console.error("push failed", status, (e as Error).message); }
      }
    }));
    return reply({ sent, gone, failed });
  } catch (e) {
    console.error(e);
    return reply({ error: "failed" }, 500);
  }
});
