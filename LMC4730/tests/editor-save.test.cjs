const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { Readable } = require('node:stream');
const { pathToFileURL } = require('node:url');

const pluginModule = import(pathToFileURL(path.resolve(__dirname, '../../scripts/lmc4730-map-editor-plugin.js')));
const START = '// MAP CONFIG START';
const END = '// MAP CONFIG END';

async function fixture(t, options = {}) {
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'lmc4730-map-save-'));
  const root = path.join(temporary, 'workspace');
  const directory = path.join(root, 'LMC4730/data');
  await fs.mkdir(directory, { recursive: true });
  t.after(() => fs.rm(temporary, { recursive: true, force: true }));
  const map = {
    image: '', imageAlt: 'World map', extraMapSetting: { preserve: true },
    regions: { forest: { x: 30, y: 15, image: '', symbol: '♧', extraMarkerSetting: 'keep' } },
    creatures: { Goblin: { x: 13, y: 32, image: 'assets/goblin.jpg', mark: 'G' } },
  };
  const prefix = options.prefix || Buffer.from('// Before map — keep this comment\r\n');
  const suffix = options.suffix || Buffer.from('\r\n// Book art stays independent\r\nwindow.MYTHICAL_HUNT_JOURNAL_ART = { Goblin: [{image:"assets/book.jpg"}] };\r\n');
  const source = Buffer.concat([prefix, Buffer.from(`${START}\r\nwindow.MYTHICAL_HUNT_MAP = ${JSON.stringify(map, null, 2)};\r\n${END}`), suffix]);
  const target = path.join(directory, 'regions.js');
  await fs.writeFile(target, source);
  const { createMapConfigMiddleware } = await pluginModule;
  const loggedErrors = [];
  const middleware = createMapConfigMiddleware({ root, logger: { error(...args) { loggedErrors.push(args); } } });

  function request(method = 'GET', payload, options = {}) {
    return new Promise((resolve, reject) => {
      const body = options.rawBody ?? (payload === undefined ? '' : JSON.stringify(payload));
      const req = Readable.from(options.chunks || [Buffer.from(body)]);
      req.method = method;
      req.url = options.url || '/__lmc4730/map-config';
      req.headers = {
        host: '127.0.0.1:4178', origin: 'http://127.0.0.1:4178',
        'sec-fetch-site': 'same-origin', 'content-type': 'application/json', ...options.headers,
      };
      req.socket = { remoteAddress: options.remoteAddress || '127.0.0.1' };
      const headers = {};
      const res = {
        statusCode: 200,
        setHeader(key, value) { headers[key.toLowerCase()] = value; },
        end(text) { resolve({ status: this.statusCode, body: JSON.parse(text), headers }); },
      };
      Promise.resolve(middleware(req, res, () => resolve({ next: true }))).catch(reject);
    });
  }
  return { temporary, root, target, map, source, prefix, suffix, request, loggedErrors };
}

test('local GET returns map and revision without writing, and skips unrelated routes', async t => {
  const f = await fixture(t);
  const response = await f.request('GET', undefined, { headers: { origin: undefined } });
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.map, f.map);
  assert.match(response.body.revision, /^[a-f0-9]{64}$/);
  assert.equal(response.headers['cache-control'], 'no-store');
  assert.deepEqual(await fs.readFile(f.target), f.source);
  await assert.rejects(fs.access(`${f.target}.bak`));
  assert.deepEqual(await f.request('GET', undefined, { url: '/LMC4730/' }), { next: true });
});

