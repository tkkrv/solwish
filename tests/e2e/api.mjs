const B = 'http://localhost:3100', S = 'http://localhost:54321';
let fails = 0;
const ok = (cond, msg, extra) => { console.log(`${cond ? 'PASS' : 'FAIL'} ${msg}`, cond ? '' : JSON.stringify(extra ?? '')); if (!cond) fails++; };
const j = async (path, opts = {}, token) => {
  const headers = { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  const r = await fetch(B + path, { ...opts, headers, body: opts.body ? JSON.stringify(opts.body) : undefined });
  let d = null; try { d = await r.json(); } catch {}
  return { s: r.status, d };
};
const login = async (email) => (await (await fetch(S + '/auth/v1/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, token: '123456', type: 'email' }) })).json()).access_token;

const a = await login('owner@test.kz');
const b = await login('other@test.kz');

let r = await j('/api/wishes', { method: 'POST', body: { title: 'Test', creatorName: 'Aynura', payout: { kaspi: '87001234567' }, items: [{ title: 'Phone', goal: 100000 }] } });
ok(r.s === 401, 'create without login → 401', r);

r = await j('/api/wishes', { method: 'POST', body: { title: 'Test', creatorName: 'Aynura', payout: {}, items: [{ title: 'Phone', goal: 100000 }] } }, a);
ok(r.s === 400 && r.d.fields?.some((f) => f.startsWith('payout')), 'payout required', r);

r = await j('/api/wishes', { method: 'POST', body: { title: 'Test', creatorName: 'Aynura', payout: { kaspi: '123' }, goal: 1000 } }, a);
ok(r.s === 400, 'bad phone rejected', r);

r = await j('/api/wishes', { method: 'POST', body: { title: 'ДР Айнуры', creatorName: 'Айнура', currency: 'KZT', description: 'hi', eventDate: null,
  payout: { kaspi: '8 (700) 123-45-67', banks: ['kaspi', 'halyk', 'kaspi'], card: '4400430012345678', holder: 'Aynura T', note: '' },
  items: [{ title: 'Наушники', goal: 150000, url: 'https://kaspi.kz/shop/p/1' }, { title: 'Книга', goal: 10000, url: '' }] } }, a);
ok(r.s === 201 || r.s === 200, 'create wish', r);
const wish = r.d.wish; const id = wish?.id;
ok(wish?.payout?.kaspi === '+7 700 123 45 67' && wish?.payout?.card === '4400 4300 1234 5678', 'payout normalized', wish?.payout);
ok(JSON.stringify(wish?.payout?.banks) === '["kaspi","halyk"]', 'banks deduplicated', wish?.payout);
ok(wish?.goal === 160000 && wish?.currency === 'KZT' && wish.items[0].url && !wish.items[1].url, 'goal/items', wish);
ok(!('ownerId' in wish), 'ownerId not leaked on create', wish);

r = await j(`/api/wishes/${id}`);
ok(r.s === 200 && r.d.isOwner === false && !('ownerId' in r.d.wish), 'public GET', r);
r = await j(`/api/wishes/${id}`, {}, a);
ok(r.d.isOwner === true, 'owner GET isOwner', r.d);
r = await j(`/api/wishes/${id}`, {}, b);
ok(r.d.isOwner === false, 'other GET not owner');

r = await j(`/api/wishes/${id}`, { method: 'PATCH', body: { title: 'Hack' } }, b);
ok(r.s === 403, 'other cannot PATCH', r);
r = await j(`/api/wishes/${id}`, { method: 'PATCH', body: { title: 'Hack' } });
ok(r.s === 401 || r.s === 403, 'anon cannot PATCH', r);

// contributions
r = await j(`/api/wishes/${id}/contributions`, { method: 'POST', body: { amount: 20000, itemId: 'i1', from: 'Азамат', message: 'С днём рождения!', anonymous: false } });
ok(r.s === 201 && r.d.contribution.status === 'pending', 'contribution pending', r);
const c1 = r.d.contribution.id;
r = await j(`/api/wishes/${id}/contributions`, { method: 'POST', body: { amount: 5000, from: 'Секрет', message: 'от меня', anonymous: true } });
const c2 = r.d.contribution.id;
ok(r.s === 201, 'anon contribution', r);
r = await j(`/api/wishes/${id}/contributions`, { method: 'POST', body: { amount: 0.5, from: 'x' } });
ok(r.s === 400, 'too small amount rejected', r);
r = await j(`/api/wishes/${id}/contributions`, { method: 'POST', body: { amount: 1000, from: 'x', message: 'visit http://scam.ru' } });
ok(r.s === 400 && r.d.error === 'moderation', 'link in card moderated', r);

r = await j(`/api/wishes/${id}/gifts`);
ok(r.d.gifts.length === 0 && r.d.pending === 2 && r.d.total === 0, 'public summary: only pending', r.d);

r = await j(`/api/wishes/${id}/contributions`);
ok(r.s === 401, 'owner list requires auth', r);
r = await j(`/api/wishes/${id}/contributions`, {}, b);
ok(r.s === 403, 'other cannot list', r);
r = await j(`/api/wishes/${id}/contributions`, {}, a);
ok(r.s === 200 && r.d.contributions.length === 2 && r.d.contributions.find((x) => x.id === c2).from === 'Секрет', 'owner sees anon name', r.d);

r = await j(`/api/wishes/${id}/contributions/${c1}`, { method: 'PATCH', body: { status: 'confirmed' } }, b);
ok(r.s === 403, 'other cannot confirm', r);
r = await j(`/api/wishes/${id}/contributions/${c1}`, { method: 'PATCH', body: { status: 'confirmed' } }, a);
ok(r.s === 200 && r.d.contribution.status === 'confirmed', 'confirm', r);
r = await j(`/api/wishes/${id}/contributions/${c2}`, { method: 'PATCH', body: { status: 'confirmed' } }, a);
r = await j(`/api/wishes/${id}/gifts`);
ok(r.d.gifts.length === 2 && r.d.total === 25000 && r.d.pending === 0, 'summary after confirm', r.d);
const anonPublic = r.d.gifts.find((g) => g.id === c2);
ok(anonPublic.from === '' && anonPublic.anonymous, 'anon name hidden publicly', anonPublic);
ok(r.d.amountsHidden && r.d.gifts.every((g) => g.amount === 0) && r.d.perItem.i1 === 20000, 'per-gift amounts hidden publicly', r.d);

// card
let res = await fetch(`${B}/card/${c1}`); let html = await res.text();
ok(res.status === 200 && html.includes('С днём рождения!'), 'card page', res.status);
ok(!/20[\s\u00a0\u202f]?000/.test(html), 'card hides amount');
res = await fetch(`${B}/card/${c2}`); html = await res.text();
ok(!html.includes('Секрет'), 'anon card hides name');
res = await fetch(`${B}/card/${c1}/story`);
ok(res.status === 200 && res.headers.get('content-type') === 'image/png', 'story png', res.status);
await j(`/api/wishes/${id}/contributions/${c2}`, { method: 'PATCH', body: { status: 'rejected' } }, a);
res = await fetch(`${B}/card/${c2}`); html = await res.text();
ok(/not found|не найдена|табылмады/i.test(html), 'rejected card not shown');

// reservations
r = await j(`/api/wishes/${id}/reservations`, { method: 'POST', body: { itemId: 'i2', name: 'Дана' } });
ok(r.s === 201 && r.d.token, 'reserve', r);
const tok = r.d.token;
r = await j(`/api/wishes/${id}/reservations`, { method: 'POST', body: { itemId: 'i2', name: 'Ерлан' } });
ok(r.s === 409 && r.d.error === 'already_reserved', 'double reserve 409', r);
r = await j(`/api/wishes/${id}/reservations`, { method: 'POST', body: { itemId: 'i9', name: 'X' } });
ok(r.s === 404, 'unknown item 404', r);
r = await j(`/api/wishes/${id}/gifts`);
ok(r.d.reservations.length === 1 && r.d.reservations[0].name === 'Дана' && !('token' in r.d.reservations[0]), 'reservation public without token', r.d.reservations);
r = await j(`/api/wishes/${id}/reservations?item=i2&token=wrong`, { method: 'DELETE' });
ok(r.s === 404, 'wrong token cannot cancel', r);
r = await j(`/api/wishes/${id}/reservations?item=i2&token=${tok}`, { method: 'DELETE' });
ok(r.s === 200, 'cancel with token', r);
await j(`/api/wishes/${id}/reservations`, { method: 'POST', body: { itemId: 'i1', name: 'Ерлан' } });
r = await j(`/api/wishes/${id}/reservations?item=i1`, { method: 'DELETE' }, b);
ok(r.s === 403, 'other cannot clear', r);
r = await j(`/api/wishes/${id}/reservations?item=i1`, { method: 'DELETE' }, a);
ok(r.s === 200, 'owner clears', r);

// my wishes
r = await j('/api/my/wishes', {}, a);
ok(r.s === 200 && r.d.wishes.length === 1 && r.d.wishes[0].stats.raised === 20000 && r.d.wishes[0].stats.count === 1, 'my wishes stats', r.d);
r = await j('/api/my/wishes', {}, b);
ok(r.d.wishes.length === 0, 'other has none');
r = await j('/api/my/wishes');
ok(r.s === 401, 'my requires auth');

// phone of another country, unknown bank rejected
r = await j(`/api/wishes/${id}`, { method: 'PATCH', body: { payout: { kaspi: '+998 90 123 45 67', banks: ['bank-x'] } } }, a);
ok(r.s === 400, 'unknown bank rejected', r);
r = await j(`/api/wishes/${id}`, { method: 'PATCH', body: { payout: { kaspi: '+998 90 123 45 67' } } }, a);
ok(r.s === 200 && r.d.wish.payout.kaspi === '+998901234567', 'international phone', r.d?.wish?.payout);

// update: items keep ids, remove item, payout change
r = await j(`/api/wishes/${id}`, { method: 'PATCH', body: { items: [{ id: 'i1', title: 'Наушники Pro', goal: 170000 }, { title: 'Цветы', goal: 5000, url: 'https://flowers.kz' }], payout: { note: 'Halyk по номеру' } } }, a);
ok(r.s === 200 && r.d.wish.items[0].id === 'i1' && r.d.wish.items[1].id !== 'i2' && r.d.wish.goal === 175000 && r.d.wish.payout.note && !r.d.wish.payout.kaspi, 'update items/payout', r.d);

// close blocks gifts & reservations
await j(`/api/wishes/${id}`, { method: 'PATCH', body: { closed: true } }, a);
r = await j(`/api/wishes/${id}/contributions`, { method: 'POST', body: { amount: 1000, from: 'x' } });
ok(r.s === 403 && r.d.reason === 'closed', 'closed blocks gifts', r);
r = await j(`/api/wishes/${id}/reservations`, { method: 'POST', body: { itemId: 'i1', name: 'X' } });
ok(r.s === 403, 'closed blocks reserve', r);

// pages
for (const p of ['/', '/create', '/my', '/demo', '/pricing', '/terms', '/privacy', `/w/${id}`, `/w/${id}/manage`, `/w/${id}/opengraph-image`, `/w/${id}/poster`, '/opengraph-image']) {
  const rr = await fetch(B + p);
  ok(rr.status === 200, `GET ${p} ${rr.status}`);
}
res = await fetch(`${B}/w/${id}`); html = await res.text();
ok(!html.includes('owner_id') && !html.includes('ownerId'), 'wish html has no owner id');

// delete
r = await j(`/api/wishes/${id}`, { method: 'DELETE' }, b);
ok(r.s === 403, 'other cannot delete');
r = await j(`/api/wishes/${id}`, { method: 'DELETE' }, a);
ok(r.s === 200, 'owner deletes');
r = await j(`/api/wishes/${id}`);
ok(r.s === 404, 'gone');
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
