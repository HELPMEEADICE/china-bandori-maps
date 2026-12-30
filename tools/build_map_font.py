"""从 NotoSansSC[wght].ttf 提取地图、界面及本地群聊使用的字符。"""

import re
import sys
import tempfile
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

root = Path(__file__).resolve().parents[1]


def subset_static(source, output, text, wght=400):
    font = TTFont(str(source))
    if "fvar" in font:
        instancer.instantiateVariableFont(font, {"wght": wght}, inplace=True)
    with tempfile.NamedTemporaryFile(suffix=".ttf", delete=False) as tmp:
        tmp_path = Path(tmp.name)
    try:
        font.save(str(tmp_path))
        subset.main([
            str(tmp_path),
            "--text=" + "".join(sorted(c for c in set(text) if c.isprintable())),
            "--flavor=woff2", "--no-hinting", "--no-recalc-timestamp",
            "--layout-features=kern",
            "--output-file=" + str(output),
        ])
    finally:
        tmp_path.unlink(missing_ok=True)


def build_ui_font():
    # 省级首屏只使用可见静态界面文字、数字与 34 个省级名称。列表、日历和市级地名按需使用完整子集。
    html = (root / "index.html").read_text(encoding="utf-8")
    body = html.split("<body>", 1)[1]
    body = re.sub(r"<script[\s\S]*?</script>", "", body)
    body = re.sub(r"<svg[\s\S]*?</svg>", "", body)
    body = re.sub(r"<header class=\"seo-header\"[\s\S]*?</header>", "", body)
    body = re.sub(r"<md-dialog[\s\S]*?</md-dialog>", "", body)
    text_only = re.sub(r"<[^>]+>", " ", body)
    attrs = " ".join(re.findall(r'(?:label|placeholder)="([^"]+)"', body))
    provs_text = "".join(re.findall(r'"name":"([^"]+)"', (root / "provinces-data.js").read_text(encoding="utf-8")))
    characters = set(text_only + attrs + provs_text)
    characters.update("0123456789+→↑↓·…—–✓在线本地快照作者收集关闭开启临时全国数据源点击省份全部群放大至倍可按城市查看正在获取加载失败暂无请稍后刷新开发者已")
    characters = {c for c in characters if not ("A" <= c <= "Z" or "a" <= c <= "z")}
    subset_static(root / "vendor" / "noto-sans-sc.woff2", root / "vendor" / "noto-sans-sc-ui.woff2", characters, wght=400)


def build_latin_font():
    ascii_chars = "".join(chr(c) for c in range(0x20, 0x7F)) + "→↑↓·…—–✓"
    subset_static(root / "vendor" / "roboto-latin.woff2", root / "vendor" / "roboto-latin.woff2", ascii_chars, wght=400)


def build_font(source):
    sources = (
        "map-data.js", "index.html", "app.js", "calendar.js",
        "bandori.json", "bandori_polymerization.json", "bandori_events.json",
    )
    characters = set()
    for name in sources:
        characters.update((root / name).read_text(encoding="utf-8-sig"))
    subset_static(source, root / "vendor" / "noto-sans-sc.woff2", characters, wght=400)


if __name__ == "__main__":
    if len(sys.argv) > 1:
        build_font(sys.argv[1])
    else:
        # 静态化完整字体子集（移除 gvar 变体表），体积减半并加速 Canvas 首次 CJK 字形栅格化。
        f = TTFont(str(root / "vendor" / "noto-sans-sc.woff2"))
        if "fvar" in f:
            chars = "".join(chr(c) for c in f.getBestCmap())
            subset_static(root / "vendor" / "noto-sans-sc.woff2", root / "vendor" / "noto-sans-sc.woff2", chars, wght=400)
    build_ui_font()
    build_latin_font()