test('saves image paths and coordinates while preserving all other settings and outside-map bytes', async t => {
  const f = await fixture(t, {
    prefix: Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf, 0xff]), Buffer.from('// Preserve even non-map bytes\r\n')]),
  });
  const state = (await f.request()).body;
  state.map.image = 'assets/new-world.webp';
  state.map.imageAlt = 'My custom map';
  state.map.regions.forest.x = 45.75;
  state.map.regions.forest.y = 80;
  state.map.regions.forest.image = 'assets/forest-icon.png';
  state.map.creatures.Goblin.image = 'assets/goblin-icon.png';
  state.map.creatures.Goblin.x = 0;
  state.map.creatures.Goblin.y = 100;
  state.map.extraMapSetting = { preserve: false };
  state.map.regions.forest.symbol = 'Do not overwrite';
  state.map.regions.forest.extraMarkerSetting = 'Do not overwrite';
  state.map.creatures.Goblin.mark = 'Do not overwrite';
  const saved = await f.request('POST', state);
  assert.equal(saved.status, 200);
  assert.notEqual(saved.body.revision, state.revision);
  assert.equal(saved.body.map.image, 'assets/new-world.webp');
  assert.deepEqual(saved.body.map.extraMapSetting, { preserve: true });
  assert.equal(saved.body.map.regions.forest.symbol, '♧');
  assert.equal(saved.body.map.regions.forest.extraMarkerSetting, 'keep');
  assert.equal(saved.body.map.creatures.Goblin.mark, 'G');
  assert.equal(saved.body.map.creatures.Goblin.y, 100);
  const bytes = await fs.readFile(f.target);
  assert.deepEqual(bytes.subarray(0, f.prefix.length), f.prefix);
  assert.deepEqual(bytes.subarray(-f.suffix.length), f.suffix);
  assert.deepEqual(await fs.readFile(`${f.target}.bak`), f.source);
  assert.deepEqual((await f.request()).body, saved.body);
  assert.deepEqual((await fs.readdir(path.dirname(f.target))).sort(), ['regions.js', 'regions.js.bak']);
});

test('an unchanged save does not rewrite map comments or create a backup', async t => {
  const f = await fixture(t);
  const state = (await f.request()).body;
  assert.deepEqual((await f.request('POST', state)).body, state);
  assert.deepEqual(await fs.readFile(f.target), f.source);
  await assert.rejects(fs.access(`${f.target}.bak`));
});

test('edits to book data do not conflict and are preserved in the updated file and backup', async t => {
  const f = await fixture(t);
  const state = (await f.request()).body;
  const bookEdit = Buffer.concat([f.source, Buffer.from('// A new book illustration\n')]);
  await fs.writeFile(f.target, bookEdit);
  assert.equal((await f.request()).body.revision, state.revision);
  state.map.regions.forest.x = 64;
  assert.equal((await f.request('POST', state)).status, 200);
  assert.match((await fs.readFile(f.target, 'utf8')), /A new book illustration\n$/);
  assert.deepEqual(await fs.readFile(`${f.target}.bak`), bookEdit);
});

test('stale map revisions and concurrent writes cannot overwrite a newer saved map', async t => {
  const f = await fixture(t);
  const original = (await f.request()).body;
  const first = structuredClone(original);
  first.map.image = 'assets/first.jpg';
  const second = structuredClone(original);
  second.map.image = 'assets/second.jpg';
  const responses = await Promise.all([f.request('POST', first), f.request('POST', second)]);
  assert.deepEqual(responses.map(result => result.status).sort(), [200, 409]);
  const winner = responses.find(result => result.status === 200);
  assert.deepEqual((await f.request()).body, winner.body);
  const current = await fs.readFile(f.target);
  assert.equal((await f.request('POST', original)).status, 409);
  assert.deepEqual(await fs.readFile(f.target), current);
});

test('an external edit during saving is detected before replacing the source', async t => {
  const f = await fixture(t);
  const state = (await f.request()).body;
  state.map.image = 'assets/new.jpg';
  const changed = Buffer.concat([f.source, Buffer.from('// Concurrent edit\n')]);
  const originalRead = fs.readFile;
  let targetReads = 0;
  fs.readFile = async function (file, ...args) {
    if (file === f.target && ++targetReads === 2) await fs.writeFile(f.target, changed);
    return originalRead.call(this, file, ...args);
  };
  let response;
  try { response = await f.request('POST', state); }
  finally { fs.readFile = originalRead; }
  assert.equal(response.status, 409);
  assert.deepEqual(await fs.readFile(f.target), changed);
  assert.deepEqual(await fs.readdir(path.dirname(f.target)), ['regions.js']);
});

test('a new successful save keeps the immediately previous version as its backup', async t => {
  const f = await fixture(t);
  const first = (await f.request()).body;
  first.map.image = 'assets/one.jpg';
  const second = (await f.request('POST', first)).body;
  const firstBytes = await fs.readFile(f.target);
  second.map.image = 'assets/two.jpg';
  assert.equal((await f.request('POST', second)).status, 200);
  assert.deepEqual(await fs.readFile(`${f.target}.bak`), firstBytes);
});

