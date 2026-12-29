// 同一条路径供底图和点击命中使用，缩放时不重复解析。
const mapPaths = new WeakMap();
function regionPath(region) {
  let path = mapPaths.get(region);
  if (!path) {
    path = new Path2D(region.d);
    mapPaths.set(region, path);
  }
  return path;
}

function intersects(region, left, top, right, bottom) {
  const b = region.bounds;
  return b[0] <= right && b[2] >= left && b[1] <= bottom && b[3] >= top;
}

// 0 为未加载或省级，1 为市级，2 为区县级。边界、标注与点击使用同一规则。
function districtsVisible(parentId, level) {
  return level === 2 || (level === 1 && parentId === 'cq');
}

// 复用行桶结构，避免每帧缩放/拖动创建大量 Map、数组与碰撞盒对象触发 GC。
const rowPool = new Map();
const usedRows = [];

// 标注位置与命中范围统一用画布的逻辑像素。先放群数，再在上下两侧尝试地名。
function layoutCityMarkers(markers, transform, width, height, level) {
  const k = transform.k, tx = transform.x, ty = transform.y;
  const maxX = width + 40, maxY = height + 40;
  for (let i = 0; i < usedRows.length; i++) usedRows[i].length = 0;
  usedRows.length = 0;

  function reserve(x, y, halfWidth, halfHeight) {
    const left = x - halfWidth, right = x + halfWidth;
    const top = y - halfHeight, bottom = y + halfHeight;
    const first = Math.floor(top / 32), last = Math.floor(bottom / 32);
    for (let row = first; row <= last; row++) {
      const boxes = rowPool.get(row);
      if (!boxes || !boxes.length) continue;
      for (let i = 0, n = boxes.length; i < n; i += 4) {
        if (left < boxes[i + 1] && right > boxes[i] && top < boxes[i + 3] && bottom > boxes[i + 2]) {
          return false;
        }
      }
    }
    for (let row = first; row <= last; row++) {
      let boxes = rowPool.get(row);
      if (!boxes) {
        boxes = [];
        rowPool.set(row, boxes);
      }
      if (!boxes.length) usedRows.push(boxes);
      boxes.push(left, right, top, bottom);
    }
    return true;
  }

  const visible = [];
  const checkDistricts = level === 1 || level === 2;
  // 给全市入口预留空间，避免放大后区县徽标挤掉原先可以点击的城市名。
  for (let pass = 0; pass < (checkDistricts ? 2 : 1); pass++) {
    const district = pass === 1;
    const start = visible.length;
    for (let i = 0, n = markers.length; i < n; i++) {
      const marker = markers[i];
      const isDistrict = !!marker.parentId;
      if (isDistrict !== district) continue;
      if (district && !(level === 2 || marker.parentId === 'cq')) continue;
      const x = marker.x * k + tx, y = marker.y * k + ty;
      if (x < -40 || x > maxX || y < -40 || y > maxY) continue;
      const radius = marker.count ? (marker.count > 99 ? 13 : district ? 9 : 11) : 0;
      if (radius && !reserve(x, y, radius + 1, radius + 1)) continue;
      visible.push({ marker, x, y, radius, halfWidth: marker.name.length * 6 + 3 });
    }
    for (let i = start, n = visible.length; i < n; i++) {
      const m = visible[i];
      const offset = m.radius + 10;
      const y = m.radius ? m.y + offset : m.y;
      if (reserve(m.x, y, m.halfWidth, 8.5)) m.textY = y;
      else if (m.radius && reserve(m.x, m.y - offset, m.halfWidth, 8.5)) m.textY = m.y - offset;
    }
  }
  return { visible };
}

function hitCityMarker(layout, x, y) {
  const visible = layout.visible;
  for (let i = 0, n = visible.length; i < n; i++) {
    const m = visible[i];
    const dx = x - m.x;
    if (m.radius && dx * dx + (y - m.y) * (y - m.y) <= (m.radius + 1) * (m.radius + 1)) {
      return { id: m.marker.id, badge: m.marker };
    }
    if (m.textY !== undefined && Math.abs(dx) <= m.halfWidth && Math.abs(y - m.textY) <= 8) {
      return { id: m.marker.id };
    }
  }
}

