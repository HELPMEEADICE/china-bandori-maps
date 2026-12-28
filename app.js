// ==========================================
// 1. 常量与全局状态管理 (State Management)
// ==========================================
const CONFIG = {
  BASE_WIDTH: 960,
  BASE_HEIGHT: 700,
  CITY_ZOOM: 3, // 相对于初始全图的倍率
  DISTRICT_ZOOM: 8,
  DISTRICT_GROUP_THRESHOLD: 5, // 普通城市的全市群数必须严格大于此值
  API_URL: 'https://mapapi.enldm.cyou/api/bandori',
  FALLBACK_URLS: ['./bandori.json'],
  POLYMERIZATION_URL: './bandori_polymerization.json'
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

const loadedScripts = new Map();
function loadScriptOnce(src) {
  if (loadedScripts.has(src)) return loadedScripts.get(src);
  const promise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loadedScripts.delete(src);
      reject(new Error(`无法加载脚本: ${src}`));
    };
    document.head.append(script);
  });
  loadedScripts.set(src, promise);
  return promise;
}

const State = {
  bandoriRows: [],
  provinceGroupsMap: new Map(),
  cityGroupsMap: new Map(),
  rowCities: new Map(),
  districts: [],
  districtGroupsMap: new Map(),
  rowDistricts: new Map(),
  loadedDistrictParents: new Set(),
  loadingDistrictParents: new Set(),
  dataGeneration: 0,
  selectedRegion: null,
  mapViewState: null,
  
  // UI 状态
  selectedCardAnimToken: 0,
  introAnimToken: 0,
  introCleanupCancel: null,
  lastMobileViewport: null,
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
  currentDataSource: 'none',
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
const pinyinCollator = new Intl.Collator('zh-CN-u-co-pinyin');
const zhCollator = new Intl.Collator('zh-CN');
const copyResetTimers = new WeakMap();

function clampMobileSheetHeight(height) {
  const available = (document.getElementById('map').clientHeight || window.innerHeight) - 32;
  return Math.max(Math.round(available * 0.28), Math.min(Math.floor(available * 0.82), height));
}

function applyMobileModeLayout() {
  const map = document.getElementById('map');
  const card = document.getElementById('selectedCard');
  const actions = document.getElementById('mobileSheetActions');
  const handle = document.getElementById('mobileSheetHandle');
  const controlCard = document.getElementById('controlCard');
  if (!map || !card || !actions || !handle || !controlCard) return;

  const buttons = ['overseasToggleBtn', 'nonRegionalToggleBtn', 'calendarToggleBtn']
    .map(id => document.getElementById(id)).filter(Boolean);
  const isMobile = Utils.isMobileViewport();
  const viewportChanged = State.lastMobileViewport !== isMobile;
  State.lastMobileViewport = isMobile;

  if (isMobile) {
    if (handle.parentElement !== card) card.insertBefore(handle, actions);
    for (const button of buttons) {
      if (button.parentElement !== actions) actions.appendChild(button);
      button.classList.add('mobile-inside');
    }
    controlCard.classList.add('mobile-hidden');
    if (viewportChanged) {
      setIntroCollapsed(true, { animate: false });
    }
    card.style.height = State.mobileSheetHeightPx === null ? '' :
      `${clampMobileSheetHeight(State.mobileSheetHeightPx)}px`;
  } else {
    for (const button of buttons) {
      if (button.parentElement !== map) map.insertBefore(button, controlCard);
      button.classList.remove('mobile-inside');
    }
    if (handle.parentElement !== map) map.insertBefore(handle, controlCard);
    controlCard.classList.remove('mobile-hidden');
    card.style.height = '';
  }
}

function getPreferredTheme() {
  if (State.themePreference === 'light' || State.themePreference === 'dark') return State.themePreference;
  return State.systemThemeMediaQuery?.matches ? 'dark' : 'light';
}

function updateThemeMetaColor(theme) {
  const metaThemeColor = document.querySelector('meta[name="theme-color"]:not([media])');
  if (!metaThemeColor) return;
  metaThemeColor.setAttribute('content', theme === 'dark' ? '#140913' : '#f06292');

  const supportsDynamicThemeColor = window.matchMedia('(display-mode: browser)').matches || window.matchMedia('(display-mode: standalone)').matches;
  if (supportsDynamicThemeColor) {
    document.documentElement.style.setProperty('background-color', theme === 'dark' ? '#140913' : '#fff7fa');
    document.body.style.setProperty('background-color', theme === 'dark' ? '#140913' : '#fff7fa');
  }
}

function updateThemeSwitchUI() {
  const themeSwitch = document.getElementById('themeSwitch');
  const label = document.getElementById('themeSwitchLabel');
  const effectiveTheme = getPreferredTheme();
  if (themeSwitch) themeSwitch.selected = effectiveTheme === 'dark';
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

function selectRegion(region, globalSearch = false) {
  if ((region || globalSearch) && !citySupportReady) ensureCitySupport();
  hideMapBubble();
  State.selectedRegion = region;
  State.globalSearchEnabled = globalSearch;
  State.mapViewState?.highlight();

  const search = document.getElementById('globalSearchBtn');
  search.selected = globalSearch;
  search.classList.toggle('active', globalSearch);
  search.setAttribute('aria-pressed', String(globalSearch));
  document.getElementById('overseasToggleBtn').classList.toggle('active', region?.name === '海外');
  document.getElementById('nonRegionalToggleBtn').classList.toggle('active', region?.name === '非地区');
  const back = document.getElementById('showProvinceBtn');
  const parent = parentRegion(region);
  back.hidden = !parent;
  if (parent) back.textContent = `返回${parent.name}`;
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
    btn.label = targetConfig.text;
    btn.selected = targetConfig.active;
    btn.classList.toggle('active', targetConfig.active);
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
    name_asc: (a, b) => pinyinCollator.compare(a._nameStr || '', b._nameStr || ''),
    name_desc: (a, b) => pinyinCollator.compare(b._nameStr || '', a._nameStr || ''),
    type_asc: (a, b) => pinyinCollator.compare(a._typeText || '', b._typeText || '') || pinyinCollator.compare(a._nameStr || '', b._nameStr || ''),
    type_desc: (a, b) => pinyinCollator.compare(b._typeText || '', a._typeText || '') || pinyinCollator.compare(a._nameStr || '', b._nameStr || ''),
    default: (a, b) => {
      if ((b.verified || 0) !== (a.verified || 0)) return (b.verified || 0) - (a.verified || 0);
      return zhCollator.compare(a._nameStr || '', b._nameStr || '');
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

function updateSummaryUI(source, animate = true) {
  const applySummary = () => {
    const mainlandTotal = Array.from(State.provinceGroupsMap.keys()).reduce((sum, key) => key === '海外' ? sum : sum + (State.provinceGroupsMap.get(key)?.length || 0), 0);
    
    document.getElementById('selectedTitle').textContent = '全国邦群数据';
    document.getElementById('selectedProvince').textContent = `${mainlandTotal} 个群`;
    document.getElementById('selectedMeta').textContent = `数据源：${source}`;
    document.getElementById('groupList').innerHTML = '<div id="mapHint" class="empty-text"></div>';
    updateMapHint();
  };

  if (animate) animateSelectedCardUpdate(applySummary);
  else applySummary();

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
  const mapEl = document.getElementById('map');
  if (!bubble || !mapEl) return;

  const rawX = transform.applyX(anchorX);
  const rawY = transform.applyY(anchorY);
  const vw = mapEl.clientWidth || window.innerWidth;
  const vh = mapEl.clientHeight || window.innerHeight;

  // 若锚点已随拖拽/缩放移出视口外，自动关闭气泡避免悬空或裁切。
  if (bubble.classList.contains('open') && (rawX < -16 || rawX > vw + 16 || rawY < -16 || rawY > vh + 16)) {
    hideMapBubble();
    return;
  }

  const margin = 12;
  const halfW = Math.min((bubble.offsetWidth || 260) / 2, vw / 2 - margin);
  const halfH = Math.min((bubble.offsetHeight || 160) / 2, vh / 2 - margin);
  const clampedX = Math.max(halfW + margin, Math.min(vw - halfW - margin, rawX));
  const clampedY = Math.max(halfH + margin, Math.min(vh - halfH - margin, rawY));

  // 仅切换已打开的气泡时平滑移动，拖动和缩放时紧跟徽标。
  bubble.classList.toggle('instant-place', !animate);
  bubble.style.translate = `${clampedX}px ${clampedY}px`;
}

function showMapBubble(region, anchorX, anchorY) {
  const bubble = document.getElementById('badgeBubble');
  if (!bubble) return;

  const rows = regionRows(region);
  if (!rows.length) return hideMapBubble();

  State.bubbleAnimToken++;
  const myToken = State.bubbleAnimToken;
  const isCurrentlyOpen = bubble.classList.contains('open');
  let startRect;

  if (isCurrentlyOpen) {
    startRect = bubble.getBoundingClientRect();
    bubble.style.width = `${startRect.width}px`;
    bubble.style.height = `${startRect.height}px`;
  }

  bubble.innerHTML = `
    <md-elevation></md-elevation>
    <div class="map-bubble-scroll">
      <div class="map-bubble-title">
        <span>${Utils.escapeHTML(region.name)} · ${rows.length} 个群</span>
        <button type="button" class="bubble-details">查看详情</button>
      </div>
      ${rows.slice(0, 12).map(item => `
        <article class="map-bubble-item" data-copy="${encodeURIComponent(String(item.info || ''))}" title="点击复制群号">
          <div class="bubble-name-wrap"><span class="bubble-name">${Utils.escapeHTML(item.name || '未命名')}</span></div>
          <div class="bubble-id">${Utils.escapeHTML(String(item.info || '无群号'))}</div>
        </article>
      `).join('')}
    </div>
  `;

  bubble.querySelector('.bubble-details').onclick = () => selectRegion(region);
  State.activeBubbleState = { anchorX, anchorY };
  placeMapBubble(anchorX, anchorY, d3.zoomTransform(State.mapViewState.viewport.node()), isCurrentlyOpen);

  bubble.style.width = 'auto';
  bubble.style.height = 'auto';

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
      }
    }, 420);
  }

  requestAnimationFrame(() => {
    if (myToken !== State.bubbleAnimToken) return;
    bubble.inert = false;
    bubble.classList.add('open');
    placeMapBubble(anchorX, anchorY, d3.zoomTransform(State.mapViewState.viewport.node()), isCurrentlyOpen);
    bubble.querySelectorAll('.bubble-name').forEach(el => {
      el.classList.toggle('marquee', el.scrollWidth > el.parentElement.clientWidth + 4);
    });
  });
}

