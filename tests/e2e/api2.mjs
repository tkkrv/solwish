import { execSync } from 'node:child_process';
const B = 'http://localhost:3100', S = 'http://localhost:54321';
let fails = 0;
const ok = (c, m, x) => { console.log(`${c ? 'PASS' : 'FAIL'} ${m}`, c ? '' : JSON.stringify(x ?? '')); if (!c) fails++; };
const j = async (path, opts = {}, token, ip) => {
  const headers = { 'Content-Type': 'application/json', 'x-forwarded-for': ip || `10.0.${Math.floor(Math.random()*250)}.${Math.floor(Math.random()*250)}`, ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  const r = await fetch(B + path, { ...opts, headers, body: opts.body ? JSON.stringify(opts.body) : undefined });
  let d = null; try { d = await r.json(); } catch {}
  return { s: r.status, d };
};
const login = async (email) => (await (await fetch(S + '/auth/v1/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, token: '123456', type: 'email' }) })).json()).access_token;
const sql = (q) => execSync(`su postgres -c "psql -d solwish -tAc \\"${q}\\""`).toString().trim();
const a = await login(`lim${Date.now()}@test.kz`);
const mk = (n) => j('/api/wishes', { method: 'POST', body: { title: `W${n}`, creatorName: 'A', payout: { note: 'cash' }, goal: 1000 } }, a);
let ids = [];
for (let i = 0; i < 10; i++) { const r = await mk(i); ids.push(r.d?.wish?.id); if (r.s !== 201) ok(false, 'create ' + i, r); }
let r = await mk(11);
ok(r.s === 409 && r.d.error === 'limit_reached', 'limit 10 open', r);
await j(`/api/wishes/${ids[0]}`, { method: 'PATCH', body: { closed: true } }, a);
r = await mk(12); ok(r.s === 201, 'after closing one, can create', r);
// auto-close by past event date
sql(`update wishes set event_date = now()::date - 20 where id='${ids[1]}'`);
r = await j(`/api/wishes/${ids[1]}`);
ok(r.d.wish.closed === true && r.d.wish.autoClosed === true, 'auto-closed after event', r.d.wish);
r = await j(`/api/wishes/${ids[1]}/contributions`, { method: 'POST', body: { amount: 100, from: 'x' } });
ok(r.s === 403, 'auto-closed rejects gifts', r);
sql(`update wishes set event_date = null, created_at = now() - interval '200 days' where id='${ids[2]}'`);
r = await j(`/api/wishes/${ids[2]}`); ok(r.d.wish.autoClosed === true, 'no-date old wish auto-closed');
r = await j(`/api/wishes/${ids[3]}`); ok(r.d.wish.autoClosed === false && r.d.wish.closed === false, 'fresh wish open');
// group gift
r = await j(`/api/wishes/${ids[3]}/contributions`, { method: 'POST', body: { amount: 7000, from: 'Офис', message: 'от всех', groupSize: 7 } });
ok(r.s === 201 && r.d.contribution.groupSize === 7, 'group gift', r);
r = await j(`/api/wishes/${ids[3]}/contributions`, { method: 'POST', body: { amount: 7000, from: 'Офис', groupSize: 1 } });
ok(r.s === 400, 'groupSize 1 rejected', r);
// senders30
for (let i = 0; i < 72; i++) await j(`/api/wishes/${ids[4]}/contributions`, { method: 'POST', body: { amount: 100, from: `Друг ${i}` } });
await j(`/api/wishes/${ids[4]}/contributions`, { method: 'POST', body: { amount: 100, from: 'друг 0' } });
r = await j('/api/my/wishes', {}, a);
ok(r.d.senders30 === 73, 'senders30 counts distinct names (group = 1)', r.d.senders30);
const rr = await fetch(`${B}/w/${ids[3]}/report`); ok(rr.status === 200, 'report page 200');
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
