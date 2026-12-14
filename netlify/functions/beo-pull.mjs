// Relay OUT: the computer's studio polls this with its session code. When the
// phone has uploaded a photo for that code, we return it once and delete it
// (one-shot, so it can't linger). 204 = nothing yet, keep polling.
import { getStore } from "@netlify/blobs";

const json = (o, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });

export default async (req) => {
  const code = new URL(req.url).searchParams.get("code");
  if (!code || !/^[a-z0-9]{4,12}$/i.test(code)) return json({ error: "Bad code." }, 400);

  let data;
  try {
    const store = getStore("beo-relay");
    data = await store.get(code, { type: "json" });
    if (data) await store.delete(code);
  } catch (e) {
    return json({ error: "Relay error: " + e.message }, 502);
  }
  if (!data) return new Response(null, { status: 204 });
  return json(data);
};
