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

// 多页离屏精灵图集缓存已排版描边的地名与徽标，缩放/拖动时用 drawImage 替代每帧文本整形。
const atlasCache = new WeakMap();
function createAtlasPage(logicalW, logicalH, dx, dy) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(logicalW * dx);
  canvas.height = Math.ceil(logicalH * dy);
  const actx = canvas.getContext('2d');
  if (!actx) return null;
  actx.scale(dx, dy);
  actx.textAlign = 'center';
  actx.textBaseline = 'middle';
  actx.lineJoin = 'round';
  return { canvas, ctx: actx, x: 0, y: 0, rowH: 0, curFont: '' };
}

function getMarkerAtlas(ctx, colors, dx, dy) {
  if (typeof document === 'undefined' || typeof ctx.drawImage !== 'function' || !colors.font) return null;
  const key = `${dx}|${dy}|${colors.primary}|${colors.onPrimary}|${colors.border}|${colors.text}|${colors.font}`;
  let atlas = atlasCache.get(ctx);
  if (atlas && atlas.key === key) return atlas;
  const logicalW = 1024;
  const logicalH = 640;
  const page = createAtlasPage(logicalW, logicalH, dx, dy);
  if (!page) return null;
  atlas = {
    key, pages: [page], page, dx, dy, logicalW, logicalH, full: false,
    labels: new Map(), badges: new Map(), colors
  };
  atlasCache.set(ctx, atlas);
  return atlas;
}

function allocAtlasSlot(atlas, tw, th) {
  let p = atlas.page;
  if (p.x + tw > atlas.logicalW) {
    p.x = 0;
    p.y += p.rowH;
    p.rowH = 0;
  }
  if (p.y + th > atlas.logicalH) {
    if (atlas.pages.length >= 4) {
      atlas.full = true;
      return null;
    }
    const next = createAtlasPage(atlas.logicalW, atlas.logicalH, atlas.dx, atlas.dy);
    if (!next) {
      atlas.full = true;
      return null;
    }
    atlas.pages.push(next);
    atlas.page = next;
    p = next;
  }
  const lx = p.x, ly = p.y;
  p.x += tw;
  if (th > p.rowH) p.rowH = th;
  return { page: p, lx, ly };
}

function getHaloScratch(atlas) {
  if (atlas.scratch) return atlas.scratch;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(atlas.logicalW * atlas.dx);
  canvas.height = Math.ceil(atlas.logicalH * atlas.dy);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.scale(atlas.dx, atlas.dy);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  atlas.scratch = { canvas, ctx, curFont: '' };
  return atlas.scratch;
}