// ==========================================
// 5. 地图渲染与计算 (Map Rendering)
// ==========================================
function showRegionTooltip(event, region) {
  const parent = parentRegion(region);
  const name = parent ? `${parent.name} · ${region.name}` : region.name;
  d3.select('#tooltip').text(`${name} · ${regionRows(region).length} 个群`)
    .style('left', `${event.clientX + 12}px`).style('top', `${event.clientY + 12}px`)
    .style('opacity', 1);
}

function drawProvinces(layer) {
  const viewportNode = document.getElementById('mapViewport');
  return layer.selectAll('path').data(BandoriMap.provinces).join('path')
    .attr('class', 'province')
    .attr('id', d => d.id)
    .attr('aria-label', d => d.name)
    .attr('d', d => d.d)
    .on('click', (event, d) => selectRegion(d))
    .on('pointerenter', (event, d) => {
      if (event.pointerType !== 'touch' && !viewportNode?.classList.contains('interacting')) showRegionTooltip(event, d);
    })
    .on('pointermove', (event) => {
      if (event.pointerType !== 'touch' && !viewportNode?.classList.contains('interacting')) {
        d3.select('#tooltip').style('left', `${event.clientX + 12}px`).style('top', `${event.clientY + 12}px`);
      }
    })
    .on('pointerleave', () => d3.select('#tooltip').style('opacity', 0));
}

function clickBadge(event, region, x, y) {
  event.stopPropagation();
  if (State.invertCtrlBubble ? event.ctrlKey : !event.ctrlKey) showMapBubble(region, x, y);
  else selectRegion(region);
}

