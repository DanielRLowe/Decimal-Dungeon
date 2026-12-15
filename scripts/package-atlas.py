"""Assemble the offline Safari release and an optional Decimal Dungeon transfer helper."""

from html.parser import HTMLParser
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"
BROWSER = "Atlas-Command-Browser.zip"
TRANSFER = "Decimal-Dungeon-Transfer.zip"

START = """Atlas Command • Offline browser edition

1. Extract the ZIP and move the whole Atlas Command folder to a permanent location.
2. In Safari, open the top-level index.html in a regular window. Keep the Game folder beside it.
3. Pick a home country on the map. You can pause, plan a route and build while you play.
   A Command briefing covers up to three countries. Hints and retries still count for the route.

The game runs locally. No app, internet connection, server or Blender installation is required.
Reopen the same folder in the same browser profile to continue. Use the game's backup option
before moving the folder, changing browsers or clearing browser data.

Keep your math progress from Decimal Dungeon

The strategy map starts fresh. If the browser can see your earlier learning history, the game
copies it when you first launch. To move your history manually, use Decimal-Dungeon-Transfer.zip
with your original browser edition. Follow the transfer instructions there to export your file.
In Atlas Command, open Academy. In Practice & progress, expand Move learning progress from Decimal Dungeon
and choose Import Decimal Dungeon. With an existing PIN, go through Parent report & settings.
Select Decimal-Dungeon-learning.json. Importing the same records twice will not duplicate them.
Your older campaigns and unfinished work stay in Decimal Dungeon.

Credits are included in Game/atlas-ui/licenses.txt and Game/historical-atlas-credits.html.
"""

TRANSFER_STEPS = """Decimal Dungeon • Learning transfer for the offline browser edition

This optional update adds a learning export button to your original Decimal Dungeon browser game.
It is intended for Decimal Dungeon 1.11. It does not reset your adventure or move your map.

1. In the same browser and profile as before, open your original Decimal Dungeon and check that
   you can see your progress. Close its tab. Keep the original folder at its current location.
2. Open the original Decimal Dungeon Browser folder, then its Game folder. For a backup, make a
   copy of the original panels.js file with a different name, such as panels-before-transfer.js.
3. In the newly extracted Decimal Dungeon Transfer folder, open Game. Copy ONLY the panels.js
   file into the original Game folder. Choose Replace for panels.js. Do not replace the Game folder.
4. Open the original index.html again in the same browser and reload the page. Open Parent progress
   report. Enter your local parent PIN, or set one if needed. Choose Export learning for Atlas Command.
5. Keep the downloaded Decimal-Dungeon-learning.json private. It includes solved work and your
   local PIN verifier. In Atlas Command open Academy, then Practice & progress. Expand Move learning
   progress from Decimal Dungeon and choose Import Decimal Dungeon. If you already set a PIN in
   Atlas Command, open Parent report & settings to find the import option.
6. Choose the saved file. The game merges completed work and keeps your Atlas Command map.
   A PIN already set in Atlas Command takes precedence. Unfinished problems stay in the original game.
"""

INDEX = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="0;url=Game/index.html">
<title>Play Atlas Command</title>
</head>
<body><main><h1>Atlas Command</h1><p><a href="Game/index.html">Open the offline game</a></p></main></body>
</html>
"""


class Resources(HTMLParser):
    """Collect the local scripts and styles the shipped entry point actually uses."""
    def __init__(self):
        super().__init__()
        self.files = set()

    def handle_starttag(self, tag, attrs):
        if tag not in ("link", "script", "img", "audio", "source"):
            return
        ref = dict(attrs).get("href" if tag == "link" else "src")
        if not ref or ref.startswith("data:"):
            return
        path = Path(ref)
        if ":" in ref or path.is_absolute() or ".." in path.parts:
            raise ValueError(f"Expected a relative local resource: {ref}")
        self.files.add(path.as_posix())


def package():
    parser = Resources()
    parser.feed((WEB / "atlas.html").read_text(encoding="utf-8"))
    assets = parser.files | {
        "assets/empire-overture.m4a", "assets/frontier-battle.m4a",
        "atlas-ui/pieces.png", "atlas-ui/licenses.txt", "historical-atlas-credits.html",
    }
    # Stage both archives before replacing earlier release artifacts.
    with TemporaryDirectory(dir=ROOT) as tmp:
        with ZipFile(Path(tmp, BROWSER), "w", ZIP_DEFLATED) as out:
            out.writestr("Atlas Command/index.html", INDEX)
            out.writestr("Atlas Command/Start Here.txt", START)
            out.write(WEB / "atlas.html", "Atlas Command/Game/index.html")
            for asset in sorted(assets):
                out.write(WEB / asset, "Atlas Command/Game/" + asset)
        with ZipFile(Path(tmp, TRANSFER), "w", ZIP_DEFLATED) as out:
            out.writestr("Decimal Dungeon Transfer/Start Here.txt", TRANSFER_STEPS)
            out.write(WEB / "panels.js", "Decimal Dungeon Transfer/Game/panels.js")
        for filename in (BROWSER, TRANSFER):
            archive = Path(tmp, filename)
            with ZipFile(archive) as completed:
                if completed.testzip():
                    raise ValueError(f"Corrupt archive: {filename}")
            archive.replace(ROOT / filename)
            print(f"Built {filename}")


if __name__ == "__main__":
    package()