// 离屏精灵图集缓存已排版描边的地名与徽标，缩放/拖动时用 drawImage 替代每帧上千次 HarfBuzz 文本整形。
const atlasCache = new WeakMap();
function getMarkerAtlas(ctx, colors, dx, dy) {
  if (typeof document === 'undefined' || typeof ctx.drawImage !== 'function' || !colors.font) return null;
  const key = `${dx}|${dy}|${colors.primary}|${colors.onPrimary}|${colors.border}|${colors.text}|${colors.font}`;
  let atlas = atlasCache.get(ctx);
  if (atlas && atlas.key === key) return atlas;
  const logicalW = 1024;
  const logicalH = 640;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(logicalW * dx);
  canvas.height = Math.ceil(logicalH * dy);
  const actx = canvas.getContext('2d');
  if (!actx) return null;
  actx.scale(dx, dy);
  actx.textAlign = 'center';
  actx.textBaseline = 'middle';
  actx.lineJoin = 'round';
  atlas = {
    key, canvas, ctx: actx, dx, dy, logicalW, logicalH,
    x: 0, y: 0, rowH: 0, full: false,
    labels: new Map(), badges: new Map(), colors
  };
  atlasCache.set(ctx, atlas);
  return atlas;
}

function ensureLabelSprite(atlas, name, fast) {
  let sp = atlas.labels.get(name);
  if (sp !== undefined) return sp;
  if (atlas.full) return null;
  const actx = atlas.ctx;
  const labelFont = `600 12px ${atlas.colors.font}`;
  if (atlas.curFont !== labelFont) {
    actx.font = labelFont;
    atlas.curFont = labelFont;
  }
  // 地名均为全角汉字，宽度与碰撞布局保持一致，避免逐个触发字体测量。
  const tw = name.length * 12 + 8;
  const th = 20;
  if (atlas.x + tw > atlas.logicalW) {
    atlas.x = 0;
    atlas.y += atlas.rowH;
    atlas.rowH = 0;
  }
  if (atlas.y + th > atlas.logicalH) {
    atlas.full = true;
    return null;
  }
  const lx = atlas.x, ly = atlas.y;
  const cx = lx + tw / 2, cy = ly + th / 2;
  if (fast) {
    // 利用 GPU 字形缓存绘制外沿，避免首次缩放时对数百个汉字同步计算矢量描边路径。
    actx.fillStyle = atlas.colors.border;
    actx.fillText(name, cx - 1.25, cy);
    actx.fillText(name, cx + 1.25, cy);
    actx.fillText(name, cx, cy - 1.25);
    actx.fillText(name, cx, cy + 1.25);
    actx.fillStyle = atlas.colors.text;
    actx.fillText(name, cx, cy);
  } else {
    actx.strokeStyle = atlas.colors.border;
    actx.lineWidth = 3;
    actx.strokeText(name, cx, cy);
    actx.fillStyle = atlas.colors.text;
    actx.fillText(name, cx, cy);
  }
  const dx = atlas.dx, dy = atlas.dy;
  const sx = Math.floor(lx * dx), sy = Math.floor(ly * dy);
  const sw = Math.ceil((lx + tw) * dx) - sx;
  const sh = Math.ceil((ly + th) * dy) - sy;
  sp = { sx, sy, sw, sh, ox: cx * dx - sx, oy: cy * dy - sy };
  atlas.labels.set(name, sp);
  atlas.x += tw;
  if (th > atlas.rowH) atlas.rowH = th;
  return sp;
}

function ensureBadgeSprite(atlas, isDistrict, radius, text) {
  const key = (isDistrict ? 'd' : 'c') + radius + ':' + text;
  let sp = atlas.badges.get(key);
  if (sp !== undefined) return sp;
  if (atlas.full) return null;
  const sz = radius * 2 + 4;
  if (atlas.x + sz > atlas.logicalW) {
    atlas.x = 0;
    atlas.y += atlas.rowH;
    atlas.rowH = 0;
  }
  if (atlas.y + sz > atlas.logicalH) {
    atlas.full = true;
    return null;
  }
  const actx = atlas.ctx;
  const badgeFont = `700 10px ${atlas.colors.font}`;
  if (atlas.curFont !== badgeFont) {
    actx.font = badgeFont;
    atlas.curFont = badgeFont;
  }
  const lx = atlas.x, ly = atlas.y;
  const cx = lx + sz / 2, cy = ly + sz / 2;
  actx.lineWidth = 1.5;
  actx.fillStyle = isDistrict ? atlas.colors.border : atlas.colors.primary;
  actx.strokeStyle = isDistrict ? atlas.colors.primary : atlas.colors.border;
  actx.beginPath();
  actx.arc(cx, cy, radius, 0, 2 * Math.PI);
  actx.fill();
  actx.stroke();
  actx.fillStyle = isDistrict ? atlas.colors.primary : atlas.colors.onPrimary;
  actx.fillText(text, cx, cy + 0.5);
  const dx = atlas.dx, dy = atlas.dy;
  const sx = Math.floor(lx * dx), sy = Math.floor(ly * dy);
  const sw = Math.ceil((lx + sz) * dx) - sx;
  const sh = Math.ceil((ly + sz) * dy) - sy;
  sp = { sx, sy, sw, sh, ox: cx * dx - sx, oy: cy * dy - sy };
  atlas.badges.set(key, sp);
  atlas.x += sz;
  if (sz > atlas.rowH) atlas.rowH = sz;
  return sp;
}

