const test = require('node:test');
const assert = require('node:assert/strict');
const { intersects, layoutCityMarkers, hitCityMarker } = require('../city-renderer.js');
const { provinces, cities } = require('../map-data.js');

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
  const layout = layoutCityMarkers([a, b, hidden, outside], { k: 3, x: -10, y: -20 }, 25, 150, 150);
  assert.deepEqual(layout.visible.map(m => m.marker.id), ['a', 'b']);
  assert.deepEqual(hitCityMarker(layout, 60, 50), { id: 'a', badge: a });
  assert.deepEqual(hitCityMarker(layout, 60, 29), { id: 'a' });
  assert.deepEqual(hitCityMarker(layout, 60, 71), { id: 'b', badge: b });
  assert.equal(hitCityMarker(layout, 80, 50), undefined);
});

test('放大后分开相邻标注，无群城市可点地名，大群数徽标不会遮挡地名', () => {
  const a = { id: 'a', name: '甲地', x: 7, y: 5, count: 101 };
  const b = { id: 'b', name: '乙地', x: 10, y: 5, count: 0 };
  const layoutAt = k => layoutCityMarkers([a, b], { k, x: 0, y: 0 }, 0, 160, 160);
  assert.equal(layoutAt(3).visible[1].textY, undefined);
  const layout = layoutAt(10);
  assert.deepEqual(hitCityMarker(layout, 70, 50), { id: 'a', badge: a });
  assert.deepEqual(hitCityMarker(layout, 70, 73), { id: 'a' });
  assert.deepEqual(hitCityMarker(layout, 100, 50), { id: 'b' });
});
