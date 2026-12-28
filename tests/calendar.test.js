const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');

const calendar = readFileSync(join(__dirname, '..', 'calendar.js'), 'utf8');

function mountCalendar(readProjectJson) {
  const elements = {};
  const document = {
    readyState: 'complete',
    getElementById(id) {
      return elements[id] ??= {
        addEventListener(type, handler) { this[type] = handler; },
        close() { this.open = false; },
      };
    },
  };
  runInNewContext(calendar, { document, readProjectJson });
  return elements;
}

test('日历在慢请求和切换月份时保留加载提示，请求完成后才显示空月份', async () => {
  let resolve;
  let requests = 0;
  const els = mountCalendar(() => {
    requests++;
    return new Promise(done => { resolve = done; });
  });
  const opening = els.calendarToggleBtn.click();
  assert.equal(els.calendarModal.open, true);
  assert.match(els.calendarEventList.innerHTML, /正在加载/);
  els.calendarNextBtn.click();
  const title = els.calendarTitle.textContent;
  assert.match(els.calendarEventList.innerHTML, /正在加载/);
  resolve({ events: [] });
  await opening;
  assert.equal(els.calendarTitle.textContent, title);
  assert.match(els.calendarEventList.innerHTML, /本月暂无活动/);
  els.calendarModalClose.click();
  await els.calendarToggleBtn.click();
  assert.equal(requests, 1);
});

test('网络或格式错误不会被误报为无活动，重新打开日历会重试', async () => {
  let requests = 0;
  const els = mountCalendar(async () => {
    requests++;
    if (requests === 1) throw new Error('offline');
    if (requests === 2) return {};
    return { events: [] };
  });
  for (let i = 0; i < 2; i++) {
    await els.calendarToggleBtn.click();
    assert.match(els.calendarEventList.innerHTML, /加载失败/);
    els.calendarModalClose.click();
  }
  await els.calendarToggleBtn.click();
  assert.equal(requests, 3);
  assert.match(els.calendarEventList.innerHTML, /本月暂无活动/);
});
