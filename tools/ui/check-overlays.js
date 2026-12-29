// 使用本地快照与浏览器请求拦截，独立复现窄屏气泡和慢速加载时的日历交互。
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' });
const errors = [];

async function openPage(hold) {
  const page = await browser.newPage({ viewport: { width: 320, height: 568 } });
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route(/^https?:/, route => route.abort());
  let release;
  if (hold) {
    const gate = new Promise(resolve => { release = resolve; });
    await page.route(hold, async route => {
      await gate;
      await route.continue();
    });
  }
  await page.goto(new URL('../../index.html', import.meta.url).href, { waitUntil: 'commit' });
  await page.waitForSelector('.count-badge');
  return { page, release };
}

async function checkBubble() {
  const { page } = await openPage();
  await page.locator('.count-badge[aria-label^="西藏"]').click();
  const bubble = page.locator('#badgeBubble.open');
  await bubble.waitFor();
  await bubble.evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
  await page.locator('.count-badge[aria-label^="黑龙江"]').click();
  await page.waitForFunction(() => {
    const el = document.getElementById('badgeBubble');
    return el.querySelector('.map-bubble-title')?.textContent.includes('黑龙江') &&
      !el.style.width && !el.getAnimations().length;
  });
  const { x, y, width, height } = await bubble.boundingBox();
  const viewport = page.viewportSize();
  assert.ok(x >= 0 && y >= 0 && x + width <= viewport.width && y + height <= viewport.height,
    '变大的气泡应留在可见范围内');
  const unnecessary = await bubble.locator('.bubble-name.marquee').evaluateAll(names =>
    names.filter(el => el.scrollWidth - parseFloat(getComputedStyle(el).paddingLeft) <= el.parentElement.clientWidth)
      .map(el => el.textContent));
  assert.deepEqual(unnecessary, [], '能完整显示的短群名不应滚动');
  await bubble.locator('.bubble-details').click();
  assert.match(await page.locator('#selectedTitle').textContent(), /黑龙江/);
  await page.close();
}

async function checkCalendar(hold, closeButton) {
  const { page, release } = await openPage(hold);
  const toggle = page.locator('#calendarToggleBtn');
  const modal = page.locator('#calendarModal');
  await toggle.click();
  if (hold.includes('calendar.js')) await page.waitForSelector('#calendarModal[open] .calendar-empty');
  else await page.waitForFunction(() => document.getElementById('calendarModal').open);
  if (closeButton) await page.locator('#calendarModalClose').click();
  else await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('calendarModal').open);
  release();
  await page.waitForFunction(() => customElements.get('md-dialog') && typeof window.openBandoriCalendar === 'function');
  assert.equal(await modal.evaluate(el => el.open), false, '脚本加载完成后不应重新弹出已关闭的日历');
  await toggle.click();
  await page.waitForSelector('#calendarModal[open] .calendar-cell[data-date]');
  await page.locator('#calendarModalClose').click();
  await modal.waitFor({ state: 'hidden' });
  await page.close();
}

try {
  await checkBubble();
  await checkCalendar('**/calendar.js*', true);
  await checkCalendar('**/calendar.js*', false);
  await checkCalendar('**/vendor/map-ui.min.js*', false);
  assert.deepEqual(errors, []);
  console.log('通过窄屏气泡切换、详情按钮与慢速日历关闭和重开测试。');
} finally {
  await browser.close();
}
