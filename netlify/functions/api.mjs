import { getStore } from '@netlify/blobs';
import crypto from 'node:crypto';

const json = (d, status = 200) => Response.json(d, { status, headers: { 'Cache-Control': 'no-store' } });
const hash = s => crypto.createHash('sha256').update(String(s)).digest();
const mac = v => crypto.createHmac('sha256', process.env.SESSION_SECRET).update(v + process.env.ADMIN_PASSWORD).digest('hex');
const same = (a, b) => crypto.timingSafeEqual(hash(a), hash(b));
const authed = req => {
  const [exp, sig] = (req.headers.get('authorization') || '').replace('Bearer ', '').split('.');
  return Number(exp) > Date.now() && same(sig, mac(exp));
};
const sign = p => crypto.createHash('sha1').update(Object.keys(p).sort().map(k => `${k}=${p[k]}`).join('&') + process.env.CLOUDINARY_API_SECRET).digest('hex');

export default async (req, context) => {
  const route = new URL(req.url).pathname.split('/').pop();
  const store = getStore({ name: 'johnt', consistency: 'strong' });
  if (route === 'content' && req.method === 'GET') return json(await store.get('content', { type: 'json' }) || {});
  const { ADMIN_PASSWORD, SESSION_SECRET } = process.env;
  if (!ADMIN_PASSWORD || !SESSION_SECRET) return json({ error: 'Set ADMIN_PASSWORD and SESSION_SECRET in Netlify, then redeploy.' }, 500);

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
    return json({ token: `${exp}.${mac(exp)}` });
  }
  if (!authed(req)) return json({ error: 'Please log in again.' }, 401);

  if (route === 'content' && req.method === 'PUT') {
    const data = await req.json().catch(() => null);
    if (!data || !Array.isArray(data.videos)) return json({ error: 'Invalid content.' }, 400);
    await store.setJSON('content', data);
    return json({ ok: true });
  }
  const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } = process.env;
  if (!cloud || !key || !secret) return json({ error: 'Add the three Cloudinary variables in Netlify, then redeploy.' }, 500);
  const timestamp = Math.floor(Date.now() / 1000);
  if (route === 'sign' && req.method === 'POST') {
    const p = { folder: 'johnt-flicks', timestamp };
    return json({ ...p, cloud, api_key: key, signature: sign(p) });
  }
  if (route === 'destroy' && req.method === 'POST') {
    const { id, kind } = await req.json();
    if (!String(id).startsWith('johnt-flicks/') || !['image', 'video'].includes(kind)) return json({ error: 'Invalid file.' }, 400);
    const p = { invalidate: true, public_id: id, timestamp };
    const r = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/${kind}/destroy`, { method: 'POST', body: new URLSearchParams({ ...p, api_key: key, signature: sign(p) }) });
    return json({ ok: r.ok }, r.ok ? 200 : 502);
  }
  return json({ error: 'Not found.' }, 404);
};
export const config = { path: '/api/*' };
