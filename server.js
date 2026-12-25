require('dotenv').config();
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool, initDb } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'dev_teampulse_secret_change_me';
const COOKIE_NAME = 'tp_token';

app.use(express.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

function makeCode() {
  return 'TP-' + crypto.randomBytes(3).toString('hex').toUpperCase();
}

function signSession(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
}

function setSessionCookie(res, payload) {
  res.cookie(COOKIE_NAME, signSession(payload), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
}

function getSession(req) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) return null;
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

async function requireDb(res) {
  if (!pool) {
    res.status(503).json({ error: 'DATABASE_URL is not configured yet.' });
    return false;
  }
  await initDb();
  return true;
}

async function logActivity(teamId, actorName, action) {
  await pool.query(
    'INSERT INTO activity_logs (team_id, actor_name, action) VALUES ($1, $2, $3)',
    [teamId, actorName, action]
  );
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true, db: pool ? 'configured' : 'missing' });
});

app.get('/api/session', async (req, res) => {
  const session = getSession(req);
  if (!session) return res.json({ session: null });
  if (!(await requireDb(res))) return;

  if (session.kind === 'manager') {
    const u = await pool.query('SELECT id, name, email, role FROM users WHERE id = $1', [session.userId]);
    if (!u.rows[0]) return res.json({ session: null });
    const teams = await pool.query('SELECT * FROM teams WHERE manager_id = $1 ORDER BY id DESC', [session.userId]);
    return res.json({ session: { kind: 'manager', user: u.rows[0], teams: teams.rows } });
  }

  if (session.kind === 'member') {
    const m = await pool.query(
      `SELECT tm.*, t.name AS team_name, t.code AS team_code
       FROM team_members tm JOIN teams t ON t.id = tm.team_id
       WHERE tm.id = $1`,
      [session.memberId]
    );
    if (!m.rows[0]) return res.json({ session: null });
    return res.json({ session: { kind: 'member', member: m.rows[0] } });
  }

  res.json({ session: null });
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie(COOKIE_NAME);
  res.json({ ok: true });
});

