// Netlify serverless function: read a Banquet Event Order (image or PDF) and
// return the buffet dishes as JSON. Uses Google Gemini's FREE tier, so there is
// no per-read cost. The key stays server-side (GEMINI_API_KEY env var in Netlify).
// Zero dependencies (raw HTTPS via global fetch) so it deploys with no build step.

const MODEL = "gemini-2.5-flash"; // free tier: ~250 reads/day at $0.
// Higher free limits (1000/day) at slightly lower quality: "gemini-2.5-flash-lite".
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

const PROMPT = `You are extracting buffet food labels from a Banquet Event Order (BEO) for the Mississauga Convention Centre — a multicultural banquet venue whose menus are often Halal and include South Asian, Pakistani, Middle Eastern, Sri Lankan, Caribbean and continental dishes.

From the attached BEO (it may be a phone photo, possibly rotated or creased, or a PDF) extract ONLY the individual FOOD and BEVERAGE items that will be set out on the buffet and need a label.

INCLUDE: appetizers, salads / mezza, mains, grills, sides, rice, breads, desserts, and signature drinks or mocktails — each as its own dish.
EXCLUDE everything that is not a dish to label: event timeline, guest counts, room / salon names, set-up, staffing, AV, decor, bar-service notes, special instructions, and signatures.
EXCLUDE PASSED / CIRCULATING SERVICE ENTIRELY: any food or drink that servers carry around instead of setting on the buffet gets NO label. If a section heading or a line says "passed", "passing", "butler passed", "tray passed", "hand passed", "circulating", "butler service" or similar (e.g. "Passed Appetizers", "Passing Drinks", "butlered hors d'oeuvres during cocktail hour"), skip EVERY item under it — do not include those dishes at all.

For each dish return:
- "name": the dish name in title case, cleaned up (e.g. "Lamb Kapsa", "Chicken Shawarma").
- "desc": a SHORT description (3-8 words) of the key prep or ingredients if the BEO gives one; otherwise a brief, accurate descriptor. Never a paragraph.

Return the dishes in menu order. Do NOT guess dietary or allergen tags — the manager sets those herself.

Respond with ONLY a JSON object of exactly this shape, no markdown fences and no commentary:
{"dishes":[{"name":"...","desc":"..."}]}`;

function reply(obj, status) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json" },
  });
}

export default async (req) => {
  if (req.method !== "POST") return reply({ error: "POST only." }, 405);

  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    return reply({
      error: "The server is missing its GEMINI_API_KEY. In Netlify, open Site settings → Environment variables, add GEMINI_API_KEY (a free key from aistudio.google.com/apikey), then redeploy.",
    }, 500);
  }

  let body;
  try { body = await req.json(); } catch { return reply({ error: "Invalid request." }, 400); }
  const { media_type, data } = body || {};
  if (!data || !media_type) return reply({ error: "No file received." }, 400);

  const payload = {
    contents: [{
      parts: [
        { inline_data: { mime_type: media_type, data } },
        { text: PROMPT },
      ],
    }],
    generationConfig: { responseMimeType: "application/json", temperature: 0, maxOutputTokens: 4096 },
  };

  // Gemini's free tier occasionally returns a transient "high demand" (429/503).
  // Retry a few times with short backoff so the manager never sees it.
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const transient = (s) => s === 429 || s === 500 || s === 502 || s === 503;
  const BACKOFF = [0, 600, 1000, 1400];
  let resp, out;
  for (let attempt = 0; attempt < BACKOFF.length; attempt++) {
    if (attempt) await sleep(BACKOFF[attempt]);
    try {
      resp = await fetch(`${ENDPOINT}?key=${encodeURIComponent(key)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
    } catch (e) {
      if (attempt === BACKOFF.length - 1) return reply({ error: "Could not reach the AI service: " + e.message }, 502);
      continue;
    }
    out = await resp.json().catch(() => null);
    if (resp.ok) break;
    if (!transient(resp.status)) {
      const msg = (out && out.error && out.error.message) || ("AI service error (" + resp.status + ").");
      return reply({ error: msg }, (resp.status === 401 || resp.status === 403) ? 401 : 502);
    }
  }
  if (!resp || !resp.ok) {
    return reply({ error: "The AI service is busy right now — please try again in a few seconds." }, 503);
  }

  let text = "";
  try { text = (out.candidates[0].content.parts || []).map((p) => p.text || "").join(""); } catch { /* handled below */ }
  if (!text) {
    return reply({ error: "The AI returned no text (the image may have been blocked or unreadable). Try a clearer photo." }, 422);
  }

  let parsed;
  try { parsed = JSON.parse(text); }
  catch {
    const m = text.match(/\{[\s\S]*\}/);
    try { parsed = JSON.parse(m ? m[0] : "{}"); }
    catch { return reply({ error: "Could not read the menu from that file. Try a clearer photo or a PDF." }, 502); }
  }

  return reply({ dishes: Array.isArray(parsed.dishes) ? parsed.dishes : [], model: out.modelVersion || MODEL }, 200);
};
