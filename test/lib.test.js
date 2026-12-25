'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BF = require('../lib.js');

const sq = (x, y, d) => [[x, y], [x + d, y], [x + d, y + d], [x, y + d], [x, y]];

test('landOf: Bundesland aus der ersten Stelle der GKZ', () => {
  assert.equal(BF.landOf('31502').name, 'Niederösterreich');
  assert.equal(BF.landOf('90001').wh, 'wien');
  assert.equal(BF.landOf('60101').name, 'Steiermark');
  assert.equal(BF.landOf('123'), null);
  assert.equal(BF.landOf(''), null);
});

test('bezOf: NÖ-Bezirke und Wien', () => {
  assert.equal(BF.bezOf('31502').name, 'Melk');
  assert.equal(BF.bezOf('31502').wh, 'niederoesterreich/melk');
  assert.equal(BF.bezOf('90001').wien, true);
  assert.equal(BF.bezOf('60101'), null);
});

test('wienBezGkz: Bezirk aus der Wiener Postleitzahl', () => {
  assert.equal(BF.wienBezGkz('1010'), '90101');
  assert.equal(BF.wienBezGkz('1120'), '91201');
  assert.equal(BF.wienBezGkz('1230'), '92301');
  assert.equal(BF.wienBezGkz('1300'), null);
  assert.equal(BF.wienBezGkz('3100'), null);
  assert.equal(BF.wienBezGkz(''), null);
  assert.equal(BF.wienBezGkz(undefined), null);
});

test('wepStufe: Wertziffern 0 bis 3 und unbekannte', () => {
  assert.equal(BF.wepStufe('0'), 'keine besondere');
  assert.equal(BF.wepStufe('3'), 'hoch');
  assert.equal(BF.wepStufe('7'), 'unbekannt (7)');
});

test('noFormula: Excel-Formeln entschärfen', () => {
  for (const v of ['=SUM(A1)', '+1', '-1', '@x', '\tx', '\rx']) assert.equal(BF.noFormula(v), "'" + v);
  assert.equal(BF.noFormula('Wiese'), 'Wiese');
  assert.equal(BF.noFormula(null), '');
  assert.equal(BF.asText('01704'), '="01704"');
  assert.equal(BF.asText('a"b'), '="ab"');
  assert.equal(BF.asText(''), '');
});

test('safeUrl: nur http und https', () => {
  assert.equal(BF.safeUrl('willhaben.at/x'), 'https://willhaben.at/x');
  assert.equal(BF.safeUrl('http://a.at/'), 'http://a.at/');
  assert.equal(BF.safeUrl('javascript:alert(1)'), '');
  assert.equal(BF.safeUrl('data:text/html,x'), '');
  assert.equal(BF.safeUrl(''), '');
});

test('hav: Abstand in Metern', () => {
  const d = BF.hav([16.3725, 48.2085], [16.3725, 48.2185]);
  assert.ok(Math.abs(d - 1112) < 3, String(d));
});

test('areaCentroid: Fläche und Schwerpunkt, Loch wird abgezogen', () => {
  const p = { type: 'Polygon', coordinates: [sq(16, 48, 0.001)] };
  const a = BF.areaCentroid(p);
  assert.ok(Math.abs(a.c[0] - 16.0005) < 1e-5 && Math.abs(a.c[1] - 48.0005) < 1e-5);
  assert.ok(Math.abs(a.area - 8300) < 100, String(a.area));
  const holed = BF.areaCentroid({ type: 'Polygon', coordinates: [sq(16, 48, 0.001), sq(16.00025, 48.00025, 0.0005)] });
  assert.ok(Math.abs(holed.area - a.area * 0.75) < 10, String(holed.area));
  assert.equal(BF.areaCentroid({ type: 'Point', coordinates: [16, 48] }), null);
});

test('inPoly: innen, außen und im Loch', () => {
  const g = { type: 'Polygon', coordinates: [sq(0, 0, 10), sq(4, 4, 2)] };
  assert.equal(BF.inPoly([1, 1], g), true);
  assert.equal(BF.inPoly([11, 1], g), false);
  assert.equal(BF.inPoly([5, 5], g), false);
  assert.equal(BF.inPoly([1, 1], { type: 'MultiPolygon', coordinates: [[sq(5, 5, 1)], [sq(0, 0, 2)]] }), true);
});

