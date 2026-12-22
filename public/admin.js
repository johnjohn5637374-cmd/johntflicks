let S, editing = null, busy = false;
const say = t => $('#msg').textContent = t;
const LABELS = { brand: 'Brand name', tagline: 'Homepage tagline', heroText: 'Homepage description', featuredTitle: 'Featured heading', latestTitle: 'Latest heading', filmsTitle: 'Films heading', filmsText: 'Films description', aboutTitle: 'About heading', aboutText: 'About text', contactTitle: 'Contact heading', contactText: 'Contact description', email: 'Email', phone: 'Phone', location: 'Location', instagram: 'Instagram link (https://…)', whatsapp: 'WhatsApp number with country code', footer: 'Footer text' };
const MEDIA = { logo: ['Logo', 'image'], heroImage: ['Homepage background image', 'image'], heroVideo: ['Homepage background video (short, muted loop)', 'video'], aboutImage: ['About image', 'image'] };
const field = (name, label, value = '', type = 'text') => `<label>${label}${/Text$|description/.test(name) ? `<textarea name="${name}" rows="4">${esc(value)}</textarea>` : `<input type="${type}" name="${name}" value="${esc(value)}">`}</label>`;
const file = (name, label, kind) => `<label>${label}<input type="file" name="${name}" accept="${kind === 'video' ? 'video/mp4,video/quicktime,video/webm' : 'image/*'}"></label>`;

async function upload(f, kind) {
  const s = await api('sign', 'POST'), size = 20e6, uid = crypto.randomUUID();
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
    await api('content', 'PUT', next);
    S = next; draw(); say(done);
    for (const [id, kind] of old) if (id) await api('destroy', 'POST', { id, kind }).catch(() => say(done + ' An old file remains in Cloudinary.'));
  } catch (e) { say(e.message); if (e.status === 401) logout(); }
  busy = false;
}
function filmForm() {
  const v = S.videos.find(x => x.id === editing) || {};
  $('#heading').textContent = editing ? 'Edit film' : 'Add a film';
  $('#film').innerHTML = field('title', 'Title', v.title) + field('couple', 'Couple names', v.couple) + field('date', 'Wedding date', v.date, 'date')
    + `<label>Category<select name="category">${CATS.map(c => `<option${c === v.category ? ' selected' : ''}>${c}</option>`).join('')}</select></label>`
    + field('description', 'Description', v.description)
    + file('videoFile', editing ? 'Replace video file (optional)' : 'Video file (MP4 recommended)', 'video')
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
    if (!vf && link && !/^https:\/\/(www\.)?(youtube\.com|youtu\.be|vimeo\.com)\//.test(link)) throw new Error('Use a YouTube or Vimeo link.');
    if (vf) { const u = await upload(vf, 'video'); old.push([v.videoId, 'video']); v.video = u.url; v.videoId = u.id; }
    else if (link) { old.push([v.videoId, 'video']); v.video = link; v.videoId = ''; }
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
  else if (t.act === 'del') { if (confirm(`Delete "${v.title}" permanently?`)) change((n, old) => { n.videos.splice(i, 1); old.push([v.videoId, 'video'], [v.thumbId, 'image']); if (editing === id) editing = null; }, 'Film deleted.'); }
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
