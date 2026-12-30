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

async function checkPreUpgradeDialogsAndRefresh() {
  const { page, release } = await openPage('**/vendor/map-ui.min.js*');
  // 反馈弹窗在组件未升级时应可被关闭按钮和 Esc 撤销。
  await page.evaluate(() => document.getElementById('feedbackModalBtn').click());
  assert.equal(await page.evaluate(() => document.getElementById('feedbackModal').open), true);
  await page.evaluate(() => document.getElementById('feedbackModalClose').click());
  assert.equal(await page.evaluate(() => document.getElementById('feedbackModal').open), false, '未升级时关闭按钮应能关闭反馈弹窗');
  await page.evaluate(() => document.getElementById('feedbackModalBtn').click());
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.getElementById('feedbackModal').open), false, '未升级时 Esc 应能关闭反馈弹窗');

  // calendar.js 先于 map-ui.min.js 加载完成后，关闭按钮也必须生效。
  await page.locator('#calendarToggleBtn').click();
  await page.waitForFunction(() => typeof window.openBandoriCalendar === 'function');
  await page.evaluate(() => document.getElementById('calendarModalClose').click());
  assert.equal(await page.evaluate(() => document.getElementById('calendarModal').open), false, '日历先于组件库就绪时关闭按钮应能关闭日历');

  release();
  await page.waitForFunction(() => customElements.get('md-dialog') && customElements.get('md-filled-button'));
  assert.equal(await page.evaluate(() => document.getElementById('feedbackModal').open), false);
  assert.equal(await page.evaluate(() => document.getElementById('calendarModal').open), false);

  // 右键刷新按钮点击内部文字时，不应被捕获阶段隐藏，应先显示刷新中再关闭。
  await page.locator('#map').click({ button: 'right', position: { x: 160, y: 120 } });
  await page.waitForSelector('#refreshApiBtn.show');
  const stayedVisible = await page.evaluate(() => {
    const btn = document.getElementById('refreshApiBtn');
    const orig = window.reloadBandoriData;
    let releaseReload;
    window.reloadBandoriData = () => new Promise(r => { releaseReload = r; });
    btn.querySelector('.btn-label').click();
    const visible = btn.classList.contains('show') && btn.querySelector('.btn-label').textContent.includes('刷新中');
    releaseReload?.();
    window.reloadBandoriData = orig;
    return visible;
  });
  assert.equal(stayedVisible, true, '点击刷新按钮文字时应保持可见并显示刷新中');
  await page.close();
}

try {
  await checkBubble();
  await checkCalendar('**/calendar.js*', true);
  await checkCalendar('**/calendar.js*', false);
  await checkCalendar('**/vendor/map-ui.min.js*', false);
  await checkPreUpgradeDialogsAndRefresh();
  assert.deepEqual(errors, []);
  console.log('通过窄屏气泡切换、详情按钮、慢速弹窗关闭与刷新按钮测试。');
} finally {
  await browser.close();
}