app.post('/api/auth/manager/signup', async (req, res) => {
  try {
    if (!(await requireDb(res))) return;
    const { name, email, password } = req.body || {};
    if (!name || !email || !password || String(password).length < 6) {
      return res.status(400).json({ error: 'Name, email, and password (min 6 chars) are required.' });
    }
    const cleanEmail = String(email).trim().toLowerCase();
    const exists = await pool.query('SELECT id FROM users WHERE email = $1', [cleanEmail]);
    if (exists.rows[0]) return res.status(409).json({ error: 'Email already registered.' });

    const hash = await bcrypt.hash(password, 10);
    const created = await pool.query(
      'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id, name, email, role',
      [name.trim(), cleanEmail, hash, 'manager']
    );
    const user = created.rows[0];
    setSessionCookie(res, { kind: 'manager', userId: user.id });
    res.status(201).json({ user, teams: [] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/manager/login', async (req, res) => {
  try {
    if (!(await requireDb(res))) return;
    const { email, password } = req.body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    const q = await pool.query('SELECT * FROM users WHERE email = $1', [cleanEmail]);
    const user = q.rows[0];
    if (!user || !(await bcrypt.compare(password || '', user.password_hash))) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    const teams = await pool.query('SELECT * FROM teams WHERE manager_id = $1 ORDER BY id DESC', [user.id]);
    setSessionCookie(res, { kind: 'manager', userId: user.id });
    res.json({
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
      teams: teams.rows
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/team-join', async (req, res) => {
  try {
    if (!(await requireDb(res))) return;
    const { team_name, team_code, member_name, member_email, joined_via } = req.body || {};
    if (!team_name || !team_code || !member_name || !member_email) {
      return res.status(400).json({ error: 'Team name, team code, your name, and email are required.' });
    }
    const code = String(team_code).trim().toUpperCase();
    const tq = await pool.query('SELECT * FROM teams WHERE UPPER(code) = $1', [code]);
    const team = tq.rows[0];
    if (!team) return res.status(404).json({ error: 'Invalid team code.' });
    if (team.name.trim().toLowerCase() !== String(team_name).trim().toLowerCase()) {
      return res.status(400).json({ error: 'Team name does not match this team code.' });
    }

    const cleanEmail = String(member_email).trim().toLowerCase();
    const cleanName = String(member_name).trim();
    const via = joined_via === 'qr' ? 'qr' : 'code';

    const mq = await pool.query(
      `INSERT INTO team_members (team_id, member_name, member_email, role, joined_via)
       VALUES ($1, $2, $3, 'member', $4)
       ON CONFLICT (team_id, member_email)
       DO UPDATE SET member_name = EXCLUDED.member_name
       RETURNING *`,
      [team.id, cleanName, cleanEmail, via]
    );
    const member = mq.rows[0];
    await logActivity(team.id, cleanName, `Joined team via ${via.toUpperCase()}`);
    setSessionCookie(res, { kind: 'member', memberId: member.id, teamId: team.id });
    res.json({ member: { ...member, team_name: team.name, team_code: team.code } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/teams', async (req, res) => {
  try {
    const session = getSession(req);
    if (!session || session.kind !== 'manager') return res.status(401).json({ error: 'Manager login required.' });
    if (!(await requireDb(res))) return;

    const { name } = req.body || {};
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'Team name is required.' });

    const code = makeCode();
    const tq = await pool.query(
      'INSERT INTO teams (name, code, manager_id) VALUES ($1, $2, $3) RETURNING *',
      [String(name).trim(), code, session.userId]
    );
    const team = tq.rows[0];
    await logActivity(team.id, 'Manager', `Created team "${team.name}" with code ${team.code}`);
    res.status(201).json({ team });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/teams/:teamId/dashboard', async (req, res) => {
  try {
    const session = getSession(req);
    if (!session) return res.status(401).json({ error: 'Login required.' });
    if (!(await requireDb(res))) return;

    const teamId = Number(req.params.teamId);
    const tq = await pool.query('SELECT * FROM teams WHERE id = $1', [teamId]);
    const team = tq.rows[0];
    if (!team) return res.status(404).json({ error: 'Team not found.' });

    if (session.kind === 'manager' && team.manager_id !== session.userId) {
      return res.status(403).json({ error: 'Not your team.' });
    }
    if (session.kind === 'member' && session.teamId !== teamId) {
      return res.status(403).json({ error: 'Access restricted to your team.' });
    }

    const members = await pool.query('SELECT * FROM team_members WHERE team_id = $1 ORDER BY joined_at ASC', [teamId]);
    const tasks = await pool.query(
      `SELECT t.*,
              am.member_name AS assignee_name,
              om.member_name AS original_assignee_name
       FROM tasks t
       LEFT JOIN team_members am ON am.id = t.assigned_to_member_id
       LEFT JOIN team_members om ON om.id = t.original_member_id
       WHERE t.team_id = $1
       ORDER BY t.id DESC`,
      [teamId]
    );
    const logs = await pool.query(
      'SELECT * FROM activity_logs WHERE team_id = $1 ORDER BY id DESC LIMIT 30',
      [teamId]
    );

    res.json({ team, members: members.rows, tasks: tasks.rows, logs: logs.rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/teams/:teamId/tasks', async (req, res) => {
  try {
    const session = getSession(req);
    if (!session || session.kind !== 'manager') return res.status(401).json({ error: 'Manager login required.' });
    if (!(await requireDb(res))) return;

    const teamId = Number(req.params.teamId);
    const { title, details, deadline, priority, assigned_to_member_id } = req.body || {};
    if (!title || !String(title).trim()) return res.status(400).json({ error: 'Task title is required.' });

    const memberId = assigned_to_member_id ? Number(assigned_to_member_id) : null;
    const q = await pool.query(
      `INSERT INTO tasks (team_id, title, details, deadline, priority, assigned_to_member_id, original_member_id)
       VALUES ($1, $2, $3, $4, $5, $6, $6) RETURNING *`,
      [teamId, title.trim(), details || '', deadline || '', priority || 'Medium', memberId]
    );
    await logActivity(teamId, 'Manager', `Assigned task "${title.trim()}"`);
    res.status(201).json({ task: q.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/tasks/:taskId/toggle', async (req, res) => {
  try {
    const session = getSession(req);
    if (!session) return res.status(401).json({ error: 'Login required.' });
    if (!(await requireDb(res))) return;

    const taskId = Number(req.params.taskId);
    const tq = await pool.query('SELECT * FROM tasks WHERE id = $1', [taskId]);
    const task = tq.rows[0];
    if (!task) return res.status(404).json({ error: 'Task not found.' });

    if (session.kind === 'member' && task.assigned_to_member_id !== session.memberId) {
      return res.status(403).json({ error: 'You can only toggle your own assigned task.' });
    }

    const nextStatus = req.body?.status === 'Completed' ? 'Completed' : 'Not Completed Yet';
    const note = typeof req.body?.proof_note === 'string' ? req.body.proof_note.trim() : task.proof_note;

    const upd = await pool.query(
      'UPDATE tasks SET status = $1, proof_note = $2 WHERE id = $3 RETURNING *',
      [nextStatus, note, taskId]
    );
    const actor = session.kind === 'manager' ? 'Manager' : 'Team Member';
    await logActivity(task.team_id, actor, `Marked "${task.title}" as ${nextStatus}`);
    res.json({ task: upd.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/teams/:teamId/rebalance', async (req, res) => {
  try {
    const session = getSession(req);
    if (!session || session.kind !== 'manager') return res.status(401).json({ error: 'Manager login required.' });
    if (!(await requireDb(res))) return;

    const teamId = Number(req.params.teamId);
    const membersQ = await pool.query('SELECT * FROM team_members WHERE team_id = $1', [teamId]);
    const members = membersQ.rows;
    if (members.length < 2) {
      return res.status(400).json({ error: 'Need at least 2 team members to rebalance workload.' });
    }

    const tasksQ = await pool.query('SELECT * FROM tasks WHERE team_id = $1 ORDER BY id ASC', [teamId]);
    const pending = tasksQ.rows.filter((t) => t.status !== 'Completed');
    if (pending.length === 0) {
      return res.json({ moved: 0, message: 'All tasks are already completed.' });
    }

    const counts = new Map();
    members.forEach((m) => counts.set(m.id, 0));
    pending.forEach((t) => {
      if (t.assigned_to_member_id && counts.has(t.assigned_to_member_id)) {
        counts.set(t.assigned_to_member_id, counts.get(t.assigned_to_member_id) + 1);
      }
    });

    let moved = 0;
    for (const task of pending) {
      const sorted = [...members].sort((a, b) => (counts.get(a.id) || 0) - (counts.get(b.id) || 0));
      const lightest = sorted[0];
      const currentLoad = task.assigned_to_member_id ? (counts.get(task.assigned_to_member_id) || 0) : 999;
      const lightestLoad = counts.get(lightest.id) || 0;

      if (task.assigned_to_member_id !== lightest.id && currentLoad - lightestLoad >= 2) {
        if (task.assigned_to_member_id && counts.has(task.assigned_to_member_id)) {
          counts.set(task.assigned_to_member_id, currentLoad - 1);
        }
        counts.set(lightest.id, lightestLoad + 1);
        await pool.query(
          `UPDATE tasks
           SET assigned_to_member_id = $1, rebalanced_count = rebalanced_count + 1
           WHERE id = $2`,
          [lightest.id, task.id]
        );
        await logActivity(teamId, 'Auto-Balancer', `Rebalanced "${task.title}" to ${lightest.member_name}`);
        moved += 1;
      }
    }

    res.json({ moved, message: moved ? `Rebalanced ${moved} task(s).` : 'Workload is already balanced.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Direct QR / Join endpoint so scanning opens Team Login directly
app.get('/join', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

if (require.main === module) {
  app.listen(PORT, () => console.log(`PDC17_TeamPulse running on http://localhost:${PORT}`));
}

module.exports = app;
