// Cloudflare Worker: intermediario entre la página y la API de Gemini (la clave queda aquí, oculta).
export default {
  async fetch(req, env) {
    const allowed = env.ALLOWED_ORIGIN || '*';
    const cors = { 'Access-Control-Allow-Origin': allowed, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Vary': 'Origin' };
    const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST') return json({ error: 'Solo POST' }, 405);
    if (allowed !== '*' && req.headers.get('Origin') !== allowed) return json({ error: 'Origen no permitido' }, 403);
    let b;
    try { b = await req.json(); } catch { return json({ error: 'JSON inválido' }, 400); }
    const msgs = Array.isArray(b.messages) ? b.messages.slice(-20) : [];
    if (!msgs.length) return json({ error: 'Sin mensajes' }, 400);
    const contents = msgs.map((m, i) => {
      const parts = [{ text: String(m.content || '').slice(0, 200000) }];
      if (i === msgs.length - 1 && Array.isArray(b.images))
        b.images.slice(0, 6).forEach(im => parts.push({ inlineData: { mimeType: im.mime || 'image/jpeg', data: im.data } }));
      return { role: m.role === 'assistant' ? 'model' : 'user', parts };
    });
    const body = { contents };
    if (b.system) body.systemInstruction = { parts: [{ text: String(b.system).slice(0, 300000) }] };
    const model = env.MODEL || 'gemini-2.5-flash';
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify(body)
    });
    if (!r.ok) return json({ error: 'gemini', status: r.status }, r.status === 429 ? 429 : 502);
    const d = await r.json();
    const text = (d.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
    return json({ text });
  }
};
