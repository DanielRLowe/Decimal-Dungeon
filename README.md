# Atlas Command

[Download the offline game](https://github.com/DanielRLowe/Decimal-Dungeon/releases/latest/download/Atlas-Command-Browser.zip) · [Mac Dock shortcut only](https://github.com/DanielRLowe/Decimal-Dungeon/releases/latest/download/Atlas-Command-Dock.zip) · [Transfer Decimal Dungeon progress](https://github.com/DanielRLowe/Decimal-Dungeon/releases/latest/download/Decimal-Dungeon-Transfer.zip)

Atlas Command runs offline. This guide covers [version 2.3.0](https://github.com/DanielRLowe/Decimal-Dungeon/releases/tag/v2.3.0). The download links above follow the latest release. The original Decimal Dungeon and its historical campaigns are still available below.

**New this version** · [Create a country](#make-a-map) · [Keep citizens happy in peacetime](#citizen-happiness-and-festivals) · [Try eight peg boards](art/atlas-pachinko.png)

[Watch practice battles](art/atlas-in-action.mp4) · [Release notes and next steps](Future-Updates.md) · [Campaign ideas](CAMPAIGN-IDEAS.md) · [Guided multiplication](art/atlas-multiply.png)

**To play on a MacBook**, extract `Atlas-Command-Browser.zip`, put the whole **Atlas Command** folder somewhere permanent and open its top-level **index.html** in a regular Safari window. No installation or server is required. With the source checkout you can also open [web/atlas.html](web/atlas.html). Use the same file path and browser profile each time. Local files can have separate saves in different folders. Under **Settings**, use **Download backup** before moving folders or clearing browser data.

**Keep the compass in the Mac Dock.** The full game includes **Atlas Command.html**. If you only want the shortcut, unzip **Atlas-Command-Dock.zip** in Finder on the Mac and place **Atlas Command.html** beside the existing **Game** folder. Drag the HTML file to the files section of the Dock near the Trash. The compass opens the same game page as **index.html**. To choose the usual browser for this file, select it in Finder and use **Command-I → Open with**.

**Updating an existing campaign?** Choose **Settings → Download backup** for each map you play. Save a copy of any custom `Game/.atlas-settings.js` file. Close the game, unzip the new version separately and put its contents in the original Atlas Command folder. Keep the same browser profile. If needed, choose **Settings → Restore backup** to load a saved campaign.

![Atlas Command showing the political map and country selection](art/atlas-game.png)

### First campaign

[World map](art/atlas-world.webp) · [Troop orders](art/atlas-orders.png) · [Globe](art/atlas-globe.png) · [Map workshop](art/atlas-workshop.png)

**Try a battle** on the opening screen for a free practice match. Then choose **Try Mexico → Lead Mexico**. The first of nine empires to hold 25 countries wins the race. Keep playing to unite the world.

1. Pick Guatemala in the neighbor row and choose **Plan attack**. You can also press **T** for Troops and search by country or capital.
2. Choose **50%** to send half of the eligible troops or **Suggest team** for a recommendation. Check the price, arrival day and forecast. **Review on map** shows the route. Nothing moves until you confirm.
3. Choose **Attack Guatemala**. You pay influence now and claim the country if you win on arrival. Click a traveling counter or choose **News → On the way** to find your groups. **Goals** shows progress, prizes and shortcuts into the campaign.

Use **?** in the toolbar for a short guide to each part of the game. **Space** pauses for planning. Menus and troop selection suspend play. Confirming an order, starting a building, training, or changing policy or agreements restarts time. Short of influence? Choose **Review on map → Run until ready**. The game pauses when the order is affordable.

### Trackpad and map

- On a Mac, slide two fingers to pan and pinch around the pointer to zoom. Option-scroll also zooms. Shift-drag or Shift-scroll to turn and tilt the table. Safari can turn the map with a two-finger twist. Choose **Settings → Controls → Mouse** for wheel zoom.
- **G** switches between the globe and wrapping map. **E** frames your empire. Drag in the small overview to jump anywhere. Zoom out to see names spread over contiguous holdings. When the overview is visible, use the switch below it to show individual country names again.
- **B** hides state lines and city labels while keeping borders, buildings and troops. Choose **Settings → Graphics → Low** on slower devices. A lightweight map and illustrated scene take over if WebGL 2 is unavailable.

### Troop orders and replays

[Choosing a country](art/atlas-destinations.webp) · [Planning on the map](art/atlas-plan.webp) · [Track a journey](art/atlas-trip.webp)

Open **Troops** and choose **Attack**, **Defend** or **Urgent**. Urgent appears for challenges and rebellions. The country cards show the quickest available travel time where possible. The arrows beside a destination let you compare trips. You can also search by country or capital. Point to a highlighted country while choosing on the map for the actual team’s arrival day and cost. Click to review before you send.

**From** selects one country or the whole empire. **25%, 50%, 75% and All** mix types, taking the fastest available groups of each type first. The slider sets an exact total. Use the four type rows to adjust the mix. After choosing a percentage, you can change it again on the map. If you change the departure country, the picker keeps your percentage or as much of your chosen mix as fits. On the map, switching destinations counts only the troops in your original pool who can get there.

**Keep guards in place** protects assigned guards, challenged countries and the last guard along exposed borders. **Nearest spare** picks one. Use **Pick units** for individual choices, including guards. **Save group** remembers a team by name. Click the name to recall its ready members or combine teams with **+**. A white notch marks your troops. Shift-click changes the selection. **A** explicitly selects every ready unit, including guards. Escape cancels.

Defending your own land is free. Attacks require a land border or sea link. Troops can cross your countries first. Ships need sea links. Open **See all** under Neighbors for a searchable list of available countries. To find a trading partner, use **Pact → View all agreements** on another country. A single agreement covers all of a rival’s holdings.

[Battle](art/atlas-skirmish.webp) · [Practice and replays](art/atlas-news.webp)

The game records the forces and outcome at arrival or when a challenge resolves. Unopposed arrivals raise a flag. A few miniatures stand in for large groups, with exact counts on the sides. **News** keeps up to 12 recent scenes. Switch cameras, slow down or drag the timeline. Replays and practice cannot change the result. In 3D, choose **Photo** to pause. Drag to turn, pinch to zoom and Shift-drag to reframe. **Save picture** downloads a clean PNG. Use Back or Escape to return.

**Settings → Show scenes** controls automatic playback. Choose **Battles only** or **Replays only** to speed up a long campaign. Turning off Animation disables automatic scenes. You can still start a replay yourself.

**News → Time-lapse** or **Standings → Time-lapse** plays back your campaign on a separate map. Follow the rising empires, step through border changes or choose **Save map** for a 2600 × 1080 PNG. The game keeps up to 192 maps and thins out older snapshots during long campaigns. In an existing world, history starts when you open it with this version. [See a sample map](art/atlas-history.webp)

### Build a Great Project

[Choose a project](art/atlas-projects.webp) · [Compare routes](art/atlas-routes.webp) · [Ride the train](art/atlas-express.webp)

After reaching five countries, visit **Goals → Great Projects**. Choose a plan and click a station or campus to open its building menu. Buildings inherited from other countries count. Switch projects without losing any construction progress.

- **Atlas Express** rewards a chain of three land neighbors with finished railways. Earn +1 influence per day and take a passenger train ride across the line. Move the map to end the ride.
- **University towns** rewards two completed universities in different countries with a star observatory and +2 development points per day.

You can earn both medals. The daily rewards stay with you if you later lose territory. To visit a site again, you need the qualifying buildings in countries you still control.

**Build → Compare routes** appears when a railway, airport or harbor would improve or open a trip. Choose a destination to compare the paths and arrival times. Check the construction wait against a border deadline before spending points.

### Fly Skyship Aurora

[Hangar](art/atlas-aurora.webp) · [Sky Mail](art/atlas-mail.webp)

Choose **Skyship** or press **F**. A flight costs one fuel. Deliver a Festival for happiness, Builders for materials and shorter projects, or an Airlift to bring spare infantry to another country. Deliver to different countries to stamp the passport. Upgrades unlock at 3, 6, 10, 15 and 25 stamps.

Fuel returns every 12 game days, or every 6 after the final upgrade. For an optional extra fuel when the tank has room, finish three arithmetic stops in **Sky Mail**. Scout, Pilot and Ace change the questions. Hints and retries are free. These bonus puzzles leave the timed breaks and Academy history alone.

### Defend and grow

[Standing orders](art/atlas-standing.png) · [Training a mixed group](art/atlas-training.png) · [Single-country orders](art/atlas-arrivals.png) · [Campaign difficulty](art/atlas-difficulty.png)

**Campaign difficulty** is in Settings and Standings. Choose Relaxed, Easy, Normal, Hard or Expert at any time. Earlier saves start on Normal. Rivals recruit even when expansion stalls. On Normal they check every six game days and aim for three groups per four countries plus a home reserve. Expect a mix of infantry, tanks, jets and ships. Select a rival country to inspect local troops and the facilities you’ll inherit. The slider changes future turns and keeps existing troops, orders, deadlines and math progress. Use Standings to compare troop counts and territory.

**Troop command** sorts sources by arrival time once you pick a destination. Railways and unit type can change the estimate. A nearby guard may be faster than the nearest spare.

**Standing orders** follow the changing frontier. Press **T**, select troops, then **Guard borders**, or click **Guard** beside a saved group. Choose **All borders**, **Near a country** or **Face a rival**. Review the moves and confirm. Look for a turquoise dot on a stack or shield on a unit to see guard duty. They travel for free, never attack on their own and finish existing trips before moving again. You can change or end their orders under **D → Standing orders**. Losing the chosen country or eliminating the rival ends that assignment.

**Train** accepts several types in one order at one location. Type quantities or use **+5** and **Max**. The limit is 500 units per order. Choose **Assign to** to reinforce a group, create a new group or leave units unassigned. Check the cost and confirm once. New guards join their assignment on the next game day.

Press **D** or choose **Defense**. Review open borders, incoming groups and challenge deadlines. **Cover borders** suggests free trips to fill gaps while keeping the last guard on each exposed border. Review the routes, then click **Send**. Open **Defense map** for red challenges, orange gaps, green guards and blue incoming help.

- A new challenge pauses play. Have a group there within ten game days or arrange peace. Rivals can issue two simultaneous challenges at 10 countries and three at 25. Click alerts to review replacements or projects.
- **Battle forecasts** give a range of possible losses for each side. An attack pits the groups making the trip against the rival groups at the destination. A border challenge pits your guards against the challengers. Only participating groups are at risk, so the ranges can change if reinforcements arrive. Matchup bonuses help, and a much larger force can escape without losses. The game uses the campaign’s saved random seed to resolve the uncertainty. Your last group survives battle but can still join a rebellion. If defenders have more than twice your strength, check the chance of being turned back. A failed order costs influence and survivors stay on friendly ground.
- Each content country adds one **development point** per day. Spend points on buildings, training and agreements. Every 30 days, if you have at least 100 points and no active challenge, you may see an alert suggesting a purchase. You decide whether to spend. Industrial districts earn **influence** and cut construction time. A matching group on a trip saves four influence, up to the rival’s strength. Your home receives a free group the first time you reach 5 countries, then 10, 20, 30 and every ten thereafter. **Policy** offers Growth, Industry or Diplomacy for at least ten game days.
- **Defense → Surrounded** tracks countries whose every neighbor you hold, including sea links. They need at least one land border. Their price drops by half after match savings, rounded up. Once you own three countries, an unguarded country joins for free after ten full days surrounded. Agreements, pending attacks and rival homes prevent automatic joining. Opening a gap resets the count.
- If Egypt owns Mongolia, even trade with Egypt blocks your attack on Mongolia. **Review agreement** lets you keep or end the deal across the empire. Trade still allows a rival to challenge you. Non-aggression and alliances prevent challenges.
- Capture a rival’s founding country while they still hold it and all their remaining territory joins you. Other groups traveling there become reinforcements. Unnecessary influence costs return to your reserves up to the storage limit. Earlier campaigns and journeys carry over. Unconfirmed multi-country plans from the old version are cleared.

### Citizen happiness and festivals

[Host a festival](art/atlas-festivals.png) · [Royal Pachinko](art/atlas-pachinko.png) · [Supply Drop Match-3](art/atlas-match.png) · [Diplomacy Cards](art/atlas-cards.png) · [Respond to a rebellion](art/atlas-rebellion.png)

Press **H** for **Citizens**. [Peace keeps happiness safe](art/atlas-peace.png) at any empire size. New countries start at 50%. Even a 100% score lasts indefinitely in peacetime. A battle fought in a country you defend costs 6–10 happiness there before venue protection. A challenge settled peacefully costs nothing.

Below 50%, each country recovers 2–4 points every 10–14 days. Countries in unrest recover 4–6 points per check. They have three checks to reach 40% before a rebellion. Repeat attacks can put them at risk. **Help all** brings countries in unrest back to 50% for 5 development points each. If money is tight, the button shows how many countries you can help and starts with those in most danger. Existing rebellions still need individual attention.

When you open an older save, the game clears the old unrest countdowns and brings affected countries to 40% for free. Current rebellions and Golden Ages stay intact. Zoom in to see recovering countries and gold stars. Use **Citizens** to see the full list at any zoom.

| Happiness | Effect on local production and training per point |
| --- | --- |
| 80–100%, Golden Age | Gold star, +25% |
| 40–79%, Content | Standard |
| 0–39%, Unrest | Half output, 3 recovery checks to prevent a rebellion |

The modifier covers local development points, industrial influence and materials. Fractions carry forward. Training is instant, so a Golden Age lowers the batch cost to 80% and unrest doubles it. The final price rounds up.

- **Diplomacy Cards** is available right away. Win three calls against the governor for +20%. You get the 5-point entry fee back if you win.
- **Local Fair** reduces battle losses to happiness by 2, protects the last 25% and unlocks **Supply Drop Match-3** for up to +30%. Swap adjacent tiles and earn bonus time from cascades.
- **Grand Stadium** saves 5 happiness per battle, protects the last 35% and unlocks **Royal Pachinko**. Play all eight boards in shuffled order or choose a favorite before launching. The gold stars move between rounds. Hit all ten with seven balls to earn +50% and a crown. The moving bucket gives free balls. [Coral Cove](art/atlas-cove.png) · [Ring Station](art/atlas-pachinko.png) · [Royal Keep](art/atlas-keep.png)
- **Mega Amusement Park** blocks all battle losses to happiness and keeps the country at 45% or above. All three venues share a dedicated space and use development points and materials.
- **Regional festivals** use the best venue in a fully held region or continent. Play once or pay 30 points plus 24 per participating country for +30%. Countries already in rebellion need individual attention.

**Rebellion** turns the country red. All troops stationed there when the countdown ends join the rebels, including guards. Traveling troops stay loyal. Send at least as many troops as the rebels have to **Reconquer** on arrival, or train loyal troops there and confirm the battle. Victory restores 50% happiness. Alternatively, win people back with local festivals to reach 40%. Defectors leave your army permanently.

After uniting the world, keep every country at or above 40% for 36 days to earn the **Happy world** medal. The game keeps your longest streak.

### Build several projects at once

Select a country you own and choose **Build**. Tap a project to review its price, requirements and benefits. The gold Build button spends development points from your empire and materials from that country, then restarts time. Switch between Build and Train to preview unlocks without losing the quantities at that location. Each active project has its own clock. For example, Mexico can start a city expansion and an industrial district together for 60 points and 55 materials.

The **Materials** count shows the local supply. Each country stores 60–100 materials and normally recovers 5 per game day until full. The slot count beside the meter shows how many of the country’s 2–6 building slots are in use. Larger countries have more slots and storage. Both completed buildings and active projects use a slot. Earlier saves keep all completed and unfinished projects, even above the new limit.

**Cancel & refund** returns the chosen project’s points, restores materials up to local capacity and frees its slot. When all slots are full, you can still choose **Train** and train infantry with points alone.

**Harbors** are available in all 151 coastal countries on the standard map. Extra crossings open when construction finishes. For example, Israel connects to Cyprus and Oman to Iran and Pakistan. These fictional game routes leave the original borders and surrounded-country rules intact. The map estimates custom coastlines from the outlines of the new territories.

### Play time and parent settings

The default is **15 minutes of active play, then one worked adaptive problem**. Hints and retries count. The timer uses real minutes at every speed and stops when paused, in menus, in practice or in a hidden browser tab. Festival games count toward active time while the world stands still. A round in progress can finish before a break. Leaving the problem keeps the campaign paused. Choose **Unlock time** to finish. Time is shared across maps and new campaigns in the same browser profile.

**Turn all math on or off from the parent’s Mac.** The source project has [Atlas-Parent.json](Atlas-Parent.json). Set `"mathEnabled": false` for a build without breaks, the timer, Practice, Academy or Sky Mail. Set it to `true` for normal play. Close the game, save the file and double-click [Apply Atlas Settings.command](Apply%20Atlas%20Settings.command). This needs the source project, Node, Python 3 and dependencies from `npm ci`. It updates the installed Atlas Command folder beside the project, if present, and creates a new `Atlas-Command-Browser.zip` to transfer to another Mac. Reopen the usual game page. Existing math records and elapsed time stay available if you turn math back on.

Keep the source project on the parent’s computer. The ZIP contains the selected behavior. It excludes the JSON and helper, and there is no in-game switch. As with other local games, anyone with access to the files or browser storage could modify their own copy. Treat it as a family preference.

**Adjust the length or number of questions.** In the extracted folder, open `Atlas Command/Game/.atlas-settings.js` in a plain-text editor. In Finder, **Command + Shift + .** shows hidden files. Change `intervalMinutes` (one second to 1,440 minutes, decimals allowed) and `problemsPerBreak` (1–100), save and reload. In source, use [web/.atlas-settings.js](web/.atlas-settings.js). This is a local preference file. A player with file or browser storage access can change it. Keep custom settings when replacing the game folder.

### Make a map

Press **C** to open the [Map workshop](art/atlas-workshop.png). You can also choose **Create country** on the opening screen, **Edit** in a country you own, or **Settings → Create countries & edit borders**.

1. Choose a source country and select **Regions**, **Draw** or **Territories**. Click regions on the map or search the list. To [draw your own shape](art/atlas-draw.png), click at least three corners. Drag dots to reshape it, drag the background to pan and pinch to zoom. The game clips the outline to land in the source country. Leave some land behind.
2. Choose a country name and capital. Click the flag to cycle through five designs and choose a color. Click **Add to map**. Select a name under **Map changes** to edit it again. **Undo** reverses the last staged change.
3. To [move a border](art/atlas-transfer.png) between original land neighbors, choose the country giving up land and the one receiving it. Pick regions or draw the area, then click **Move border**. Cities inside the area move with it. The workshop supports 24 changes in one design.
4. Choose **Play this map**. Start fresh to [lead your new country](art/atlas-custom.png). **Continue a copy** keeps a compatible campaign, including orders, troops and projects, with new countries independent. If an edit removes a country or invalidates existing orders, choose a fresh start or keep editing. The original campaign stays saved.

Open **My maps** in the workshop to return to another design and its campaign. A downloaded backup includes the active design, campaign, math journal, time and Pachinko crowns. Restoring merges crowns you have earned across maps. Download a separate backup for each design you want to keep. All border and territory choices are fictional game scenarios.

### Explore a city or practice without a campaign

[Paris and an industrial district](art/atlas-paris.png) · [Downtown Knoxville](art/atlas-knoxville.png)

Select **France → Explore Paris** to visit the Eiffel Tower. When you own France, choose **Projects → Industrial district** and watch it grow on the map. On the world map, open **Buildings → All** and zoom in or select a country to see its icons. Choose a single type such as **Airport** to find airports already built or under construction. Tap one to visit it in the capital. The same six project types work in other original capitals, subject to their regular building requirements. Sites are illustrative and chosen automatically. Custom countries show buildings on the world map only.

Washington, D.C., London, Paris, Berlin, Rome, Tokyo and Moscow have larger districts with custom 3D landmarks. The remaining 188 capitals have automatically generated city centers. Street coverage varies and some heights are estimates. Maps load locally only when opened. Shift-drag to turn and tilt. Pick a landmark or search for streets. **World map** returns to the campaign.

Press **/** to find a country, region or city. **Regions** displays state and province boundaries. **Places** in the country panel lists cities and regions after starting a campaign. Search for **Knoxville** to visit the Sunsphere or Neyland Stadium, search for South Gay Street, or zoom out to see Greater Knoxville.

**Practice** starts with 10 mixed problems in **Answer only** mode. Enter just the final answer or select **Show every step** to work toward mastery. In guided whole-number multiplication, enter each small result, such as 45 for 5 × 9. The game handles carries and walks you through the column sums. Choose a goal from 1 to 100, a topic and a difficulty, or let the game adapt. Each solved problem counts once, including retries. **Resume set** picks up unfinished work. Results show first-try answers, hints and retries. Short answers affect future quick practice. Guided work also adjusts the math in play breaks.

The speaker button enables the campaign score *Meridian* and the quieter study score *Contour Lines*. Both are bundled locally.

### Keep existing math progress

Atlas Command starts a fresh world. **Academy → Parent report & settings** displays mastery, the reason for the next problem and optional overrides. Adaptive math breaks skip the last four skills and start each new skill at Core. Within a skill, two consecutive independent solutions at the same level advance difficulty. Two assisted solutions lower it. Three independent Core or Challenge solutions earn mastery. Every fifth break problem reviews a mastered topic when available. An unfinished math problem keeps its original question after an update.

If the browser cannot find previous progress, extract `Decimal-Dungeon-Transfer.zip` and follow **Start Here.txt**. This updates only the old browser game's `Game/panels.js` in its existing folder. Export the learning file from **Parent progress report** in the old game. In Atlas Command open **Academy → Move learning progress from Decimal Dungeon** and import the file. If a PIN already exists in Atlas Command, use **Parent report & settings** to access the importer. This transfers completed problem history, the decimal workbench mode and the parent PIN verifier when no PIN is set. The old world, in-progress problems and fantasy rewards stay in Decimal Dungeon. Keep backups private.

### Build and verify Atlas Command

The browser edition includes prebuilt assets. To rebuild from source, run `npm ci` then `npm run package`. This creates the browser game, Dock shortcut and transfer ZIPs. Runtime code is bundled into local classic scripts and does not fetch files over the network. See [the artwork guide](art/README.md) for the editable model library and icon regeneration instructions.

Run `npm test` for the logic tests. To capture actual offline screens in a temporary profile, run `node scripts/preview-atlas.mjs campaign 1280x668 webkit`. Change the first argument to `army`, `choose`, `inspect`, `battle`, `photo`, `ship`, `wonders`, `recap`, `layout`, `menus` or `gestures` to check a specific feature. The optional developer browser tests require Playwright WebKit and explicit opt-in with `ATLAS_WEBKIT=1 npm test` after packaging. To repeat the campaign checks in an installed copy of Chrome, run `ATLAS_CHROME=1 ATLAS_WEBKIT=1 node --test --test-concurrency=1 tests/atlas-browser.test.cjs tests/atlas-command-browser.test.cjs tests/atlas-citizens.test.cjs`. Players need only a browser.

The [capital map files](web/atlas-ui/cities) adapt [OpenStreetMap contributors’ data](https://www.openstreetmap.org/copyright) via [Protomaps](https://docs.protomaps.com/basemaps/downloads) and are available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Center adjustments incorporate [GeoNames](https://www.geonames.org/) coordinates under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). To regenerate, install [the map dependencies](scripts/requirements-cities.txt) in a Python virtual environment. Run `python scripts/capital_tiles.py FRA`, then `python scripts/build-capital-maps.py FRA`. Omit the code for all 195 countries. If the dated archive has rotated, supply the same `--url` pointing to a current Protomaps build for both commands. Only regeneration requires a network connection.

[Natural Earth regions](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-1-states-provinces/) and [populated places](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-populated-places/) are simplified by [build-atlas-regions.py](scripts/build-atlas-regions.py). The separate [Knoxville database](web/atlas-ui/knoxville.js) is © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). [build-knoxville.py](scripts/build-knoxville.py) processes a [Geofabrik Tennessee extract](https://download.geofabrik.de/north-america/us/tennessee.html). Small buildings are concentrated in central Knoxville. Heights are estimated where unavailable. The original music can be rendered with [render-atlas-score.py](scripts/render-atlas-score.py).

Map art uses [Natural Earth II shaded relief with water](https://www.naturalearthdata.com/downloads/50m-raster-data/50m-natural-earth-2/) cropped to 85° N through 67° S, [Natural Earth rivers](https://www.naturalearthdata.com/downloads/50m-physical-vectors/) and the [GEBCO_08 elevation raster hosted by NASA](https://portal.nccs.nasa.gov/datashare/g6dev/BMNG/gebco_08_rev_elev_2160x1080.png). Rebuild the rivers with `python3 scripts/atlas-rivers.py ne_50m_rivers_lake_centerlines.zip`. Heights are exaggerated for visibility. Roads, units, crossings and simulation events are illustrative. The game includes source links in country profiles and [offline third-party licenses](web/atlas-ui/licenses.txt).

---

# Decimal Dungeon

Download [classic Decimal Dungeon 1.11.1 for Mac, Windows or browsers](https://github.com/DanielRLowe/Decimal-Dungeon/releases/tag/v1.11.1).

On **Windows 10 or 11 (x64)**, run **Decimal-Dungeon.exe**. It opens the game in your default browser. Keep the launcher window open while playing. Progress is saved in that browser profile on this computer.

On **macOS**, unzip **Decimal-Dungeon-macOS.zip**. Double-click **Decimal Dungeon.app** on an Apple Silicon Mac running macOS 13 or later. All the art, game code, and math challenges travel inside the app. It works offline and saves progress on the Mac.

## Start your empire

Open **Campaign**, choose a **Campaign era**, and pick a real country as your home. Choose the modern world, the eve of World War II in 1939, the eve of World War I in 1914, or the world of 1886. Changing eras saves your place. Each map keeps its own home, rivals, conquered countries, capital edits and unfinished battles. Your hero and lesson journal travel across eras. On the political map, inspect a neighbor to see its guardian and which countries you could reach by taking it. Marked sea routes let your empire reach islands and cross oceans. Pick a target to start a country battle. During a battle or a practice lesson, the small **Campaign map** shows the current era and each empire’s territory. Click it to open the full map.

Each completed math problem deals damage to the guardian. During decimal column practice, line up the decimal points, fill empty places with zeros, work each column from right to left, and check your answer with an estimate. Other lessons use their own written steps, diagrams and checks. You can ask for hints or retry a tricky step. A regular or elite campaign guardian falls after one correct problem. A boss takes up to two.

Winning the battle adds the country to your empire and plays a six-second victory film set in its battlefield. Choose **Skip film** to move on or **Replay victory** to watch it again. With Reduce Motion enabled, the film plays when you choose replay. Press **Return** on the result to start the next problem. After a conquest, the highlighted button names the next country. Choose **See your empire** to pick a different target on the map. Bring every playable country under your banner to win the world campaign. Your borders, unfinished battles, and math work save on this Mac.

After choosing your home, open **Manage empires** on the campaign map to name your empire and add up to three more empires. Choose a home country for each. You control new empires by default. Use **Playing as** to switch between them. For example, start in the United States, create a second empire in Brazil, and choose Bolivia from Brazil’s neighbors. You can also assign an empire to the computer, which takes a turn after a player conquest. Watch the standings and colored borders to see which empire reaches the territory goal first. You can also win by capturing every rival holding. You can continue conquering after the race.

On the map, select any country you own and choose **Manage country**. Rename the country or its capital, choose a capital site from the list, or use **Place on map** to pick a spot on that country's land. Check **Make this country the empire seat** to move the seat of government there. Choose **Save changes**. The map search recognizes both the original and custom names. Clear a name to restore the original, or select **Original capital site** to move the city back.

On the modern map, the 195 playable countries include all 193 UN members, the Holy See (Vatican City), and the State of Palestine. Other land provides geographic context. The coastlines and borders use Natural Earth's public-domain 1:50 million country outlines. The capital markers use Natural Earth populated places with updates for newer capitals, and are approximate at this map scale. [Natural Earth populated places](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-populated-places/)

Sea routes are game connections, and guardians and battle landscapes are fantasy artwork. [Natural Earth country data](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-0-countries-2/) · [UN member-state roster](https://digitallibrary.un.org/record/4082085)

The three historical maps use dated borders and capitals from CShapes 2.0. They group dependencies with the governing state recorded for that date. Some early borders are approximate. The 1939 snapshot follows the source’s treatment of recognized sovereignty, which leaves out some wartime occupations. Expand **Historical map notes and credits** below the era selector for context. [Historical atlas credits and license](web/historical-atlas-credits.html) · [ETH Zürich CShapes](https://icr.ethz.ch/data/cshapes/)

## Explore a country

Click a country on the map or find it in **Inspect country**. Its population appears beneath **Country profile**. Open the profile to see the flag when available, locate the capital, and read about the country before choosing a home or a battle. A renamed country keeps its real identity in the atlas. The profiles work offline. Select a source link to read more in your browser.

Modern profiles include population, surface area, GDP in current US dollars, and armed forces personnel. Each figure shows its observation year. The personnel series measures active service across military branches, including qualifying paramilitary personnel. The most recent figure can be several years old. For 173 countries the profile also features a World Heritage Site with a link to its UNESCO page. [World Bank data](https://data.worldbank.org/) · [UN country profiles](https://data.un.org/legacy/en/index.html) · [UNESCO World Heritage List](https://whc.unesco.org/en/list/)

Historical profiles use estimates for that map’s year. Military personnel counts refer to January 1. GDP, where available, is expressed in 2011 international dollars, a unit that accounts for differences in buying power. Notes identify the territory covered when a statistic describes only part of an empire. The game labels gaps in the records and displays a period flag where its design could be verified. [Correlates of War, National Material Capabilities](https://correlatesofwar.org/data-sets/national-material-capabilities/) · [Maddison Project Database 2023](https://www.rug.nl/ggdc/historicaldevelopment/maddison/releases/maddison-project-database-2023) · [Historical figures and flag sources](web/historical-country-sources.html)

## Choose a lesson

Open **Lessons** to pick from 37 math lessons. Choose **Foundation**, **Core** or **Challenge**, then choose **Practice**. Every lesson and difficulty is available immediately. The strip above the battlefield names the active lesson, session and difficulty. **Tutorial** opens a worked example and returns you to the same step. **Change lesson** opens the library from a battle.

The grade-five lessons cover the five strands in the Tennessee standards linked by Knox County Schools. Search by title, topic or standard code, such as **5.NF.B.4**. The examples and practice problems were written for this game. [Knox County Schools elementary instruction](https://www.knoxschools.org/studentsfamilies/instruction/esinstruction) · [Tennessee grade-five mathematics standards](https://bestforall-cms.tnedu.gov/sites/default/files/documents/G5_9-24-21.pdf)

| Topic | What he can work on |
| --- | --- |
| Expressions and patterns | Parentheses, order of operations, translating stories into expressions, generating two patterns and graphing their ordered pairs |
| Base ten and decimals | Place value, powers of ten, reading and comparing decimals, rounding on a number line, whole-number multiplication and division, and all four decimal operations |
| Fractions | Equivalent fractions, unlike denominators, mixed numbers, fair shares, multiplication and scaling, area models, and division by fractional serving sizes |
| Measurement and data | Customary and metric conversions, time and money, fraction line plots, unit cubes, rectangular prisms, and additive volume |
| Geometry | Plotting points, interpreting coordinates in context, and classifying shapes by their properties |

Open **Progress** to see every lesson grouped by topic, including unstarted, in-progress and mastered lessons. A mastery mark is earned by finishing an original Core or Challenge problem independently, with every step correct on the first try and without hints. Three marks complete that lesson. Foundation practice, extra problems after mastery and repeat reviews are also tracked. **Extra practice** lets him revisit a mastered skill at any difficulty.

Country battles use the **Grade 5 mastery path** by default. The country dossier shows the next skill and its mastery count. For example, three independent place-value solutions move the path to powers of ten, even if those wins came in different countries or eras. Hints and retries still let him conquer the country. Math mastery carries between campaigns. Inspect a frontier and use **Choose a lesson** above the map to bring a particular lesson into that battle. Choose **Grade 5 mastery path** again to resume the sequence. **Classic decimal campaign** selects the original arithmetic progression based on the size of the empire. A battle already in progress resumes with its saved problem.

For school-style addition, choose **Add three decimals in columns** or **Choose a pair and add in two stages**. In the paired version, choose any two numbers, align and pad their columns, and enter each digit and carry from right to left. Write the subtotal and repeat with the third number. Finish with an estimate. **Show my work** displays the two completed additions. For example, pairing 1.75 with 2.25 first leaves 4 + 0.625 = 4.625.

## Work through a problem

In **Add unlike fractions** and **Subtract unlike fractions**, round each amount on its number line, then find a common denominator. To write 4 3/4 in twelfths, split each quarter into three pieces. Tap the four whole bars to count 12, 24, 36, 48. Tap the three shaded quarters to count 3, 6, 9. Choose **Check piece counts**, then work out 48 + 9 and enter your total. When your sum is correct, it fills the numerator above the 12. Press Return or choose **Submit numerator** to advance. For an amount smaller than one whole, the checked count of shaded pieces fills the numerator directly. Earlier pictures are available from **View work**.

**Math paper** opens next to the problem. Choose **Draw** to write with a trackpad, mouse or finger, or **Type** for keyboard working. The paper stays with the problem when switching sessions or closing the game. You can reopen it from the result or the saved problem in Sessions.

The quick-solve clock counts active solving time. Fully working a problem within its time target earns a **critical hit**, which doubles attack damage and adds bonus XP equal to the attack’s original power. Targets allow more time for longer problems. Regular battle rewards and mastery rules still apply when you take longer. The clock pauses on the map, in tutorials and while the game is in the background. Use **Game settings** to turn timed bonuses on or off.

Turn on **Music** to hear *Atlas at Dawn* on the campaign map and during regular practice. Country battles play *Lanterns Across the Vale*, a slower, softer orchestral theme for working through a problem. The music pauses for victory films. After a conquest or a return to the map, *Atlas at Dawn* resumes. Both scores play offline, and the game remembers your music switch separately from battle sound effects.

## Return to previous work

Open **Sessions** to continue a lesson, resume a particular unfinished problem, inspect the checked work, or **Practice again** with the same original numbers. Review also remembers the step where you stopped. Each original problem awards its battle rewards once. The **Parent progress report** includes earlier totals, progress by lesson, the learning settings and the local parent PIN.

## Move it to his Mac

1. Transfer **Decimal Dungeon.zip** to his MacBook, then double-click the ZIP.
2. Drag **Decimal Dungeon.app** to Applications and double-click it.
3. If macOS says it cannot verify the developer, open **System Settings → Privacy & Security** after the first launch attempt. Choose **Open Anyway** for Decimal Dungeon and confirm. This personal build is signed locally.

Each Mac user has their own adventure. To bring an existing save to another Mac, quit the game on both machines. In Finder choose **Go → Go to Folder** and enter `~/Library/Application Support/Decimal Dungeon/`. Copy `progress.plist` to the same folder on the other Mac. Replacing that file replaces the destination adventure and its parent PIN.

### If the Mac app bounces in the Dock

If the old copy is still running, quit it before opening the updated app. The Mac launcher shows **Opening your saved adventure…** followed by **Starting the game view…**. Click its Dock icon to bring the window back. If it still stops, the last message and the macOS version in **About This Mac** help identify the failing step.

The offline browser ZIP is another way to play on a Mac. Extract it into a permanent folder and open the top-level **index.html** in a regular browser window. To continue a browser adventure, return to the same folder and browser profile. The browser keeps a separate save from the native app.

## Rebuild from source

On Apple Silicon with Xcode Command Line Tools, run `python3 scripts/build-mac.py` from this folder. The build script compiles the native launcher, embeds the contents of `web/`, signs the app locally, and verifies a copy extracted from the transfer archive.

For a reproducible native playtest, run `python3 scripts/build-mac.py --playtest`. It exercises the campaign and math workbench using temporary saves, and launches the packaged app through macOS. The math, adventure, and campaign tests run with `node --test tests/*.test.cjs`.

Build the standalone Windows executable with Go 1.20 or later from the repository root. On macOS or Linux run `GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -o Decimal-Dungeon.exe windows-launcher.go`. The launcher embeds the web game and serves it only on the local loopback interface.
