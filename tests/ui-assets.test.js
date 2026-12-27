const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { Script } = require('node:vm');

const read = file => readFileSync(join(__dirname, '..', file), 'utf8');
const html = read('index.html');

test('图标在页面中都有 SVG 路径，无需字体连字或外部图片', () => {
  assert.doesNotMatch(html, /<md-icon[\s>]|<img\b[^>]*slot="icon"/);
  const ids = new Set([...html.matchAll(/<symbol id="([^"]+)"[^>]*>\s*<path d="[^"]+"/g)]
    .map(match => '#' + match[1]));
  const icons = [...html.matchAll(/<use href="([^"]+)"/g)].map(match => match[1]);
  for (const id of ['#icon-flight', '#icon-calendar-month', '#icon-search', '#icon-zoom-in']) {
    assert.ok(icons.includes(id), id);
  }
  for (const id of icons) assert.ok(ids.has(id), id);
});

test('双击打开时可在应用启动前加载所有用到的 Material 组件', () => {
  const scripts = [...html.matchAll(/<script defer src="([^"?]+)/g)].map(match => match[1]);
  const entry = './vendor/map-ui.min.js';
  assert.ok(scripts.includes(entry) && scripts.indexOf(entry) < scripts.indexOf('./app.js'));
  const bundle = read(entry);
  new Script(bundle); // file:// 下不能依赖外部模块导入。
  const markup = [html, read('app.js'), read('calendar.js')].join('\n');
  const components = new Set([...markup.matchAll(/<(md-[a-z-]+)[\s>]/g)].map(match => match[1]));
  for (const name of components) assert.ok(bundle.includes('"' + name + '"'), name);
});

test('拆分后的省级与市级地图数据与完整 map-data.js 一致', () => {
  const full = require('../map-data.js');
  const provinces = require('../provinces-data.js');
  const { cities, districts } = require('../cities-data.js');
  assert.deepEqual(provinces, full.provinces);
  assert.deepEqual(cities, full.cities);
  assert.deepEqual(districts, full.districts);
  assert.ok(html.includes('./provinces-data.js'), 'index.html 应优先加载轻量省级数据');
  assert.ok(!html.includes('<script defer src="./map-data.js'), '首屏不应同步阻塞加载完整 map-data.js');
});
