# Atlas Command miniatures

Open `atlas-models.blend` in Blender to inspect the sixteen original miniatures. Each model uses one mesh with vertex colors. The helicopter rotor and the soldier’s legs have separate pivots. Select an object and use Tab to edit its geometry. Save manual changes under a new filename because the build regenerates this scene.

![Blender render of the Atlas Command miniatures](atlas-preview.png)

## Rebuilding

The source for reproducible edits is `scripts/atlas-models.py`. The browser ZIP already includes everything needed for play. To regenerate the artwork, run this command from the repository root with Blender 5.3 installed.

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 -P scripts/atlas-models.py -- "$PWD/art/atlas-preview.png"
```

The script writes the Blender scene, preview, binary glTF file, an offline JavaScript copy of the glTF bytes, and the transparent thumbnail sheet. Run `npm run package` afterward to update the browser ZIP.

## Runtime conventions

- In the exported GLB each model faces +Z, sits on Y = 0 and measures one unit on its longest axis. Root meshes have no transforms. The Blender scene positions them for display after export.
- The `Paint` color attribute becomes `COLOR_0`. The `_TEAM` float mask appears as `_team` in Three.js. A value of 1 marks vertices that take the owning country's color.
- Each 192-pixel square in the thumbnail sheet uses the same order as the preview, left to right and top to bottom.

## Atlas Command compass

The browser uses a PNG. Finder uses a Mac icon resource fork stored in the ZIP. Both are prebuilt so regular packaging works on any platform. After editing `art/atlas-icon.svg`, regenerate them from the project root on a Mac with Inkscape and Swift.

```sh
inkscape art/atlas-icon.svg --export-filename=web/atlas-ui/atlas-icon.png --export-width=1024
swift scripts/atlas-icon.swift
npm run package
```

## Scenery and battlefields

The opening picture is [original key art for Aurora](aurora.md). The ship in motion, landmarks, soldiers, buildings and landscapes use 3D geometry. The [scenery](atlas-scenery.blend) and [toolbar medals](atlas-medals.blend) are editable Blender scenes. Godot generates six terrain heightfields for the WebGL renderer. All outputs are prebuilt for offline play.

Run from the project root to regenerate the scenery, icons and terrains with Blender 5.3 and Godot 4.8.

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 -P scripts/atlas-scenery.py
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 -P scripts/atlas-medals.py
/Applications/Godot.app/Contents/MacOS/Godot --headless --path scripts/landscapes --script terrain.gd
npm run package
```

The four practice posters are screenshots from the game's own replay camera. To capture fresh frames in a disposable WebKit profile, run `node scripts/preview-atlas.mjs posters 1024x540`. To capture the [silent practice video](atlas-in-action.mp4), run `node scripts/preview-atlas.mjs reel 1152x648` and encode the numbered JPEGs at 24 frames per second. The script prints the temporary output path.
