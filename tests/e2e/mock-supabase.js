// Мини-заглушка Supabase (PostgREST + Auth) поверх локального Postgres — только для тестов.
const http = require('http');
const crypto = require('crypto');
const { Pool, types } = require('pg');
types.setTypeParser(1700, (v) => parseFloat(v));
types.setTypeParser(1082, (v) => v);
types.setTypeParser(20, (v) => Number(v));

const pool = new Pool({ host: '127.0.0.1', user: 'postgres', password: 'pg', database: 'solwish' });
const PORT = Number(process.env.PORT || 54321);
const tokens = new Map(); // token -> user
const otps = []; // log of sent OTPs
let colTypes = {};

async function loadTypes() {
  const { rows } = await pool.query(
    `select table_name, column_name, data_type from information_schema.columns where table_schema='public'`
  );
  colTypes = {};
  for (const r of rows) (colTypes[r.table_name] ||= {})[r.column_name] = r.data_type;
}

const q = (id) => '"' + id.replace(/"/g, '') + '"';

function parseVal(v) {
  return v;
}

function buildWhere(table, params, args) {
  const conds = [];
  for (const [k, raw] of params) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(k)) continue;
    const m = raw.match(/^(not\.)?(eq|neq|gt|gte|lt|lte|in|is|like|ilike)\.(.*)$/s);
    if (!m) throw new Error('bad filter ' + k + '=' + raw);
    const [, not, op, val] = m;
    let c;
    if (op === 'in') {
      const items = val.replace(/^\(|\)$/g, '').match(/("([^"]|\\")*"|[^,]+)/g) || [];
      const vals = items.map((s) => s.replace(/^"|"$/g, ''));
      args.push(vals);
      c = `${q(k)}::text = any($${args.length}::text[])`;
    } else if (op === 'is') {
      c = `${q(k)} is ${val === 'null' ? 'null' : val === 'true' ? 'true' : 'false'}`;
    } else {
      const sqlop = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=', like: 'like', ilike: 'ilike' }[op];
      args.push(parseVal(val));
      c = `${q(k)}::text ${sqlop} $${args.length}::text`;
      if (['gt', 'gte', 'lt', 'lte'].includes(op)) c = `${q(k)} ${sqlop} $${args.length}`;
    }
    conds.push(not ? `not (${c})` : c);
  }
  return conds.length ? ' where ' + conds.join(' and ') : '';
}

function selectList(params) {
  const s = params.get('select');
  if (!s || s === '*') return '*';
  return s
    .split(',')
    .map((x) => q(x.trim()))
    .join(', ');
}

function orderLimit(params) {
  let sql = '';
  const o = params.get('order');
  if (o) {
    sql +=
      ' order by ' +
      o
        .split(',')
        .map((p) => {
          const [col, dir, nulls] = p.split('.');
          return `${q(col)} ${dir === 'desc' ? 'desc' : 'asc'}${nulls ? ' ' + nulls.replace('nulls', 'nulls ') : ''}`;
        })
        .join(', ');
  }
  if (params.get('limit')) sql += ' limit ' + Number(params.get('limit'));
  if (params.get('offset')) sql += ' offset ' + Number(params.get('offset'));
  return sql;
}

function prepRow(table, row) {
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    const t = colTypes[table]?.[k];
    out[k] = t === 'jsonb' && v !== null && v !== undefined ? JSON.stringify(v) : v;
  }
  return out;
}

function pgErr(res, e) {
  const status = e.code === '23505' ? 409 : e.code === 'PGRST116' ? 406 : 400;
  send(res, status, { code: e.code || 'XX000', message: e.message, details: e.detail || null, hint: null });
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,PUT,OPTIONS',
    'Access-Control-Expose-Headers': '*',
    ...headers,
  });
  res.end(body === undefined ? '' : JSON.stringify(body));
}

function respondRows(req, res, rows, status = 200) {
  const accept = req.headers['accept'] || '';
  const prefer = req.headers['prefer'] || '';
  if (req.method !== 'GET' && !/return=representation/.test(prefer)) return send(res, status === 200 ? 204 : status);
  if (accept.includes('vnd.pgrst.object+json')) {
    if (rows.length !== 1) return pgErr(res, { code: 'PGRST116', message: `JSON object requested, multiple (or no) rows returned (${rows.length})` });
    return send(res, status, rows[0]);
  }
  send(res, status, rows);
}

