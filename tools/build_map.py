"""一次性生成地图资源。用法见 README，浏览器不依赖 Python。"""

import json
import sys
from collections import Counter, defaultdict
from pathlib import Path


# 保留原地图的省份 ID，直辖市直接关联下辖区县。
PROVINCES = {
    "11": ("bj", "北京"), "12": ("tj", "天津"), "13": ("hb", "河北"),
    "14": ("sx", "山西"), "15": ("im", "内蒙古"), "21": ("ln", "辽宁"),
    "22": ("jl", "吉林"), "23": ("hlj", "黑龙江"), "31": ("sh", "上海"),
    "32": ("js", "江苏"), "33": ("zj", "浙江"), "34": ("ah", "安徽"),
    "35": ("fj", "福建"), "36": ("jx", "江西"), "37": ("sd", "山东"),
    "41": ("hn", "河南"), "42": ("hub", "湖北"), "43": ("hun", "湖南"),
    "44": ("gd", "广东"), "45": ("gx", "广西"), "46": ("han", "海南"),
    "50": ("cq", "重庆"), "51": ("sc", "四川"), "52": ("gz", "贵州"),
    "53": ("yn", "云南"), "54": ("tb", "西藏"), "61": ("snx", "陕西"),
    "62": ("gs", "甘肃"), "63": ("qh", "青海"), "64": ("nx", "宁夏"),
    "65": ("xj", "新疆"), "71": ("tw", "台湾"), "81": ("hk", "香港"),
    "82": ("mc", "澳门"),
}


def project(points):
    """Albers 等积圆锥投影，中央经线 105°，标准纬线 25°、47°。"""
    import numpy as np
    lon, lat = np.radians(points.T)
    a, b = np.sin(np.radians([25, 47]))
    n = (a + b) / 2
    radius = np.sqrt(1 + a * b - 2 * n * np.sin(lat)) / n
    angle = n * (lon - np.radians(105))
    return np.column_stack((radius * np.sin(angle), radius * np.cos(angle)))


def fit(geometries, x, y, width, height):
    import numpy as np
    import shapely as geo
    left, top, right, bottom = geo.total_bounds(geometries)
    scale = min(width / (right - left), height / (bottom - top))
    center = np.array([(left + right) / 2, (top + bottom) / 2])
    offset = np.array([x + width / 2, y + height / 2])
    return lambda points: (points - center) * scale + offset


def region(code, name, geometry, precision=1):
    import numpy as np
    import shapely as geo
    # 最大内切圆的圆心不会像包围盒中心那样落在海里或邻市。
    main = max(geo.get_parts(geometry), key=lambda p: p.area)
    x, y = geo.maximum_inscribed_circle(main, tolerance=0.05).coords[0]
    paths = []
    for polygon in geo.get_parts(geo.orient_polygons(geometry)):
        for ring in geo.get_rings(polygon):
            coords = np.round(ring.coords[:-1], precision)
            if not geo.Polygon(coords).area:
                continue
            points = " ".join(f"{a:g},{b:g}" for a, b in coords)
            paths.append("M" + points + "Z")
    # 浏览器据此排除视口外的区域，无需为所有路径创建 SVG 节点再调用 getBBox。
    bounds = [round(value, precision) for value in geometry.bounds]
    return dict(id=code, name=name, x=round(x, 2), y=round(y, 2), bounds=bounds, d="".join(paths))


def district_names(source):
    # 只收录省内唯一的区县全名，跳过“城区”等过短的词。
    areas = json.loads(source.read_text(encoding="utf-8"))
    frequencies = Counter((a["provinceCode"], a["name"]) for a in areas)
    names = defaultdict(list)
    for area in areas:
        name = area["name"]
        if len(name) >= 3 and frequencies[area["provinceCode"], name] == 1:
            names[area["cityCode"] + "00"].append(name)
    return names


