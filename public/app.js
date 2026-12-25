const state = {
  session: null,
  view: 'landing',
  selectedTeamId: null,
  dash: null,
  tab: 'personal'
};

const $ = (id) => document.getElementById(id);

function applyTheme(theme) {
  const isLight = theme === 'light';
  document.body.classList.toggle('light-mode', isLight);
  localStorage.setItem('tp_theme', isLight ? 'light' : 'dark');
  const btn = $('themeToggleBtn');
  if (btn) btn.textContent = isLight ? 'Dark Mode' : 'Light Mode';
}

function initTheme() {
  const saved = localStorage.getItem('tp_theme') || 'dark';
  applyTheme(saved);
}

function toggleTheme() {
  const next = document.body.classList.contains('light-mode') ? 'dark' : 'light';
  applyTheme(next);
}

function showToast(msg, isError = false) {
  const el = $('toastBanner');
  el.textContent = msg;
  el.className = `toast ${isError ? 'error' : ''}`;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add('hidden'), 3600);
}

async function api(url, opts = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (m) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

function getJoinParams() {
  const p = new URLSearchParams(window.location.search);
  const isJoinPath = window.location.pathname.startsWith('/join');
  return {
    team: p.get('team') || '',
    code: p.get('code') || '',
    via: p.get('via') || (p.get('code') ? 'qr' : 'code'),
    directJoin: isJoinPath || Boolean(p.get('code'))
  };
}

function renderChrome() {
  const nav = $('navLinks');
  const auth = $('authActions');
  const isLight = document.body.classList.contains('light-mode');
  const themeBtn = `<button class="btn btn-dark btn-sm" id="themeToggleBtn" type="button">${isLight ? 'Dark Mode' : 'Light Mode'}</button>`;

  if (!state.session) {
    nav.innerHTML = `
      <button class="nav-btn ${state.view === 'landing' ? 'active' : ''}" data-go="landing">Home</button>
      <button class="nav-btn ${state.view === 'team-join' ? 'active' : ''}" data-go="team-join">Join Team</button>
      <button class="nav-btn ${state.view === 'manager-auth' ? 'active' : ''}" data-go="manager-auth">Manager</button>
    `;
    auth.innerHTML = `
      ${themeBtn}
      <button class="btn btn-gold-outline btn-sm" id="topMgrBtn" type="button">Manager Login →</button>
    `;
    $('topMgrBtn').onclick = () => { state.view = 'manager-auth'; renderChrome(); renderView(); };
  } else if (state.session.kind === 'manager') {
    nav.innerHTML = `<button class="nav-btn active" data-go="manager-home">My Teams</button>`;
    auth.innerHTML = `
      ${themeBtn}
      <span class="chip chip-gold">${esc(state.session.user.name)}</span>
      <button class="btn btn-dark btn-sm" id="logoutBtn" type="button">Logout</button>
    `;
    $('logoutBtn').onclick = logout;
  } else {
    nav.innerHTML = `<button class="nav-btn active" data-go="team-dash">${esc(state.session.member.team_name)}</button>`;
    auth.innerHTML = `
      ${themeBtn}
      <span class="chip chip-ok">${esc(state.session.member.member_name)}</span>
      <button class="btn btn-dark btn-sm" id="logoutBtn" type="button">Logout</button>
    `;
    $('logoutBtn').onclick = logout;
  }

  nav.querySelectorAll('[data-go]').forEach((b) => {
    b.onclick = () => { state.view = b.dataset.go; renderChrome(); renderView(); };
  });
}

async function logout() {
  await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
  state.session = null;
  state.dash = null;
  state.view = 'landing';
  renderChrome();
  renderView();
}

async function loadTeamDash(teamId) {
  state.selectedTeamId = teamId;
  state.dash = await api(`/api/teams/${teamId}/dashboard`);
  state.view = 'team-dash';
  renderChrome();
  renderView();
}

function renderView() {
  const root = $('appRoot');
  const qp = getJoinParams();

  if (!state.session && state.view === 'landing') {
    root.innerHTML = `
      <section class="hero-center">
        <div class="eyebrow-pill"><span class="dot"></span> All-in-One Team Operations Platform</div>
        <h1>Your Teams Deserve <span>The Right Pulse</span></h1>
        <p class="hero-sub">
          Create teams with auto-generated Team Codes and direct <code>/join</code> QR codes. Give every member a focused Personal Task view synced live with the Global Sheet and Auto-Rebalance engine.
        </p>
        <div class="hero-ctas">
          <button class="btn btn-gold" id="heroMgrBtn" type="button">Manager Login →</button>
          <button class="btn btn-dark" id="heroTeamBtn" type="button">Login as a Team →</button>
        </div>
      </section>

      <section class="impact-box">
        <h2>Built for Real Execution</h2>
        <p>Instant onboarding, clear task ownership, and balanced workloads</p>
        <div class="stats-row">
          <div><div class="stat-num">1-Scan</div><div class="stat-label">Direct QR Onboarding</div></div>
          <div><div class="stat-num">2-View</div><div class="stat-label">Personal &amp; Global Sheet</div></div>
          <div><div class="stat-num">Auto</div><div class="stat-label">Workload Rebalance</div></div>
          <div><div class="stat-num">Live</div><div class="stat-label">Activity Timeline</div></div>
        </div>
      </section>

      <section class="grid-2">
        <div class="feature-card">
          <span class="num">01</span>
          <h3>Instant Team Codes &amp; QR</h3>
          <p>Managers create a team to auto-generate a unique code and a downloadable QR pointing straight to <code>/join</code>.</p>
        </div>
        <div class="feature-card">
          <span class="num">02</span>
          <h3>Scoped Personal Tasks</h3>
          <p>Every team member logs in with name and email and sees only the tasks assigned directly to them.</p>
        </div>
        <div class="feature-card">
          <span class="num">03</span>
          <h3>Synced Global Sheet</h3>
          <p>Toggling a task from Not Completed Yet to Completed updates the shared team sheet and audit log instantly.</p>
        </div>
        <div class="feature-card">
          <span class="num">04</span>
          <h3>Smart Auto-Rebalance</h3>
          <p>When a member is overloaded before deadlines, redistribute pending tasks to lighter teammates in one click.</p>
        </div>
      </section>

      <section class="grid-2">
        <div class="gate-card">
          <div class="gate-icon">M</div>
          <h3>Create &amp; Manage a Team</h3>
          <p>Launch a new team workspace, download the invite QR, assign tasks with deadlines, and balance workloads.</p>
          <ul class="gate-bullets">
            <li>Auto-generated Team Code &amp; QR PNG</li>
            <li>Global task sheet &amp; member capacity view</li>
            <li>One-click Auto-Rebalance engine</li>
          </ul>
          <button class="btn btn-gold btn-rect" id="cardMgrBtn" type="button">Open Manager Console →</button>
        </div>
        <div class="gate-card">
          <div class="gate-icon">T</div>
          <h3>Login as a Team</h3>
          <p>Scan your manager's QR code or enter your Team Name and Code manually to jump straight into your tasks.</p>
          <ul class="gate-bullets">
            <li>No password setup needed for members</li>
            <li>Personal view for your assigned tasks</li>
            <li>Live status toggle syncs with the team</li>
          </ul>
          <button class="btn btn-dark btn-rect" id="cardTeamBtn" type="button">Join With Code or QR →</button>
        </div>
      </section>
    `;
    $('heroMgrBtn').onclick = $('cardMgrBtn').onclick = () => { state.view = 'manager-auth'; renderChrome(); renderView(); };
    $('heroTeamBtn').onclick = $('cardTeamBtn').onclick = () => { state.view = 'team-join'; renderChrome(); renderView(); };
    return;
  }

  if (!state.session && state.view === 'manager-auth') {
    root.innerHTML = `
      <div class="head-row">
        <div>
          <span class="kicker">Manager Console</span>
          <h2>Sign In or Create Manager Account</h2>
        </div>
        <button class="btn btn-dark btn-sm" id="backHome" type="button">← Back</button>
      </div>
      <div class="grid-2">
        <div class="surface-box">
          <h3>Manager Login</h3>
          <form id="mgrLoginForm" class="form-grid">
            <div class="field full"><label>Email</label><input name="email" type="email" required /></div>
            <div class="field full"><label>Password</label><input name="password" type="password" required minlength="6" /></div>
            <div class="field full"><button class="btn btn-gold btn-rect" type="submit">Login</button></div>
          </form>
        </div>
        <div class="surface-box">
          <h3>Create Account</h3>
          <form id="mgrSignupForm" class="form-grid">
            <div class="field full"><label>Full Name</label><input name="name" required placeholder="Aryan Sangwan" /></div>
            <div class="field full"><label>Email</label><input name="email" type="email" required /></div>
            <div class="field full"><label>Password</label><input name="password" type="password" required minlength="6" /></div>
            <div class="field full"><button class="btn btn-gold-outline btn-rect" type="submit">Create Manager Account</button></div>
          </form>
        </div>
      </div>
    `;
    $('backHome').onclick = () => { state.view = 'landing'; renderChrome(); renderView(); };
    $('mgrLoginForm').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const res = await api('/api/auth/manager/login', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
        state.session = { kind: 'manager', user: res.user, teams: res.teams };
        state.view = 'manager-home';
        renderChrome(); renderView();
      } catch (err) { showToast(err.message, true); }
    };
    $('mgrSignupForm').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const res = await api('/api/auth/manager/signup', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
        state.session = { kind: 'manager', user: res.user, teams: [] };
        state.view = 'manager-home';
        renderChrome(); renderView();
      } catch (err) { showToast(err.message, true); }
    };
    return;
  }

  if (!state.session && state.view === 'team-join') {
    root.innerHTML = `
      <div class="head-row">
        <div>
          <span class="kicker">${qp.via === 'qr' ? 'Direct QR Entry' : 'Team Onboarding'}</span>
          <h2>Login as a Team</h2>
        </div>
        <button class="btn btn-dark btn-sm" id="backHome" type="button">← Back</button>
      </div>
      <div class="surface-box" style="max-width:620px;margin:0 auto;">
        <form id="joinForm" class="form-grid">
          <div class="field"><label>Team Name</label><input name="team_name" required value="${esc(qp.team)}" placeholder="Event Ops Team" /></div>
          <div class="field"><label>Team Code</label><input name="team_code" required value="${esc(qp.code)}" placeholder="TP-8K4M2A" /></div>
          <div class="field"><label>Your Name</label><input name="member_name" required placeholder="Aryan" /></div>
          <div class="field"><label>Your Email</label><input name="member_email" type="email" required placeholder="aryan@example.com" /></div>
          <div class="field full"><button class="btn btn-gold btn-rect" type="submit">Enter Team Workspace →</button></div>
        </form>
      </div>
    `;
    $('backHome').onclick = () => { state.view = 'landing'; renderChrome(); renderView(); };
    $('joinForm').onsubmit = async (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target));
      fd.joined_via = qp.via;
      try {
        const res = await api('/api/auth/team-join', { method: 'POST', body: JSON.stringify(fd) });
        state.session = { kind: 'member', member: res.member };
        state.tab = 'personal';
        await loadTeamDash(res.member.team_id);
        showToast(`Welcome to ${res.member.team_name}!`);
      } catch (err) { showToast(err.message, true); }
    };
    return;
  }

  if (state.session?.kind === 'manager' && state.view === 'manager-home') {
    const teams = state.session.teams || [];
    root.innerHTML = `
      <div class="head-row">
        <div>
          <span class="kicker">Manager Console</span>
          <h2>My Teams</h2>
        </div>
      </div>
      <form id="createTeamForm" class="row-actions" style="margin-bottom:24px;">
        <input name="name" required placeholder="Team Name (e.g. Ops Crew)" style="min-width:260px;background:var(--surface);border:1px solid var(--border);color:var(--text);padding:11px 13px;border-radius:10px;" />
        <button class="btn btn-gold btn-rect" type="submit">+ Create a Team</button>
      </form>
      <div class="cards-grid">
        ${teams.length ? teams.map((t) => `
          <article class="surface-box">
            <span class="chip chip-gold">Code: ${esc(t.code)}</span>
            <h3 style="margin:12px 0 14px;">${esc(t.name)}</h3>
            <button class="btn btn-gold-outline btn-sm btn-rect" data-open-team="${t.id}">Open Team Dashboard →</button>
          </article>
        `).join('') : `<p class="muted">No teams created yet.</p>`}
      </div>
    `;
    $('createTeamForm').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const res = await api('/api/teams', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
        state.session.teams = [res.team, ...(state.session.teams || [])];
        showToast(`Team created · Code ${res.team.code}`);
        renderView();
      } catch (err) { showToast(err.message, true); }
    };
    root.querySelectorAll('[data-open-team]').forEach((b) => {
      b.onclick = () => { state.tab = 'global'; loadTeamDash(Number(b.dataset.openTeam)); };
    });
    return;
  }

  if (state.view === 'team-dash' && state.dash) {
    const { team, members, tasks, logs } = state.dash;
    const isMgr = state.session.kind === 'manager';
    const myMemberId = state.session.member?.id;
    const joinUrl = `${window.location.origin}/join?team=${encodeURIComponent(team.name)}&code=${encodeURIComponent(team.code)}&via=qr`;
    const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=260x260&data=${encodeURIComponent(joinUrl)}`;
    const personalTasks = isMgr ? tasks : tasks.filter((t) => t.assigned_to_member_id === myMemberId);

    root.innerHTML = `
      <div class="head-row">
        <div>
          ${isMgr ? `<button class="btn btn-dark btn-sm" id="backTeamsBtn" type="button">← My Teams</button>` : ''}
          <h2>${esc(team.name)}</h2>
          <div class="row-actions" style="margin-top:8px;">
            <span class="chip chip-gold">Code: ${esc(team.code)}</span>
            <span class="chip">${members.length} Members</span>
            <span class="chip chip-ok">${tasks.filter((t) => t.status === 'Completed').length}/${tasks.length} Completed</span>
          </div>
        </div>
        ${isMgr ? `<button class="btn btn-gold btn-sm" id="rebalanceBtn" type="button">Auto-Rebalance Workload</button>` : ''}
      </div>

      ${isMgr ? `
        <div class="qr-strip">
          <img src="${qrSrc}" alt="Team Join QR Code" />
          <div>
            <strong>Direct Team Join QR</strong>
            <p class="muted" style="margin:6px 0 12px;font-size:0.9rem;">Opens <code>/join</code> straight into Login as a Team.</p>
            <div class="row-actions">
              <a class="btn btn-gold btn-sm" href="${qrSrc}" download="TeamPulse-${esc(team.code)}-QR.png" target="_blank">Download QR</a>
              <button class="btn btn-dark btn-sm" id="copyLinkBtn" type="button">Copy /join Link</button>
            </div>
          </div>
        </div>
      ` : ''}

      <div class="view-tabs">
        ${!isMgr ? `<button class="tab-pill ${state.tab === 'personal' ? 'active' : ''}" data-tab="personal">My Tasks (${personalTasks.length})</button>` : ''}
        <button class="tab-pill ${state.tab === 'global' ? 'active' : ''}" data-tab="global">Global Sheet (${tasks.length})</button>
        <button class="tab-pill ${state.tab === 'workload' ? 'active' : ''}" data-tab="workload">Workload</button>
        <button class="tab-pill ${state.tab === 'logs' ? 'active' : ''}" data-tab="logs">Activity</button>
      </div>

      ${state.tab === 'personal' && !isMgr ? `
        <div class="sheet-frame">
          <div class="sheet-top"><span>Personal Scoped Tasks</span><span class="chip chip-ok">Member View</span></div>
          <div class="rows-stack">
            ${personalTasks.length ? personalTasks.map((t) => `
              <div class="item-row">
                <div>
                  <strong>${esc(t.title)}</strong>
                  ${t.details ? `<div class="muted" style="font-size:0.86rem;">${esc(t.details)}</div>` : ''}
                  <div class="row-actions" style="margin-top:6px;">
                    <span class="chip">${esc(t.deadline || 'No deadline')}</span>
                    <span class="chip ${t.status === 'Completed' ? 'chip-ok' : 'chip-warn'}">${esc(t.status)}</span>
                    ${t.rebalanced_count > 0 ? `<span class="chip chip-gold">Rebalanced</span>` : ''}
                  </div>
                </div>
                <button class="btn btn-sm ${t.status === 'Completed' ? 'btn-dark' : 'btn-gold'}" data-toggle="${t.id}" data-next="${t.status === 'Completed' ? 'Not Completed Yet' : 'Completed'}">
                  ${t.status === 'Completed' ? 'Not Completed Yet' : 'Mark Completed'}
                </button>
              </div>
            `).join('') : `<p class="muted" style="padding:12px;">No tasks assigned to you yet.</p>`}
          </div>
        </div>
      ` : ''}

      ${state.tab === 'global' ? `
        ${isMgr ? `
          <form id="addTaskForm" class="surface-box form-grid" style="margin-bottom:18px;">
            <div class="field"><label>Task Title</label><input name="title" required placeholder="Bring tea / Stage setup" /></div>
            <div class="field"><label>Assign To</label>
              <select name="assigned_to_member_id">
                <option value="">Unassigned</option>
                ${members.map((m) => `<option value="${m.id}">${esc(m.member_name)} (${esc(m.member_email)})</option>`).join('')}
              </select>
            </div>
            <div class="field"><label>Deadline</label><input name="deadline" placeholder="Today 5:00 PM" /></div>
            <div class="field"><label>Priority</label><select name="priority"><option>Low</option><option selected>Medium</option><option>High</option></select></div>
            <div class="field full"><label>Details</label><input name="details" placeholder="Optional instructions" /></div>
            <div class="field full"><button class="btn btn-gold btn-sm btn-rect" type="submit">+ Assign Task</button></div>
          </form>
        ` : ''}
        <div class="sheet-frame">
          <div class="sheet-top"><span>Global Team Task Sheet</span><span class="chip">${tasks.length} Tasks</span></div>
          <div class="rows-stack">
            ${tasks.length ? tasks.map((t) => `
              <div class="item-row">
                <div>
                  <strong>${esc(t.title)}</strong>
                  <div class="muted" style="font-size:0.86rem;">Assignee: <strong>${esc(t.assignee_name || 'Unassigned')}</strong> · Deadline: ${esc(t.deadline || '—')}</div>
                  ${t.rebalanced_count > 0 ? `<span class="chip chip-gold" style="margin-top:6px;">Rebalanced ${t.rebalanced_count}x</span>` : ''}
                </div>
                <span class="chip ${t.status === 'Completed' ? 'chip-ok' : 'chip-warn'}">${esc(t.status)}</span>
              </div>
            `).join('') : `<p class="muted" style="padding:12px;">No tasks created yet.</p>`}
          </div>
        </div>
      ` : ''}

      ${state.tab === 'workload' ? `
        <div class="cards-grid">
          ${members.map((m) => {
            const active = tasks.filter((t) => t.assigned_to_member_id === m.id && t.status !== 'Completed').length;
            const done = tasks.filter((t) => t.assigned_to_member_id === m.id && t.status === 'Completed').length;
            const pct = Math.min(100, active * 25);
            return `
              <div class="surface-box">
                <strong>${esc(m.member_name)}</strong>
                <div class="muted" style="font-size:0.84rem;">${esc(m.member_email)} · via ${esc(m.joined_via)}</div>
                <div class="row-actions" style="margin-top:8px;"><span class="chip chip-warn">${active} Pending</span><span class="chip chip-ok">${done} Done</span></div>
                <div class="meter ${active >= 3 ? 'hot' : ''}"><i style="width:${pct}%"></i></div>
              </div>
            `;
          }).join('') || `<p class="muted">No members joined yet.</p>`}
        </div>
      ` : ''}

      ${state.tab === 'logs' ? `
        <div class="sheet-frame">
          <div class="sheet-top"><span>Activity Timeline</span><span class="chip">${logs.length} Events</span></div>
          <div class="rows-stack">
            ${logs.map((l) => `
              <div class="item-row">
                <div><strong>${esc(l.actor_name)}</strong> — ${esc(l.action)}</div>
                <span class="muted" style="font-size:0.82rem;">${new Date(l.created_at).toLocaleString()}</span>
              </div>
            `).join('') || `<p class="muted" style="padding:12px;">No activity yet.</p>`}
          </div>
        </div>
      ` : ''}
    `;

    if ($('backTeamsBtn')) $('backTeamsBtn').onclick = () => { state.view = 'manager-home'; renderView(); };
    if ($('copyLinkBtn')) $('copyLinkBtn').onclick = () => { navigator.clipboard.writeText(joinUrl); showToast('Direct /join link copied!'); };
    if ($('rebalanceBtn')) $('rebalanceBtn').onclick = async () => {
      try {
        const res = await api(`/api/teams/${team.id}/rebalance`, { method: 'POST' });
        showToast(res.message);
        loadTeamDash(team.id);
      } catch (err) { showToast(err.message, true); }
    };
    root.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => { state.tab = b.dataset.tab; renderView(); }; });
    root.querySelectorAll('[data-toggle]').forEach((b) => {
      b.onclick = async () => {
        try {
          await api(`/api/tasks/${b.dataset.toggle}/toggle`, { method: 'POST', body: JSON.stringify({ status: b.dataset.next }) });
          showToast(`Updated: ${b.dataset.next}`);
          loadTeamDash(team.id);
        } catch (err) { showToast(err.message, true); }
      };
    });
    if ($('addTaskForm')) $('addTaskForm').onsubmit = async (e) => {
      e.preventDefault();
      try {
        await api(`/api/teams/${team.id}/tasks`, { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
        showToast('Task assigned!');
        loadTeamDash(team.id);
      } catch (err) { showToast(err.message, true); }
    };
  }
}

document.addEventListener('click', (e) => {
  const btn = e.target.closest('#themeToggleBtn');
  if (btn) toggleTheme();
});

$('brandHomeBtn').onclick = () => {
  if (!state.session) { state.view = 'landing'; renderChrome(); renderView(); }
  else if (state.session.kind === 'manager') { state.view = 'manager-home'; renderView(); }
  else loadTeamDash(state.session.member.team_id);
};

async function boot() {
  initTheme();
  const qp = getJoinParams();
  if (qp.directJoin) state.view = 'team-join';
  try {
    const res = await api('/api/session');
    if (res.session && !qp.directJoin) {
      state.session = res.session;
      if (res.session.kind === 'manager') state.view = 'manager-home';
      else await loadTeamDash(res.session.member.team_id);
    }
  } catch {}
  renderChrome();
  renderView();
}

boot();