test('retries temporary source replacement locks and preserves the previous version', async t => {
  const f = await fixture(t);
  const state = (await f.request()).body;
  state.map.regions.forest.x = 47;
  const originalRename = fs.rename;
  const failures = ['EPERM', 'EACCES', 'EBUSY'];
  let attempts = 0;
  fs.rename = async function (from, to) {
    if (to === f.target && attempts++ < failures.length) {
      throw Object.assign(new Error('Temporary replacement lock'), { code: failures[attempts - 1] });
    }
    return originalRename.call(this, from, to);
  };
  let response;
  try { response = await f.request('POST', state); }
  finally { fs.rename = originalRename; }
  assert.equal(response.status, 200);
  assert.equal(attempts, 4);
  assert.equal((await f.request()).body.map.regions.forest.x, 47);
  assert.deepEqual(await fs.readFile(`${f.target}.bak`), f.source);
  assert.deepEqual((await fs.readdir(path.dirname(f.target))).sort(), ['regions.js', 'regions.js.bak']);
  assert.deepEqual(f.loggedErrors, []);
});

test('retries a locked backup before atomically replacing the source', async t => {
  const f = await fixture(t);
  const first = (await f.request()).body;
  first.map.image = 'assets/one.jpg';
  const state = (await f.request('POST', first)).body;
  const previous = await fs.readFile(f.target);
  state.map.image = 'assets/two.jpg';
  const originalRename = fs.rename;
  let attempts = 0;
  fs.rename = async function (from, to) {
    if (to === `${f.target}.bak` && ++attempts === 1) {
      throw Object.assign(new Error('Temporary backup lock'), { code: 'EBUSY' });
    }
    return originalRename.call(this, from, to);
  };
  let response;
  try { response = await f.request('POST', state); }
  finally { fs.rename = originalRename; }
  assert.equal(response.status, 200);
  assert.equal(attempts, 2);
  assert.equal((await f.request()).body.map.image, 'assets/two.jpg');
  assert.deepEqual(await fs.readFile(`${f.target}.bak`), previous);
  assert.deepEqual((await fs.readdir(path.dirname(f.target))).sort(), ['regions.js', 'regions.js.bak']);
});

test('persistent replacement failure stops retrying, logs the error, and retains source and backup', async t => {
  const f = await fixture(t);
  const state = (await f.request()).body;
  state.map.image = 'assets/not-saved.jpg';
  const originalRename = fs.rename;
  const failure = Object.assign(new Error('Persistent replacement lock'), { code: 'EPERM' });
  let attempts = 0;
  fs.rename = async function (from, to) {
    if (to === f.target) { attempts++; throw failure; }
    return originalRename.call(this, from, to);
  };
  let response;
  try { response = await f.request('POST', state); }
  finally { fs.rename = originalRename; }
  assert.equal(response.status, 500);
  assert.equal(attempts, 6);
  assert.match(response.body.error, /busy or access was denied \(EPERM\)/);
  assert.deepEqual(await fs.readFile(f.target), f.source);
  assert.deepEqual(await fs.readFile(`${f.target}.bak`), f.source);
  assert.deepEqual((await fs.readdir(path.dirname(f.target))).sort(), ['regions.js', 'regions.js.bak']);
  assert.equal(f.loggedErrors.length, 1);
  assert.equal(f.loggedErrors[0][1], failure);
});

test('an external edit between replacement attempts is protected from the retry', async t => {
  const f = await fixture(t);
  const state = (await f.request()).body;
  state.map.image = 'assets/not-saved.jpg';
  const changed = Buffer.concat([f.source, Buffer.from('// External edit during retry\n')]);
  const originalRename = fs.rename;
  let attempts = 0;
  fs.rename = async function (from, to) {
    if (to === f.target && ++attempts === 1) {
      await fs.writeFile(f.target, changed);
      throw Object.assign(new Error('Temporary replacement lock'), { code: 'EPERM' });
    }
    return originalRename.call(this, from, to);
  };
  let response;
  try { response = await f.request('POST', state); }
  finally { fs.rename = originalRename; }
  assert.equal(response.status, 409);
  assert.equal(attempts, 1);
  assert.deepEqual(await fs.readFile(f.target), changed);
  assert.deepEqual(await fs.readFile(`${f.target}.bak`), f.source);
  assert.deepEqual((await fs.readdir(path.dirname(f.target))).sort(), ['regions.js', 'regions.js.bak']);
  assert.deepEqual(f.loggedErrors, []);
});