def build(source, districts):
    import numpy as np
    import shapely as geo
    from shapely.geometry import shape
    features = json.loads(source.read_text(encoding="utf-8"))["features"]
    records = {f["properties"]["id"]: f for f in features}
    codes = sorted(records)
    shapes = geo.make_valid([shape(records[code]["geometry"]) for code in codes])
    # 先整体简化共享边，再从市界合并出省界，避免层间出现接缝。
    assert geo.coverage_is_valid(shapes)
    shapes = geo.coverage_simplify(shapes, 0.04)
    shapes = geo.transform(shapes, project)
    inset = np.array(codes) == "460300"  # 三沙市单独放入南海诸岛插图
    mainland_fit = fit(shapes[~inset], 10, 10, 940, 680)
    inset_fit = fit(shapes[inset], 858, 548, 80, 118)
    shapes[~inset] = geo.transform(shapes[~inset], mainland_fit)
    shapes[inset] = geo.transform(shapes[inset], inset_fit)

    groups = defaultdict(list)
    cities = []
    for code, geometry in zip(codes, shapes):
        prefix = code[:2]
        groups[prefix].append(geometry)
        if not code.endswith("0000"):
            city = region(code, records[code]["properties"]["地名"], geometry)
            city["province"] = PROVINCES[prefix][1]
            if code in districts:
                city["districts"] = districts[code]
            cities.append(city)

    provinces = [region(id_, name, geo.coverage_union_all(groups[prefix]))
                 for prefix, (id_, name) in PROVINCES.items()]
    parents = {PROVINCES[code[:2]][0] if code.endswith("0000") else code: geometry
               for code, geometry in zip(codes, shapes)}
    return provinces, cities, parents, mainland_fit, inset_fit


def align_districts(shapes, parent):
    import shapely as geo
    # 市界已经按全图比例简化。用原市界和区县边界共同分割平面，将沿边小碎片
    # 合回最近的区县。这样放大时市界与区县外沿重合，不会露出双线或底色。
    parent = geo.set_precision(geo.set_precision(parent, 0.1), 0.01)
    shapes = geo.set_precision(shapes, 0.01)
    edges = geo.union_all([parent.boundary, *geo.boundary(shapes)])
    pieces = geo.get_parts(geo.polygonize(geo.get_parts(edges)))
    centers = geo.point_on_surface(geo.set_precision(pieces, 0))
    inside = geo.contains(parent, centers)
    owners = geo.STRtree(shapes).nearest(centers[inside])
    fragments = defaultdict(list)
    for owner, piece in zip(owners, pieces[inside]):
        fragments[owner].append(piece)
    return [geo.coverage_union_all(fragments[i]) if fragments[i] else original
            for i, original in enumerate(shapes)]


def build_districts(source, output, parents, mainland_fit, inset_fit):
    import shapefile
    import shapely as geo
    from shapely.geometry import shape
    groups = defaultdict(list)
    directory = {}
    with shapefile.Reader(str(source)) as features:
        for feature in features.iterShapeRecords():
            record = feature.record
            code, parent = record["区划码"], record["地级码"]
            if code[:2] in ("11", "12", "31", "50"):
                parent = PROVINCES[code[:2]][0]
            # 排除已展示的省直辖县级单位和不设区的地级市自身。
            if parent == "0" or code in ("0", parent):
                continue
            groups[parent].append((code, record["地名"], shape(feature.shape.__geo_interface__)))

    output.mkdir(exist_ok=True)
    for parent, entries in sorted(groups.items()):
        codes, names, shapes = zip(*sorted(entries))
        directory[parent] = dict(zip(codes, names))
        # 相邻区县共用简化后的边。使用底图由全国范围确定的比例和偏移量。
        shapes = geo.coverage_simplify(geo.set_precision(shapes, 1e-7), 0.012)
        transform = inset_fit if parent == "460300" else mainland_fit
        shapes = geo.transform(shapes, lambda points: transform(project(points)))
        shapes = align_districts(shapes, parents[parent])
        rows = [region(code, name, geometry, 2) for code, name, geometry in zip(codes, names, shapes)]
        assert all(row["d"] for row in rows), parent
        data = ",\n".join(json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in rows)
        (output / f"{parent}.json").write_text(f"[\n{data}\n]\n", encoding="utf-8", newline="\n")
    return directory


def _enc_delta(delta, alph):
    """ZigZag + 58终结/32续字节编码，覆盖92%以上坐标增量为单字符。"""
    value = 2 * abs(delta) - (delta < 0)
    chars = []
    while value >= 58:
        chars.append(alph[58 + (value & 31)])
        value >>= 5
    chars.append(alph[value])
    return "".join(chars)


