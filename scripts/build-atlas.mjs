import { build } from 'esbuild';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const require = createRequire(import.meta.url);
// This file belongs on the parent's computer. Never include it in the game
// folder, resolve it from a URL, or allow a save file to change this choice.
const parent = JSON.parse(fs.readFileSync('Atlas-Parent.json', 'utf8'));
if (typeof parent.mathEnabled !== 'boolean')
  throw Error('Atlas-Parent.json needs "mathEnabled" set to true or false.');
const ui = 'web/atlas-ui/';
const asset = (path, type) => 'data:' + type + ';base64,' + fs.readFileSync(path).toString('base64');
let flags = {};
for (const n of require('../web/campaign-data.js').NATIONS) {
  flags[n.iso2] = asset(
    'node_modules/flag-icons/flags/4x3/' + n.iso2.toLowerCase() + '.svg',
    'image/svg+xml',
  );
}
const icons = require('lucide');
const names =
  'Globe2 Globe Map MapPinned Flag Plane Ship Truck Factory Building2 Landmark University TrainFront Trees Mountain Compass Navigation RotateCcw RotateCw ArrowRight ChevronRight ChevronDown Check Plus Minus X Search Settings2 Volume2 VolumeX Music Play Pause FastForward SkipForward BookOpen Trophy Medal Newspaper CircleHelp Star Sparkles Crosshair Shield Handshake Coins ChartNoAxesColumn MapPin Users Route Target Move Focus LocateFixed PanelLeftClose PanelLeftOpen Shuffle Sun Moon Expand Layers Layers3 Maximize2 Minimize2 Earth Download Upload Save FileText NotebookPen Pencil TriangleAlert Info Anchor Construction Hammer History Undo2 ArrowLeft Timer Rotate3D Box Wind Banknote CalendarDays Crown MapPinPlus TrendingUp TentTree ChevronUp ArrowUpRight CircleCheck CircleDot ArrowUpDown Radio Binoculars CirclePlay Swords ShieldCheck PersonStanding ScrollText MoveRight Settings List Filter Mail CornerDownRight ClipboardList PackageCheck Megaphone MousePointer2 GripVertical Bell GraduationCap Eye EyeOff Navigation2 SlidersHorizontal Scan Sailboat LockKeyhole Milestone MapPinCheck Package Gem Waves Sparkle Send Store CableCar CircleArrowRight Ticket TimerReset Undo Rotate3D CirclePause CirclePlay Camera SkipForward Rewind MountainSnow CloudSun Cloud Mouse Pointer PlaneTakeoff Tent SunSnow Boxes Building ShieldPlus Maximize Minimize HandHeart'.split(
    ' ',
  );
const art = {};
for (const name of names) {
  const nodes = icons[name]?.[2];
  if (!nodes) throw Error('icon ' + name);
  art[name] = nodes
    .map(
      ([tag, attrs]) =>
        '<' +
        tag +
        ' ' +
        Object.entries(attrs)
          .map(([k, v]) => k + '="' + v + '"')
          .join(' ') +
        '/>',
    )
    .join('');
}
fs.writeFileSync(
  ui + 'art.js',
  'window.AtlasArt=' +
    JSON.stringify({
      flags,
      icons: art,
      earth: asset(ui + 'earth.jpg', 'image/jpeg'),
      heights: asset(ui + 'heights.png', 'image/png'),
    }) +
    ';\n',
);
const licenses = ['three', 'flag-icons', '@fontsource/cinzel', '@fontsource-variable/manrope', 'lucide'];
fs.writeFileSync(
  ui + 'licenses.txt',
  licenses.map((id) => id + '\n' + fs.readFileSync('node_modules/' + id + '/LICENSE', 'utf8')).join('\n\n'),
);
fs.writeFileSync(
  ui + 'fonts.css',
  [
    ['Manrope', '100 900', '@fontsource-variable/manrope/files/manrope-latin-wght-normal'],
    ['Cinzel', '700', '@fontsource/cinzel/files/cinzel-latin-700-normal'],
  ]
    .map(
      ([family, w, p]) =>
        '@font-face{font-family:' +
        family +
        ';font-weight:' +
        w +
        ';font-display:swap;src:url(' +
        asset('node_modules/' + p + '.woff2', 'font/woff2') +
        ') format("woff2")}',
    )
    .join('\n'),
);
await build({
  entryPoints: ['atlas/app.js'],
  bundle: true,
  define: { __ATLAS_MATH_ENABLED__: JSON.stringify(parent.mathEnabled) },
  minify: true,
  target: ['safari16', 'chrome110'],
  outfile: ui + 'game.js',
});
console.log('Atlas Command · Math ' + (parent.mathEnabled ? 'enabled' : 'disabled'));
if (process.argv.includes('--zip')) {
  const flags = process.argv.includes('--update-local') ? ['--update-local'] : [];
  execFileSync('python3', ['scripts/package-atlas.py', ...flags], { stdio: 'inherit' });
}
