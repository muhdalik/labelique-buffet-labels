// Relay IN: the manager's phone POSTs a BEO photo here, keyed by a short
// session code shown (as a QR) on her computer. Stored for a few seconds in
// Netlify Blobs — NO API key, no third-party account. The computer then pulls
// it via beo-pull. Same-origin, so no CORS handling needed.
import { getStore } from "@netlify/blobs";

const json = (o, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });

export default async (req) => {
  if (req.method !== "POST") return json({ error: "POST only." }, 405);

  let body;
  try { body = await req.json(); } catch { return json({ error: "Invalid request." }, 400); }
  const { code, image, media_type } = body || {};
  if (!code || !/^[a-z0-9]{4,12}$/i.test(code)) return json({ error: "Bad code." }, 400);
  if (!image || typeof image !== "string" || image.length > 9_000_000)
    return json({ error: "No image (or too large)." }, 400);

  try {
    const store = getStore("beo-relay");
    await store.setJSON(code, { image, media_type: media_type || "image/jpeg", ts: Date.now() });
  } catch (e) {
    return json({ error: "Could not store the photo: " + e.message }, 502);
  }
  return json({ ok: true });
};
