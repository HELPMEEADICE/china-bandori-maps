// ==========================================
// 1. 常量与全局状态管理 (State Management)
// ==========================================
const CONFIG = {
  BASE_WIDTH: 960,
  BASE_HEIGHT: 700,
  CITY_ZOOM: 3, // 相对于初始全图的倍率
  DISTRICT_ZOOM: 8,
  DISTRICT_GROUP_THRESHOLD: 5 // 普通城市的全市群数必须严格大于此值
};

const provinces = new Map(BandoriMap.provinces.map(p => [p.name, p]));
let subdivided = new Set();
let matchCity = null;
let cityRegions = [];
let citiesById = new Map();
let matchDistrict = null;
let citySupportReady = false;
let citySupportPromise = null;

const provincePathCache = new WeakMap();
function getProvincePath(region) {
  let path = provincePathCache.get(region);
  if (!path) {
    path = new Path2D(region.d);
    provincePathCache.set(region, path);
  }
  return path;
}

function boundsIntersect(region, left, top, right, bottom) {
  const [x0, y0, x1, y1] = region.bounds;
  return x0 <= right && x1 >= left && y0 <= bottom && y1 >= top;
}

const State = {
  bandoriRows: [],
  provinceGroupsMap: new Map(),
  cityGroupsMap: new Map(),
  rowCities: new Map(),
  districtData: new Map(),
  districtParents: [],
  districtGroupsMap: new Map(),
  rowDistricts: new Map(),
  loadingDistrictParents: new Set(),
  selectedRegion: null,
  mapViewState: null,
  
  // UI 状态
  selectedCardAnimToken: 0,
  introAnimToken: 0,
  introCleanupCancel: null,
  compactMap: null,
  activeBubbleState: null,
  bubbleAnimToken: 0,
  invertCtrlBubble: false,
  developerModeEnabled: false,
  globalSearchEnabled: false,
  themePreference: 'system',
  systemThemeMediaQuery: null,
  
  // 详情与列表状态
  listQuery: '',
  listType: 'all',
  listSort: 'default',
  currentDataSource: null,
  mobileSheetHeightPx: null,

  // 开发者模式相关
  resetClickBurstCount: 0,
  resetClickBurstTimer: null,
};

// ==========================================
// 2. 核心工具函数 (Utils)
// ==========================================
const Utils = {
  isMobileViewport: () => window.matchMedia('(max-width: 900px), (max-width: 1024px) and (max-height: 500px)').matches,
  extractUrl: (item) => {
    const source = `${item?.name || ''} ${item?.raw_text || ''} ${item?.info || ''}`;
    const match = source.match(/https?:\/\/[^\s]+|discord\.gg\/[^\s]+|discord\.com\/invite\/[^\s]+/i);
    if (!match) return null;
    const raw = match[0];
    return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  },
  
  normalizeProvinceName: (name) => {
    if (!name) return '';
    return String(name).trim().replace(/(壮族自治区|回族自治区|维吾尔自治区|特别行政区|自治区|省|市)$/g, '');
  },

  groupTypeText: (type) => ({ school: '校群', region: '地区', 'non-regional': '非地区' }[type] || '其他'),
  
  typeFilterValue: (type) => ({ school: 'school', region: 'region', 'non-regional': 'non-regional' }[type] || 'other'),

  formatCreatedAt: (value) => {
    if (!value) return '建群时间未知';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  },

  escapeHTML: (value) => String(value || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;'),

  copyText: async (text) => {
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // file:// 或非 HTTPS 环境下回退到 execCommand 复制。
      }
    }
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0';
    document.body.append(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch {}
    area.remove();
    return ok;
  },

  // 防抖函数，用于 resize
  debounce: (fn, delay) => {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delay);
    };
  }
};

// ==========================================
// 3. UI 与 DOM 操作 (UI Layer)
// ==========================================
// 延迟创建中文排序器，避免首屏同步初始化 ICU 拼音表。
let _pinyinCollator, _zhCollator;
const getPinyinCollator = () => (_pinyinCollator ??= new Intl.Collator('zh-CN-u-co-pinyin'));
const getZhCollator = () => (_zhCollator ??= new Intl.Collator('zh-CN'));
const copyResetTimers = new WeakMap();

function clampMobileSheetHeight(height) {
  const available = (document.getElementById('map').clientHeight || window.innerHeight) - 32;
  return Math.max(Math.round(available * 0.28), Math.min(Math.floor(available * 0.82), height));
}

function applyMobileModeLayout() {
  const card = document.getElementById('selectedCard');
  const intro = document.getElementById('introCard');
  const mobile = Utils.isMobileViewport();
  const compact = mobile || window.innerWidth < 1240 || window.innerHeight < 640;
  // 窄窗口或矮窗口的简介和详情卡会挡住地图或与左下角控件重叠。仅切换布局时改变默认展开状态。
  if (State.compactMap === null) {
    State.compactMap = compact;
    intro.classList.add('intro-instant');
    intro.classList.toggle('collapsed', compact);
    syncIntroA11y(compact);
    intro.classList.remove('intro-pending');
    requestAnimationFrame(() => intro.classList.remove('intro-instant'));
  } else if (State.compactMap !== compact) {
    setIntroCollapsed(compact, { animate: false });
    State.compactMap = compact;
  }
  if (mobile) card.classList.remove('switching');
  card.style.height = mobile && State.mobileSheetHeightPx !== null ?
    `${clampMobileSheetHeight(State.mobileSheetHeightPx)}px` : '';
}

function getPreferredTheme() {
  if (State.themePreference === 'light' || State.themePreference === 'dark') return State.themePreference;
  return State.systemThemeMediaQuery?.matches ? 'dark' : 'light';
}

function updateThemeMetaColor(theme) {
  const metaThemeColor = document.querySelector('meta[name="theme-color"]:not([media])');
  if (metaThemeColor) {
    metaThemeColor.setAttribute('content', theme === 'dark' ? '#140913' : '#f06292');
  }
  // 跟随系统时由 CSS 媒体查询控制背景色，避免首屏写内联样式触发整页样式重算。
  if (State.themePreference === 'system') {
    if (document.documentElement.style.backgroundColor) {
      document.documentElement.style.removeProperty('background-color');
      document.body.style.removeProperty('background-color');
    }
    return;
  }
  const bg = theme === 'dark' ? '#140913' : '#fff7fa';
  document.documentElement.style.setProperty('background-color', bg);
  document.body.style.setProperty('background-color', bg);
}

function updateThemeSwitchUI() {
  const themeSwitch = document.getElementById('themeSwitch');
  const label = document.getElementById('themeSwitchLabel');
  const effectiveTheme = getPreferredTheme();
  if (themeSwitch?.matches(':defined')) themeSwitch.selected = effectiveTheme === 'dark';
  else themeSwitch?.toggleAttribute('selected', effectiveTheme === 'dark');
  if (label) {
    label.textContent = State.themePreference === 'system'
      ? `暗黑模式（跟随系统：${effectiveTheme === 'dark' ? '开' : '关'}）`
      : `暗黑模式（临时${effectiveTheme === 'dark' ? '开启' : '关闭'}）`;
  }
}

function applyThemePreference() {
  const effectiveTheme = getPreferredTheme();
  if (State.themePreference === 'system') {
    document.documentElement.removeAttribute('data-theme');
  } else {
    document.documentElement.setAttribute('data-theme', effectiveTheme);
  }
  updateThemeMetaColor(effectiveTheme);
  updateThemeSwitchUI();
  State.mapViewState?.refreshColors();
}

function setThemePreference(preference) {
  State.themePreference = preference;
  applyThemePreference();
}

function initThemePreference() {
  State.systemThemeMediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

  const handleSystemThemeChange = () => {
    if (State.themePreference === 'system') applyThemePreference();
  };

  if (typeof State.systemThemeMediaQuery.addEventListener === 'function') {
    State.systemThemeMediaQuery.addEventListener('change', handleSystemThemeChange);
  } else if (typeof State.systemThemeMediaQuery.addListener === 'function') {
    State.systemThemeMediaQuery.addListener(handleSystemThemeChange);
  }

  applyThemePreference();
}

function bindMobileSheetResize() {
  const handle = document.getElementById('mobileSheetHandle');
  const card = document.getElementById('selectedCard');
  if (!handle || !card || handle.dataset.bound === 'true') return;
  handle.dataset.bound = 'true';

  let startY = 0;
  let startHeight = 0;
  let dragging = false;

  const updateHeight = (clientY) => {
    const delta = startY - clientY;
    const next = clampMobileSheetHeight(startHeight + delta);
    State.mobileSheetHeightPx = next;
    card.style.height = `${next}px`;
  };

  const onMouseMove = (e) => {
    if (!dragging || !Utils.isMobileViewport()) return;
    updateHeight(e.clientY);
  };

  const onTouchMove = (e) => {
    if (!dragging || !Utils.isMobileViewport()) return;
    const touch = e.touches && e.touches[0];
    if (!touch) return;
    updateHeight(touch.clientY);
    e.preventDefault();
  };

  const stopDrag = () => {
    dragging = false;
    document.removeEventListener('mousemove', onMouseMove);
    document.removeEventListener('mouseup', stopDrag);
    document.removeEventListener('touchmove', onTouchMove);
    document.removeEventListener('touchend', stopDrag);
    document.removeEventListener('touchcancel', stopDrag);
  };

  const startDrag = (clientY) => {
    if (!Utils.isMobileViewport()) return;
    dragging = true;
    startY = clientY;
    startHeight = card.getBoundingClientRect().height;
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', stopDrag);
    document.addEventListener('touchmove', onTouchMove, { passive: false });
    document.addEventListener('touchend', stopDrag);
    document.addEventListener('touchcancel', stopDrag);
  };

  handle.addEventListener('mousedown', (e) => startDrag(e.clientY));
  handle.addEventListener('touchstart', (e) => {
    const touch = e.touches && e.touches[0];
    if (!touch) return;
    startDrag(touch.clientY);
  }, { passive: true });
}

function regionRows(region) {
  if (region.parentId) return State.districtGroupsMap.get(region.id) || [];
  if (region.province) return State.cityGroupsMap.get(region.id) || [];
  const key = region.name === '非地区' ? '__non_regional__' : region.name;
  return State.provinceGroupsMap.get(key) || [];
}

function parentRegion(region) {
  if (region?.parentId) return citiesById.get(region.parentId);
  if (region?.province) return provinces.get(region.province);
}

function syncToggleButtonState(btn, active) {
  if (!btn) return;
  const pressed = String(Boolean(active));
  btn.classList.toggle('active', Boolean(active));
  if (btn.matches(':defined')) {
    btn.ariaPressed = pressed;
    btn.shadowRoot?.querySelector('button')?.setAttribute('aria-pressed', pressed);
  } else {
    btn.setAttribute('aria-pressed', pressed);
  }
}

function closeDialog(dialog) {
  if (!dialog) return;
  if (typeof dialog.close === 'function') dialog.close();
  else dialog.open = false;
}

