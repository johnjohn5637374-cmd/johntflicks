let S, editing = null, busy = false;
const say = t => $('#msg').textContent = t;
const LABELS = { brand: 'Brand name', tagline: 'Homepage tagline', heroText: 'Homepage description', featuredTitle: 'Featured heading', latestTitle: 'Latest heading', filmsTitle: 'Films heading', filmsText: 'Films description', aboutTitle: 'About heading', aboutText: 'About text', contactTitle: 'Contact heading', contactText: 'Contact description', email: 'Email', phone: 'Phone', location: 'Location', instagram: 'Instagram link (https://…)', whatsapp: 'WhatsApp number with country code', footer: 'Footer text' };
const MEDIA = { logo: ['Logo', 'image'], heroImage: ['Homepage background image', 'image'], heroVideo: ['Homepage background video (short, muted loop)', 'video'], aboutImage: ['About image', 'image'] };
const field = (name, label, value = '', type = 'text') => `<label>${label}${/Text$|description/.test(name) ? `<textarea name="${name}" rows="4">${esc(value)}</textarea>` : `<input type="${type}" name="${name}" value="${esc(value)}">`}</label>`;
const file = (name, label, kind) => `<label>${label}<input type="file" name="${name}" accept="${kind === 'video' ? 'video/mp4,video/quicktime,video/webm' : 'image/jpeg,image/png,image/webp'}"></label>`;

// Sends a file to Netlify storage in small parts, retrying each one if the connection drops.
async function uploadParts(f, { part, max }, id) {
  if (!/^(video\/(mp4|quicktime|x-m4v|webm)|image\/(jpeg|png|webp|gif|avif))$/.test(f.type)) throw new Error('This file type is not supported. Use MP4, MOV, JPG or PNG.');
  if (f.size > max) throw new Error('This file is over 2 GB. Compress it or paste a YouTube or Vimeo link.');
  for (let n = 0; n * part < f.size; n++) {
    say(`Uploading ${f.name}: ${Math.min(99, Math.round(n * part / f.size * 100))}%`);
    for (let attempt = 1; ; attempt++) {
      const res = await fetch(`/api/part?id=${id}&n=${n}&size=${f.size}`, { method: 'PUT', body: f.slice(n * part, (n + 1) * part), headers: { authorization: 'Bearer ' + sessionStorage.token } }).catch(() => null);
      if (res?.ok) break;
      if (res?.status === 401) throw Object.assign(new Error('Please log in again.'), { status: 401 });
      if (attempt === 4) throw new Error('Upload failed. Check your connection.');
      await new Promise(ok => setTimeout(ok, attempt * 1500));
    }
  }
  return api('finish', 'POST', { id, size: f.size, type: f.type });
}
// Takes a still from a video to use when no thumbnail is chosen. Returns null if the browser cannot read it.
async function still(f) {
  const v = document.createElement('video'), src = URL.createObjectURL(f);
  try {
    const wait = name => new Promise((ok, no) => { v.addEventListener(name, ok, { once: true }); v.onerror = no; setTimeout(no, 8000); });
    v.muted = v.playsInline = true; v.preload = 'auto';
    const ready = wait('loadeddata'); v.src = src; v.load(); await ready;
    const sought = wait('seeked'); v.currentTime = Math.min(2, (v.duration || 2) / 2); await sought;
    const c = document.createElement('canvas'), k = Math.min(1, 1280 / v.videoWidth);
    c.width = v.videoWidth * k; c.height = v.videoHeight * k;
    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    const b = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .85));
    return b && new File([b], 'thumbnail.jpg', { type: 'image/jpeg' });
  } catch { return null; } finally { URL.revokeObjectURL(src); }
}
const vimeoCover = link => fetch('https://vimeo.com/api/oembed.json?width=1280&url=' + encodeURIComponent(link)).then(x => x.json()).then(d => d.thumbnail_url || '').catch(() => '');

