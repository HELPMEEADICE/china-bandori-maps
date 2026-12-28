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

async function readProjectJson(url, timeoutMs = 5500, cache = 'default') {
  if (location.protocol === 'file:' && url.startsWith('./')) {
    await loadScriptOnce('./local-groups.js?v=1');
    return globalThis.BandoriLocalGroups[url.slice(2)]();
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { cache, signal: controller.signal });
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

// 在地图脚本下载时并行请求。错误或空接口不应取代可用的快照。
function startGroupRequests(refresh = false) {
  const cache = refresh ? 'no-cache' : 'default';
  const load = (url, mode = cache) => readProjectJson(url, 5500, mode).then(json => {
    if (!Array.isArray(json?.data)) return [];
    return json.data.filter(item => item && typeof item === 'object');
  }).catch(() => []);
  return {
    api: load('https://mapapi.enldm.cyou/api/bandori', 'no-store'),
    snapshot: load('./bandori.json'),
    extra: load('./bandori_polymerization.json')
  };
}

function mergeGroups(primary, extra) {
  // 同号优先保留主数据中认证较新的记录。没有联系方式的记录不能按空字符串合并。
  const groups = new Map();
  const time = item => new Date(item.created_at || 0).getTime() || 0;
  for (const item of primary) {
    const key = String(item.info || '').trim() || Symbol();
    const prev = groups.get(key);
    if (!prev || time(item) >= time(prev)) groups.set(key, item);
  }
  for (const item of extra) {
    const key = String(item.info || '').trim() || Symbol();
    if (!groups.has(key)) groups.set(key, item);
  }
  return Array.from(groups.values());
}

async function resolveGroupRequests({ api, snapshot, extra }, publish, preview = true) {
  // 三份数据独立到达。快照只用于提前显示，不覆盖先到的在线数据。
  let primary, author, online, lastSource;
  function update() {
    // 首屏有主数据就显示。手动刷新则等接口和补充数据都就绪，保留当前列表。
    if (!preview && (!online || !author)) return;
    const rows = online?.length ? online : primary;
    if (!rows || (!rows.length && (!online || !author))) return;
    const source = [online?.length ? '在线 API' : primary?.length ? '本地快照' : '',
      author?.length ? '作者收集' : ''].filter(Boolean).join(' + ');
    // 每个请求只返回一次。迟到的快照或空补充数据不改变当前来源。
    if (source === lastSource) return;
    lastSource = source;
    publish(mergeGroups(rows, author || []), source);
  }
  // 先记录同一轮已完成的请求，再合并发布，避免初始资源已缓存时重复重绘。
  await Promise.all([
    api.then(data => { online = data; }).then(update),
    snapshot.then(data => { primary = data; }).then(update),
    extra.then(data => { author = data; }).then(update)
  ]);
}

let initialGroupRequests;
if (typeof module !== 'undefined') {
  module.exports = { mergeGroups, resolveGroupRequests };
} else {
  initialGroupRequests = startGroupRequests();
}