test('backup file validation runs again before retrying its replacement', async t => {
  const f = await fixture(t);
  const state = (await f.request()).body;
  state.map.image = 'assets/not-saved.jpg';
  const originalRename = fs.rename;
  let attempts = 0;
  fs.rename = async function (from, to) {
    if (to === `${f.target}.bak` && ++attempts === 1) {
      await fs.mkdir(to);
      throw Object.assign(new Error('Temporary backup lock'), { code: 'EBUSY' });
    }
    return originalRename.call(this, from, to);
  };
  let response;
  try { response = await f.request('POST', state); }
  finally { fs.rename = originalRename; }
  assert.equal(response.status, 409);
  assert.equal(attempts, 1);
  assert.deepEqual(await fs.readFile(f.target), f.source);
  assert.equal((await fs.stat(`${f.target}.bak`)).isDirectory(), true);
  assert.deepEqual((await fs.readdir(path.dirname(f.target))).sort(), ['regions.js', 'regions.js.bak']);
});

test('unrelated filesystem errors fail immediately and log details without exposing them in the response', async t => {
  const f = await fixture(t);
  const state = (await f.request()).body;
  state.map.image = 'assets/not-saved.jpg';
  const originalRename = fs.rename;
  const failure = Object.assign(new Error('Internal filesystem details'), { code: 'EIO' });
  let attempts = 0;
  fs.rename = async function (from, to) {
    if (to === f.target) { attempts++; throw failure; }
    return originalRename.call(this, from, to);
  };
  let response;
  try { response = await f.request('POST', state); }
  finally { fs.rename = originalRename; }
  assert.equal(response.status, 500);
  assert.equal(attempts, 1);
  assert.match(response.body.error, /development server terminal/);
  assert.doesNotMatch(response.body.error, /Internal filesystem details/);
  assert.deepEqual(await fs.readFile(f.target), f.source);
  assert.deepEqual((await fs.readdir(path.dirname(f.target))).sort(), ['regions.js', 'regions.js.bak']);
  assert.equal(f.loggedErrors[0][1], failure);
});

test('rejects network clients, spoofed hosts, cross-site requests, and POST without Origin', async t => {
  const f = await fixture(t);
  const state = (await f.request()).body;
  for (const options of [
    { remoteAddress: '192.168.0.2' },
    { headers: { host: 'evil.example:4178', origin: 'http://evil.example:4178' } },
    { headers: { host: 'localhost.evil.example:4178' } },
    { headers: { host: '127.0.0.1:99999' } },
    { headers: { origin: 'https://127.0.0.1:4178' } },
    { headers: { origin: 'http://evil.example' } },
    { headers: { origin: undefined } },
    { headers: { 'sec-fetch-site': 'cross-site' } },
    { headers: { 'sec-fetch-site': 'same-site' } },
  ]) assert.equal((await f.request('POST', state, options)).status, 403);
  assert.equal((await f.request('GET', undefined, { headers: { origin: 'null' } })).status, 403);
  assert.equal((await f.request('GET', undefined, {
    remoteAddress: '::1', headers: { host: '[::1]:4178', origin: 'http://[::1]:4178' },
  })).status, 200);
  assert.equal((await f.request('GET', undefined, {
    remoteAddress: '::ffff:127.0.0.1', headers: { host: 'localhost:4178', origin: 'http://localhost:4178' },
  })).status, 200);
  assert.deepEqual(await fs.readFile(f.target), f.source);
});

test('rejects unsafe methods, non-JSON, invalid JSON, large bodies, and arbitrary file/source fields', async t => {
  const f = await fixture(t);
  const state = (await f.request()).body;
  assert.equal((await f.request('DELETE')).status, 405);
  assert.equal((await f.request('POST', state, { headers: { 'content-type': 'text/plain' } })).status, 415);
  assert.equal((await f.request('POST', undefined, { rawBody: '{oops' })).status, 400);
  assert.equal((await f.request('POST', state, { headers: { 'content-length': '65537' } })).status, 413);
  assert.equal((await f.request('POST', undefined, { chunks: [Buffer.alloc(40000), Buffer.alloc(40000)] })).status, 413);
  for (const extra of [{ file: '../../other.js' }, { source: 'process.exit()' }]) {
    assert.equal((await f.request('POST', { ...state, ...extra })).status, 400);
  }
  assert.deepEqual(await fs.readFile(f.target), f.source);
});

