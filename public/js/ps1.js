// PS1-style rendering: low internal resolution, vertex snapping (jitter), affine texture
// warping, Gouraud vertex lighting, 15-bit colour with ordered dithering, distance fog.
import * as THREE from '../vendor/three.module.min.js';

THREE.ColorManagement.enabled = false;

export const SHARED = {
  uRes: { value: new THREE.Vector2(320, 240) },
  uSnap: { value: 1 },
  uDither: { value: 1 },
  uLightDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() },
  uLightColor: { value: new THREE.Color(1, 0.96, 0.88) },
  uSky: { value: new THREE.Color(0.55, 0.6, 0.7) },
  uFillDir: { value: new THREE.Vector3(0.2, 0.45, 1).normalize() },
  uFillColor: { value: new THREE.Color(0.2, 0.2, 0.22) },
  uGround: { value: new THREE.Color(0.25, 0.28, 0.2) },
  uFogColor: { value: new THREE.Color(0.7, 0.8, 0.9) },
  uFogNear: { value: 30 },
  uFogFar: { value: 120 },
  uTime: { value: 0 },
};

const VERT = /* glsl */`
uniform vec2 uRes;
uniform float uSnap;
uniform vec3 uLightDir;
uniform vec3 uLightColor;
uniform vec3 uSky;
uniform vec3 uGround;
uniform vec3 uFillDir;
uniform vec3 uFillColor;
uniform vec3 uColor;
uniform float uFogNear;
uniform float uFogFar;
uniform float uEmissive;
uniform float uTime;
uniform float uWave;
varying vec3 vCol;
varying vec2 vUvA;
varying float vQ;
varying float vFog;
void main() {
  vec3 pos = position;
  #ifdef WAVE
    pos.z += sin(uTime * 6.0 + pos.x * 5.0) * 0.06 * uWave * pos.x;
    pos.y += sin(uTime * 4.0 + pos.x * 3.0) * 0.03 * uWave * pos.x;
  #endif
  #ifdef USE_INSTANCING
    vec4 wp = modelMatrix * instanceMatrix * vec4(pos, 1.0);
  #else
    vec4 wp = modelMatrix * vec4(pos, 1.0);
  #endif
  vec4 mv = viewMatrix * wp;
  vec4 clip = projectionMatrix * mv;
  if (uSnap > 0.5 && clip.w > 0.05) {
    vec2 g = uRes * 0.5;
    vec2 ndc = clip.xy / clip.w;
    ndc = floor(ndc * g + 0.5) / g;
    clip.xy = ndc * clip.w;
  }
  gl_Position = clip;
  vec3 base = uColor;
  #ifdef USE_COLOR
    base *= color;
  #endif
  #ifdef USE_INSTANCING_COLOR
    base *= instanceColor;
  #endif
  #ifdef UNLIT
    vCol = base;
  #else
    vec3 n = normalize(mat3(modelMatrix) * normal);
    float diff = max(dot(n, uLightDir), 0.0);
    vec3 amb = mix(uGround, uSky, n.y * 0.5 + 0.5);
    float fill = max(dot(n, uFillDir), 0.0);
    vCol = base * (amb + uLightColor * diff + uFillColor * fill) + base * uEmissive;
  #endif
  #ifdef USE_MAP
    #ifdef AFFINE
      vUvA = uv * clip.w;
      vQ = clip.w;
    #else
      vUvA = uv; vQ = 1.0;
    #endif
  #endif
  #ifdef NOFOG
    vFog = 0.0;
  #else
    vFog = smoothstep(uFogNear, uFogFar, length(mv.xyz));
  #endif
}
`;

const FRAG = /* glsl */`
uniform sampler2D map;
uniform vec3 uFogColor;
uniform float uOpacity;
uniform float uDither;
varying vec3 vCol;
varying vec2 vUvA;
varying float vQ;
varying float vFog;
float bayer(vec2 p) {
  vec2 q = mod(floor(p), 4.0);
  int i = int(q.x + q.y * 4.0);
  // 4x4 Bayer matrix
  float m[16];
  m[0]=0.;m[1]=8.;m[2]=2.;m[3]=10.;m[4]=12.;m[5]=4.;m[6]=14.;m[7]=6.;
  m[8]=3.;m[9]=11.;m[10]=1.;m[11]=9.;m[12]=15.;m[13]=7.;m[14]=13.;m[15]=5.;
  for (int k = 0; k < 16; k++) if (k == i) return m[k] / 16.0;
  return 0.0;
}
void main() {
  vec4 c = vec4(vCol, uOpacity);
  #ifdef USE_MAP
    vec4 t = texture2D(map, vUvA / vQ);
    #ifdef ALPHATEST
      if (t.a < 0.5) discard;
    #endif
    c.rgb *= t.rgb;
    c.a *= t.a;
  #endif
  c.rgb = mix(c.rgb, uFogColor, vFog);
  #ifdef SCREENDOOR
    if (bayer(gl_FragCoord.xy) > c.a) discard;
    c.a = 1.0;
  #endif
  // 15-bit colour with ordered dither
  float d = (bayer(gl_FragCoord.xy) - 0.5) * uDither;
  c.rgb = floor(clamp(c.rgb, 0.0, 1.0) * 31.0 + d + 0.5) / 31.0;
  gl_FragColor = c;
}
`;