function syncFilterChip(chip, selected, label) {
  if (!chip) return;
  const active = Boolean(selected);
  if (chip.matches(':defined')) {
    chip.selected = active;
    if (label !== undefined) chip.label = label;
  } else {
    chip.toggleAttribute('selected', active);
    if (label !== undefined) chip.setAttribute('label', label);
  }
  chip.classList.toggle('active', active);
}

function selectRegion(region, globalSearch = false) {
  if ((region?.id || globalSearch) && !citySupportReady) ensureCitySupport();
  hideMapBubble();
  State.selectedRegion = region;
  State.globalSearchEnabled = globalSearch;
  State.mapViewState?.highlight();

  const search = document.getElementById('globalSearchBtn');
  syncFilterChip(search, globalSearch);
  search.setAttribute('aria-pressed', String(globalSearch));
  syncToggleButtonState(document.getElementById('overseasToggleBtn'), region?.name === '海外');
  syncToggleButtonState(document.getElementById('nonRegionalToggleBtn'), region?.name === '非地区');
  const back = document.getElementById('showProvinceBtn');
  const parent = parentRegion(region);
  back.hidden = !parent;
  if (parent) {
    const label = `返回${parent.name}`;
    back.setAttribute('aria-label', label);
    back.title = label;
  }
  document.getElementById('groupList').scrollTop = 0;
  // 移动端输入时自动进入全局搜索，保留当前工具栏的滚动位置。
  if (!globalSearch) document.querySelector('.selected-card-content').scrollTop = 0;
  renderCurrentDetail();
}

function updateSortButtonView() {
  const sortBar = document.getElementById('sortBar');
  if (!sortBar) return;

  const sortConfig = {
    default: {
      text: '默认',
      active: State.listSort === 'default',
      value: 'default'
    },
    time: {
      text: State.listSort === 'time_asc' ? '认证时间 ↑' : '认证时间 ↓',
      active: State.listSort === 'time_asc' || State.listSort === 'time_desc',
      value: State.listSort === 'time_asc' ? 'time_asc' : 'time_desc'
    },
    name: {
      text: State.listSort === 'name_desc' ? '首字母 Z→A' : '首字母 A→Z',
      active: State.listSort === 'name_asc' || State.listSort === 'name_desc',
      value: State.listSort === 'name_desc' ? 'name_desc' : 'name_asc'
    },
    type: {
      text: State.listSort === 'type_desc' ? '类型 Z→A' : '类型 A→Z',
      active: State.listSort === 'type_asc' || State.listSort === 'type_desc',
      value: State.listSort === 'type_desc' ? 'type_desc' : 'type_asc'
    }
  };

  sortBar.querySelectorAll('.sort-btn').forEach((btn) => {
    const field = btn.getAttribute('data-sort-field') || (btn.getAttribute('data-sort') || '').split('_')[0];
    const targetConfig = sortConfig[field];
    if (!targetConfig) return;
    syncFilterChip(btn, targetConfig.active, targetConfig.text);
    btn.setAttribute('data-sort', targetConfig.value);
  });
}

function getFilteredSortedRows(rows) {
  let result = rows.slice();

  // 1. 筛选
  if (State.listType !== 'all') {
    result = result.filter(item => Utils.typeFilterValue(item.type) === State.listType);
  }

  if (State.listQuery) {
    const q = State.listQuery;
    result = result.filter(item =>
      (item._searchText || '').includes(q) ||
      State.rowCities.get(item)?.name.includes(q) ||
      State.rowDistricts.get(item)?.name.includes(q)
    );
  }

  // 2. 排序策略 (复用 Collator 与预计算时间戳，避免每次比较重建 Date/Intl)
  const sortStrategies = {
    time_desc: (a, b) => (b._ts || 0) - (a._ts || 0),
    time_asc: (a, b) => (a._ts || 0) - (b._ts || 0),
    name_asc: (a, b) => getPinyinCollator().compare(a._nameStr || '', b._nameStr || ''),
    name_desc: (a, b) => getPinyinCollator().compare(b._nameStr || '', a._nameStr || ''),
    type_asc: (a, b) => getPinyinCollator().compare(a._typeText || '', b._typeText || '') || getPinyinCollator().compare(a._nameStr || '', b._nameStr || ''),
    type_desc: (a, b) => getPinyinCollator().compare(b._typeText || '', a._typeText || '') || getPinyinCollator().compare(a._nameStr || '', b._nameStr || ''),
    default: (a, b) => {
      if ((b.verified || 0) !== (a.verified || 0)) return (b.verified || 0) - (a.verified || 0);
      return getZhCollator().compare(a._nameStr || '', b._nameStr || '');
    }
  };

  result.sort(sortStrategies[State.listSort] || sortStrategies.default);
  return result;
}

function renderGroupList(rows) {
  const listEl = document.getElementById('groupList');
  if (!listEl) return;

  if (!rows.length) {
    const city = State.selectedRegion;
    let empty = '没有匹配到结果';
    if (city?.parentId && !regionRows(city).length) empty = '暂未匹配到本区县的群，返回全市可查看全部群聊。';
    else if (city?.province && !regionRows(city).length) empty = '暂未匹配到本地群，可查看全省群聊。';
    listEl.innerHTML = `<div class="empty-text">${empty}</div>`;
    return;
  }

  listEl.innerHTML = rows.map((item) => {
    const name = Utils.escapeHTML(item.name || '未命名群');
    const rawText = Utils.escapeHTML(item.raw_text || item.name || '');
    const detectedUrl = Utils.extractUrl(item);
    const rawInfo = detectedUrl || item.info || '';
    const infoText = rawInfo || '无联系方式';
    const info = Utils.escapeHTML(infoText);
    const copyValue = encodeURIComponent(String(rawInfo));
    const type = Utils.escapeHTML(Utils.groupTypeText(item.type));
    const city = State.rowCities.get(item);
    const district = State.rowDistricts.get(item);
    const location = State.selectedRegion?.parentId ? '' : [
      !State.selectedRegion?.province && city?.name,
      district?.name
    ].filter(Boolean).map(name => Utils.escapeHTML(name) + ' · ').join('');
    const verifyMeta = Utils.escapeHTML(item.verified ? '已认证' : '未认证') + ' · 认证时间：' + Utils.escapeHTML(Utils.formatCreatedAt(item.created_at));
    const actionText = detectedUrl ? '复制链接' : '复制群号';
    const infoClass = detectedUrl ? 'group-info copy-number link-like' : 'group-info copy-number';
    const infoAttrs = detectedUrl
      ? `data-href="${Utils.escapeHTML(detectedUrl)}" title="点击打开链接"`
      : `data-copy="${copyValue}" title="点击复制群号"`;
    const buttonAttrs = rawInfo ? `data-copy="${copyValue}"` : 'disabled';
    
    return `
        <article class="group-item">
          <div class="group-top">
            <h3 class="group-name" title="${rawText}">${name}</h3>
            <span class="group-chip">${type}</span>
          </div>
        <div class="group-info-row">
          <p class="${infoClass}" ${infoAttrs}>${info}</p>
          <button type="button" class="copy-btn" ${buttonAttrs}>${actionText}</button>
        </div>
        <p class="group-meta">${location}${verifyMeta}</p>
      </article>
    `;
  }).join('');
}

function renderCurrentDetail() {
  const region = State.selectedRegion;
  if (!region && !State.globalSearchEnabled) return;
  if (State.currentDataSource === null) {
    document.getElementById('selectedTitle').textContent = `${region?.name || '全局搜索'} · 群详情`;
    document.getElementById('groupList').replaceChildren();
    return;
  }
  const sourceRows = region ? regionRows(region) : State.bandoriRows;
  const filtered = getFilteredSortedRows(sourceRows);
  
  const schoolCount = filtered.filter(x => x.type === 'school').length;
  const regionCount = filtered.filter(x => x.type === 'region').length;
  const nonRegionalCount = filtered.filter(x => x.type === 'non-regional').length;
  const otherCount = filtered.length - schoolCount - regionCount - nonRegionalCount;

  animateSelectedCardUpdate(() => {
    document.getElementById('selectedTitle').textContent = `${region?.name || '全局搜索'} · 群详情`;
    document.getElementById('selectedProvince').textContent = `${filtered.length} / ${sourceRows.length} 个群`;
    const scope = region?.parentId ? `${parentRegion(region).name} · 区县匹配`
      : region?.province ? '城市自动匹配' : `范围 ${region?.name || '全局'}`;
    const nonRegional = nonRegionalCount ? ` · 非地区 ${nonRegionalCount}` : '';
    document.getElementById('selectedMeta').textContent = `${scope} · 地区 ${regionCount} · 校群 ${schoolCount}${nonRegional} · 其他 ${otherCount}`;
    renderGroupList(filtered);
  });
}

function updateMapHint() {
  const hint = document.getElementById('mapHint');
  if (!hint) return;
  const layer = document.getElementById('mapScale');
  if (layer.classList.contains('district-mode')) {
    hint.textContent = '实心数字为全市群数，描边数字为区县群数。点击区县或城市名查看对应列表。';
  } else if (layer.classList.contains('city-mode')) {
    hint.textContent = `重庆已显示区县。继续放大至 ${CONFIG.DISTRICT_ZOOM} 倍，其他直辖市和拥有 ${CONFIG.DISTRICT_GROUP_THRESHOLD + 1} 个以上群聊的城市也会显示区县。`;
  } else {
    hint.textContent = `点击省份查看全部群，放大至 ${CONFIG.CITY_ZOOM} 倍可按城市查看。`;
  }
}

function renderSummary(source) {
  let mainlandTotal = 0;
  for (const [key, rows] of State.provinceGroupsMap) {
    if (key !== '海外') mainlandTotal += rows.length;
  }
  document.getElementById('selectedTitle').textContent = '全国邦群数据';
  const loading = source === null;
  document.getElementById('selectedProvince').textContent = source ? `${mainlandTotal} 个群` : loading ? '加载中…' : '加载失败';
  document.getElementById('selectedMeta').textContent = source ? `数据源：${source}` :
    loading ? '正在获取数据' : '数据暂时不可用，请稍后刷新。';
  document.getElementById('groupList').innerHTML = '<div id="mapHint" class="empty-text"></div>';
  updateMapHint();
}

function updateSummaryUI(source) {
  animateSelectedCardUpdate(() => renderSummary(source));

  // Reset states and UI
  document.getElementById('searchInput').value = '';
  document.getElementById('typeFilter').value = 'all';
  State.listQuery = '';
  State.listType = 'all';
  State.listSort = 'default';
  updateSortButtonView();
  selectRegion(null);
}

// ==========================================
// 4. 动画与气泡交互 (Animations & Bubble)
// ==========================================
function syncIntroA11y(isCollapsed) {
  const closeBtn = document.getElementById('introCloseBtn');
  const expandBtn = document.getElementById('introExpandBtn');
  const content = document.getElementById('introCardContent');

  if (closeBtn) closeBtn.setAttribute('aria-expanded', String(!isCollapsed));
  if (expandBtn) {
    expandBtn.setAttribute('aria-expanded', String(!isCollapsed));
    expandBtn.setAttribute('aria-hidden', String(!isCollapsed));
    expandBtn.tabIndex = isCollapsed ? 0 : -1;
  }
  if (content) {
    content.inert = isCollapsed;
    content.setAttribute('aria-hidden', String(isCollapsed));
  }
}