test('gBox und gPoint: auch leer und GeometryCollection', () => {
  assert.deepEqual(BF.gBox({ type: 'LineString', coordinates: [[1, 2], [3, 0]] }), [1, 0, 3, 2]);
  const empty = BF.gBox({ type: 'Polygon', coordinates: [] });
  assert.ok(empty[0] > empty[2], 'leere Box liegt nie im Ausschnitt');
  assert.deepEqual(BF.gBox({ type: 'GeometryCollection', geometries: [{ type: 'Point', coordinates: [1, 1] }, { type: 'Point', coordinates: [2, 3] }] }), [1, 1, 2, 3]);
  assert.deepEqual(BF.gPoint({ type: 'Point', coordinates: [1, 2] }), [1, 2]);
  assert.deepEqual(BF.gPoint({ type: 'Polygon', coordinates: [sq(0, 0, 2)] }), [1, 1]);
  assert.deepEqual(BF.gPoint({ type: 'GeometryCollection', geometries: [{ type: 'Point', coordinates: [] }, { type: 'Point', coordinates: [5, 6] }] }), [5, 6]);
  assert.equal(BF.gPoint({ type: 'Polygon', coordinates: [] }), null);
  assert.equal(BF.gPoint(null), null);
  // U-Form: Mitte der Box liegt außerhalb, dann der erste Punkt
  const u = { type: 'Polygon', coordinates: [[[0, 0], [3, 0], [3, 3], [2, 3], [2, 1], [1, 1], [1, 3], [0, 3], [0, 0]]] };
  assert.deepEqual(BF.gPoint(u), [0, 0]);
});

test('merc: Web-Mercator', () => {
  const m = BF.merc(0, 0);
  assert.ok(Math.abs(m[0]) < 1e-6 && Math.abs(m[1]) < 1e-6);
  assert.ok(Math.abs(BF.merc(180, 0)[0] - 20037508.34) < 1e-3);
});

test('zahl: deutsche Schreibweise mit Tausenderpunkt und Komma', () => {
  assert.equal(BF.zahl('300'), 300);
  assert.equal(BF.zahl('50.000'), 50000);
  assert.equal(BF.zahl('1.250.000'), 1250000);
  assert.equal(BF.zahl(' 2 000 '), 2000);
  assert.equal(BF.zahl('1.500,5'), 1500.5);
  assert.equal(BF.zahl('0.5'), 0.5);
  assert.equal(BF.zahl('0,5'), 0.5);
});

test('zahl: leer ist null, Unlesbares ist NaN', () => {
  assert.equal(BF.zahl(''), null);
  assert.equal(BF.zahl('   '), null);
  for (const s of ['abc', '50.00.0', '-5', '1,2,3', '300 m']) assert.ok(Number.isNaN(BF.zahl(s)), s);
});

test('candPass: Abstandsfilter lassen nur Treffer im Umkreis durch', () => {
  const nah = { rail: { d: 500 }, bus: { d: 80 }, wald: 0 }, fern = { rail: false, bus: false, wald: false };
  assert.equal(BF.candPass(fern, {}), true);
  assert.equal(BF.candPass(nah, { rail: 2000, bus: 100, wald: 50 }), true);
  assert.equal(BF.candPass(fern, { rail: 2000 }), false);
  assert.equal(BF.candPass(fern, { bus: 100 }), false);
  assert.equal(BF.candPass(fern, { wald: 50 }), false);
});

test('ivText: Ausfall des Vorjahrs steht dabei und wird nicht zu einem glatten Nein', () => {
  assert.equal(BF.ivText({ now: true, prev: null }, '2026', '2025'), 'ja (2026)');
  assert.equal(BF.ivText({ now: false, prev: true }, '2026', '2025'), 'nein, 2025 noch gemeldet');
  assert.equal(BF.ivText({ now: false, prev: false }, '2026', '2025'), 'nein');
  assert.equal(BF.ivText({ now: false, prev: null }, '2026', '2025'), 'nein (Vorjahr 2025 nicht abrufbar)');
  assert.equal(BF.ivText({ now: false, prev: null }, '2015', ''), 'nein');
});

