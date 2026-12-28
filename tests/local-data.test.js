const test = require('node:test');
const assert = require('node:assert/strict');
const { districts } = require('../map-data.js');
require('../local-data.js');
require('../local-groups.js');

test('直接打开页面的备用包与所有城市分包、群聊和活动数据一致', () => {
  const keys = ['bandori.json', 'bandori_polymerization.json', 'bandori_events.json',
    ...Object.keys(districts).map(id => `districts/${id}.json`)];
  assert.deepEqual(Object.keys(globalThis.BandoriLocalGroups), keys.slice(0, 3));
  const bundle = { ...globalThis.BandoriLocalData, ...globalThis.BandoriLocalGroups };
  assert.deepEqual(Object.keys(bundle).sort(), keys.sort());
  for (const key of keys) {
    assert.deepEqual(bundle[key](), require('../' + key), `${key} 已变更，请运行 python tools/build_local_data.py`);
  }
});
