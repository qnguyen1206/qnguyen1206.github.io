// Local-editor save coordination. The game never loads this authoring helper.
(() => {
  'use strict';

  const copy = value => JSON.parse(JSON.stringify(value));
  function semantic(value) {
    if (Array.isArray(value)) return `[${value.map(semantic).join(',')}]`;
    if (value && typeof value === 'object') {
      return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${semantic(value[key])}`).join(',')}}`;
    }
    return JSON.stringify(value);
  }
  function validResult(result) {
    const map = result?.map;
    if (!map || typeof result.revision !== 'string' || !result.revision
      || typeof map.image !== 'string' || typeof map.imageAlt !== 'string') return false;
    return ['regions', 'creatures'].every(group => map[group] && typeof map[group] === 'object'
      && !Array.isArray(map[group]) && Object.values(map[group]).every(pin => pin
        && ['x', 'y'].every(axis => Number.isFinite(pin[axis]) && pin[axis] >= 0 && pin[axis] <= 100)
        && (pin.image === undefined || typeof pin.image === 'string')));
  }

  function create(options) {
    const initial = copy(options.initialMap);
    const fetchRequest = options.fetchImpl || window.fetch.bind(window);
    const setTimer = options.setTimer || window.setTimeout.bind(window);
    const clearTimer = options.clearTimer || window.clearTimeout.bind(window);
    const endpoint = options.endpoint || '/__lmc4730/map-config';
    const delay = options.delay ?? 650;
    const canSave = options.canSave || (() => true);
    let savedMap = copy(initial);
    let revision = null;
    let currentMode = 'checking';
    let currentPhase = 'checking';
    let currentMessage = 'Checking whether local file saving is available...';
    let timer = null;
    let inFlight = null;
    let initialization = null;

    const pending = () => semantic(options.getDraft()) !== semantic(savedMap);
    function emit(mode, phase, message) {
      currentMode = mode;
      currentPhase = phase;
      currentMessage = message;
      options.onState?.({ mode, phase, message, pending: pending(), savedMap: copy(savedMap) });
    }
    function clearPendingTimer() {
      if (timer !== null) clearTimer(timer);
      timer = null;
    }
    function schedule() {
      clearPendingTimer();
      if (currentMode !== 'local') {
        emit(currentMode, currentPhase, currentMessage);
        return;
      }
      if (inFlight) {
        emit('local', 'saving', 'Saving changes to LMC4730/data/regions.js...');
        return;
      }
      if (!pending()) {
        emit('local', 'saved', 'All map changes are saved in LMC4730/data/regions.js.');
        return;
      }
      emit('local', 'pending', canSave()
        ? 'Changes pending. Saving automatically...'
        : 'Changes pending. Finish editing or apply image changes to save.');
      if (canSave()) timer = setTimer(() => { timer = null; void flush(); }, delay);
    }
    function pause() {
      clearPendingTimer();
      if (currentMode === 'local' && !inFlight && pending()) {
        emit('local', 'pending', 'Changes pending. Finish editing or apply image changes to save.');
      }
    }

    async function parseResponse(response) {
      if (!response.headers?.get('content-type')?.includes('application/json')) {
        throw new Error('The server did not return a local-save response.');
      }
      return response.json();
    }

    function init() {
      if (initialization) return initialization;
      emit('checking', 'checking', currentMessage);
      initialization = (async () => {
        try {
          const response = await fetchRequest(endpoint, { cache: 'no-store', credentials: 'same-origin' });
          if (!response.ok) throw new Error(`Local saving is unavailable (HTTP ${response.status}).`);
          const result = await parseResponse(response);
          if (!validResult(result)) throw new Error('The local-save response was not recognized.');
          if (semantic(result.map) !== semantic(initial)) {
            emit('conflict', 'conflict', 'The map file changed after this editor opened. Your draft is kept here. Download it before reloading to review the latest file.');
            return;
          }
          savedMap = copy(result.map);
          revision = result.revision;
          emit('local', 'ready', 'Local autosave is ready. Changes save directly to LMC4730/data/regions.js.');
          if (pending()) schedule();
        } catch (error) {
          emit('unavailable', 'unavailable', 'Automatic file saving is available only on the local development server. You can still download regions.js.');
        }
      })();
      return initialization;
    }

    function flush() {
      clearPendingTimer();
      if (inFlight) return inFlight;
      if (!['local', 'error'].includes(currentMode) || !canSave()) return Promise.resolve(false);
      // A failed POST may have reached disk even when its reply was lost.
      // A manual retry must check the revision rather than claim a reverted
      // draft is saved solely because it matches our previous acknowledgement.
      if (!pending() && currentMode !== 'error') {
        emit('local', 'saved', 'All map changes are saved in LMC4730/data/regions.js.');
        return Promise.resolve(true);
      }
      const sentMap = copy(options.getDraft());
      const sentRevision = revision;
      emit('local', 'saving', 'Saving changes to LMC4730/data/regions.js...');
      // Start after assigning inFlight so repeated flush calls share one request.
      inFlight = Promise.resolve().then(async () => {
        try {
          const response = await fetchRequest(endpoint, {
            method: 'POST',
            cache: 'no-store',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ map: sentMap, revision: sentRevision }),
          });
          if (response.status === 409) {
            emit('conflict', 'conflict', 'The map file was changed elsewhere. Autosave has stopped to protect those edits. Your draft is kept here; download it before reloading.');
            return false;
          }
          const result = await parseResponse(response);
          if (!response.ok) throw new Error(result.error || `Saving failed (HTTP ${response.status}).`);
          if (!validResult(result) || semantic(result.map) !== semantic(sentMap)) {
            throw new Error('The server could not confirm the exact map changes.');
          }
          savedMap = copy(sentMap);
          revision = result.revision;
          options.onSaved?.(copy(sentMap));
          emit('local', pending() ? 'pending' : 'saved', pending()
            ? 'Previous changes saved. New changes are still pending.'
            : 'All map changes are saved in LMC4730/data/regions.js.');
          return true;
        } catch (error) {
          emit('error', 'error', `Changes are not confirmed saved: ${error.message} Use Save now to retry, or download your draft.`);
          return false;
        } finally {
          inFlight = null;
          if (currentMode === 'local' && pending()) schedule();
        }
      });
      return inFlight;
    }

    return Object.freeze({ init, schedule, pause, flush, pending, mode: () => currentMode });
  }

  window.MYTHICAL_HUNT_AUTOSAVE = Object.freeze({ create });
})();
