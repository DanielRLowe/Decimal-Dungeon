"""Assemble the offline game, its Mac Dock shortcut and the learning transfer helper."""

import argparse
import json
from html.parser import HTMLParser
from pathlib import Path
from struct import pack
from subprocess import check_output
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"
BROWSER = "Atlas-Command-Browser.zip"
DOCK = "Atlas-Command-Dock.zip"
TRANSFER = "Decimal-Dungeon-Transfer.zip"

START = """Atlas Command • Offline browser edition

1. Extract the ZIP and move the whole Atlas Command folder to a permanent location.
2. In Safari, open the top-level index.html in a regular window. Keep the Game folder beside it.
3. Try a battle on the opening screen. Pick Sword duel, Air chase or Harbor defense.
   Use Camera for another view or drag the timeline to replay a moment.
   Tap Photo to freeze a 3D scene. Drag to turn, pinch to zoom and Shift-drag
   to move the frame. Save picture downloads a copy. Back returns to the replay.
4. Choose Try Mexico, then Lead Mexico. Press T, type Guatemala under Destination and press
   Enter. Pick 50%. Check the arrival day and influence cost, then choose Attack Guatemala.
5. Press Space to pause or play. Confirming orders restarts time. Check Goals for rewards.

Using a trackpad

Slide two fingers to move the map. Pinch to zoom at the pointer. Hold Shift and slide to
turn and tilt the map. You can also drag the small map at the bottom right to jump anywhere.
Press E to find your empire. The compass points north. Click it to straighten the map.
On the wide political map, names grow across connected empires. Use the switch under the
small map to read individual country names again, or zoom in.
Use Settings to switch to a mouse, change the graphics level or choose when to show scenes.
If the map feels slow, choose Low. The game can switch to a flat map if 3D is unavailable.

Keep Atlas Command in the Mac Dock

Unzip with Finder on the Mac to keep the compass icon. Leave Atlas Command.html next to
the Game folder. Drag Atlas Command.html to the files section of the Dock near the Trash.
Click the compass to play. If it opens in a different browser, select Atlas Command.html
in Finder, press Command-I and set Open with to your usual browser. Keep using the same
browser profile and game folder to see your saved campaign.

Move troops and guard your borders

Select a neighbor and choose Plan attack. On your land choose Move, or use Troops (T)
and search for a destination. Choose From to limit your order to one country.
Use Attack or Defend to browse countries. Urgent shows challenges and rebellions.
Use the arrows beside the flag to compare trips. Only the final button sends troops.
The slider picks an exact number from the troops that can reach your destination.
25%, 50%, 75% and All mix the available types. Use +, − or Max beside one type to change it.
Guards stay behind by default. Check how many groups will move before confirming.
Pick units lets you choose individual numbers. Nearest spare chooses one available unit.

Review on map shows the route and lets you change the amount. Defend your countries for
free or attack across a border or sea link. An unopposed arrival raises your flag. When
opponents meet, the scene uses your actual groups and the result from the campaign.
A few figures represent a large army. The numbers show the full counts. News keeps your
last 12 replays. Practice battles never spend points, move your troops or change the result.
Choose News to find troops on the way or tap a traveling counter to see its route.
Choose Time-lapse in News or Standings to watch past borders change. Drag the slider
to a favorite day and choose Save map for a picture of your world.
See all under Neighbors shows countries you can reach. Search by country or capital.

Use Save group to name a selection. Click its name to recall the ready members. On either
map, troops wear their empire’s color and yours have a white notch. Shift-click to add or
remove troops. Press A for all ready units.

Press D for Defense. Review Cover borders and click Send to fill gaps for free. A challenge
gives you ten game days to get a guard there or make peace. Click alerts to review
replacements or projects and spend development points. Every country adds one point per day.

Press T, select units and choose Guard borders, or click Guard beside a saved group.
Follow all borders, the border near one of your countries or the border with a rival.
Confirm once. Guards check the map daily and travel through friendly territory for free.
Look for a turquoise dot on a stack or shield on a unit. Press D and choose Standing orders to change
or end an assignment. Current journeys finish first.

Open Train to buy multiple units at once. Type quantities for several types or use +5 or
Max. Each order can contain up to 500 units at one location. Assign to can add them directly
to an existing guard group or create a new group. Review the total, then confirm once.

Settings and Standings both have a Campaign difficulty slider. On Normal, rivals can
recruit a mix of units every 6 days. Capture their countries to keep their facilities.
Standings shows each empire's unit count.

Check the range of possible losses for each side. Only the groups in the fight are at risk.
On attack, your travelers face the groups at the destination. On defense, your guards face
the challengers. Matchup bonuses help. A much larger force might lose no groups at all.
The game uses a little luck to decide the result and saves the random seed with your
campaign. Your last group survives battles. If defenders have more than twice your strength,
check the chance of being turned back. A failed order costs influence and survivors
stay on friendly ground.

Grow your empire

You get a free group at home when you first reach 5 countries, then 10, 20, 30 and so on.
At 10 countries you can face two challenges at once. At 25 you can face three.

Once you reach 5 countries, try Goals → Great Projects. Choose Atlas Express to link
three countries by rail and earn one extra influence each day. Ride the train to
celebrate! Or choose University towns and finish two universities to unlock a star
observatory and earn two more points a day. You can earn both prizes.

Open Defense and choose Surrounded. Hold all a country’s neighbors, including sea links,
for half price. It must have a land border. Once you hold three countries, an unguarded
neighbor can join for free after ten full days surrounded. Rival homes, active orders and
agreements block automatic joining.

If Egypt owns Mongolia, a deal with Egypt also covers Mongolia. Choose Review agreement
to keep or end the deal for the whole empire. Take a rival’s founding country while they
still hold it and all their remaining countries join you.

Keep your citizens happy

Press H to see which country needs you most. New countries start at 50% happiness.
Peaceful countries keep their happiness, even in a huge empire. A local battle costs
6–10 happiness there. Below 50%, happiness recovers for free every 10–14 days.
At 80%, you get 25% more local resources and troops per point. Below 40%, production
halves. Reach 40% within 3 checks or stationed troops join a rebellion. Choose Help all
to restore countries in unrest to 50% for 5 points each, most urgent first.

Click Boost Happiness. Try higher or lower with the governor for +20%. Losing or
leaving costs 5 points. Build a Local Fair to unlock Match-3 for up to +30%, then
a Grand Stadium to unlock Royal Pachinko for up to +50%. All eight boards rotate.
Choose a favorite before your first shot. Hit all ten stars to earn its crown.
Fairs and stadiums soften battle losses. A Mega Amusement Park blocks them completely.

Own a whole region or continent? Choose Regional festivals. Play once for everyone
or pay to celebrate. Rebellions need a local festival to reach 40% or a reconquest.
To reconquer, send enough troops to match the rebels. They fight on arrival. You
can also train loyal troops there and choose Reconquer. Victory restores 50%.
After conquering the world, keep everyone at 40% or more for 36 days to win a medal.

Build several projects at once

Pick a country you own, then Build or Train. Tap a project to see its price and benefits.
Only the gold button spends points. Switch between Build and Train to see what unlocks
a new type of troop. The menu remembers your quantities while it stays open.
Pick a railway, airport or harbor. When routes would change, choose Compare routes
to check which trips improve and how long construction takes.

Check the materials count and the slot count beside it. Each country has 2–6 slots and
stores 60–100 materials depending on its size. It normally recovers 5 materials per game day until
full. Both finished buildings and active projects use slots. Older campaigns keep all
their buildings and work underway. You can train infantry even with every slot full.

Coastal countries can build harbors. New crossings open when the harbor is ready.
Check the Harbor card for destinations. Landlocked countries cannot build harbors.

Skyship Aurora

Press F or choose Skyship. Pick one of your countries and send builders to save project
days, host a festival for happiness, or bring in spare infantry from another country.
Fuel returns every 12 game days. Collect a stamp at each new destination. Your first
three stamps unlock a larger tank. Look in Passport to see what you can earn next.
{mail}
Exploring the map

Press G to switch between the globe and the map. Press B for Borders only to hide state lines
and city labels. Press C for the Map workshop or pick Edit in one of your countries.

Choose Create country. Click regions or choose Draw and tap at least three corners.
Drag a dot to reshape your border. Name the country and its capital, click the flag
to try different designs and choose a color. Choose Add to map, then Play this map.
Start fresh to lead your creation. Continue a copy keeps your progress when compatible.
New countries start independent in a copy. Move a border gives land to a neighbor.
Click a change under the map to edit it. My maps opens your other campaigns.

Select a country and choose Explore to visit its capital. Try Paris and the Eiffel Tower.
On either map, open Buildings and choose All. Zoom in or select a country to see its icons.
Choose Airport to find airports already built or under construction. Tap one to visit it
in the capital. Custom countries show buildings on the world map only. Hold Shift and drag
to turn or tilt the view.

The game loads each city from this folder when you open it. Washington, D.C., London, Paris,
Berlin, Rome, Tokyo and Moscow have larger maps and custom landmarks. The other capitals use
automatically generated maps of their centers. Street and building coverage varies. Search
for Knoxville to explore its wider area, including the Sunsphere.

{lessons}The game runs locally. No app, internet connection, server or Blender installation is required.
Reopen the same folder in the same browser profile to continue. Use the game's backup option
before moving the folder, changing browsers or clearing browser data.

{progress}Credits are included in Game/atlas-ui/licenses.txt and Game/historical-atlas-credits.html.
Cities and regions use Natural Earth data. The street maps in Game/atlas-ui/cities and
Game/atlas-ui/knoxville.js are adapted from © OpenStreetMap contributors via Protomaps
and Geofabrik. These map databases are available under ODbL 1.0.
https://www.openstreetmap.org/copyright
https://opendatacommons.org/licenses/odbl/1-0/
https://docs.protomaps.com/basemaps/downloads
City center coordinates include data adapted from GeoNames under CC BY 4.0.
https://www.geonames.org/
https://creativecommons.org/licenses/by/4.0/
"""

