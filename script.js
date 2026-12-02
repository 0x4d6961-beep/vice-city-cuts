/* ============ CONFIG – edit these ============ */
const CONFIG = {
  EVENT_DATE: new Date(2026, 11, 12, 9, 0),  // year, month (0 = Jan), day, hour, minute
  MEMBERS_PER_TEAM: 4,
  VIDEO_SRC: ""   // e.g. "assets/background.mp4" – optional video replaces the SVG illustration
};
/* ============================================= */
const $ = s => document.querySelector(s);
const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };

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
  const hi = $('#heroIn'); if (y < innerHeight) { hi.style.transform = `translateY(${y * .35}px)`; hi.style.opacity = 1 - y / (innerHeight * .8); }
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

/* ---------- Supabase backend ---------- */
const Store = {
  client: null, admin: false, ready: false, onApplications: null,
  async init(onApplications, onErr) {
    this.onApplications = onApplications;
    if (!window.supabase || !window.VCC_SUPABASE_URL || !window.VCC_SUPABASE_ANON_KEY) {
      onErr('Supabase is not configured yet. Add the project URL and publishable key as described in README.md.');
      return;
    }
    this.client = window.supabase.createClient(window.VCC_SUPABASE_URL, window.VCC_SUPABASE_ANON_KEY);
    const { data, error } = await this.client.auth.getSession();
    if (error) throw error;
    await this.syncAdmin(data.session, onErr);
    this.ready = true;
    render();
    this.client.auth.onAuthStateChange((_event, session) => {
      setTimeout(() => this.syncAdmin(session, onErr).catch(error => onErr('Organizer access check failed: ' + error.message)), 0);
    });
  },
  async syncAdmin(session, onErr) {
    this.admin = false;
    this.onApplications([]);
    if (session) {
      const { data, error } = await this.client.rpc('is_vcc_admin');
      if (error) throw error;
      this.admin = data === true;
      if (this.admin) await this.refreshApplications();
    }
    renderAdmin();
    $('#adminLogoutButton').hidden = !session;
    $('#adminCredentials').hidden = !!session;
    if (session && !this.admin) onErr('This account is not authorized as an organizer.');
  },
  async refreshApplications() {
    const { data, error } = await this.client.rpc('admin_list_teams');
    if (error) throw error;
    this.onApplications(Array.isArray(data) ? data : []);
  },
  async register(name, members) {
    const { error } = await this.client.rpc('register_team', { p_name: name, p_members: members });
    if (error) throw error;
    if (this.admin) await this.refreshApplications();
  },
  async setStatus(id, status) {
    const { error } = await this.client.rpc('admin_set_team_status', { p_team_id: id, p_status: status });
    if (error) throw error;
    await this.refreshApplications();
  },
  async signIn(email, password) {
    const { error } = await this.client.auth.signInWithPassword({ email, password });
    if (error) throw error;
  },
  async signOut() {
    const { error } = await this.client.auth.signOut();
    if (error) throw error;
  },
  async download(name, text) {
    const a = el('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = name; a.click();
    URL.revokeObjectURL(a.href);
  }
};

/* ---------- Form ---------- */
const N = CONFIG.MEMBERS_PER_TEAM; let applications = [];
(function buildForm() {
  const box = $('#members');
  for (let i = 0; i < N; i++) {
    const m = el('div', 'm'); m.append(el('h4', '', i ? 'MEMBER ' + (i + 1) : 'MEMBER 1 · LEADER'));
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
  sub.textContent = 'REGISTER TEAM';
  watch(); renderAdmin();
}
function renderAdmin() {
  $('#admin').hidden = !Store.admin && !/[?&]admin(?:=|&|$)/.test(location.search);
  $('#adminPanel').hidden = !Store.admin;
  $('#adminLoginButton').disabled = !Store.ready || Store.admin;
  if (!Store.admin) return;
  const tb = $('#adminTable'); tb.textContent = '';
  const h = el('tr'); ['Team', 'Status', 'Members & private contacts', 'Decision'].forEach(x => h.append(el('th', '', x))); tb.append(h);
  applications.forEach(t => {
    const r = el('tr'), teamCell = el('td'), membersCell = el('td'), actions = el('td');
    teamCell.append(el('strong', '', t.name), el('br'), el('small', '', new Date(t.at).toLocaleString()));
    t.members.forEach(m => {
      const row = el('div', 'admin-member');
      row.textContent = m.name + ' · ' + m.contact + (m.insta ? ' · @' + m.insta.replace(/^@/, '') : '') + (m.site ? ' · ' + m.site : '');
      membersCell.append(row);
    });
    r.append(teamCell, el('td', '', t.status.replace('_', ' ')), membersCell);
    const choices = t.status === 'selected'
      ? [['pending', 'UNSELECT'], ['not_selected', 'DECLINE']]
      : [['selected', 'SELECT'], ['not_selected', 'DECLINE']];
    choices.forEach(([status, label]) => {
      const b = el('button', 'btn ghost decision', label);
      b.onclick = async () => {
        b.disabled = true;
        try { await Store.setStatus(t.id, status); }
        catch (e) { $('#adminMsg').textContent = 'Could not update selection: ' + e.message; b.disabled = false; }
      };
      actions.append(b);
    });
    r.append(actions); tb.append(r);
  });
}
$('#csv').onclick = () => {
  const q = s => '"' + String(s == null ? '' : s).replace(/"/g, '""') + '"'; const rows = [['Team', 'Member', 'Contact', 'Instagram', 'Website', 'Status']];
  applications.forEach(t => t.members.forEach(m => rows.push([t.name, m.name, m.contact, m.insta, m.site, t.status])));
  Store.download('vice-city-cuts-teams.csv', rows.map(r => r.map(q).join(',')).join('\n'));
};
$('#submit').onclick = async () => {
  const name = val('teamName'); if (!name) return msg('Give your team a name.', 'err');
  const members = [];
  for (let i = 0; i < N; i++) {
    const nm = val('m' + i + 'name'), ct = val('m' + i + 'contact'), ig = insta(val('m' + i + 'insta')), ws = site(val('m' + i + 'site'));
    if (!nm || !ct) return msg('Member ' + (i + 1) + ': name and phone/email are required.', 'err');
    if (ig === null) return msg('Member ' + (i + 1) + ': Instagram handle looks invalid.', 'err');
    if (ws === null) return msg('Member ' + (i + 1) + ': website must be a valid https:// link.', 'err');
    members.push({ name: nm, contact: ct, insta: ig, site: ws });
  }
  try {
    await Store.register(name, members);
    msg('Application received. Organizers will select the final crews.', 'ok');
    document.querySelectorAll('#register input').forEach(i => i.value = '');
    const t = $('#toast'); t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 3600);
  } catch (e) { msg('Registration failed: ' + (e.message || 'try again'), 'err'); }
};
$('#adminLoginButton').onclick = async () => {
  const status = $('#adminMsg'); status.textContent = '';
  try { await Store.signIn($('#adminEmail').value.trim(), $('#adminPassword').value); }
  catch (e) { status.textContent = 'Sign-in failed: ' + e.message; }
};
$('#adminLogoutButton').onclick = async () => {
  try { await Store.signOut(); $('#adminPassword').value = ''; }
  catch (e) { $('#adminMsg').textContent = 'Sign-out failed: ' + e.message; }
};
render();
Store.init(t => { applications = t; renderAdmin(); },
  e => { $('#adminMsg').textContent = e; if (!Store.ready) msg(e, 'err'); }
).catch(e => { msg('Could not connect to Supabase: ' + e.message, 'err'); $('#adminMsg').textContent = e.message; });
