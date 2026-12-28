const test = require('node:test');
const assert = require('node:assert/strict');
const { intersects, layoutCityMarkers, hitCityMarker, districtsVisible, paintCityFrame } = require('../city-renderer.js');
const { provinces, cities, districts } = require('../map-data.js');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

test('所有省级区域的选中线均覆盖共享省界，且保留海南插图裁剪', () => {
  const sandbox = { Path2D: class { constructor(d) { this.d = d; } } };
  runInNewContext(readFileSync(require.resolve('../city-renderer.js'), 'utf8'), sandbox);
  const strokes = [];
  let clipped = false;
  const ctx = {
    canvas: { width: 960, height: 700 },
    resetTransform() {}, clearRect() {}, setTransform() {}, beginPath() {}, fillText() {},
    save() {}, rect() {}, clip() { clipped = true; }, restore() { clipped = false; },
    stroke(path) {
      if (path) strokes.push({ d: path.d, color: this.strokeStyle, clipped });
    }
  };
  const model = {
    regions: [], markers: [], borders: provinces, districts: new Map(), w: 960, h: 700
  };
  for (const province of provinces) {
    strokes.length = 0;
    sandbox.paintCityFrame(ctx, model, {
      transform: { x: 0, y: 0, k: 1 }, colors: { border: 'base', primary: 'highlight' },
      selectedId: province.id, level: 2
    });
    assert.equal(strokes.length, provinces.length);
    assert.ok(strokes.slice(0, -1).every(s => s.color === 'base'));
    assert.deepEqual(strokes.at(-1), {
      d: province.d, color: 'highlight', clipped: province.id === 'han'
    }, province.name);
    assert.equal(clipped, false);
  }
});

test('区县分包、区划名称、外接范围和标注一一对应', () => {
  const ids = new Set([...provinces, ...cities].map(r => r.id));
  assert.equal(Object.keys(districts.cq).length, 38);
  for (const [parent, directory] of Object.entries(districts)) {
    assert.ok(ids.has(parent));
    const file = require(`../districts/${parent}.json`);
    assert.deepEqual(Object.fromEntries(file.map(d => [d.id, d.name])), directory);
    for (const d of file) {
      assert.ok(!ids.has(d.id), d.id);
      ids.add(d.id);
      assert.match(d.d, /^M[\d., MZ]+Z$/);
      assert.ok(intersects(d, d.x, d.y, d.x, d.y), d.name);
    }
  }
});

test('重庆在市级就分区，其他城市的区县仅在更高倍率显示和响应点击', () => {
  const cq = { parentId: 'cq', name: '渝中区', id: '500103', count: 3, x: 10, y: 10 };
  const gz = { parentId: '440100', name: '越秀区', id: '440104', count: 1, x: 30, y: 10 };
  const layout = level => layoutCityMarkers([cq, gz], { k: 4, x: 0, y: 0 }, 150, 150, level);
  assert.equal(districtsVisible('cq', 0), false);
  assert.equal(hitCityMarker(layout(1), 40, 40).id, cq.id);
  assert.equal(hitCityMarker(layout(1), 120, 40), undefined);
  assert.equal(hitCityMarker(layout(2), 120, 40).id, gz.id);
  assert.equal(hitCityMarker(layout(2), 40, 40).id, cq.id);
});

test('预计算范围包含所有省市边界点，可排除视口外的区域', () => {
  for (const region of [...provinces, ...cities]) {
    const [left, top, right, bottom] = region.bounds;
    assert.ok(left < right && top < bottom, region.name);
    assert.ok(!intersects(region, right + 1, top, right + 2, bottom));
    for (const [, x, y] of region.d.matchAll(/([\d.]+),([\d.]+)/g)) {
      assert.ok(intersects(region, +x, +y, +x, +y), region.name);
    }
  }
});

test('群数优先占位，冲突时地名移到上方，只命中实际显示的标注', () => {
  const a = { id: 'a', name: '甲地', x: 15, y: 15, count: 8 };
  const b = { id: 'b', name: '乙地', x: 15, y: 24, count: 4 };
  const hidden = { id: 'c', name: '丙地', x: 17, y: 15, count: 2 };
  const outside = { id: 'd', name: '丁地', x: 200, y: 15, count: 1 };
  const layout = layoutCityMarkers([a, b, hidden, outside], { k: 3, x: 15, y: 5 }, 150, 150);
  assert.deepEqual(layout.visible.map(m => m.marker.id), ['a', 'b']);
  assert.deepEqual(hitCityMarker(layout, 60, 50), { id: 'a', badge: a });
  assert.deepEqual(hitCityMarker(layout, 60, 29), { id: 'a' });
  assert.deepEqual(hitCityMarker(layout, 60, 71), { id: 'b', badge: b });
  assert.equal(hitCityMarker(layout, 80, 50), undefined);
});

test('放大后分开相邻标注，无群城市可点地名，大群数徽标不会遮挡地名', () => {
  const a = { id: 'a', name: '甲地', x: 7, y: 5, count: 101 };
  const b = { id: 'b', name: '乙地', x: 10, y: 5, count: 0 };
  const layoutAt = k => layoutCityMarkers([a, b], { k, x: 0, y: 0 }, 160, 160);
  assert.equal(layoutAt(3).visible[1].textY, undefined);
  const layout = layoutAt(10);
  assert.deepEqual(hitCityMarker(layout, 70, 50), { id: 'a', badge: a });
  assert.deepEqual(hitCityMarker(layout, 70, 73), { id: 'a' });
  assert.deepEqual(hitCityMarker(layout, 100, 50), { id: 'b' });
});

test('交互和静止时矢量坐标与标注在整数、分数 DPR 上始终对齐', () => {
  const w = 1322, h = 1283;
  const transform = { x: -612.8, y: -488.6, k: 5.75 };
  const marker = { id: 'a', x: 213.4, y: 210.7, name: '甲地', count: 0 };
  const model = { w, h, regions: [], borders: [], markers: [marker] };
  for (const d of [0.8, 1, 1.25, 1.5, 1.75, 2, 3]) {
    for (const settled of [false, true]) {
      const matrices = [];
      const canvas = { width: Math.round(w * d), height: Math.round(h * d) };
      const ctx = {
        canvas, setTransform(...args) { matrices.push(args); }, resetTransform() {},
        clearRect() {}, strokeText() {}, fillText() {}
      };
      const layout = paintCityFrame(ctx, model, { transform, colors: {}, level: 1, settled });
      const [[kx, , , ky, tx, ty], [dx, , , dy]] = matrices;
      const x = (marker.x * kx + tx) / dx;
      const y = (marker.y * ky + ty) / dy;
      assert.ok(Math.abs(x - layout.visible[0].x) < 1e-9);
      assert.ok(Math.abs(y - layout.visible[0].textY) < 1e-9);
      assert.equal(hitCityMarker(layout, x, y).id, marker.id);
      assert.equal(dx, canvas.width / w);
      assert.equal(dy, canvas.height / h);
    }
  }
});
