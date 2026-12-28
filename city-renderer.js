// 同一条路径供底图和点击命中使用，缩放时不重复解析。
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
function layoutCityMarkers(markers, transform, width, height, level) {
  // 固定屏幕字号，避免缩放时逐帧重新生成数百个不同大小的汉字字形。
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
      const x = marker.x * transform.k + transform.x, y = marker.y * transform.k + transform.y;
      if (x < -40 || x > width + 40 || y < -40 || y > height + 40) continue;
      const radius = marker.count ? (marker.count > 99 ? 13 : district ? 9 : 11) : 0;
      if (radius && !reserve(x, y, radius + 1, radius + 1)) continue;
      visible.push({ marker, x, y, radius, halfWidth: marker.name.length * 6 + 3 });
    }
    for (let i = start; i < visible.length; i++) {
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
  for (const m of layout.visible) {
    const dx = x - m.x;
    if (m.radius && dx * dx + (y - m.y) ** 2 <= (m.radius + 1) ** 2) {
      return { id: m.marker.id, badge: m.marker };
    }
    if (m.textY !== undefined && Math.abs(dx) <= m.halfWidth && Math.abs(y - m.textY) <= 8) {
      return { id: m.marker.id };
    }
  }
}

function drawCityMarkers(ctx, layout, colors, transform, moving) {
  const { visible } = layout;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 1.5;
  ctx.font = `700 10px ${colors.font}`;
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
  ctx.font = `600 12px ${colors.font}`;
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 3;
  ctx.fillStyle = colors.text;
  for (const { marker, x, textY } of visible) {
    if (textY === undefined) continue;
    if (moving) {
      // 复用浏览器缓存的字形绘制外沿，避免首次缩放时逐个计算汉字的描边路径。
      ctx.fillStyle = colors.border;
      ctx.fillText(marker.name, x - 1.25, textY);
      ctx.fillText(marker.name, x + 1.25, textY);
      ctx.fillText(marker.name, x, textY - 1.25);
      ctx.fillText(marker.name, x, textY + 1.25);
      ctx.fillStyle = colors.text;
    } else {
      ctx.strokeText(marker.name, x, textY);
    }
    ctx.fillText(marker.name, x, textY);
  }
}

// 画布始终与视口等大，几何与标注分开变换。地名和数字保持屏幕字号，不随位图拉伸。
function paintCityFrame(ctx, model, frame) {
  const { regions, borders, markers, w, h } = model;
  const { transform, colors, selectedId, level } = frame;
  const { canvas } = ctx;
  const { x, y, k } = transform;
  const dx = canvas.width / w, dy = canvas.height / h;
  const left = -x / k, top = -y / k;
  // 手势中使用单物理像素的抗锯齿细线，省界加粗。保持原生分辨率和完整路径。
  const moving = frame.settled === false;
  const hairline = 0.99 / (k * Math.max(dx, dy));
  const right = left + w / k, bottom = top + h / k;
  const inView = region => intersects(region, left, top, right, bottom);

  ctx.resetTransform();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(k * dx, 0, 0, k * dy, x * dx, y * dy);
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
      ctx.lineWidth = moving ? hairline : 0.9 / k;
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
      ctx.lineWidth = moving ? hairline : (children ? 2 : 1.25) / k;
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
      // 用紧邻的细线区分省界和市界，避免在每帧对整条复杂轮廓做宽描边。
      const px = 1 / (k * dx), py = 1 / (k * dy);
      ctx.translate(px, 0);
      ctx.stroke(path);
      ctx.translate(-2 * px, 0);
      ctx.stroke(path);
      ctx.translate(px, py);
      ctx.stroke(path);
      ctx.translate(0, -2 * py);
      ctx.stroke(path);
      ctx.translate(0, py);
    }
    if (province.id === 'han') ctx.restore();
  }
  // 相邻省份共用边界。最后再描选中省份，避免后画的普通边界盖住部分高亮。
  ctx.lineWidth = moving ? hairline : 2.875 / k;
  ctx.strokeStyle = colors.border;
  let selectedProvince;
  for (const province of borders) {
    if (!inView(province)) continue;
    if (province.id === selectedId) selectedProvince = province;
    else strokeProvince(province);
  }
  if (selectedProvince) {
    ctx.lineWidth = 2.875 / k;
    ctx.strokeStyle = colors.primary;
    strokeProvince(selectedProvince);
  }
  ctx.setTransform(dx, 0, 0, dy, 0, 0);
  const layout = layoutCityMarkers(markers, transform, w, h, level);
  // 隐藏的地名不响应点击，也不留下指向港澳的孤立引线。
  layout.visible = layout.visible.filter(m => m.radius || m.textY !== undefined);
  drawCityMarkers(ctx, layout, colors, transform, moving);
  ctx.resetTransform();
  return layout;
}

if (typeof module !== 'undefined') {
  module.exports = { intersects, layoutCityMarkers, hitCityMarker, districtsVisible, paintCityFrame };
}
