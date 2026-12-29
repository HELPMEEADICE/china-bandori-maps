// 使用本机 Chrome，所有页面请求均从仓库或测试数据返回。
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = new URL('../../', import.meta.url);
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' });
const errors = [];
const checkPage = page => {
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => errors.push(error.message));
};

async function checkBadges(page) {
  await page.waitForSelector('.count-badge');
  const blocked = await page.locator('.count-badge').evaluateAll(badges => {
    return badges.filter(badge => {
      const { x, y, width, height } = badge.getBoundingClientRect();
      return document.elementFromPoint(x + width / 2, y + height / 2)?.closest('.count-badge') !== badge;
    }).map(badge => badge.getAttribute('aria-label'));
  });
  assert.deepEqual(blocked, [], '不能遮挡省级徽标');
}

async function checkZoomButtons(page) {
  const ratio = () => page.evaluate(() => {
    const { viewport, baseScale } = State.mapViewState;
    return d3.zoomTransform(viewport.node()).k / baseScale;
  });
  const settled = () => page.waitForSelector('#mapViewport:not(.interacting)');
  await page.evaluate(() => {
    for (let i = 0; i < 4; i++) document.getElementById('zoomInBtn').click();
  });
  await settled();
  assert.ok(Math.abs(await ratio() - 1.35 ** 4) < 1e-6, '放大连点不能丢失档位');
  await page.waitForSelector('#mapViewport.city-mode');
  await page.evaluate(() => {
    const node = document.getElementById('mapViewport');
    const wheel = () => node.dispatchEvent(new WheelEvent('wheel', {
      clientX: 640, clientY: 400, deltaY: -80, cancelable: true
    }));
    wheel();
    document.getElementById('resetViewBtn').click();
    wheel();
  });
  await settled();
  assert.ok(await ratio() > 1.35 ** 4, '同一轮滚轮事件应能中止重置动画');
  await page.locator('#resetViewBtn').click();
  await settled();
  await page.evaluate(() => {
    document.getElementById('zoomInBtn').click();
    document.getElementById('zoomOutBtn').click();
  });
  await settled();
  assert.ok(Math.abs(await ratio() - 1) < 1e-6, '连续放大再缩小应回到原始比例');
}

// 用小色块验证分数 DPR 下的裁取坐标和失效条件，避免将相邻帧的旧高亮带到新位置。
async function checkMotionCache(page) {
  const result = await page.evaluate(() => {
    const w = 321, h = 225;
    const canvas = viewportCanvas(w, h, 'test');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const draw = createMotionCache(w, h);
    let paints = 0;
    function paint(buffer, transform, width, height, frame) {
      paints++;
      const dx = buffer.canvas.width / width, dy = buffer.canvas.height / height;
      buffer.resetTransform();
      buffer.clearRect(0, 0, buffer.canvas.width, buffer.canvas.height);
      buffer.setTransform(dx * transform.k, 0, 0, dy * transform.k, dx * transform.x, dy * transform.y);
      buffer.fillStyle = frame.selectedId ? '#ff0000' : frame.colors.fill;
      buffer.fillRect(88, 68, 4, 4);
    }
    const frame = { level: 1, colors: { fill: '#00ff00' } };
    const samples = [];
    function zoom(x, y, k) {
      frame.transform = { x, y, k };
      if (!draw(ctx, frame, paint)) throw new Error('小画布未启用边界缓存');
      const px = Math.floor((x + 90 * k) * canvas.width / w);
      const py = Math.floor((y + 70 * k) * canvas.height / h);
      const rgba = ctx.getImageData(px, py, 1, 1).data;
      samples.push([paints, ...rgba]);
    }
    zoom(0, 0, 1);
    zoom(14.6, -10.8, 1.06);
    zoom(0.3, 0.5, 0.96);
    zoom(-50, -20, 1.5);
    frame.selectedId = 'x';
    zoom(-50, -20, 1.5);
    frame.selectedId = null;
    frame.colors = { fill: '#0000ff' };
    zoom(-50, -20, 1.5);
    frame.level = 2;
    zoom(-50, -20, 1.5);
    draw.invalidate();
    zoom(-50, -20, 1.5);
    return samples;
  });
  assert.deepEqual(result, [
    [1, 0, 255, 0, 255], [1, 0, 255, 0, 255], [1, 0, 255, 0, 255], [2, 0, 255, 0, 255],
    [3, 255, 0, 0, 255], [4, 0, 0, 255, 255], [5, 0, 0, 255, 255], [6, 0, 0, 255, 255]
  ]);
}

