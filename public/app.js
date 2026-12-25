const state = {
  session: null,
  view: 'landing',
  selectedTeamId: null,
  dash: null,
  tab: 'personal' // personal | global | workload | logs
};

const $ = (id) => document.getElementById(id);

function initTheme() {
  const saved = localStorage.getItem('tp_theme') || 'dark';
  document.body.classList.toggle('light-theme', saved === 'light');
  syncThemeBtn();
}

function syncThemeBtn() {
  const btn = $('themeToggleBtn');
  if (!btn) return;
  const isLight = document.body.classList.contains('light-theme');
  btn.textContent = isLight ? 'Dark Mode' : 'Light Mode';
  btn.onclick = () => {
    const next = !document.body.classList.contains('light-theme');
    document.body.classList.toggle('light-theme', next);
    localStorage.setItem('tp_theme', next ? 'light' : 'dark');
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
  return { team: p.get('team') || '', code: p.get('code') || '', via: p.get('code') ? 'qr' : 'code' };
}

function renderChrome() {
  const nav = $('navLinks');
  const auth = $('authActions');
  const isLight = document.body.classList.contains('light-theme');
  const themeBtn = `<button class="btn btn-ghost btn-sm" id="themeToggleBtn" type="button">${isLight ? 'Dark Mode' : 'Light Mode'}</button>`;

  if (!state.session) {
    nav.innerHTML = `<button class="nav-btn ${state.view === 'landing' ? 'active' : ''}" data-go="landing">Home</button>`;
    auth.innerHTML = `
      ${themeBtn}
      <button class="btn btn-ghost btn-sm" id="topTeamBtn">Login as a Team</button>
      <button class="btn btn-rose btn-sm" id="topMgrBtn">Manager Login</button>
    `;
    $('topTeamBtn').onclick = () => { state.view = 'team-join'; renderChrome(); renderView(); };
    $('topMgrBtn').onclick = () => { state.view = 'manager-auth'; renderChrome(); renderView(); };
  } else if (state.session.kind === 'manager') {
    nav.innerHTML = `<button class="nav-btn active" data-go="manager-home">My Teams</button>`;
    auth.innerHTML = `
      ${themeBtn}
      <span class="pill pill-rose">${esc(state.session.user.name)} · Manager</span>
      <button class="btn btn-ghost btn-sm" id="logoutBtn">Logout</button>
    `;
    $('logoutBtn').onclick = logout;
  } else {
    nav.innerHTML = `<button class="nav-btn active" data-go="team-dash">${esc(state.session.member.team_name)}</button>`;
    auth.innerHTML = `
      ${themeBtn}
      <span class="pill pill-teal">${esc(state.session.member.member_name)} · Member</span>
      <button class="btn btn-ghost btn-sm" id="logoutBtn">Logout</button>
    `;
    $('logoutBtn').onclick = logout;
  }
  syncThemeBtn();
  nav.querySelectorAll('[data-go]').forEach((b) => b.onclick = () => { state.view = b.dataset.go; renderView(); });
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
      <section class="hero-plain">
        <span class="pill pill-rose">TeamPulse · Team Ops & Auto-Rebalance</span>
        <h1>Launch teams with <span>auto codes & QR</span>. Keep every task balanced.</h1>
        <p class="hero-copy">
          Managers create a team to get an instant Team Code and downloadable QR code. Members scan the QR or enter the code manually to jump into their scoped Personal Task view alongside the shared Global Sheet.
        </p>
        <p class="hero-copy">
          Toggle tasks between <strong>Not Completed Yet</strong> and <strong>Completed</strong> in real time. When someone gets overloaded before a deadline, use Auto-Rebalance to redistribute unfinished tasks across lighter teammates.
        </p>
        <hr class="hero-rule" />
        <div class="role-grid">
          <div class="role-box manager-box">
            <span class="pill pill-rose">Manager</span>
            <h2>Create & Manage Teams</h2>
            <p class="muted">Generate team codes, download shareable QR codes, assign tasks, track the Global Sheet, and rebalance workload.</p>
            <button class="btn btn-rose" id="goMgrAuth">Open Manager Login & Signup</button>
          </div>
          <div class="role-box member-box">
            <span class="pill pill-teal">Team Member</span>
            <h2>Login as a Team</h2>
            <p class="muted">Use your Team Name + Team Code (or scan the QR) with just your name and email to join instantly.</p>
            <button class="btn btn-teal" id="goTeamJoin">Login as a Team</button>
          </div>
        </div>
      </section>
    `;
    $('goMgrAuth').onclick = () => { state.view = 'manager-auth'; renderView(); };
    $('goTeamJoin').onclick = () => { state.view = 'team-join'; renderView(); };
    return;
  }

  if (!state.session && state.view === 'manager-auth') {
    root.innerHTML = `
      <div class="page-head">
        <div>
          <span class="pill pill-rose">Manager Portal</span>
          <h1 style="margin-top:8px;">Manager — Login & Create Account</h1>
        </div>
        <button class="btn btn-ghost btn-sm" id="backHome">← Home</button>
      </div>
      <div class="auth-split">
        <div class="auth-box manager-box">
          <h3>Manager Login</h3>
          <form id="mgrLoginForm" class="form-grid">
            <div class="field full"><label>Email</label><input name="email" type="email" required /></div>
            <div class="field full"><label>Password</label><input name="password" type="password" required minlength="6" /></div>
            <div class="field full"><button class="btn btn-rose" type="submit">Login</button></div>
          </form>
        </div>
        <div class="auth-box manager-box">
          <h3>Create Manager Account</h3>
          <form id="mgrSignupForm" class="form-grid">
            <div class="field full"><label>Full Name</label><input name="name" required placeholder="Aryan Sangwan" /></div>
            <div class="field full"><label>Email</label><input name="email" type="email" required /></div>
            <div class="field full"><label>Password</label><input name="password" type="password" required minlength="6" /></div>
            <div class="field full"><button class="btn btn-rose" type="submit">Create Account</button></div>
          </form>
        </div>
      </div>
    `;
    $('backHome').onclick = () => { state.view = 'landing'; renderView(); };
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
      <div class="page-head">
        <div>
          <span class="pill pill-teal">${qp.code ? 'QR Code Detected' : 'Manual Join'}</span>
          <h1 style="margin-top:8px;">Login as a Team</h1>
        </div>
        <button class="btn btn-ghost btn-sm" id="backHome">← Home</button>
      </div>
      <div class="auth-box member-box" style="max-width:560px;">
        <form id="joinForm" class="form-grid">
          <div class="field"><label>Team Name</label><input name="team_name" required value="${esc(qp.team)}" placeholder="Prera Core" /></div>
          <div class="field"><label>Team Code</label><input name="team_code" required value="${esc(qp.code)}" placeholder="TP-8K4M2A" /></div>
          <div class="field"><label>Your Name</label><input name="member_name" required placeholder="Aryan" /></div>
          <div class="field"><label>Your Email</label><input name="member_email" type="email" required placeholder="aryan@example.com" /></div>
          <div class="field full"><button class="btn btn-teal" type="submit">Join Team Workspace</button></div>
        </form>
      </div>
    `;
    $('backHome').onclick = () => { state.view = 'landing'; renderView(); };
    $('joinForm').onsubmit = async (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target));
      fd.joined_via = qp.via;
      try {
        const res = await api('/api/auth/team-join', { method: 'POST', body: JSON.stringify(fd) });
        state.session = { kind: 'member', member: res.member };
        state.tab = 'personal';
        await loadTeamDash(res.member.team_id);
        showToast(`Joined ${res.member.team_name}!`);
      } catch (err) { showToast(err.message, true); }
    };
    return;
  }

  if (state.session?.kind === 'manager' && state.view === 'manager-home') {
    const teams = state.session.teams || [];
    root.innerHTML = `
      <div class="page-head">
        <div>
          <h2>My Teams</h2>
          <p class="muted" style="margin:6px 0 0;">Create a team to generate a unique Team Code and shareable QR code.</p>
        </div>
      </div>
      <form id="createTeamForm" class="inline-actions" style="margin-bottom:22px;">
        <input name="name" required placeholder="Enter Team Name (e.g. Prera Event Ops)" style="min-width:260px;background:var(--surface);border:1px solid var(--border);color:var(--text);padding:10px 12px;border-radius:10px;" />
        <button class="btn btn-rose" type="submit">+ Create a Team</button>
      </form>
      <div class="grid-cards">
        ${teams.length ? teams.map((t) => `
          <article class="card">
            <span class="pill pill-amber">Code: ${esc(t.code)}</span>
            <h3 style="margin:0;">${esc(t.name)}</h3>
            <button class="btn btn-teal btn-sm" data-open-team="${t.id}">Open Team Dashboard</button>
          </article>
        `).join('') : `<p class="muted">No teams created yet.</p>`}
      </div>
    `;
    $('createTeamForm').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const fd = Object.fromEntries(new FormData(e.target));
        const res = await api('/api/teams', { method: 'POST', body: JSON.stringify(fd) });
        state.session.teams = [res.team, ...(state.session.teams || [])];
        showToast(`Team created! Code: ${res.team.code}`);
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
    const joinUrl = `${window.location.origin}/?team=${encodeURIComponent(team.name)}&code=${encodeURIComponent(team.code)}`;
    const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(joinUrl)}`;

    const personalTasks = isMgr ? tasks : tasks.filter((t) => t.assigned_to_member_id === myMemberId);

    root.innerHTML = `
      <div class="page-head">
        <div>
          ${isMgr ? `<button class="btn btn-ghost btn-sm" id="backTeamsBtn">← My Teams</button>` : ''}
          <h2 style="margin-top:8px;">${esc(team.name)}</h2>
          <div class="inline-actions" style="margin-top:6px;">
            <span class="pill pill-amber">Team Code: ${esc(team.code)}</span>
            <span class="pill pill-teal">${members.length} Members</span>
            <span class="pill">${tasks.length} Total Tasks</span>
          </div>
        </div>
        ${isMgr ? `<button class="btn btn-amber btn-sm" id="rebalanceBtn">Auto-Rebalance Workload</button>` : ''}
      </div>

      ${isMgr ? `
        <div class="qr-box">
          <img src="${qrSrc}" alt="Team Join QR Code" />
          <div>
            <strong>Share Team Invite QR</strong>
            <p class="muted" style="margin:6px 0 10px;">Anyone scanning this QR jumps directly into <em>Login as a Team</em> with Team Name & Code pre-filled.</p>
            <div class="inline-actions">
              <a class="btn btn-rose btn-sm" href="${qrSrc}" download="TeamPulse-${esc(team.code)}-QR.png" target="_blank">Download QR</a>
              <button class="btn btn-ghost btn-sm" id="copyLinkBtn" type="button">Copy Join Link</button>
            </div>
          </div>
        </div>
      ` : ''}

      <div class="tab-bar">
        ${!isMgr ? `<button class="tab-btn ${state.tab === 'personal' ? 'active' : ''}" data-tab="personal">My Tasks (${personalTasks.length})</button>` : ''}
        <button class="tab-btn ${state.tab === 'global' ? 'active' : ''}" data-tab="global">Global Sheet (${tasks.length})</button>
        <button class="tab-btn ${state.tab === 'workload' ? 'active' : ''}" data-tab="workload">Workload Distribution</button>
        <button class="tab-btn ${state.tab === 'logs' ? 'active' : ''}" data-tab="logs">Activity Timeline</button>
      </div>

      ${state.tab === 'personal' && !isMgr ? `
        <div class="sheet-div">
          <div class="sheet-header-div"><span>My Assigned Tasks</span><span class="pill pill-teal">Personal View</span></div>
          <div class="task-list">
            ${personalTasks.length ? personalTasks.map((t) => `
              <div class="task-row">
                <div>
                  <strong>${esc(t.title)}</strong>
                  ${t.details ? `<div class="muted" style="font-size:0.86rem;">${esc(t.details)}</div>` : ''}
                  <div class="inline-actions" style="margin-top:6px;">
                    <span class="pill">${esc(t.deadline || 'No deadline')}</span>
                    <span class="pill ${t.status === 'Completed' ? 'pill-teal' : 'pill-rose'}">${esc(t.status)}</span>
                    ${t.rebalanced_count > 0 ? `<span class="pill pill-amber">Rebalanced</span>` : ''}
                  </div>
                </div>
                <button class="btn btn-sm ${t.status === 'Completed' ? 'btn-ghost' : 'btn-teal'}" data-toggle="${t.id}" data-next="${t.status === 'Completed' ? 'Not Completed Yet' : 'Completed'}">
                  ${t.status === 'Completed' ? 'Mark Not Completed' : 'Mark Completed'}
                </button>
              </div>
            `).join('') : `<p class="muted" style="padding:12px;">No tasks assigned to you yet.</p>`}
          </div>
        </div>
      ` : ''}

      ${state.tab === 'global' ? `
        ${isMgr ? `
          <form id="addTaskForm" class="form-grid" style="margin-bottom:16px;">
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
            <div class="field full"><button class="btn btn-rose btn-sm" type="submit">+ Assign Task</button></div>
          </form>
        ` : ''}
        <div class="sheet-div">
          <div class="sheet-header-div"><span>Global Team Task Sheet</span><span class="pill">${tasks.filter((t) => t.status === 'Completed').length} / ${tasks.length} Completed</span></div>
          <div class="task-list">
            ${tasks.length ? tasks.map((t) => `
              <div class="task-row">
                <div>
                  <strong>${esc(t.title)}</strong>
                  <div class="muted" style="font-size:0.86rem;">Assigned to: <strong>${esc(t.assignee_name || 'Unassigned')}</strong> · Deadline: ${esc(t.deadline || '—')}</div>
                  ${t.rebalanced_count > 0 ? `<span class="pill pill-amber" style="margin-top:6px;">Rebalanced (${t.rebalanced_count}x)</span>` : ''}
                </div>
                <span class="pill ${t.status === 'Completed' ? 'pill-teal' : 'pill-rose'}">${esc(t.status)}</span>
              </div>
            `).join('') : `<p class="muted" style="padding:12px;">No tasks created yet.</p>`}
          </div>
        </div>
      ` : ''}

      ${state.tab === 'workload' ? `
        <div class="grid-cards">
          ${members.map((m) => {
            const active = tasks.filter((t) => t.assigned_to_member_id === m.id && t.status !== 'Completed').length;
            const done = tasks.filter((t) => t.assigned_to_member_id === m.id && t.status === 'Completed').length;
            const pct = Math.min(100, active * 25);
            return `
              <div class="card">
                <strong>${esc(m.member_name)}</strong>
                <div class="muted" style="font-size:0.85rem;">${esc(m.member_email)} · Joined via ${esc(m.joined_via)}</div>
                <div class="inline-actions"><span class="pill pill-rose">${active} Pending</span><span class="pill pill-teal">${done} Completed</span></div>
                <div class="load-bar"><div class="load-fill ${active >= 3 ? 'high' : ''}" style="width:${pct}%"></div></div>
              </div>
            `;
          }).join('') || `<p class="muted">No team members have joined yet.</p>`}
        </div>
      ` : ''}

      ${state.tab === 'logs' ? `
        <div class="sheet-div">
          <div class="sheet-header-div"><span>Activity Timeline</span><span class="pill">${logs.length} Events</span></div>
          <div class="task-list">
            ${logs.map((l) => `
              <div class="task-row">
                <div><strong>${esc(l.actor_name)}</strong> — ${esc(l.action)}</div>
                <span class="muted" style="font-size:0.82rem;">${new Date(l.created_at).toLocaleString()}</span>
              </div>
            `).join('') || `<p class="muted" style="padding:12px;">No activity yet.</p>`}
          </div>
        </div>
      ` : ''}
    `;

    if ($('backTeamsBtn')) $('backTeamsBtn').onclick = () => { state.view = 'manager-home'; renderView(); };
    if ($('copyLinkBtn')) $('copyLinkBtn').onclick = () => { navigator.clipboard.writeText(joinUrl); showToast('Join link copied!'); };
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
        showToast(`Status updated: ${b.dataset.next}`);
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
  if (qp.code) {
    state.view = 'team-join';
  }
  try {
    const res = await api('/api/session');
    if (res.session) {
      state.session = res.session;
      if (res.session.kind === 'manager') state.view = 'manager-home';
      else await loadTeamDash(res.session.member.team_id);
    }
  } catch {}
  renderChrome();
  renderView();
}

boot();
