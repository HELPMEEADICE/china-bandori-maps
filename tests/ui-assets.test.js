const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { Script, createContext } = require('node:vm');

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

test('地图可独立启动，双击打开也能加载全部 Material 组件', () => {
  const scripts = [...html.matchAll(/<script defer src="([^"?]+)/g)].map(match => match[1]);
  const entry = './vendor/map-ui.min.js';
  const app = scripts.indexOf('./app.js');
  for (const dependency of ['./vendor/map-core.min.js', './provinces-data.js', './group-data.js']) {
    assert.ok(scripts.includes(dependency) && scripts.indexOf(dependency) < app, dependency);
  }
  assert.ok(app >= 0);
  assert.ok(!scripts.includes(entry), '首屏不应阻塞等待 Material 组件');
  const init = read('app.js').split('async function init()')[1];
  assert.ok(init.includes('renderChinaMap()') && init.indexOf(`loadScriptOnce('${entry}`) > init.indexOf('renderChinaMap()'));
  new Script(read('./vendor/map-core.min.js'));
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

test('浏览器经典脚本环境下按需加载省市数据与匹配器可正常初始化', () => {
  const sandbox = { console };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  const ctx = createContext(sandbox);
  for (const file of ['provinces-data.js', 'cities-data.js', 'locations.js', 'city-matcher.js', 'city-renderer.js']) {
    new Script(read(file), { filename: file }).runInContext(ctx);
  }
  const matchCity = sandbox.CityMatcher.create(sandbox.BandoriMap.cities);
  assert.equal(matchCity({ name: '南京市①群', type: 'region' }, '江苏')?.name, '南京市');
  const allDistricts = Object.entries(sandbox.BandoriMap.districts).flatMap(
    ([parentId, names]) => Object.entries(names).map(([id, name]) => ({ id, name, parentId }))
  );
  const matchDistrict = sandbox.CityMatcher.createDistrictMatcher(allDistricts);
  assert.equal(matchDistrict({ name: '重庆永川同好会', type: 'region' }, 'cq')?.name, '永川区');
});

test('AI 智能体可检测性文件与无障碍角色配置有效', () => {
  const llms = read('llms.txt');
  assert.ok(llms.length >= 50, 'llms.txt 内容长度应不少于 50 字符');
  assert.doesNotMatch(llms, /^\s*<(!doctype|html|head|body)\b/i);
  assert.match(llms, /^[^\S\r\n]*#[^\S\r\n]+.+/m, 'llms.txt 应包含 H1 标题');
  assert.match(llms, /\[[^[\]\r\n]+\]\([^)\r\n]+\)/, 'llms.txt 应包含 Markdown 链接');

  const aiCatalogRaw = read('.well-known/ai-catalog.json');
  const ardRaw = read('.well-known/ard.json');
  assert.equal(aiCatalogRaw, ardRaw, '两个 ARD 路径应提供一致的清单内容');
  const manifest = JSON.parse(aiCatalogRaw);
  assert.equal(typeof manifest.specVersion, 'string');
  assert.ok(Array.isArray(manifest.entries));
  assert.equal(typeof manifest.host?.displayName, 'string');
  assert.ok(html.includes('rel="ai-catalog"'));
  assert.ok(html.includes('rel="ard"'));

  const app = read('app.js');
  assert.match(app, /\.attr\('class', 'province'\)[\s\S]*?\.attr\('role', 'button'\)[\s\S]*?\.attr\('aria-label'/);
  assert.match(app, /attr\('class', 'count-badge'\)[\s\S]*?\.attr\('role', 'button'\)[\s\S]*?\.attr\('aria-label'/);
  assert.match(app, /canvas\.setAttribute\('role', 'img'\);\s*canvas\.setAttribute\('aria-label'/);
});

test('全站按钮符合 MD3E 规范：形状形变、连接按钮组、气泡与日历控件统一', () => {
  const css = read('styles.css');
  const app = read('app.js');
  const calendar = read('calendar.js');

  assert.match(css, /@property\s+--md3e-shape-start-start/);
  assert.match(css, /--md-sys-motion-spring-fast-spatial:/);
  assert.match(css, /md-icon-button:not\(:defined\)/);
  assert.match(css, /:is\(md-filled-button,\s*md-filled-tonal-button,\s*md-outlined-button,\s*md-icon-button\):active:not\(\[disabled\]\)/);

  assert.match(html, /class="md3e-connected-group"[\s\S]*?id="zoomInBtn"[\s\S]*?id="zoomOutBtn"/);
  assert.match(html, /id="overseasToggleBtn"[^>]*aria-pressed="false"/);
  assert.match(html, /id="nonRegionalToggleBtn"[^>]*aria-pressed="false"/);
  assert.match(html, /id="icon-arrow-back"[^>]*viewBox="0 -960 960 960"/);

  assert.match(app, /<md-filled-tonal-button[^>]*class="bubble-details md3e-btn-xs"/);
  assert.doesNotMatch(app, /<button[^>]*class="bubble-details"/);
  assert.match(calendar, /class="calendar-cell[^"]*"[^>]*aria-pressed=[\s\S]*?<md-ripple><\/md-ripple>[\s\S]*?<md-focus-ring><\/md-focus-ring>/);
  assert.match(calendar, /class="calendar-event-item[^"]*"[\s\S]*?<md-ripple><\/md-ripple>[\s\S]*?<md-focus-ring><\/md-focus-ring>/);
});