LESSONS = """Play time and the Academy

By default you have 15 minutes of active play. Pausing, planning and watching a battle
stop the timer. Festival games count, but you can finish the current round. When time is
up, finish one adaptive problem for more time. Hints and retries count. Choose Unlock time
to return to a problem. The timer and math progress follow you across maps.

Open Practice for 10 mixed problems, even before choosing a country. Pick Answer only for
just the final answer or Show every step to earn mastery marks. In guided whole-number
multiplication, enter each small result, such as 45 for 5 × 9. The game handles carries
and helps you add each column. You can choose a different goal and topic.
Use the speaker button to hear the new campaign and study music.

"""
PROGRESS = """Keep your math progress from Decimal Dungeon

The strategy map starts fresh. If the browser can see your earlier learning history, the game
copies it when you first launch. To move your history manually, use Decimal-Dungeon-Transfer.zip
with your original browser edition. Follow the transfer instructions there to export your file.
In Atlas Command, open Academy. In Practice & progress, expand Move learning progress from Decimal Dungeon
and choose Import Decimal Dungeon. With an existing PIN, go through Parent report & settings.
Select Decimal-Dungeon-learning.json. Importing the same records twice will not duplicate them.
Your older campaigns and unfinished work stay in Decimal Dungeon.

"""
MAIL = """Try Sky Mail for extra fuel. Solve three stops at a level you like.
Hints are free and Sky Mail does not affect your Academy progress.
"""