function bakeLabelBatch(atlas, names, fast) {
  if (!names.length || atlas.full) return 0;
  const dx = atlas.dx, dy = atlas.dy;
  const th = 20;
  const labelFont = `600 12px ${atlas.colors.font}`;
  const groups = new Map();
  let baked = 0;
  for (let i = 0, n = names.length; i < n; i++) {
    const name = names[i];
    if (atlas.labels.has(name)) continue;
    // 地名均为全角汉字，宽度与碰撞布局保持一致，避免逐个触发字体测量。
    const tw = name.length * 12 + 8;
    const slot = allocAtlasSlot(atlas, tw, th);
    if (!slot) break;
    const { page, lx, ly } = slot;
    const cx = lx + tw / 2, cy = ly + th / 2;
    const sx = Math.floor(lx * dx), sy = Math.floor(ly * dy);
    const sw = Math.ceil((lx + tw) * dx) - sx;
    const sh = Math.ceil((ly + th) * dy) - sy;
    const sp = { page: page.canvas, sx, sy, sw, sh, ox: cx * dx - sx, oy: cy * dy - sy };
    atlas.labels.set(name, sp);
    let info = groups.get(page);
    if (!info) {
      info = { list: [], minY: ly, maxY: ly + th };
      groups.set(page, info);
    } else {
      if (ly < info.minY) info.minY = ly;
      if (ly + th > info.maxY) info.maxY = ly + th;
    }
    info.list.push(name, cx, cy);
    baked++;
  }
  const scratch = fast ? getHaloScratch(atlas) : null;
  // 按页集中排版：批量场景仅做 1 趟 fillText，再用离屏贴图 4 向偏置合成外沿并着色，减少 80% 文本整形。
  for (const [page, { list, minY, maxY }] of groups) {
    const actx = page.ctx;
    if (fast && scratch && list.length >= 12) {
      const sctx = scratch.ctx;
      const py0 = Math.max(0, Math.floor((minY - 2) * dy));
      const py1 = Math.min(scratch.canvas.height, Math.ceil((maxY + 2) * dy));
      const ph = py1 - py0;
      const ly0 = py0 / dy, lh = ph / dy;
      sctx.save();
      sctx.resetTransform();
      sctx.clearRect(0, py0, scratch.canvas.width, ph);
      sctx.restore();
      if (scratch.curFont !== labelFont) {
        sctx.font = labelFont;
        scratch.curFont = labelFont;
      }
      sctx.fillStyle = atlas.colors.border;
      for (let i = 0; i < list.length; i += 3) {
        sctx.fillText(list[i], list[i + 1], list[i + 2]);
      }
      const sw = scratch.canvas.width;
      const lw = sw / dx;
      actx.drawImage(scratch.canvas, 0, py0, sw, ph, -1.25, ly0, lw, lh);
      actx.drawImage(scratch.canvas, 0, py0, sw, ph, 1.25, ly0, lw, lh);
      actx.drawImage(scratch.canvas, 0, py0, sw, ph, 0, ly0 - 1.25, lw, lh);
      actx.drawImage(scratch.canvas, 0, py0, sw, ph, 0, ly0 + 1.25, lw, lh);
      sctx.globalCompositeOperation = 'source-in';
      sctx.fillStyle = atlas.colors.text;
      sctx.fillRect(0, ly0, lw, lh);
      sctx.globalCompositeOperation = 'source-over';
      actx.drawImage(scratch.canvas, 0, py0, sw, ph, 0, ly0, lw, lh);
      continue;
    }
    if (page.curFont !== labelFont) {
      actx.font = labelFont;
      page.curFont = labelFont;
    }
    if (fast) {
      actx.fillStyle = atlas.colors.border;
      for (let i = 0; i < list.length; i += 3) {
        const name = list[i], cx = list[i + 1], cy = list[i + 2];
        actx.fillText(name, cx - 1.25, cy);
        actx.fillText(name, cx + 1.25, cy);
        actx.fillText(name, cx, cy - 1.25);
        actx.fillText(name, cx, cy + 1.25);
      }
      actx.fillStyle = atlas.colors.text;
      for (let i = 0; i < list.length; i += 3) {
        actx.fillText(list[i], list[i + 1], list[i + 2]);
      }
    } else {
      actx.strokeStyle = atlas.colors.border;
      actx.lineWidth = 3;
      for (let i = 0; i < list.length; i += 3) {
        actx.strokeText(list[i], list[i + 1], list[i + 2]);
      }
      actx.fillStyle = atlas.colors.text;
      for (let i = 0; i < list.length; i += 3) {
        actx.fillText(list[i], list[i + 1], list[i + 2]);
      }
    }
  }
  return baked;
}

function ensureBadgeSprite(atlas, isDistrict, radius, text) {
  const key = (isDistrict ? 'd' : 'c') + radius + ':' + text;
  let sp = atlas.badges.get(key);
  if (sp !== undefined) return sp;
  if (atlas.full) return null;
  const sz = radius * 2 + 4;
  const slot = allocAtlasSlot(atlas, sz, sz);
  if (!slot) return null;
  const { page, lx, ly } = slot;
  const actx = page.ctx;
  const badgeFont = `700 10px ${atlas.colors.font}`;
  if (page.curFont !== badgeFont) {
    actx.font = badgeFont;
    page.curFont = badgeFont;
  }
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
  sp = { page: page.canvas, sx, sy, sw, sh, ox: cx * dx - sx, oy: cy * dy - sy };
  atlas.badges.set(key, sp);
  return sp;
}

