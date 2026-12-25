// Reine Rechenfunktionen des Brachflächen-Finders: ohne DOM und ohne Netz, damit sie mit `node --test` prüfbar sind.
// Im Browser stehen sie unter window.BF, in Node über require('./lib.js').
(function (root) {
  'use strict';
  // Bezirke Niederösterreichs nach den ersten drei Stellen der Gemeindekennziffer:
  // [Name, Pfad bei willhaben, Sitz der zuständigen Grundverkehrsbehörde laut Land NÖ]
  var NOE_BEZ = {
    301: ['Krems an der Donau (Stadt)', 'krems-an-der-donau', 'Waidhofen an der Thaya'], 302: ['St. Pölten (Stadt)', 'sankt-poelten', 'Lilienfeld'],
    303: ['Waidhofen an der Ybbs (Stadt)', 'waidhofen-an-der-ybbs', 'Melk'], 304: ['Wiener Neustadt (Stadt)', 'wiener-neustadt', 'Bruck an der Leitha'],
    305: ['Amstetten', 'amstetten', 'Melk'], 306: ['Baden', 'baden', 'Bruck an der Leitha'], 307: ['Bruck an der Leitha', 'bruck-an-der-leitha', 'Bruck an der Leitha'],
    308: ['Gänserndorf', 'gaenserndorf', 'Hollabrunn'], 309: ['Gmünd', 'gmuend', 'Waidhofen an der Thaya'], 310: ['Hollabrunn', 'hollabrunn', 'Hollabrunn'],
    311: ['Horn', 'horn', 'Waidhofen an der Thaya'], 312: ['Korneuburg', 'korneuburg', 'Hollabrunn'], 313: ['Krems-Land', 'krems-land', 'Waidhofen an der Thaya'],
    314: ['Lilienfeld', 'lilienfeld', 'Lilienfeld'], 315: ['Melk', 'melk', 'Melk'], 316: ['Mistelbach', 'mistelbach', 'Hollabrunn'],
    317: ['Mödling', 'moedling', 'Bruck an der Leitha'], 318: ['Neunkirchen', 'neunkirchen', 'Bruck an der Leitha'], 319: ['St. Pölten-Land', 'sankt-poelten-land', 'Lilienfeld'],
    320: ['Scheibbs', 'scheibbs', 'Melk'], 321: ['Tulln', 'tulln', 'Lilienfeld'], 322: ['Waidhofen an der Thaya', 'waidhofen-an-der-thaya', 'Waidhofen an der Thaya'],
    323: ['Wiener Neustadt-Land', 'wiener-neustadt-land', 'Bruck an der Leitha'], 325: ['Zwettl', 'zwettl', 'Waidhofen an der Thaya']
  };
  // Bundesland nach der ersten Stelle der Gemeindekennziffer: [Name, Pfad bei willhaben, Landes-GIS für die Widmung]
  var BUNDESLAND = {
    1: ['Burgenland', 'burgenland', 'GeoDaten Burgenland', 'https://geodaten.bgld.gv.at/'], 2: ['Kärnten', 'kaernten', 'KAGIS', 'https://kagis.ktn.gv.at/'],
    3: ['Niederösterreich', 'niederoesterreich', 'NÖ Atlas', 'https://atlas.noe.gv.at/'], 4: ['Oberösterreich', 'oberoesterreich', 'DORIS', 'https://www.doris.at/'],
    5: ['Salzburg', 'salzburg', 'SAGIS', 'https://www.salzburg.gv.at/sagis'], 6: ['Steiermark', 'steiermark', 'GIS-Steiermark', 'https://gis.stmk.gv.at/'],
    7: ['Tirol', 'tirol', 'tiris', 'https://maps.tirol.gv.at/'], 8: ['Vorarlberg', 'vorarlberg', 'VoGIS', 'https://vogis.cnv.at/atlas/'],
    9: ['Wien', 'wien', 'Flächenwidmung Wien', 'https://www.wien.gv.at/flaechenwidmung/public/']
  };
  function landOf(gkz) { var d = String(gkz || '').replace(/\D/g, '').charAt(0), l = String(gkz || '').replace(/\D/g, '').length === 5 && BUNDESLAND[d]; return l ? { code: Number(d), name: l[0], wh: l[1], gis: l[2], gisUrl: l[3] } : null; }
  function bezOf(gkz) { var c = Math.floor(Number(gkz) / 100); return NOE_BEZ[c] ? { code: c, name: NOE_BEZ[c][0], wh: 'niederoesterreich/' + NOE_BEZ[c][1], gv: NOE_BEZ[c][2] } : c >= 900 && c < 1000 ? { code: c, name: 'Wien', wh: 'wien', wien: true } : null; }

  // Leere Koordinaten und GeometryCollection abfangen: Eine leere Box liegt nie im Ausschnitt
  function gBox(g) {
    var b = [180, 90, -180, -90];
    (function walk(x) {
      if (!x) return;
      if (x.type === 'GeometryCollection') { (x.geometries || []).forEach(walk); return; }
      (function w(c) { if (!Array.isArray(c) || !c.length) return; if (typeof c[0] === 'number') { b[0] = Math.min(b[0], c[0]); b[1] = Math.min(b[1], c[1]); b[2] = Math.max(b[2], c[0]); b[3] = Math.max(b[3], c[1]); } else c.forEach(w); })(x.coordinates);
    })(g);
    return b;
  }
  function gFirst(c) { while (Array.isArray(c) && Array.isArray(c[0])) c = c[0]; return Array.isArray(c) && typeof c[0] === 'number' ? c : null; }
  function gPoint(g) {
    if (!g) return null;
    if (g.type === 'GeometryCollection') { var gs = g.geometries || []; for (var i = 0; i < gs.length; i++) { var p = gPoint(gs[i]); if (p) return p; } return null; }
    var c0 = g.coordinates; if (!Array.isArray(c0) || !c0.length) return null;
    if (g.type === 'Point') return c0;
    if (g.type === 'LineString') return c0[Math.floor(c0.length / 2)];
    if (g.type === 'MultiLineString') { var l = c0[0] || []; return l[Math.floor(l.length / 2)] || gFirst(c0); }
    var b = gBox(g), c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
    return inPoly(c, g) ? c : gFirst(c0);
  }

  var R_EARTH = 6371008.8, RAD = Math.PI / 180;
  function hav(a, b) {
    var s = Math.sin((b[1] - a[1]) * RAD / 2), t = Math.sin((b[0] - a[0]) * RAD / 2);
    return 2 * R_EARTH * Math.asin(Math.sqrt(s * s + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * t * t));
  }
  function polys(geom) { return geom.type === 'Polygon' ? [geom.coordinates] : geom.type === 'MultiPolygon' ? geom.coordinates : []; }
  // Fläche in m² und Schwerpunkt eines Polygons in Längen-/Breitengraden
  function areaCentroid(geom) {
    var A = 0, cx = 0, cy = 0;
    polys(geom).forEach(function (poly) {
      poly.forEach(function (ring, ri) {
        var a = 0, x = 0, y = 0;
        for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          var f = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
          a += f; x += (ring[j][0] + ring[i][0]) * f; y += (ring[j][1] + ring[i][1]) * f;
        }
        a /= 2; if (!a) return;
        var s = Math.abs(a) * (ri === 0 ? 1 : -1);
        A += s; cx += x / (6 * a) * s; cy += y / (6 * a) * s;
      });
    });
    if (A <= 0) return null;
    var lat = cy / A;
    return { area: A * RAD * RAD * R_EARTH * R_EARTH * Math.cos(lat * RAD), c: [cx / A, lat] };
  }
  function inPoly(pt, geom) {
    return polys(geom).some(function (poly) {
      var inside = false;
      poly.forEach(function (ring, ri) {
        var c = false;
        for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          if ((ring[i][1] > pt[1]) !== (ring[j][1] > pt[1]) &&
              pt[0] < (ring[j][0] - ring[i][0]) * (pt[1] - ring[i][1]) / (ring[j][1] - ring[i][1]) + ring[i][0]) c = !c;
        }
        if (ri === 0) inside = c; else if (c) inside = false;
      });
      return inside;
    });
  }
  function merc(lng, lat) { return [lng * 20037508.34 / 180, Math.log(Math.tan((90 + lat) * Math.PI / 360)) / RAD * 20037508.34 / 180]; }

  var WEP_STUFE = { 0: 'keine besondere', 1: 'gering', 2: 'mittel', 3: 'hoch' };
  function wepStufe(d) { return WEP_STUFE[d] || 'unbekannt (' + d + ')'; }

  function safeUrl(u) { u = String(u || '').trim(); if (!u) return ''; if (!/^https?:\/\//i.test(u)) u = 'https://' + u; try { var x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch (e) { return ''; } }

  // Text, der mit = + - @ oder Tab beginnt, würde Excel als Formel ausführen: mit Apostroph als Text markieren
  function noFormula(v) { var s = v == null ? '' : String(v); return /^[=+\-@\t\r]/.test(s) ? "'" + s : s; }
  function asText(v) { return v ? '="' + String(v).replace(/"/g, '') + '"' : ''; }

  // Wien: Bezirks-Gemeindekennziffer aus der Postleitzahl (1120 -> 91201); sonst null
  function wienBezGkz(plz) { var m = /^1(0[1-9]|1\d|2[0-3])0$/.exec(String(plz || '').trim()); return m ? '9' + m[1] + '01' : null; }

  // Zahl in deutscher Schreibweise ("50.000", "1.500,5"): leer -> null, nicht lesbar -> NaN
  function zahl(text) {
    var s = String(text == null ? '' : text).replace(/\s+/g, '');
    if (!s) return null;
    if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(s)) return Number(s.replace(/\./g, '').replace(',', '.'));
    return /^\d+([.,]\d+)?$/.test(s) ? Number(s.replace(',', '.')) : NaN;
  }

  // Weiter reicht die Suche nach Bahn, Bus und Wald nicht: Der Umkreis würde zu viele Kacheln brauchen
  var CAND_FELDER = { area: ['Mindestfläche', 0], rail: ['Bahnhof', 15000], bus: ['Bus', 3000], wald: ['Wald', 3000] };
  // Eingaben der Kandidatensuche prüfen: { area, rail, bus, wald } oder { error }; leer und 0 = kein Filter
  function candLimits(raw) {
    var lim = {};
    for (var k in CAND_FELDER) {
      var name = CAND_FELDER[k][0], max = CAND_FELDER[k][1], v = zahl(raw[k]);
      if (v !== v) return { error: name + ': „' + raw[k] + '“ ist keine Zahl.' };
      if (max && v > max) return { error: name + ': höchstens ' + String(max).replace(/(\d{3})$/, '.$1') + ' m möglich, weiter reicht die Suche nicht.' };
      lim[k] = v || null;
    }
    return lim;
  }

  // Kandidat c gegen die Abstandsfilter lim; false = im Suchumkreis nichts gefunden (wald 0 = angrenzend)
  function candPass(c, lim) {
    return !(lim.rail && c.rail === false) && !(lim.bus && c.bus === false) && !(lim.wald && c.wald === false);
  }

  // hit.prev: null = Vorjahr nicht abrufbar; prevLbl leer = es gibt keinen älteren Jahrgang
  function ivText(hit, nowLbl, prevLbl) {
    if (hit.now) return 'ja (' + nowLbl + ')';
    if (!prevLbl) return 'nein';
    if (hit.prev == null) return 'nein (Vorjahr ' + prevLbl + ' nicht abrufbar)';
    return hit.prev ? 'nein, ' + prevLbl + ' noch gemeldet' : 'nein';
  }

  // Liste im Browser-Speicher. Vor jeder Änderung read() rufen: Ein zweiter Tab kann inzwischen geschrieben haben.
  // Scheitert das Speichern, gilt die Liste im Arbeitsspeicher weiter.
  function listStore(storage, key) {
    var mem = [], inStorage = true;
    return {
      read: function () {
        if (!inStorage) return mem;
        try {
          var list = JSON.parse(storage.getItem(key) || '[]');
          mem = Array.isArray(list) ? list.filter(function (o) { return !!o && typeof o === 'object'; }) : [];
        } catch (e) { mem = []; }
        return mem;
      },
      write: function (list) {
        mem = list;
        try { storage.setItem(key, JSON.stringify(list)); inStorage = true; } catch (e) { inStorage = false; }
        return inStorage;
      }
    };
  }
  function merkKey(o) { return o.gnr ? 'g:' + (o.kgnr || '') + '/' + o.gnr : 'p:' + o.lat + ',' + o.lng; }
  function listIndex(list, keyOf, key) { return list.map(keyOf).indexOf(key); }
  function listPatch(list, keyOf, key, patch) {
    var at = listIndex(list, keyOf, key);
    return list.map(function (o, i) { return i === at ? Object.assign({}, o, patch) : o; });
  }
  function listDrop(list, keyOf, key) {
    var at = listIndex(list, keyOf, key);
    return list.filter(function (o, i) { return i !== at; });
  }

  var BF = { NOE_BEZ: NOE_BEZ, BUNDESLAND: BUNDESLAND, landOf: landOf, bezOf: bezOf, R_EARTH: R_EARTH, RAD: RAD, hav: hav, polys: polys,
    areaCentroid: areaCentroid, inPoly: inPoly, merc: merc, gBox: gBox, gFirst: gFirst, gPoint: gPoint, WEP_STUFE: WEP_STUFE, wepStufe: wepStufe,
    safeUrl: safeUrl, noFormula: noFormula, asText: asText, wienBezGkz: wienBezGkz,
    zahl: zahl, candLimits: candLimits, candPass: candPass, ivText: ivText, listStore: listStore, merkKey: merkKey, listPatch: listPatch, listDrop: listDrop };
  if (typeof module === 'object' && module.exports) module.exports = BF; else root.BF = BF;
})(typeof window !== 'undefined' ? window : this);
