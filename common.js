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
const safe = u => /^https:\/\//i.test(u || '') ? esc(u) : '';
async function api(route, method = 'GET', body) {
  const r = await fetch('/api/' + route, { method, body: body && JSON.stringify(body), headers: { authorization: 'Bearer ' + (sessionStorage.token || '') } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || 'The server did not respond.'), { status: r.status });
  return d;
}