// 供进入市级前在空闲帧分批预热地名精灵，消除首次跨过 3 倍时的集中文字排版卡顿。
function prewarmMarkerLabels(ctx, markers, colors, dx, dy, startIdx, budgetMs = 2) {
  const atlas = getMarkerAtlas(ctx, colors, dx, dy);
  if (!atlas || atlas.full) return markers.length;
  const deadline = performance.now() + budgetMs;
  let i = startIdx;
  while (i < markers.length) {
    ensureLabelSprite(atlas, markers[i++].name, true);
    if (atlas.full || performance.now() >= deadline) break;
  }
  return i;
}

function drawCityMarkers(ctx, layout, frame, dx, dy) {
  const { colors, transform, fontPending } = frame;
  const moving = frame.settled === false;
  const { visible } = layout;

  // 1. 合并所有引线到单次路径描边。
  let hasLeader = false;
  for (let i = 0, n = visible.length; i < n; i++) {
    const m = visible[i];
    if (m.marker.dx || m.marker.dy) {
      if (!hasLeader) {
        hasLeader = true;
        ctx.strokeStyle = colors.primary;
        ctx.lineWidth = 1.5;
        ctx.lineJoin = 'round';
        ctx.beginPath();
      }
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(m.x - m.marker.dx * transform.k, m.y - m.marker.dy * transform.k);
    }
  }
  if (hasLeader) ctx.stroke();

  // 等待字体时只绘制一遍临时文字，不生成需要立即丢弃的精灵。
  if (fontPending) return drawMarkersDirect(ctx, visible, visible, colors, true, true);
  const atlas = getMarkerAtlas(ctx, colors, dx, dy);
  if (atlas) {
    // 阶段一：先集中补齐缺失精灵，避免写入 atlas 与 drawImage 交替触发 GPU 渲染目标切换。
    let baked = 0;
    const maxBakePerMovingFrame = 24;
    for (let i = 0, n = visible.length; i < n; i++) {
      const m = visible[i];
      if (m.radius) {
        const text = m.marker.count > 99 ? '99+' : String(m.marker.count);
        ensureBadgeSprite(atlas, !!m.marker.parentId, m.radius, text);
      }
      if (m.textY !== undefined && !atlas.labels.has(m.marker.name) && (!moving || baked < maxBakePerMovingFrame)) {
        if (ensureLabelSprite(atlas, m.marker.name, moving || visible.length > 32)) baked++;
      }
    }

    // 阶段二：统一从 GPU 纹理图集贴图，整帧零 FBO 交替切换、零每帧 HarfBuzz 文本整形。
    ctx.resetTransform();
    const img = atlas.canvas;
    const fallbackBadges = [];
    const fallbackLabels = [];
    for (let i = 0, n = visible.length; i < n; i++) {
      const m = visible[i];
      if (!m.radius) continue;
      const key = (m.marker.parentId ? 'd' : 'c') + m.radius + ':' + (m.marker.count > 99 ? '99+' : m.marker.count);
      const sp = atlas.badges.get(key);
      if (sp) {
        ctx.drawImage(img, sp.sx, sp.sy, sp.sw, sp.sh, Math.round(m.x * dx - sp.ox), Math.round(m.y * dy - sp.oy), sp.sw, sp.sh);
      } else {
        fallbackBadges.push(m);
      }
    }
    for (let i = 0, n = visible.length; i < n; i++) {
      const m = visible[i];
      if (m.textY === undefined) continue;
      const sp = atlas.labels.get(m.marker.name);
      if (sp) {
        ctx.drawImage(img, sp.sx, sp.sy, sp.sw, sp.sh, Math.round(m.x * dx - sp.ox), Math.round(m.textY * dy - sp.oy), sp.sw, sp.sh);
      } else {
        fallbackLabels.push(m);
      }
    }
    if (!fallbackBadges.length && !fallbackLabels.length) return;
    ctx.setTransform(dx, 0, 0, dy, 0, 0);
    // 手势首帧未入图集的剩余地名采用单次 fillText 临时绘制，避免回退路径触发 5 倍文本整形峰值。
    drawMarkersDirect(ctx, fallbackBadges, fallbackLabels, colors, moving, true);
    return;
  }

  // 回退路径（无 DOM 或单元测试 mock ctx）。
  drawMarkersDirect(ctx, visible, visible, colors, moving, false);
}

