// Local-development file saving only. This middleware is never part of a build.
import { createHash, randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import vm from 'node:vm';

const ENDPOINT = '/__lmc4730/map-config';
const START = '// MAP CONFIG START';
const END = '// MAP CONFIG END';
const MAX_BODY_BYTES = 64 * 1024;
const RETRYABLE_RENAME_ERRORS = new Set(['EPERM', 'EACCES', 'EBUSY']);

class SaveError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const invalid = message => { throw new SaveError(400, message); };
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const inside = (root, target) => {
  const relative = path.relative(root, target);
  return relative !== '' && !relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative);
};

function checkRequestOrigin(req) {
  const address = req.socket?.remoteAddress || '';
  const host = req.headers.host || '';
  const match = /^(localhost|127\.0\.0\.1|\[::1\])(?::([0-9]{1,5}))?$/i.exec(host);
  const loopback = address === '::1' || /^127\.\d+\.\d+\.\d+$/.test(address)
    || /^::ffff:127\.\d+\.\d+\.\d+$/i.test(address);
  if (!loopback || !match || (match[2] && Number(match[2]) > 65535)) {
    throw new SaveError(403, 'File saving is only available from this computer through localhost.');
  }
  const origin = req.headers.origin;
  if ((origin !== undefined && origin !== `http://${host}`)
      || (req.method === 'POST' && origin === undefined)
      || ['cross-site', 'same-site'].includes(req.headers['sec-fetch-site'])) {
    throw new SaveError(403, 'Open the map editor on the same localhost address as the development server.');
  }
}

function splitSource(bytes) {
  const start = bytes.indexOf(START), end = bytes.indexOf(END);
  if (start < 0 || end <= start || start !== bytes.lastIndexOf(START) || end !== bytes.lastIndexOf(END)) {
    throw new SaveError(409, 'regions.js must contain one ordered MAP CONFIG START / END pair.');
  }
  const block = bytes.subarray(start, end + Buffer.byteLength(END));
  let map;
  try {
    // Only the existing, local map block is evaluated, never any submitted text.
    // Stringification also runs within the timeout, so getters cannot hang saving.
    const source = new TextDecoder('utf-8', { fatal: true }).decode(block);
    const serialized = vm.runInNewContext(`${source}\n;JSON.stringify(window.MYTHICAL_HUNT_MAP)`,
      { window: Object.create(null) }, { timeout: 100, contextCodeGeneration: { strings: false, wasm: false } });
    map = JSON.parse(serialized);
    if (!object(map) || !object(map.regions) || !object(map.creatures)) throw new Error('Invalid map');
  } catch {
    throw new SaveError(409, 'The existing map configuration cannot be safely read. Fix regions.js before saving.');
  }
  return {
    map,
    revision: createHash('sha256').update(block).digest('hex'),
    before: bytes.subarray(0, start),
    after: bytes.subarray(end + Buffer.byteLength(END)),
    newline: bytes.includes(Buffer.from('\r\n')) ? '\r\n' : '\n',
  };
}

function validateText(value, label, maxLength) {
  if (typeof value !== 'string' || value.length > maxLength || value.includes('\0')) {
    invalid(`${label} must be text of at most ${maxLength} characters.`);
  }
  if (value.includes(START) || value.includes(END)) {
    invalid(`${label} cannot contain the reserved map configuration boundary comments.`);
  }
}

function mergeMap(current, submitted) {
  if (!object(submitted)) invalid('Missing map configuration.');
  validateText(submitted.image, 'Map image', 4096);
  validateText(submitted.imageAlt, 'Map description', 1024);
  // Preserve unrecognized current settings; browser input may change only the
  // artwork paths and coordinates, not symbols, assignments, or future fields.
  const next = structuredClone(current);
  next.image = submitted.image;
  next.imageAlt = submitted.imageAlt;
  for (const group of ['regions', 'creatures']) {
    if (!object(submitted[group])) invalid(`Missing ${group} markers.`);
    const expected = Object.keys(current[group]);
    const provided = Object.keys(submitted[group]);
    if (expected.length !== provided.length || expected.some(key => !Object.hasOwn(submitted[group], key))) {
      invalid(`The ${group} marker names must match regions.js. Reload the editor after adding or removing markers.`);
    }
    for (const name of expected) {
      const pin = submitted[group][name];
      if (!object(pin) || !['x', 'y'].every(axis => Number.isFinite(pin[axis]) && pin[axis] >= 0 && pin[axis] <= 100)) {
        invalid(`${name}: coordinates must be numbers from 0 to 100.`);
      }
      validateText(pin.image, `${name} image`, 4096);
      if (!object(next[group][name])) throw new SaveError(409, 'An existing marker is invalid. Fix regions.js before saving.');
      next[group][name].image = pin.image;
      next[group][name].x = pin.x;
      next[group][name].y = pin.y;
    }
  }
  return next;
}

function updatedSource(parts, map) {
  const data = JSON.stringify(map, null, 2)
    .replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')
    .replace(/\n/g, parts.newline);
  return Buffer.concat([parts.before, Buffer.from(
    `${START}${parts.newline}window.MYTHICAL_HUNT_MAP = ${data};${parts.newline}${END}`), parts.after]);
}

async function assertRegularFile(target, allowMissing = false) {
  try {
    const stat = await fs.lstat(target);
    if (stat.isSymbolicLink() || !stat.isFile()) throw new SaveError(409, 'The map file or backup is not a regular local file.');
  } catch (error) {
    if (allowMissing && error.code === 'ENOENT') return;
    throw error;
  }
}

