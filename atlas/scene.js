import * as T from 'three';
import { scenicGeometry } from './scenic.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// The atlas plane uses the exact coordinates of the original Natural Earth paths.
// Only the visible rectangle is tessellated. The relief, paint and pick layers
// all use the same projection, including when the camera rotates.
const vertex = `
uniform sampler2D elevation;
uniform vec4 rect;
uniform float lift;
varying vec2 atlas;
varying vec2 tile;
varying vec3 world;
void main(){
 tile=uv;
 vec2 p=rect.xy+vec2(uv.x,1.-uv.y)*rect.zw;
 atlas=vec2(p.x/1000.,1.-p.y/540.);
 float h=texture2D(elevation,atlas).r;
 world=vec3(p.x,lift*h,p.y);
 gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`;
const fragment = `
uniform sampler2D cover;
uniform sampler2D ink;
uniform float time;
uniform float strength;
uniform float showGrid;
uniform float px;
uniform float lift;
varying vec2 atlas;
varying vec2 tile;
varying vec3 world;
float hash(vec2 v){return fract(52.982*fract(dot(v,vec2(.06711,.005837))));}
float noise(vec2 v){
 vec2 i=floor(v),u=fract(v);u=u*u*(3.-2.*u);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),u.x),u.y);
}
void main(){
 vec4 land=texture2D(ink,tile);
 vec3 photo=texture2D(cover,atlas).rgb;
 float lum=dot(photo,vec3(.30,.59,.11));
 vec3 norm=normalize(cross(dFdx(world),dFdy(world)));
 float relief=dot(norm,normalize(vec3(-.65,1.,-.7)));
 // Separate the relief from the printed ink. Mipmapped atlas samples
 // provide the high-pass detail of a shaded relief engraving.
 float local=dot(texture2D(cover,atlas,2.1).rgb,vec3(.30,.59,.11));
 float etch=clamp(lum-local,-.14,.14);
 float mountain=smoothstep(.10,1.,world.y/max(.001,lift));
 float grain=hash(gl_FragCoord.xy)-.5;
 float ridge=noise(world.xz*3.)+.47*noise(world.xz*10.);
 float stain=noise(world.xz*.157)-.5;
 vec3 print=mix(photo*vec3(.87,.91,.87),land.rgb,strength);
 float shading=clamp(.933+(lum-.727)*.83*strength+(relief-.695)*.31+etch*1.28,.47,1.35);
 vec4 wash=texture2D(ink,tile,3.8);
 float edge=clamp(length(land.rgb-wash.rgb)*1.32+1.-wash.a,0.,1.);
 shading*=1.-.24*edge*strength;
 // A thin coat of neutral ink unifies bright faction colors and
 // preserves variation in the underlying terrain on light countries.
 float brightest=max(max(print.r,print.g),print.b);
 float matte=smoothstep(.62,.95,brightest)*strength;
 print=mix(print,vec3(dot(print,vec3(.30,.59,.11)))*.64,matte*.22);
 vec3 base=print*shading;
 base=mix(base,vec3(.66,.72,.81),.28*mountain*mountain);
 base+=.028*(ridge-.735)+.039*grain+.042*stain;
 // Seafloor relief, broken light and shallow coastal shelves. The
 // water stays dark enough for flags, order arrows and tiny islands.
 float a=noise(world.xz*vec2(.018,.021)+time*.012);
 float b=noise(world.xz*vec2(.84,4.2)+a*2.+time*.115);
 float ripples=smoothstep(.75,.99,b)*.018;
 float shelf=wash.a;
 float coast=texture2D(ink,tile,2.35).a;
 float seaLight=clamp((lum-.336)*3.+.19*a+.14*stain,0.,1.);
 vec3 sea=mix(vec3(.038,.067,.132),vec3(.184,.274,.396),seaLight);
 sea+=.044*(a-.5)+ripples+.019*grain+.32*etch;
 vec2 grid=abs(fract(atlas*vec2(36.,15.2)+vec2(0.,.3))-.5);
 sea+=.012*showGrid*(1.-smoothstep(0.,.045/px,min(grid.x,grid.y)));
 sea+=vec3(.043,.126,.142)*shelf;
 sea+=vec3(.208,.326,.316)*coast;
 float polar=abs(atlas.y-.5);
 sea=mix(sea,vec3(.062,.122,.19)+.013*grain,smoothstep(.486,.52,polar));
 vec3 c=mix(sea,base,land.a);
 gl_FragColor=vec4(c,1.);
}`;
function texture(image) {
  const t = new T.Texture(image);
  t.needsUpdate = true;
  return t;
}