// 用单独绘制的选中线作为参照。叠加相邻省界后，线条实心部分仍应全部保持高亮。
async function checkSelectedBorders(page) {
  const failures = await page.evaluate(() => {
    const failures = [];
    const model = { w: 512, h: 420, regions: [], markers: [], districts: new Map() };
    for (const [density, settled] of [[1, false], [1.5, true], [2, false]]) {
      const canvas = new OffscreenCanvas(model.w * density, model.h * density);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      for (const region of BandoriMap.provinces) {
        const [x0, y0, x1, y1] = region.bounds;
        const k = Math.min((model.w - 12) / (x1 - x0), (model.h - 12) / (y1 - y0));
        const frame = {
          transform: { k, x: 6 - k * x0, y: 6 - k * y0 }, settled, selectedId: region.id, level: 2,
          colors: { primary: '#ff0000', border: '#000000' }
        };
        function draw(borders) {
          paintCityFrame(ctx, { ...model, borders }, frame);
          return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        }
        const reference = draw([region]);
        const actual = draw(BandoriMap.provinces);
        let solid = 0, missing = 0;
        for (let i = 0; i < reference.length; i += 4) {
          if (reference[i] < 250 || reference[i + 3] < 245) continue;
          solid++;
          if (actual[i] < 238) missing++;
        }
        if (!solid || missing) failures.push({ province: region.name, density, solid, missing });
      }
    }
    return failures;
  });
  assert.deepEqual(failures, [], '共享边界不能覆盖选中线');
}

function nativeResolution(node) {
  const rect = node.getBoundingClientRect();
  return node.isConnected && getComputedStyle(node).transform === 'none' &&
    rect.width === innerWidth && rect.height === innerHeight &&
    node.width === Math.round(rect.width * devicePixelRatio) &&
    node.height === Math.round(rect.height * devicePixelRatio);
}

function provinceWidth(page) {
  return page.locator('.province-cache').evaluate(canvas => canvas.getContext('2d').lineWidth);
}