async function resolveSource(root) {
  const realRoot = await fs.realpath(root);
  const directory = await fs.realpath(path.join(realRoot, 'LMC4730', 'data'));
  if (!inside(realRoot, directory)) throw new SaveError(403, 'The map data must be inside this workspace.');
  const source = path.join(directory, 'regions.js');
  await assertRegularFile(source);
  return source;
}

async function replaceFile(temporary, target, validate) {
  // Windows file scanners can briefly prevent replacement even when writing is
  // allowed. Keep the replacement atomic, and check for external edits again
  // after every wait rather than overwriting a file that changed meanwhile.
  for (let attempt = 0; ; attempt++) {
    await validate();
    try {
      await fs.rename(temporary, target);
      return;
    } catch (error) {
      if (!RETRYABLE_RENAME_ERRORS.has(error.code) || attempt >= 5) throw error;
      await delay((attempt + 1) * 40);
    }
  }
}

function fileErrorMessage(error) {
  if (RETRYABLE_RENAME_ERRORS.has(error.code)) {
    return `The local map file is busy or access was denied (${error.code}). Close programs holding regions.js and retry.`;
  }
  if (error.code === 'ENOSPC') return 'The local map file could not be saved because the disk is full (ENOSPC).';
  if (error.code === 'EROFS') return 'The local map folder is read-only (EROFS).';
  if (error.code === 'ENOENT') return 'A required local map file is missing (ENOENT). Check regions.js and try again.';
  return 'The local map file could not be saved. Check the development server terminal for details.';
}

async function parseBody(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
    throw new SaveError(415, 'Send map changes as application/json.');
  }
  if (Number(req.headers['content-length']) > MAX_BODY_BYTES) throw new SaveError(413, 'The map update is too large.');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.length;
    if (size > MAX_BODY_BYTES) throw new SaveError(413, 'The map update is too large.');
    chunks.push(bytes);
  }
  let payload;
  try { payload = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { invalid('The map update is not valid JSON.'); }
  if (!object(payload) || Object.keys(payload).some(key => !['map', 'revision'].includes(key))
      || typeof payload.revision !== 'string' || !/^[a-f0-9]{64}$/.test(payload.revision)) {
    invalid('Send only the map configuration and its current revision.');
  }
  return payload;
}

// Exported separately to exercise the actual middleware with isolated fixtures.
export function createMapConfigMiddleware({ root, logger = console }) {
  let writeQueue = Promise.resolve();

  async function save(payload) {
    const target = await resolveSource(root);
    const previous = await fs.readFile(target);
    const parts = splitSource(previous);
    if (payload.revision !== parts.revision) {
      throw new SaveError(409, 'The map was changed outside this editor. Reload the saved map before editing again.');
    }
    const map = mergeMap(parts.map, payload.map);
    if (JSON.stringify(map) === JSON.stringify(parts.map)) return { map, revision: parts.revision };

    const next = updatedSource(parts, map);
    // Validate the exact replacement before any file is changed.
    const nextRevision = splitSource(next).revision;
    const backup = `${target}.bak`;
    const temporary = `${target}.${randomUUID()}.tmp`;
    const backupTemporary = `${backup}.${randomUUID()}.tmp`;
    try {
      await assertRegularFile(backup, true);
      await fs.writeFile(temporary, next, { flag: 'wx' });
      await fs.writeFile(backupTemporary, previous, { flag: 'wx' });
      // Changes outside the map block are preserved too. If any source bytes
      // changed during this operation, do not replace the user's latest file.
      const validate = async () => {
        await assertRegularFile(backup, true);
        if (await resolveSource(root) !== target || !(await fs.readFile(target)).equals(previous)) {
          throw new SaveError(409, 'regions.js changed while saving. Reload the saved map and try again.');
        }
      };
      await replaceFile(backupTemporary, backup, validate);
      await replaceFile(temporary, target, validate);
      return { map, revision: nextRevision };
    } finally {
      await Promise.all([temporary, backupTemporary].map(file => fs.unlink(file).catch(error => {
        if (error.code !== 'ENOENT') throw error;
      })));
    }
  }

  return async function mapConfigMiddleware(req, res, next) {
    if ((req.url || '').split('?')[0] !== ENDPOINT) return next();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      checkRequestOrigin(req);
      let result;
      if (req.method === 'GET') {
        const { map, revision } = splitSource(await fs.readFile(await resolveSource(root)));
        result = { map, revision };
      } else if (req.method === 'POST') {
        const payload = await parseBody(req);
        const pending = writeQueue.then(() => save(payload));
        writeQueue = pending.catch(() => {});
        result = await pending;
      } else {
        res.setHeader('Allow', 'GET, POST');
        throw new SaveError(405, 'Only GET and POST are supported.');
      }
      res.statusCode = 200;
      res.end(JSON.stringify(result));
    } catch (error) {
      if (!(error instanceof SaveError)) logger.error('[lmc4730-map-editor] Local map file operation failed:', error);
      res.statusCode = error instanceof SaveError ? error.status : 500;
      res.end(JSON.stringify({ error: error instanceof SaveError ? error.message : fileErrorMessage(error) }));
    }
  };
}

export function lmc4730MapEditorPlugin(options = {}) {
  let root = options.root;
  return {
    name: 'lmc4730-local-map-editor',
    apply: 'serve',
    configResolved(config) { root = path.resolve(options.root || config.root); },
    configureServer(server) {
      server.middlewares.use(createMapConfigMiddleware({ root: root || server.config.root }));
    },
    handleHotUpdate(context) {
      if (path.resolve(context.file) !== path.resolve(root, 'LMC4730', 'data', 'regions.js')) return;
      // The game listens for this event; the editor and its iframe deliberately
      // do not reload, preserving selection, drag state, and unsaved changes.
      context.server.ws.send({ type: 'custom', event: 'lmc4730:map-updated', data: {} });
      return [];
    },
  };
}