// Speicher wie localStorage; full: Schreiben schlägt fehl (voll oder gesperrt)
const fakeStorage = (full) => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { if (full) throw new Error('voll'); m.set(k, v); } };
};

test('listStore: zwei Tabs verlieren keine Einträge', () => {
  const st = fakeStorage(), a = BF.listStore(st, 'x'), b = BF.listStore(st, 'x');
  a.read(); b.read();
  a.write(a.read().concat({ gnr: '1' }));
  b.write(b.read().concat({ gnr: '2' }));
  assert.deepEqual(a.read(), [{ gnr: '1' }, { gnr: '2' }]);
});

test('listStore: scheitert das Speichern, bleibt die Liste im Tab erhalten', () => {
  for (const st of [fakeStorage(true), null]) {
    const s = BF.listStore(st, 'x');
    assert.equal(s.write([{ gnr: '1' }]), false);
    assert.deepEqual(s.read(), [{ gnr: '1' }]);
  }
});

test('listStore: unlesbarer Inhalt ergibt nur brauchbare Einträge', () => {
  const st = fakeStorage(), s = BF.listStore(st, 'x');
  for (const [raw, want] of [['{kaputt', []], ['{"a":1}', []], ['[null,{"gnr":"1"},7]', [{ gnr: '1' }]]]) {
    st.setItem('x', raw);
    assert.deepEqual(s.read(), want);
  }
});

test('merkKey: Grundstück über KG und Nummer, sonst über die Stelle', () => {
  assert.equal(BF.merkKey({ gnr: '12/3', kgnr: '06001', lat: 48, lng: 16 }), BF.merkKey({ gnr: '12/3', kgnr: '06001', lat: 1, lng: 2 }));
  assert.notEqual(BF.merkKey({ gnr: '1', kgnr: '06001' }), BF.merkKey({ gnr: '1', kgnr: '06002' }));
  assert.notEqual(BF.merkKey({ lat: 48, lng: 16 }), BF.merkKey({ lat: 48, lng: 17 }));
});

test('listPatch und listDrop ändern genau einen Eintrag und nicht die Eingabe', () => {
  const key = (o) => o.id, list = Object.freeze([Object.freeze({ id: 'a', note: '' }), Object.freeze({ id: 'b', note: '' }), Object.freeze({ id: 'b', note: 'zweiter' })]);
  assert.deepEqual(BF.listPatch(list, key, 'b', { note: 'neu' }).map((o) => o.note), ['', 'neu', 'zweiter']);
  assert.deepEqual(BF.listDrop(list, key, 'b').map((o) => o.note), ['', 'zweiter']);
  assert.deepEqual(BF.listDrop(list, key, 'fehlt'), list);
});

test('candLimits: Eingaben prüfen statt still kappen oder übergehen', () => {
  assert.deepEqual(BF.candLimits({ area: '50.000', rail: '', bus: '600', wald: '0' }), { area: 50000, rail: null, bus: 600, wald: null });
  assert.match(BF.candLimits({ area: '300', rail: '', bus: '9000', wald: '' }).error, /Bus.*3\.000 m/);
  assert.match(BF.candLimits({ area: '300', rail: '15.001', bus: '', wald: '' }).error, /Bahnhof.*15\.000 m/);
  assert.match(BF.candLimits({ area: 'viel', rail: '', bus: '', wald: '' }).error, /Mindestfläche.*keine Zahl/);
});

