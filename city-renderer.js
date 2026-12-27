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

// 标注位置与命中范围统一用画布的逻辑像素。先放群数，再在上下两侧尝试地名。
function layoutCityMarkers(markers, transform, pad, width, height) {
  const scale = Math.min(1, Math.max(0.85, transform.k / 3));
  const occupied = [];
  function reserve(x, y, halfWidth, halfHeight) {
    const left = x - halfWidth, right = x + halfWidth;
    const top = y - halfHeight, bottom = y + halfHeight;
    if (occupied.some(b => left < b.right && right > b.left && top < b.bottom && bottom > b.top)) return false;
    occupied.push({ left, right, top, bottom });
    return true;
  }

  const visible = [];
  for (const marker of markers) {
    const x = marker.x * transform.k + transform.x + pad, y = marker.y * transform.k + transform.y + pad;
    if (x < -40 || x > width + 40 || y < -40 || y > height + 40) continue;
    const radius = marker.count ? (marker.count > 99 ? 13 : 11) * scale : 0;
    if (radius && !reserve(x, y, radius + 1, radius + 1)) continue;
    visible.push({ marker, x, y, radius, halfWidth: (marker.name.length * 6 + 2) * scale });
  }
  for (const m of visible) {
    const offset = m.radius + 10 * scale;
    const offsets = m.radius ? [offset, -offset] : [0];
    for (const dy of offsets) {
      const y = m.y + dy;
      if (reserve(m.x, y, m.halfWidth, 8 * scale)) {
        m.textY = y;
        break;
      }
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
    ctx.fillStyle = colors.primary;
    ctx.strokeStyle = colors.border;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = colors.onPrimary;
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
  const { regions, borders, markers, pad, w, h, density } = model;
  const { transform, colors, selectedId } = frame;
  const { canvas } = ctx;
  const { x, y, k } = transform;
  const left = (-x - pad) / k, top = (-y - pad) / k;
  const right = left + w / k, bottom = top + h / k;
  const inView = region => intersects(region, left, top, right, bottom);

  ctx.resetTransform();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(k * density, 0, 0, k * density, (x + pad) * density, (y + pad) * density);
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 1.25 / k;
  for (const region of regions) {
    if (!inView(region)) continue;
    const path = regionPath(region);
    ctx.fillStyle = region.id === selectedId ? colors.selected : region.count ? colors.fill : colors.empty;
    ctx.fill(path);
    ctx.stroke(path);
  }
  ctx.lineWidth = 2.875 / k;
  for (const province of borders) {
    if (!inView(province)) continue;
    ctx.strokeStyle = province.id === selectedId ? colors.primary : colors.border;
    ctx.stroke(regionPath(province));
  }
  ctx.setTransform(density, 0, 0, density, 0, 0);
  const layout = layoutCityMarkers(markers, transform, pad, w, h);
  drawCityMarkers(ctx, layout, colors, transform);
  ctx.resetTransform();
  return layout;
}

if (typeof module !== 'undefined') {
  module.exports = { intersects, layoutCityMarkers, hitCityMarker };
} else if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  let model, ctx;
  self.onmessage = ({ data }) => {
    if (data.model) {
      model = data.model;
      const canvas = new OffscreenCanvas(Math.ceil(model.w * model.density), Math.ceil(model.h * model.density));
      ctx = canvas.getContext('2d', { willReadFrequently: true });
      return;
    }
    const layout = paintCityFrame(ctx, model, data);
    const bitmap = ctx.canvas.transferToImageBitmap();
    self.postMessage({ bitmap, layout }, [bitmap]);
  };
}