function drawMarkersDirect(ctx, badgeList, labelList, colors, moving, fastFallback) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 1.5;
  ctx.font = `700 10px ${colors.font}`;
  for (let i = 0, n = badgeList.length; i < n; i++) {
    const { marker, x, y, radius } = badgeList[i];
    if (!radius) continue;
    // 市级保留实心总数。区县使用浅底描边，避免把两层数字误认为并列计数。
    ctx.fillStyle = marker.parentId ? colors.border : colors.primary;
    ctx.strokeStyle = marker.parentId ? colors.primary : colors.border;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = marker.parentId ? colors.primary : colors.onPrimary;
    ctx.fillText(marker.count > 99 ? '99+' : marker.count, x, y + 0.5);
  }
  ctx.font = `600 12px ${colors.font}`;
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 3;
  ctx.fillStyle = colors.text;
  for (let i = 0, n = labelList.length; i < n; i++) {
    const { marker, x, textY } = labelList[i];
    if (textY === undefined) continue;
    if (moving) {
      if (!fastFallback) {
        ctx.fillStyle = colors.border;
        ctx.fillText(marker.name, x - 1.25, textY);
        ctx.fillText(marker.name, x + 1.25, textY);
        ctx.fillText(marker.name, x, textY - 1.25);
        ctx.fillText(marker.name, x, textY + 1.25);
        ctx.fillStyle = colors.text;
      }
    } else {
      ctx.strokeText(marker.name, x, textY);
    }
    ctx.fillText(marker.name, x, textY);
  }
}