function drawBadge(layer, region, x = region.x, y = region.y) {
  const count = regionRows(region).length;
  const badge = layer.append('g').attr('class', 'count-badge')
    .attr('aria-label', `${region.name} · ${count} 个群`)
    .on('click', event => clickBadge(event, region, x, y));
  badge.append('circle').attr('r', count > 99 ? 13 : 11);
  badge.append('text').attr('text-anchor', 'middle').attr('dy', '0.35em').text(count > 99 ? '99+' : count);
  return badge;
}

// 独立屏幕空间 GPU 合成层：直接随手势 translate3d + 小倍率 scale，避免嵌套 48x SVG 合成层。
function createCityLayer(svgEl, viewport, width, height, fitScale, onUncovered) {
  const layer = svgEl.parentElement;
  const viewportNode = viewport.node();
  viewportNode.querySelectorAll('canvas.city-layer, svg.city-hover-layer').forEach(el => el.remove());

  const canvas = document.createElement('canvas');
  const pad = Math.min(256, Math.ceil(Math.max(width, height) * 0.18));
  const w = width + 2 * pad, h = height + 2 * pad;
  const density = Math.min(window.devicePixelRatio || 1, 2, 2880 / Math.max(w, h));
  const draftDensity = Math.min(density, 1);
  canvas.width = Math.ceil(w * density);
  canvas.height = Math.ceil(h * density);
  // 固定画布的 CSS 逻辑尺寸，避免 transferFromImageBitmap 切换草稿/高清位图时倍率跳变。
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  canvas.className = 'city-layer';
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

  // 直接接收后台位图，避免每帧都在主线程复制像素。命中测试只需要 1×1 的上下文。
  const offscreen = window.Worker && window.OffscreenCanvas && location.protocol !== 'file:'
    ? new OffscreenCanvas(1, 1) : null;
  const bitmap = offscreen?.transferToImageBitmap && offscreen.getContext('2d') && canvas.getContext('bitmaprenderer');
  const ctx = (bitmap ? offscreen : canvas).getContext('2d');

  const byId = new Map(citiesById);
  const offsets = { hk: [6, 4], mc: [2, 6] };
  const markers = cityRegions.map(region => {
    const [dx, dy] = offsets[region.id] || [0, 0];
    const name = region.province ? CityMatcher.shortName(region.name) : region.name;
    return { id: region.id, name, dx, dy, x: region.x + dx, y: region.y + dy, count: regionRows(region).length };
  }).sort((a, b) => b.count - a.count);
  const model = {
    pad, w, h, density, draftDensity, markers, borders: BandoriMap.provinces,
    regions: cityRegions.map(region => ({ id: region.id, d: region.d, bounds: region.bounds, count: regionRows(region).length })),
    districts: new Map()
  };

  let colors, cached, layout, worker, pending, queued;
  const sentDistrictParents = new Set();

  function setDistricts(incremental = false) {
    const addedEntries = [];
    const districtMarkers = [];
    const districts = incremental ? model.districts : new Map();
    if (!incremental) sentDistrictParents.clear();

    const byParent = new Map();
    for (const district of State.districts) {
      const { id, parentId, name, x, y } = district;
      const count = regionRows(district).length;
      byId.set(id, district);
      if (!byParent.has(parentId)) byParent.set(parentId, []);
      byParent.get(parentId).push({ ...district, count });
      districtMarkers.push({ id, parentId, x, y, name, count });
    }
    for (const [parentId, rows] of byParent) {
      if (!incremental || !sentDistrictParents.has(parentId)) {
        districts.set(parentId, rows);
        addedEntries.push([parentId, rows]);
        sentDistrictParents.add(parentId);
      }
    }
    model.districts = districts;
    // 全市入口始终保留，区县按群数顺序填补余下位置。
    model.markers = markers.concat(districtMarkers.sort((a, b) => b.count - a.count));
    if (worker) {
      if (incremental && addedEntries.length) {
        worker.postMessage({ addDistricts: addedEntries, markers: model.markers });
      } else if (!incremental) {
        worker.postMessage({ districts, markers: model.markers });
      }
    }
  }

  function districtLevel(transform) {
    if (!model.districts.size) return 0;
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
  }

  function covers(transform, margin) {
    if (!cached) return false;
    const prev = cached.transform;
    const ratio = transform.k / prev.k;
    const left = transform.x - (prev.x + pad) * ratio;
    const top = transform.y - (prev.y + pad) * ratio;
    return left <= -margin && top <= -margin && left + w * ratio >= width + margin && top + h * ratio >= height + margin;
  }

  function syncTransform(transform) {
    if (!cached) return false;
    const d0 = cached.density || density;
    const { tx, ty, sx, sy } = computeCityCanvasTransform(
      cached.transform, transform, pad, w, h, d0, cached.pixelWidth, cached.pixelHeight
    );
    canvas.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${sx}, ${sy})`;
    const covered = covers(transform, 0);
    viewportNode.classList.toggle('city-covered', covered);
    layer.classList.toggle('city-covered', covered);
    if (!covered) onUncovered?.(transform);
    return covered;
  }

  function present(frame, markers) {
    cached = frame;
    layout = markers;
    syncTransform(d3.zoomTransform(viewportNode));
  }

  function update(transform, settled) {
    const covered = syncTransform(transform);
    // Worker 忙时只记录最后一次请求，避免滚轮和双指缩放积压过期帧。
    if (pending) {
      queued = { transform, settled };
      return covered;
    }
    const selectedId = State.selectedRegion?.id;
    const level = districtLevel(transform);
    if (cached && cached.level === level && cached.colors === colors && cached.selectedId === selectedId) {
      const ratio = transform.k / cached.transform.k;
      if (!settled) {
        if (ratio >= 0.72 && ratio <= 1.45 && covers(transform, 16)) return covered;
      } else {
        if (cached.density === density && ratio >= 0.9 && ratio <= 1.12 && covers(transform, 0)) return covered;
      }
    }
    const renderDensity = settled ? density : draftDensity;
    const frame = {
      transform, colors, selectedId, level, density: renderDensity,
      pixelWidth: Math.ceil(w * renderDensity),
      pixelHeight: Math.ceil(h * renderDensity)
    };
    if (worker) {
      pending = frame;
      worker.postMessage(frame);
    } else {
      const targetW = frame.pixelWidth, targetH = frame.pixelHeight;
      if (ctx.canvas.width !== targetW) ctx.canvas.width = targetW;
      if (ctx.canvas.height !== targetH) ctx.canvas.height = targetH;
      const markers = paintCityFrame(ctx, model, frame);
      if (bitmap) bitmap.transferFromImageBitmap(offscreen.transferToImageBitmap());
      present(frame, markers);
    }
    return covered;
  }

  function destroy() {
    if (hoverRaf) {
      cancelAnimationFrame(hoverRaf);
      hoverRaf = 0;
    }
    canvas.remove();
    hoverSvg.remove();
    if (!worker) return;
    worker.onmessage = worker.onerror = null;
    worker.terminate();
    worker = null;
  }

  // 画布不会跟随字体加载自动更新，作废使用系统字体绘制的缓存和在途帧。
  function redrawLabels() {
    if (!canvas.isConnected || (!cached && !pending)) return;
    refresh();
    if (viewportNode.classList.contains('city-mode')) update(d3.zoomTransform(viewportNode), true);
  }

  function fallback() {
    if (worker) {
      worker.onmessage = worker.onerror = null;
      worker.terminate();
      worker = null;
    }
    pending = queued = null;
    if (offscreen) {
      offscreen.width = canvas.width;
      offscreen.height = canvas.height;
    }
    if (viewportNode.classList.contains('city-mode')) update(d3.zoomTransform(viewportNode), true);
  }

  refresh();
  if (document.fonts?.status === 'loading') {
    document.fonts.ready.then(() => { if (!worker) redrawLabels(); });
  }
  if (State.districts.length) setDistricts(false);
  if (bitmap) {
    try {
      worker = new Worker('./city-renderer.js?v=5');
      worker.onmessage = ({ data }) => {
        if (data.fontReady) return redrawLabels();
        const frame = pending, next = queued;
        pending = queued = null;
        // 过期的选中状态和主题不能覆盖新画面。退回省级后也不必再补绘。
        if (frame.colors !== colors || frame.selectedId !== State.selectedRegion?.id ||
            (next && frame.level !== districtLevel(next.transform))) {
          data.bitmap.close();
        } else {
          frame.pixelWidth = data.bitmap.width;
          frame.pixelHeight = data.bitmap.height;
          bitmap.transferFromImageBitmap(data.bitmap);
          present(frame, data.layout);
        }
        if (next && viewportNode.classList.contains('city-mode')) update(next.transform, next.settled);
      };
      worker.onerror = event => {
        event.preventDefault();
        fallback();
      };
      worker.postMessage({ model });
    } catch {
      fallback(); // 浏览器禁止 Worker 时沿用同一套同步绘制逻辑。
    }
  }

  function hit(event) {
    if (!cached) return;
    const transform = d3.zoomTransform(viewportNode);
    const point = transform.invert(d3.pointer(event, viewportNode));
    // 刚缩小时后台可能仍在绘制，不能再选中上一层里即将隐藏的区县。
    const level = Math.min(cached.level, districtLevel(transform));
    const x = cached.transform.applyX(point[0]) + pad, y = cached.transform.applyY(point[1]) + pad;
    const marker = hitCityMarker(layout, x, y);
    if (marker) {
      const region = byId.get(marker.id);
      if (region && (!region.parentId || districtsVisible(region.parentId, level))) return { region, badge: marker.badge };
    }
    const contains = region => intersects(region, ...point, ...point) && ctx.isPointInPath(regionPath(region), ...point);
    // 快速路径：优先检测上一次命中的区域，常见指针移动 O(1) 返回。
    if (hovered) {
      if (hovered.parentId) {
        if (districtsVisible(hovered.parentId, level) && contains(hovered)) return { region: hovered };
      } else if (!districtsVisible(hovered.id, level) && contains(hovered)) {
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
    lastPointerEvent = event;
    if (hoverRaf) return;
    hoverRaf = requestAnimationFrame(() => {
      hoverRaf = 0;
      const ev = lastPointerEvent;
      lastPointerEvent = null;
      if (!ev || viewportNode.classList.contains('interacting')) return;
      const region = hit(ev)?.region;
      if (region === hovered) {
        if (hovered) {
          d3.select('#tooltip').style('left', `${ev.clientX + 12}px`).style('top', `${ev.clientY + 12}px`);
        }
        return;
      }
      if (!region) return clearHover();
      hovered = region;
      canvas.style.cursor = 'pointer';
      const t = d3.zoomTransform(viewportNode);
      hoverGroup.setAttribute('transform', `translate(${t.x},${t.y}) scale(${t.k})`);
      outlineEl.setAttribute('d', region.d);
      showRegionTooltip(ev, region);
    });
  };
  canvas.onclick = event => {
    const target = hit(event);
    if (target?.badge) clickBadge(event, target.region, target.badge.x, target.badge.y);
    else if (target) selectRegion(target.region);
  };

  return { update, syncTransform, refresh, setDistricts, clearHover, destroy };
}

// 省界只绘制一次作为底图，放大时只补绘可见范围。SVG 继续负责命中测试、选中和徽标。
function createProvinceCache(svgEl, fitScale, width, height) {
  const layer = svgEl.parentElement;
  layer.querySelectorAll('canvas').forEach(canvas => canvas.remove());
  layer.classList.remove('cached');
  if (!window.Path2D) return null;
  const base = document.createElement('canvas');
  const detail = document.createElement('canvas');
  const context = canvas => canvas.getContext('2d');
  if (!context(base) || !context(detail)) return null;
  base.className = detail.className = 'province-cache';
  const { BASE_WIDTH: w, BASE_HEIGHT: h } = CONFIG;
  // 预留短距离平移的余量，同时限制高清画布的内存占用。
  const pad = 128;
  const density = Math.min(window.devicePixelRatio || 1, 2, 2560 / (Math.max(width, height) + 2 * pad));
  const baseScale = Math.min(2, fitScale * density * 1.5);
  let fill, stroke, region;

  function draw(canvas, x, y, scale, pixelWidth, pixelHeight) {
    const cols = Math.ceil(pixelWidth), rows = Math.ceil(pixelHeight);
    if (canvas.width !== cols) canvas.width = cols;
    if (canvas.height !== rows) canvas.height = rows;
    const ctx = context(canvas);
    ctx.resetTransform();
    ctx.clearRect(0, 0, cols, rows);
    ctx.setTransform(scale, 0, 0, scale, -x * scale, -y * scale);
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.1;
    const viewRight = x + cols / scale, viewBottom = y + rows / scale;
    let hanProvince = null;
    for (const province of BandoriMap.provinces) {
      if (!boundsIntersect(province, x, y, viewRight, viewBottom)) continue;
      if (province.id === 'han') hanProvince = province;
      const path = getProvincePath(province);
      ctx.fill(path);
      ctx.stroke(path);
    }
    // 重绘南海插图区域内的岛礁填充，避免白色省界描边吞没细小岛屿。
    if (hanProvince && 850 <= viewRight && 946 >= x && 540 <= viewBottom && 690 >= y) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(850, 540, 96, 150);
      ctx.clip();
      const hanPath = getProvincePath(hanProvince);
      ctx.fillStyle = fill;
      ctx.strokeStyle = fill;
      ctx.lineWidth = 0.65;
      ctx.fill(hanPath);
      ctx.stroke(hanPath);
      ctx.restore();
    }
    canvas.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${1 / scale})`;
  }

  // 高清区域覆盖整个视口时隐藏底图，拖出边缘时再用底图补齐。
  function covers({ x, y, k }) {
    if (!region) return false;
    const ratio = k / region.k;
    const left = x - (region.x + pad) * ratio;
    const top = y - (region.y + pad) * ratio;
    return left <= 0 && top <= 0 && left + (width + 2 * pad) * ratio >= width &&
      top + (height + 2 * pad) * ratio >= height;
  }

  function preview(transform) {
    const opacity = covers(transform) ? '0' : '1';
    if (base.style.opacity !== opacity) base.style.opacity = opacity;
  }

  function update(transform) {
    const { x, y, k } = transform;
    const scale = k * density;
    if (scale <= baseScale) {
      detail.hidden = true;
      base.style.opacity = '1';
      region = null;
      return;
    }
    if (region) {
      const ratio = k / region.k;
      if (ratio >= 0.85 && ratio <= 1.18 && covers(transform)) return;
    }
    region = transform;
    const left = (-x - pad) / k, top = (-y - pad) / k;
    draw(detail, left, top, scale, (width + 2 * pad) * density, (height + 2 * pad) * density);
    base.style.opacity = '0';
    detail.hidden = false;
  }

  function refresh() {
    const colors = getComputedStyle(layer);
    fill = colors.getPropertyValue('--pink-1');
    stroke = colors.getPropertyValue('--md-sys-color-surface-container-lowest');
    draw(base, 0, 0, baseScale, w * baseScale, h * baseScale);
    region = null;
  }

  refresh();
  layer.prepend(base, detail);
  layer.classList.add('cached');
  return { refresh, update, preview };
}