function setIntroCollapsed(shouldCollapse, { animate = true } = {}) {
  const card = document.getElementById('introCard');
  if (!card) return;

  const isCurrentlyCollapsed = card.classList.contains('collapsed');
  const isAnimating = card.classList.contains('intro-animating');
  if (isCurrentlyCollapsed === shouldCollapse && !isAnimating) {
    syncIntroA11y(shouldCollapse);
    return;
  }

  State.introAnimToken++;
  const myToken = State.introAnimToken;

  if (typeof State.introCleanupCancel === 'function') {
    State.introCleanupCancel();
    State.introCleanupCancel = null;
  }

  if (!animate) {
    card.classList.add('intro-instant');
    card.classList.remove('intro-animating');
    card.classList.toggle('collapsed', shouldCollapse);
    card.style.width = '';
    card.style.height = '';
    syncIntroA11y(shouldCollapse);
    void card.offsetHeight;
    card.classList.remove('intro-instant');
    return;
  }

  const startRect = card.getBoundingClientRect();
  card.classList.add('intro-measuring', 'intro-animating');

  let targetWidth = '';
  let targetHeight = '';
  let targetHeightNum = shouldCollapse ? (Utils.isMobileViewport() ? 84 : 92) : 0;

  if (!shouldCollapse) {
    const wasCollapsed = card.classList.contains('collapsed');
    card.classList.remove('collapsed');
    card.style.width = '';
    card.style.height = '';
    const targetRect = card.getBoundingClientRect();
    targetWidth = `${targetRect.width}px`;
    targetHeight = `${targetRect.height}px`;
    targetHeightNum = targetRect.height;
    if (wasCollapsed) card.classList.add('collapsed');
  }

  card.style.width = `${startRect.width}px`;
  card.style.height = `${startRect.height}px`;
  void card.offsetHeight;
  card.classList.remove('intro-measuring');

  syncIntroA11y(shouldCollapse);

  requestAnimationFrame(() => {
    if (myToken !== State.introAnimToken) return;
    card.classList.toggle('collapsed', shouldCollapse);
    card.style.width = targetWidth;
    card.style.height = targetHeight;

    let finished = false;
    let fallbackTimer = null;

    const cleanup = (e) => {
      if (e) {
        if (e.target !== card) return;
        const expectedProp = Math.abs(startRect.height - targetHeightNum) >= 1 ? 'height' : 'width';
        if (e.propertyName !== expectedProp) return;
      }
      if (finished) return;
      finished = true;
      clearTimeout(fallbackTimer);
      card.removeEventListener('transitionend', cleanup);
      if (myToken !== State.introAnimToken) return;
      State.introCleanupCancel = null;
      card.style.width = '';
      card.style.height = '';
      card.classList.remove('intro-animating');
    };

    State.introCleanupCancel = () => {
      finished = true;
      clearTimeout(fallbackTimer);
      card.removeEventListener('transitionend', cleanup);
    };

    card.addEventListener('transitionend', cleanup);
    fallbackTimer = setTimeout(() => cleanup(), 1200);
  });
}

function animateSelectedCardUpdate(updateFn) {
  const card = document.getElementById('selectedCard');
  // The mobile sheet owns its height (including the user's drag setting).
  if (!card || Utils.isMobileViewport()) return updateFn();

  State.selectedCardAnimToken++;
  const myToken = State.selectedCardAnimToken;

  const startHeight = card.getBoundingClientRect().height;
  updateFn();

  card.style.height = '';
  const targetHeight = card.getBoundingClientRect().height;
  // 长列表通常已达到面板高度上限，筛选、排序时无需反复淡出列表。
  if (Math.abs(targetHeight - startHeight) < 1) {
    card.classList.remove('switching');
    return;
  }

  card.classList.add('switching');
  card.style.height = `${startHeight}px`;
  void card.offsetHeight; // 强制回流

  requestAnimationFrame(() => {
    if (myToken !== State.selectedCardAnimToken || Utils.isMobileViewport()) return;
    card.style.height = `${targetHeight}px`;
  });

  const clear = (event) => {
    if (event && (event.target !== card || event.propertyName !== 'height')) return;
    clearTimeout(fallbackTimer);
    card.removeEventListener('transitionend', clear);
    if (myToken !== State.selectedCardAnimToken) return;
    if (Utils.isMobileViewport()) {
      applyMobileModeLayout();
    } else {
      card.style.height = '';
    }
    card.classList.remove('switching');
  };
  card.addEventListener('transitionend', clear);
  const fallbackTimer = setTimeout(clear, 560);
}

function hideMapBubble() {
  State.bubbleAnimToken++;
  const bubble = document.getElementById('badgeBubble');
  bubble.classList.remove('open');
  bubble.inert = true;
  State.activeBubbleState = null;
}

function placeMapBubble(anchorX, anchorY, transform, animate = false) {
  const bubble = document.getElementById('badgeBubble');
  const view = State.mapViewState;
  if (!bubble || !view) return;

  const rawX = transform.applyX(anchorX);
  const rawY = transform.applyY(anchorY);

  // 若锚点已随拖拽/缩放移出视口外，自动关闭气泡避免悬空或裁切。
  if (bubble.classList.contains('open') && (rawX < -16 || rawX > view.width + 16 || rawY < -16 || rawY > view.height + 16)) {
    hideMapBubble();
    return;
  }

  // 交给 CSS 按气泡实时尺寸限制位置，手势每帧只更新锚点，避免强制布局。
  bubble.classList.toggle('instant-place', !animate);
  bubble.style.setProperty('--bubble-x', `${rawX}px`);
  bubble.style.setProperty('--bubble-y', `${rawY}px`);
}

function showMapBubble(region, anchorX, anchorY) {
  const bubble = document.getElementById('badgeBubble');
  if (!bubble) return;

  const rows = regionRows(region);
  if (!rows.length) return hideMapBubble();

  State.bubbleAnimToken++;
  const myToken = State.bubbleAnimToken;
  const isCurrentlyOpen = bubble.classList.contains('open');
  const startRect = isCurrentlyOpen && bubble.getBoundingClientRect();

  const moreCount = rows.length - 12;
  bubble.innerHTML = `
    <md-elevation></md-elevation>
    <div class="map-bubble-scroll">
      <div class="map-bubble-title">
        <span>${Utils.escapeHTML(region.name)} · ${rows.length} 个群</span>
        <md-filled-tonal-button type="button" class="bubble-details md3e-btn-xs">查看详情</md-filled-tonal-button>
      </div>
      ${rows.slice(0, 12).map(item => {
        const detectedUrl = Utils.extractUrl(item);
        const rawInfo = detectedUrl || item.info || '';
        const displayInfo = rawInfo || '无联系方式';
        const itemAttrs = rawInfo
          ? `data-copy="${encodeURIComponent(String(rawInfo))}" title="${detectedUrl ? '点击复制链接' : '点击复制群号'}"`
          : 'data-empty="true" title="暂无联系方式"';
        return `
        <article class="map-bubble-item" ${itemAttrs}>
          <div class="bubble-name-wrap"><span class="bubble-name">${Utils.escapeHTML(item.name || '未命名')}</span></div>
          <div class="bubble-id${detectedUrl ? ' link-like' : ''}">${Utils.escapeHTML(String(displayInfo))}</div>
        </article>
      `;
      }).join('')}
      ${moreCount > 0 ? `<div class="map-bubble-more">还有 ${moreCount} 个群，点击上方“查看详情”</div>` : ''}
    </div>
  `;

  bubble.querySelector('.bubble-details').onclick = () => selectRegion(region);
  State.activeBubbleState = { anchorX, anchorY, region };
  placeMapBubble(anchorX, anchorY, d3.zoomTransform(State.mapViewState.viewport.node()), isCurrentlyOpen);

  bubble.style.width = 'auto';
  bubble.style.height = 'auto';

  function updateNames() {
    // 在切换动画结束后按新宽度判断溢出，先集中读取尺寸再更新样式。
    const names = Array.from(bubble.querySelectorAll('.bubble-name'), el =>
      [el, el.parentElement.clientWidth - el.scrollWidth]);
    for (const [el, travel] of names) {
      if (travel >= -1) continue;
      el.style.setProperty('--name-travel', `${travel}px`);
      el.classList.add('marquee');
    }
  }

  if (isCurrentlyOpen) {
    const targetRect = bubble.getBoundingClientRect();
    bubble.style.width = `${startRect.width}px`;
    bubble.style.height = `${startRect.height}px`;
    void bubble.offsetHeight;

    requestAnimationFrame(() => {
      if (myToken !== State.bubbleAnimToken) return;
      bubble.style.width = `${targetRect.width}px`;
      bubble.style.height = `${targetRect.height}px`;
    });

    setTimeout(() => {
      if (myToken === State.bubbleAnimToken) {
        bubble.style.width = '';
        bubble.style.height = '';
        updateNames();
      }
    }, 420);
  }

  requestAnimationFrame(() => {
    if (myToken !== State.bubbleAnimToken) return;
    bubble.inert = false;
    bubble.classList.add('open');
    if (!isCurrentlyOpen) updateNames();
  });
}

// ==========================================
// 5. 地图渲染与计算 (Map Rendering)
// ==========================================
function positionTooltip({ clientX, clientY }) {
  const left = clientX > window.innerWidth / 2;
  const above = clientY > window.innerHeight / 2;
  const tip = document.getElementById('tooltip');
  tip.style.transform = `translate(${clientX + (left ? -12 : 12)}px, ${clientY + (above ? -12 : 12)}px) translate(${left ? '-100%' : '0'}, ${above ? '-100%' : '0'})`;
}

function showRegionTooltip(event, region) {
  const parent = parentRegion(region);
  const name = parent ? `${parent.name} · ${region.name}` : region.name;
  d3.select('#tooltip').text(`${name} · ${regionRows(region).length} 个群`)
    .style('opacity', 1);
  positionTooltip(event);
}

function drawProvinces(layer) {
  const viewportNode = document.getElementById('mapViewport');
  const tip = document.getElementById('tooltip');
  return layer.selectAll('path').data(BandoriMap.provinces).join('path')
    .attr('class', 'province')
    .attr('id', d => d.id)
    .attr('role', 'button')
    .attr('tabindex', '0')
    .attr('aria-label', d => d.name)
    .attr('d', d => d.d)
    .on('click', (event, d) => selectRegion(d))
    .on('keydown', (event, d) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        selectRegion(d);
      }
    })
    .on('pointerenter', (event, d) => {
      if (event.pointerType !== 'touch' && !viewportNode?.classList.contains('interacting')) showRegionTooltip(event, d);
    })
    .on('pointermove', (event, d) => {
      if (event.pointerType !== 'touch' && !viewportNode?.classList.contains('interacting')) {
        if (tip.style.opacity !== '1') showRegionTooltip(event, d);
        else positionTooltip(event);
      }
    })
    .on('pointerleave', () => d3.select('#tooltip').style('opacity', 0));
}

