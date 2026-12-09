// Small, dependency-free helpers shared by the map editor and its tests.
(() => {
  'use strict';
  const START = '// MAP CONFIG START';
  const END = '// MAP CONFIG END';
  const coordinate = value => Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 50;

  function pointToPercent(x, y, rect, offsetX = 0, offsetY = 0) {
    if (!(rect.width > 0 && rect.height > 0)) throw new Error('The map has not loaded yet.');
    const percent = (point, start, size, offset) =>
      Math.round(coordinate((point - start - offset) / size * 100) * 100) / 100;
    return { x: percent(x, rect.left, rect.width, offsetX), y: percent(y, rect.top, rect.height, offsetY) };
  }

  function serializeMap(map) {
    if (!map || typeof map.image !== 'string' || typeof map.imageAlt !== 'string') {
      throw new Error('The map image path and description must be text.');
    }
    for (const group of ['regions', 'creatures']) {
      if (!map[group] || typeof map[group] !== 'object' || Array.isArray(map[group])) {
        throw new Error(`Missing ${group} markers.`);
      }
      for (const [name, pin] of Object.entries(map[group])) {
        if (!pin || !['x', 'y'].every(axis => Number.isFinite(pin[axis]) && pin[axis] >= 0 && pin[axis] <= 100)) {
          throw new Error(`${name}: coordinates must be numbers from 0 to 100.`);
        }
        if (pin.image !== undefined && typeof pin.image !== 'string') throw new Error(`${name}: image path must be text.`);
      }
    }
    // Safe both as a JavaScript data file and inside a preview <script> tag.
    return JSON.stringify(map, null, 2).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  }

  function replaceMapSource(source, map) {
    const start = source.indexOf(START), end = source.indexOf(END);
    if (start < 0 || end <= start || start !== source.lastIndexOf(START) || end !== source.lastIndexOf(END)) {
      throw new Error('Cannot safely export: regions.js must contain exactly one ordered MAP CONFIG START / END pair.');
    }
    const newline = source.includes('\r\n') ? '\r\n' : '\n';
    const config = serializeMap(map).replace(/\n/g, newline);
    return source.slice(0, start) + START + newline + `window.MYTHICAL_HUNT_MAP = ${config};` + newline
      + END + source.slice(end + END.length);
  }

  function previewDocument(html, map, baseUrl) {
    const anchor = '<script src="data/regions.js"></script>';
    if (html.split(anchor).length !== 2 || !html.includes('<head>')) throw new Error('The map preview template is unavailable.');
    const safeBase = baseUrl.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    const editorStyle = '<style>.map-region,.creature-pin{touch-action:none;cursor:grab}.editor-selected{outline:3px solid #fff1a0!important;outline-offset:3px!important}.editor-dragging{cursor:grabbing!important}#archive{display:none!important}.map-editor-link{display:none!important}.map-legend-link{display:none!important}</style>';
    // The editor must work even when external font servers cannot be reached.
    // A pending stylesheet blocks the classic atlas scripts, leaving a blank map.
    const localHtml = html.replace(/<link\b[^>]*href=["']https:\/\/fonts\.(?:googleapis|gstatic)\.com[^"']*["'][^>]*>/gi, '');
    const readiness = `<script>
      window.addEventListener('DOMContentLoaded', function () {
        parent.postMessage({ type: 'lmc4730:preview-ready' }, '*');
      }, { once: true });
      window.addEventListener('error', function (event) {
        var script = event.target && event.target.tagName === 'SCRIPT';
        if (script || event.message) parent.postMessage({
          type: 'lmc4730:preview-error',
          message: script ? 'Could not load ' + event.target.src : event.message
        }, '*');
      }, true);
    <\/script>`;
    return localHtml.replace('<head>', `<head><base href="${safeBase}">${editorStyle}${readiness}`)
      .replace(anchor, `${anchor}<script>window.MYTHICAL_HUNT_MAP = ${serializeMap(map)};<\/script>`);
  }

  window.MYTHICAL_HUNT_MAP_CONFIG = Object.freeze({ coordinate, pointToPercent, serializeMap, replaceMapSource, previewDocument });
})();
