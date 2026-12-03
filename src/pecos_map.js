/* Example mode "Pecos": a small map of a model (no map library, no network unless the user switches the satellite layer on).
 *
 * The map is generic: it draws what window.PECOS_EXAMPLE gives it (sites, a river line, subbasins with the percent of each land-use class, one land-use image).
 * When a user can load their own model, a reader of its connection files (.con: latitude and longitude of channels, reservoirs and HRUs) fills the same structure.
 * Satellite pictures (USGS The National Map) are requested only after the user ticks the box: then the server sees the area being looked at.
 * Web Mercator maths, one canvas, pointer events (drag, wheel, pinch), keyboard (arrows, + and -). Data and wording: see bench/make_pecos_example_data.py. */
(function (root) {
  'use strict';
  var TILE = 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}';
  var ORIG = Math.PI * 6378137, MINZ = 5, MAXZ = 17, TILEMAX = 16;
  var built = false, S = {};                                          // S = state of the page

  function world(lon, lat, z) {
    var sc = 256 * Math.pow(2, z), s = Math.sin(lat * Math.PI / 180);
    return [(lon + 180) / 360 * sc, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * sc];
  }
  function unworld(x, y, z) {
    var sc = 256 * Math.pow(2, z);
    return [x / sc * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * y / sc))) * 180 / Math.PI];
  }
  function inRing(ring, x, y) {
    var c = false;
    for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      var a = ring[i], b = ring[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  }
  function el(tag, attrs, html) {
    var e = document.createElement(tag);
    for (var k in (attrs || {})) e.setAttribute(k, attrs[k]);
    if (html != null) e.innerHTML = html;
    return e;
  }

  var CSS = '#pecosRoot .pe-grid{display:grid;grid-template-columns:210px 1fr;gap:12px;align-items:start}' +
    '#pecosRoot .pe-site{display:block;width:100%;text-align:left;background:var(--surface-1);color:var(--text);border:1px solid var(--border);border-radius:9px;padding:8px 10px;margin:0 0 6px;font:inherit;font-size:13.5px;cursor:pointer}' +
    '#pecosRoot .pe-site[aria-pressed="true"]{border-color:var(--accent);background:var(--accent-bg)}' +
    '#pecosRoot .pe-site small{display:block;color:var(--muted);font-size:12px}' +
    '#pecosRoot .pe-tag{display:inline-block;min-width:18px;height:18px;border-radius:50%;text-align:center;font-size:11.5px;line-height:18px;font-weight:700;color:#0b0c0e;margin-right:7px}' +
    '#pecosRoot .pe-tog{display:flex;gap:7px;align-items:flex-start;font-size:13px;margin:7px 0;color:var(--text)}' +
    '#pecosRoot .pe-tog input{margin-top:3px}' +
    '#pecosRoot .pe-wrap{position:relative}' +
    '#pecosRoot canvas{display:block;width:100%;height:520px;border-radius:12px;border:1px solid var(--border);background:#10151a;touch-action:none;cursor:grab}' +
    '#pecosRoot canvas:focus-visible{outline:2px solid var(--accent-text);outline-offset:2px}' +
    '#pecosRoot .pe-zoom{position:absolute;right:10px;top:10px;display:flex;flex-direction:column;gap:4px}' +
    '#pecosRoot .pe-zoom button{width:34px;height:34px;border-radius:8px;border:1px solid var(--border-strong);background:var(--surface);color:var(--text);font-size:19px;cursor:pointer;line-height:1}' +
    '#pecosRoot .pe-leg{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:12px;color:var(--muted);margin:8px 2px 0}' +
    '#pecosRoot .pe-leg i{display:inline-block;width:11px;height:11px;border-radius:3px;margin-right:5px;vertical-align:-1px}' +
    '#pecosRoot .pe-info{margin-top:10px;padding:10px 12px;background:var(--surface-1);border:1px solid var(--border);border-radius:10px;font-size:13.5px;min-height:56px}' +
    '#pecosRoot .pe-info table{border-collapse:collapse;margin-top:4px}#pecosRoot .pe-info td{padding:1px 14px 1px 0}' +
    '#pecosRoot .pe-note{background:var(--amber-bg);border:1px solid var(--amber);border-radius:10px;padding:9px 12px;font-size:13.5px;margin:10px 0}' +
    '#pecosRoot .pe-chat{margin-top:14px;padding-top:12px;border-top:1px solid var(--border)}' +
    '#pecosRoot .pe-log{max-height:260px;overflow-y:auto;margin:8px 0;display:flex;flex-direction:column;gap:6px}' +
    '#pecosRoot .pe-msg{padding:7px 11px;border-radius:10px;font-size:13.5px;max-width:92%}' +
    '#pecosRoot .pe-msg.me{align-self:flex-end;background:var(--accent-bg);border:1px solid var(--accent)}' +
    '#pecosRoot .pe-msg.bot{align-self:flex-start;background:var(--surface-1);border:1px solid var(--border)}' +
    '#pecosRoot .pe-msg .pe-ul{margin:6px 0;padding-left:18px}#pecosRoot .pe-msg .pe-ul li{margin:6px 0}' +
    '#pecosRoot .pe-msg table{border-collapse:collapse;margin:4px 0}#pecosRoot .pe-msg td{padding:1px 12px 1px 0}' +
    '#pecosRoot .pe-kap{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:12.5px;color:var(--muted);margin:2px 0 8px}#pecosRoot .pe-kap input{width:150px}' +
    '#pecosRoot .pe-why{margin-top:8px;font-size:12.5px;border-top:1px dashed var(--border);padding-top:6px}#pecosRoot .pe-why summary{cursor:pointer;color:var(--accent-text)}#pecosRoot .pe-why p{margin:6px 0}' +
    '#pecosRoot .pe-form{display:flex;gap:8px}' +
    '#pecosRoot .pe-form input{flex:1;min-width:0;background:var(--surface-1);color:var(--text);border:1px solid var(--border-strong);border-radius:9px;padding:9px 11px;font:inherit;font-size:14px}' +
    '#pecosRoot .pe-form input:focus-visible{outline:2px solid var(--accent-text);outline-offset:2px}' +
    '#pecosRoot .pe-form button{background:var(--accent);color:#fff;border:0;border-radius:9px;padding:9px 18px;font:inherit;font-size:14px;font-weight:600;cursor:pointer}' +
    '#pecosRoot .pe-mic{background:var(--surface-1);color:var(--text);border:1px solid var(--border-strong);border-radius:9px;width:42px;font-size:17px;cursor:pointer}' +
    '#pecosRoot .pe-mic.on{background:var(--red-bg);border-color:var(--red);color:var(--red)}#pecosRoot .pe-mic:disabled{opacity:.45;cursor:not-allowed}' +
    '#pecosRoot .pe-voice{margin-top:8px;padding:8px 11px;border-radius:9px;background:var(--amber-bg);border:1px solid var(--amber);font-size:13px}' +
    '#pecosRoot .pe-voice button{margin:6px 8px 0 0;background:var(--surface-1);color:var(--text);border:1px solid var(--border-strong);border-radius:8px;padding:5px 12px;font:inherit;font-size:13px;cursor:pointer}' +
    '#pecosRoot .pe-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}' +
    '#pecosRoot .pe-chips button{background:var(--surface-1);color:var(--text);border:1px solid var(--border);border-radius:999px;padding:4px 11px;font:inherit;font-size:12.5px;cursor:pointer}' +
    '#pecosRoot .pe-chips button:hover{border-color:var(--accent)}' +
    '@media (max-width:640px){#pecosRoot .pe-grid{grid-template-columns:1fr}#pecosRoot canvas{height:420px}}';

  function build(rootEl) {
    var D = root.PECOS_EXAMPLE;
    var st = el('style'); st.textContent = CSS; document.head.appendChild(st);
    rootEl.innerHTML =
      '<div class="card"><h2>Example: the Pecos model</h2>' +
      '<p class="muted">A ready-made example, to see how a model can be looked at on a map. Pick a site to zoom to it, or click a subbasin to see its land use.</p>' +
      '<div class="pe-note"><b>Prototype.</b> The sites are the <b>centres of the model’s channel segments</b>, not the points of any real permit, and which sites to study is not decided. ' +
      'The land use is the one the model uses (one map; the year of its source is not recorded). The results come from runs of the model with a release of treated produced water: the same 14 scenarios for <b>2022–2025</b> (the river today, shown by default) and for 2003–2009. <b>Flow only</b> (no salts yet), a developer build of the model. Ask in the chat below.</div>' +
      '<div class="pe-grid"><div><div id="peSites"></div>' +
      '<label class="pe-tog"><input type="checkbox" id="peLU" checked><span>Land use of the model</span></label>' +
      '<label class="pe-tog"><input type="checkbox" id="peSB" checked><span>Subbasin outlines</span></label>' +
      '<label class="pe-tog"><input type="checkbox" id="peSat"><span>Satellite image <small class="muted">(asks the USGS server for the pictures of the area you look at)</small></span></label></div>' +
      '<div><div class="pe-wrap"><canvas id="peCanvas" tabindex="0" role="application" aria-label="Map of the Pecos model. Arrow keys move the map, plus and minus zoom."></canvas>' +
      '<div class="pe-zoom"><button type="button" id="peIn" aria-label="Zoom in">+</button><button type="button" id="peOut" aria-label="Zoom out">−</button></div></div>' +
      '<div class="pe-leg" id="peLeg"></div></div></div>' +
      '<div class="pe-info" id="peInfo" aria-live="polite"></div><div id="peChat"></div></div>' +
      '<div class="card" id="peEffects" style="margin-top:14px"></div>' +
      '<div class="card" id="peCutB" style="margin-top:14px"></div>';

    S.D = D; S.cv = document.getElementById('peCanvas'); S.ctx = S.cv.getContext('2d');
    S.view = { lon: -102.6, lat: 31.0, z: 6 }; S.sel = null; S.selSub = null; S.tiles = {}; S.pts = {};
    S.lu = new Image(); S.lu.onload = function () { draw(); }; S.lu.src = D.landuse.png;
    D.subbasins.forEach(function (s) {
      var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      s.rings.forEach(function (r) { r.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }); });
      s.bb = [x0, y0, x1, y1];
    });
    S.bb = D.subbasins.reduce(function (a, s) { return [Math.min(a[0], s.bb[0]), Math.min(a[1], s.bb[1]), Math.max(a[2], s.bb[2]), Math.max(a[3], s.bb[3])]; }, [1e9, 1e9, -1e9, -1e9]);

    var col = { dam: '#e3b04b', site: '#f395b8', ref: '#9ca2aa', gauge: '#7ee0a0' };
    var list = document.getElementById('peSites');
    var whole = el('button', { type: 'button', 'class': 'pe-site' }, 'Whole watershed'); whole.onclick = function () { select(null); fit(true); }; list.appendChild(whole);
    D.sites.forEach(function (s, i) {
      var b = el('button', { type: 'button', 'class': 'pe-site', 'aria-pressed': 'false' },
        '<span class="pe-tag" style="background:' + col[s.kind] + '">' + (s.tag || '') + '</span>' + s.name + '<small>channel ' + s.channel + '</small>');
      b.onclick = function () { select(i); fly(s.lon, s.lat, 12); };
      s.btn = b; list.appendChild(b);
    });
    var leg = document.getElementById('peLeg');
    D.classes.forEach(function (c, i) { leg.appendChild(el('span', null, '<i style="background:' + D.colors[i] + '"></i>' + c)); });

    ['peLU', 'peSB', 'peSat'].forEach(function (id) { document.getElementById(id).onchange = draw; });
    document.getElementById('peIn').onclick = function () { fly(S.view.lon, S.view.lat, S.view.z + 1); };
    document.getElementById('peOut').onclick = function () { fly(S.view.lon, S.view.lat, S.view.z - 1); };
    wire();
    S.api = {
      sites: D.sites, classes: D.classes,
      site: function (i) { select(i); fly(D.sites[i].lon, D.sites[i].lat, 12); },
      whole: function () { select(null); fit(true); },
      annotate: function (list) { S.notes = list && list.length ? list : null; draw(); },
      subbasinById: function (id) { return D.subbasins.filter(function (s) { return s.id === id; })[0]; },
      subbasinAt: function (lon, lat) {
        return D.subbasins.filter(function (s) { return lon >= s.bb[0] && lon <= s.bb[2] && lat >= s.bb[1] && lat <= s.bb[3] && s.rings.some(function (r) { return inRing(r, lon, lat); }); })[0];
      },
      subbasin: function (id) {
        var s = S.api.subbasinById(id); if (!s) return;
        S.touched = 1; S.sel = null; S.notes = null; D.sites.forEach(function (x) { x.btn.setAttribute('aria-pressed', 'false'); });
        S.selSub = s; info(); fly((s.bb[0] + s.bb[2]) / 2, (s.bb[1] + s.bb[3]) / 2, 9.5);
      }
    };
    if (root.PecosChat) root.PecosChat.mount(document.getElementById('peChat'), S.api);
    if (root.PecosEffects) root.PecosEffects.mount(document.getElementById('peEffects'));
    if (root.PecosCutB) root.PecosCutB.mount(document.getElementById('peCutB'));
    new (root.ResizeObserver || function () { return { observe: function () {} }; })(function () { size(); if (S.touched) draw(); else fit(false); }).observe(S.cv);
    size(); fit(false); info();
  }

  function size() {
    var r = S.cv.getBoundingClientRect(), d = root.devicePixelRatio || 1;
    if (!r.width) return;
    S.w = r.width; S.h = r.height; S.dpr = d;
    S.cv.width = Math.round(r.width * d); S.cv.height = Math.round(r.height * d);
  }
  function fit(animate) {
    if (!S.w) size();
    var b = S.bb, z = MAXZ;
    for (; z > MINZ; z -= 0.25) {
      var a = world(b[0], b[3], z), c = world(b[2], b[1], z);
      if (c[0] - a[0] < S.w - 40 && c[1] - a[1] < S.h - 40) break;
    }
    if (animate) fly((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, z); else { S.view = { lon: (b[0] + b[2]) / 2, lat: (b[1] + b[3]) / 2, z: z }; draw(); }
  }
  function fly(lon, lat, z) {
    z = Math.max(MINZ, Math.min(MAXZ, z));
    var a = { lon: S.view.lon, lat: S.view.lat, z: S.view.z }, t0 = performance.now(), T = 800;
    if (S.anim) cancelAnimationFrame(S.anim);
    (function step(t) {
      var k = Math.min(1, (t - t0) / T), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      S.view = { lon: a.lon + (lon - a.lon) * e, lat: a.lat + (lat - a.lat) * e, z: a.z + (z - a.z) * e };
      draw();
      if (k < 1) S.anim = requestAnimationFrame(step);
    })(t0);
  }
  function toScreen(lon, lat) {
    var c = world(S.view.lon, S.view.lat, S.view.z), p = world(lon, lat, S.view.z);
    return [p[0] - c[0] + S.w / 2, p[1] - c[1] + S.h / 2];
  }
  function fromScreen(x, y) {
    var c = world(S.view.lon, S.view.lat, S.view.z);
    return unworld(c[0] + x - S.w / 2, c[1] + y - S.h / 2, S.view.z);
  }
  function merc(mx, my) {                                              // Web Mercator metres -> screen
    var sc = 256 * Math.pow(2, S.view.z), c = world(S.view.lon, S.view.lat, S.view.z);
    return [(mx + ORIG) / (2 * ORIG) * sc - c[0] + S.w / 2, (ORIG - my) / (2 * ORIG) * sc - c[1] + S.h / 2];
  }

  function draw() {
    if (!S.ctx || !S.w) return;
    var D = S.D, ctx = S.ctx, v = S.view;
    ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    ctx.fillStyle = '#10151a'; ctx.fillRect(0, 0, S.w, S.h);
    var sat = document.getElementById('peSat').checked;
    if (sat) tiles();
    if (document.getElementById('peLU').checked && S.lu.complete && S.lu.naturalWidth) {
      var b = D.landuse.bounds_3857, a = merc(b[0], b[3]), c = merc(b[2], b[1]);
      ctx.globalAlpha = sat ? 0.55 : 0.9; ctx.imageSmoothingEnabled = v.z < 9;
      ctx.drawImage(S.lu, a[0], a[1], c[0] - a[0], c[1] - a[1]); ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = true;
    }
    if (document.getElementById('peSB').checked) {
      ctx.lineWidth = 0.8; ctx.strokeStyle = sat ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.28)';
      D.subbasins.forEach(function (s) { if (s !== S.selSub && inView(s.bb)) path(s, false); });
      ctx.stroke();
    }
    if (S.selSub) { ctx.lineWidth = 2; ctx.strokeStyle = '#6fd3ec'; ctx.fillStyle = 'rgba(111,211,236,0.18)'; path(S.selSub, true); ctx.fill(); ctx.stroke(); }
    ctx.lineWidth = 2.5; ctx.strokeStyle = '#6fd3ec'; ctx.beginPath();
    D.river.forEach(function (p, i) { var q = toScreen(p[0], p[1]); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); });
    ctx.stroke();
    var col = { dam: '#e3b04b', site: '#f395b8', ref: '#9ca2aa', gauge: '#7ee0a0' };
    D.sites.forEach(function (s, i) {
      var q = toScreen(s.lon, s.lat), r = s.kind === 'site' ? 11 : (s.kind === 'gauge' ? 5 : 6);
      S.pts[i] = q;
      if (S.sel === i) { ctx.beginPath(); ctx.arc(q[0], q[1], r + 6, 0, 7); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); }
      ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, 7); ctx.fillStyle = col[s.kind]; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#0b0c0e'; ctx.stroke();
      if (s.tag) { ctx.fillStyle = '#0b0c0e'; ctx.font = '700 13px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s.tag, q[0], q[1] + 0.5); }
    });
    if (S.notes) {                                                       // labels of a result (from the chat): value next to the point of the river
      ctx.font = '700 12px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      S.notes.forEach(function (n, i) {
        var pt = D.river[81 - n.channel]; if (!pt) return;
        var q = toScreen(pt[0], pt[1]), w = ctx.measureText(n.text).width + 12, x = q[0] + 12, y = q[1] - 16 - (i % 2) * 18;
        ctx.beginPath(); ctx.arc(q[0], q[1], 4, 0, 7); ctx.fillStyle = '#fff'; ctx.fill();
        ctx.fillStyle = 'rgba(11,12,14,0.88)'; ctx.fillRect(x - 6, y - 10, w, 20); ctx.strokeStyle = '#6fd3ec'; ctx.lineWidth = 1; ctx.strokeRect(x - 6, y - 10, w, 20);
        ctx.fillStyle = '#fff'; ctx.fillText(n.text, x, y + 0.5);
      });
    }
    ctx.font = '11px sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = 'rgba(233,235,238,0.85)';
    var cap = sat ? 'Imagery: USGS The National Map  |  positions: Pecos model' : 'Positions: Pecos model (WGS84)';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(11,12,14,0.85)'; ctx.strokeText(cap, S.w - 8, S.h - 7); ctx.fillText(cap, S.w - 8, S.h - 7);
  }
  function inView(bb) {
    var a = toScreen(bb[0], bb[3]), c = toScreen(bb[2], bb[1]);
    return c[0] > 0 && a[0] < S.w && c[1] > 0 && a[1] < S.h;
  }
  function path(s, fill) {
    S.ctx.beginPath();
    s.rings.forEach(function (r) { r.forEach(function (p, i) { var q = toScreen(p[0], p[1]); if (i) S.ctx.lineTo(q[0], q[1]); else S.ctx.moveTo(q[0], q[1]); }); S.ctx.closePath(); });
  }
  function tiles() {
    var v = S.view, tz = Math.max(0, Math.min(TILEMAX, Math.round(v.z))), n = Math.pow(2, tz), k = Math.pow(2, v.z - tz), sz = 256 * k;
    var c = world(v.lon, v.lat, v.z), x0 = c[0] - S.w / 2, y0 = c[1] - S.h / 2;
    var i0 = Math.floor(x0 / sz), i1 = Math.floor((x0 + S.w) / sz), j0 = Math.floor(y0 / sz), j1 = Math.floor((y0 + S.h) / sz);
    for (var i = i0; i <= i1; i++) for (var j = j0; j <= j1; j++) {
      if (j < 0 || j >= n || i < 0 || i >= n) continue;
      var key = tz + '/' + j + '/' + i, t = S.tiles[key];
      if (!t) { t = S.tiles[key] = new Image(); t.onload = draw; t.onerror = function () { var m = document.getElementById('peInfo'); if (m && !S.tileErr) { S.tileErr = 1; m.insertAdjacentHTML('beforeend', '<div class="muted">Some satellite pictures did not load (no connection, or the server is busy).</div>'); } };
        t.src = TILE.replace('{z}', tz).replace('{y}', j).replace('{x}', i); }
      if (t.complete && t.naturalWidth) S.ctx.drawImage(t, i * sz - x0, j * sz - y0, sz + 0.5, sz + 0.5);
    }
  }

  function select(i) {
    S.touched = 1; S.sel = i; S.selSub = null; S.notes = null;
    S.D.sites.forEach(function (s, k) { s.btn.setAttribute('aria-pressed', k === i ? 'true' : 'false'); });
    info(); draw();
  }
  function info() {
    var box = document.getElementById('peInfo'), D = S.D;
    if (S.selSub) {
      var rows = D.classes.map(function (c, i) { return [c, S.selSub.pct[i], D.colors[i]]; }).filter(function (r) { return r[1] >= 0.05; }).sort(function (a, b) { return b[1] - a[1]; });
      box.innerHTML = '<b>Subbasin ' + S.selSub.id + '</b> <span class="muted">land use of the model, share of its area</span><table>' +
        rows.map(function (r) { return '<tr><td><span class="pe-tag" style="background:' + r[2] + ';min-width:11px;height:11px"></span>' + r[0] + '</td><td>' + r[1].toFixed(1) + ' %</td></tr>'; }).join('') + '</table>';
    } else if (S.sel != null) {
      var s = D.sites[S.sel];
      box.innerHTML = '<b>' + s.name + '</b><br><span class="muted">Model channel ' + s.channel + ' &middot; about ' + s.km + ' km along the river from the dam &middot; ' + s.lat.toFixed(5) + ', ' + s.lon.toFixed(5) + '</span>';
    } else {
      box.innerHTML = '<span class="muted">Click a site to zoom to it, or click a subbasin to see its land use. Drag to move, scroll or pinch to zoom.</span>';
    }
  }

  function wire() {
    var cv = S.cv, ptrs = {}, moved = 0, last = null;
    function pos(e) { var r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    function zoomAt(x, y, nz) {
      nz = Math.max(MINZ, Math.min(MAXZ, nz));
      var before = fromScreen(x, y); S.view.z = nz; var after = toScreen(before[0], before[1]);
      var c = world(S.view.lon, S.view.lat, nz); var n = unworld(c[0] + after[0] - x, c[1] + after[1] - y, nz);
      S.view.lon = n[0]; S.view.lat = n[1]; draw();
    }
    function dist() { var k = Object.keys(ptrs); return Math.hypot(ptrs[k[0]][0] - ptrs[k[1]][0], ptrs[k[0]][1] - ptrs[k[1]][1]); }
    cv.addEventListener('pointerdown', function (e) { S.touched = 1; cv.setPointerCapture(e.pointerId); ptrs[e.pointerId] = pos(e); moved = 0; last = Object.keys(ptrs).length === 2 ? dist() : null; cv.style.cursor = 'grabbing'; if (S.anim) cancelAnimationFrame(S.anim); });
    cv.addEventListener('pointermove', function (e) {
      if (!ptrs[e.pointerId]) return;
      var p = pos(e), o = ptrs[e.pointerId], n = Object.keys(ptrs).length;
      if (n === 1) {
        moved += Math.abs(p[0] - o[0]) + Math.abs(p[1] - o[1]);
        var c = world(S.view.lon, S.view.lat, S.view.z), u = unworld(c[0] - (p[0] - o[0]), c[1] - (p[1] - o[1]), S.view.z);
        S.view.lon = u[0]; S.view.lat = u[1];
      }
      ptrs[e.pointerId] = p;
      if (n === 2) { var d = dist(); if (last) { var ks = Object.keys(ptrs), mx = (ptrs[ks[0]][0] + ptrs[ks[1]][0]) / 2, my = (ptrs[ks[0]][1] + ptrs[ks[1]][1]) / 2; zoomAt(mx, my, S.view.z + Math.log(d / last) / Math.LN2); } last = d; moved = 99; }
      draw();
    });
    function up(e) {
      var wasClick = ptrs[e.pointerId] && moved < 5 && Object.keys(ptrs).length === 1;
      delete ptrs[e.pointerId]; last = null; cv.style.cursor = 'grab';
      if (wasClick) click(pos(e));
    }
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', function (e) { e.preventDefault(); var p = pos(e); zoomAt(p[0], p[1], S.view.z - e.deltaY * 0.0025); }, { passive: false });
    cv.addEventListener('keydown', function (e) {
      var d = { ArrowLeft: [-60, 0], ArrowRight: [60, 0], ArrowUp: [0, -60], ArrowDown: [0, 60] }[e.key];
      if (d) { e.preventDefault(); var c = world(S.view.lon, S.view.lat, S.view.z), u = unworld(c[0] + d[0], c[1] + d[1], S.view.z); S.view.lon = u[0]; S.view.lat = u[1]; draw(); }
      else if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomAt(S.w / 2, S.h / 2, S.view.z + 0.5); }
      else if (e.key === '-') { e.preventDefault(); zoomAt(S.w / 2, S.h / 2, S.view.z - 0.5); }
    });
    function click(p) {
      var best = -1, bd = 16;
      S.D.sites.forEach(function (s, i) { var q = S.pts[i], d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; best = i; } });
      if (best >= 0) { select(best); return; }
      var ll = fromScreen(p[0], p[1]), hit = null;
      S.D.subbasins.forEach(function (s) {
        if (hit || ll[0] < s.bb[0] || ll[0] > s.bb[2] || ll[1] < s.bb[1] || ll[1] > s.bb[3]) return;
        for (var i = 0; i < s.rings.length; i++) if (inRing(s.rings[i], ll[0], ll[1])) { hit = s; return; }
      });
      S.sel = null; S.D.sites.forEach(function (s) { s.btn.setAttribute('aria-pressed', 'false'); });
      S.selSub = hit; info(); draw();
    }
  }

  root.PecosExample = {
    show: function () {
      var host = document.getElementById('pecosRoot');
      if (!host || !root.PECOS_EXAMPLE) return;
      if (!built) { built = true; build(host); } else { size(); draw(); }
    }
  };
})(typeof window !== 'undefined' ? window : this);