function clickBadge(event, region, x, y) {
  event.stopPropagation();
  if (State.invertCtrlBubble ? event.ctrlKey : !event.ctrlKey) showMapBubble(region, x, y);
  else selectRegion(region);
}

function layoutProvinceBadges(fitScale) {
  // 手机全图上的原始徽标仅有 7–9px。扩大后按圆心间距避让，只在布局或数据变化时计算。
  const scale = Math.max(1, Math.min(2.35, 0.82 / fitScale));
  const offsets = { sh: [16, -10], hk: [20, -8], mc: [-14, 12] };
  const badges = [];
  for (const region of BandoriMap.provinces) {
    const count = regionRows(region).length;
    if (!count) continue;
    const [dx, dy] = offsets[region.id] || [0, 0];
    const radius = count > 99 ? 13 : 11;
    badges.push({ region, count, radius, scale, x: region.x + dx, y: region.y + dy });
  }
  for (let pass = 0; pass < 16; pass++) {
    let moved = false;
    for (let i = 0; i < badges.length; i++) {
      const a = badges[i];
      for (let j = i + 1; j < badges.length; j++) {
        const b = badges[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const gap = (a.radius + b.radius + 2) * scale;
        const distanceSquared = dx * dx + dy * dy;
        if (distanceSquared >= gap * gap || !distanceSquared) continue;
        const push = (gap / Math.sqrt(distanceSquared) - 1) / 2;
        a.x -= dx * push;
        a.y -= dy * push;
        b.x += dx * push;
        b.y += dy * push;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return badges;
}

function drawBadge(layer, { region, count, x, y, radius, scale }) {
  if (Math.hypot(region.x - x, region.y - y) > radius * scale) {
    layer.insert('line', ':first-child').attr('class', 'badge-leader')
      .attr('x1', region.x).attr('y1', region.y).attr('x2', x).attr('y2', y);
  }
  const badge = layer.append('g').attr('class', 'count-badge')
    .attr('transform', `translate(${x},${y}) scale(${scale})`)
    .attr('role', 'button')
    .attr('tabindex', '0')
    .attr('aria-label', `${region.name} · ${count} 个群`)
    .on('click', event => clickBadge(event, region, x, y))
    .on('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        clickBadge(event, region, x, y);
      }
    });
  badge.append('circle').attr('r', radius);
  badge.append('text').attr('aria-hidden', 'true').attr('text-anchor', 'middle').attr('dy', '0.35em').text(count > 99 ? '99+' : count);
}

// 两个层级均在固定的视口画布上按设备像素绘制。
function viewportCanvas(width, height, className) {
  const canvas = document.createElement('canvas');
  const density = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * density);
  canvas.height = Math.round(height * density);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  canvas.className = className;
  return canvas;
}

// 一张省市共用的离屏底图。根据缩放/拖动方向动态分配余量，尽量减少手势期间重绘。
// 地名和徽标始终按本帧原生分辨率独立绘制，停止手势时用精确变换重绘矢量边界。
function createMotionCache(w, h) {
  let buffer, source, prev;
  function drawMotion(ctx, frame, paint, model) {
    const { transform: { x, y, k }, level, selectedId, colors } = frame;
    const { width, height } = ctx.canvas;
    // 高分屏缩减余量；缓存最多约 24 MB，超出预算或没有离屏上下文则直接绘制。
    const coverage = Math.min(1.4, Math.sqrt(6_000_000 / (width * height)));
    if (coverage < 1.12 || Math.max(width, height) * coverage > 8192) return false;
    if (buffer === undefined) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(width * coverage);
      canvas.height = Math.ceil(height * coverage);
      buffer = canvas.getContext('2d');
    }
    if (!buffer) return false;
    const bw = w * coverage, bh = h * coverage;
    let ratio, sx, sy;
    if (source) {
      ratio = source.k / k;
      sx = source.x - x * ratio;
      sy = source.y - y * ratio;
    }
    // 手势动画帧允许轻微上采样（<=16%），避免连续放大时高频重绘大离屏底图；停止手势立即精绘。
    if (!source || source.ctx !== ctx || source.model !== model || source.colors !== colors || source.level !== level ||
        source.selectedId !== selectedId || ratio < 0.84 || sx < 0 || sy < 0 ||
        sx + w * ratio > bw || sy + h * ratio > bh) {
      const sameScene = prev && prev.ctx === ctx && prev.model === model && prev.level === level;
      const kRatio = sameScene ? k / prev.k : 1;
      if (kRatio > 1.005) {
        // 放大中：把大部分缓冲余量留给更高倍率采样，同时朝缩放焦点偏移减少偏心裁切。
        ratio = 1 + (coverage - 1) * 0.9;
        const maxSx = bw - w * ratio, maxSy = bh - h * ratio;
        const fx = Math.max(0, Math.min(w, (prev.x * k - x * prev.k) / (k - prev.k)));
        const fy = Math.max(0, Math.min(h, (prev.y * k - y * prev.k) / (k - prev.k)));
        sx = maxSx * (1 - fx / w);
        sy = maxSy * (1 - fy / h);
      } else if (kRatio < 0.995) {
        // 缩小中：保持 1:1 采样，将全部 coverage 余量留给周围视野，减少缩小重绘。
        ratio = 1;
        const maxSx = bw - w, maxSy = bh - h;
        const fx = Math.max(0, Math.min(w, (prev.x * k - x * prev.k) / (k - prev.k)));
        const fy = Math.max(0, Math.min(h, (prev.y * k - y * prev.k) / (k - prev.k)));
        sx = maxSx * (fx / w);
        sy = maxSy * (fy / h);
      } else if (sameScene && (x !== prev.x || y !== prev.y)) {
        // 纯拖动：保持 1:1 采样，将 80% 余量预留在前进方向。
        ratio = 1;
        const maxSx = bw - w, maxSy = bh - h;
        const dx = x - prev.x, dy = y - prev.y;
        sx = maxSx * (dx > 0 ? 0.8 : dx < 0 ? 0.2 : 0.5);
        sy = maxSy * (dy > 0 ? 0.8 : dy < 0 ? 0.2 : 0.5);
      } else {
        ratio = 1 + (coverage - 1) * 0.45;
        sx = (bw - w * ratio) / 2;
        sy = (bh - h * ratio) / 2;
      }
      source = { x: x * ratio + sx, y: y * ratio + sy, k: k * ratio, ctx, model, colors, level, selectedId };
      paint(buffer, source, bw, bh, frame, model);
    }
    prev = { x, y, k, ctx, model, level };
    ctx.resetTransform();
    ctx.clearRect(0, 0, width, height);
    const dx = buffer.canvas.width / bw, dy = buffer.canvas.height / bh;
    ctx.drawImage(buffer.canvas, sx * dx, sy * dy, w * ratio * dx, h * ratio * dy, 0, 0, width, height);
    return true;
  }
  drawMotion.observe = (transform, ctx, model, level) => {
    prev = { x: transform.x, y: transform.y, k: transform.k, ctx, model, level };
  };
  drawMotion.invalidate = () => { source = null; prev = null; };
  return drawMotion;
}