async function upload(f, kind) {
  const s = await api('sign', 'POST'), size = 20e6, uid = crypto.randomUUID();
  if (s.part) return uploadParts(f, s, uid);
  let res;
  for (let a = 0; a < f.size; a += size) {
    const b = Math.min(a + size, f.size), d = new FormData();
    d.append('file', f.slice(a, b), f.name);
    for (const k of ['api_key', 'timestamp', 'folder', 'signature']) d.append(k, s[k]);
    res = await new Promise((ok, no) => {
      const x = new XMLHttpRequest();
      x.open('POST', `https://api.cloudinary.com/v1_1/${s.cloud}/${kind}/upload`);
      x.setRequestHeader('X-Unique-Upload-Id', uid);
      x.setRequestHeader('Content-Range', `bytes ${a}-${b - 1}/${f.size}`);
      x.upload.onprogress = e => say(`Uploading ${f.name}: ${Math.min(99, Math.round((a + e.loaded) / f.size * 100))}%`);
      x.onload = () => { const r = JSON.parse(x.responseText); x.status < 300 ? ok(r) : no(new Error(r.error?.message || 'Upload failed.')); };
      x.onerror = () => no(new Error('Upload failed. Check your connection.'));
      x.send(d);
    });
  }
  return { url: res.secure_url, id: res.public_id };
}
// Runs one action at a time: saves a copy, then removes files no longer used.
async function change(work, done) {
  if (busy) return say('Please wait for the current save to finish.');
  busy = true;
  try {
    const next = structuredClone(S), old = [];
    await work(next, old);
    say('Saving…');
    next.rev = (await api('content', 'PUT', next)).rev;
    S = next; draw(); say(done);
    for (const [id, kind] of old) if (id) await api('destroy', 'POST', { id, kind }).catch(() => say(done + ' An old file could not be removed.'));
  } catch (e) { say(e.message); if (e.status === 401) logout(); if (e.status === 409) S = { ...DEFAULTS, ...await api('content').catch(() => S) }; }
  busy = false;
}
function filmForm() {
  const v = S.videos.find(x => x.id === editing) || {};
  $('#heading').textContent = editing ? 'Edit film' : 'Add a film';
  $('#film').innerHTML = field('title', 'Title', v.title) + field('couple', 'Couple names', v.couple) + field('date', 'Wedding date', v.date, 'date')
    + `<label>Category<select name="category">${CATS.map(c => `<option${c === v.category ? ' selected' : ''}>${c}</option>`).join('')}</select></label>`
    + field('description', 'Description', v.description)
    + file('videoFile', editing ? 'Replace video file (optional)' : 'Upload video from your phone or computer', 'video')
    + field('link', 'Or paste a YouTube or Vimeo link', v.videoId ? '' : v.video, 'url')
    + file('thumbFile', 'Thumbnail image (optional)', 'image')
    + `<label><input type="checkbox" name="featured"${v.featured ? ' checked' : ''}> Feature on homepage</label><button>Save film</button>${editing ? '<button type="button" id="cancel">Cancel</button>' : ''}`;
}
function draw() {
  filmForm();
  $('#list').innerHTML = `<h2>Your films</h2><p>The order here is the order on the website.</p>` + S.videos.map((v, i) => `<div class="row" data-id="${esc(v.id)}"><span>${esc(v.title)}<br><small>${esc(v.category)}${v.featured ? ', featured' : ''}</small></span><span><button data-act="up" ${i ? '' : 'disabled'}>Up</button><button data-act="down" ${i < S.videos.length - 1 ? '' : 'disabled'}>Down</button><button data-act="edit">Edit</button><button data-act="del">Delete</button></span></div>`).join('');
  $('#site').innerHTML = '<h2>Website</h2>' + Object.entries(LABELS).map(([k, l]) => field(k, l, S[k])).join('')
    + Object.entries(MEDIA).map(([k, [l, kind]]) => file(k, l, kind) + (S[k] ? `<label><input type="checkbox" name="remove_${k}"> Remove current ${l.toLowerCase()}</label>` : '')).join('') + '<button>Save website</button>';
}
$('#film').onsubmit = e => {
  e.preventDefault();
  const f = e.target.elements, vf = f.videoFile.files[0], tf = f.thumbFile.files[0], link = f.link.value.trim();
  change(async (n, old) => {
    const prev = n.videos.find(x => x.id === editing);
    const v = prev || { id: crypto.randomUUID(), created: Date.now() };
    for (const k of ['title', 'couple', 'date', 'category', 'description']) v[k] = f[k].value.trim();
    if (!v.title) throw new Error('Add a title.');
    if (vf && link && link !== v.video) throw new Error('Choose a video file or a link, not both.');
    if (!vf && !link && !v.videoId) throw new Error('Add a video file or link.');
    if (!vf && link && link !== v.video && !embed(link)) throw new Error('Use a YouTube or Vimeo link.');
    if (vf) { const u = await upload(vf, 'video'); old.push([v.videoId, 'video']); v.video = u.url; v.videoId = u.id;
      old.push([v.autoId, 'image']); v.auto = v.autoId = '';
      const s = !tf && !v.thumb && await still(vf);
      if (s) { const a = await upload(s, 'image'); v.auto = a.url; v.autoId = a.id; } }
    else if (link && link !== v.video) { old.push([v.videoId, 'video'], [v.autoId, 'image']); v.video = link; v.videoId = v.autoId = ''; v.auto = embed(link).vimeo ? await vimeoCover(link) : ''; }
    if (tf) { const u = await upload(tf, 'image'); old.push([v.thumbId, 'image']); v.thumb = u.url; v.thumbId = u.id; }
    v.featured = f.featured.checked;
    if (!prev) n.videos.unshift(v);
    editing = null;
  }, 'Film saved.');
};
$('#site').onsubmit = e => {
  e.preventDefault();
  const f = e.target.elements;
  change(async (n, old) => {
    for (const k in LABELS) n[k] = f[k].value.trim();
    for (const [k, [, kind]] of Object.entries(MEDIA)) {
      const chosen = f[k].files[0];
      if (!chosen && !f['remove_' + k]?.checked) continue;
      const u = chosen ? await upload(chosen, kind) : { url: '', id: '' };
      old.push([n[k + 'Id'], kind]); n[k] = u.url; n[k + 'Id'] = u.id;
    }
  }, 'Website saved.');
};
document.addEventListener('click', e => {
  const t = e.target.dataset;
  if (t.tab) for (const id of ['films', 'site']) $('#' + id).hidden = id !== t.tab;
  if (e.target.id === 'cancel') { editing = null; filmForm(); }
  if (!t.act || busy) return;
  const id = e.target.closest('.row').dataset.id, i = S.videos.findIndex(x => x.id === id), v = S.videos[i];
  if (t.act === 'edit') { editing = id; filmForm(); scrollTo(0, 0); }
  else if (t.act === 'del') { if (confirm(`Delete "${v.title}" permanently?`)) change((n, old) => { n.videos.splice(i, 1); old.push([v.videoId, 'video'], [v.thumbId, 'image'], [v.autoId, 'image']); if (editing === id) editing = null; }, 'Film deleted.'); }
  else change(n => { const j = i + (t.act === 'up' ? -1 : 1); [n.videos[i], n.videos[j]] = [n.videos[j], n.videos[i]]; }, 'Order saved.');
});
function logout() { sessionStorage.clear(); $('#dash').hidden = true; $('#login').hidden = false; }
$('#out').onclick = () => { logout(); say(''); };
async function open() {
  S = { ...DEFAULTS, ...await api('content') };
  $('#login').hidden = true; $('#dash').hidden = false; draw();
}
$('#login').onsubmit = async e => {
  e.preventDefault();
  try { sessionStorage.token = (await api('login', 'POST', { password: e.target.password.value })).token; e.target.reset(); say(''); await open(); }
  catch (x) { say(x.message); }
};
addEventListener('beforeunload', e => { if (busy) e.preventDefault(); });
if (sessionStorage.token) open().catch(e => say(e.message));
