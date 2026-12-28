// 同一条路径供底图、局部重绘和点击命中使用，缩放和 resize 不重复解析。
const mapPaths = new WeakMap();
function regionPath(region) {
  if (!mapPaths.has(region)) mapPaths.set(region, new Path2D(region.d));
  return mapPaths.get(region);
}

function intersects(region, left, top, right, bottom) {
  const [x0, y0, x1, y1] = region.bounds;
  return x0 <= right && x1 >= left && y0 <= bottom && y1 >= top;
}

// 0 为未加载或省级，1 为市级，2 为区县级。边界、标注与点击使用同一规则。
function districtsVisible(parentId, level) {
  return level === 2 || (level === 1 && parentId === 'cq');
}

// 标注位置与命中范围统一用画布的逻辑像素。先放群数，再在上下两侧尝试地名。
function layoutCityMarkers(markers, transform, pad, width, height, level) {
  const scale = Math.min(1, Math.max(0.85, transform.k / 3));
  // 徽标和地名的高度最多 28px。按 32px 分行，仅检查本行和跨行的矩形。
  const occupied = new Map();
  function reserve(x, y, halfWidth, halfHeight) {
    const left = x - halfWidth, right = x + halfWidth;
    const top = y - halfHeight, bottom = y + halfHeight;
    const first = Math.floor(top / 32), last = Math.floor(bottom / 32);
    for (let row = first; row <= last; row++) {
      const boxes = occupied.get(row);
      if (!boxes) continue;
      for (const b of boxes) {
        if (left < b.right && right > b.left && top < b.bottom && bottom > b.top) return false;
      }
    }
    const box = { left, right, top, bottom };
    for (let row = first; row <= last; row++) {
      if (!occupied.has(row)) occupied.set(row, []);
      occupied.get(row).push(box);
    }
    return true;
  }

  const visible = [];
  // 给全市入口预留空间，避免放大后区县徽标挤掉原先可以点击的城市名。
  for (const district of [false, true]) {
    const start = visible.length;
    for (const marker of markers) {
      if (!!marker.parentId !== district || (district && !districtsVisible(marker.parentId, level))) continue;
      const x = marker.x * transform.k + transform.x + pad, y = marker.y * transform.k + transform.y + pad;
      if (x < -40 || x > width + 40 || y < -40 || y > height + 40) continue;
      const radius = marker.count ? (marker.count > 99 ? 13 : district ? 9 : 11) * scale : 0;
      if (radius && !reserve(x, y, radius + 1, radius + 1)) continue;
      visible.push({ marker, x, y, radius, halfWidth: (marker.name.length * 6 + 3) * scale });
    }
    for (let i = start; i < visible.length; i++) {
      const m = visible[i];
      const offset = m.radius + 10 * scale;
      const y = m.radius ? m.y + offset : m.y;
      if (reserve(m.x, y, m.halfWidth, 8.5 * scale)) m.textY = y;
      else if (m.radius && reserve(m.x, m.y - offset, m.halfWidth, 8.5 * scale)) m.textY = m.y - offset;
    }
  }
  return { visible, scale };
}

function hitCityMarker(layout, x, y) {
  for (const m of layout.visible) {
    const dx = x - m.x;
    if (m.radius && dx * dx + (y - m.y) ** 2 <= (m.radius + 1) ** 2) {
      return { id: m.marker.id, badge: m.marker };
    }
    if (m.textY !== undefined && Math.abs(dx) <= m.halfWidth && Math.abs(y - m.textY) <= 8 * layout.scale) {
      return { id: m.marker.id };
    }
  }
}

function drawCityMarkers(ctx, layout, colors, transform) {
  const { visible, scale } = layout;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 1.5 * scale;
  ctx.font = `700 ${10 * scale}px ${colors.font}`;
  for (const { marker, x, y, radius } of visible) {
    if (marker.dx || marker.dy) {
      ctx.strokeStyle = colors.primary;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - marker.dx * transform.k, y - marker.dy * transform.k);
      ctx.stroke();
    }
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
  ctx.font = `600 ${12 * scale}px ${colors.font}`;
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 3 * scale;
  ctx.fillStyle = colors.text;
  for (const { marker, x, textY } of visible) {
    if (textY === undefined) continue;
    ctx.strokeText(marker.name, x, textY);
    ctx.fillText(marker.name, x, textY);
  }
}