function createCityLayer(viewport, width, height, fitScale, drawMotion) {
  const viewportNode = viewport.node();
  const canvas = viewportCanvas(width, height, 'city-layer');
  const ctx = canvas.getContext('2d');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', '点击城市或区县查看群聊，点击数字预览群聊');
  viewportNode.append(canvas);

  const hoverSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  hoverSvg.setAttribute('class', 'city-hover-layer');
  hoverSvg.setAttribute('aria-hidden', 'true');
  const hoverGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  const outlineEl = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  outlineEl.setAttribute('class', 'city-hover');
  hoverGroup.append(outlineEl);
  hoverSvg.append(hoverGroup);
  viewportNode.append(hoverSvg);

  const byId = new Map(citiesById);
  const offsets = { hk: [6, 4], mc: [2, 6] };
  const markers = cityRegions.map(region => {
    const [dx, dy] = offsets[region.id] || [0, 0];
    const name = region.province ? CityMatcher.shortName(region.name) : region.name;
    return { id: region.id, name, dx, dy, x: region.x + dx, y: region.y + dy, count: regionRows(region).length };
  }).sort((a, b) => b.count - a.count);
  const model = {
    w: width, h: height, markers, borders: BandoriMap.provinces, drawMotion,
    regions: cityRegions.map(region => ({ id: region.id, d: region.d, bounds: region.bounds, count: regionRows(region).length })),
    districts: new Map()
  };

  let colors, cached, layout;
  const labelFont = Array.from(document.fonts || []).find(face => face.family.replace(/["']/g, '') === 'Noto Sans SC');
  let fontPending = labelFont?.status === 'unloaded' || labelFont?.status === 'loading';
  const dx = canvas.width / width, dy = canvas.height / height;
  // 利用切到市级前的空闲帧分批预热地名精灵图集，消除首次跨过 3 倍时的集中文字排版卡顿。
  let nextLabel = 0;
  let prewarmHandle = 0;
  function cancelPrewarm() {
    if (!prewarmHandle) return;
    if (typeof cancelIdleCallback === 'function') cancelIdleCallback(prewarmHandle);
    else clearTimeout(prewarmHandle);
    prewarmHandle = 0;
  }
  function schedulePrewarm() {
    if (prewarmHandle || fontPending || nextLabel >= markers.length || !canvas.isConnected) return;
    const run = (deadline) => {
      prewarmHandle = 0;
      if (!canvas.isConnected || fontPending || nextLabel >= markers.length) return;
      if (viewportNode.classList.contains('interacting')) return;
      const budget = typeof deadline?.timeRemaining === 'function' ? Math.min(4, Math.max(1.5, deadline.timeRemaining() - 1)) : 2;
      nextLabel = prewarmMarkerLabels(ctx, markers, colors, dx, dy, nextLabel, budget);
      if (nextLabel < markers.length) schedulePrewarm();
    };
    prewarmHandle = typeof requestIdleCallback === 'function'
      ? requestIdleCallback(run, { timeout: 200 })
      : setTimeout(run, 16);
  }
  function prepareLabels() {
    if (fontPending || nextLabel >= markers.length || cached) return;
    nextLabel = prewarmMarkerLabels(ctx, markers, colors, dx, dy, nextLabel, 2);
    schedulePrewarm();
  }

  function setDistricts(incremental = false) {
    const districts = incremental ? model.districts : new Map();
    let added = false, visible = false;
    for (const parent of State.districtParents) {
      const { id } = parent;
      if (districts.has(id)) continue;
      const rows = State.districtData.get(id);
      if (!rows) continue;
      const regions = rows.map(district => {
        byId.set(district.id, district);
        return { ...district, count: regionRows(district).length };
      });
      districts.set(id, regions);
      added = true;
      // 预取数据可能在切换视口后才到达。只重绘当前层级可见的分包。
      if (cached && districtsVisible(id, cached.level)) {
        const { x, y, k } = cached.transform;
        visible ||= intersects(parent, (-40 - x) / k, (-40 - y) / k, (width + 40 - x) / k, (height + 40 - y) / k);
      }
    }
    if (incremental && !added) return false;
    model.districts = districts;
    const districtMarkers = [];
    for (const rows of districts.values()) {
      for (const { id, parentId, name, x, y, count } of rows) {
        districtMarkers.push({ id, parentId, name, x, y, count });
      }
    }
    model.markers = markers.concat(districtMarkers.sort((a, b) => b.count - a.count));
    if (incremental && !visible) return false;
    drawMotion.invalidate();
    // 分包返回时鼠标可能一直停在市内。保留坐标，在新边界绘制后重新命中。
    const pointer = lastPointerEvent;
    clearHover();
    lastPointerEvent = pointer;
    cached = null;
    return true;
  }

  function refreshCounts() {
    for (const region of model.regions) region.count = regionRows(byId.get(region.id)).length;
    for (const marker of markers) marker.count = regionRows(byId.get(marker.id)).length;
    markers.sort((a, b) => b.count - a.count);
    setDistricts();
  }

  function districtLevel(transform) {
    return transform.k >= fitScale * CONFIG.DISTRICT_ZOOM ? 2 : 1;
  }

  function refresh() {
    const style = getComputedStyle(canvas);
    const color = key => style.getPropertyValue('--md-sys-color-' + key).trim();
    colors = {
      fill: style.getPropertyValue('--pink-1'), empty: style.color, selected: style.getPropertyValue('--pink-4'),
      border: color('surface-container-lowest'), primary: color('primary'),
      onPrimary: color('on-primary'), text: color('on-surface'),
      outline: color('outline-variant'), insetText: color('on-surface-variant'),
      font: style.fontFamily
    };
    nextLabel = 0;
  }

  function update(transform, settled) {
    const selectedId = State.selectedRegion?.id;
    if (cached && cached.transform === transform && cached.colors === colors && cached.fontPending === fontPending &&
        cached.selectedId === selectedId && (cached.settled || !settled)) return;
    const frame = { transform, colors, selectedId, level: districtLevel(transform), settled, fontPending };
    layout = paintCityFrame(ctx, model, frame);
    cached = frame;
    if (lastPointerEvent && !hovered && !hoverRaf && settled) updateHover();
  }

  function destroy() {
    cancelPrewarm();
    clearHover();
    canvas.remove();
    hoverSvg.remove();
  }

  function hit(event) {
    if (!cached) return;
    const [x, y] = d3.pointer(event, viewportNode);
    const point = cached.transform.invert([x, y]);
    const level = cached.level;
    const marker = hitCityMarker(layout, x, y);
    if (marker) {
      const region = byId.get(marker.id);
      if (region && (!region.parentId || districtsVisible(region.parentId, level))) return { region, badge: marker.badge };
    }
    const contains = region => intersects(region, ...point, ...point) && ctx.isPointInPath(regionPath(region), ...point);
    // 快速路径：优先检测上一次命中的区域，常见指针移动 O(1) 返回。
    if (hovered) {
      if (hovered.parentId) {
        if (model.districts.has(hovered.parentId) && districtsVisible(hovered.parentId, level) && contains(hovered)) return { region: hovered };
      } else if ((!model.districts.has(hovered.id) || !districtsVisible(hovered.id, level)) && contains(hovered)) {
        return { region: hovered };
      }
    }
    for (const region of cityRegions) {
      if (!contains(region)) continue;
      if (districtsVisible(region.id, level)) {
        const district = model.districts.get(region.id)?.find(contains);
        if (district) return { region: byId.get(district.id) };
      }
      return { region };
    }
  }

  // 悬停只改独立叠层中的一个高亮轮廓，按帧合并指针事件，手势期间跳过命中测试。
  let hovered = null;
  let hoverRaf = 0;
  let lastPointerEvent = null;
  function clearHover() {
    if (hoverRaf) {
      cancelAnimationFrame(hoverRaf);
      hoverRaf = 0;
    }
    lastPointerEvent = null;
    if (!hovered) return;
    hovered = null;
    outlineEl.removeAttribute('d');
    canvas.style.cursor = '';
    d3.select('#tooltip').style('opacity', 0);
  }
  canvas.onpointerleave = clearHover;
  canvas.onpointermove = event => {
    if (event.pointerType === 'touch' || viewportNode.classList.contains('interacting')) return;
    lastPointerEvent = { clientX: event.clientX, clientY: event.clientY };
    if (!hoverRaf) hoverRaf = requestAnimationFrame(updateHover);
  };
  function updateHover() {
    hoverRaf = 0;
    const ev = lastPointerEvent;
    if (!ev || viewportNode.classList.contains('interacting')) return;
    const region = hit(ev)?.region;
    if (!region) return clearHover();
    if (region === hovered) return positionTooltip(ev);
    hovered = region;
    canvas.style.cursor = 'pointer';
    const t = cached.transform;
    hoverGroup.setAttribute('transform', `translate(${t.x},${t.y}) scale(${t.k})`);
    outlineEl.setAttribute('d', region.d);
    showRegionTooltip(ev, region);
  }
  canvas.onclick = event => {
    const target = hit(event);
    if (target?.badge) clickBadge(event, target.region, target.badge.x, target.badge.y);
    else if (target) selectRegion(target.region);
  };

  refresh();
  if (State.districtData.size) setDistricts();
  // 只为最终字体生成图集。下载期间先直接绘字，已缓存字体无需再重绘。
  if (fontPending) labelFont.load().catch(() => { /* 保留系统字体。 */ }).then(() => {
    fontPending = false;
    if (!canvas.isConnected) return;
    if (cached && viewportNode.classList.contains('city-mode') && !viewportNode.classList.contains('interacting')) {
      update(d3.zoomTransform(viewportNode), true);
    } else if (!cached) {
      schedulePrewarm();
    }
  });
  else schedulePrewarm();
  return { update, refresh, refreshCounts, setDistricts, clearHover, destroy, prepareLabels };
}

// 省级底图与 SVG 的徽标和命中路径使用同一个变换。
function createProvinceLayer(svgEl, width, height, drawMotion) {
  if (!window.Path2D) return null;
  const layer = svgEl.parentElement;
  layer.querySelector('.province-cache')?.remove();
  const canvas = viewportCanvas(width, height, 'province-cache');
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const dx = canvas.width / width, dy = canvas.height / height;
  const provList = BandoriMap.provinces;
  const hainan = provinces.get('海南');
  let colors;
  function update(transform, settled = true) {
    if (settled || !drawMotion(ctx, { transform, colors }, paint)) {
      paint(ctx, transform, width, height);
      if (settled) drawMotion.observe?.(transform, ctx, undefined, undefined);
    } else {
      const { x, y, k } = transform;
      ctx.setTransform(k * dx, 0, 0, k * dy, x * dx, y * dy);
      ctx.lineWidth = 1.1;
    }
  }
  function paint(ctx, { x, y, k }, width, height) {
    const { canvas } = ctx;
    const dx = canvas.width / width, dy = canvas.height / height;
    const { fill, stroke } = colors;
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(k * dx, 0, 0, k * dy, x * dx, y * dy);
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineJoin = 'bevel';
    // 与 SVG 的 .province 保持一致，交互和静止时都按地图坐标描边。
    ctx.lineWidth = 1.1;
    const left = -x / k, top = -y / k;
    const right = (width - x) / k, bottom = (height - y) / k;
    const visible = [];
    for (let i = 0, n = provList.length; i < n; i++) {
      const province = provList[i];
      const b = province.bounds;
      if (b[0] > right || b[2] < left || b[1] > bottom || b[3] < top) continue;
      visible.push(getProvincePath(province));
    }
    for (let i = 0, n = visible.length; i < n; i++) ctx.fill(visible[i]);
    for (let i = 0, n = visible.length; i < n; i++) ctx.stroke(visible[i]);
    // 重绘南海插图区域内的岛礁填充，避免省界描边吞没细小岛屿。
    if (850 <= right && 946 >= left && 540 <= bottom && 690 >= top) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(850, 540, 96, 150);
      ctx.clip();
      const islands = getProvincePath(hainan);
      ctx.strokeStyle = fill;
      ctx.lineWidth = 0.65;
      ctx.fill(islands);
      ctx.stroke(islands);
      ctx.restore();
    }
  }
  function refresh() {
    const style = getComputedStyle(layer);
    colors = {
      fill: style.getPropertyValue('--pink-1'),
      stroke: style.getPropertyValue('--md-sys-color-surface-container-lowest')
    };
  }
  refresh();
  layer.prepend(canvas);
  layer.classList.add('cached');
  return { refresh, update };
}

function bindMapZoom(viewport, svgEl, fitScale, width, height, centerX, visibleHeight, offsetX, offsetY, cache, updateLevel) {
  const node = viewport.node();
  let frame = 0;
  let animFrame = 0;
  let animationTarget = null;
  const geometry = svgEl.firstElementChild;

  function cancelZoomAnim() {
    if (animFrame) {
      cancelAnimationFrame(animFrame);
      animFrame = 0;
    }
    animationTarget = null;
  }

  let settledSvgTransform = null;
  function paint(settled) {
    frame = 0;
    const transform = d3.zoomTransform(node);
    if (!updateLevel(transform, settled)) {
      if (settled || !settledSvgTransform) {
        settledSvgTransform = transform;
        if (svgEl.style.transform) svgEl.style.transform = '';
        geometry.setAttribute('transform', transform.toString());
      } else {
        // 省级手势期间用 GPU 合成位移/缩放 SVG 徽标层，避免每帧触发 SVG 重排与文字重栅格化。
        const s = transform.k / settledSvgTransform.k;
        const tx = transform.x - settledSvgTransform.x * s;
        const ty = transform.y - settledSvgTransform.y * s;
        svgEl.style.transform = `translate3d(${tx}px,${ty}px,0) scale(${s})`;
      }
      cache?.update(transform, settled);
    } else if (svgEl.style.transform) {
      svgEl.style.transform = '';
      settledSvgTransform = null;
    }
    const bubble = State.activeBubbleState;
    if (bubble) placeMapBubble(bubble.anchorX, bubble.anchorY, transform);
  }

  // 预留侧栏下的拖动空间。
  const padX = Math.max(offsetX, width - offsetX - CONFIG.BASE_WIDTH * fitScale) / fitScale + 180;
  const padY = Math.max(offsetY / fitScale, 0) + 120;
  const bottomPadY = padY + Math.max((height - visibleHeight) / fitScale, 0);

  const zoom = d3.zoom()
    .extent([[0, 0], [width, visibleHeight]])
    .scaleExtent([fitScale, Math.max(fitScale * 48, 64)])
    .clickDistance(3)
    .translateExtent([[-padX, -padY], [CONFIG.BASE_WIDTH + padX, CONFIG.BASE_HEIGHT + bottomPadY]])
    .on('start', ({ sourceEvent }) => {
      if (sourceEvent) {
        cancelZoomAnim();
        node.classList.add('interacting');
        d3.select('#tooltip').style('opacity', 0);
        document.getElementById('refreshApiBtn')?.classList.remove('show');
        // 用户主动滚轮放大或双指缩放时提前后台预加载市级地图资源，消除跨 3 倍时的卡顿。
        if (!citySupportReady && !citySupportPromise &&
            ((sourceEvent.type === 'wheel' && sourceEvent.deltaY < 0) ||
             (sourceEvent.touches && sourceEvent.touches.length >= 2))) {
          ensureCitySupport();
        }
      }
    })
    .on('zoom', ({ sourceEvent }) => {
      // 连续滚轮共用一次 start，用户随时可以接管正在进行的按钮动画。
      if (sourceEvent && animationTarget) cancelZoomAnim();
      if (!frame) frame = requestAnimationFrame(() => paint(false));
    })
    .on('end', () => {
      // D3 的程序化变换在同一任务内发出 zoom 和 end，最后一帧只绘制一次。
      if (frame) cancelAnimationFrame(frame);
      if (!animationTarget) node.classList.remove('interacting');
      paint(!animationTarget);
    });

  function animateTo(target, duration = 180) {
    cancelZoomAnim();
    const start = d3.zoomTransform(node);
    const constrainedTarget = zoom.constrain()(target, [[0, 0], [width, visibleHeight]], zoom.translateExtent());
    if (start.k === constrainedTarget.k && start.x === constrainedTarget.x && start.y === constrainedTarget.y) {
      if (node.classList.contains('interacting')) viewport.call(zoom.transform, constrainedTarget);
      return;
    }
    animationTarget = constrainedTarget;
    const startTime = performance.now();
    const cx = centerX, cy = visibleHeight / 2;
    const startCenter = start.invert([cx, cy]);
    const targetCenter = constrainedTarget.invert([cx, cy]);
    const logRatio = Math.log(constrainedTarget.k / start.k);
    node.classList.add('interacting');
    d3.select('#tooltip').style('opacity', 0);
    const step = (now) => {
      const t = Math.min(1, Math.max(0, (now - startTime) / duration));
      const ease = 1 - Math.pow(1 - t, 3);
      const nextK = start.k * Math.exp(logRatio * ease);
      const mx = startCenter[0] + (targetCenter[0] - startCenter[0]) * ease;
      const my = startCenter[1] + (targetCenter[1] - startCenter[1]) * ease;
      const next = t < 1
        ? d3.zoomIdentity.translate(cx - mx * nextK, cy - my * nextK).scale(nextK)
        : constrainedTarget;
      if (t === 1) animationTarget = null;
      viewport.call(zoom.transform, next);
      if (t < 1) {
        animFrame = requestAnimationFrame(step);
      } else {
        animFrame = 0;
      }
    };
    animFrame = requestAnimationFrame(step);
  }

  zoom.animateTo = animateTo;
  zoom.cancelAnim = cancelZoomAnim;
  // 连点时从上一个目标累加档位，动画仍从屏幕上的实际位置平滑衔接。
  zoom.targetTransform = () => animationTarget || d3.zoomTransform(node);

  viewport.call(zoom).on('dblclick.zoom', null);
  return zoom;
}

function renderChinaMap() {
  const mapEl = document.getElementById('map');
  const svgEl = document.getElementById('mapSvg');
  if (!mapEl || !svgEl) return;

  const w = mapEl.clientWidth || window.innerWidth;
  const h = mapEl.clientHeight || window.innerHeight;
  State.mapViewState?.destroy();
  svgEl.innerHTML = '';

  const card = document.getElementById('selectedCard');
  const mobile = Utils.isMobileViewport();
  const compactDesktop = !mobile && State.compactMap;
  const footer = document.getElementById('siteFooter');
  const footerGap = !mobile && footer && !footer.classList.contains('site-footer-hidden') ? 36 : 0;
  const visibleHeight = mobile ? Math.max(h * 0.36, card.offsetTop)
    : compactDesktop ? Math.max(h * 0.5, document.getElementById('controlCard').offsetTop) : Math.max(h * 0.5, h - footerGap);
  const visibleWidth = compactDesktop ? card.offsetLeft : w;
  const centerX = visibleWidth / 2;
  // 宽屏按两边面板之间的空间容纳所有省级徽标，保留地图边缘可拖动的余量。
  let fitScale = Math.min(visibleWidth / CONFIG.BASE_WIDTH, visibleHeight / CONFIG.BASE_HEIGHT) * 0.95;
  let mapCenterX = CONFIG.BASE_WIDTH / 2;
  if (!State.compactMap) {
    const anchors = BandoriMap.provinces.map(province => province.x);
    const left = Math.min(...anchors), right = Math.max(...anchors);
    const panelGap = card.offsetLeft - (w - card.offsetLeft);
    fitScale = Math.min(fitScale, (panelGap - 24) / (right - left + 36));
    mapCenterX = (left + right) / 2;
  }
  const offsetX = centerX - mapCenterX * fitScale;
  const offsetY = (visibleHeight - CONFIG.BASE_HEIGHT * fitScale) / 2;

  const viewport = d3.select('#mapViewport');
  const g = d3.select(svgEl).append('g');
  const inset = g.append('g').attr('class', 'map-inset');
  inset.append('rect').attr('x', 850).attr('y', 540).attr('width', 96).attr('height', 150).attr('rx', 6);
  inset.append('text').attr('x', 898).attr('y', 682).text('南海诸岛');

  const provincePaths = drawProvinces(g.append('g'));
  const badgeLayer = g.append('g').attr('class', 'count-layer');
  function renderProvinceBadges() {
    badgeLayer.selectAll('*').remove();
    for (const badge of layoutProvinceBadges(fitScale)) drawBadge(badgeLayer, badge);
  }
  renderProvinceBadges();

  const drawMotion = createMotionCache(w, h);
  const cache = createProvinceLayer(svgEl, w, h, drawMotion);
  let cityLayer;
  let cityMode = false;
  let districtMode = false;
  let lastSelection = State.selectedRegion;
  let hintLevel = 0;
  const scaleLayer = svgEl.parentElement;
  const viewportNode = viewport.node();
  scaleLayer.classList.remove('city-mode', 'district-mode');
  viewportNode.classList.remove('city-mode', 'district-mode');
  provincePaths.classed('selected', d => d === lastSelection);

  let zoom;
  function ensureCityLayer() {
    if (!cache || cityLayer || !citySupportReady) return;
    cityLayer = createCityLayer(viewport, w, h, fitScale, drawMotion);
  }

  function highlight() {
    if (lastSelection === State.selectedRegion) return;
    lastSelection = State.selectedRegion;
    provincePaths.classed('selected', d => d === State.selectedRegion);
    if (cityMode && cityLayer) cityLayer.update(d3.zoomTransform(viewportNode), true);
  }

  function updateLevel(transform, settled) {
    if (cache && !citySupportReady && !citySupportPromise && transform.k > fitScale * 1.1) {
      ensureCitySupport();
    }
    const showCities = !!cache && citySupportReady && transform.k >= fitScale * CONFIG.CITY_ZOOM;
    const showDistricts = showCities && transform.k >= fitScale * CONFIG.DISTRICT_ZOOM;
    if (cache && citySupportReady && transform.k >= fitScale * CONFIG.CITY_ZOOM / 2) {
      if (!cityLayer) ensureCityLayer();
      if (!showCities) cityLayer.prepareLabels();
      if (transform.k >= fitScale * (CONFIG.CITY_ZOOM - 1)) ensureDistrictsForView(transform, w, h, fitScale);
    }
    if (showCities !== cityMode || showDistricts !== districtMode) {
      cityMode = showCities;
      districtMode = showDistricts;
      hideMapBubble();
      d3.select('#tooltip').style('opacity', 0);
      // 一次跨过两层时直接返回省份，重庆区县则在整个市级视图保持选中。
      let region = State.selectedRegion;
      if (region?.parentId && (!cityMode || (!districtMode && region.parentId !== 'cq'))) {
        region = parentRegion(region);
      }
      if (!cityMode && region?.province) region = parentRegion(region);
      if (region !== State.selectedRegion) selectRegion(region);
      scaleLayer.classList.toggle('city-mode', cityMode);
      scaleLayer.classList.toggle('district-mode', districtMode);
      viewportNode.classList.toggle('city-mode', cityMode);
      viewportNode.classList.toggle('district-mode', districtMode);
    }
    const level = districtMode ? 2 : cityMode ? 1 : 0;
    if (settled && hintLevel !== level) {
      hintLevel = level;
      updateMapHint();
    }
    if (cityMode && cityLayer) cityLayer.update(transform, settled);
    return cityMode;
  }

  zoom = bindMapZoom(viewport, svgEl, fitScale, w, h, centerX, visibleHeight, offsetX, offsetY, cache, updateLevel);
  zoom.on('start.hover', () => cityLayer?.clearHover());
  const refreshColors = () => {
    cache?.refresh();
    cityLayer?.refresh();
    const transform = d3.zoomTransform(viewportNode);
    if (cityMode && cityLayer) cityLayer.update(transform, true);
    else cache?.update(transform);
  };
  const previous = State.mapViewState;
  let transform = d3.zoomIdentity.translate(offsetX, offsetY).scale(fitScale);
  // 改变窗口大小时保持已放大区域的中心点和相对倍率。
  if (previous) {
    const old = d3.zoomTransform(viewportNode);
    const ratio = old.k / previous.baseScale;
    if (ratio > 1) {
      const [x, y] = old.invert(previous.center);
      const scale = Math.min(fitScale * ratio, zoom.scaleExtent()[1]);
      transform = d3.zoomIdentity.translate(centerX, visibleHeight / 2).scale(scale).translate(-x, -y);
    }
  }
  State.mapViewState = {
    viewport, zoom, highlight, refreshColors, destroy: () => {
      zoom.cancelAnim?.();
      viewportNode.classList.remove('interacting');
      cityLayer?.destroy();
    },
    refreshData() {
      renderProvinceBadges();
      cityLayer?.refreshCounts();
      const current = d3.zoomTransform(viewportNode);
      updateLevel(current, !viewportNode.classList.contains('interacting'));
    },
    onCitySupportReady() {
      const current = d3.zoomTransform(viewportNode);
      if (current.k >= fitScale * CONFIG.CITY_ZOOM / 2) {
        updateLevel(current, !viewportNode.classList.contains('interacting'));
      }
    },
    districtsReady() {
      if (cityLayer?.setDistricts(true) && cityMode) {
        cityLayer.update(d3.zoomTransform(viewportNode), !viewportNode.classList.contains('interacting'));
      }
    },
    width: w, height: h, density: window.devicePixelRatio || 1, center: [centerX, visibleHeight / 2],
    baseScale: fitScale, baseTranslate: [offsetX, offsetY]
  };
  viewport.call(zoom.transform, transform);
}

// ==========================================
// 6. 数据请求 (Data Fetching)
// ==========================================
async function readDistricts(parentId) {
  const key = `districts/${parentId}.json`;
  if (location.protocol !== 'file:') {
    try {
      const response = await fetch(`./${key}?v=1`);
      if (response.ok) {
        const rows = await response.json();
        if (Array.isArray(rows) && rows.length) return rows;
      }
    } catch {
      // 静态服务缺少分包或返回了 HTML 时，改用随站点提供的边界。
    }
  }
  await loadScriptOnce('./local-data.js?v=2');
  return globalThis.BandoriLocalData[key]();
}

function indexCitiesAndDistricts() {
  State.cityGroupsMap = new Map();
  State.rowCities = new Map();
  State.districtGroupsMap = new Map();
  State.rowDistricts = new Map();
  if (!citySupportReady) return;

  for (const item of State.bandoriRows) {
    const key = item.type === 'non-regional'
      ? '__non_regional__'
      : Utils.normalizeProvinceName(item.province);
    if (!key) continue;

    // 城市索引只引用已经去重的原记录，省级及全局列表仍保留未匹配的群。
    const city = matchCity(item, key);
    if (city) {
      State.rowCities.set(item, city);
      if (!State.cityGroupsMap.has(city.id)) State.cityGroupsMap.set(city.id, []);
      State.cityGroupsMap.get(city.id).push(item);
    }
    // 区县归属只影响下一级及文字搜索。直辖市直接从省级记录匹配。
    const district = matchDistrict(item, city?.id || provinces.get(key)?.id);
    if (!district) continue;
    State.rowDistricts.set(item, district);
    if (!State.districtGroupsMap.has(district.id)) State.districtGroupsMap.set(district.id, []);
    State.districtGroupsMap.get(district.id).push(item);
  }

  // 群数门槛只在数据更新时变化。手势期间只遍历符合条件的少量城市。
  State.districtParents = cityRegions.filter(region => BandoriMap.districts[region.id] &&
    (!region.province || regionRows(region).length > CONFIG.DISTRICT_GROUP_THRESHOLD));
}

function ensureCitySupport() {
  if (citySupportReady) return Promise.resolve(true);
  if (citySupportPromise) return citySupportPromise;
  // 按需进入市级/搜索时并行预载完整字体，避免首次跨入市级视图后因字体迟到触发二次全量重绘。
  const mapFont = Array.from(document.fonts || []).find(face => face.family.replace(/["']/g, '') === 'Noto Sans SC');
  if (mapFont && mapFont.status === 'unloaded') mapFont.load().catch(() => {});
  citySupportPromise = Promise.all([
    loadScriptOnce('./cities-data.js?v=3'),
    loadScriptOnce('./locations.js?v=1'),
    loadScriptOnce('./city-matcher.js?v=6'),
    loadScriptOnce('./city-renderer.js?v=11'),
  ]).then(() => {
    subdivided = new Set(BandoriMap.cities.map(c => c.province));
    matchCity = CityMatcher.create(BandoriMap.cities);
    cityRegions = [...BandoriMap.cities, ...BandoriMap.provinces.filter(p => !subdivided.has(p.name))];
    citiesById = new Map(cityRegions.map(region => [region.id, region]));
    matchDistrict = CityMatcher.createDistrictMatcher(Object.entries(BandoriMap.districts).flatMap(
      ([parentId, names]) => Object.entries(names).map(([id, name]) => ({ id, name, parentId }))
    ));
    citySupportReady = true;
    indexCitiesAndDistricts();
    State.mapViewState?.onCitySupportReady?.();
    if (State.selectedRegion || State.globalSearchEnabled) {
      renderCurrentDetail();
    }
    return true;
  }).catch((error) => {
    console.warn('市级地图资源加载失败', error);
    citySupportPromise = null;
    return false;
  });
  return citySupportPromise;
}

function ensureDistrictsForView(transform, width, height, fitScale) {
  if (!citySupportReady || !BandoriMap.districts) return;
  const needAll = transform.k >= fitScale * (CONFIG.DISTRICT_ZOOM * 0.65);
  const pad = 256;
  const { x, y, k } = transform;
  const left = (-x - pad) / k, top = (-y - pad) / k;
  const right = left + (width + 2 * pad) / k, bottom = top + (height + 2 * pad) / k;

  for (const region of State.districtParents) {
    const parentId = region.id;
    if (!needAll && parentId !== 'cq') continue;
    if (State.districtData.has(parentId) || State.loadingDistrictParents.has(parentId)) continue;
    if (!boundsIntersect(region, left, top, right, bottom)) continue;
    loadDistrict(parentId);
  }
}

// 边界与群聊数据无关。保留已加载的几何和在途请求，按当前门槛取用，同一帧合并更新。
let districtFrame = 0;
async function loadDistrict(parentId) {
  State.loadingDistrictParents.add(parentId);
  try {
    const rows = await readDistricts(parentId);
    State.districtData.set(parentId, rows.map(row => ({ ...row, parentId })));
    if (!districtFrame) {
      districtFrame = requestAnimationFrame(() => {
        districtFrame = 0;
        State.mapViewState?.districtsReady();
      });
    }
  } catch (error) {
    console.warn(`无法加载${citiesById.get(parentId)?.name || parentId}区县边界，保留全市视图`, error);
  } finally {
    State.loadingDistrictParents.delete(parentId);
  }
}

let latestGroupRequest = 0;
async function reloadBandoriData(requests = startGroupRequests(true)) {
  const requestId = ++latestGroupRequest;
  await resolveGroupRequests(requests, (rows, source) => {
    // 手动刷新优先于仍在进行的冷启动。刷新时保留已有数据直到得到最终结果。
    if (requestId !== latestGroupRequest) return;
    if (!rows.length && State.bandoriRows.length) return;
    applyGroupData(rows, source);
  }, !State.bandoriRows.length);
}

function applyGroupData(rows, source) {
  d3.select('#tooltip').style('opacity', 0);
  State.bandoriRows = rows;
  State.currentDataSource = source;
  State.provinceGroupsMap = new Map();

  rows.forEach(item => {
    item._nameStr = String(item.name || '');
    item._typeText = Utils.groupTypeText(item.type);
    const province = item.type === 'non-regional' ? '' : (item.province || '');
    item._searchText = [item._nameStr, item.info, province].join('\n').toLowerCase();
    item._ts = new Date(item.created_at || 0).getTime() || 0;
    const key = item.type === 'non-regional'
      ? '__non_regional__'
      : Utils.normalizeProvinceName(item.province);
    if (!key) return;
    if (!State.provinceGroupsMap.has(key)) State.provinceGroupsMap.set(key, []);
    State.provinceGroupsMap.get(key).push(item);
  });

  indexCitiesAndDistricts();
  const eligible = region => !region?.parentId || State.districtParents.some(r => r.id === region.parentId);
  if (!eligible(State.selectedRegion)) {
    selectRegion(parentRegion(State.selectedRegion));
  } else if (State.selectedRegion || State.globalSearchEnabled) {
    renderCurrentDetail();
  } else {
    renderSummary(source);
  }
  State.mapViewState?.refreshData();
  const bubble = State.activeBubbleState;
  if (!eligible(bubble?.region)) hideMapBubble();
  else if (bubble) showMapBubble(bubble.region, bubble.anchorX, bubble.anchorY);
}

// ==========================================
// 7. 全局事件绑定 (Event Listeners)
// ==========================================
function bindAllStaticEvents() {
  // 1. 复制功能 (事件委托)
  document.addEventListener('click', async (e) => {
    const linkTrigger = e.target.closest('.copy-number[data-href]');
    if (linkTrigger) {
      const href = linkTrigger.getAttribute('data-href');
      if (href) window.open(href, '_blank', 'noopener,noreferrer');
      return;
    }

    const trigger = e.target.closest('.copy-btn, .copy-number, .map-bubble-item');
    if (!trigger) return;
    
    const text = decodeURIComponent(trigger.getAttribute('data-copy') || '');
    if (!text) return;

    const copied = await Utils.copyText(text);
    if (!copied) return;
    const targetEl = trigger.querySelector('.bubble-id') || trigger;
    if (targetEl.dataset.origText === undefined) {
      targetEl.dataset.origText = targetEl.textContent;
    }
    clearTimeout(copyResetTimers.get(targetEl));
    targetEl.textContent = '已复制';
    if (trigger.classList.contains('copy-btn')) trigger.classList.add('copied');
    copyResetTimers.set(targetEl, setTimeout(() => {
      if (targetEl.dataset.origText !== undefined) {
        targetEl.textContent = targetEl.dataset.origText;
        delete targetEl.dataset.origText;
      }
      if (trigger.classList.contains('copy-btn')) trigger.classList.remove('copied');
      copyResetTimers.delete(targetEl);
    }, 900));
  });

  // 2. 列表工具栏
  function applyListTools() {
    if (!State.selectedRegion && !State.globalSearchEnabled) {
      selectRegion(null, true);
      return;
    }
    document.getElementById('groupList').scrollTop = 0;
    renderCurrentDetail();
  }

  document.getElementById('searchInput')?.addEventListener('input', (e) => {
    if (!citySupportReady) ensureCitySupport();
    State.listQuery = e.target.value.trim().toLowerCase();
    applyListTools();
  });
  document.getElementById('typeFilter')?.addEventListener('change', (e) => {
    State.listType = e.target.value || 'all';
    applyListTools();
  });
  document.getElementById('globalSearchBtn')?.addEventListener('click', () => {
    if (State.globalSearchEnabled) updateSummaryUI(State.currentDataSource);
    else selectRegion(null, true);
  });
  document.getElementById('showProvinceBtn')?.addEventListener('click', () => {
    const parent = parentRegion(State.selectedRegion);
    if (parent) selectRegion(parent);
  });
  document.getElementById('sortBar')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.sort-btn');
    if (!btn) return;
    const field = btn.getAttribute('data-sort-field') || (btn.getAttribute('data-sort') || '').split('_')[0];
    if (field === 'default') State.listSort = 'default';
    else if (field === 'time') State.listSort = State.listSort === 'time_desc' ? 'time_asc' : 'time_desc';
    else if (field === 'name') State.listSort = State.listSort === 'name_asc' ? 'name_desc' : 'name_asc';
    else if (field === 'type') State.listSort = State.listSort === 'type_asc' ? 'type_desc' : 'type_asc';
    updateSortButtonView();
    applyListTools();
  });

  // 3. 地图控制与重置视图
  const stepScale = (factor) => {
    if (!State.mapViewState) return;
    const { viewport, zoom, center } = State.mapViewState;
    const current = zoom.targetTransform();
    const [minK, maxK] = zoom.scaleExtent();
    const targetK = Math.max(minK, Math.min(maxK, current.k * factor));
    if (Math.abs(targetK - current.k) < 1e-4) return;
    const ratio = targetK / current.k;
    const [cx, cy] = center;
    const target = d3.zoomIdentity
      .translate(cx - (cx - current.x) * ratio, cy - (cy - current.y) * ratio)
      .scale(targetK);
    if (zoom.animateTo) zoom.animateTo(target, 160);
    else viewport.call(zoom.scaleBy, factor);
  };

  document.getElementById('zoomInBtn')?.addEventListener('click', () => {
    if (!citySupportReady && !citySupportPromise) ensureCitySupport();
    stepScale(1.35);
  });
  document.getElementById('zoomOutBtn')?.addEventListener('click', () => stepScale(1 / 1.35));
  document.getElementById('resetViewBtn')?.addEventListener('click', () => {
    // 开发者模式连点逻辑
    State.resetClickBurstCount++;
    clearTimeout(State.resetClickBurstTimer);
    State.resetClickBurstTimer = setTimeout(() => State.resetClickBurstCount = 0, 1400);
    
    if (State.resetClickBurstCount >= 6) {
      State.developerModeEnabled = !State.developerModeEnabled;
      State.resetClickBurstCount = 0;
      const btn = document.getElementById('resetViewBtn');
      if (btn) {
         const labelEl = btn.querySelector('.btn-label') || btn;
         labelEl.textContent = State.developerModeEnabled ? '重置（开发者）' : '重置';
         btn.title = State.developerModeEnabled ? '允许右键' : '禁止右键';
      }
    }

    if (State.mapViewState) {
      const { viewport, zoom, baseScale, baseTranslate } = State.mapViewState;
      const target = d3.zoomIdentity.translate(baseTranslate[0], baseTranslate[1]).scale(baseScale);
      if (zoom.animateTo) zoom.animateTo(target, 220);
      else viewport.call(zoom.transform, target);
    }
  });

  // 4. 海外与非地区切换、活动日历按需加载
  customElements?.whenDefined?.('md-filled-tonal-button').then(() => {
    syncToggleButtonState(document.getElementById('overseasToggleBtn'), State.selectedRegion?.name === '海外');
    syncToggleButtonState(document.getElementById('nonRegionalToggleBtn'), State.selectedRegion?.name === '非地区');
  });
  document.getElementById('overseasToggleBtn')?.addEventListener('click', () => {
    if (State.selectedRegion?.name === '海外') updateSummaryUI(State.currentDataSource);
    else selectRegion({ name: '海外' });
  });
  document.getElementById('nonRegionalToggleBtn')?.addEventListener('click', () => {
    if (State.selectedRegion?.name === '非地区') updateSummaryUI(State.currentDataSource);
    else selectRegion({ name: '非地区' });
  });
  const calendarModal = document.getElementById('calendarModal');
  let calendarBooting = false;
  document.getElementById('calendarModalClose')?.addEventListener('click', () => {
    // 日历脚本或 Material 对话框未就绪时，关闭按钮也必须可用。
    if (!globalThis.openBandoriCalendar || !calendarModal?.matches(':defined')) closeDialog(calendarModal);
  });
  document.getElementById('calendarToggleBtn')?.addEventListener('click', async () => {
    if (typeof globalThis.openBandoriCalendar === 'function') return;
    globalThis.__upgradeBandoriDialogs?.();
    const list = document.getElementById('calendarEventList');
    if (list) list.innerHTML = '<div class="calendar-empty">正在加载活动数据…</div>';
    calendarModal.open = true;
    if (calendarBooting) return;
    calendarBooting = true;
    try {
      await loadScriptOnce('./calendar.js?v=8');
      if (calendarModal.open) globalThis.openBandoriCalendar?.();
    } catch (error) {
      console.warn('活动日历脚本加载失败', error);
      if (list) list.innerHTML = '<div class="calendar-empty">活动日历加载失败，请稍后重试。</div>';
    } finally {
      calendarBooting = false;
    }
  });

  // 5. 点击空白处关闭气泡
  document.getElementById('map')?.addEventListener('click', (e) => {
    if (!e.target.closest('#badgeBubble') && !e.target.closest('.count-badge')) hideMapBubble();
  });

  // 6. 刷新数据
  const refreshBtn = document.getElementById('refreshApiBtn');
  refreshBtn?.addEventListener('click', async () => {
    const labelEl = refreshBtn.querySelector('.btn-label') || refreshBtn;
    labelEl.textContent = '刷新中...';
    refreshBtn.disabled = true;
    await reloadBandoriData();
    refreshBtn.disabled = false;
    labelEl.textContent = '刷新数据';
    refreshBtn.classList.remove('show');
  });

  // 7. Intro 与反馈模态框
  document.getElementById('introCloseBtn')?.addEventListener('click', () => setIntroCollapsed(true));
  document.getElementById('introExpandBtn')?.addEventListener('click', () => setIntroCollapsed(false));
  
  function bindSwitch(control, onChange) {
    if (!control) return;
    control.addEventListener('change', () => onChange(control.selected));
    // 组件尚未注册时，标签也能响应点击。注册后 Material 从 selected 属性接管状态。
    control.closest('label')?.addEventListener('click', (event) => {
      if (control.matches(':defined')) return;
      event.preventDefault();
      onChange(control.toggleAttribute('selected'));
    });
  }
  bindSwitch(document.getElementById('invertCtrlSwitch'), (selected) => {
    State.invertCtrlBubble = selected;
    const label = document.getElementById('invertCtrlLabel');
    if (label) label.textContent = State.invertCtrlBubble ? '反转操作（已开启）' : '反转操作（默认关）';
  });

  const themeSwitch = document.getElementById('themeSwitch');
  bindSwitch(themeSwitch, (selected) => setThemePreference(selected ? 'dark' : 'light'));

  themeSwitch?.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    setThemePreference('system');
  });

  const feedbackModal = document.getElementById('feedbackModal');
  document.getElementById('feedbackModalBtn')?.addEventListener('click', () => {
    globalThis.__upgradeBandoriDialogs?.();
    const qrImg = document.getElementById('feedbackQrImg');
    if (qrImg && !qrImg.getAttribute('src') && qrImg.dataset.src) {
      qrImg.src = qrImg.dataset.src;
    }
    if (feedbackModal) feedbackModal.open = true;
  });
  document.getElementById('feedbackModalClose')?.addEventListener('click', () => closeDialog(feedbackModal));

  // 8. 右键菜单拦截
  document.addEventListener('contextmenu', (e) => {
    if (State.developerModeEnabled || e.target.closest('#themeSwitch, #searchInput')) return;
    e.preventDefault();

    if (e.target.closest('#siteFooter')) {
      document.getElementById('siteFooter')?.classList.add('site-footer-hidden');
      return;
    }

    if (refreshBtn) {
      const btnW = refreshBtn.offsetWidth || 128;
      const btnH = refreshBtn.offsetHeight || 44;
      const nextLeft = `${Math.min(Math.max(8, window.innerWidth - btnW - 8), e.clientX + 8)}px`;
      const nextTop = `${Math.min(Math.max(8, window.innerHeight - btnH - 8), e.clientY + 8)}px`;
      const wasOpen = refreshBtn.classList.contains('show');

      if (!wasOpen) refreshBtn.classList.add('instant-place');

      refreshBtn.style.left = nextLeft;
      refreshBtn.style.top = nextTop;
      refreshBtn.classList.add('show');

      if (!wasOpen) {
        void refreshBtn.offsetHeight;
        refreshBtn.classList.remove('instant-place');
      }
    }
  }, true);
  document.addEventListener('click', (e) => {
    if (!e.target.closest?.('#refreshApiBtn')) refreshBtn?.classList.remove('show');
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    // Material 升级前没有原生 dialog 处理 Esc，撤销所有待打开的弹窗。
    document.querySelectorAll('md-dialog:not(:defined)').forEach(dialog => {
      if (dialog.open) dialog.open = false;
    });
    refreshBtn?.classList.remove('show');
    if (State.activeBubbleState) hideMapBubble();
  });

  // 9. 彩蛋逻辑
  let easterClickCount = 0, easterTimer = null;
  document.getElementById('introTitle')?.addEventListener('click', () => {
    easterClickCount++;
    clearTimeout(easterTimer);
    easterTimer = setTimeout(() => easterClickCount = 0, 2600);
    if (easterClickCount >= 10) {
      easterClickCount = 0;
      globalThis.__upgradeBandoriDialogs?.();
      const modal = document.getElementById('easterModal');
      document.getElementById('easterText').textContent = '又到了深夜，我又开始想念户山香澄了。他们都说二次元是假的，但我知道，ksm那句キラキラドキドキ划破次元壁击中我心脏的时候，那种痛觉是真实的。没有ksm的氧气是涩的，没有ksm的太阳是暗的。我现在只要一闭上眼，满脑子全都是星星。医生说我病了，我说对，我得了没有ksm就会死掉的病。如果这个世界上只剩下最后一点星光，那一定是ksm在唱歌。嘿嘿……ksm……我的星星……🤤'; // 简略，不影响逻辑
      if (modal) modal.open = true;
    }
  });
  document.getElementById('easterModalClose')?.addEventListener('click', () => closeDialog(document.getElementById('easterModal')));

  // 10. 移动端防缩放与边缘回弹 (Passive 事件优化)
  document.addEventListener('touchmove', (e) => { if (Utils.isMobileViewport() && e.touches.length >= 2 && !e.target.closest('#map')) e.preventDefault(); }, { passive: false });
  ['gesturestart', 'gesturechange'].forEach(evt => document.addEventListener(evt, (e) => { if (Utils.isMobileViewport() && !e.target.closest('#map')) e.preventDefault(); }, { passive: false }));
}

// ==========================================
// 8. 初始化 (Initialization)
// ==========================================
async function init() {
  initThemePreference();
  bindAllStaticEvents(); // 仅绑定一次
  bindMobileSheetResize();
  applyMobileModeLayout();
  renderChinaMap(); // 首屏立即绘制省级底图，不等待远程 API
  // 先下载地图与本地数据。基础按钮可直接响应，Material 组件在后台升级。
  loadScriptOnce('./vendor/map-ui.min.js?v=3').catch(error => console.warn('界面组件加载失败', error));
  const logo = document.getElementById('introLogo');
  logo.src = logo.dataset.src;
  // 第三方计数器在本地资源加载后再发起，隐藏下载期间的破图占位。
  const loadCounter = () => {
    const counter = document.getElementById('introCounter');
    if (counter && !counter.getAttribute('src') && counter.dataset.src) {
      counter.onload = () => counter.classList.add('loaded');
      counter.src = counter.dataset.src;
    }
  };
  window.addEventListener('load', () => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(loadCounter, { timeout: 2500 });
    else setTimeout(loadCounter, 300);
  }, { once: true });
  const pending = initialGroupRequests;
  initialGroupRequests = null;
  await reloadBandoriData(pending);
}

// 首屏可能收到相同尺寸的 resize。手势期间替换 SVG 会让后续触摸事件丢失。
function resizeMap() {
  const view = State.mapViewState;
  const map = document.getElementById('map');
  if (!view) return applyMobileModeLayout();
  if (map.clientWidth === view.width && map.clientHeight === view.height &&
      (window.devicePixelRatio || 1) === view.density) return;
  if (view.viewport.classed('interacting')) {
    view.zoom.on('end.resize', () => {
      view.zoom.on('end.resize', null);
      requestAnimationFrame(resizeMap);
    });
    return;
  }
  applyMobileModeLayout();
  renderChinaMap();
}

window.addEventListener('resize', Utils.debounce(resizeMap, 150));

init();
