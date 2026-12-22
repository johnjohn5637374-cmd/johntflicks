let S = DEFAULTS, filter = 'All';
const card = v => `<button class="card${v.category === 'Reels' ? ' reel' : ''}" data-id="${esc(v.id)}">
<span class="frame">${safe(poster(v)) ? `<img src="${safe(poster(v))}" alt="" loading="lazy">` : ''}<i>Play</i></span>
<strong>${esc(v.title)}</strong>${v.couple ? `<em>${esc(v.couple)}</em>` : ''}<small>${[date(v.date), v.category].filter(Boolean).map(x => `<span>${esc(x)}</span>`).join('')}</small></button>`;
const grid = (l, cls = '') => l.length ? `<div class="grid ${cls}">${l.map(card).join('')}</div>` : '<p class="empty">New films are coming soon.</p>';
const section = (title, body) => `<section><h2>${esc(title)}</h2>${body}</section>`;
const img = (u, cls) => safe(u) ? `<img class="${cls}" src="${safe(u)}" alt="">` : '';

function render() {
  const page = location.hash.slice(1) || 'home', v = S.videos;
  $('#brand').innerHTML = safe(S.logo) ? `<img src="${safe(S.logo)}" alt="${esc(S.brand)}">` : esc(S.brand);
  const wa = String(S.whatsapp).replace(/\D/g, '');
  const links = [S.email && `<a href="mailto:${esc(S.email)}">${esc(S.email)}</a>`, S.phone && `<a href="tel:${esc(S.phone)}">${esc(S.phone)}</a>`,
    wa && `<a href="https://wa.me/${wa}" target="_blank" rel="noopener">WhatsApp</a>`,
    safe(S.instagram) && `<a href="${safe(S.instagram)}" target="_blank" rel="noopener">Instagram</a>`].filter(Boolean).join('');
  let html;
  if (page === 'films') html = section(S.filmsTitle, `<p>${esc(S.filmsText)}</p><div class="filters">${['All', ...CATS].map(c => `<button data-cat="${c}" aria-pressed="${c === filter}">${c}</button>`).join('')}</div>${grid(v.filter(x => filter === 'All' || x.category === filter))}`);
  else if (page === 'about') html = section(S.aboutTitle, `${img(S.aboutImage, 'wide')}<p class="prose">${esc(S.aboutText)}</p>`);
  else if (page === 'contact') html = section(S.contactTitle, `<p class="prose">${esc(S.contactText)}</p><div class="contact">${links}<span>${esc(S.location)}</span></div>`);
  else html = `<div class="hero">${safe(S.heroVideo) ? `<video src="${safe(S.heroVideo)}" autoplay muted loop playsinline></video>` : img(S.heroImage, '')}
<div><h1>${esc(S.brand)}</h1><p class="tag">${esc(S.tagline)}</p><p>${esc(S.heroText)}</p><a class="btn" href="#films">Watch films</a></div></div>
${section(S.featuredTitle, grid(v.filter(x => x.featured), 'featured'))}
${section(S.latestTitle, grid([...v].sort((a, b) => b.created - a.created).slice(0, 6)))}`;
  $('#app').innerHTML = html;
  $('#foot').innerHTML = `<span>${esc(S.footer)}</span><span>${links}</span>`;
}
document.addEventListener('click', e => {
  const c = e.target.closest('[data-cat]'), f = e.target.closest('[data-id]');
  if (c) { filter = c.dataset.cat; render(); }
  if (!f) return;
  const v = S.videos.find(x => x.id === f.dataset.id);
  const player = embed(v.video);
  $('#screen').innerHTML = player ? `<iframe src="${esc(player.src)}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen title="${esc(v.title)}"></iframe>` : `<video src="${safe(v.video)}" poster="${safe(poster(v))}" controls autoplay playsinline></video>`;
  $('#info').innerHTML = `<strong>${esc(v.title)}</strong><small>${[v.couple, date(v.date), v.category].filter(Boolean).map(x => `<span>${esc(x)}</span>`).join('')}</small>${v.description ? `<span class="about">${esc(v.description)}</span>` : ''}`;
  $('#player').showModal();
});
$('#close').onclick = () => $('#player').close();
$('#player').onclose = () => $('#screen').innerHTML = '';
// YouTube only has a sharp cover for some films, so it replaces the standard one after it is known to exist.
document.addEventListener('load', e => {
  const [, id] = /^https:\/\/i\.ytimg\.com\/vi\/([\w-]+)\/hqdefault/.exec(e.target.src || '') || [];
  if (!id) return;
  const big = new Image();
  big.onload = () => { if (big.naturalWidth > 480) e.target.src = big.src; };
  big.src = `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`;
}, true);
addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
api('content').then(d => { S = { ...DEFAULTS, ...d }; document.title = S.brand; render(); })
  .catch(() => $('#app').innerHTML = '<section><p>The films could not load. Please refresh the page.</p></section>');
