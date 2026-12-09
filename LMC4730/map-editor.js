// Authoring only: local Vite saves map settings; static hosting offers downloads.
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const helper = window.MYTHICAL_HUNT_MAP_CONFIG;
  const initial = JSON.stringify(window.MYTHICAL_HUNT_MAP);
  let savedSnapshot = initial;
  let downloadSnapshot = initial;
  let draft = JSON.parse(initial);
  let selected = `region:${Object.keys(draft.regions)[0]}`;
  let template = '';
  let dirty = false;
  let previewReady = false;
  let attachedDocument = null;
  let previewTimer = null;
  let drag = null;
  let dragFrame = 0;
  let autosave = null;
  let coordinatesValid = true;
  let imagesUncommitted = false;
  const frame = $('editor-preview');
  const baseUrl = new URL('./', location.href).href;

  function status(message, error = false) {
    $('editor-status').textContent = message;
    $('editor-status').classList.toggle('is-error', error);
  }
  function markDirty() {
    dirty = JSON.stringify(draft) !== (autosave?.mode() === 'unavailable' ? downloadSnapshot : savedSnapshot);
  }
  function savingState(state) {
    document.body.dataset.saveMode = state.mode;
    document.body.dataset.savePhase = state.phase;
    const checking = state.mode === 'checking';
    for (const control of document.querySelectorAll('.editor-settings input, .editor-settings select, #editor-load, #editor-reset')) control.disabled = checking;
    $('editor-export').disabled = checking;
    $('editor-save').hidden = checking || state.mode === 'unavailable';
    $('editor-save').disabled = state.phase === 'saving' || state.mode === 'conflict';
    $('editor-save-status').textContent = state.mode === 'unavailable' ? 'Ready to edit and download.' : state.message;
    $('editor-save-status').classList.toggle('is-error', ['error', 'conflict'].includes(state.mode));
    $('editor-save-help').textContent = checking ? 'Checking save options…'
      : state.mode === 'unavailable'
        ? 'Download regions.js when finished. Replace LMC4730/data/regions.js in your project with that file to publish your changes.'
        : 'Changes save automatically to your project.';
    markDirty();
  }
  function pinFor(id = selected) {
    const split = id.indexOf(':');
    return draft[id.slice(0, split) === 'region' ? 'regions' : 'creatures'][id.slice(split + 1)];
  }
  function markerId(node) { return node.dataset.region ? `region:${node.dataset.region}` : `species:${node.dataset.species}`; }
  function markers() {
    // An iframe can briefly have no document while it loads or closes.
    const doc = previewReady && frame.contentDocument;
    return doc ? [...doc.querySelectorAll('.map-region, .creature-pin')] : [];
  }
  function paintPositions() {
    for (const node of markers()) {
      const pin = pinFor(markerId(node));
      node.style.left = `${pin.x}%`;
      node.style.top = `${pin.y}%`;
      node.classList.toggle('editor-selected', markerId(node) === selected);
      node.setAttribute('aria-pressed', String(markerId(node) === selected));
      node.setAttribute('aria-label', `${node.querySelector('strong').textContent}. Select or drag to reposition. Arrow keys move the selected icon.`);
    }
  }
  function updateFields() {
    const pin = pinFor();
    $('editor-target').value = selected;
    $('editor-icon-image').value = pin.image || '';
    $('editor-x').value = pin.x;
    $('editor-y').value = pin.y;
    $('editor-x').setCustomValidity('');
    $('editor-y').setCustomValidity('');
    coordinatesValid = true;
  }
  function select(id, reveal = false) {
    if (!pinFor(id)) return;
    selected = id;
    updateFields();
    paintPositions();
    if (reveal) markers().find(node => markerId(node) === id)?.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
  }
  function setPosition(position) {
    Object.assign(pinFor(), position);
    $('editor-x').value = position.x;
    $('editor-y').value = position.y;
    paintPositions();
    markDirty();
  }
  function readCoordinates(report = false) {
    for (const axis of ['x', 'y']) {
      const field = $(`editor-${axis}`);
      const value = field.valueAsNumber;
      const valid = field.value.trim() !== '' && Number.isFinite(value) && value >= 0 && value <= 100;
      field.setCustomValidity(valid ? '' : 'Enter a number from 0 to 100.');
      if (!valid) {
        coordinatesValid = false;
        autosave?.pause();
        if (report) field.reportValidity();
        return false;
      }
    }
    coordinatesValid = true;
    setPosition({ x: $('editor-x').valueAsNumber, y: $('editor-y').valueAsNumber });
    return true;
  }
  function readImages() {
    draft.image = $('editor-map-image').value.trim();
    draft.imageAlt = $('editor-map-alt').value.trim() || 'World map of the six Gates';
    pinFor().image = $('editor-icon-image').value.trim();
    imagesUncommitted = true;
    autosave?.pause();
    markDirty();
  }
  function applyImages() {
    if (!readCoordinates(true)) return false;
    readImages();
    imagesUncommitted = false;
    $('editor-map-alt').value = draft.imageAlt;
    rebuildPreview();
    autosave?.schedule();
    return true;
  }
  function cancelDrag() {
    if (!drag) return;
    const old = drag;
    drag = null;
    cancelAnimationFrame(dragFrame);
    old.node.classList.remove('editor-dragging');
    if (old.node.hasPointerCapture(old.pointerId)) old.node.releasePointerCapture(old.pointerId);
    setPosition(old.initial);
    autosave?.schedule();
  }
  function finishDrag() {
    if (!drag) return;
    const old = drag;
    drag = null;
    cancelAnimationFrame(dragFrame);
    old.node.classList.remove('editor-dragging');
    if (old.node.hasPointerCapture(old.pointerId)) old.node.releasePointerCapture(old.pointerId);
    autosave?.schedule();
    status('Position updated.');
  }
  function updateDrag() {
    if (!drag) return;
    const view = drag.viewport.getBoundingClientRect();
    const edge = (point, min, max) => point < min + 36 ? -14 : point > max - 36 ? 14 : 0;
    drag.viewport.scrollBy(edge(drag.x, view.left, view.right), edge(drag.y, view.top, view.bottom));
    setPosition(helper.pointToPercent(drag.x, drag.y, drag.map.getBoundingClientRect(), drag.offsetX, drag.offsetY));
    dragFrame = requestAnimationFrame(updateDrag);
  }

  function attachPreview() {
    const doc = frame.contentDocument;
    const map = doc?.getElementById('world-map');
    if (!map) return;
    if (doc === attachedDocument) return;
    if (!doc.querySelector('.map-region, .creature-pin')) {
      status('The preview could not start. Check that atlas.js and the data files are available, then apply image changes to retry.', true);
      return;
    }
    attachedDocument = doc;
    clearTimeout(previewTimer);
    previewReady = true;
    frame.dataset.ready = 'true';
    const viewport = doc.getElementById('map-viewport');
    // Capture on the iframe window, ahead of every game/map listener.
    frame.contentWindow.addEventListener('click', event => {
      if (!event.target.closest('#world-map')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const marker = event.target.closest('.map-region, .creature-pin');
      if (marker) select(markerId(marker));
    }, true);
    frame.contentWindow.addEventListener('dragstart', event => event.preventDefault(), true);
    frame.contentWindow.addEventListener('pointerdown', event => {
      const node = event.target.closest('.map-region, .creature-pin');
      if (!node || event.button !== 0 || drag) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      autosave?.pause();
      select(markerId(node));
      node.focus({ preventScroll: true });
      const bounds = node.getBoundingClientRect();
      drag = { node, map, viewport, pointerId: event.pointerId, x: event.clientX, y: event.clientY,
        offsetX: event.clientX - (bounds.left + bounds.width / 2),
        offsetY: event.clientY - (bounds.top + bounds.height / 2),
        initial: { x: pinFor().x, y: pinFor().y } };
      node.setPointerCapture(event.pointerId);
      node.classList.add('editor-dragging');
      dragFrame = requestAnimationFrame(updateDrag);
    }, true);
    frame.contentWindow.addEventListener('pointermove', event => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      event.preventDefault();
      drag.x = event.clientX;
      drag.y = event.clientY;
    }, true);
    frame.contentWindow.addEventListener('pointerup', event => {
      if (drag && event.pointerId === drag.pointerId) {
        cancelAnimationFrame(dragFrame);
        // Commit the last event even when release happens between animation frames.
        setPosition(helper.pointToPercent(event.clientX, event.clientY, drag.map.getBoundingClientRect(), drag.offsetX, drag.offsetY));
        finishDrag();
      }
    }, true);
    frame.contentWindow.addEventListener('pointercancel', cancelDrag, true);
    frame.contentWindow.addEventListener('lostpointercapture', () => { if (drag) cancelDrag(); }, true);
    frame.contentWindow.addEventListener('keydown', event => {
      if (event.key === 'Escape' && drag) { event.preventDefault(); cancelDrag(); return; }
      const node = event.target.closest('.map-region, .creature-pin');
      const vectors = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (!node || !vectors[event.key] || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      select(markerId(node));
      const [dx, dy] = vectors[event.key], step = event.shiftKey ? 5 : 0.5;
      setPosition({ x: helper.coordinate(pinFor().x + dx * step), y: helper.coordinate(pinFor().y + dy * step) });
      autosave?.schedule();
      node.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    }, true);
    select(selected);
    function artworkStatus() {
      if (frame.contentDocument !== doc) return;
      const image = doc.getElementById('map-image');
      const failed = markers().filter(node => pinFor(markerId(node)).image && !node.querySelector('img')).length;
      if (draft.image && image.complete && map.dataset.artwork !== 'custom') status('Map image could not load. Showing the built-in map. Check the path before exporting.', true);
      else if (failed) status(`${failed} icon image(s) could not load. Their fallback symbols are shown. Check the paths before exporting.`, true);
      else status('Preview ready. Drag an icon, select one from the list, or use X/Y coordinates.');
    }
    for (const image of doc.querySelectorAll('#map-image, .map-region img, .creature-pin img')) {
      image.addEventListener('load', artworkStatus, { once: true });
      image.addEventListener('error', artworkStatus, { once: true });
    }
    artworkStatus();
  }
  function rebuildPreview() {
    cancelDrag();
    if (!template) return;
    previewReady = false;
    attachedDocument = null;
    clearTimeout(previewTimer);
    frame.dataset.ready = 'false';
    status('Loading map preview…');
    // No asynchronous fetch here: each srcdoc assignment supersedes the last.
    frame.srcdoc = helper.previewDocument(template, draft, baseUrl);
    previewTimer = setTimeout(() => {
      if (!previewReady) status('The preview is taking too long to load. Check the map files or connection, then apply image changes to retry.', true);
    }, 15000);
  }

  for (const [group, title] of [['regions', 'Regions'], ['creatures', 'Creatures']]) {
    const options = document.createElement('optgroup');
    options.label = title;
    for (const name of Object.keys(draft[group])) {
      const option = document.createElement('option');
      option.value = `${group === 'regions' ? 'region' : 'species'}:${name}`;
      option.textContent = group === 'regions' ? window.MYTHICAL_HUNT_REGIONS[name]?.name || name : name;
      options.append(option);
    }
    $('editor-target').append(options);
  }
  $('editor-map-image').value = draft.image;
  $('editor-map-alt').value = draft.imageAlt;
  updateFields();
  frame.addEventListener('load', attachPreview);
  window.addEventListener('message', event => {
    if (event.source !== frame.contentWindow || event.origin !== location.origin) return;
    if (event.data?.type === 'lmc4730:preview-ready') attachPreview();
    else if (event.data?.type === 'lmc4730:preview-error' && typeof event.data.message === 'string') {
      clearTimeout(previewTimer);
      status(`Preview error: ${event.data.message}`, true);
    }
  });
  $('editor-target').addEventListener('change', event => {
    select(event.target.value, true);
    autosave?.schedule();
  });
  for (const axis of ['x', 'y']) {
    $(`editor-${axis}`).addEventListener('input', () => { if (readCoordinates()) autosave?.schedule(); });
    $(`editor-${axis}`).addEventListener('change', () => { if (readCoordinates(true)) autosave?.schedule(); });
  }
  for (const id of ['editor-map-image', 'editor-map-alt', 'editor-icon-image']) {
    $(id).addEventListener('input', readImages);
    $(id).addEventListener('change', applyImages);
  }
  $('editor-load').addEventListener('click', applyImages);
  $('editor-save').addEventListener('click', () => {
    if (!readCoordinates(true)) return;
    if (imagesUncommitted && !applyImages()) return;
    autosave.flush();
  });
  $('editor-reset').addEventListener('click', () => {
    if (!window.confirm('Restore the layout this tab opened with? When local saving is available, this also saves the restored layout to regions.js.')) return;
    cancelDrag();
    draft = JSON.parse(initial);
    imagesUncommitted = false;
    markDirty();
    $('editor-map-image').value = draft.image;
    $('editor-map-alt').value = draft.imageAlt;
    updateFields();
    rebuildPreview();
    autosave?.schedule();
  });
  $('editor-export').addEventListener('click', async () => {
    if (!readCoordinates(true)) return;
    if (imagesUncommitted && !applyImages()) return;
    const snapshot = JSON.parse(JSON.stringify(draft));
    $('editor-export').disabled = true;
    try {
      // Fetch again so edits to book content made since opening the editor survive.
      const response = await fetch('data/regions.js', { cache: 'no-store' });
      if (!response.ok) throw new Error(`Cannot read regions.js (HTTP ${response.status}).`);
      const source = helper.replaceMapSource(await response.text(), snapshot);
      const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'regions.js';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      downloadSnapshot = JSON.stringify(snapshot);
      markDirty();
      status(autosave.mode() === 'unavailable'
        ? 'Downloaded regions.js. Replace LMC4730/data/regions.js with that file, then refresh the game. The live game has not changed yet.'
        : 'Downloaded a copy of regions.js. Local file saving is tracked separately above.');
    } catch (error) { status(error.message, true); }
    finally { $('editor-export').disabled = false; }
  });
  window.addEventListener('beforeunload', event => {
    if (!dirty && autosave?.mode() !== 'error'
      && !(autosave?.mode() !== 'unavailable' && autosave?.pending())) return;
    event.preventDefault();
    event.returnValue = '';
  });
  autosave = window.MYTHICAL_HUNT_AUTOSAVE.create({
    initialMap: JSON.parse(initial),
    getDraft: () => draft,
    canSave: () => !drag && coordinatesValid && !imagesUncommitted,
    onState: savingState,
    onSaved: snapshot => { savedSnapshot = JSON.stringify(snapshot); markDirty(); },
  });
  autosave.init();
  fetch('index.html', { cache: 'no-store' }).then(response => {
    if (!response.ok) throw new Error(`Cannot load the map preview (HTTP ${response.status}).`);
    return response.text();
  }).then(html => { template = html; rebuildPreview(); }).catch(error => status(error.message, true));
})();
