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

  // ---------- Ganze Flächen statt Kachelstücke ----------
  // Vektorkacheln enthalten jede Fläche nur bis knapp über den Kachelrand hinaus. Wer über den Rand reicht, liegt also in
  // mehreren Stücken vor, die sich überlappen. Hier werden alle Stücke gesammelt und jedes genau am Kachelrand beschnitten:
  // Flächen lassen sich dann addieren, und die Schnittkanten fallen aus dem Umriss heraus.
  function tileBox(x, y, z) {
    var n = Math.pow(2, z), lat = function (v) { return Math.atan(Math.sinh(Math.PI * (1 - 2 * v / n))) / RAD; };
    return [x / n * 360 - 180, lat(y + 1), (x + 1) / n * 360 - 180, lat(y)];
  }
  // Ring auf ein Rechteck beschneiden (Sutherland-Hodgman)
  function cutRing(ring, bb) {
    var out = ring.slice(0, -1);
    [[0, bb[0], 1], [0, bb[2], -1], [1, bb[1], 1], [1, bb[3], -1]].forEach(function (e) {
      var k = e[0], v = e[1], inside = function (p) { return (p[k] - v) * e[2] >= 0; }, src = out; out = [];
      src.forEach(function (p, i) {
        var q = src[(i + src.length - 1) % src.length], a = inside(q), b = inside(p);
        if (a !== b) { var t = (v - q[k]) / (p[k] - q[k]), c = [q[0] + t * (p[0] - q[0]), q[1] + t * (p[1] - q[1])]; c[k] = v; out.push(c); }
        if (b) out.push(p);
      });
    });
    if (out.length < 3) return null;
    out.push(out[0]); return out;
  }
  // Teile der Ringlinie, die im Rechteck liegen
  function cutLines(ring, bb) {
    var out = [], cur = null;
    for (var i = 1; i < ring.length; i++) {
      var a = ring[i - 1], b = ring[i], dx = b[0] - a[0], dy = b[1] - a[1], t0 = 0, t1 = 1, ok = true;
      [[-dx, a[0] - bb[0]], [dx, bb[2] - a[0]], [-dy, a[1] - bb[1]], [dy, bb[3] - a[1]]].forEach(function (e) {
        if (!e[0]) { if (e[1] < 0) ok = false; return; }
        var t = e[1] / e[0]; if (e[0] < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
      });
      if (!ok || t0 >= t1) { cur = null; continue; }
      if (!cur || t0 > 0) { cur = [[a[0] + t0 * dx, a[1] + t0 * dy]]; out.push(cur); }
      cur.push([a[0] + t1 * dx, a[1] + t1 * dy]);
      if (t1 < 1) cur = null;
    }
    return out;
  }
  function lon2x(lng, z) { return Math.floor((lng + 180) / 360 * Math.pow(2, z)); }
  function lat2y(lat, z) { var r = lat * RAD; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * Math.pow(2, z)); }
  // Stücke einer Kachel einsammeln. first = Startkachel; sonst zählen nur Flächen, die schon bekannt sind
  function addPieces(got, res, o, first) {
    var L = res.vt && res.vt.layers[o.layer], x = res.t[0], y = res.t[1], box = tileBox(x, y, o.z); if (!L) return;
    for (var i = 0; i < L.length; i++) {
      var f = L.feature(i), k = o.key(f); if (k == null || (!first && !got[k])) continue;
      var g = got[k] || (got[k] = { props: f.properties, parts: [], lines: [], wait: {}, bb: [180, 90, -180, -90] });
      var geo = f.toGeoJSON(x, y, o.z).geometry, b = gBox(geo), e = f.bbox(), X = L.extent;
      g.bb = [Math.min(g.bb[0], b[0]), Math.min(g.bb[1], b[1]), Math.max(g.bb[2], b[2]), Math.max(g.bb[3], b[3])];
      polys(geo).forEach(function (p) {
        var ring = cutRing(p[0], box); if (ring) g.parts.push([ring].concat(p.slice(1).map(function (h) { return cutRing(h, box); }).filter(Boolean)));
        p.forEach(function (h) { g.lines = g.lines.concat(cutLines(h, box)); });
      });
      if (e[0] < 0) g.wait[(x - 1) + '/' + y] = [x - 1, y];
      if (e[1] < 0) g.wait[x + '/' + (y - 1)] = [x, y - 1];
      if (e[2] > X) g.wait[(x + 1) + '/' + y] = [x + 1, y];
      if (e[3] > X) g.wait[x + '/' + (y + 1)] = [x, y + 1];
    }
  }
  // Fläche und Schwerpunkt; bei verwinkelten Flächen liegt er daneben: dann den des größten Stücks nehmen
  function finishPieces(g) {
    var whole = { type: 'MultiPolygon', coordinates: g.parts }, all = areaCentroid(whole);
    if (Object.keys(g.wait).length) g.open = true;
    g.area = all ? all.area : 0; g.c = all && all.c;
    if (!all || inPoly(all.c, whole)) return;
    var best = null;
    g.parts.forEach(function (p) { var a = areaCentroid({ type: 'Polygon', coordinates: p }); if (a && (!best || a.area > best.area)) best = a; });
    if (best) g.c = best.c;
  }
  function touches(bb, v) { return !(bb[0] > v[2] || bb[2] < v[0] || bb[1] > v[3] || bb[3] < v[1]); }
  // o.load(z, x, y, sig): liefert die Kachel · o.tiles: Startkacheln [[x, y]] · o.key(f): Kennung der Fläche oder null · o.max: höchste Kachelzahl
  // o.view (optional): nur Flächen, die dieses Rechteck berühren, werden über die Startkacheln hinaus verfolgt
  // o.onMiss (optional): wird gerufen, wenn einzelne Startkacheln fehlen; fehlen alle, schlägt der Abruf fehl
  // Ergebnis je Kennung: { props, area, c, lines, open }; open = es fehlen noch Stücke
  function wholeFlaechen(o) {
    var got = {}, asked = {}, bad = {}, n = 0;
    var fetchTile = function (t) {
      asked[t[0] + '/' + t[1]] = 1; n++;
      return o.load(o.z, t[0], t[1], o.sig).then(function (vt) { return { t: t, vt: vt }; }, function (e) { if (isAbort(e)) throw e; return { t: t, bad: true }; });
    };
    // Nachbarkacheln, in die eine bekannte Fläche noch hineinreicht
    var nextTiles = function () {
      var next = {};
      Object.keys(got).forEach(function (k) {
        var g = got[k], near = !o.view || touches(g.bb, o.view);
        Object.keys(g.wait).forEach(function (t) {
          if (bad[t]) g.open = true;
          if (asked[t]) { delete g.wait[t]; return; }
          if (near) next[t] = g.wait[t];
        });
      });
      return Object.keys(next).map(function (t) { return next[t]; }).slice(0, Math.max(0, o.max - n));
    };
    var round = function (tiles, first) {
      return Promise.all(tiles.map(fetchTile)).then(function (res) {
        var lost = res.filter(function (r) { return r.bad; });
        lost.forEach(function (r) { bad[r.t[0] + '/' + r.t[1]] = 1; });
        if (first && lost.length === res.length && lost.length) throw new Error('keine Kachel abrufbar');
        if (first && lost.length && o.onMiss) o.onMiss();
        res.forEach(function (r) { addPieces(got, r, o, first); });
        var list = nextTiles();
        return list.length ? round(list, false) : got;
      });
    };
    return round(o.tiles, true).then(function () {
      Object.keys(got).forEach(function (k) { finishPieces(got[k]); });
      return got;
    });
  }

  function isAbort(e) { return !!e && e.name === 'AbortError'; }
  // Datum als JJJJ-MM-TT in Ortszeit; toISOString() rechnet in UTC und nennt nach Mitternacht noch den Vortag
  function tag(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }

  // Adresse eines Kartenbilds; bbox = [West, Süd, Ost, Nord] in EPSG:3857 oder der Kachel-Platzhalter von MapLibre
  function wmsMap(base, layer, w, h, bbox) {
    return base + '?service=WMS&version=1.3.0&request=GetMap&layers=' + encodeURIComponent(layer) +
      '&styles=&format=image%2Fpng&transparent=true&crs=EPSG%3A3857&width=' + w + '&height=' + h + '&bbox=' + bbox;
  }

  var DAY = 864e5, KLIMA_VERZUG = 10; // Tage, bis die Reanalyse einen Tag sicher enthält
  // Letztes Jahr, für das alle Tage vorliegen
  function klimaEndjahr(now) { return new Date(now.getTime() - KLIMA_VERZUG * DAY).getFullYear() - 1; }
  // Mittelwerte aus Tageswerten der Jahre y0 bis y1. Fehlt ein Tag oder ein Wert, gibt es keinen Mittelwert: Er wäre zu klein
  function klimaMittel(d, y0, y1) {
    var days = (Date.UTC(y1 + 1, 0, 1) - Date.UTC(y0, 0, 1)) / DAY, yrs = y1 - y0 + 1;
    var ganz = ['time', 'shortwave_radiation_sum', 'precipitation_sum', 'temperature_2m_min', 'temperature_2m_mean'].every(function (k) {
      return d && Array.isArray(d[k]) && d[k].length === days && d[k].every(function (v) { return v != null; });
    });
    if (!ganz) throw new Error('Klimadaten unvollständig');
    var sum = function (a) { return a.reduce(function (n, v) { return n + v; }, 0); };
    var frost = d.time.filter(function (t, i) { return d.temperature_2m_min[i] < 0; }), last = {}, summer = {};
    frost.forEach(function (t) {
      var y = t.slice(0, 4), md = t.slice(5);
      if (md < '07-01') last[y] = md;
      if (md >= '06-15' && md < '09-01') summer[y] = 1;
    });
    var lf = Object.keys(last).map(function (y) { return last[y]; }).sort();
    return { y0: y0, y1: y1, kwh: sum(d.shortwave_radiation_sum) / 3.6 / yrs, mm: sum(d.precipitation_sum) / yrs, temp: sum(d.temperature_2m_mean) / days, frost: frost.length / yrs,
      lastMed: lf[Math.floor(lf.length / 2)] || '', lastMax: lf[lf.length - 1] || '', summer: Object.keys(summer).length };
  }

  // Stand einer Baustelle aus Beginn und Ende (JJJJ-MM-TT oder leer); 'offen' = Beginn fehlt in den Daten
  function bauStand(from, to, today) {
    if (from > today) return 'bald';
    if (to && to < today) return 'vorbei';
    return from ? 'läuft' : 'offen';
  }

  // Felder, die im Eintrag noch leer sind und jetzt vorliegen; null = nichts zu ergänzen
  function nachtrag(entry, found, fields) {
    var patch = {};
    fields.forEach(function (f) { if (!entry[f] && found[f]) patch[f] = found[f]; });
    return Object.keys(patch).length ? patch : null;
  }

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

  // Gemeindekennziffern im Ausschnitt: true = nur Wien, false = auch anderes, null = noch nichts geladen
  function nurWien(gkzs) { return gkzs.length ? gkzs.every(function (g) { return /^9\d{4}$/.test(String(g)); }) : null; }
  // Ein Flug lohnt nur in der Nähe: höchstens zwei Bildschirmlängen (in Pixeln) und vier Zoomstufen
  function weiterSprung(px, zoomDiff, screenPx) { return px > 2 * screenPx || zoomDiff > 4; }
  // Kacheln [x, y], die den Ausschnitt [West, Süd, Ost, Nord] als ein Kachel breiter Rand umgeben
  function ringKacheln(b, z) {
    var x0 = lon2x(b[0], z), x1 = lon2x(b[2], z), y0 = lat2y(b[3], z), y1 = lat2y(b[1], z), out = [];
    for (var x = x0 - 1; x <= x1 + 1; x++) for (var y = y0 - 1; y <= y1 + 1; y++) if (x < x0 || x > x1 || y < y0 || y > y1) out.push([x, y]);
    return out;
  }
  // Hinweis auf der Karte: was noch lädt, sonst was fehlt
  function kartenMeldung(loading, failed) {
    var uniq = function (l) { return l.filter(function (n, i) { return l.indexOf(n) === i; }).join(', '); };
    return loading.length ? 'Lädt: ' + uniq(loading) + ' …' : failed.length ? 'Nicht vollständig geladen: ' + uniq(failed) : '';
  }

  var BF = { NOE_BEZ: NOE_BEZ, BUNDESLAND: BUNDESLAND, landOf: landOf, bezOf: bezOf, R_EARTH: R_EARTH, RAD: RAD, hav: hav, polys: polys,
    areaCentroid: areaCentroid, inPoly: inPoly, merc: merc, gBox: gBox, gFirst: gFirst, gPoint: gPoint, WEP_STUFE: WEP_STUFE, wepStufe: wepStufe,
    safeUrl: safeUrl, noFormula: noFormula, asText: asText, wienBezGkz: wienBezGkz,
    zahl: zahl, candLimits: candLimits, candPass: candPass, ivText: ivText, listStore: listStore, merkKey: merkKey, listPatch: listPatch, listDrop: listDrop,
    lon2x: lon2x, lat2y: lat2y, tileBox: tileBox, cutRing: cutRing, wholeFlaechen: wholeFlaechen, isAbort: isAbort, tag: tag, wmsMap: wmsMap,
    klimaEndjahr: klimaEndjahr, klimaMittel: klimaMittel, bauStand: bauStand, nachtrag: nachtrag,
    nurWien: nurWien, weiterSprung: weiterSprung, ringKacheln: ringKacheln, kartenMeldung: kartenMeldung };
  if (typeof module === 'object' && module.exports) module.exports = BF; else root.BF = BF;
})(typeof window !== 'undefined' ? window : this);
