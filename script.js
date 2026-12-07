/* ============ CONFIG – edit these ============ */
const CONFIG = {
  EVENT_DATE: new Date(2026, 11, 12, 8, 30),  // year, month (0 = Jan), day, hour, minute
  MEMBERS_PER_TEAM: 4
};
/* ============================================= */
const $ = s => document.querySelector(s);
const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };
const prefersReducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Scroll & motion ---------- */
addEventListener('load', () => setTimeout(() => $('#splash').classList.add('done'), 2200));
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .15 });
const watch = () => document.querySelectorAll('.reveal:not(.in)').forEach(n => io.observe(n));
const counters = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; counters.unobserve(e.target);
  const n = +e.target.dataset.n, t0 = performance.now(); (function s(t) { const p = Math.min((t - t0) / 1200, 1); e.target.textContent = Math.round(n * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(s); })(t0); }), { threshold: .6 });
document.querySelectorAll('[data-n]').forEach(n => { if (n.tagName === 'B') counters.observe(n); });
function onScroll() {
  const y = scrollY, max = document.documentElement.scrollHeight - innerHeight;
  $('#progress').style.width = (y / max * 100) + '%'; $('#nav').classList.toggle('s', y > 40);
  const hi = $('#heroIn'); if (y < innerHeight) { hi.style.transform = prefersReducedMotion ? 'none' : `translateY(${y * .35}px)`; hi.style.opacity = prefersReducedMotion ? 1 : 1 - y / (innerHeight * .8); }
  const heroStill = $('#heroStill'); if (heroStill) heroStill.style.transform = prefersReducedMotion ? 'none' : `translate3d(0, ${Math.min(y * .14, 110)}px, 0) scale(1.08)`;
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

/* ---------- Quiet, interaction-triggered studio cues ---------- */
const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
let cueContext;
let launchCuePlayed = false;

function getCueContext() {
  if (!AudioContextConstructor) return null;
  if (!cueContext) cueContext = new AudioContextConstructor();
  return cueContext;
}

function playFieldClick() {
  const context = getCueContext();
  if (!context) return;
  if (context.state === 'suspended') context.resume();
  const oscillator = context.createOscillator(), gain = context.createGain(), now = context.currentTime;
  oscillator.type = 'sine';
  oscillator.frequency.setValueAtTime(1150, now);
  oscillator.frequency.exponentialRampToValueAtTime(720, now + .025);
  gain.gain.setValueAtTime(.025, now);
  gain.gain.exponentialRampToValueAtTime(.0001, now + .03);
  oscillator.connect(gain); gain.connect(context.destination);
  oscillator.start(now); oscillator.stop(now + .03);
}

function playCameraShutter(strength = 1) {
  const context = getCueContext();
  if (!context) return;
  launchCuePlayed = true;
  if (context.state === 'suspended') context.resume();
  const now = context.currentTime;
  const click = context.createOscillator(), clickGain = context.createGain();
  click.type = 'triangle';
  click.frequency.setValueAtTime(1450, now);
  click.frequency.exponentialRampToValueAtTime(520, now + .035);
  clickGain.gain.setValueAtTime(.05 * strength, now);
  clickGain.gain.exponentialRampToValueAtTime(.0001, now + .04);
  click.connect(clickGain); clickGain.connect(context.destination);
  click.start(now); click.stop(now + .04);

  const buffer = context.createBuffer(1, Math.floor(context.sampleRate * .085), context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length);
  const noise = context.createBufferSource(), filter = context.createBiquadFilter(), noiseGain = context.createGain();
  filter.type = 'highpass'; filter.frequency.value = 900;
  noiseGain.gain.setValueAtTime(.025 * strength, now);
  noiseGain.gain.exponentialRampToValueAtTime(.0001, now + .085);
  noise.buffer = buffer;
  noise.connect(filter); filter.connect(noiseGain); noiseGain.connect(context.destination);
  noise.start(now); noise.stop(now + .085);
}

async function tryLaunchShutter() {
  if (launchCuePlayed) return;
  const context = getCueContext();
  if (!context) return;
  if (context.state === 'suspended') {
    try {
      await context.resume();
    } catch (error) {
      if (error instanceof DOMException && error.name === 'NotAllowedError') return;
      throw error;
    }
  }
  if (context.state === 'running' && !launchCuePlayed) playCameraShutter(2);
}

function requestLaunchShutter() {
  tryLaunchShutter().catch(error => console.error('Could not play launch shutter:', error));
}

addEventListener('load', () => {
  requestLaunchShutter();
  document.addEventListener('pointerdown', requestLaunchShutter, { once: true, capture: true });
  document.addEventListener('keydown', requestLaunchShutter, { once: true, capture: true });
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
document.querySelectorAll('#register input').forEach(input => {
  let pointerCue = false;
  input.addEventListener('pointerdown', () => {
    pointerCue = true;
    playFieldClick();
  });
  input.addEventListener('focus', () => {
    if (pointerCue) {
      pointerCue = false;
      return;
    }
    playFieldClick();
  });
  input.addEventListener('pointerup', () => { pointerCue = false; });
  input.addEventListener('pointercancel', () => { pointerCue = false; });
});
document.querySelector('.hero .btn[href="#register"]').addEventListener('click', () => playCameraShutter());
const val = id => $('#' + id).value.trim();
const msg = (t, c) => { const m = $('#msg'); m.textContent = t || ''; m.className = 'msg ' + (c || ''); };
const insta = v => { v = v.replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^@/, '').replace(/[/?#].*$/, ''); return /^[A-Za-z0-9._]{1,30}$/.test(v) ? v : (v ? null : ''); };
const site = v => { if (!v) return ''; if (!/^https?:\/\//i.test(v)) v = 'https://' + v; v = v.replace(/^http:\/\//i, 'https://'); try { return new URL(v).protocol === 'https:' ? v : null; } catch (e) { return null; } };

function render() {
  const sub = $('#submit'); sub.disabled = !Store.ready;
  sub.textContent = 'CREATE REGISTRATION';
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
    msg('Crew registration received. Organizers will follow up with your team.', 'ok');
    document.querySelectorAll('#register input').forEach(i => i.value = '');
    const t = $('#toast'); t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 3600);
  } catch (e) { msg('Registration failed: ' + (e.message || 'try again'), 'err'); }
};
render();
Store.init(e => { if (!Store.ready) msg(e, 'err'); })
  .catch(e => { msg('Could not connect to Supabase: ' + e.message, 'err'); });
