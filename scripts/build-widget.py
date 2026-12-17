"""Create an offline Scriptable widget and a setup page for a local preview."""
import argparse
import base64
from html import escape
from io import BytesIO
import json
from pathlib import Path

from PIL import Image

root = Path(__file__).resolve().parent.parent
parser = argparse.ArgumentParser()
parser.add_argument("--output", type=Path, default=root / "release" / "scriptable")
output = parser.parse_args().output
source = root / "assets" / "bichon"
profile = json.loads((source / "pet.json").read_text(encoding="utf-8"))
assets = profile["assetManifest"]

portraits = {}
for pose in ("idle", "rest"):
    frame = assets["animations"][pose][0]
    with Image.open(source / assets["frames"][frame]) as original:
        picture = original.convert("RGBA")
    picture = picture.crop(picture.getbbox())
    picture.thumbnail((360, 340), Image.Resampling.LANCZOS)
    encoded = BytesIO()
    picture.save(encoded, format="PNG", optimize=True)
    portraits[pose] = base64.b64encode(encoded.getvalue()).decode("ascii")

template = (root / "scriptable" / "companion.js").read_text(encoding="utf-8")
script = template.replace("/* __PORTRAITS__ */ null", json.dumps(portraits, separators=(",", ":")))
page = (root / "scriptable" / "setup.html").read_text(encoding="utf-8")
output.mkdir(parents=True, exist_ok=True)
(output / "preview.png").write_bytes(base64.b64decode(portraits["idle"]))
(output / "companion.js").write_text(script, encoding="utf-8")
(output / "index.html").write_text(page.replace("__SCRIPT__", escape(script)), encoding="utf-8")
print(f"Prepared Scriptable widget ({len(script.encode('utf-8')):,} bytes)")