def pack_shared_arcs(rows):
    """提取省市共享边界弧段去重并无损增量编码，解码后与 map-data.js 逐字符一致。"""
    alph = [chr(c) for c in range(35, 127) if c != 92]
    rings_all = []
    edge_rings = defaultdict(list)
    pt_adj = defaultdict(set)
    for ri, row in enumerate(rows):
        row_rings = []
        for ring in row["d"][1:-1].split("ZM"):
            pts = []
            for point in ring.split():
                a, b = (float(n) * 10 for n in point.split(","))
                assert a.is_integer() and b.is_integer(), point
                pts.append((int(a), int(b)))
            row_rings.append(pts)
            n = len(pts)
            for i in range(n):
                a, b = pts[i], pts[(i + 1) % n]
                pt_adj[a].add(b)
                pt_adj[b].add(a)
                key = (a, b) if a < b else (b, a)
                edge_rings[key].append((ri, len(row_rings) - 1))
        rings_all.append(row_rings)

    junctions = set()
    for p, neigh in pt_adj.items():
        if len(neigh) != 2:
            junctions.add(p)
        else:
            n1, n2 = list(neigh)
            k1 = (p, n1) if p < n1 else (n1, p)
            k2 = (p, n2) if p < n2 else (n2, p)
            if set(edge_rings[k1]) != set(edge_rings[k2]):
                junctions.add(p)

    arc_map = {}
    arcs = []

    def intern_arc(pts):
        t = tuple(pts)
        if t in arc_map:
            return arc_map[t]
        rt = tuple(reversed(pts))
        if rt in arc_map:
            return ~arc_map[rt]
        idx = len(arcs)
        arcs.append(pts)
        arc_map[t] = idx
        return idx

    packed_rows = []
    for ri, row in enumerate(rows):
        r_compact = []
        for pts in rings_all[ri]:
            n = len(pts)
            j_idx = [i for i, p in enumerate(pts) if p in junctions]
            if not j_idx:
                r_compact.append([intern_arc(pts + [pts[0]])])
            else:
                rot = (n - j_idx[0]) % n
                segs = []
                for k in range(len(j_idx)):
                    s = j_idx[k]
                    e = j_idx[(k + 1) % len(j_idx)]
                    seg = pts[s:e + 1] if s < e else pts[s:] + pts[:e + 1]
                    segs.append(intern_arc(seg))
                r_compact.append(segs if rot == 0 else [segs, rot])
        meta = {k: v for k, v in row.items() if k != "d"}
        meta["a"] = r_compact
        packed_rows.append(meta)

    arc_strs = []
    # 跨弧段连续做坐标增量（不再每条弧段归零），大幅缩短南海/浙江等数百座小岛弧段的起点编码。
    x = y = 0
    for pts in arcs:
        chars = []
        for a, b in pts:
            chars.append(_enc_delta(a - x, alph))
            chars.append(_enc_delta(b - y, alph))
            x, y = a, b
        arc_strs.append("".join(chars))
    return "!".join(arc_strs), packed_rows