function bindMapZoom(viewport, svgEl, fitScale, width, height, visibleHeight, offsetX, offsetY, cache, updateLevel) {
  const node = viewport.node();
  const panLayer = node.querySelector('#mapPan');
  let frame = 0;
  let lastScale;
  let animFrame = 0;
  let isAnimating = false;
  const scaleLayer = svgEl.parentElement;

  function cancelZoomAnim() {
    if (animFrame) {
      cancelAnimationFrame(animFrame);
      animFrame = 0;
    }
    isAnimating = false;
  }

  function syncBaseLayers(transform) {
    const { x, y, k } = transform;
    panLayer.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    if (k !== lastScale) {
      scaleLayer.style.transform = `translateZ(0) scale(${k})`;
      lastScale = k;
    }
  }

  function paint() {
    frame = 0;
    const transform = d3.zoomTransform(node);
    const cityCovered = updateLevel(transform, false);
    // 市级画布已完全覆盖视口时跳过隐藏 SVG 层的 CSS 矩阵更新，降低合成开销。
    if (!cityCovered) {
      syncBaseLayers(transform);
      if (!node.classList.contains('city-mode')) cache?.preview(transform);
    }
    const bubble = State.activeBubbleState;
    if (bubble) placeMapBubble(bubble.anchorX, bubble.anchorY, transform);
  }

  // 限制平移边界：既可把新疆/东北拖出侧边栏，也能在缩回 1x 时自动居中且永不丢失地图。
  const padX = Math.max(offsetX / fitScale, 0) + 180;
  const padY = Math.max(offsetY / fitScale, 0) + 120;
  const bottomPadY = padY + Math.max((height - visibleHeight) / fitScale, 0);

  const zoom = d3.zoom()
    .extent([[0, 0], [width, visibleHeight]])
    .scaleExtent([fitScale, Math.max(fitScale * 48, 64)])
    .translateExtent([[-padX, -padY], [CONFIG.BASE_WIDTH + padX, CONFIG.BASE_HEIGHT + bottomPadY]])
    .on('start', ({ sourceEvent }) => {
      if (sourceEvent) {
        cancelZoomAnim();
        node.classList.add('interacting');
        d3.select('#tooltip').style('opacity', 0);
      }
    })
    .on('zoom', ({ sourceEvent }) => {
      // 第二根手指可能在手势开始后才落下。
      if (sourceEvent?.type === 'wheel' || sourceEvent?.touches?.length > 1) {
        node.classList.add('scaling');
      }
      // 同一帧内只读取最后一次手势位置，地图和气泡一起更新。
      if (!frame) frame = requestAnimationFrame(paint);
    })
    .on('end', ({ transform }) => {
      if (frame) {
        cancelAnimationFrame(frame);
        paint();
      }
      if (isAnimating) return;
      node.classList.remove('interacting', 'scaling');
      const cityCovered = updateLevel(transform, true);
      if (!cityCovered && !node.classList.contains('city-mode')) {
        syncBaseLayers(transform);
        cache?.update(transform);
      }
    });

  function animateTo(target, duration = 180) {
    cancelZoomAnim();
    const start = d3.zoomTransform(node);
    const constrainedTarget = zoom.constrain()(target, [[0, 0], [width, visibleHeight]], zoom.translateExtent());
    const startTime = performance.now();
    const cx = width / 2, cy = visibleHeight / 2;
    const startCenter = start.invert([cx, cy]);
    const targetCenter = constrainedTarget.invert([cx, cy]);
    const logRatio = Math.log(constrainedTarget.k / start.k);
    node.classList.add('interacting', 'scaling');
    const step = (now) => {
      const t = Math.min(1, (now - startTime) / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      const nextK = start.k * Math.exp(logRatio * ease);
      const mx = startCenter[0] + (targetCenter[0] - startCenter[0]) * ease;
      const my = startCenter[1] + (targetCenter[1] - startCenter[1]) * ease;
      const next = t < 1
        ? d3.zoomIdentity.translate(cx - mx * nextK, cy - my * nextK).scale(nextK)
        : constrainedTarget;
      isAnimating = t < 1;
      viewport.call(zoom.transform, next);
      if (t < 1) {
        animFrame = requestAnimationFrame(step);
      } else {
        animFrame = 0;
        isAnimating = false;
      }
    };
    animFrame = requestAnimationFrame(step);
  }

  zoom.animateTo = animateTo;
  zoom.cancelAnim = cancelZoomAnim;
  zoom.syncBaseLayers = syncBaseLayers;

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
  // Keep the map readable even when the user temporarily expands the sheet.
  const visibleHeight = Utils.isMobileViewport() && card
    ? Math.max(h * 0.5, card.getBoundingClientRect().top - mapEl.getBoundingClientRect().top)
    : h;
  const fitScale = Math.min(w / CONFIG.BASE_WIDTH, visibleHeight / CONFIG.BASE_HEIGHT) * 0.95;
  const offsetX = (w - CONFIG.BASE_WIDTH * fitScale) / 2;
  const offsetY = (visibleHeight - CONFIG.BASE_HEIGHT * fitScale) / 2;

  const viewport = d3.select('#mapViewport');
  const g = d3.select(svgEl).append('g');
  const inset = g.append('g').attr('class', 'map-inset');
  inset.append('rect').attr('x', 850).attr('y', 540).attr('width', 96).attr('height', 150).attr('rx', 6);
  inset.append('text').attr('x', 898).attr('y', 682).text('南海诸岛');

  const provincePaths = drawProvinces(g.append('g'));
  const badgeLayer = g.append('g').attr('class', 'count-layer');
  const offsets = { sh: [16, -10], hk: [20, -8], mc: [-14, 12] };
  function renderProvinceBadges() {
    badgeLayer.selectAll('*').remove();
    for (const province of BandoriMap.provinces) {
      if (!regionRows(province).length) continue;
      const [dx, dy] = offsets[province.id] || [0, 0];
      const x = province.x + dx, y = province.y + dy;
      drawBadge(badgeLayer, province, x, y).attr('transform', `translate(${x},${y})`);
    }
  }
  renderProvinceBadges();

  const cache = createProvinceCache(svgEl, fitScale, w, h);
  let cityLayer;
  let cityMode = false;
  let districtMode = false;
  let lastSelection = State.selectedRegion;
  let hintLevel = 0;
  const scaleLayer = svgEl.parentElement;
  const viewportNode = viewport.node();
  scaleLayer.classList.remove('city-mode', 'city-covered', 'district-mode');
  viewportNode.classList.remove('city-mode', 'city-covered', 'district-mode');
  provincePaths.classed('selected', d => d === lastSelection);

  let zoom;
  function ensureCityLayer() {
    if (!cache || cityLayer || !citySupportReady) return;
    cityLayer = createCityLayer(svgEl, viewport, w, h, fitScale, t => zoom?.syncBaseLayers?.(t));
  }

  function highlight() {
    if (lastSelection === State.selectedRegion) return;
    lastSelection = State.selectedRegion;
    provincePaths.classed('selected', d => d === State.selectedRegion);
    if (cityMode && cityLayer) cityLayer.update(d3.zoomTransform(viewportNode), true);
  }

  function updateLevel(transform, settled) {
    if (cache && !citySupportReady && transform.k >= fitScale * 1.4) {
      ensureCitySupport();
    }
    const showCities = !!cache && citySupportReady && transform.k >= fitScale * CONFIG.CITY_ZOOM;
    const showDistricts = showCities && transform.k >= fitScale * CONFIG.DISTRICT_ZOOM;
    // 靠近阈值时启动后台线程，首屏无需创建市级画布。
    if (cache && citySupportReady && !cityLayer && transform.k >= fitScale * (CONFIG.CITY_ZOOM - 1)) {
      ensureCityLayer();
    }
    if (citySupportReady && transform.k >= fitScale * (CONFIG.CITY_ZOOM - 1)) {
      ensureDistrictsForView(transform, w, h, fitScale);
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
    if (cityMode && cityLayer) return cityLayer.update(transform, settled);
    viewportNode.classList.remove('city-covered');
    scaleLayer.classList.remove('city-covered');
    return false;
  }

  zoom = bindMapZoom(viewport, svgEl, fitScale, w, h, visibleHeight, offsetX, offsetY, cache, updateLevel);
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
      transform = d3.zoomIdentity.translate(w / 2, visibleHeight / 2).scale(scale).translate(-x, -y);
    }
  }
  State.mapViewState = {
    viewport, zoom, highlight, refreshColors, destroy: () => { zoom.cancelAnim?.(); cityLayer?.destroy(); },
    refreshData() {
      renderProvinceBadges();
      if (cityLayer) {
        cityLayer.destroy();
        cityLayer = null;
      }
      const current = d3.zoomTransform(viewportNode);
      updateLevel(current, true);
    },
    onCitySupportReady() {
      const current = d3.zoomTransform(viewportNode);
      if (current.k >= fitScale * (CONFIG.CITY_ZOOM - 1)) {
        updateLevel(current, true);
      } else if (!cityLayer) {
        // 空闲时预热市级画布与 Worker，避免首次放大跨越 2x/3x 时主线程抖动。
        const warm = () => { if (!cityLayer && State.mapViewState?.viewport === viewport) ensureCityLayer(); };
        if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(warm, { timeout: 2500 });
        else setTimeout(warm, 600);
      }
    },
    districtsReady() {
      cityLayer?.setDistricts(true);
      if (cityMode && cityLayer) cityLayer.update(d3.zoomTransform(viewportNode), true);
    },
    width: w, height: h, center: [w / 2, visibleHeight / 2],
    baseScale: fitScale, baseTranslate: [offsetX, offsetY]
  };
  viewport.call(zoom.transform, transform);
}