async function checkDesktop() {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.25, colorScheme: 'dark' });
  checkPage(page);
  let releaseApi, releaseDistrict;
  const apiGate = new Promise(resolve => { releaseApi = resolve; });
  const districtGate = new Promise(resolve => { releaseDistrict = resolve; });
  const api = JSON.parse(await readFile(new URL('bandori.json', root), 'utf8'));
  api.data.push({ name: '测试群', province: '四川', type: 'region', info: 'map-regression' });
  const paths = new Set();
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/bandori') {
      await apiGate;
      return route.fulfill({ json: api, headers: { 'Access-Control-Allow-Origin': '*' } });
    }
    if (url.origin !== 'http://map.test' || url.pathname === '/favicon.ico') return route.fulfill({ status: 204 });
    paths.add(url.pathname);
    if (url.pathname === '/districts/bj.json') await districtGate;
    const file = new URL(url.pathname.slice(1) || 'index.html', root);
    if (!file.href.startsWith(root.href)) return route.abort();
    return route.fulfill({ path: fileURLToPath(file) });
  });
  await page.goto('http://map.test/');
  await checkBadges(page);
  await checkMotionCache(page);
  for (const resource of ['/cities-data.js', '/local-data.js', '/calendar.js', '/vendor/noto-sans-sc.woff2']) {
    assert.ok(!paths.has(resource), '首屏提前加载了 ' + resource);
  }
  await page.locator('.count-badge[aria-label^="台湾"]').click();
  await page.waitForSelector('#badgeBubble.open .map-bubble-item');
  const twCopy = await page.locator('#badgeBubble .map-bubble-item').first().getAttribute('data-copy');
  assert.match(decodeURIComponent(twCopy || ''), /^https:\/\/discord\.gg\//, '气泡应提取并支持复制链接群');
  await page.waitForFunction(() => customElements.get('md-filled-tonal-button') && customElements.get('md-outlined-button') && customElements.get('md-icon-button'));
  const md3eMetrics = await page.evaluate(() => {
    const bubbleBtn = document.querySelector('#badgeBubble md-filled-tonal-button.bubble-details');
    const zoomIn = document.querySelector('#zoomInBtn');
    const zoomOut = document.querySelector('#zoomOutBtn');
    const radius = el => {
      const s = getComputedStyle(el);
      return [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomRightRadius, s.borderBottomLeftRadius];
    };
    return {
      bubbleH: bubbleBtn ? bubbleBtn.offsetHeight : 0,
      bubbleTouchH: bubbleBtn?.shadowRoot?.querySelector('.touch') ? bubbleBtn.shadowRoot.querySelector('.touch').offsetHeight : 0,
      zoomInRadii: zoomIn ? radius(zoomIn) : [],
      zoomOutRadii: zoomOut ? radius(zoomOut) : [],
    };
  });
  assert.equal(md3eMetrics.bubbleH, 32, '气泡详情按钮应为 MD3E XS 32px 高度');
  assert.ok(md3eMetrics.bubbleTouchH >= 48, '气泡详情按钮触控热区应不小于 48px');
  assert.deepEqual(md3eMetrics.zoomInRadii, ['20px', '8px', '8px', '20px'], '放大按钮应符合 MD3E 连接按钮组左侧圆角');
  assert.deepEqual(md3eMetrics.zoomOutRadii, ['8px', '20px', '20px', '8px'], '缩小按钮应符合 MD3E 连接按钮组右侧圆角');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('badgeBubble').classList.contains('open'));
  await page.locator('#overseasToggleBtn').click();
  assert.equal(await page.evaluate(() => State.selectedRegion?.name), '海外');
  assert.equal(await page.evaluate(() => document.getElementById('overseasToggleBtn').shadowRoot.querySelector('button').getAttribute('aria-pressed')), 'true');
  await page.waitForFunction(() => getComputedStyle(document.getElementById('overseasToggleBtn')).borderTopLeftRadius === '12px');
  await page.locator('#overseasToggleBtn').click();
  assert.equal(await page.evaluate(() => State.selectedRegion), null, '再次点击国外按钮应切回全国汇总');
  assert.equal(await page.evaluate(() => document.getElementById('overseasToggleBtn').shadowRoot.querySelector('button').getAttribute('aria-pressed')), 'false');
  await page.locator('#calendarToggleBtn').click();
  await page.waitForSelector('#calendarModal[open] .calendar-cell[data-date]');
  assert.equal(await page.evaluate(() => {
    const cell = document.querySelector('#calendarGrid .calendar-cell[data-date]');
    return Boolean(cell?.querySelector('md-ripple') && cell?.querySelector('md-focus-ring') && cell?.hasAttribute('aria-pressed'));
  }), true, '日历日期按钮应包含 Material 涟漪、焦点环与 aria-pressed');
  await page.locator('#calendarModalClose').click();
  await page.locator('#calendarModal').waitFor({ state: 'hidden' });
  await page.locator('#searchInput input').fill('四川');
  await page.waitForFunction(() => State.globalSearchEnabled && citySupportReady);
  releaseApi();
  await page.waitForFunction(() => State.currentDataSource.includes('在线'));
  assert.equal(await page.locator('#searchInput input').inputValue(), '四川');
  assert.equal(await page.getByText('测试群', { exact: true }).count(), 1);
  await checkSelectedBorders(page);
  await page.evaluate(() => {
    const paint = paintCityFrame;
    window.layouts = [];
    window.movingFrames = [];
    window.paintCityFrame = (ctx, model, frame) => {
      const layout = paint(ctx, model, frame);
      if (!frame.settled) {
        movingFrames.push([frame.transform.k, ctx.canvas.width, ctx.canvas.height]);
      }
      layouts.push(layout.visible.map(m => m.marker.parentId));
      return layout;
    };
  });

  const focus = (id, ratio) => page.evaluate(([id, ratio]) => {
    const { center, zoom, viewport, baseScale } = State.mapViewState;
    const { x, y } = citiesById.get(id);
    viewport.call(zoom.transform, d3.zoomIdentity.translate(...center).scale(baseScale * ratio).translate(-x, -y));
  }, [id, ratio]);
  await focus('cq', 3.5);
  await page.waitForFunction(() => layouts.at(-1)?.includes('cq'));
  await focus('bj', 22);
  await page.waitForFunction(() => State.loadingDistrictParents.has('bj') &&
    State.loadingDistrictParents.size === 1 && !districtFrame && !layouts.at(-1)?.includes('cq'));
  await page.mouse.move(750, 400);
  await page.waitForFunction(() => document.querySelector('.city-hover').getAttribute('d') === citiesById.get('bj').d);
  releaseDistrict();
  await page.waitForFunction(() => layouts.at(-1)?.includes('bj'));
  assert.match(await page.locator('#tooltip').textContent(), /密云区/, '指针静止时也应更新悬停区域');
  assert.ok(await page.evaluate(() => document.querySelector('.city-hover').getAttribute('d') ===
    State.districtData.get('bj').find(district => district.name === '密云区').d));
  const canvas = await page.locator('.city-layer').elementHandle();
  await page.evaluate(() => reloadBandoriData());
  assert.ok(await canvas.evaluate(nativeResolution));
  await page.mouse.move(640, 400);
  await page.mouse.wheel(0, -260);
  await page.waitForFunction(() => movingFrames.length > 0);
  await page.mouse.wheel(0, 180);
  await page.waitForFunction(() => movingFrames.at(-1)[0] < movingFrames[0][0]);
  await page.waitForSelector('#mapViewport.city-mode:not(.interacting) .city-layer');
  assert.ok(await page.evaluate(() => movingFrames.every(([, w, h]) =>
    w === Math.round(innerWidth * devicePixelRatio) && h === Math.round(innerHeight * devicePixelRatio))));
  assert.ok(await canvas.evaluate(nativeResolution));
  await page.locator('#resetViewBtn').click();
  await page.waitForFunction(() => {
    const { viewport, baseScale } = State.mapViewState;
    return d3.zoomTransform(viewport.node()).k === baseScale && !viewport.classed('city-mode');
  });
  await checkZoomButtons(page);
  // 真实按下/松开之间 D3 会进入 interacting，不能让省级路径丢掉点击。
  const point = await page.evaluate(() => {
    for (let y = 100; y < innerHeight - 100; y += 10) {
      for (let x = 385; x < innerWidth - 385; x += 10) {
        const province = document.elementFromPoint(x, y);
        if (province?.matches('path.province:not(.selected)')) return { x, y, id: province.id };
      }
    }
  });
  assert.ok(point);
  await page.mouse.click(point.x, point.y, { delay: 60 });
  assert.equal(await page.evaluate(() => State.selectedRegion?.id), point.id, '鼠标应能直接点击省份');
  const width = await provinceWidth(page);
  await page.mouse.move(640, 400);
  await page.mouse.down();
  await page.mouse.move(700, 430);
  await page.waitForSelector('#mapViewport.interacting .province-cache');
  await page.evaluate(() => new Promise(requestAnimationFrame));
  assert.equal(await provinceWidth(page), width, '拖动时省界线宽发生变化');
  await page.mouse.up();
  await page.setViewportSize({ width: 1280, height: 550 });
  await page.waitForFunction(() => State.mapViewState.height === 550);
  await checkBadges(page);
  await page.close();
}

