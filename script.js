/* ============ CONFIG – edit these ============ */
const CONFIG = {
  EVENT_DATE: new Date(2026, 11, 12, 9, 0),  // year, month (0 = Jan), day, hour, minute
  MEMBERS_PER_TEAM: 4,
  VIDEO_SRC: ""   // Optional licensed video replaces the original animated island artwork
};
/* ============================================= */
const $ = s => document.querySelector(s);
const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };
const prefersReducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

if (CONFIG.VIDEO_SRC) {
  const v = $('#bgVideo');
  v.src = CONFIG.VIDEO_SRC;
  v.style.display = 'block';
  $('#heroArt').style.display = 'none';
  v.play().catch(() => {});
}

/* ---------- Scroll & motion ---------- */
addEventListener('load', () => setTimeout(() => $('#splash').classList.add('done'), 1500));
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .15 });
const watch = () => document.querySelectorAll('.reveal:not(.in)').forEach(n => io.observe(n));
const counters = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; counters.unobserve(e.target);
  const n = +e.target.dataset.n, t0 = performance.now(); (function s(t) { const p = Math.min((t - t0) / 1200, 1); e.target.textContent = Math.round(n * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(s); })(t0); }), { threshold: .6 });
document.querySelectorAll('[data-n]').forEach(n => { if (n.tagName === 'B') counters.observe(n); });
function onScroll() {
  const y = scrollY, max = document.documentElement.scrollHeight - innerHeight;
  $('#progress').style.width = (y / max * 100) + '%'; $('#nav').classList.toggle('s', y > 40);
  const hi = $('#heroIn'); if (y < innerHeight) { hi.style.transform = prefersReducedMotion ? 'none' : `translateY(${y * .35}px)`; hi.style.opacity = prefersReducedMotion ? 1 : 1 - y / (innerHeight * .8); }
  const tl = $('#tl'), r = tl.getBoundingClientRect(); tl.style.setProperty('--p', Math.max(0, Math.min(1, (innerHeight * .6 - r.top) / r.height)));
  tl.querySelectorAll('li').forEach(li => li.classList.toggle('active', li.getBoundingClientRect().top < innerHeight * .6));
}
addEventListener('scroll', onScroll, { passive: true }); onScroll(); watch();
const pad = n => String(n).padStart(2, '0');
function tick() {
  const d = CONFIG.EVENT_DATE - new Date();
  $('#countdown').textContent = d <= 0 ? 'EVENT IS LIVE' : 'Starts in ' + Math.floor(d / 864e5) + 'd ' + pad(Math.floor(d / 36e5) % 24) + 'h ' + pad(Math.floor(d / 6e4) % 60) + 'm ' + pad(Math.floor(d / 1e3) % 60) + 's';
}
tick(); setInterval(tick, 1000);

/* ---------- Island ambience ---------- */
const audioToggle = $('#audioToggle');
const audioStatus = $('#audioStatus');
const islandAudio = $('#islandAudio');
islandAudio.volume = 0.04;
islandAudio.playbackRate = 0.82;
if ('preservesPitch' in islandAudio) islandAudio.preservesPitch = false;

function updateAudioControl(playing) {
  audioToggle.setAttribute('aria-pressed', String(playing));
  audioToggle.innerHTML = playing
    ? '<span aria-hidden="true">♫</span> PAUSE ISLAND AMBIENCE'
    : '<span aria-hidden="true">♫</span> PLAY ISLAND AMBIENCE';
  audioStatus.textContent = playing
    ? 'Quiet forest wind · playing'
    : 'Quiet forest wind · off';
}

function audioErrorMessage(error, action) {
  if (error instanceof DOMException && error.name === 'NotSupportedError') {
    return 'Audio unavailable. Deploy assets/forest-wind-quiet-loop.wav with the site.';
  }
  return error instanceof Error ? action + ': ' + error.message : action + '.';
}

if (window.location.protocol === 'file:') {
  audioToggle.disabled = true;
  audioStatus.textContent = 'Open the site over HTTP/HTTPS to test ambience.';
} else {
  islandAudio.play().then(() => updateAudioControl(!islandAudio.paused)).catch(error => {
    if (error instanceof DOMException && error.name === 'NotAllowedError') {
      audioStatus.textContent = 'Autoplay blocked by browser · tap to play';
    } else {
      audioStatus.textContent = audioErrorMessage(error, 'Could not load ambience');
    }
  });
}

