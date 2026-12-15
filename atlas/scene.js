import * as T from 'three';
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
 vec3 base=mix(photo*vec3(.86,.93,.85),land.rgb,strength);
 base*=clamp(1.+(lum-.74)*1.32*strength+(relief-.71)*.42,.54,1.32);
 float grain=hash(gl_FragCoord.xy);
 float ridge=noise(world.xz*3.)+.45*noise(world.xz*8.);
 base+=.044*(ridge-.72)+.024*(grain-.5);
 float a=noise(world.xz*vec2(.07,.23)+time*.033);
 float b=noise(world.xz*vec2(.9,4.)+a*2.+time*.17);
 float ripples=pow(b,4.)*.075;
 vec3 sea=mix(vec3(.046,.17,.255),vec3(.13,.39,.475),clamp((lum-.39)*2.8,0.,1.));
 sea+=.038*(a-.5)+ripples+.013*grain;
 vec2 grid=abs(fract(atlas*vec2(36.,15.2)+vec2(0.,.3))-.5);
 sea+=.038*showGrid*(1.-smoothstep(0.,.035/px,min(grid.x,grid.y)));
 // Sample the silhouette at neighboring mip levels for a soft continental shelf.
 float coast=texture2D(ink,tile,3.).a;
 sea+=vec3(.13,.32,.31)*coast;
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
    this.load();
  }
  async load() {
    if (!window.AtlasModels) return;
    const bytes = Uint8Array.from(atob(AtlasModels), (x) => x.charCodeAt(0));
    const { scene } = await new GLTFLoader().parseAsync(bytes.buffer, '');
    // The GLB has one colored mesh per model with separate animation pivots.
    this.models = scene;
  }
  geometry(name, team) {
    if (name === 'shadow') return this.geos.get(name);
    const key = name + team;
    if (this.geos.has(key)) return this.geos.get(key);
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
  add(name, x, h, z, size, angle = 0, team = '', phase = 0, pitch = 0) {
    const key = name + team;
    let batch = this.batches.get(key);
    if (!batch) {
      const geo = this.geometry(name, team);
      if (!geo) return;
      batch = new T.InstancedMesh(geo, name === 'shadow' ? this.shadow : this.material, 1024);
      batch.frustumCulled = false;
      batch.count = 0;
      this.batches.set(key, batch);
      this.scene.add(batch);
    }
    if (batch.count >= 1024) return;
    const o = this.object;
    o.position.set(x, h, z);
    o.rotation.set(pitch, angle, 0, 'YXZ');
    o.scale.setScalar(size);
    o.updateMatrix();
    batch.setMatrixAt(batch.count++, o.matrix);
    if (name === 'soldier' || name === 'helicopter') {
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
    u.strength.value = terrain ? 0.12 : 0.66;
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