// ==========================================
// 6. 数据请求 (Data Fetching)
// ==========================================
// 直接双击 index.html 时无法 fetch 同目录的 JSON。多个城市共用一次本地脚本加载。
let localDataReady;
async function readPackedData(key) {
  localDataReady ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = './local-data.js?v=1';
    script.onload = () => { script.remove(); resolve(); };
    script.onerror = () => {
      script.remove();
      localDataReady = null;
      reject(new Error('无法加载本地数据包'));
    };
    document.head.append(script);
  });
  await localDataReady;
  return globalThis.BandoriLocalData[key]();
}

async function readProjectJson(url, timeoutMs = 0) {
  if (location.protocol === 'file:' && url.startsWith('./')) return readPackedData(url.slice(2));
  const controller = timeoutMs && typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const response = await fetch(url, { cache: 'no-store', signal: controller?.signal });
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    return await response.json();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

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
  return readPackedData(key);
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
}

function ensureCitySupport() {
  if (citySupportReady) return Promise.resolve(true);
  if (citySupportPromise) return citySupportPromise;
  citySupportPromise = Promise.all([
    loadScriptOnce('./cities-data.js?v=1'),
    loadScriptOnce('./locations.js?v=1'),
    loadScriptOnce('./city-matcher.js?v=5'),
    loadScriptOnce('./city-renderer.js?v=5'),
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

function scheduleIdleCitySupport() {
  if (citySupportReady || citySupportPromise) return;
  const trigger = () => {
    if (citySupportReady || citySupportPromise) return;
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(() => ensureCitySupport(), { timeout: 2500 });
    } else {
      ensureCitySupport();
    }
  };
  setTimeout(trigger, 1200);
}

function ensureDistrictsForView(transform, width, height, fitScale) {
  if (!citySupportReady || !BandoriMap.districts) return;
  const needAll = transform.k >= fitScale * (CONFIG.DISTRICT_ZOOM * 0.65);
  const pad = 256;
  const { x, y, k } = transform;
  const left = (-x - pad) / k, top = (-y - pad) / k;
  const right = left + (width + 2 * pad) / k, bottom = top + (height + 2 * pad) / k;

  const toLoad = [];
  for (const parentId of Object.keys(BandoriMap.districts)) {
    if (State.loadedDistrictParents.has(parentId) || State.loadingDistrictParents.has(parentId)) continue;
    if (!needAll && parentId !== 'cq') continue;
    const region = citiesById.get(parentId);
    if (!region) continue;
    if (region.province && regionRows(region).length <= CONFIG.DISTRICT_GROUP_THRESHOLD) continue;
    if (!boundsIntersect(region, left, top, right, bottom)) continue;
    State.loadingDistrictParents.add(parentId);
    toLoad.push(parentId);
  }
  if (!toLoad.length) return;

  const generation = State.dataGeneration;
  Promise.all(toLoad.map(async parentId => {
    try {
      const districts = await readDistricts(parentId);
      return { parentId, rows: districts.map(row => ({ ...row, parentId })) };
    } catch (error) {
      console.warn(`无法加载${citiesById.get(parentId)?.name || parentId}区县边界，保留全市视图`, error);
      return { parentId, rows: [], failed: true };
    }
  })).then(results => {
    if (generation !== State.dataGeneration) return;
    let added = false;
    for (const { parentId, rows, failed } of results) {
      State.loadingDistrictParents.delete(parentId);
      if (!failed) State.loadedDistrictParents.add(parentId);
      if (rows.length) {
        State.districts.push(...rows);
        added = true;
      }
    }
    if (added) State.mapViewState?.districtsReady?.();
  });
}

async function reloadBandoriData() {
  // 并行拉取主 API 与作者收集数据，避免串行等待；主 API 超时或失败再回退本地 JSON。
  const polymerPromise = readProjectJson(CONFIG.POLYMERIZATION_URL).catch(() => null);
  let rows = [], source = 'none';
  try {
    const apiJson = await readProjectJson(CONFIG.API_URL, 5500);
    if (apiJson?.data && Array.isArray(apiJson.data)) {
      rows = apiJson.data;
      source = CONFIG.API_URL;
    }
  } catch (e) {}

  if (!rows.length) {
    for (const url of CONFIG.FALLBACK_URLS) {
      try {
        const json = await readProjectJson(url);
        if (json?.data && Array.isArray(json.data)) {
          rows = json.data; source = url; break;
        }
      } catch (e) {}
    }
  }

  // API 内部去重：相同群号时保留认证时间更新的那条
  if (rows.length) {
    const dedupedMap = new Map();
    rows.forEach((item) => {
      const key = String(item.info || '').trim();
      if (!key) {
        dedupedMap.set(Symbol('no-info'), item);
        return;
      }

      const prev = dedupedMap.get(key);
      if (!prev) {
        dedupedMap.set(key, item);
        return;
      }

      const prevTime = new Date(prev.created_at || 0).getTime() || 0;
      const currTime = new Date(item.created_at || 0).getTime() || 0;
      if (currTime >= prevTime) {
        dedupedMap.set(key, item);
      }
    });

    rows = Array.from(dedupedMap.values());
  }

  const polymerJson = await polymerPromise;
  if (polymerJson?.data && Array.isArray(polymerJson.data)) {
    const apiInfoSet = new Set(rows.map(item => String(item.info || '').trim()).filter(Boolean));
    const mergedRows = rows.slice();

    polymerJson.data.forEach((item) => {
      const infoKey = String(item.info || '').trim();
      if (infoKey && apiInfoSet.has(infoKey)) return;
      mergedRows.push(item);
    });

    rows = mergedRows;
    if (source !== 'none') {
      source += ' + 作者收集';
    } else {
      source = CONFIG.POLYMERIZATION_URL;
    }
  }

  State.dataGeneration++;
  State.bandoriRows = rows;
  State.currentDataSource = source;
  State.provinceGroupsMap = new Map();
  State.districts = [];
  State.loadedDistrictParents = new Set();
  State.loadingDistrictParents = new Set();

  rows.forEach(item => {
    item._nameStr = String(item.name || '');
    item._typeText = Utils.groupTypeText(item.type);
    item._searchText = `${item._nameStr}\n${String(item.info || '')}`.toLowerCase();
    item._ts = new Date(item.created_at || 0).getTime() || 0;
    const key = item.type === 'non-regional'
      ? '__non_regional__'
      : Utils.normalizeProvinceName(item.province);
    if (!key) return;
    if (!State.provinceGroupsMap.has(key)) State.provinceGroupsMap.set(key, []);
    State.provinceGroupsMap.get(key).push(item);
  });

  indexCitiesAndDistricts();
  updateSummaryUI(source, false);
  if (State.mapViewState) State.mapViewState.refreshData();
  else renderChinaMap();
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

    try {
      await navigator.clipboard.writeText(text);
      const targetEl = trigger.querySelector('.bubble-id') || trigger;
      if (targetEl.dataset.origText === undefined) {
        targetEl.dataset.origText = targetEl.textContent;
      }
      clearTimeout(copyResetTimers.get(targetEl));
      targetEl.textContent = '已复制';
      copyResetTimers.set(targetEl, setTimeout(() => {
        if (targetEl.dataset.origText !== undefined) {
          targetEl.textContent = targetEl.dataset.origText;
          delete targetEl.dataset.origText;
        }
        copyResetTimers.delete(targetEl);
      }, 900));
    } catch (err) {}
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
    const current = d3.zoomTransform(viewport.node());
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

  document.getElementById('zoomInBtn')?.addEventListener('click', () => stepScale(1.35));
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

  // 4. 海外与非地区切换
  document.getElementById('overseasToggleBtn')?.addEventListener('click', () => selectRegion({ name: '海外' }));
  document.getElementById('nonRegionalToggleBtn')?.addEventListener('click', () => selectRegion({ name: '非地区' }));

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
  
  const invertSwitch = document.getElementById('invertCtrlSwitch');
  invertSwitch?.addEventListener('change', () => {
    State.invertCtrlBubble = !!invertSwitch.selected;
    const label = document.getElementById('invertCtrlLabel');
    if (label) label.textContent = State.invertCtrlBubble ? '反转操作（已开启）' : '反转操作（默认关）';
  });

  const themeSwitch = document.getElementById('themeSwitch');
  themeSwitch?.addEventListener('change', () => {
    const currentEffectiveTheme = getPreferredTheme();
    const nextTheme = currentEffectiveTheme === 'dark' ? 'light' : 'dark';
    setThemePreference(nextTheme);
  });

  themeSwitch?.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    setThemePreference('system');
  });

  const feedbackModal = document.getElementById('feedbackModal');
  document.getElementById('feedbackModalBtn')?.addEventListener('click', () => {
    const qrImg = document.getElementById('feedbackQrImg');
    if (qrImg && !qrImg.getAttribute('src') && qrImg.dataset.src) {
      qrImg.src = qrImg.dataset.src;
    }
    feedbackModal?.show?.();
  });
  document.getElementById('feedbackModalClose')?.addEventListener('click', () => feedbackModal?.close?.());

  // 8. 右键菜单拦截
  document.addEventListener('contextmenu', (e) => {
    if (State.developerModeEnabled) return;
    e.preventDefault();

    if (e.target.closest('#siteFooter')) {
      document.getElementById('siteFooter')?.classList.add('site-footer-hidden');
      return;
    }

    if (refreshBtn) {
      const nextLeft = `${Math.min(Math.max(8, window.innerWidth - 120), e.clientX + 8)}px`;
      const nextTop = `${Math.min(Math.max(8, window.innerHeight - 48), e.clientY + 8)}px`;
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
  document.addEventListener('click', (e) => { if (e.target !== refreshBtn) refreshBtn?.classList.remove('show'); }, true);

  // 9. 彩蛋逻辑
  let easterClickCount = 0, easterTimer = null;
  document.getElementById('introTitle')?.addEventListener('click', () => {
    easterClickCount++;
    clearTimeout(easterTimer);
    easterTimer = setTimeout(() => easterClickCount = 0, 2600);
    if (easterClickCount >= 10) {
      easterClickCount = 0;
      const modal = document.getElementById('easterModal');
      document.getElementById('easterText').textContent = '又到了深夜，我又开始想念户山香澄了。他们都说二次元是假的，但我知道，ksm那句キラキラドキドキ划破次元壁击中我心脏的时候，那种痛觉是真实的。没有ksm的氧气是涩的，没有ksm的太阳是暗的。我现在只要一闭上眼，满脑子全都是星星。医生说我病了，我说对，我得了没有ksm就会死掉的病。如果这个世界上只剩下最后一点星光，那一定是ksm在唱歌。嘿嘿……ksm……我的星星……🤤'; // 简略，不影响逻辑
      modal?.show?.();
    }
  });
  document.getElementById('easterModalClose')?.addEventListener('click', () => document.getElementById('easterModal')?.close?.());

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
  syncIntroA11y(document.getElementById('introCard')?.classList.contains('collapsed') || false);
  renderChinaMap(); // 首屏立即绘制省级底图，不等待远程 API
  await reloadBandoriData();
  scheduleIdleCitySupport();
}

// 首屏可能收到相同尺寸的 resize。手势期间替换 SVG 会让后续触摸事件丢失。
function resizeMap() {
  const view = State.mapViewState;
  const map = document.getElementById('map');
  if (!view) return applyMobileModeLayout();
  if (map.clientWidth === view.width && map.clientHeight === view.height) return;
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
