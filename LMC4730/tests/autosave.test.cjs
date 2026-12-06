const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const script = readFileSync(path.join(__dirname, '../data/map-autosave.js'), 'utf8');
const plain = value => JSON.parse(JSON.stringify(value));
const base = () => ({ image: '', imageAlt: 'Test map', regions: { forest: { x: 30, y: 15, image: '' } }, creatures: { Goblin: { x: 13, y: 32, image: 'assets/goblin.jpg' } } });
const response = (data, status = 200, contentType = 'application/json') => ({
  ok: status >= 200 && status < 300, status,
  headers: { get: name => name === 'content-type' ? contentType : null },
  json: async () => data,
});
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
async function settle() { for (let i = 0; i < 10; i++) await Promise.resolve(); }
function fixture(handler) {
  const context = vm.createContext({ window: {} });
  vm.runInContext(script, context);
  let draft = base(), allowed = true, nextTimer = 1;
  const states = [], saved = [], calls = [], timers = new Map();
  const controller = context.window.MYTHICAL_HUNT_AUTOSAVE.create({
    initialMap: draft,
    getDraft: () => draft,
    canSave: () => allowed,
    onState: state => states.push(plain(state)),
    onSaved: map => saved.push(plain(map)),
    fetchImpl: async (url, request) => {
      calls.push({ url, ...request });
      if (handler) return handler(request, calls);
      return response({ map: request.method === 'POST' ? JSON.parse(request.body).map : base(), revision: `r${calls.length}` });
    },
    setTimer: callback => { const id = nextTimer++; timers.set(id, callback); return id; },
    clearTimer: id => timers.delete(id),
  });
  return {
    controller, states, saved, calls, timers,
    get draft() { return draft; }, set draft(value) { draft = value; },
    allow(value) { allowed = value; },
    async fire() {
      const jobs = [...timers.values()]; timers.clear();
      for (const callback of jobs) callback();
      await settle();
    },
  };
}

test('initialization is single-shot, recognizes reordered keys, and never writes unchanged settings', async () => {
  const data = base();
  const reordered = { creatures: data.creatures, regions: data.regions, imageAlt: data.imageAlt, image: data.image };
  const f = fixture(() => response({ map: reordered, revision: 'r1' }));
  const first = f.controller.init(), second = f.controller.init();
  assert.equal(first, second);
  await first;
  f.controller.schedule(); await f.controller.flush();
  assert.equal(f.controller.mode(), 'local');
  assert.equal(f.controller.pending(), false);
  assert.equal(f.calls.length, 1);
  assert.equal(f.timers.size, 0);
});

test('dirty edits made while initial GET is pending survive and save after recognition', async () => {
  const gate = deferred();
  const f = fixture(request => request.method === 'POST'
    ? response({ map: JSON.parse(request.body).map, revision: 'r2' }) : gate.promise);
  const init = f.controller.init();
  f.draft.regions.forest.x = 44;
  f.controller.schedule();
  assert.equal(f.timers.size, 0);
  gate.resolve(response({ map: base(), revision: 'r1' })); await init;
  assert.equal(f.draft.regions.forest.x, 44);
  assert.equal(f.timers.size, 1);
  await f.fire();
  assert.equal(f.saved[0].regions.forest.x, 44);
  assert.equal(f.controller.pending(), false);
});

test('a stale initial map becomes a non-retrying conflict without replacing the draft', async () => {
  const latest = base(); latest.regions.forest.x = 55;
  const f = fixture(() => response({ map: latest, revision: 'r2' }));
  await f.controller.init();
  assert.equal(f.controller.mode(), 'conflict');
  assert.equal(f.draft.regions.forest.x, 30);
  f.draft.regions.forest.y = 60;
  f.controller.schedule(); await f.controller.flush();
  assert.equal(f.calls.length, 1);
  assert.equal(f.timers.size, 0);
});

test('edits debounce and POST one snapshot with the last acknowledged revision', async () => {
  const f = fixture(); await f.controller.init();
  f.draft.regions.forest.x = 42; f.controller.schedule();
  f.draft.regions.forest.x = 43; f.controller.schedule();
  assert.equal(f.timers.size, 1);
  await f.fire();
  const body = JSON.parse(f.calls[1].body);
  assert.equal(body.map.regions.forest.x, 43);
  assert.equal(body.revision, 'r1');
  assert.equal(f.calls[1].headers['Content-Type'], 'application/json');
  assert.equal(f.controller.pending(), false);
  assert.equal(f.states.at(-1).phase, 'saved');
});

test('single-flight saves acknowledge only the sent snapshot and queue newer edits with the new revision', async () => {
  const gate = deferred();
  let postCount = 0;
  const f = fixture(request => {
    if (request.method !== 'POST') return response({ map: base(), revision: 'r1' });
    if (++postCount === 1) return gate.promise;
    return response({ map: JSON.parse(request.body).map, revision: 'r3' });
  });
  await f.controller.init();
  f.draft.regions.forest.x = 40;
  const saving = f.controller.flush();
  assert.equal(f.controller.flush(), saving);
  await settle();
  const sent = JSON.parse(f.calls[1].body).map;
  f.draft.regions.forest.x = 70;
  f.controller.schedule();
  assert.equal(f.timers.size, 0);
  assert.equal(f.calls.length, 2);
  gate.resolve(response({ map: sent, revision: 'r2' })); await saving;
  assert.equal(f.saved[0].regions.forest.x, 40);
  assert.equal(f.draft.regions.forest.x, 70);
  assert.equal(f.controller.pending(), true);
  assert.equal(f.timers.size, 1);
  await f.fire();
  assert.equal(JSON.parse(f.calls[2].body).revision, 'r2');
  assert.equal(f.saved[1].regions.forest.x, 70);
  assert.equal(f.controller.pending(), false);
});