// 供进入市级前在空闲帧分批预热地名精灵，消除首次跨过 3 倍时的集中文字排版卡顿。
function prewarmMarkerLabels(ctx, markers, colors, dx, dy, startIdx, budgetMs = 2) {
  const atlas = getMarkerAtlas(ctx, colors, dx, dy);
  if (!atlas || atlas.full) return markers.length;
  const deadline = performance.now() + budgetMs;
  let i = startIdx;
  while (i < markers.length) {
    const batch = [];
    while (i < markers.length && batch.length < 16) {
      const name = markers[i++].name;
      if (!atlas.labels.has(name)) batch.push(name);
    }
    if (batch.length) bakeLabelBatch(atlas, batch, true);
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
    // 阶段一：分批补齐缺失徽标与地名精灵，避免字体切换抖动和读写交替。
    const missingLabels = [];
    const maxBakePerMovingFrame = 24;
    for (let i = 0, n = visible.length; i < n; i++) {
      const m = visible[i];
      if (m.radius) {
        const text = m.marker.count > 99 ? '99+' : String(m.marker.count);
        ensureBadgeSprite(atlas, !!m.marker.parentId, m.radius, text);
      }
      if (m.textY !== undefined && !atlas.labels.has(m.marker.name) && (!moving || missingLabels.length < maxBakePerMovingFrame)) {
        missingLabels.push(m.marker.name);
      }
    }
    if (missingLabels.length) {
      bakeLabelBatch(atlas, missingLabels, moving || visible.length > 32);
    }

    // 阶段二：统一从 GPU 纹理图集贴图，整帧零 FBO 交替切换、零每帧文本整形。
    ctx.resetTransform();
    const fallbackBadges = [];
    const fallbackLabels = [];
    for (let i = 0, n = visible.length; i < n; i++) {
      const m = visible[i];
      if (!m.radius) continue;
      const key = (m.marker.parentId ? 'd' : 'c') + m.radius + ':' + (m.marker.count > 99 ? '99+' : m.marker.count);
      const sp = atlas.badges.get(key);
      if (sp) {
        ctx.drawImage(sp.page, sp.sx, sp.sy, sp.sw, sp.sh, Math.round(m.x * dx - sp.ox), Math.round(m.y * dy - sp.oy), sp.sw, sp.sh);
      } else {
        fallbackBadges.push(m);
      }
    }
    for (let i = 0, n = visible.length; i < n; i++) {
      const m = visible[i];
      if (m.textY === undefined) continue;
      const sp = atlas.labels.get(m.marker.name);
      if (sp) {
        ctx.drawImage(sp.page, sp.sx, sp.sy, sp.sw, sp.sh, Math.round(m.x * dx - sp.ox), Math.round(m.textY * dy - sp.oy), sp.sw, sp.sh);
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
  ctx.font = `${fastFallback ? 400 : 600} 12px ${colors.font}`;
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
  const visFilled = [];
  const visEmpty = [];
  const visDistrictParents = [];
  let visSelected = null;
  let visSansha = null;

  for (let i = 0, n = regions.length; i < n; i++) {
    const region = regions[i];
    const b = region.bounds;
    if (b[0] > right || b[2] < left || b[1] > bottom || b[3] < top) continue;
    const path = regionPath(region);
    if (region.id === selectedId) visSelected = [region, path];
    else if (region.count) visFilled.push(region, path);
    else visEmpty.push(region, path);
    if (region.id === '460300') visSansha = [region, path];
    else if (hasDistricts && (level === 2 || region.id === 'cq')) {
      const children = model.districts.get(region.id);
      if (children) visDistrictParents.push(region, path, children);
    }
  }

  // 阶段一：按填充色分批填充全部可见城市，避免 fill/stroke 交替打断 GPU 批处理管线。
  if (visFilled.length) {
    ctx.fillStyle = colors.fill;
    for (let i = 1, n = visFilled.length; i < n; i += 2) ctx.fill(visFilled[i]);
  }
  if (visEmpty.length) {
    ctx.fillStyle = colors.empty;
    for (let i = 1, n = visEmpty.length; i < n; i += 2) ctx.fill(visEmpty[i]);
  }
  if (visSelected) {
    ctx.fillStyle = colors.selected;
    ctx.fill(visSelected[1]);
  }

  // 阶段二：统一描边全部普通市界（单次管线切换）。
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = moving ? hairline : 1.25 / k;
  for (let i = 0, n = visFilled.length; i < n; i += 2) {
    if (visFilled[i].id !== '460300') ctx.stroke(visFilled[i + 1]);
  }
  for (let i = 0, n = visEmpty.length; i < n; i += 2) {
    if (visEmpty[i].id !== '460300') ctx.stroke(visEmpty[i + 1]);
  }
  if (visSelected && visSelected[0].id !== '460300') ctx.stroke(visSelected[1]);

  if (visSansha) {
    const [region, path] = visSansha;
    // 南海岛礁面积极小，使用同色细描边保持清晰可见，避免被白边吞没。
    ctx.strokeStyle = region.id === selectedId ? colors.selected : region.count ? colors.fill : colors.empty;
    ctx.lineWidth = 0.65 / k;
    ctx.stroke(path);
    ctx.strokeStyle = colors.border;
  }

  // 阶段三：绘制可见的区县裁剪与内部边界，再加粗其外围市界。
  if (visDistrictParents.length) {
    const dw = moving ? hairline : 0.9 / k;
    const parentW = moving ? hairline : 2 / k;
    for (let p = 0, pn = visDistrictParents.length; p < pn; p += 3) {
      const region = visDistrictParents[p];
      const path = visDistrictParents[p + 1];
      const children = visDistrictParents[p + 2];
      const parentFill = region.id === selectedId ? colors.selected : region.count ? colors.fill : colors.empty;
      ctx.save();
      ctx.clip(path);
      ctx.lineWidth = dw;
      ctx.strokeStyle = colors.border;
      if (region.id !== selectedId) {
        let dFill = null;
        for (let j = 0, dn = children.length; j < dn; j++) {
          const district = children[j];
          const db = district.bounds;
          if (db[0] > right || db[2] < left || db[1] > bottom || db[3] < top) continue;
          const fc = district.id === selectedId ? colors.selected : district.count ? colors.fill : colors.empty;
          if (fc !== parentFill) {
            if (dFill !== fc) {
              ctx.fillStyle = fc;
              dFill = fc;
            }
            ctx.fill(regionPath(district));
          }
        }
      }
      for (let j = 0, dn = children.length; j < dn; j++) {
        const district = children[j];
        const db = district.bounds;
        if (db[0] > right || db[2] < left || db[1] > bottom || db[3] < top) continue;
        ctx.stroke(regionPath(district));
      }
      ctx.restore();
      if (!moving) {
        ctx.strokeStyle = colors.border;
        ctx.lineWidth = parentW;
        ctx.stroke(path);
      }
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
      // 用紧邻的 3 趟细线形成 2px 省界，走 GPU hairline 快速路径并保持与市界清晰区分。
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
    if (!moving) model.drawMotion?.observe?.(transform, ctx, model, frame.level);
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

// 供 app.js 在按需加载市级资源后挂载市/区县图层与分包调度，减少首屏关键脚本体积。
function createCityLayerCore(canvas, viewport, width, height, fitScale, drawMotion) {
  const viewportNode = viewport.node();
  const ctx = canvas.getContext('2d');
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

    const city = matchCity(item, key);
    if (city) {
      State.rowCities.set(item, city);
      if (!State.cityGroupsMap.has(city.id)) State.cityGroupsMap.set(city.id, []);
      State.cityGroupsMap.get(city.id).push(item);
    }
    const district = matchDistrict(item, city?.id || provinces.get(key)?.id);
    if (!district) continue;
    State.rowDistricts.set(item, district);
    if (!State.districtGroupsMap.has(district.id)) State.districtGroupsMap.set(district.id, []);
    State.districtGroupsMap.get(district.id).push(item);
  }

  State.districtParents = cityRegions.filter(region => BandoriMap.districts[region.id] &&
    (!region.province || regionRows(region).length > CONFIG.DISTRICT_GROUP_THRESHOLD));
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
    if (!intersects(region, left, top, right, bottom)) continue;
    loadDistrict(parentId);
  }
}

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

if (typeof module !== 'undefined') {
  module.exports = {
    intersects, layoutCityMarkers, hitCityMarker, districtsVisible,
    paintCityFrame, prewarmMarkerLabels
  };
}