async function rest(req, res, table, params, body) {
  if (!colTypes[table]) await loadTypes();
  if (!colTypes[table]) return send(res, 404, { code: '42P01', message: `relation ${table} does not exist` });
  const args = [];
  const prefer = req.headers['prefer'] || '';
  if (req.method === 'GET') {
    const sql = `select ${selectList(params)} from ${q(table)}${buildWhere(table, params, args)}${orderLimit(params)}`;
    const { rows } = await pool.query(sql, args);
    return respondRows(req, res, rows);
  }
  if (req.method === 'POST') {
    const list = (Array.isArray(body) ? body : [body]).map((r) => prepRow(table, r));
    const out = [];
    for (const r of list) {
      const cols = Object.keys(r);
      const a = cols.map((c) => r[c]);
      let sql = `insert into ${q(table)} (${cols.map(q).join(',')}) values (${cols.map((_, i) => `$${i + 1}`).join(',')})`;
      const oc = params.get('on_conflict');
      if (/resolution=ignore-duplicates/.test(prefer)) sql += ` on conflict ${oc ? '(' + oc.split(',').map(q).join(',') + ')' : ''} do nothing`;
      else if (/resolution=merge-duplicates/.test(prefer))
        sql += ` on conflict (${(oc || 'id').split(',').map(q).join(',')}) do update set ${cols.map((c) => `${q(c)}=excluded.${q(c)}`).join(',')}`;
      sql += ` returning ${selectList(params)}`;
      const { rows } = await pool.query(sql, a);
      out.push(...rows);
    }
    return respondRows(req, res, out, 201);
  }
  if (req.method === 'PATCH') {
    const r = prepRow(table, body);
    const cols = Object.keys(r);
    cols.forEach((c) => args.push(r[c]));
    const set = cols.map((c, i) => `${q(c)}=$${i + 1}`).join(',');
    const sql = `update ${q(table)} set ${set}${buildWhere(table, params, args)} returning ${selectList(params)}`;
    const { rows } = await pool.query(sql, args);
    return respondRows(req, res, rows);
  }
  if (req.method === 'DELETE') {
    const sql = `delete from ${q(table)}${buildWhere(table, params, args)} returning ${selectList(params)}`;
    const { rows } = await pool.query(sql, args);
    return respondRows(req, res, rows);
  }
  send(res, 405, { message: 'method' });
}

function userJson(u) {
  return {
    id: u.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: u.email,
    email_confirmed_at: new Date().toISOString(),
    app_metadata: { provider: 'email' },
    user_metadata: {},
    created_at: new Date().toISOString(),
  };
}

async function auth(req, res, path, params, body) {
  if (path === '/auth/v1/otp' && req.method === 'POST') {
    otps.push({ email: body.email, at: Date.now(), redirect: params.get('redirect_to') });
    return send(res, 200, {});
  }
  if (path === '/auth/v1/verify' && req.method === 'POST') {
    if (body.token !== '123456') return send(res, 403, { code: 'otp_expired', error_code: 'otp_expired', msg: 'Token has expired or is invalid' });
    const email = String(body.email).toLowerCase();
    let { rows } = await pool.query('select id, email from auth.users where email=$1', [email]);
    if (!rows.length) ({ rows } = await pool.query('insert into auth.users (email) values ($1) returning id, email', [email]));
    const user = rows[0];
    const token = 'tok-' + crypto.randomUUID();
    tokens.set(token, user);
    const now = Math.floor(Date.now() / 1000);
    return send(res, 200, {
      access_token: token,
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: now + 3600,
      refresh_token: 'r-' + token,
      user: userJson(user),
    });
  }
  if (path === '/auth/v1/user' && req.method === 'GET') {
    const tok = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const u = tokens.get(tok);
    if (!u) return send(res, 401, { code: 401, msg: 'invalid JWT' });
    return send(res, 200, userJson(u));
  }
  if (path === '/auth/v1/logout') return send(res, 204);
  const m = path.match(/^\/auth\/v1\/admin\/users\/(.+)$/);
  if (m) {
    const { rows } = await pool.query('select id, email from auth.users where id::text=$1', [m[1]]);
    return rows.length ? send(res, 200, userJson(rows[0])) : send(res, 404, { msg: 'not found' });
  }
  if (path === '/auth/v1/token' && params.get('grant_type') === 'refresh_token') {
    const t = String(body.refresh_token || '').replace(/^r-/, '');
    const u = tokens.get(t);
    if (!u) return send(res, 400, { error: 'invalid_grant' });
    const now = Math.floor(Date.now() / 1000);
    return send(res, 200, { access_token: t, token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, refresh_token: 'r-' + t, user: userJson(u) });
  }
  send(res, 404, { msg: 'mock: not implemented ' + path });
}

http
  .createServer((req, res) => {
    if (req.method === 'OPTIONS') return send(res, 204);
    let data = '';
    req.on('data', (c) => (data += c));
    req.on('end', async () => {
      const url = new URL(req.url, 'http://x');
      let body = {};
      try {
        body = data ? JSON.parse(data) : {};
      } catch {}
      try {
        if (url.pathname === '/_test/otps') return send(res, 200, otps);
        if (url.pathname.startsWith('/rest/v1/')) return await rest(req, res, url.pathname.slice(9), url.searchParams, body);
        if (url.pathname.startsWith('/auth/v1/')) return await auth(req, res, url.pathname, url.searchParams, body);
        send(res, 404, { msg: 'nope' });
      } catch (e) {
        console.error(req.method, req.url, e.message);
        pgErr(res, e);
      }
    });
  })
  .listen(PORT, () => console.log('mock supabase on', PORT));
