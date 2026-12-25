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