async function checkOfflineTouch() {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2 });
  checkPage(page);
  await page.route(/^https?:/, route => route.abort());
  await page.goto(new URL('index.html', root).href);
  await checkBadges(page);
  assert.equal(await page.evaluate(() => typeof BandoriLocalData), 'undefined');
  const cdp = await page.context().newCDPSession(page);
  const pinch = (type, distance) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: distance ? [{ x: 195 - distance, y: 200 }, { x: 195 + distance, y: 200 }] : []
  });
  await page.evaluate(() => ensureCitySupport());
  assert.ok(await page.locator('.province-cache').evaluate(nativeResolution));
  const width = await provinceWidth(page);
  await pinch('touchStart', 32);
  await pinch('touchMove', 48);
  await page.waitForFunction(() => {
    const { baseScale } = State.mapViewState;
    return document.querySelector('.province-cache').getContext('2d').getTransform().a > baseScale * devicePixelRatio * 1.4;
  });
  assert.equal(await provinceWidth(page), width, '双指缩放时省界线宽发生变化');
  for (const distance of [72, 96, 128]) await pinch('touchMove', distance);
  const moving = page.locator('#mapViewport.interacting.city-mode .city-layer');
  await moving.waitFor();
  assert.ok(await moving.evaluate(nativeResolution));
  await pinch('touchEnd');
  await page.waitForSelector('#mapViewport.city-mode:not(.interacting) .city-layer');
  const ratio = await page.evaluate(() => {
    const { viewport, baseScale } = State.mapViewState;
    return d3.zoomTransform(viewport.node()).k / baseScale;
  });
  assert.ok(Math.abs(ratio - 4) < 1e-6);
  await page.close();
}

try {
  await checkDesktop();
  await checkOfflineTouch();
  assert.deepEqual(errors, []);
  console.log('通过首屏资源、徽标、慢接口搜索、省份点击与高亮、缓存对齐、区县悬停、刷新、连续缩放、滚轮和离线双指缩放测试。');
} finally {
  await browser.close();
}
