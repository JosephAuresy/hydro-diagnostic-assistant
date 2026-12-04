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

  var CSS = '#mode-pecos{position:relative;left:50%;transform:translateX(-50%);width:min(1560px,max(100%,calc(100vw - 40px)))}' +
    '#pecosRoot .pe-title{display:flex;flex-wrap:wrap;align-items:center;gap:6px 16px;margin:0 0 8px}#pecosRoot .pe-title h2{margin:0}' +
    '#pecosRoot .pe-proto{flex:1 1 380px;font-size:12.5px}#pecosRoot .pe-proto summary{cursor:pointer;list-style:none;background:var(--amber-bg);border:1px solid var(--amber);border-radius:9px;padding:5px 11px;color:var(--text)}' +
    '#pecosRoot .pe-proto summary::-webkit-details-marker{display:none}#pecosRoot .pe-proto summary u{color:var(--accent-text);white-space:nowrap}' +
    '#pecosRoot .pe-proto .pe-note{margin:6px 0 0}' +
    '#pecosRoot .pe-split{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(360px,1fr);gap:16px;align-items:stretch;height:clamp(580px,calc(100vh - 150px),900px)}' +
    '#pecosRoot .pe-left,#pecosRoot .pe-right{display:flex;flex-direction:column;min-height:0;min-width:0}' +
    '#pecosRoot .pe-sites{display:flex;flex-wrap:wrap;gap:5px;margin:0 0 6px}' +
    '#pecosRoot .pe-site{display:inline-flex;align-items:center;background:var(--surface-1);color:var(--text);border:1px solid var(--border);border-radius:999px;padding:3px 10px 3px 5px;font:inherit;font-size:12.5px;cursor:pointer;white-space:nowrap}' +
    '#pecosRoot .pe-site:first-child{padding-left:10px}' +
    '#pecosRoot .pe-site[aria-pressed="true"]{border-color:var(--accent);background:var(--accent-bg)}' +
    '#pecosRoot .pe-tag{display:inline-block;min-width:18px;height:18px;border-radius:50%;text-align:center;font-size:11.5px;line-height:18px;font-weight:700;color:#0b0c0e;margin-right:6px}' +
    '#pecosRoot .pe-ctl{display:flex;flex-wrap:wrap;gap:2px 14px;align-items:center;margin:0 0 6px;font-size:12.5px;color:var(--muted)}' +
    '#pecosRoot .pe-tog{display:flex;gap:5px;align-items:center;font-size:12.5px;margin:0;color:var(--text)}' +
    '#pecosRoot .pe-tog input{margin:0}' +
    '#pecosRoot .pe-wrap{position:relative;flex:1 1 auto;min-height:340px}' +
    '#pecosRoot canvas{display:block;position:absolute;left:0;top:0;width:100%;height:100%;border-radius:12px;border:1px solid var(--border);background:#10151a;touch-action:none;cursor:grab}' +
    '#pecosRoot canvas:focus-visible{outline:2px solid var(--accent-text);outline-offset:2px}' +
    ':root[data-theme="light"] #pecosRoot canvas{background:#e4e9ee}' +
    '#pecosRoot canvas.pe-flash{box-shadow:0 0 0 3px var(--accent)}' +
    '#pecosRoot .pe-zoom{position:absolute;right:10px;top:10px;display:flex;flex-direction:column;gap:4px}' +
    '#pecosRoot .pe-zoom button{width:34px;height:34px;border-radius:8px;border:1px solid var(--border-strong);background:var(--surface);color:var(--text);font-size:19px;cursor:pointer;line-height:1}' +
    '#pecosRoot .pe-leg{display:flex;flex-wrap:wrap;gap:3px 12px;font-size:12px;color:var(--muted);margin:6px 2px 0}' +
    '#pecosRoot .pe-leg i{display:inline-block;width:11px;height:11px;border-radius:3px;margin-right:5px;vertical-align:-1px}' +
    '#pecosRoot .pe-info{margin-top:6px;padding:7px 11px;background:var(--surface-1);border:1px solid var(--border);border-radius:10px;font-size:13px;max-height:128px;overflow:auto}' +
    '#pecosRoot .pe-info table{border-collapse:collapse;margin-top:3px}#pecosRoot .pe-info td{padding:0 14px 0 0}' +
    '#pecosRoot .pe-note{background:var(--amber-bg);border:1px solid var(--amber);border-radius:10px;padding:9px 12px;font-size:13.5px;margin:10px 0}' +
    '#peChat{display:flex;flex-direction:column;flex:1 1 auto;min-height:0}' +
    '#pecosRoot .pe-chat{display:flex;flex-direction:column;flex:1 1 auto;min-height:0;margin:0;padding:0}' +
    '#pecosRoot .pe-log{flex:1 1 auto;min-height:140px;overflow-y:auto;margin:8px 0;display:flex;flex-direction:column;gap:6px;padding-right:2px}' +
    '#pecosRoot .pe-msg{padding:7px 11px;border-radius:10px;font-size:13.5px;max-width:96%;line-height:1.45}' +
    '#pecosRoot .pe-msg.me{align-self:flex-end;background:var(--accent-bg);border:1px solid var(--accent)}' +
    '#pecosRoot .pe-msg.bot{align-self:flex-start;background:var(--surface-1);border:1px solid var(--border)}' +
    '#pecosRoot .pe-msg .pe-ul{margin:6px 0;padding-left:18px}#pecosRoot .pe-msg .pe-ul li{margin:6px 0}' +
    '#pecosRoot .pe-msg table{border-collapse:collapse;margin:4px 0}#pecosRoot .pe-msg td{padding:1px 12px 1px 0}' +
    '#pecosRoot .pe-links{display:flex;flex-wrap:wrap;gap:6px;margin-top:7px}' +
    '#pecosRoot .pe-links button{background:var(--accent-bg);color:var(--accent-text);border:1px solid var(--accent);border-radius:8px;padding:3px 10px;font:inherit;font-size:12.5px;cursor:pointer}' +
    '#pecosRoot .pe-links button:hover{background:var(--surface)}' +
    '#pecosRoot .pe-more{margin-top:7px;font-size:12.5px}#pecosRoot .pe-more>summary{cursor:pointer;color:var(--accent-text)}#pecosRoot .pe-more>div{margin-top:5px;padding-top:5px;border-top:1px dashed var(--border)}' +
    '#pecosRoot .pe-kap{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:12.5px;color:var(--muted);margin:2px 0 8px}#pecosRoot .pe-kap input{width:150px}' +
    '#pecosRoot .pe-set{margin-top:8px;font-size:12.5px}#pecosRoot .pe-set>summary{cursor:pointer;color:var(--muted)}' +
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
    '#pecosRoot .pe-chips button{background:var(--surface-1);color:var(--text);border:1px solid var(--border);border-radius:999px;padding:4px 11px;font:inherit;font-size:12.5px;cursor:pointer;text-align:left}' +
    '#pecosRoot .pe-chips button:hover{border-color:var(--accent)}' +
    '@media (max-width:980px){#pecosRoot .pe-split{display:block;height:auto}#pecosRoot .pe-wrap{height:440px;flex:none}#pecosRoot .pe-right{margin-top:14px}#pecosRoot .pe-log{max-height:60vh}}' +
    '@media (max-width:640px){#pecosRoot .pe-wrap{height:400px}}';

  function build(rootEl) {
    var D = root.PECOS_EXAMPLE;
    var st = el('style'); st.textContent = CSS; document.head.appendChild(st);
    rootEl.innerHTML =
      '<div class="card" id="peTop"><div class="pe-title"><h2>Example: the Pecos model</h2>' +
      '<details class="pe-proto"><summary><b>Prototype.</b> Flow only; the sites are channel centres, not permit points; the model is not calibrated. <u>Read more</u></summary>' +
      '<div class="pe-note">The sites are the <b>centres of the model’s channel segments</b>, not the points of any real permit, and which sites to study is not decided. ' +
      'Terrain, land use, slope and soil are the ones the model uses (its own 30 m rasters, shown here at 1 km; land use is the map before the model merges small patches into its HRUs). The results come from runs of the model with a release of treated produced water: the same 14 scenarios for <b>2022–2025</b> (the river today, shown by default) and for 2003–2009. <b>Flow only</b> (no salts yet), a developer build of the model.</div></details></div>' +
      '<div class="pe-split"><div class="pe-left"><div class="pe-sites" id="peSites"></div>' +
      '<div class="pe-ctl"><span>Background</span>' + [['terrain', 'Terrain'], ['landuse', 'Land use'], ['slope', 'Slope'], ['soil', 'Soil'], ['none', 'None']].map(function (b, i) {
        return '<label class="pe-tog"><input type="radio" name="peBase" value="' + b[0] + '"' + (i === 0 ? ' checked' : '') + '><span>' + b[1] + '</span></label>'; }).join('') +
      '<span>|</span><label class="pe-tog"><input type="checkbox" id="peSB" checked><span>Subbasin outlines</span></label>' +
      '<label class="pe-tog" title="Asks the USGS server for the pictures of the area you look at"><input type="checkbox" id="peSat"><span>Satellite</span></label></div>' +
      '<div class="pe-wrap"><canvas id="peCanvas" tabindex="0" role="application" aria-label="Map of the Pecos model. Arrow keys move the map, plus and minus zoom."></canvas>' +
      '<div class="pe-zoom"><button type="button" id="peIn" aria-label="Zoom in">+</button><button type="button" id="peOut" aria-label="Zoom out">−</button></div></div>' +
      '<div class="pe-leg" id="peLeg"></div><div class="pe-info" id="peInfo" aria-live="polite"></div></div>' +
      '<div class="pe-right"><div id="peChat"></div></div></div>' +
      '<p class="muted" style="margin:10px 2px 0;font-size:12px"><b>Data.</b> River, sites and subbasins (the 309 of the model): the input files of the Pecos SWAT+ model. Sources, as the project lists them on the Model Info page of the TxPWC dashboard: terrain from the USGS 3D Elevation Program (3DEP), resampled to 30 m; land use from the USDA NASS Cropland Data Layer 2018, reclassified by the model; soil from USDA NRCS gSSURGO (FY2026); weather from NOAA NCEI stations, gaps filled with gridMET. The land-use and soil rasters of the model agree with those two files in about 95 % of the cells compared. Flows: USGS gauges 08412500 (Orla), 08437710 (Grandfalls), 08446500 (Girvin), 08447000 (Sheffield) and 08407500 (Pecos River at Red Bluff, the release of the dam). Satellite image, if you switch it on: USGS The National Map. The layers are drawn at 1 km from 30 m rasters; the numbers of a subbasin use a 120 m grid.</p></div>' +
      '<div class="card" id="peEffects" style="margin-top:14px"></div>' +
      '<div class="card" id="peCutB" style="margin-top:14px"></div>';

    S.D = D; S.cv = document.getElementById('peCanvas'); S.ctx = S.cv.getContext('2d');
    S.view = { lon: -102.6, lat: 31.0, z: 6 }; S.sel = null; S.selSub = null; S.tiles = {}; S.pts = {};
    S.imgs = {}; S.base = 'terrain';
    [['landuse', D.landuse.png], ['terrain', D.layers && D.layers.terrain.png], ['slope', D.layers && D.layers.slope.png], ['soil', D.layers && D.layers.soil.png]].forEach(function (x) {
      if (!x[1]) return; var im = new Image(); im.onload = function () { draw(); }; im.src = x[1]; S.imgs[x[0]] = im; });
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
        '<span class="pe-tag" style="background:' + col[s.kind] + '">' + (s.tag || '') + '</span>' + s.name.replace(/^[A-C]\. /, '').replace(/^USGS \d+ /, '').replace(/ \(gauge\)$/, ' gauge').replace(/ \(.*\)$/, '').replace('Mouth at the Rio Grande', 'Rio Grande mouth'));
      b.title = s.name + ' (channel ' + s.channel + ')';
      b.onclick = function () { select(i); fly(s.lon, s.lat, 12); };
      s.btn = b; list.appendChild(b);
    });
    legend();
    ['peSB', 'peSat'].forEach(function (id) { document.getElementById(id).onchange = draw; });
    Array.prototype.forEach.call(document.querySelectorAll('input[name=peBase]'), function (rd) { rd.onchange = function () { setBase(rd.value); }; });
    document.getElementById('peIn').onclick = function () { fly(S.view.lon, S.view.lat, S.view.z + 1); };
    document.getElementById('peOut').onclick = function () { fly(S.view.lon, S.view.lat, S.view.z - 1); };
    wire();
    S.api = {
      sites: D.sites, classes: D.classes,
      site: function (i) { select(i); fly(D.sites[i].lon, D.sites[i].lat, 12); },
      whole: function () { select(null); fit(true); },
      focus: function () {                                               // bring the map into view (a link in a chat answer) and mark it for a moment
        var w = S.cv.parentNode, r = w.getBoundingClientRect();
        if (r.top < 0 || r.bottom > (root.innerHeight || 800)) w.scrollIntoView({ behavior: 'smooth', block: 'center' });
        S.cv.classList.add('pe-flash'); setTimeout(function () { S.cv.classList.remove('pe-flash'); }, 900);
      },
      base: function (key) { if (S.imgs[key] || key === 'none') setBase(key); },
      annotate: function (list) { S.notes = list && list.length ? list : null; draw(); },
      /* paint the river by a value from 0 to 1 per vertex (share of the release still in the river): spec = {share:[81 values, upstream first], origin: channel of the release,
         title: text of the legend}; paintRiver(null) clears it. Clicking the river (not a site) calls the function given to onPick with the channel clicked. */
      paintRiver: function (spec) {
        S.paint = spec || null;
        if (spec && spec.origin) {                                       // come in to the stretch of river that is painted
          var R = D.river, j0 = 81 - spec.origin, b = [1e9, 1e9, -1e9, -1e9];
          for (var i = j0; i < R.length; i++) { b[0] = Math.min(b[0], R[i][0]); b[1] = Math.min(b[1], R[i][1]); b[2] = Math.max(b[2], R[i][0]); b[3] = Math.max(b[3], R[i][1]); }
          var pad = 0.08; b = [b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad];
          fit(true, b);
        } else draw();
      },
      onPick: function (fn) { S.onPick = fn; },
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
    if (root.MutationObserver) new MutationObserver(function () { draw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });   // the map follows the page theme
    size(); fit(false); info();
  }

  function size() {
    var r = S.cv.getBoundingClientRect(), d = root.devicePixelRatio || 1;
    if (!r.width) return;
    S.w = r.width; S.h = r.height; S.dpr = d;
    S.cv.width = Math.round(r.width * d); S.cv.height = Math.round(r.height * d);
  }
  function fit(animate, box) {
    if (!S.w) size();
    var b = box || S.bb, z = MAXZ;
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
    var pageLight = document.documentElement.getAttribute('data-theme') === 'light';                       // the light page gets a light map background
    ctx.fillStyle = pageLight ? '#e4e9ee' : '#10151a'; ctx.fillRect(0, 0, S.w, S.h);
    var sat = document.getElementById('peSat').checked;
    if (sat) tiles();
    var bim = S.imgs[S.base], light = !sat && (S.base === 'terrain' || S.base === 'slope' || S.base === 'soil' || (pageLight && S.base === 'none'));
    if (bim && bim.complete && bim.naturalWidth) {
      var b = D.landuse.bounds_3857, a = merc(b[0], b[3]), c = merc(b[2], b[1]);
      ctx.globalAlpha = sat ? 0.55 : 0.92; ctx.imageSmoothingEnabled = v.z < 9;
      ctx.drawImage(bim, a[0], a[1], c[0] - a[0], c[1] - a[1]); ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = true;
    }
    if (document.getElementById('peSB').checked) {
      ctx.lineWidth = 0.8; ctx.strokeStyle = light ? 'rgba(30,40,50,0.30)' : (sat ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.28)');
      D.subbasins.forEach(function (s) { if (s !== S.selSub && inView(s.bb)) path(s, false); });
      ctx.stroke();
    }
    if (S.selSub) {                                                      // the chosen subbasin: a yellow outline with a dark edge, readable on dark and on light backgrounds
      ctx.fillStyle = 'rgba(255,212,59,0.22)'; path(S.selSub, true); ctx.fill();
      ctx.lineWidth = 4.5; ctx.strokeStyle = 'rgba(11,12,14,0.85)'; path(S.selSub, false); ctx.stroke(); ctx.lineWidth = 2; ctx.strokeStyle = '#ffd43b'; path(S.selSub, false); ctx.stroke();
    }
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';                       // the river: blue (it is water), with a dark edge
    for (var pass = 0; pass < 2; pass++) {
      ctx.lineWidth = pass ? 3 : 6; ctx.strokeStyle = pass ? '#2d9cff' : 'rgba(8,20,45,0.85)'; ctx.beginPath();
      D.river.forEach(function (p, i) { var q = toScreen(p[0], p[1]); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); });
      ctx.stroke();
    }
    ctx.lineJoin = 'miter'; ctx.lineCap = 'butt';
    if (S.paint) paintRiver(ctx);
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
    ctx.font = '11px sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = pageLight && !sat ? 'rgba(26,26,24,0.9)' : 'rgba(233,235,238,0.85)';
    var cap = sat ? 'Imagery: USGS The National Map  |  positions: Pecos model' : 'Positions: Pecos model (WGS84)';
    ctx.lineWidth = 3; ctx.strokeStyle = pageLight && !sat ? 'rgba(255,255,255,0.85)' : 'rgba(11,12,14,0.85)'; ctx.strokeText(cap, S.w - 8, S.h - 7); ctx.fillText(cap, S.w - 8, S.h - 7);
  }
  /* the river painted by the share of the release still in it: the same blue as the river, deep and thick where all of it is there, pale and thin where little is left. One hue,
     light to dark, so it reads as "water that thins out"; a dark edge keeps the pale end readable on any background. */
  var BLUE0 = [196, 224, 250], BLUE1 = [8, 74, 160];
  function blue(v) { v = Math.max(0, Math.min(1, v)); return 'rgb(' + [0, 1, 2].map(function (k) { return Math.round(BLUE0[k] + (BLUE1[k] - BLUE0[k]) * v); }).join(',') + ')'; }
  function paintRiver(ctx) {
    var R = S.D.river, sh = S.paint.share, j0 = S.paint.origin ? 81 - S.paint.origin : 0, i, a, b;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (var pass = 0; pass < 2; pass++) {
      for (i = j0 + 1; i < R.length; i++) {
        a = toScreen(R[i - 1][0], R[i - 1][1]); b = toScreen(R[i][0], R[i][1]);
        var w = 3 + 7 * sh[i];
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
        if (pass === 0) { ctx.lineWidth = w + 4; ctx.strokeStyle = 'rgba(8,20,45,0.9)'; } else { ctx.lineWidth = w; ctx.strokeStyle = blue(sh[i]); }
        ctx.stroke();
      }
    }
    ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
    if (S.paint.origin) {                                                // where the water is put in
      var o = toScreen(R[j0][0], R[j0][1]);
      ctx.beginPath(); ctx.arc(o[0], o[1], 11, 0, 7); ctx.fillStyle = 'rgba(243,149,184,0.4)'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#f395b8'; ctx.stroke();
      ctx.font = '700 12px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      var lab = S.paint.originText || 'release'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(11,12,14,0.9)'; ctx.strokeText(lab, o[0] + 16, o[1] - 15); ctx.fillStyle = '#fff'; ctx.fillText(lab, o[0] + 16, o[1] - 15);
    }
    ctx.font = '11px sans-serif';
    var x = 12, y = S.h - 56, w2 = Math.max(160, Math.ceil(ctx.measureText(S.paint.title || 'share of the release still in the river').width)), k;                             // legend: the river from deep and thick (all of it) to pale and thin (little)
    ctx.fillStyle = 'rgba(11,12,14,0.82)'; ctx.fillRect(x - 6, y - 24, w2 + 12, 62);
    ctx.fillStyle = '#e9ebee'; ctx.font = '11px sans-serif'; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    ctx.fillText(S.paint.title || 'share of the release still in the river', x, y - 9);
    for (k = 0; k < w2; k++) { var vv = 1 - k / (w2 - 1), hh = 3 + 7 * vv; ctx.fillStyle = blue(vv); ctx.fillRect(x + k, y + 6 - hh / 2, 1, hh); }
    ctx.fillStyle = '#e9ebee'; ctx.fillText('all', x, y + 30); ctx.textAlign = 'right'; ctx.fillText('little', x + w2, y + 30);
  }
  function legend() {                                                    // what the colours of the chosen background mean
    var box = document.getElementById('peLeg'), D = S.D, L = D.layers || {}, sw = function (c, txt) { return '<span><i style="background:' + c + '"></i>' + txt + '</span>'; };
    var html = '<span><i style="background:#2d9cff;height:4px;vertical-align:3px"></i>Pecos River (model channels)</span>';
    if (S.base === 'landuse') html += D.classes.map(function (c, i) { return sw(D.colors[i], c); }).join('');
    else if (S.base === 'terrain') html += '<span><i style="background:linear-gradient(90deg,#f0ece0,#80705c)"></i>elevation ' + (L.terrain ? L.terrain.elevation_m[0] + ' to ' + L.terrain.elevation_m[1] + ' m, with relief shading' : '') + '</span>';
    else if (S.base === 'slope' && L.slope) html += L.slope.legend.map(function (c) { return sw(c.color, c.label); }).join('');
    else if (S.base === 'soil' && L.soil) html += L.soil.legend.map(function (c) { return sw(c.color, c.label); }).join('');
    box.innerHTML = html;
  }
  function setBase(key) {
    S.base = key; legend();
    Array.prototype.forEach.call(document.querySelectorAll('input[name=peBase]'), function (rd) { rd.checked = rd.value === key; });
    draw();
  }
  function nearRiver(p) {                                                // the river channel under a screen point, or null
    var R = S.D.river, best = null, bd = 12, i, a, b, dx, dy, t, d;
    for (i = 1; i < R.length; i++) {
      a = toScreen(R[i - 1][0], R[i - 1][1]); b = toScreen(R[i][0], R[i][1]); dx = b[0] - a[0]; dy = b[1] - a[1];
      t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      d = Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1]);
      if (d < bd) { bd = d; best = 81 - (t < 0.5 ? i - 1 : i); }
    }
    return best;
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
    S.touched = 1; S.sel = i; S.selSub = null; S.notes = null; S.paint = null;
    S.D.sites.forEach(function (s, k) { s.btn.setAttribute('aria-pressed', k === i ? 'true' : 'false'); });
    info(); draw();
  }
  function terrainHtml(s) {                                              // elevation, slope, soil group and HRUs of a subbasin, from the model's own rasters and files
    if (!s.el) return '';
    var g = s.hg || [], names = ['A', 'B', 'C', 'D'], top = g.indexOf(Math.max.apply(null, g));
    return '<div class="muted" style="margin-top:6px">Elevation ' + s.el[0] + ' m on average (' + s.el[1] + ' to ' + s.el[2] + ' m) \u00b7 mean slope ' + s.sl + ' % \u00b7 soil runoff group ' + g.map(function (x, i) { return names[i] + ' ' + Math.round(x) + ' %'; }).filter(function (x, i) { return g[i] >= 0.5; }).join(', ') +
      (top >= 0 ? ' (mostly ' + names[top] + ')' : '') + (s.hru ? ' \u00b7 ' + s.hru + ' HRUs' : '') + '</div>';
  }
  function info() {
    var box = document.getElementById('peInfo'), D = S.D;
    if (S.selSub) {
      var rows = D.classes.map(function (c, i) { return [c, S.selSub.pct[i], D.colors[i]]; }).filter(function (r) { return r[1] >= 0.05; }).sort(function (a, b) { return b[1] - a[1]; });
      box.innerHTML = '<b>Subbasin ' + S.selSub.id + '</b> <span class="muted">land use of the model, share of its area</span><table>' +
        rows.map(function (r) { return '<tr><td><span class="pe-tag" style="background:' + r[2] + ';min-width:11px;height:11px"></span>' + r[0] + '</td><td>' + r[1].toFixed(1) + ' %</td></tr>'; }).join('') + '</table>' + terrainHtml(S.selSub);
    } else if (S.sel != null) {
      var s = D.sites[S.sel];
      box.innerHTML = '<b>' + s.name + '</b><br><span class="muted">Model channel ' + s.channel + ' &middot; about ' + s.km + ' km along the river from the dam &middot; ' + s.lat.toFixed(5) + ', ' + s.lon.toFixed(5) + '</span>';
    } else {
      box.innerHTML = '<span class="muted">Click a site to zoom to it, click a subbasin to see its land use, or click the river to see what a release at that point would do (the chat answers). Drag to move, scroll or pinch to zoom.</span>';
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
      if (S.onPick) { var rc = nearRiver(p); if (rc != null) { S.onPick(rc); return; } }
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
