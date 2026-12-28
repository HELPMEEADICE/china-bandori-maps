const test = require('node:test');
const assert = require('node:assert/strict');
const { mergeGroups, resolveGroupRequests } = require('../group-data.js');

test('主数据按认证时间去重，同号作者记录不覆盖主数据，无群号的记录各自保留', () => {
  const newer = { info: '101', created_at: '2025-01-01' };
  const older = { info: ' 101 ', created_at: '2024-01-01' };
  const extra = { info: '102' };
  assert.deepEqual(mergeGroups([newer, older, {}], [older, extra, extra, {}]), [newer, {}, extra, {}]);
});

const api = [{ name: '在线' }];
const snapshot = [{ name: '快照' }];
const extra = [{ name: '作者' }];
function start(preview) {
  const updates = [];
  const resolvers = {};
  const requests = {};
  for (const key of ['api', 'snapshot', 'extra']) {
    requests[key] = new Promise(resolve => { resolvers[key] = resolve; });
  }
  const complete = resolveGroupRequests(requests, (rows, source) => updates.push([rows, source]), preview);
  return { ...resolvers, updates, complete };
}

test('慢接口不阻塞本地群数，返回后仅用在线数据和作者数据重算一次', async () => {
  const task = start();
  task.extra(extra);
  task.snapshot(snapshot);
  await Promise.resolve();
  assert.deepEqual(task.updates, [[[...snapshot, ...extra], '本地快照 + 作者收集']]);
  task.api(api);
  await task.complete;
  assert.deepEqual(task.updates[1], [[...api, ...extra], '在线 API + 作者收集']);
});

test('本地请求慢或手动刷新时，不用快照覆盖在线结果', async () => {
  for (const preview of [true, false]) {
    const task = start(preview);
    task.extra([]);
    if (preview) task.api(api);
    task.snapshot(snapshot);
    if (!preview) task.api(api);
    await task.complete;
    assert.deepEqual(task.updates, [[api, '在线 API']]);
  }
});

test('接口超时或空数据保留本地结果，全部失败也能结束加载', async () => {
  for (const rows of [snapshot, []]) {
    const task = start();
    task.snapshot(rows);
    task.extra([]);
    task.api([]);
    await task.complete;
    assert.deepEqual(task.updates, [[rows, rows.length ? '本地快照' : '']]);
  }
});
