const CATS = ['Wedding Films', 'Pre-Wedding Films', 'Cinematic Films', 'Highlights', 'Reels'];
const DEFAULTS = {
  brand: 'JOHNT FLICKS', tagline: 'Stories Beyond Frames.',
  heroText: 'Wedding and cinematic films, made to be felt again.',
  featuredTitle: 'Featured films', latestTitle: 'Latest projects',
  filmsTitle: 'Films', filmsText: 'Weddings, love stories and everything in between.',
  aboutTitle: 'About', aboutText: 'We are JOHNT FLICKS. We film the glances, the noise and the quiet, and shape them into stories you will return to.',
  contactTitle: 'Tell us your story', contactText: 'Share your date and where it is happening.',
  email: '', phone: '', location: '', instagram: '', whatsapp: '',
  footer: '© JOHNT FLICKS', logo: '', heroImage: '', heroVideo: '', aboutImage: '', videos: []
};
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const safe = u => /^(https:\/\/|\/media\/[\w.-]+$)/i.test(u || '') ? esc(u) : '';
const date = d => d ? new Date(d + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
// Reads any YouTube or Vimeo link (watch, share, shorts, live, unlisted) and returns its player address, or null.
function embed(link) {
  let u;
  try { u = new URL(link); } catch { return null; }
  if (u.protocol !== 'https:') return null;
  const host = u.hostname.replace(/^(www|m|music)\./, ''), p = u.pathname.split('/').filter(Boolean);
  if (['youtu.be', 'youtube.com', 'youtube-nocookie.com'].includes(host)) {
    const id = host === 'youtu.be' ? p[0] : u.searchParams.get('v') || (['shorts', 'embed', 'live'].includes(p[0]) ? p[1] : '');
    return /^[\w-]{11}$/.test(id || '') ? { yt: id, src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1` } : null;
  }
  if (['vimeo.com', 'player.vimeo.com'].includes(host)) {
    const i = p.findIndex((x, n) => /^\d+$/.test(x) && (p[0] !== 'showcase' || p[n - 1] === 'video'));
    if (i < 0) return null;
    const h = u.searchParams.get('h') || p[i + 1] || '';
    return { vimeo: p[i], src: `https://player.vimeo.com/video/${p[i]}?autoplay=1&playsinline=1${/^\w+$/.test(h) ? '&h=' + h : ''}` };
  }
  return null;
}
// A chosen thumbnail wins; otherwise the frame or cover found automatically when the film was saved.
const poster = v => {
  const e = embed(v.video);
  return v.thumb || v.auto || (e?.yt ? `https://i.ytimg.com/vi/${e.yt}/hqdefault.jpg` : /\/upload\//.test(v.video) ? v.video.replace('/upload/', '/upload/so_2/').replace(/\.\w+$/, '.jpg') : '');
};
async function api(route, method = 'GET', body) {
  const r = await fetch('/api/' + route, { method, body: body && JSON.stringify(body), headers: { authorization: 'Bearer ' + (sessionStorage.token || '') } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || 'The server did not respond.'), { status: r.status });
  return d;
}