test('rejects invalid coordinates, image values, and mismatched marker names', async t => {
  const f = await fixture(t);
  const state = (await f.request()).body;
  const mutations = [
    data => { data.map.regions.forest.x = -1; },
    data => { data.map.regions.forest.y = 101; },
    data => { data.map.regions.forest.x = '50'; },
    data => { data.map.regions.forest.x = null; },
    data => { data.map.regions.forest.image = {}; },
    data => { data.map.creatures.Goblin.image = 'x'.repeat(4097); },
    data => { data.map.image = 'x\0y'; },
    data => { data.map.imageAlt = 'x'.repeat(1025); },
    data => { data.map.imageAlt = '// MAP CONFIG START'; },
    data => { data.map.regions.forest.image = '// MAP CONFIG END'; },
    data => { delete data.map.regions.forest; },
    data => { data.map.creatures.NewCreature = data.map.creatures.Goblin; },
    data => { data.map.creatures = []; },
    data => { data.revision = 'invalid'; },
  ];
  for (const mutate of mutations) {
    const payload = structuredClone(state);
    mutate(payload);
    assert.equal((await f.request('POST', payload)).status, 400);
  }
  assert.deepEqual(await fs.readFile(f.target), f.source);
});

test('submitted JavaScript-like image strings remain inert serialized data', async t => {
  const f = await fixture(t);
  const state = (await f.request()).body;
  const image = '</script><script>process.exit()</script>\u2028"; globalThis.injected = true;';
  state.map.image = image;
  const saved = await f.request('POST', state);
  assert.equal(saved.status, 200);
  assert.equal((await f.request()).body.map.image, image);
  assert.ok(!(await fs.readFile(f.target, 'utf8')).includes('</script>'));
  assert.equal(globalThis.injected, undefined);
});

test('missing, duplicate, or executable-invalid local map blocks fail without modifying the source', async t => {
  const f = await fixture(t);
  for (const source of [
    '// no marker pair',
    `${START}\n${START}\n${END}`,
    `${START}\nwindow.MYTHICAL_HUNT_MAP = process.env;\n${END}`,
    `${START}\nwhile (true) {}\n${END}`,
  ]) {
    await fs.writeFile(f.target, source);
    assert.equal((await f.request()).status, 409);
    assert.equal(await fs.readFile(f.target, 'utf8'), source);
  }
});

test('rejects data directories resolving outside the configured workspace', async t => {
  const f = await fixture(t);
  const outside = path.join(f.temporary, 'outside');
  const directory = path.dirname(f.target);
  await fs.rename(directory, outside);
  try { await fs.symlink(outside, directory, process.platform === 'win32' ? 'junction' : 'dir'); }
  catch (error) {
    if (error.code === 'EPERM') { t.skip('Symlinks are unavailable in this environment.'); return; }
    throw error;
  }
  assert.equal((await f.request()).status, 403);
  assert.deepEqual(await fs.readFile(path.join(outside, 'regions.js')), f.source);
});

test('refuses a non-file backup rather than replacing it', async t => {
  const f = await fixture(t);
  await fs.mkdir(`${f.target}.bak`);
  const state = (await f.request()).body;
  state.map.image = 'assets/new.jpg';
  assert.equal((await f.request('POST', state)).status, 409);
  assert.deepEqual(await fs.readFile(f.target), f.source);
});

test('plugin registers only dev middleware and sends a targeted custom map-change event', async t => {
  const f = await fixture(t);
  const { lmc4730MapEditorPlugin } = await pluginModule;
  const plugin = lmc4730MapEditorPlugin();
  assert.equal(plugin.apply, 'serve');
  plugin.configResolved({ root: f.root });
  let registered;
  plugin.configureServer({ middlewares: { use(middleware) { registered = middleware; } } });
  assert.equal(typeof registered, 'function');
  const sent = [];
  const context = { file: f.target, server: { ws: { send(message) { sent.push(message); } } } };
  assert.deepEqual(plugin.handleHotUpdate(context), []);
  assert.deepEqual(sent, [{ type: 'custom', event: 'lmc4730:map-updated', data: {} }]);
  assert.equal(plugin.handleHotUpdate({ ...context, file: path.join(f.root, 'LMC3206/data/home.json') }), undefined);
  assert.equal(sent.length, 1);
});