const texCache = new Map();

// opts: {color, map, vertexColors, unlit, alphaTest, transparent, opacity, side, fog, affine, emissive, wave, screendoor, depthWrite}
export function ps1Mat(opts = {}) {
  const defines = {};
  if (opts.map) defines.USE_MAP = '';
  if (opts.map && opts.affine !== false) defines.AFFINE = '';
  if (opts.unlit) defines.UNLIT = '';
  if (opts.alphaTest) defines.ALPHATEST = '';
  if (opts.fog === false) defines.NOFOG = '';
  if (opts.wave) defines.WAVE = '';
  if (opts.screendoor) defines.SCREENDOOR = '';
  const m = new THREE.ShaderMaterial({
    uniforms: {
      ...SHARED,
      map: { value: opts.map || null },
      uColor: { value: new THREE.Color(opts.color !== undefined ? opts.color : 0xffffff) },
      uOpacity: { value: opts.opacity !== undefined ? opts.opacity : 1 },
      uEmissive: { value: opts.emissive || 0 },
      uWave: { value: opts.wave || 0 },
    },
    defines,
    vertexShader: VERT,
    fragmentShader: FRAG,
    vertexColors: !!opts.vertexColors,
    transparent: !!opts.transparent,
    side: opts.side !== undefined ? opts.side : THREE.FrontSide,
    depthWrite: opts.depthWrite !== undefined ? opts.depthWrite : !opts.transparent,
    blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  return m;
}

export class PS1Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.setPixelRatio(1);
    this.target = 300;
    this.resize();
  }
  setQuality(q) {
    this.target = q === 'high' ? 420 : q === 'low' ? 240 : 300;
    this.resize();
  }
  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const scale = Math.max(1, Math.min(w, h) / this.target);
    this.w = Math.max(160, Math.round(w / scale));
    this.h = Math.max(120, Math.round(h / scale));
    this.renderer.setSize(this.w, this.h, false);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    SHARED.uRes.value.set(this.w, this.h);
    this.aspect = this.w / this.h;
  }
  render(scene, camera) {
    if (camera.aspect !== this.aspect) { camera.aspect = this.aspect; camera.updateProjectionMatrix(); }
    this.renderer.render(scene, camera);
  }
}

export function nearestTex(canvas, repeat = false) {
  const t = new THREE.CanvasTexture(canvas);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.NoColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}

// Merge simple geometry parts into one vertex-coloured BufferGeometry (cuts draw calls).
// parts: [{geo, color, matrix?}] — geo is any BufferGeometry
export function mergeParts(parts) {
  let total = 0;
  const geos = parts.map(p => {
    let g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    if (p.matrix) g.applyMatrix4(p.matrix);
    total += g.attributes.position.count;
    return { g, color: new THREE.Color(p.color !== undefined ? p.color : 0xffffff), shade: p.shade };
  });
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3), uv = new Float32Array(total * 2);
  let o = 0;
  for (const { g, color } of geos) {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3);
    if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    if (g.attributes.color) {
      const c = g.attributes.color.array;
      for (let i = 0; i < n; i++) { col[(o + i) * 3] = c[i * 3] * color.r; col[(o + i) * 3 + 1] = c[i * 3 + 1] * color.g; col[(o + i) * 3 + 2] = c[i * 3 + 2] * color.b; }
    } else {
      for (let i = 0; i < n; i++) { col[(o + i) * 3] = color.r; col[(o + i) * 3 + 1] = color.g; col[(o + i) * 3 + 2] = color.b; }
    }
    o += n;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.computeBoundingSphere();
  return out;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
export function mtx(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q.clone(), _s.set(sx, sy, sz).clone());
}