def write_regions(file, key, rows):
    # 两个经典脚本均可独立加载，共享弧段解码函数限定在各自的 IIFE 中。
    arcs_str, packed_rows = pack_shared_arcs(rows)
    file.write(f"globalThis.BandoriMap.{key} = (function() {{\n")
    file.write("  const s = " + json.dumps(arcs_str, ensure_ascii=False) + ", arcs = [];\n")
    file.write("  for (let i = 0, len = s.length, x = 0, y = 0; i < len; ) {\n")
    file.write("    const pts = [];\n")
    file.write("    while (i < len && s.charCodeAt(i) !== 33) {\n")
    file.write("      let v = 0, sh = 0, c, p;\n")
    file.write("      for (;;) { c = s.charCodeAt(i++); p = c - 35 - (c > 92 ? 1 : 0); if (p < 58) { v |= p << sh; break; } v |= (p - 58) << sh; sh += 5; }\n")
    file.write("      x += (v >>> 1) ^ -(v & 1);\n")
    file.write("      v = 0; sh = 0;\n")
    file.write("      for (;;) { c = s.charCodeAt(i++); p = c - 35 - (c > 92 ? 1 : 0); if (p < 58) { v |= p << sh; break; } v |= (p - 58) << sh; sh += 5; }\n")
    file.write("      y += (v >>> 1) ^ -(v & 1);\n")
    file.write("      pts.push((x / 10) + ',' + (y / 10));\n")
    file.write("    }\n")
    file.write("    arcs.push(pts);\n")
    file.write("    if (i < len) i++;\n")
    file.write("  }\n")
    file.write("  return [\n")
    for row in packed_rows:
        file.write("    " + json.dumps(row, ensure_ascii=False, separators=(",", ":")) + ",\n")
    file.write("""  ].map(row => {
    let out = "";
    for (const entry of row.a) {
      const hasRot = Array.isArray(entry[0]);
      const segs = hasRot ? entry[0] : entry;
      const rot = hasRot ? entry[1] : 0;
      const pts = [];
      for (const idx of segs) {
        const a = idx >= 0 ? arcs[idx] : arcs[~idx];
        if (idx >= 0) { for (let k = 0, n = a.length - 1; k < n; k++) pts.push(a[k]); }
        else { for (let k = a.length - 1; k > 0; k--) pts.push(a[k]); }
      }
      if (rot) {
        out += "M" + pts.slice(rot).concat(pts.slice(0, rot)).join(" ") + "Z";
      } else {
        out += "M" + pts.join(" ") + "Z";
      }
    }
    delete row.a;
    row.d = out;
    return row;
  });
})();
""")


def write_split_files(root, banner, provinces, cities, directory):
    with (root / "provinces-data.js").open("w", encoding="utf-8", newline="\n") as file:
        file.write(banner)
        file.write("globalThis.BandoriMap = globalThis.BandoriMap || {};\n")
        write_regions(file, "provinces", provinces)
        file.write("if (typeof module !== 'undefined') module.exports = globalThis.BandoriMap.provinces;\n")
    with (root / "cities-data.js").open("w", encoding="utf-8", newline="\n") as file:
        file.write(banner)
        file.write("globalThis.BandoriMap = globalThis.BandoriMap || {};\n")
        file.write("globalThis.BandoriMap.districts = {\n")
        for parent, names in directory.items():
            file.write(f'  "{parent}": ' + json.dumps(names, ensure_ascii=False, separators=(",", ":")) + ",\n")
        file.write("};\n")
        write_regions(file, "cities", cities)
        file.write("if (typeof module !== 'undefined') module.exports = { districts: globalThis.BandoriMap.districts, cities: globalThis.BandoriMap.cities };\n")


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    banner = "// Generated by tools/build_map.py from cn-atlas 0.1.2, china-division 2.7.0 and Rui Cheng's CTAmap (2023). See README.md.\n"
    if len(sys.argv) == 2 and sys.argv[1] == "--repack":
        import subprocess
        data = json.loads(subprocess.check_output(
            ["node", "-e", "console.log(JSON.stringify(require('./map-data.js')))"],
            cwd=root,
        ))
        write_split_files(root, banner, data["provinces"], data["cities"], data["districts"])
    else:
        from build_local_data import build_local_data

        provinces, cities, parents, mainland_fit, inset_fit = build(Path(sys.argv[1]), district_names(Path(sys.argv[2])))
        output = root / "map-data.js"
        directory = build_districts(Path(sys.argv[3]), root / "districts", parents, mainland_fit, inset_fit)
        with output.open("w", encoding="utf-8", newline="\n") as file:
            file.write(banner)
            file.write("const BandoriMap = {\n")
            file.write("  districts: {\n")
            for parent, names in directory.items():
                file.write(f'    "{parent}": ' + json.dumps(names, ensure_ascii=False, separators=(",", ":")) + ",\n")
            file.write("  },\n")
            for key, rows in [("provinces", provinces), ("cities", cities)]:
                file.write(f"  {key}: [\n")
                for row in rows:
                    file.write("    " + json.dumps(row, ensure_ascii=False, separators=(",", ":")) + ",\n")
                file.write("  ],\n")
            file.write("};\nif (typeof module !== 'undefined') module.exports = BandoriMap;\n")
        write_split_files(root, banner, provinces, cities, directory)
        build_local_data(root)