test('tag: Datum in Ortszeit, auch kurz nach Mitternacht', () => {
  assert.equal(BF.tag(new Date(2026, 0, 5, 0, 10)), '2026-01-05');
  assert.equal(BF.tag(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
});

// Klimadaten für ganze Jahre; wert(tag) liefert die Werte eines Tages
const klima = (y0, y1, wert) => {
  const d = { time: [], shortwave_radiation_sum: [], precipitation_sum: [], temperature_2m_min: [], temperature_2m_mean: [] };
  for (let t = Date.UTC(y0, 0, 1); t <= Date.UTC(y1, 11, 31); t += 864e5) {
    const tag = new Date(t).toISOString().slice(0, 10), w = wert(tag);
    d.time.push(tag); d.shortwave_radiation_sum.push(w[0]); d.precipitation_sum.push(w[1]); d.temperature_2m_min.push(w[2]); d.temperature_2m_mean.push(w[3]);
  }
  return d;
};

test('klimaMittel: Mittelwerte je Jahr, letzter Frost und Sommerfrost', () => {
  const frost = ['2023-04-20', '2024-05-10', '2024-06-20', '2024-12-01'];
  const m = BF.klimaMittel(klima(2023, 2024, (t) => [3.6, 2, frost.includes(t) ? -1 : 5, 10]), 2023, 2024);
  assert.equal(Math.round(m.kwh * 10) / 10, 365.5);
  assert.equal(m.mm, 731);
  assert.equal(m.temp, 10);
  assert.equal(m.frost, 2);
  assert.equal(m.lastMax, '06-20');
  assert.equal(m.summer, 1);
});

test('klimaMittel: fehlende Tage oder Werte ergeben keinen Mittelwert', () => {
  const ganz = () => [3.6, 2, 5, 10];
  assert.throws(() => BF.klimaMittel(klima(2023, 2024, (t) => (t < '2024' ? ganz() : [null, null, null, null])), 2023, 2024), /unvollständig/);
  assert.throws(() => BF.klimaMittel(klima(2023, 2023, ganz), 2023, 2024), /unvollständig/);
  const ohne = klima(2023, 2023, ganz); delete ohne.precipitation_sum;
  assert.throws(() => BF.klimaMittel(ohne, 2023, 2023), /unvollständig/);
  assert.throws(() => BF.klimaMittel(null, 2023, 2023), /unvollständig/);
});

test('klimaEndjahr: Anfang Jänner fehlen die letzten Dezembertage noch', () => {
  assert.equal(BF.klimaEndjahr(new Date(2027, 0, 3)), 2025);
  assert.equal(BF.klimaEndjahr(new Date(2027, 0, 20)), 2026);
  assert.equal(BF.klimaEndjahr(new Date(2026, 11, 25)), 2025);
});

test('bauStand: ohne Beginn gilt eine Baustelle nicht als laufend', () => {
  const heute = '2026-12-25';
  assert.equal(BF.bauStand('2027-01-10', '2027-02-01', heute), 'bald');
  assert.equal(BF.bauStand('2026-01-10', '2026-02-01', heute), 'vorbei');
  assert.equal(BF.bauStand('', '2026-02-01', heute), 'vorbei');
  assert.equal(BF.bauStand('2026-01-10', '2027-02-01', heute), 'läuft');
  assert.equal(BF.bauStand('2026-01-10', '', heute), 'läuft');
  assert.equal(BF.bauStand('', '', heute), 'offen');
  assert.equal(BF.bauStand('', '2027-02-01', heute), 'offen');
});

test('nachtrag: füllt nur leere Felder', () => {
  const f = ['adresse', 'adresseNah', 'widmung'];
  assert.deepEqual(BF.nachtrag({ adresse: '', adresseNah: false }, { adresse: 'Weg 1', adresseNah: true, widmung: '' }, f), { adresse: 'Weg 1', adresseNah: true });
  assert.equal(BF.nachtrag({ adresse: 'Weg 1' }, { adresse: 'Weg 2' }, f), null);
});

test('wmsMap: Kachel-Platzhalter und feste Ausschnitte', () => {
  assert.equal(BF.wmsMap('https://x/wms', 'A b', 512, 512, '{bbox-epsg-3857}'),
    'https://x/wms?service=WMS&version=1.3.0&request=GetMap&layers=A%20b&styles=&format=image%2Fpng&transparent=true&crs=EPSG%3A3857&width=512&height=512&bbox={bbox-epsg-3857}');
  assert.ok(BF.wmsMap('https://x/wms', 'A', 8, 8, [1, 2, 3, 4]).endsWith('&width=8&height=8&bbox=1,2,3,4'));
});

// Künstliche Vektorkacheln wie beim BEV: jede Fläche am Kachelrand mit etwas Überstand abgeschnitten
const Z = 16, EXTENT = 4096, UEBERSTAND = 20;
const kachelLoader = (ring, kaputt = []) => async (z, x, y) => {
  if (kaputt.includes(x + '/' + y)) throw new Error('503');
  const b = BF.tileBox(x, y, z), rand = UEBERSTAND / EXTENT, w = b[2] - b[0], h = b[3] - b[1];
  const cut = BF.cutRing(ring, [b[0] - rand * w, b[1] - rand * h, b[2] + rand * w, b[3] + rand * h]);
  if (!cut) return { layers: {} };
  const px = cut.map((p) => (p[0] - b[0]) / w * EXTENT), py = cut.map((p) => (b[3] - p[1]) / h * EXTENT);
  const f = { id: 7, properties: { ns: 57 }, bbox: () => [Math.min(...px), Math.min(...py), Math.max(...px), Math.max(...py)], toGeoJSON: () => ({ geometry: { type: 'Polygon', coordinates: [cut] } }) };
  return { layers: { nfl: { length: 1, extent: EXTENT, feature: () => f } } };
};
const ganzeFlaeche = (ring, load, x, y) => BF.wholeFlaechen({ z: Z, load, layer: 'nfl', key: (f) => f.id, tiles: [[x, y]], max: 40 });

test('wholeFlaechen: Fläche über vier Kacheln wird genau einmal gezählt', async () => {
  const x = BF.lon2x(16.6, Z), y = BF.lat2y(48.3, Z), b = BF.tileBox(x, y, Z), d = 0.001;
  const ring = [[b[2] - d, b[1] - d], [b[2] + d, b[1] - d], [b[2] + d, b[1] + d], [b[2] - d, b[1] + d], [b[2] - d, b[1] - d]];
  const soll = BF.areaCentroid({ type: 'Polygon', coordinates: [ring] }).area;
  const g = (await ganzeFlaeche(ring, kachelLoader(ring), x, y))[7];
  assert.ok(!g.open);
  assert.ok(Math.abs(g.area - soll) / soll < 1e-4, g.area + ' statt ' + soll);
  assert.ok(Math.abs(g.c[0] - b[2]) < 1e-6 && Math.abs(g.c[1] - b[1]) < 1e-6);
});

test('wholeFlaechen: fehlt eine Nachbarkachel, gilt die Fläche als unvollständig', async () => {
  const x = BF.lon2x(16.6, Z), y = BF.lat2y(48.3, Z), b = BF.tileBox(x, y, Z), d = 0.001, m = (b[1] + b[3]) / 2;
  const ring = [[b[2] - d, m - d], [b[2] + d, m - d], [b[2] + d, m + d], [b[2] - d, m + d], [b[2] - d, m - d]];
  assert.equal((await ganzeFlaeche(ring, kachelLoader(ring, [(x + 1) + '/' + y]), x, y))[7].open, true);
  await assert.rejects(ganzeFlaeche(ring, kachelLoader(ring, [x + '/' + y]), x, y), /keine Kachel/);
});

test('nurWien: nur wenn jede Gemeinde im Ausschnitt Wien ist', () => {
  assert.equal(BF.nurWien([]), null);
  assert.equal(BF.nurWien(['90001', 90001]), true);
  assert.equal(BF.nurWien(['90001', '30808']), false);
  assert.equal(BF.nurWien([undefined]), false);
});

test('weiterSprung: weit weg oder viele Zoomstufen', () => {
  assert.equal(BF.weiterSprung(500, 1, 1000), false);
  assert.equal(BF.weiterSprung(2001, 0, 1000), true);
  assert.equal(BF.weiterSprung(0, 5, 1000), true);
});

test('ringKacheln: ein Kranz um den Ausschnitt, ohne den Ausschnitt selbst', () => {
  const z = 17, x = BF.lon2x(16.4, z), y = BF.lat2y(48.3, z), b = BF.tileBox(x, y, z), m = 1e-6;
  const ring = BF.ringKacheln([b[0] + m, b[1] + m, b[2] - m, b[3] - m], z);
  assert.equal(ring.length, 8);
  assert.ok(!ring.some((t) => t[0] === x && t[1] === y));
  assert.ok(ring.every((t) => Math.abs(t[0] - x) <= 1 && Math.abs(t[1] - y) <= 1));
});

test('kartenMeldung: Laden vor Ausfall, jeder Name einmal', () => {
  assert.equal(BF.kartenMeldung([], []), '');
  assert.equal(BF.kartenMeldung(['Öffis', 'Öffis', 'Boden'], ['Wald']), 'Lädt: Öffis, Boden …');
  assert.equal(BF.kartenMeldung([], ['Öffis']), 'Nicht vollständig geladen: Öffis');
});