// Worker 与本地文件模式共用同一套绘制逻辑，返回实际画出的标注以便准确命中。
function paintCityFrame(ctx, model, frame) {
  const { regions, borders, markers, pad, w, h } = model;
  const { transform, colors, selectedId, level } = frame;
  const density = frame.density || model.density;
  const { canvas } = ctx;
  const { x, y, k } = transform;
  const left = (-x - pad) / k, top = (-y - pad) / k;
  const right = left + w / k, bottom = top + h / k;
  const inView = region => intersects(region, left, top, right, bottom);

  ctx.resetTransform();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(k * density, 0, 0, k * density, (x + pad) * density, (y + pad) * density);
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
    ctx.font = `500 ${11}px ${colors.font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('南海诸岛', 898, 682);
  }

  ctx.strokeStyle = colors.border;
  for (const region of regions) {
    if (!inView(region)) continue;
    const path = regionPath(region);
    const children = districtsVisible(region.id, level) && model.districts.get(region.id);
    const fillColor = region.id === selectedId ? colors.selected : region.count ? colors.fill : colors.empty;
    ctx.fillStyle = fillColor;
    ctx.fill(path);
    if (children) {
      // 区县与市界的简化精度不同，沿底图市界裁切，避免覆盖邻市。
      ctx.save();
      ctx.clip(path);
      ctx.lineWidth = 0.9 / k;
      ctx.strokeStyle = colors.border;
      for (const district of children) {
        if (!inView(district)) continue;
        const area = regionPath(district);
        if (region.id !== selectedId) {
          ctx.fillStyle = district.id === selectedId ? colors.selected : district.count ? colors.fill : colors.empty;
          ctx.fill(area);
        }
        ctx.stroke(area);
      }
      ctx.restore();
    }
    if (region.id === '460300') {
      // 南海岛礁面积极小，使用同色细描边保持清晰可见，避免被白边吞没。
      ctx.strokeStyle = fillColor;
      ctx.lineWidth = 0.65 / k;
      ctx.stroke(path);
      ctx.strokeStyle = colors.border;
    } else {
      ctx.lineWidth = (children ? 2 : 1.25) / k;
      ctx.stroke(path);
    }
  }
  function strokeProvince(province) {
    if (province.id === 'han') {
      // 仅对海南本岛区域绘制粗省界，保留南海插图内的岛礁清晰度。
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, 848, 700);
      ctx.clip();
      ctx.stroke(regionPath(province));
      ctx.restore();
    } else {
      ctx.stroke(regionPath(province));
    }
  }
  // 相邻省份共用边界。最后再描选中省份，避免后画的普通边界盖住部分高亮。
  ctx.lineWidth = 2.875 / k;
  ctx.strokeStyle = colors.border;
  let selectedProvince;
  for (const province of borders) {
    if (!inView(province)) continue;
    if (province.id === selectedId) selectedProvince = province;
    else strokeProvince(province);
  }
  if (selectedProvince) {
    ctx.strokeStyle = colors.primary;
    strokeProvince(selectedProvince);
  }
  ctx.setTransform(density, 0, 0, density, 0, 0);
  const layout = layoutCityMarkers(markers, transform, pad, w, h, level);
  // 隐藏的地名无需传回主线程，也不应留下指向港澳的孤立引线。
  layout.visible = layout.visible.filter(m => m.radius || m.textY !== undefined);
  drawCityMarkers(ctx, layout, colors, transform);
  ctx.resetTransform();
  return layout;
}

// 根据当前缓存帧的像素密度和实际位图尺寸，计算在固定逻辑尺寸 CSS 盒子上的精确屏幕变换。
// 这样无论渲染草稿帧 (draftDensity) 还是高清帧 (density)，同一地图点在屏幕上的位置始终严格一致。
function computeCityCanvasTransform(cachedTransform, currentTransform, pad, w, h, density, pixelWidth, pixelHeight) {
  const bw = pixelWidth || Math.ceil(w * density);
  const bh = pixelHeight || Math.ceil(h * density);
  const ratio = currentTransform.k / cachedTransform.k;
  const sx = ratio * (bw / (w * density));
  const sy = ratio * (bh / (h * density));
  const tx = currentTransform.x - (cachedTransform.x + pad) * ratio;
  const ty = currentTransform.y - (cachedTransform.y + pad) * ratio;
  return { tx, ty, sx, sy, ratio };
}

if (typeof module !== 'undefined') {
  module.exports = { intersects, layoutCityMarkers, hitCityMarker, districtsVisible, computeCityCanvasTransform };
} else if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  // OffscreenCanvas 无法继承页面的 @font-face。先用系统字体绘制，字体就绪后再刷新。
  if (self.fonts && typeof FontFace !== 'undefined') {
    const font = new FontFace('Noto Sans SC', 'url("./vendor/noto-sans-sc.woff2")', { weight: '100 900' });
    font.load().then(loaded => {
      self.fonts.add(loaded);
      self.postMessage({ fontReady: true });
    }).catch(() => { /* 字体不可用时继续使用系统字体。 */ });
  }

  let model, fullCtx, draftCtx;
  self.onmessage = ({ data }) => {
    if (data.addDistricts) {
      for (const [parentId, rows] of data.addDistricts) {
        model.districts.set(parentId, rows);
      }
      model.markers = data.markers;
      return;
    }
    if (data.districts) {
      model.districts = data.districts;
      model.markers = data.markers;
      // 刷新群数时沿用已解析的市界、画布和字体。
      model.regions.forEach((region, i) => { region.count = data.counts[i]; });
      return;
    }
    if (data.model) {
      model = data.model;
      const fullCanvas = new OffscreenCanvas(Math.ceil(model.w * model.density), Math.ceil(model.h * model.density));
      fullCtx = fullCanvas.getContext('2d');
      const draftDensity = model.draftDensity || model.density;
      if (draftDensity < model.density) {
        const draftCanvas = new OffscreenCanvas(Math.ceil(model.w * draftDensity), Math.ceil(model.h * draftDensity));
        draftCtx = draftCanvas.getContext('2d');
      } else {
        draftCtx = fullCtx;
      }
      return;
    }
    const useDraft = data.density && model.draftDensity && data.density < model.density && draftCtx;
    const ctx = useDraft ? draftCtx : fullCtx;
    const layout = paintCityFrame(ctx, model, data);
    const bitmap = ctx.canvas.transferToImageBitmap();
    self.postMessage({ bitmap, layout }, [bitmap]);
  };
}