def start_here(math_enabled):
    return START.format(lessons=LESSONS if math_enabled else "",
                        progress=PROGRESS if math_enabled else "",
                        mail=MAIL if math_enabled else "")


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


def city_assets():
    """Include on-demand maps even though they have no script tags in the entry point."""
    codes = check_output(
        ["node", "-p", "require('./campaign-data.js').NATIONS.map(n => n.code).join(' ')"],
        cwd=WEB, text=True,
    ).split()
    return {"atlas-ui/knoxville.js"} | {f"atlas-ui/cities/{code}.js" for code in codes}


def write_shortcut(out, folder=""):
    """Bundle a relative HTML link with only the two Mac metadata fields for its icon."""
    name = "Atlas Command.html"
    out.writestr(folder + name, INDEX)
    # AppleDouble v2. FinderInfo (entry 9) starts after the 50-byte header.
    # Set kHasCustomIcon at offset 8. The icon resource fork is entry 2.
    info = pack(">8xH22x", 0x0400)
    icon = (ROOT / "art/atlas-icon.rsrc").read_bytes()
    header = pack(">II16sHIIIIII", 0x00051607, 0x00020000, b"Mac OS X        ", 2,
                  9, 50, len(info), 2, 50 + len(info), len(icon))
    out.writestr("__MACOSX/" + folder + "._" + name, header + info + icon)