audioToggle.addEventListener('click', async () => {
  if (window.location.protocol === 'file:') return;
  audioToggle.disabled = true;
  try {
    if (islandAudio.paused) {
      await islandAudio.play();
      updateAudioControl(true);
    } else {
      islandAudio.pause();
      updateAudioControl(false);
    }
  } catch (error) {
    audioStatus.textContent = audioErrorMessage(error, 'Could not play ambience');
  } finally {
    audioToggle.disabled = false;
  }
});

/* ---------- Supabase backend ---------- */
const Store = {
  client: null, ready: false,
  async init(onErr) {
    if (!window.supabase || !window.VCC_SUPABASE_URL || !window.VCC_SUPABASE_ANON_KEY) {
      onErr('Supabase is not configured yet. Add the project URL and publishable key as described in README.md.');
      return;
    }
    this.client = window.supabase.createClient(window.VCC_SUPABASE_URL, window.VCC_SUPABASE_ANON_KEY);
    this.ready = true;
    render();
  },
  async register(name, leaderEmail, members) {
    const submission = members.map((member, index) => index === 0
      ? { ...member, leader_email: leaderEmail }
      : member);
    const { error } = await this.client.rpc('register_team', { p_name: name, p_members: submission });
    if (error) throw error;
  }
};

/* ---------- Form ---------- */
const N = CONFIG.MEMBERS_PER_TEAM;
(function buildForm() {
  const box = $('#members');
  for (let i = 0; i < N; i++) {
    const m = el('div', 'm'); m.append(el('h4', '', i ? 'TEAM MEMBER ' + (i + 1) : 'TEAM LEADER'));
    [['name', 'Full name', ''], ['contact', 'Phone / email (private)', ''], ['insta', 'Instagram', ' (optional)'], ['site', 'Website / portfolio', ' (optional)']].forEach(([k, l, o]) => {
      const w = el('div'), lab = el('label', '', l); if (o) lab.append(el('small', '', o)); const inp = el('input'); inp.id = 'm' + i + k; inp.maxLength = 80;
      if (k === 'insta') inp.placeholder = '@handle'; if (k === 'site') inp.placeholder = 'https://…'; inp.setAttribute('aria-label', l); w.append(lab, inp); m.append(w); });
    box.append(m);
  }
})();
const val = id => $('#' + id).value.trim();
const msg = (t, c) => { const m = $('#msg'); m.textContent = t || ''; m.className = 'msg ' + (c || ''); };
const insta = v => { v = v.replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^@/, '').replace(/[/?#].*$/, ''); return /^[A-Za-z0-9._]{1,30}$/.test(v) ? v : (v ? null : ''); };
const site = v => { if (!v) return ''; if (!/^https?:\/\//i.test(v)) v = 'https://' + v; v = v.replace(/^http:\/\//i, 'https://'); try { return new URL(v).protocol === 'https:' ? v : null; } catch (e) { return null; } };

function render() {
  const sub = $('#submit'); sub.disabled = !Store.ready;
  sub.textContent = 'SUBMIT APPLICATION';
  watch();
}
$('#submit').onclick = async () => {
  const name = val('teamName'); if (!name) return msg('Give your team a name.', 'err');
  const leaderEmail = val('leaderEmail');
  if (!leaderEmail || !$('#leaderEmail').checkValidity()) return msg('Enter a valid team leader email address.', 'err');
  const members = [];
  for (let i = 0; i < N; i++) {
    const nm = val('m' + i + 'name'), ct = val('m' + i + 'contact'), ig = insta(val('m' + i + 'insta')), ws = site(val('m' + i + 'site'));
    if (!nm || !ct) return msg('Member ' + (i + 1) + ': name and phone/email are required.', 'err');
    if (ig === null) return msg('Member ' + (i + 1) + ': Instagram handle looks invalid.', 'err');
    if (ws === null) return msg('Member ' + (i + 1) + ': website must be a valid https:// link.', 'err');
    members.push({ name: nm, contact: ct, insta: ig, site: ws });
  }
  try {
    await Store.register(name, leaderEmail, members);
    msg('Application received. Organizers will review your crew.', 'ok');
    document.querySelectorAll('#register input').forEach(i => i.value = '');
    const t = $('#toast'); t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 3600);
  } catch (e) { msg('Registration failed: ' + (e.message || 'try again'), 'err'); }
};
render();
Store.init(e => { if (!Store.ready) msg(e, 'err'); })
  .catch(e => { msg('Could not connect to Supabase: ' + e.message, 'err'); });
