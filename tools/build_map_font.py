"""从 NotoSansSC[wght].ttf 提取地图、界面及本地群聊使用的字符。"""

import sys
from pathlib import Path

from fontTools import subset


def build_font(source):
    root = Path(__file__).resolve().parents[1]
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
    build_font(sys.argv[1])