function paintCityGeometry(ctx, transform, w, h, frame, model) {
  const { regions, borders } = model;
  const { colors, selectedId, level } = frame;
  const { canvas } = ctx;
  const { x, y, k } = transform;
  const dx = canvas.width / w, dy = canvas.height / h;
  const kdx = k * dx, kdy = k * dy, xdx = x * dx, ydy = y * dy;
  const left = -x / k, top = -y / k;
  // 手势中使用单物理像素的抗锯齿细线，省界加粗。保持原生分辨率和完整路径。
  const moving = frame.settled === false;
  const hairline = 0.99 / (k * Math.max(dx, dy));
  const right = left + w / k, bottom = top + h / k;

  ctx.resetTransform();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(kdx, 0, 0, kdy, xdx, ydy);
  // 标注会把连接方式改成圆角。每帧固定使用斜角，避免首帧尖刺和重复细分边界拐角。
  ctx.lineJoin = 'bevel';

  // 南海诸岛插图边框与文字（在视口内时绘制，避免依赖隐藏的 SVG 层）
  if (850 <= right && 946 >= left && 540 <= bottom && 690 >= top) {
    ctx.strokeStyle = colors.outline || colors.border;
    ctx.lineWidth = 1 / k;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(850, 540, 96, 150, 6);
    else ctx.rect(850, 540, 96, 150);
    ctx.stroke();
    ctx.fillStyle = colors.insetText || colors.text;
    ctx.font = `500 11px ${colors.font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('南海诸岛', 898, 682);
  }

  const hasDistricts = !!(model.districts && model.districts.size > 0 && (level === 1 || level === 2));
  let curFill = null;
  let curStroke = colors.border;
  let curLineWidth = -1;
  ctx.strokeStyle = curStroke;

  for (let i = 0, n = regions.length; i < n; i++) {
    const region = regions[i];
    const b = region.bounds;
    if (b[0] > right || b[2] < left || b[1] > bottom || b[3] < top) continue;
    const path = regionPath(region);
    const children = hasDistricts && (level === 2 || region.id === 'cq') ? model.districts.get(region.id) : null;
    const fillColor = region.id === selectedId ? colors.selected : region.count ? colors.fill : colors.empty;
    if (curFill !== fillColor) {
      ctx.fillStyle = fillColor;
      curFill = fillColor;
    }
    ctx.fill(path);
    if (children) {
      // 区县与市界的简化精度不同，沿底图市界裁切，避免覆盖邻市。
      ctx.save();
      ctx.clip(path);
      const dw = moving ? hairline : 0.9 / k;
      ctx.lineWidth = dw;
      ctx.strokeStyle = colors.border;
      let dFill = curFill;
      for (let j = 0, dn = children.length; j < dn; j++) {
        const district = children[j];
        const db = district.bounds;
        if (db[0] > right || db[2] < left || db[1] > bottom || db[3] < top) continue;
        const area = regionPath(district);
        if (region.id !== selectedId) {
          const fc = district.id === selectedId ? colors.selected : district.count ? colors.fill : colors.empty;
          if (dFill !== fc) {
            ctx.fillStyle = fc;
            dFill = fc;
          }
          ctx.fill(area);
        }
        ctx.stroke(area);
      }
      ctx.restore();
      // restore 恢复了裁切前的样式，同步本地跟踪状态
      curStroke = colors.border;
      ctx.strokeStyle = curStroke;
    }
    if (region.id === '460300') {
      // 南海岛礁面积极小，使用同色细描边保持清晰可见，避免被白边吞没。
      ctx.strokeStyle = fillColor;
      ctx.lineWidth = 0.65 / k;
      ctx.stroke(path);
      ctx.strokeStyle = colors.border;
      curStroke = colors.border;
      curLineWidth = -1;
    } else {
      const lw = moving ? hairline : (children ? 2 : 1.25) / k;
      if (curLineWidth !== lw) {
        ctx.lineWidth = lw;
        curLineWidth = lw;
      }
      ctx.stroke(path);
    }
  }

  function strokeProvince(province) {
    const path = regionPath(province);
    if (province.id === 'han') {
      // 仅对海南本岛区域绘制粗省界，保留南海插图内的岛礁清晰度。
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, 848, 700);
      ctx.clip();
    }
    ctx.stroke(path);
    if (moving && province.id !== selectedId) {
      // 用紧邻的 3 趟细线形成 2px 省界，较 5 趟减少 40% 描边并保持与市界清晰区分。
      ctx.setTransform(kdx, 0, 0, kdy, xdx + 1, ydy);
      ctx.stroke(path);
      ctx.setTransform(kdx, 0, 0, kdy, xdx, ydy + 1);
      ctx.stroke(path);
      ctx.setTransform(kdx, 0, 0, kdy, xdx, ydy);
    }
    if (province.id === 'han') ctx.restore();
  }
  // 相邻省份共用边界。最后再描选中省份，避免后画的普通边界盖住部分高亮。
  ctx.lineWidth = moving ? hairline : 2.875 / k;
  ctx.strokeStyle = colors.border;
  let selectedProvince;
  for (let i = 0, n = borders.length; i < n; i++) {
    const province = borders[i];
    const b = province.bounds;
    if (b[0] > right || b[2] < left || b[1] > bottom || b[3] < top) continue;
    if (province.id === selectedId) selectedProvince = province;
    else strokeProvince(province);
  }
  if (selectedProvince) {
    ctx.lineWidth = 2.875 / k;
    ctx.strokeStyle = colors.primary;
    strokeProvince(selectedProvince);
  }
}

// 标注和命中始终按本帧变换重新排版，停止手势后用原始路径精确重绘。
function paintCityFrame(ctx, model, frame) {
  const { markers, w, h } = model;
  const { transform, level } = frame;
  const moving = frame.settled === false;
  if (!moving || !model.drawMotion?.(ctx, frame, paintCityGeometry, model)) {
    paintCityGeometry(ctx, transform, w, h, frame, model);
  }
  const dx = ctx.canvas.width / w, dy = ctx.canvas.height / h;
  ctx.setTransform(dx, 0, 0, dy, 0, 0);
  const layout = layoutCityMarkers(markers, transform, w, h, level);
  // 隐藏的地名不响应点击，也不留下指向港澳的孤立引线。
  const vis = layout.visible;
  let write = 0;
  for (let i = 0, n = vis.length; i < n; i++) {
    if (vis[i].radius || vis[i].textY !== undefined) vis[write++] = vis[i];
  }
  vis.length = write;
  drawCityMarkers(ctx, layout, frame, dx, dy);
  ctx.resetTransform();
  return layout;
}

if (typeof module !== 'undefined') {
  module.exports = {
    intersects, layoutCityMarkers, hitCityMarker, districtsVisible,
    paintCityFrame, prewarmMarkerLabels
  };
}
