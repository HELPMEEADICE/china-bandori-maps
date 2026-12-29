/** 本地冷启动和连续滚轮基准。可指定另一份站点目录作对照，不访问第三方服务。 */
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const root = process.argv[2] ? resolve(process.argv[2]) : fileURLToPath(new URL('../..', import.meta.url));
const runs = Number(process.env.RUNS || 3);
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html';
    const file = resolve(root, path);
    const type = mime[extname(file)];
    if (!type || !file.startsWith(resolve(root) + sep)) throw Error('invalid path');
    const data = await readFile(file);
    const gzip = !type.startsWith('font/');
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache',
      ...(gzip && { 'Content-Encoding': 'gzip' }) });
    res.end(gzip ? gzipSync(data) : data);
  } catch {
    res.writeHead(404).end();
  }
});
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' });
await new Promise(ok => server.listen(0, '127.0.0.1', ok));

async function benchmark() {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setBlockedURLs', { urls: ['https://*'] });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 100,
    downloadThroughput: 200000, uploadThroughput: 100000 });
  await page.addInitScript(() => {
    const observer = new MutationObserver(() => {
      if (!window.mapTime && document.querySelector('.province-cache')?.isConnected) {
        requestAnimationFrame(() => { window.mapTime ??= performance.now(); });
      }
      if (document.querySelector('.count-badge')) {
        observer.disconnect();
        requestAnimationFrame(() => { window.badgeTime = performance.now(); });
      }
    });
    observer.observe(document, { childList: true, subtree: true });
  });
  page.on('pageerror', error => { throw error; });
  await page.goto('http://127.0.0.1:' + server.address().port);
  await page.waitForFunction(() => window.badgeTime && document.getElementById('searchInput').matches(':defined'));
  const cold = await page.evaluate(() => ({
    fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
    map: Math.round(mapTime), badges: Math.round(badgeTime),
    dcl: Math.round(performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd),
    load: Math.round(performance.getEntriesByType('navigation')[0].loadEventEnd),
    resources: performance.getEntriesByType('resource').filter(e => e.encodedBodySize)
      .map(e => [new URL(e.name).pathname, Math.round(e.startTime), Math.round(e.responseEnd), e.encodedBodySize])
  }));
  if (process.env.VERBOSE) console.table(cold.resources);
  delete cold.resources;
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0,
    downloadThroughput: -1, uploadThroughput: -1 });
  const zoom = await page.evaluate(async () => {
    const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
    const { viewport, zoom, center, baseScale } = State.mapViewState;
    const node = viewport.node();
    await ensureCitySupport();
    const { x, y } = citiesById.get('420100');
    const focus = ratio => viewport.call(zoom.transform,
      d3.zoomIdentity.translate(...center).scale(baseScale * ratio).translate(-x, -y));
    const draws = [];
    const paint = window.paintCityFrame;
    window.paintCityFrame = (...args) => {
      const start = performance.now();
      const layout = paint(...args);
      draws.push(performance.now() - start);
      return layout;
    };
    focus(3.1);
    await document.fonts.ready;
    await nextFrame();
    const first = Math.round(draws[0]);
    const enter = Math.round(draws.reduce((a, b) => a + b, 0));
    window.paintCityFrame = paint;
    const series = async (start, end) => {
      focus(start);
      while (State.loadingDistrictParents.size) await nextFrame();
      await nextFrame();
      await nextFrame();
      const dt = [];
      let t = await nextFrame();
      for (let i = 0; i < 60; i++) {
        node.dispatchEvent(new WheelEvent('wheel', { cancelable: true,
          clientX: center[0], clientY: center[1], deltaY: Math.log2(start / end) * 500 / 30 * (i < 30 ? 1 : -1) }));
        const now = await nextFrame();
        dt.push(now - t);
        t = now;
      }
      const mean = arr => Math.round(100 * arr.reduce((a, b) => a + b, 0) / arr.length) / 100;
      const result = { frame: mean(dt), slow: dt.filter(ms => ms > 25).length };
      while (node.classList.contains('interacting')) await nextFrame();
      return result;
    };
    return { first, enter, province: await series(1.08, 2.6),
      city: await series(3.1, 6.8), district: await series(8.1, 15) };
  });
  await page.close();
  return { ...cold, ...zoom };
}

try {
  for (let i = 0; i < runs; i++) console.log(JSON.stringify(await benchmark()));
} finally {
  await browser.close();
  server.close();
}