test('paused drag, invalid coordinates, and uncommitted image fields never POST', async () => {
  const f = fixture(); await f.controller.init();
  f.draft.regions.forest.x = 60; f.controller.schedule();
  f.allow(false); f.controller.pause();
  assert.equal(f.timers.size, 0);
  f.controller.schedule(); await f.controller.flush(); await f.fire();
  assert.equal(f.calls.length, 1);
  assert.equal(f.controller.pending(), true);
  f.draft = base(); f.allow(true); f.controller.schedule();
  assert.equal(f.controller.pending(), false);
  assert.equal(f.timers.size, 0);
  assert.equal(f.calls.length, 1);
});

test('an existing save may finish during a drag but cannot queue intermediate positions', async () => {
  const gate = deferred();
  const f = fixture(request => request.method === 'POST' ? gate.promise : response({ map: base(), revision: 'r1' }));
  await f.controller.init();
  f.draft.regions.forest.x = 40;
  const saving = f.controller.flush(); await settle();
  const sent = JSON.parse(f.calls[1].body).map;
  f.allow(false); f.controller.pause(); f.draft.regions.forest.x = 65;
  gate.resolve(response({ map: sent, revision: 'r2' })); await saving;
  assert.equal(f.timers.size, 0);
  assert.equal(f.controller.pending(), true);
  f.draft.regions.forest.x = 40; f.allow(true); f.controller.schedule();
  assert.equal(f.controller.pending(), false);
  assert.equal(f.calls.length, 2);
});

test('POST conflicts permanently stop autosave and retain the unsaved draft', async () => {
  const f = fixture(request => request.method === 'POST'
    ? response({ error: 'Concurrent change' }, 409) : response({ map: base(), revision: 'r1' }));
  await f.controller.init(); f.draft.regions.forest.x = 72;
  assert.equal(await f.controller.flush(), false);
  assert.equal(f.controller.mode(), 'conflict');
  assert.equal(f.draft.regions.forest.x, 72);
  assert.equal(f.controller.pending(), true);
  f.controller.schedule(); await f.controller.flush();
  assert.equal(f.calls.length, 2);
  assert.equal(f.saved.length, 0);
});

test('network and server failures do not loop; explicit flush retries without marking unsaved edits saved', async () => {
  for (const problem of [() => { throw new Error('offline'); }, () => response({ error: 'disk full' }, 500)]) {
    let fail = true;
    const f = fixture(request => {
      if (request.method !== 'POST') return response({ map: base(), revision: 'r1' });
      if (fail) return problem();
      return response({ map: JSON.parse(request.body).map, revision: 'r2' });
    });
    await f.controller.init(); f.draft.imageAlt = 'New description';
    assert.equal(await f.controller.flush(), false);
    assert.equal(f.controller.mode(), 'error');
    assert.equal(f.controller.pending(), true);
    f.controller.schedule(); await f.fire();
    assert.equal(f.calls.length, 2);
    fail = false;
    assert.equal(await f.controller.flush(), true);
    assert.equal(f.controller.mode(), 'local');
    assert.equal(f.controller.pending(), false);
  }
});

test('static-host HTML, 404, network errors, and malformed GET results use download fallback only', async () => {
  for (const result of [
    () => response({}, 200, 'text/html'),
    () => response({}, 404),
    () => { throw new Error('offline'); },
    () => response({ hello: 'not an endpoint' }),
    () => response({ map: base(), revision: '' }),
  ]) {
    const f = fixture(result); await f.controller.init();
    assert.equal(f.controller.mode(), 'unavailable');
    f.draft.regions.forest.x = 41;
    f.controller.schedule(); await f.controller.flush();
    assert.equal(f.calls.length, 1);
    assert.equal(f.controller.pending(), true);
  }
});

test('a reverted draft after a lost POST reply still checks the server revision on manual retry', async () => {
  let writes = 0;
  const f = fixture(request => {
    if (request.method !== 'POST') return response({ map: base(), revision: 'r1' });
    if (++writes === 1) throw new Error('reply lost after write');
    return response({ error: 'Revision changed' }, 409);
  });
  await f.controller.init(); f.draft.regions.forest.x = 48;
  await f.controller.flush();
  f.draft = base();
  assert.equal(f.controller.pending(), false);
  assert.equal(f.controller.mode(), 'error');
  assert.equal(await f.controller.flush(), false);
  assert.equal(f.controller.mode(), 'conflict');
  assert.equal(f.calls.length, 3);
  assert.equal(f.saved.length, 0);
});

test('unexpected successful POST content never acknowledges a different or unknown map', async () => {
  for (const result of [response({}, 200, 'text/html'), response({ map: base(), revision: 'r2' }), response({ map: base() })]) {
    const f = fixture(request => request.method === 'POST' ? result : response({ map: base(), revision: 'r1' }));
    await f.controller.init(); f.draft.regions.forest.x = 48;
    assert.equal(await f.controller.flush(), false);
    assert.equal(f.controller.mode(), 'error');
    assert.equal(f.controller.pending(), true);
    assert.equal(f.saved.length, 0);
    assert.equal(f.timers.size, 0);
  }
});

test('state and saved callbacks receive copies that cannot change draft or acknowledgement', async () => {
  const f = fixture(); await f.controller.init();
  f.states.at(-1).savedMap.regions.forest.x = 99;
  assert.equal(f.controller.pending(), false);
  f.draft.regions.forest.x = 44; await f.controller.flush();
  f.saved[0].regions.forest.x = 99;
  assert.equal(f.draft.regions.forest.x, 44);
  assert.equal(f.controller.pending(), false);
});
