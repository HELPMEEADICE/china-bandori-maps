"""从 NotoSansSC[wght].ttf 提取地图、界面及本地群聊使用的字符。"""

import sys
from pathlib import Path

from fontTools import subset

root = Path(__file__).resolve().parents[1]


def build_ui_font():
    # 省级首屏只使用静态界面文字和数字。列表、日历和市级地名按需使用完整子集。
    characters = set((root / "index.html").read_text(encoding="utf-8"))
    characters.update("在线本地快照作者收集关闭开启临时全国数据源点击省份全部群放大至倍可按城市查看正在获取加载失败暂无请稍后刷新…：·")
    subset.main([
        str(root / "vendor" / "noto-sans-sc.woff2"),
        "--text=" + "".join(sorted(c for c in characters if c.isprintable())),
        "--flavor=woff2", "--no-hinting", "--no-recalc-timestamp",
        "--output-file=" + str(root / "vendor" / "noto-sans-sc-ui.woff2"),
    ])


def build_font(source):
    sources = (
        "map-data.js", "index.html", "app.js", "calendar.js",
        "bandori.json", "bandori_polymerization.json", "bandori_events.json",
    )
    characters = set()
    for name in sources:
        characters.update((root / name).read_text(encoding="utf-8-sig"))
    subset.main([
        source, "--text=" + "".join(sorted(c for c in characters if c.isprintable())),
        "--flavor=woff2", "--no-hinting", "--no-recalc-timestamp",
        "--output-file=" + str(root / "vendor" / "noto-sans-sc.woff2"),
    ])


if __name__ == "__main__":
    if len(sys.argv) > 1:
        build_font(sys.argv[1])
    build_ui_font()