def update_existing(archive, assets, staging):
    """Update only the shipped game resources at the original local URL."""
    folder = ROOT / "Atlas Command"
    if not (folder / "Game/index.html").is_file():
        print("No local installation to update. Extract Atlas-Command-Browser.zip to play.")
        return
    targets = sorted("Game/" + name for name in assets) + ["Start Here.txt", "Game/index.html"]
    pending = []
    with ZipFile(archive) as release:
        for name in targets:
            dest = folder / name
            if dest.resolve() != dest:
                raise ValueError(f"Unexpected link in the game folder: {name}")
            if name == "Game/.atlas-settings.js" and dest.exists():
                continue
            data = release.read("Atlas Command/" + name)
            if dest.is_file() and dest.read_bytes() == data:
                continue
            if dest.exists() and not dest.is_file():
                raise ValueError(f"Expected a regular game file: {name}")
            staged = staging / name
            staged.parent.mkdir(parents=True, exist_ok=True)
            staged.write_bytes(data)
            pending.append((staged, dest))
    # Stage every change before replacing files, with the entry page last.
    for staged, dest in pending:
        dest.parent.mkdir(parents=True, exist_ok=True)
        staged.replace(dest)
    print(f"Updated {len(pending)} local game files. Reopen Atlas Command/index.html.")


def package(update_local=False):
    math_enabled = json.loads((ROOT / "Atlas-Parent.json").read_text(encoding="utf-8"))["mathEnabled"]
    if type(math_enabled) is not bool:
        raise ValueError("Expected a boolean mathEnabled in Atlas-Parent.json")
    parser = Resources()
    parser.feed((WEB / "atlas.html").read_text(encoding="utf-8"))
    assets = parser.files | city_assets() | {f"atlas-ui/drill-{i}.webp" for i in range(4)} | {
        "assets/atlas-command.m4a", "assets/atlas-study.m4a",
        "atlas-ui/pieces.png", "atlas-ui/islands.webp", "atlas-ui/aurora.webp", "atlas-ui/medals.webp", "atlas-ui/wonders.webp", "atlas-ui/licenses.txt", "historical-atlas-credits.html",
    }
    # Stage the archives before replacing earlier release artifacts.
    with TemporaryDirectory(dir=ROOT) as tmp:
        with ZipFile(Path(tmp, BROWSER), "w", ZIP_DEFLATED) as out:
            out.writestr("Atlas Command/index.html", INDEX)
            out.writestr("Atlas Command/Start Here.txt", start_here(math_enabled))
            out.write(WEB / "atlas.html", "Atlas Command/Game/index.html")
            for asset in sorted(assets):
                out.write(WEB / asset, "Atlas Command/Game/" + asset)
            write_shortcut(out, "Atlas Command/")
        if not update_local:
            with ZipFile(Path(tmp, DOCK), "w", ZIP_DEFLATED) as out:
                write_shortcut(out)
            with ZipFile(Path(tmp, TRANSFER), "w", ZIP_DEFLATED) as out:
                out.writestr("Decimal Dungeon Transfer/Start Here.txt", TRANSFER_STEPS)
                out.write(WEB / "panels.js", "Decimal Dungeon Transfer/Game/panels.js")
        for filename in ((BROWSER,) if update_local else (BROWSER, DOCK, TRANSFER)):
            archive = Path(tmp, filename)
            with ZipFile(archive) as completed:
                if completed.testzip():
                    raise ValueError(f"Corrupt archive: {filename}")
            archive.replace(ROOT / filename)
            print(f"Built {filename}")
        if update_local:
            update_existing(ROOT / BROWSER, assets, Path(tmp) / "resources")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--update-local", action="store_true")
    package(parser.parse_args().update_local)
