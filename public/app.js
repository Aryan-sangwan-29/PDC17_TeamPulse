const state = {
  session: null,
  view: 'landing',
  selectedTeamId: null,
  dash: null,
  tab: 'personal'
};

const $ = (id) => document.getElementById(id);

function initTheme() {
  const saved = localStorage.getItem('tp_theme') || 'light';
  document.body.classList.toggle('dark-mode', saved === 'dark');
  syncThemeBtn();
}

function syncThemeBtn() {
  const btn = $('themeToggleBtn');
  if (!btn) return;
  const isDark = document.body.classList.contains('dark-mode');
  btn.textContent = isDark ? 'Daylight Mode' : 'Night Mode';
  btn.onclick = () => {
    const next = !document.body.classList.contains('dark-mode');
    document.body.classList.toggle('dark-mode', next);
    localStorage.setItem('tp_theme', next ? 'dark' : 'light');
    syncThemeBtn();
  };
}

function showToast(msg, isError = false) {
  const el = $('toastBanner');
  el.textContent = msg;
  el.className = `toast ${isError ? 'error' : ''}`;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add('hidden'), 3600);
}

async function api(url, opts = {}) {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) }, ...opts });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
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
  const isDark = document.body.classList.contains('dark-mode');
  const themeBtn = `<button class="btn btn-outline btn-sm" id="themeToggleBtn" type="button">${isDark ? 'Daylight Mode' : 'Night Mode'}</button>`;

  if (!state.session) {
    nav.innerHTML = `
      <button class="rail-btn ${state.view === 'landing' ? 'active' : ''}" data-go="landing">Overview</button>
      <button class="rail-btn ${state.view === 'team-join' ? 'active' : ''}" data-go="team-join">Login as a Team</button>
      <button class="rail-btn ${state.view === 'manager-auth' ? 'active' : ''}" data-go="manager-auth">Manager Portal</button>
    `;
    auth.innerHTML = themeBtn;
  } else if (state.session.kind === 'manager') {
    nav.innerHTML = `<button class="rail-btn active" data-go="manager-home">Teams Rail</button>`;
    auth.innerHTML = `
      <span class="chip chip-accent">${esc(state.session.user.name)}</span>
      ${themeBtn}
      <button class="btn btn-outline btn-sm" id="logoutBtn">Logout</button>
    `;
    $('logoutBtn').onclick = logout;
  } else {
    nav.innerHTML = `<button class="rail-btn active" data-go="team-dash">${esc(state.session.member.team_name)}</button>`;
    auth.innerHTML = `
      <span class="chip chip-ok">${esc(state.session.member.member_name)}</span>
      ${themeBtn}
      <button class="btn btn-outline btn-sm" id="logoutBtn">Logout</button>
    `;
    $('logoutBtn').onclick = logout;
  }

  syncThemeBtn();
  nav.querySelectorAll('[data-go]').forEach((b) => b.onclick = () => { state.view = b.dataset.go; renderChrome(); renderView(); });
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
      <section class="split-hero">
        <div>
          <span class="kicker">TeamPulse · Studio Rail</span>
          <h1>Scan QR, land on <em>Login as a Team</em>, balance every task.</h1>
          <p class="lead">
            Managers launch a team to get a unique code and a downloadable QR pointing straight to <code>/join</code>. Members enter their name and email to unlock their Personal Tasks alongside the Global Sheet.
          </p>
          <p class="lead">
            Toggle items between <strong>Not Completed Yet</strong> and <strong>Completed</strong> to sync the whole team, and run Auto-Rebalance whenever deadlines tighten.
          </p>
        </div>

        <aside class="dock-panel">
          <span class="chip chip-accent">Quick Gateways</span>
          <div>
            <strong>Manager Console</strong>
            <p class="muted" style="margin:4px 0 10px;font-size:0.9rem;">Create teams, download QR invites, assign tasks, and rebalance load.</p>
            <button class="btn btn-accent" style="width:100%;" id="openMgrBtn">Manager Login / Signup</button>
          </div>
          <hr style="border:0;border-top:1px solid var(--line);width:100%;margin:2px 0;" />
          <div>
            <strong>Direct Team Join</strong>
            <p class="muted" style="margin:4px 0 10px;font-size:0.9rem;">Have a Team Name & Code? Join straight into your workspace.</p>
            <button class="btn btn-violet" style="width:100%;" id="openTeamBtn">Login as a Team</button>
          </div>
        </aside>
      </section>
    `;
    $('openMgrBtn').onclick = () => { state.view = 'manager-auth'; renderChrome(); renderView(); };
    $('openTeamBtn').onclick = () => { state.view = 'team-join'; renderChrome(); renderView(); };
    return;
  }

  if (!state.session && state.view === 'manager-auth') {
    root.innerHTML = `
      <div class="head-row">
        <div>
          <span class="kicker">Manager Console</span>
          <h2>Sign In or Create Manager Account</h2>
        </div>
      </div>
      <div class="two-col">
        <div class="surface-box">
          <h3>Manager Login</h3>
          <form id="mgrLoginForm" class="form-grid">
            <div class="field full"><label>Email</label><input name="email" type="email" required /></div>
            <div class="field full"><label>Password</label><input name="password" type="password" required minlength="6" /></div>
            <div class="field full"><button class="btn btn-accent" type="submit">Login</button></div>
          </form>
        </div>
        <div class="surface-box">
          <h3>Create Account</h3>
          <form id="mgrSignupForm" class="form-grid">
            <div class="field full"><label>Full Name</label><input name="name" required placeholder="Aryan Sangwan" /></div>
            <div class="field full"><label>Email</label><input name="email" type="email" required /></div>
            <div class="field full"><label>Password</label><input name="password" type="password" required minlength="6" /></div>
            <div class="field full"><button class="btn btn-violet" type="submit">Create Manager Account</button></div>
          </form>
        </div>
      </div>
    `;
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
          <span class="kicker">${qp.via === 'qr' ? 'QR Scan Direct Entry' : 'Code Onboarding'}</span>
          <h2>Login as a Team</h2>
        </div>
      </div>
      <div class="surface-box" style="max-width:600px;">
        <form id="joinForm" class="form-grid">
          <div class="field"><label>Team Name</label><input name="team_name" required value="${esc(qp.team)}" placeholder="Prera Core" /></div>
          <div class="field"><label>Team Code</label><input name="team_code" required value="${esc(qp.code)}" placeholder="TP-8K4M2A" /></div>
          <div class="field"><label>Your Name</label><input name="member_name" required placeholder="Aryan" /></div>
          <div class="field"><label>Your Email</label><input name="member_email" type="email" required placeholder="aryan@example.com" /></div>
          <div class="field full"><button class="btn btn-violet" type="submit">Enter Team Workspace</button></div>
        </form>
      </div>
    `;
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
          <span class="kicker">Manager Rail</span>
          <h2>Your Teams</h2>
        </div>
      </div>
      <form id="createTeamForm" class="row-actions" style="margin-bottom:22px;">
        <input name="name" required placeholder="Team Name (e.g. Prera Event Ops)" style="min-width:260px;background:var(--surface);border:1px solid var(--line);color:var(--ink);padding:10px 12px;border-radius:12px;" />
        <button class="btn btn-accent" type="submit">+ Create a Team</button>
      </form>
      <div class="cards-grid">
        ${teams.length ? teams.map((t) => `
          <article class="surface-box">
            <span class="chip chip-accent">Code: ${esc(t.code)}</span>
            <h3 style="margin:10px 0 12px;">${esc(t.name)}</h3>
            <button class="btn btn-violet btn-sm" data-open-team="${t.id}">Open Workspace</button>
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
    root.querySelectorAll('[data-open-team]').forEach((b) => b.onclick = () => {
      state.tab = 'global';
      loadTeamDash(Number(b.dataset.openTeam));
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
          ${isMgr ? `<button class="btn btn-outline btn-sm" id="backTeamsBtn">← Teams</button>` : ''}
          <h2>${esc(team.name)}</h2>
          <div class="row-actions" style="margin-top:8px;">
            <span class="chip chip-accent">Code: ${esc(team.code)}</span>
            <span class="chip">${members.length} Members</span>
            <span class="chip chip-ok">${tasks.filter((t) => t.status === 'Completed').length}/${tasks.length} Done</span>
          </div>
        </div>
        ${isMgr ? `<button class="btn btn-accent btn-sm" id="rebalanceBtn">Auto-Rebalance Workload</button>` : ''}
      </div>

      ${isMgr ? `
        <div class="qr-strip">
          <img src="${qrSrc}" alt="Team Join QR Code" />
          <div>
            <strong>Direct Team Join QR</strong>
            <p class="muted" style="margin:6px 0 10px;font-size:0.9rem;">Opens <code>/join</code> straight into Login as a Team (no Vercel app shell).</p>
            <div class="row-actions">
              <a class="btn btn-accent btn-sm" href="${qrSrc}" download="TeamPulse-${esc(team.code)}-QR.png" target="_blank">Download QR</a>
              <button class="btn btn-outline btn-sm" id="copyLinkBtn" type="button">Copy /join Link</button>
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
                    <span class="chip ${t.status === 'Completed' ? 'chip-ok' : 'chip-accent'}">${esc(t.status)}</span>
                    ${t.rebalanced_count > 0 ? `<span class="chip">Rebalanced</span>` : ''}
                  </div>
                </div>
                <button class="btn btn-sm ${t.status === 'Completed' ? 'btn-outline' : 'btn-violet'}" data-toggle="${t.id}" data-next="${t.status === 'Completed' ? 'Not Completed Yet' : 'Completed'}">
                  ${t.status === 'Completed' ? 'Not Completed Yet' : 'Mark Completed'}
                </button>
              </div>
            `).join('') : `<p class="muted" style="padding:12px;">No tasks assigned to you yet.</p>`}
          </div>
        </div>
      ` : ''}

      ${state.tab === 'global' ? `
        ${isMgr ? `
          <form id="addTaskForm" class="surface-box form-grid" style="margin-bottom:16px;">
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
            <div class="field full"><button class="btn btn-accent btn-sm" type="submit">+ Assign Task</button></div>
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
                  ${t.rebalanced_count > 0 ? `<span class="chip chip-accent" style="margin-top:6px;">Rebalanced ${t.rebalanced_count}x</span>` : ''}
                </div>
                <span class="chip ${t.status === 'Completed' ? 'chip-ok' : 'chip-accent'}">${esc(t.status)}</span>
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
                <div class="row-actions" style="margin-top:8px;"><span class="chip chip-accent">${active} Pending</span><span class="chip chip-ok">${done} Done</span></div>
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
    root.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { state.tab = b.dataset.tab; renderView(); });
    root.querySelectorAll('[data-toggle]').forEach((b) => b.onclick = async () => {
      try {
        await api(`/api/tasks/${b.dataset.toggle}/toggle`, { method: 'POST', body: JSON.stringify({ status: b.dataset.next }) });
        showToast(`Updated: ${b.dataset.next}`);
        loadTeamDash(team.id);
      } catch (err) { showToast(err.message, true); }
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
