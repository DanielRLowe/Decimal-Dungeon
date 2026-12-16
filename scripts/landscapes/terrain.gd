# Run with Godot --headless --path scripts/landscapes --script terrain.gd
# Author a family of tiny heightfields with FastNoiseLite. The browser uses
# one field per shot and varies the palette, planted areas and settlements.
extends SceneTree

const W := 145
const H := 121
const ORIGIN := Vector2(-36.0, -48.0)
const STEP := 0.5

func field(code: int, scale: float, ridged: bool = false) -> FastNoiseLite:
    var f := FastNoiseLite.new()
    f.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
    f.seed = code
    f.frequency = scale
    f.fractal_type = FastNoiseLite.FRACTAL_RIDGED if ridged else FastNoiseLite.FRACTAL_FBM
    f.fractal_octaves = 4
    f.fractal_gain = 0.43
    f.fractal_lacunarity = 2.2
    return f

func bake(region: String, code: int) -> String:
    var mountains := field(code, 0.071, true)
    var rock := field(code+137, 0.178)
    var ground := field(code+431, 0.19)
    var slope := 1.45 if region == "summit" else (0.6 if region == "dunes" else 1.0)
    var values := PackedByteArray()
    for row in range(H):
        var z := ORIGIN.y + row * STEP
        for col in range(W):
            var x := ORIGIN.x + col * STEP
            var green := ground.get_noise_2d(x, z)
            var irregular := rock.get_noise_2d(x * 0.7, z)
            var ridge := mountains.get_noise_2d(x, z)
            var apron := smoothstep(4.0, 13.0, -z + irregular * 2.0)
            var range_mask := smoothstep(11.0, 37.0, -z + irregular * 4.0)
            var edges := smoothstep(8.0, 25.0, abs(x))
            var y := .13 * green + .09 * irregular
            # Terraces beyond the town give way to the far mountains.
            y += apron * (1.1 + 1.14 * green + irregular * 1.3)
            y += slope * (range_mask + .38 * edges) * (5.1 + ridge * 5.7 + 1.96 * irregular)
            if region == "dunes":
                y += apron * (1.0 + sin(.73*z + .27*x + irregular*1.5)) * .65
            if region == "canopy":
                # Rounded forest ridges and low terraces around the village.
                var terrace := maxf(0.0, 1.4 + green + irregular * 1.2 + 0.93 * sin(.61*z + .35*x))
                y = y * .84 + apron * (.1 + terrace * .55 + floor(terrace * 3.) * .135)
            if region == "glacier":
                var valley := .45 * sin(.35 * x + .23 * z) + .53 * irregular
                y += apron * (1.31 + .66 * valley) + range_mask * (ridge + 1.0) * 2.53
                y += edges * .96 * green
            if region == "harbor":
                var coast := .8 + 1.48 * irregular + 3.0 * smoothstep(7.0, 19.0, abs(x))
                y -= 1.28 * smoothstep(0.0, 1.13, z - coast)
            else:
                # A river in the foreground curves toward the horizon.
                var river := z - (5.6 + .077*x*x + .91*sin(x*.4))
                y -= 1.01 * (1.0 - smoothstep(.93, 2.15, abs(river)))
            values.append(clampi(roundi((y + 1.5) * 12.0), 0, 255))
            values.append(clampi(roundi((green * .52 + .5) * 255.0), 0, 255))
    return Marshalls.raw_to_base64(values)

func _initialize() -> void:
    var land := {}
    for kind in ["valley", "summit", "dunes", "harbor", "canopy", "glacier"]:
        land[kind] = bake(kind, 1253 + 309*land.size())
    var path := ProjectSettings.globalize_path("res://../../atlas/terrain.json")
    var file := FileAccess.open(path, FileAccess.WRITE)
    if not file:
        printerr("Cannot write terrain fields ", FileAccess.get_open_error())
        quit(1)
        return
    file.store_string(JSON.stringify({"width":W, "height":H, "step":STEP, "left":ORIGIN.x, "back":ORIGIN.y, "fields":land}) + "\n")
    file.close()
    print("Built ", land.size(), " landscapes for Atlas Command")
    quit(0)