export class Table {
  constructor(canvas, earth, heights, paint) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.scene = new T.Scene();
    this.scene.background = new T.Color(0x0b293e);
    this.camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 5000);
    this.scene.add(new T.HemisphereLight(0xfff7df, 0xa7c0d3, 1.85));
    const sun = new T.DirectionalLight(0xfff0d0, 2.18);
    sun.position.set(-5, 10, -5);
    this.scene.add(sun);
    // World coordinates continue beyond ±180°. The geographic textures
    // repeat, while the political tile spans the entire visible window.
    const cover = texture(earth),
      elevation = texture(heights);
    cover.wrapS = elevation.wrapS = T.RepeatWrapping;
    const ink = texture(paint);
    ink.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    this.uniforms = {
      cover: { value: cover },
      elevation: { value: elevation },
      ink: { value: ink },
      rect: { value: new T.Vector4() },
      lift: { value: 0 },
      px: { value: 1 },
      time: { value: 0 },
      strength: { value: 0.55 },
      showGrid: { value: 1 },
    };
    this.land = new T.Mesh(
      new T.PlaneGeometry(),
      new T.ShaderMaterial({ uniforms: this.uniforms, vertexShader: vertex, fragmentShader: fragment }),
    );
    this.land.frustumCulled = false;
    this.scene.add(this.land);
    this.batches = new Map();
    this.geos = new Map();
    this.miniature = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
    this.material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
    const disc = document.createElement('canvas');
    disc.width = disc.height = 64;
    const ctx = disc.getContext('2d'),
      g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, '#000b16af');
    g.addColorStop(0.55, '#00081768');
    g.addColorStop(1, '#00000000');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    this.shadow = new T.MeshBasicMaterial({ map: texture(disc), transparent: true, depthWrite: false });
    this.geos.set('shadow', new T.PlaneGeometry(1.45, 1.13).rotateX(-Math.PI / 2));
    this.object = new T.Object3D();
    this.loaded = this.load();
  }
  async load() {
    if (!window.AtlasModels) return;
    const loader = new GLTFLoader();
    const decode = (encoded) =>
      loader.parseAsync(Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)).buffer, '');
    const { scene } = await decode(AtlasModels);
    // Keep a single copy of each mesh for the atlas, previews and replays.
    this.models = scene;
    if (window.AtlasScenery) scene.add((await decode(AtlasScenery)).scene);
  }
  geometry(name, team) {
    if (name === 'shadow') return this.geos.get(name);
    const key = name + team;
    if (this.geos.has(key)) return this.geos.get(key);
    if (name.startsWith('site/')) {
      const geo = scenicGeometry(name.slice(5));
      this.geos.set(key, geo);
      return geo;
    }
    const model = this.models?.getObjectByName(name);
    if (!model?.isMesh) return;
    const geo = model.geometry.clone();
    const { color, _team } = geo.attributes;
    if (team && color && _team) {
      const c = new T.Color(team);
      for (let i = 0; i < color.count; i++) if (_team.getX(i) > 0.5) color.setXYZ(i, c.r, c.g, c.b);
    }
    this.geos.set(key, geo);
    return geo;
  }
  add(name, x, h, z, size, angle = 0, team = '', phase = 0, pitch = 0, roll = 0) {
    const key = name + team;
    let batch = this.batches.get(key);
    if (!batch) {
      const geo = this.geometry(name, team);
      if (!geo) return;
      batch = new T.InstancedMesh(
        geo,
        name === 'shadow' ? this.shadow : name.startsWith('site/') ? this.miniature : this.material,
        name.startsWith('site/') ? 6 : 1024,
      );
      batch.frustumCulled = false;
      batch.count = 0;
      this.batches.set(key, batch);
      this.scene.add(batch);
    }
    if (batch.count >= 1024) return;
    const o = this.object;
    o.position.set(x, h, z);
    o.rotation.set(pitch, angle, roll, 'YXZ');
    o.scale.setScalar(size);
    o.updateMatrix();
    batch.setMatrixAt(batch.count++, o.matrix);
    if (name === 'soldier' || name === 'helicopter' || name === 'aurora') {
      const m = this.models.getObjectByName(name);
      for (const part of m.children) {
        const p = part.position;
        const c = Math.cos(angle),
          s = Math.sin(angle);
        this.add(
          part.name,
          x + (p.x * c + p.z * s) * size,
          h + p.y * size,
          z + (p.z * c - p.x * s) * size,
          size,
          angle + (name === 'helicopter' ? phase * 10 : 0),
          team,
          0,
          name === 'soldier' ? Math.sin(phase) * (part.name === 'leftLeg' ? 0.32 : -0.32) : 0,
          name === 'aurora' ? phase * 14 : 0,
        );
      }
    }
  }
  resize(w, h, dpr, quality) {
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    if (this.quality !== quality) {
      this.quality = quality;
      const n = quality === 'low' ? 120 : quality === 'high' ? 390 : 240;
      this.land.geometry.dispose();
      this.land.geometry = new T.PlaneGeometry(1, 1, n, n);
    }
  }
  paint(rect, terrain, bordersOnly) {
    const u = this.uniforms;
    // WebGL2 allocates immutable texture storage. Retire the previous GPU
    // allocation before uploading a tile with a different shape or resolution.
    const ink = u.ink.value;
    const size = ink.image.width + ',' + ink.image.height;
    if (this.inkSize !== size) {
      ink.dispose();
      this.inkSize = size;
    }
    ink.needsUpdate = true;
    u.rect.value.set(...rect);
    u.strength.value = terrain ? 0.14 : 0.91;
    u.showGrid.value = bordersOnly ? 0 : 1;
  }
  render(v, time) {
    const { w, h, x, y, scale, az, tilt, lift } = v;
    const cam = this.camera;
    Object.assign(cam, {
      left: -w / 2 / scale,
      right: w / 2 / scale,
      top: h / 2 / scale,
      bottom: -h / 2 / scale,
    });
    cam.position.set(
      x + 2000 * Math.sin(az) * Math.sin(tilt),
      2000 * Math.cos(tilt),
      y + 2000 * Math.cos(az) * Math.sin(tilt),
    );
    cam.up.set(-Math.sin(az) * Math.cos(tilt), Math.sin(tilt), -Math.cos(az) * Math.cos(tilt));
    cam.lookAt(x, 0, y);
    cam.updateProjectionMatrix();
    this.uniforms.lift.value = lift;
    this.uniforms.px.value = scale;
    this.uniforms.time.value = time;
    for (const b of this.batches.values()) {
      b.visible = b.count > 0;
      if (b.visible) b.instanceMatrix.needsUpdate = true;
    }
    this.renderer.render(this.scene, cam);
    for (const b of this.batches.values()) b.count = 0;
  }
}
