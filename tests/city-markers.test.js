const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const { layoutCityMarkers, hitCityMarker } = require('../city-renderer.js');

test('跨行碰撞保留优先级，恰好相接的徽标可同时点击', () => {
  for (const edge of [-32, 0, 32, 96]) {
    const markers = [
      { id: 'a', name: '甲', x: 20, y: -0.25, count: 8 },
      { id: 'b', name: '乙', x: 20, y: 0.25, count: 3 },
      { id: 'c', name: '丙', x: 20, y: 5.75, count: 1 }
    ];
    const layout = layoutCityMarkers(markers, { k: 4, x: 0, y: edge }, 0, 160, 160, 1);
    assert.deepEqual(layout.visible.map(m => m.marker.id), ['a', 'c']);
    assert.equal(hitCityMarker(layout, 80, edge - 1).badge.id, 'a');
    assert.equal(hitCityMarker(layout, 80, edge + 23).badge.id, 'c');
    // 下方被丙占用，甲的地名应当出现在上方。
    assert.deepEqual(hitCityMarker(layout, 80, edge - 22), { id: 'a' });
  }
});

test('连续绘制的边界转角一致，隐藏的地名不留下引线或命中数据', () => {
  const sandbox = { Path2D: class {} };
  runInNewContext(readFileSync(require.resolve('../city-renderer.js'), 'utf8'), sandbox);
  const joins = [];
  const ctx = {
    canvas: { width: 160, height: 160 },
    resetTransform() {}, clearRect() {}, setTransform() {},
    fill() {}, strokeText() {}, fillText() {},
    stroke() { joins.push(this.lineJoin); },
    beginPath() { assert.fail('隐藏的地名不应绘制引线'); }
  };
  const model = {
    regions: [{ id: 'a', bounds: [0, 0, 40, 40], d: 'M0,0 40,0 40,40Z' }],
    districts: new Map(), borders: [], pad: 0, w: 160, h: 160, density: 1,
    markers: [
      { id: 'a', name: '甲地', x: 20, y: 20, count: 0 },
      { id: 'hk', name: '香港', x: 21, y: 20, count: 0, dx: 6, dy: 4 }
    ]
  };
  const frame = { transform: { k: 4, x: 0, y: 0 }, colors: {}, level: 1 };
  for (let i = 0; i < 2; i++) {
    const layout = sandbox.paintCityFrame(ctx, model, frame);
    assert.equal(layout.visible.length, 1);
    assert.deepEqual(hitCityMarker(layout, 80, 80), { id: 'a' });
  }
  assert.equal(joins.length, 2);
  assert.equal(joins[0], joins[1]);
});
