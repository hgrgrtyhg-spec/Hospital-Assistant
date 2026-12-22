const ORIGIN = 'https://hgrgrtyhg-spec.github.io';
const MODEL = 'gemini-3.8-flash';

const RULES = `أنت مساعد استقبال في مستشفى.
رد بالعربي المصري باختصار وأدب.
ممنوع التشخيص أو اقتراح الأدوية أو الجرعات.
وجّه الحالات الطارئة للاتصال بالإسعاف 123.
لا تطلب بيانات شخصية أو طبية.`;

export default {
  async fetch(req, env) {
    const h = {
      'Access-Control-Allow-Origin': ORIGIN,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Vary': 'Origin'
    };

    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: h });
    }

    if (req.method !== 'POST' ||
        req.headers.get('Origin') !== ORIGIN) {
      return new Response('forbidden', {
        status: 403,
        headers: h
      });
    }

    try {
      if (!env.GEMINI_KEY) {
        return Response.json(
          { error: 'missing GEMINI_KEY' },
          { status: 500, headers: h }
        );
      }

      const body = await req.json();

      if (!Array.isArray(body.history) ||
          body.history.length === 0) {
        return Response.json(
          { error: 'invalid history' },
          { status: 400, headers: h }
        );
      }

      const contents = body.history.slice(-10).map(m => ({
        role: m.role === 'model' ? 'model' : 'user',
        parts: [{ text: String(m.text).slice(0, 1000) }]
      }));

      if (contents[0].role === 'model') {
        contents.shift();
      }

      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': env.GEMINI_KEY
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: RULES }]
            },
            contents
          })
        }
      );

      if (!r.ok) {
        console.error('Gemini error:', r.status, await r.text());
        return Response.json(
          { error: 'Gemini API error', upstreamStatus: r.status },
          { status: 502, headers: h }
        );
      }

      const d = await r.json();

      const reply = (d.candidates?.[0]?.content?.parts || [])
        .map(p => p.text || '')
        .join('');

      if (!reply) {
        return Response.json(
          { error: 'No reply from Gemini' },
          { status: 502, headers: h }
        );
      }

      return Response.json({ reply }, { headers: h });

    } catch (e) {
      console.error(e);
      return Response.json(
        { error: 'bad request' },
        { status: 400, headers: h }
      );
    }
  }
};