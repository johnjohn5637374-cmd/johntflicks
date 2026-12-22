import { getStore } from '@netlify/blobs';
import crypto from 'node:crypto';
import { PART, MAX_SIZE, ID, EXT, partKey, mediaStore } from '../lib/media.mjs';

const json = (d, status = 200) => Response.json(d, { status, headers: { 'Cache-Control': 'no-store' } });
const hash = s => crypto.createHash('sha256').update(String(s)).digest();
const mac = (v, secret) => crypto.createHmac('sha256', secret).update(v + process.env.ADMIN_PASSWORD).digest('hex');
const same = (a, b) => crypto.timingSafeEqual(hash(a), hash(b));
const authed = (req, secret) => {
  const [exp, sig] = (req.headers.get('authorization') || '').replace('Bearer ', '').split('.');
  return Number(exp) > Date.now() && same(sig, mac(exp, secret));
};
// Without SESSION_SECRET, a random one is created once and kept in private storage.
const sessionSecret = async store => {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  const saved = await store.get('session-secret');
  if (saved) return saved;
  await store.set('session-secret', crypto.randomBytes(32).toString('hex'), { onlyIfNew: true });
  return store.get('session-secret');
};
const sign = p => crypto.createHash('sha1').update(Object.keys(p).sort().map(k => `${k}=${p[k]}`).join('&') + process.env.CLOUDINARY_API_SECRET).digest('hex');

export default async (req, context) => {
  const route = new URL(req.url).pathname.split('/').pop();
  const store = getStore({ name: 'johnt', consistency: 'strong' });
  if (route === 'content' && req.method === 'GET') return json(await store.get('content', { type: 'json' }) || {});
  const { ADMIN_PASSWORD } = process.env;
  if (!ADMIN_PASSWORD) return json({ error: 'Set ADMIN_PASSWORD in Netlify, then redeploy.' }, 500);
  const session = await sessionSecret(store);

  if (route === 'login' && req.method === 'POST') {
    const key = 'fail-' + hash(context.ip).toString('hex');
    let f = await store.get(key, { type: 'json' });
    if (!f || f.until < Date.now()) f = { n: 0, until: Date.now() + 900000 };
    if (f.n >= 5) return json({ error: 'Too many attempts. Try again in 15 minutes.' }, 429);
    const { password } = await req.json().catch(() => ({}));
    if (!same(password, ADMIN_PASSWORD)) {
      await store.setJSON(key, { n: f.n + 1, until: f.until });
      return json({ error: 'Wrong password.' }, 401);
    }
    await store.delete(key);
    const exp = String(Date.now() + 8 * 3600000);
    return json({ token: `${exp}.${mac(exp, session)}` });
  }
  if (!authed(req, session)) return json({ error: 'Please log in again.' }, 401);

  if (route === 'content' && req.method === 'PUT') {
    const data = await req.json().catch(() => null);
    if (!data || !Array.isArray(data.videos)) return json({ error: 'Invalid content.' }, 400);
    // Refuses to overwrite a newer save made on another device.
    const saved = await store.getWithMetadata('content', { type: 'json' });
    const rev = saved?.data.rev || 0, stale = () => json({ error: 'This was changed on another device. Please try again.' }, 409);
    if ((data.rev || 0) !== rev) return stale();
    const { modified } = await store.setJSON('content', { ...data, rev: rev + 1 }, saved ? { onlyIfMatch: saved.etag } : { onlyIfNew: true });
    return modified ? json({ ok: true, rev: rev + 1 }) : stale();
  }

  // Netlify storage: PUT each part, then POST finish to check nothing is missing and get the public URL.
  if (route === 'part' && req.method === 'PUT') {
    const q = new URL(req.url).searchParams, id = q.get('id'), n = Number(q.get('n')), size = Number(q.get('size'));
    if (!ID.test(id) || !Number.isInteger(n) || n < 0 || !Number.isInteger(size) || size > MAX_SIZE || n * PART >= size) return json({ error: 'Invalid upload.' }, 400);
    const data = await req.arrayBuffer();
    if (data.byteLength !== Math.min(PART, size - n * PART)) return json({ error: 'A piece of the file arrived incomplete.' }, 422);
    await mediaStore().set(partKey(id, n), data);
    return json({ ok: true });
  }
  if (route === 'finish' && req.method === 'POST') {
    const { id, size, type } = await req.json().catch(() => ({}));
    if (!ID.test(id) || !Number.isInteger(size) || size < 1 || size > MAX_SIZE || !EXT[type]) return json({ error: 'This file type is not supported.' }, 400);
    const { blobs } = await mediaStore().list({ prefix: id + '/' });
    if (blobs.length !== Math.ceil(size / PART)) return json({ error: 'The upload is incomplete. Please try again.' }, 409);
    return json({ url: `/media/${id}-${size}.${EXT[type]}`, id });
  }
  const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } = process.env;
  const cloudinary = cloud && key && secret;
  if (route === 'sign' && req.method === 'POST' && !cloudinary) return json({ part: PART, max: MAX_SIZE });
  const timestamp = Math.floor(Date.now() / 1000);
  if (route === 'sign' && req.method === 'POST') {
    const p = { folder: 'johnt-flicks', timestamp };
    return json({ ...p, cloud, api_key: key, signature: sign(p) });
  }
  if (route === 'destroy' && req.method === 'POST') {
    const { id, kind } = await req.json().catch(() => ({}));
    if (ID.test(id)) {
      const media = mediaStore(), { blobs } = await media.list({ prefix: id + '/' });
      for (let i = 0; i < blobs.length; i += 20) await Promise.all(blobs.slice(i, i + 20).map(b => media.delete(b.key)));
      return json({ ok: true });
    }
    if (!String(id).startsWith('johnt-flicks/') || !['image', 'video'].includes(kind)) return json({ error: 'Invalid file.' }, 400);
    if (!cloudinary) return json({ error: 'Add the three Cloudinary variables in Netlify, then redeploy.' }, 500);
    const p = { invalidate: true, public_id: id, timestamp };
    const r = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/${kind}/destroy`, { method: 'POST', body: new URLSearchParams({ ...p, api_key: key, signature: sign(p) }) });
    return json({ ok: r.ok }, r.ok ? 200 : 502);
  }
  return json({ error: 'Not found.' }, 404);
};
export const config = { path: '/api/*' };
