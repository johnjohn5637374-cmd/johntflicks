import { PART, MAX_SIZE, ID, TYPE, partKey, mediaStore } from '../lib/media.mjs';

const missing = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });

export default async (req, context) => {
  const [, id, bytes, ext] = /^([0-9a-f-]{36})-(\d{1,10})\.(\w+)$/.exec(context.params.file) || [];
  const size = Number(bytes), type = TYPE[ext];
  if (!type || !ID.test(id) || !size || size > MAX_SIZE) return missing();
  const store = mediaStore();
  const part = n => store.get(partKey(id, n), { type: 'arrayBuffer' });
  const headers = {
    'Content-Type': type, 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'public, max-age=31536000, immutable',
  };
  if (req.method === 'HEAD') return new Response(null, { headers: { ...headers, 'Content-Length': String(size) } });

  // Players ask for a range. Each answer stops at the end of one part; the player then asks for the next.
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || '');
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const last = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start >= size || last < start) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}`, 'Cache-Control': 'no-store' } });
    const n = Math.floor(start / PART), end = Math.min(last, (n + 1) * PART - 1);
    const data = await part(n);
    if (!data) return missing();
    return new Response(data.slice(start - n * PART, end - n * PART + 1), {
      status: 206,
      headers: { ...headers, 'Netlify-CDN-Cache-Control': 'no-store', 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1) },
    });
  }

  const first = await part(0);
  if (!first) return missing();
  if (size <= PART) return new Response(first, { headers });
  let n = 0;
  const body = new ReadableStream({
    async pull(c) {
      const data = n ? await part(n) : first;
      if (!data) return c.error(new Error('Missing part'));
      c.enqueue(new Uint8Array(data));
      if (++n * PART >= size) c.close();
    },
  });
  return new Response(body, { headers: { ...headers, 'Netlify-CDN-Cache-Control': 'no-store' } });
};
export const config = { path: '/media/:file', method: ['GET', 'HEAD'] };
