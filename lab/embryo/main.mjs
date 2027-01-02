/**
 * Embryo color viewer: draws the procedural embryo and plays the cell plan.
 * Rendering and page controls only; every rule lives in plan.mjs and the
 * genetics engine.
 */

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

import { LOCI, referenceGenotype } from "../../genetics/morph-rules.mjs";
import { CELL_SHEET } from "./assets/cells.mjs";
import { GILL_PARTS, GILL_RANGE } from "./assets/gills.mjs";
import {
  IRIDOPHORE, MELANOPHORE, STAGES, XANTHOPHORE, buildPlan, captionsFor, cellState, describePlan,
  eyeState, gillState, stageIndex, storyBeats,
} from "./plan.mjs";
import { BODY_LENGTH, EYE_SPOT, GILL_SPOTS, bodyFrame, bodyPoint, finPoint, girth } from "./shape.mjs";
import { createMusic } from "./music.mjs";

const SECONDS = 30;
const TRAIT_LABEL = {
  D: "White (Lucy)", A: "Albino", M: "Melanoid", Cu: "Copper", Ax: "Axanthic", H: "Hypomelanistic", GFP: "GFP",
};
const TRAIT_WORD = { D: "white", A: "albino", M: "melanoid", Cu: "copper", Ax: "axanthic", H: "hypomelanistic" };
const SPECKS = "radial-gradient(circle at 66% 34%, #2a1d17 0 8%, transparent 9%), radial-gradient(circle at 36% 62%, #2a1d17 0 6%, transparent 7%), radial-gradient(circle at 62% 70%, #2a1d17 0 5%, transparent 6%), ";
const GOLD_SPECKS = SPECKS.replaceAll("#2a1d17", "#e9c84a");
// The swatches only hint at each morph; like every color here they are not calibrated.
const PRESETS = [
  { id: "wild", named: "a wild type", label: "Wild type", genes: {}, swatch: `${GOLD_SPECKS}linear-gradient(135deg, #5f5d42, #2b2a22)` },
  { id: "lucy", named: "a Lucy", label: "Lucy", genes: { D: "d/d" }, freckles: 0, swatch: "linear-gradient(135deg, #fff0f0, #f5c6cd)" },
  { id: "dirty-lucy", named: "a dirty Lucy", label: "Dirty Lucy", genes: { D: "d/d" }, freckles: 0.85, swatch: `${SPECKS}linear-gradient(135deg, #fff0f0, #f5c6cd)` },
  { id: "golden", named: "a golden albino", label: "Golden albino", genes: { A: "a/a" }, swatch: "linear-gradient(135deg, #ffe690, #eeb332)" },
  { id: "white-albino", named: "a white albino", label: "White albino", genes: { D: "d/d", A: "a/a" }, freckles: 0, swatch: "linear-gradient(135deg, #ffffff, #fbe1e1)" },
  { id: "melanoid", named: "a melanoid", label: "Melanoid", genes: { M: "m/m" }, swatch: "linear-gradient(135deg, #3d3d44, #0e0e11)" },
  { id: "copper", named: "a copper", label: "Copper", genes: { Cu: "cu/cu" }, swatch: `${SPECKS.replaceAll("#2a1d17", "#7a4526")}linear-gradient(135deg, #d39a6c, #a2693f)` },
  { id: "axanthic", named: "an axanthic", label: "Axanthic", genes: { Ax: "ax/ax" }, swatch: "linear-gradient(135deg, #8a8c99, #3c3d47)" },
  { id: "mac", named: "a MAC", label: "MAC", genes: { M: "m/m", Ax: "ax/ax", Cu: "cu/cu" }, swatch: "linear-gradient(135deg, #d2bac6, #9a8494)" },
  { id: "gfp-lucy", named: "a GFP Lucy", label: "GFP Lucy", genes: { D: "d/d", GFP: "GFP/gfp" }, freckles: 0.2, blue: true, swatch: "linear-gradient(135deg, #fff0f0 10%, #b4f3c4 60%, #4fe07c)" },
];

const query = new URLSearchParams(location.search);
const state = {
  genotype: referenceGenotype(),
  preset: "wild",
  freckles: 0.4,
  seed: Number(query.get("seed")) || 7,
  line: "unspecified",
  t: 0,
  view: "side",
  playing: true,
  blue: false,
  layers: { [MELANOPHORE]: true, [XANTHOPHORE]: true, [IRIDOPHORE]: true },
};

const $ = id => document.getElementById(id);
const music = createMusic($("sound"));
const make = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};
const smooth = x => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };

// ---------------------------------------------------------------- scene

const stage = $("stage");
const renderer = new THREE.WebGLRenderer({ canvas: $("view"), antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.minDistance = 1.2;
controls.maxDistance = 18;
const VIEWS = {
  side: { from: [-0.3, 0.33, 0.9], target: [0, -0.32, 0], fit: 1 },
  top: { from: [0, 0.96, 0.28], target: [0, 0, 0.25], fit: 1.02 },
  close: { from: [-0.3, 0.46, 0.84], target: [-0.75, 0.16, 0.3], distance: 2.7 },
  gills: { from: [-0.42, 0.5, 0.76], target: [-1.3, 0.45, 0.6], distance: 3.1 },
};
const UPRIGHT = new THREE.Vector3(0, 1, 0);
let userMovedCamera = false;
let swaying = !query.has("still");
let swayFrom = new THREE.Vector3();
let glide = null;
controls.addEventListener("start", () => {
  userMovedCamera = true;
  swaying = false;
  glide = null;
  markView("");
});

const light = {
  uKey: { value: new THREE.Vector3(-0.45, 0.72, 0.53).normalize() },
  uBlue: { value: 0 },
  uGfp: { value: 0 },
  uTime: { value: 0 },
};

const TISSUE_VERTEX = `
  attribute vec2 surface;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec2 vSurface;
  void main() {
    vSurface = surface;
    vec4 seen = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-seen.xyz);
    gl_Position = projectionMatrix * seen;
  }`;

const TISSUE_LIGHT = `
  uniform vec3 uKey;
  uniform float uBlue;
  uniform float uGfp;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec2 vSurface;
  vec3 lit(vec3 base) {
    vec3 n = normalize(vNormal);
    #ifdef THIN
    if (!gl_FrontFacing) n = -n;
    #endif
    float wrap = dot(n, uKey) * 0.5 + 0.5;
    float rim = pow(1.0 - max(dot(n, vView), 0.0), 2.6);
    vec3 day = base * (0.34 + 0.78 * wrap * wrap) + vec3(0.5, 0.82, 0.92) * rim * 0.34
      + vec3(0.3, 0.09, 0.07) * (1.0 - wrap) * 0.22;
    vec3 night = base * vec3(0.07, 0.11, 0.42) * (0.45 + 0.6 * wrap) + vec3(0.1, 0.2, 0.7) * rim * 0.45;
    vec3 glow = vec3(0.1, 0.82, 0.3) * (0.16 + 0.8 * wrap * wrap) + vec3(0.35, 1.0, 0.55) * rim * 0.4;
    return mix(day, mix(night, night * 0.25 + glow, uGfp), uBlue);
  }`;

const SKIN_NOISE = `
  float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float valueNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float cloud(vec2 p) {
    float sum = 0.0, gain = 0.5;
    for (int i = 0; i < 4; i++) { sum += gain * valueNoise(p); p = p * 2.03 + 17.1; gain *= 0.5; }
    return sum;
  }`;

// Soft color on the skin under the moving cells. Pigment stays inside cells: the color stands
// for the many more pigment cells a real embryo has than are drawn one by one.
const pigmentCanvas = document.createElement("canvas");
pigmentCanvas.width = 512;
pigmentCanvas.height = 256;
const pigmentContext = pigmentCanvas.getContext("2d");
const pigmentMap = new THREE.CanvasTexture(pigmentCanvas);
pigmentMap.minFilter = THREE.LinearFilter;
pigmentMap.magFilter = THREE.LinearFilter;
pigmentMap.generateMipmaps = false;
const pigmentStamps = ["255,0,0", "0,255,0"].map(rgb => {
  const stamp = document.createElement("canvas");
  stamp.width = stamp.height = 64;
  const context = stamp.getContext("2d");
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, `rgba(${rgb},0.95)`);
  gradient.addColorStop(0.45, `rgba(${rgb},0.55)`);
  gradient.addColorStop(1, `rgba(${rgb},0)`);
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  return stamp;
});
const skinUniforms = {
  ...light,
  uPigment: { value: pigmentMap },
  uDarkTint: { value: new THREE.Vector3() },
  uYellowTint: { value: new THREE.Vector3() },
};

const bodyMaterial = new THREE.ShaderMaterial({
  uniforms: skinUniforms,
  side: THREE.DoubleSide,
  vertexShader: TISSUE_VERTEX,
  fragmentShader: `${TISSUE_LIGHT}${SKIN_NOISE}
  uniform float uTime;
  uniform sampler2D uPigment;
  uniform vec3 uDarkTint;
  uniform vec3 uYellowTint;
  void main() {
    float s = vSurface.x;
    float around = abs(vSurface.y);
    vec2 skin = vec2(s * 6.0, vSurface.y * 0.55);
    vec3 base = vec3(0.95, 0.875, 0.82) * (0.955 + 0.09 * cloud(skin * 13.0));
    // Yolk seen through the belly, with blood vessels running over it.
    float yolk = smoothstep(1.45, 2.3, around) * smoothstep(0.17, 0.27, s) * (1.0 - smoothstep(0.5, 0.62, s));
    base = mix(base, vec3(0.985, 0.88, 0.58) * (0.94 + 0.12 * cloud(skin * 5.0)), yolk);
    float beat = pow(max(sin(uTime * 7.5), 0.0), 5.0);
    vec2 bend = skin + 0.35 * vec2(cloud(skin * 1.3 + 3.1), cloud(skin * 1.3 + 9.7));
    float trunk = 1.0 - abs(2.0 * cloud(bend * 1.25) - 1.0);
    float twig = 1.0 - abs(2.0 * cloud(bend * 3.4 + 21.0) - 1.0);
    float vessel = smoothstep(0.9, 0.985, trunk) + 0.55 * smoothstep(0.93, 0.99, twig);
    float bloodArea = max(yolk, 0.3 * smoothstep(1.0, 1.5, around) * smoothstep(0.16, 0.24, s) * (1.0 - smoothstep(0.55, 0.8, s)));
    base = mix(base, vec3(0.8, 0.2, 0.2), clamp(vessel, 0.0, 1.0) * bloodArea * (0.515 + 0.09 * beat));
    // The heart, low behind the head.
    vec2 toHeart = vec2((s - 0.205) * 9.0, around - 2.72);
    base = mix(base, vec3(0.86, 0.16, 0.2), exp(-dot(toHeart, toHeart) * 9.0) * (0.5 + 0.3 * beat));
    // Muscle blocks along the flank.
    float flank = smoothstep(0.3, 0.55, around) * (1.0 - smoothstep(1.2, 1.7, around))
      * smoothstep(0.2, 0.26, s) * (1.0 - smoothstep(0.9, 0.98, s));
    float seam = abs(fract(s * 46.0 + 0.9 * abs(around - 0.85)) - 0.5) * 2.0;
    base *= 1.0 - flank * (0.11 * pow(seam, 7.0) - 0.025 * (1.0 - seam));
    float mouth = (1.0 - smoothstep(0.0, 0.035, abs(around - (1.72 + 2.6 * s)))) * (1.0 - smoothstep(0.05, 0.085, s));
    base *= 1.0 - 0.3 * mouth;
    vec2 coverage = texture2D(uPigment, vec2(s, 0.5 - vSurface.y / 6.2831853)).rg;
    float mottling = 0.8 + 0.35 * cloud(skin * 12.0);
    base = mix(base, uYellowTint, min(0.85, coverage.g * mottling));
    vec3 darkSkin = uDarkTint * (0.65 + 0.75 * cloud(skin * 19.0));
    base = mix(base, darkSkin, min(0.97, coverage.r * mottling * 1.15));
    gl_FragColor = vec4(lit(base), 1.0);
  }`,
});

/** Drawn over everything: the wet shine of the skin and moving light from the water surface. */
const coatMaterial = new THREE.ShaderMaterial({
  uniforms: light,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexShader: `
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vWorld;
  varying float vUp;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vec4 seen = viewMatrix * world;
    vWorld = world.xyz;
    vUp = normalize(mat3(modelMatrix) * normal).y;
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-seen.xyz);
    gl_Position = projectionMatrix * seen;
  }`,
  fragmentShader: `
  uniform vec3 uKey;
  uniform float uBlue;
  uniform float uTime;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vWorld;
  varying float vUp;
  float ripple(vec2 uv, float time) {
    vec2 p = mod(uv * 6.28318, 6.28318) - 250.0;
    vec2 i = p;
    float c = 1.0;
    for (int n = 0; n < 4; n++) {
      float t = time * (1.0 - 3.5 / float(n + 1));
      i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
      c += 1.0 / length(vec2(p.x / (sin(i.x + t) / 0.005), p.y / (cos(i.y + t) / 0.005)));
    }
    c = 1.17 - pow(c / 4.0, 1.4);
    return pow(abs(c), 8.0);
  }
  void main() {
    vec3 n = normalize(vNormal);
    float glance = max(dot(n, normalize(uKey + vView)), 0.0);
    float shine = pow(glance, 110.0) * 0.75 + pow(glance, 14.0) * 0.07;
    float rim = pow(1.0 - max(dot(n, vView), 0.0), 3.2) * 0.2;
    float dapple = ripple(vWorld.xz * 0.3, uTime * 0.45) * smoothstep(0.05, 0.85, vUp) * 0.2;
    vec3 color = vec3(1.0, 0.98, 0.94) * shine + vec3(0.5, 0.85, 0.95) * rim + vec3(0.8, 0.96, 1.0) * dapple;
    gl_FragColor = vec4(mix(color, color * vec3(0.2, 0.3, 0.7), uBlue), 1.0);
  }`,
});

function buildBody() {
  const rings = 240;
  const around = 64;
  const total = (rings + 1) * (around + 1);
  const position = new Float32Array(total * 3);
  const normal = new Float32Array(total * 3);
  const surface = new Float32Array(total * 2);
  const index = [];
  const here = [0, 0, 0], ahead = [0, 0, 0], behind = [0, 0, 0], left = [0, 0, 0], right = [0, 0, 0], out = [0, 0, 0];
  const step = 2e-3;
  for (let i = 0; i <= rings; i++) {
    const s = (i / rings) ** 1.8;
    for (let j = 0; j <= around; j++) {
      const phi = -Math.PI + (j / around) * 2 * Math.PI;
      const k = i * (around + 1) + j;
      bodyFrame(s, phi, here, out);
      bodyPoint(s + step, phi, ahead);
      bodyPoint(s - step, phi, behind);
      bodyPoint(s, phi + step, left);
      bodyPoint(s, phi - step, right);
      const ax = ahead[0] - behind[0], ay = ahead[1] - behind[1], az = ahead[2] - behind[2];
      const bx = left[0] - right[0], by = left[1] - right[1], bz = left[2] - right[2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      const length = Math.hypot(nx, ny, nz);
      if (s < 0.002 || length < 1e-9) { nx = -1; ny = 0; nz = 0; } else {
        const flip = nx * out[0] + ny * out[1] + nz * out[2] < 0 ? -1 : 1;
        nx *= flip / length; ny *= flip / length; nz *= flip / length;
      }
      position.set(here, k * 3);
      normal.set([nx, ny, nz], k * 3);
      surface.set([s, phi], k * 2);
      if (i < rings && j < around) index.push(k, k + around + 1, k + 1, k + 1, k + around + 1, k + around + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute("surface", new THREE.BufferAttribute(surface, 2));
  geometry.setIndex(index);
  return new THREE.Mesh(geometry, bodyMaterial);
}

const finMaterial = new THREE.ShaderMaterial({
  uniforms: skinUniforms,
  defines: { THIN: 1 },
  side: THREE.DoubleSide,
  transparent: true,
  depthWrite: false,
  vertexShader: TISSUE_VERTEX,
  fragmentShader: `${TISSUE_LIGHT}
  uniform sampler2D uPigment;
  uniform vec3 uDarkTint;
  uniform vec3 uYellowTint;
  void main() {
    float facing = abs(dot(normalize(vNormal), vView));
    float rays = 0.9 + 0.1 * smoothstep(0.35, 0.5, abs(fract(vSurface.x * 90.0) - 0.5));
    float distance = abs(vSurface.y);
    vec2 coverage = texture2D(uPigment, vec2(vSurface.x, vSurface.y < 0.0 ? 0.0 : 0.5)).rg;
    coverage *= 1.0 - smoothstep(0.0, 1.0, distance);
    vec3 base = mix(vec3(0.9, 0.9, 0.86) * rays, uYellowTint, coverage.g * 0.55);
    base = mix(base, uDarkTint, coverage.r * 0.9);
    float alpha = mix(0.6, 0.28, facing) * (1.0 - 0.35 * distance) * (1.0 - smoothstep(0.78, 1.0, distance));
    gl_FragColor = vec4(lit(base), min(0.88, alpha + coverage.r * 0.35));
  }`,
});

function buildFin(top) {
  const from = top ? 0.24 : 0.56;
  const rows = 140, columns = 6;
  const position = [], normal = [], surface = [], index = [];
  const point = [0, 0, 0];
  for (let i = 0; i <= rows; i++) {
    const s = from + (1 - from) * (i / rows);
    for (let j = 0; j <= columns; j++) {
      finPoint(s, j / columns, top, point);
      position.push(...point);
      normal.push(0, 0, 1);
      surface.push(s, (top ? 1 : -1) * j / columns);
      const k = i * (columns + 1) + j;
      if (i < rows && j < columns) index.push(k, k + columns + 1, k + 1, k + 1, k + columns + 1, k + columns + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute("surface", new THREE.Float32BufferAttribute(surface, 2));
  geometry.setIndex(index);
  const mesh = new THREE.Mesh(geometry, finMaterial);
  mesh.renderOrder = 1;
  return mesh;
}

/** The neural crest, drawn as a faint glowing line while cells are still on it. */
function buildCrest() {
  const points = [];
  const point = [0, 0, 0];
  for (let i = 0; i <= 80; i++) {
    bodyPoint(0.03 + 0.95 * (i / 80), 0, point);
    points.push(new THREE.Vector3(point[0], point[1] + 0.012, 0));
  }
  const geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 240, 0.02, 6);
  const material = new THREE.MeshBasicMaterial({
    color: 0xe4f4ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 2;
  return mesh;
}

const eyeUniforms = {
  ...light,
  uOcular: { value: 0 },
  uOcularTint: { value: new THREE.Vector3(0.03, 0.03, 0.04) },
  uIris: { value: 0 },
};
const eyeMaterial = new THREE.ShaderMaterial({
  uniforms: eyeUniforms,
  vertexShader: `
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vOut;
  void main() {
    vOut = normalize(position);
    vec4 seen = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-seen.xyz);
    gl_Position = projectionMatrix * seen;
  }`,
  fragmentShader: `
  uniform vec3 uKey;
  uniform float uBlue;
  uniform float uGfp;
  uniform float uOcular;
  uniform vec3 uOcularTint;
  uniform float uIris;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vOut;
  float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  void main() {
    vec3 n = normalize(vNormal);
    float off = acos(clamp(vOut.z, -1.0, 1.0));
    float pupil = 1.0 - smoothstep(0.34, 0.4, off);
    float band = smoothstep(0.4, 0.45, off) * (1.0 - smoothstep(0.86, 0.98, off));
    vec3 ball = mix(vec3(0.93, 0.78, 0.78), uOcularTint, uOcular);
    vec3 through = mix(vec3(0.62, 0.3, 0.34), vec3(0.01, 0.01, 0.02), uOcular);
    vec3 color = mix(ball, through, pupil);
    float turn = atan(vOut.y, vOut.x);
    float fleck = step(1.0 - 0.62 * uIris, hash(floor(turn * 3.2) + floor(off * 14.0) * 37.0));
    vec3 halfway = normalize(uKey + vView);
    float shine = pow(max(dot(n, halfway), 0.0), 10.0);
    color = mix(color, vec3(0.92, 0.76, 0.4) * (0.7 + 0.9 * shine), band * fleck);
    float wrap = dot(n, uKey) * 0.5 + 0.5;
    color *= 0.5 + 0.6 * wrap;
    color += vec3(1.0) * pow(max(dot(n, halfway), 0.0), 70.0) * 0.9;
    vec3 night = color * vec3(0.1, 0.14, 0.5) + vec3(0.1, 0.9, 0.3) * uGfp * 0.5;
    gl_FragColor = vec4(mix(color, night, uBlue), 1.0);
  }`,
});

const gillShared = {
  ...light, uFlush: { value: 0 }, uSprout: { value: 0 }, uShade: { value: 0 }, uShadeTint: { value: new THREE.Vector3() },
};

/** How far a point at height y up a gill stalk drifts sideways; the gills and the cells on them share it. */
const GILL_SWAY = `
  uniform float uTime;
  vec2 gillSway(float y, float phase) {
    return y * y * vec2(0.07 * sin(uTime * 1.5 + y * 2.6 + phase), 0.09 * cos(uTime * 1.15 + y * 2.1 + phase * 1.7));
  }`;

/** The real model's gills: a stalk with feathery filaments that sway and flush with blood. */
function gillMaterial(phase) {
  return new THREE.ShaderMaterial({
    uniforms: { ...gillShared, uPhase: { value: phase } },
    defines: { THIN: 1 },
    side: THREE.DoubleSide,
    vertexShader: `
    attribute float fringe;${GILL_SWAY}
    uniform float uSprout;
    uniform float uPhase;
    varying vec3 vNormal;
    varying vec3 vView;
    varying vec2 vSurface;
    varying float vFringe;
    varying float vHeight;
    void main() {
      vec3 p = position;
      vHeight = position.y;
      p.xz *= mix(1.0, 0.12 + 0.88 * uSprout, step(0.001, fringe));
      p.xz += gillSway(p.y, uPhase);
      p.xz += fringe * 0.035 * vec2(sin(uTime * 3.1 + p.y * 13.0 + uPhase), cos(uTime * 2.6 + p.y * 11.0 + uPhase));
      vFringe = fringe;
      vSurface = vec2(0.0);
      vec4 seen = modelViewMatrix * vec4(p, 1.0);
      vNormal = normalize(normalMatrix * normal);
      vView = normalize(-seen.xyz);
      gl_Position = projectionMatrix * seen;
    }`,
    fragmentShader: `${TISSUE_LIGHT}
    uniform float uFlush;
    uniform float uShade;
    uniform vec3 uShadeTint;
    varying float vFringe;
    varying float vHeight;
    void main() {
      // The stalk leaves the head as plain skin and turns pinker toward its tip.
      vec3 pale = vec3(0.95, 0.875, 0.82);
      vec3 stalk = mix(pale, vec3(1.0, 0.74, 0.73), uFlush * (0.15 + 0.85 * smoothstep(0.0, 0.8, vHeight)));
      vec3 feather = mix(pale, mix(vec3(0.9, 0.24, 0.32), vec3(1.0, 0.52, 0.52), vFringe * 0.7), uFlush);
      // Pigment in the skin of the filaments dulls the red of the blood under it.
      stalk = mix(stalk, uShadeTint, uShade * 0.82);
      feather *= mix(vec3(1.0), uShadeTint * 2.2 + 0.25, uShade * 0.72);
      vec3 n = normalize(vNormal);
      if (!gl_FrontFacing) n = -n;
      float wet = pow(max(dot(n, normalize(uKey + vView)), 0.0), 60.0) * mix(0.38, 0.1, uBlue);
      gl_FragColor = vec4(lit(mix(stalk, feather, step(0.001, vFringe))) + wet, 1.0);
    }`,
  });
}

function unpack(text, Type) {
  return new Type(Uint8Array.from(atob(text), letter => letter.charCodeAt(0)).buffer);
}

const gillGeometries = GILL_PARTS.map(part => {
  const packed = unpack(part.positions, Int16Array);
  const position = new Float32Array(packed.length);
  for (let i = 0; i < packed.length; i++) position[i] = (packed[i] / 32767) * GILL_RANGE;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("fringe", new THREE.BufferAttribute(Float32Array.from(unpack(part.fringe, Uint8Array), v => v / 255), 1));
  geometry.setIndex(new THREE.BufferAttribute(unpack(part.indices, Uint16Array), 1));
  geometry.computeVertexNormals();
  return geometry;
});

/** Center line and radius of a stalk at fraction s of the way up it, in the gill's own frame. */
function stalkAt(order, s, out) {
  const rings = GILL_PARTS[order].stalk;
  const y = s * rings[rings.length - 1][0];
  let i = 1;
  while (i < rings.length - 1 && rings[i][0] < y) i++;
  const a = rings[i - 1], b = rings[i];
  const k = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0])));
  out.y = y;
  out.x = a[1] + (b[1] - a[1]) * k;
  out.z = a[2] + (b[2] - a[2]) * k;
  out.r = a[3] + (b[3] - a[3]) * k;
  return out;
}

const embryo = new THREE.Group();
scene.add(embryo);
{
  const body = buildBody();
  const coat = new THREE.Mesh(body.geometry, coatMaterial);
  coat.renderOrder = 5;
  embryo.add(body, buildFin(true), buildFin(false), coat);
}
const crest = buildCrest();
embryo.add(crest);

const GILL_LENGTH = 0.92;
const gills = [];
{
  const point = [0, 0, 0], out = [0, 0, 0];
  const eyeGeometry = new THREE.SphereGeometry(EYE_SPOT.radius, 40, 28);
  for (const side of [1, -1]) {
    bodyFrame(EYE_SPOT.s, EYE_SPOT.phi * side, point, out);
    const eye = new THREE.Mesh(eyeGeometry, eyeMaterial);
    const outward = new THREE.Vector3(...out);
    eye.position.set(...point).addScaledVector(outward, -EYE_SPOT.radius * 0.5);
    eye.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), outward);
    embryo.add(eye);
    GILL_SPOTS.forEach((spot, order) => {
      const part = GILL_PARTS[order];
      bodyFrame(spot.s, spot.phi * side, point, out);
      // Start from the pose the gills have on the model, swept back the way a hatchling
      // carries them. The far side is the mirror image.
      const axis = new THREE.Vector3(part.axis[0] + 0.6, part.axis[1] - 0.1, part.axis[2] * side).normalize();
      const hang = new THREE.Vector3(part.hang[0], part.hang[1], part.hang[2] * side);
      hang.addScaledVector(axis, -hang.dot(axis)).normalize();
      const third = new THREE.Vector3().crossVectors(hang, axis).multiplyScalar(side);
      const phase = order * 1.9 + (side > 0 ? 0 : 0.8);
      const gill = new THREE.Mesh(gillGeometries[order], gillMaterial(phase));
      gill.matrixAutoUpdate = false;
      gill.frustumCulled = false;
      gill.userData = {
        origin: new THREE.Vector3(...point).addScaledVector(new THREE.Vector3(...out), -0.1),
        hang, axis, third, phase, length: GILL_LENGTH * part.length, size: 0,
      };
      embryo.add(gill);
      gills.push(gill);
    });
  }
}

/** Soft specks drifting in the water, in three depths of focus. */
const motes = [];
{
  const dot = document.createElement("canvas");
  dot.width = dot.height = 64;
  const pen = dot.getContext("2d");
  const glow = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, "rgba(255,255,255,1)");
  glow.addColorStop(0.35, "rgba(255,255,255,.5)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  pen.fillStyle = glow;
  pen.fillRect(0, 0, 64, 64);
  const sprite = new THREE.CanvasTexture(dot);
  for (const [count, size, opacity, depth] of [[420, 0.04, 0.5, 0], [70, 0.17, 0.18, -2], [26, 0.62, 0.07, -3.5]]) {
    const spots = new Float32Array(count * 3);
    for (let i = 0; i < spots.length; i += 3) {
      spots[i] = (Math.random() - 0.5) * 18;
      spots[i + 1] = (Math.random() - 0.5) * 9;
      spots[i + 2] = (Math.random() - 0.5) * 9 + depth;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(spots, 3));
    const specks = new THREE.Points(geometry, new THREE.PointsMaterial({
      map: sprite, color: 0xcdeeee, size, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    specks.userData.speed = 0.006 + size * 0.02;
    scene.add(specks);
    motes.push(specks);
  }
}

// ---------------------------------------------------------------- cells

const cellSheet = new THREE.TextureLoader().load(CELL_SHEET, () => { dirty = true; });
cellSheet.anisotropy = 4;
const cellUniforms = { ...light, uSheet: { value: cellSheet } };

/**
 * Each cell is a card on the skin showing one tile of the sprite sheet.
 * On a gill stalk the card bends around the stalk and sways with the gill.
 */
const CELL_VERTEX = `
  attribute vec3 aTint;
  attribute vec4 aLook;
  attribute vec4 aGillX;
  attribute vec4 aGillZ;
  attribute float aRound;
  attribute float aOpen;${GILL_SWAY}
  varying vec2 vSheet;
  varying float vOpen;
  varying vec3 vTint;
  varying vec4 vLook;
  varying vec3 vNormal;
  varying vec3 vAcross;
  varying vec3 vAlong;
  varying vec3 vView;
  vec3 swing(vec3 v, vec3 axis, float angle) {
    return v * cos(angle) + cross(axis, v) * sin(angle) + axis * dot(axis, v) * (1.0 - cos(angle));
  }
  void main() {
    vTint = aTint;
    vLook = aLook;
    vOpen = aOpen;
    float pick = fract(aLook.w * 7.31);
    float tile = aLook.z < 0.5 ? floor(pick * 8.0) : aLook.z < 1.5 ? 8.0 + floor(pick * 4.0) : 12.0 + floor(pick * 4.0);
    vSheet = vec2((mod(tile, 4.0) + uv.x) / 4.0, 1.0 - (floor(tile / 4.0) + 1.0 - uv.y) / 4.0);
    vec3 across = instanceMatrix[0].xyz, along = instanceMatrix[1].xyz, facing = instanceMatrix[2].xyz;
    vec4 placed = instanceMatrix * vec4(position, 1.0);
    if (aRound > 0.0) {
      vec3 center = instanceMatrix[3].xyz;
      vec3 axis = normalize(cross(aGillZ.xyz, aGillX.xyz));
      vec3 outward = normalize(facing);
      vec3 offset = placed.xyz - center;
      float angle = dot(offset, cross(axis, outward)) / aRound;
      placed.xyz = center + axis * dot(offset, axis) + (swing(outward, axis, angle) - outward) * aRound;
      across = swing(across, axis, angle);
      along = swing(along, axis, angle);
      facing = swing(facing, axis, angle);
      vec2 drift = gillSway(aGillX.w, aGillZ.w);
      placed.xyz += aGillX.xyz * drift.x + aGillZ.xyz * drift.y;
    }
    vec4 seen = modelViewMatrix * placed;
    vNormal = normalize(normalMatrix * facing);
    vAcross = normalize(normalMatrix * across);
    vAlong = normalize(normalMatrix * along);
    vView = normalize(-seen.xyz);
    gl_Position = projectionMatrix * seen;
  }`;

const pigmentMaterial = new THREE.ShaderMaterial({
  uniforms: cellUniforms,
  side: THREE.DoubleSide,
  transparent: true,
  depthWrite: false,
  vertexShader: CELL_VERTEX,
  fragmentShader: `
  uniform sampler2D uSheet;
  uniform vec3 uKey;
  uniform float uBlue;
  varying vec2 vSheet;
  varying vec3 vTint;
  varying vec4 vLook;
  varying vec3 vNormal;
  varying float vOpen;
  void main() {
    vec3 cell = texture2D(uSheet, vSheet).rgb;
    float fill = vLook.y;
    // Pigment spreads from the middle of the cell out along its arms.
    float pigment = cell.r * (1.0 - smoothstep(fill * 1.2 - 0.16, fill * 1.2, cell.g)) * step(0.004, fill);
    float shade = 0.66 + 0.46 * (dot(normalize(vNormal), uKey) * 0.5 + 0.5);
    // A cell with no pigment is clear. So that it can be seen it is drawn like a glass bead on the
    // skin: its edge catches the light on one side and leaves a soft shadow on the other. No color.
    float rim = cell.r * (1.0 - cell.r) * 4.0;
    vec2 inward = vec2(dFdx(cell.r), dFdy(cell.r));
    float away = dot(inward, normalize(uKey.xy)) / (length(inward) + 1e-5);
    float glint = rim * smoothstep(0.1, 0.9, -away);
    float shadow = rim * smoothstep(-0.4, 0.9, away);
    vec3 clear = (vec3(1.0) * glint + vec3(0.36, 0.3, 0.27) * shadow) / (glint + shadow + 1e-4);
    // Cells still crowded on the crest are drawn fainter, so a pile of them stays a haze of glass.
    float glass = (0.6 * glint + 0.36 * shadow + 0.03 * cell.r) * mix(0.5, 1.0, vOpen);
    vec3 color = mix(clear, vTint * (0.82 + 0.36 * cell.b) * shade, smoothstep(0.0, 0.5, fill));
    color = mix(color, color * vec3(0.12, 0.16, 0.5), uBlue);
    float alone = step(0.625, fract(vLook.z + 0.5));
    float alpha = max(glass * (1.0 - fill), pigment * mix(0.63, 0.96, alone)) * vLook.x;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(color, alpha);
  }`,
});

const shinyMaterial = new THREE.ShaderMaterial({
  uniforms: cellUniforms,
  side: THREE.DoubleSide,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexShader: CELL_VERTEX,
  fragmentShader: `
  uniform sampler2D uSheet;
  uniform vec3 uKey;
  uniform float uBlue;
  uniform float uTime;
  varying vec2 vSheet;
  varying vec3 vTint;
  varying vec4 vLook;
  varying vec3 vNormal;
  varying vec3 vAcross;
  varying vec3 vAlong;
  varying vec3 vView;
  void main() {
    vec3 cell = texture2D(uSheet, vSheet).rgb;
    // The sheet draws the cell body faintly and its crystal plates at full strength.
    float plate = smoothstep(0.3, 0.8, cell.r);
    // Every plate leans its own way, so plates flash one by one as the view turns.
    vec2 lean = (cell.gb - 0.5) * 1.5;
    vec3 n = normalize(normalize(vNormal) + vAcross * lean.x + vAlong * lean.y);
    float glance = max(dot(n, normalize(uKey + normalize(vView))), 0.0);
    float twinkle = 0.8 + 0.2 * sin(uTime * 2.2 + vLook.w * 60.0 + cell.g * 23.0);
    vec3 hue = mix(vTint, vec3(0.75, 0.95, 1.0), cell.b * 0.45);
    float glow = mix(0.3 * pow(glance, 5.0), (0.1 + 3.2 * pow(glance, 26.0)) * twinkle, plate);
    // Alpha must stay zero off the cell: the picture is see-through there, and light is only ever added.
    gl_FragColor = vec4(hue * glow * mix(1.0, 0.3, uBlue), cell.r * vLook.x);
  }`,
});

let plan = null;
let captions = [];
let story = { beats: [], pace: [] };
let cellMeshes = [];
let pigmentKey = "";
const pigmentNow = {};
function updatePigmentMap() {
  const key = `${Math.round(state.t * 160)}:${state.layers[MELANOPHORE]}:${state.layers[XANTHOPHORE]}`;
  if (key === pigmentKey) return;
  pigmentKey = key;
  const { width, height } = pigmentCanvas;
  const ctx = pigmentContext;
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = "lighter";
  const evenDark = plan.look.darkPattern === "more-uniform";
  for (const cell of plan.cells) {
    if (cell.where !== "body" || cell.type === IRIDOPHORE || !state.layers[cell.type]) continue;
    cellState(cell, state.t, pigmentNow);
    const strength = pigmentNow.alpha * pigmentNow.fill;
    if (strength < 0.01) continue;
    const dark = cell.type === MELANOPHORE;
    // A freckle is one cell on its own, so it tints only the skin right under it.
    const spread = cell.straggler ? 0.4 : dark && evenDark ? 1.5 : 1;
    const radius = cell.size * (0.7 + 0.75 * pigmentNow.fill) * spread;
    const rx = radius / BODY_LENGTH * width;
    const ry = radius / Math.max(0.22, girth(pigmentNow.s) * 0.5) * height / (2 * Math.PI);
    const x = pigmentNow.s * width;
    const y = (0.5 + pigmentNow.v * cell.side / (2 * Math.PI)) * height;
    ctx.globalAlpha = strength * (dark ? 0.85 : 0.65);
    const stamp = pigmentStamps[cell.type];
    ctx.drawImage(stamp, x - rx, y - ry, rx * 2, ry * 2);
    if (y < ry) ctx.drawImage(stamp, x - rx, y - ry + height, rx * 2, ry * 2);
    if (y + ry > height) ctx.drawImage(stamp, x - rx, y - ry - height, rx * 2, ry * 2);
  }
  pigmentMap.needsUpdate = true;
}
let dirty = true;

function instanced(cells, material, order) {
  // Split into a few strips so a card can bend around a gill stalk.
  const geometry = new THREE.PlaneGeometry(1, 1, 4, 4);
  const room = Math.max(1, cells.length);
  const tint = new Float32Array(room * 3);
  cells.forEach((cell, i) => tint.set(cell.tint, i * 3));
  geometry.setAttribute("aTint", new THREE.InstancedBufferAttribute(tint, 3));
  geometry.setAttribute("aLook", new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4));
  // Gill cells only. aGillX and aGillZ: the gill's two sideways directions at its current size,
  // with the cell's height up the stalk and the gill's sway phase. aRound: the stalk's radius there.
  geometry.setAttribute("aGillX", new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4));
  geometry.setAttribute("aGillZ", new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4));
  geometry.setAttribute("aRound", new THREE.InstancedBufferAttribute(new Float32Array(room), 1));
  geometry.setAttribute("aOpen", new THREE.InstancedBufferAttribute(new Float32Array(room), 1));
  const mesh = new THREE.InstancedMesh(geometry, material, room);
  mesh.count = cells.length;
  mesh.visible = cells.length > 0;
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  mesh.userData.cells = cells;
  return mesh;
}

const cellPoint = [0, 0, 0], cellOut = [0, 0, 0], cellNow = {}, stalkNow = {};

function placeCells(mesh, t) {
  const cells = mesh.userData.cells;
  const matrix = mesh.instanceMatrix.array;
  const { aLook, aGillX, aGillZ, aRound, aOpen } = mesh.geometry.attributes;
  const look = aLook.array;
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    cellState(cell, t, cellNow);
    const alpha = state.layers[cell.type] ? cellNow.alpha : 0;
    const at = i * 16;
    look[i * 4] = alpha;
    look[i * 4 + 1] = cellNow.fill;
    // The quarter marks a freckle, which is drawn at full strength because no tinted skin backs it.
    look[i * 4 + 2] = cell.type + (cell.straggler ? 0.25 : 0);
    look[i * 4 + 3] = cell.seed;
    aRound.array[i] = 0;
    aOpen.array[i] = cellNow.open;
    if (alpha < 0.004) { matrix.fill(0, at, at + 15); matrix[at + 15] = 1; continue; }
    const s = Math.min(0.998, Math.max(0.002, cellNow.s));
    let nx = 0, ny = 0, nz = cell.side;
    // Compact on the crest, full size once it has spread out.
    let span = cell.size * (cell.type === IRIDOPHORE ? 1.8 : cell.type === XANTHOPHORE ? 1.35 : 1.5)
      * (0.5 + 0.5 * cellNow.open);
    let lift = cell.type === IRIDOPHORE ? 0.012 : 0.008;
    if (cell.where === "gill") {
      const { origin, hang, axis, third, phase, length, size } = gills[(cell.side > 0 ? 0 : 3) + cell.gill].userData;
      stalkAt(cell.gill, s, stalkNow);
      const aroundX = Math.cos(cellNow.v), aroundZ = Math.sin(cellNow.v);
      nx = hang.x * aroundX + third.x * aroundZ;
      ny = hang.y * aroundX + third.y * aroundZ;
      nz = hang.z * aroundX + third.z * aroundZ;
      const reach = (stalkNow.r + 0.004) * size;
      cellPoint[0] = origin.x + (hang.x * stalkNow.x + axis.x * stalkNow.y + third.x * stalkNow.z) * size + nx * reach;
      cellPoint[1] = origin.y + (hang.y * stalkNow.x + axis.y * stalkNow.y + third.y * stalkNow.z) * size + ny * reach;
      cellPoint[2] = origin.z + (hang.z * stalkNow.x + axis.z * stalkNow.y + third.z * stalkNow.z) * size + nz * reach;
      // Cells keep pace with the gill as it grows, and never wrap all the way around it.
      lift *= size / length;
      aRound.array[i] = reach + lift;
      span = Math.min(span * (0.3 + 0.7 * size / length), 4.4 * (reach + lift));
      aGillX.array.set([hang.x * size, hang.y * size, hang.z * size, stalkNow.y], i * 4);
      aGillZ.array.set([third.x * size, third.y * size, third.z * size, phase], i * 4);
    } else if (cell.where === "fin") {
      finPoint(s, cellNow.v, true, cellPoint);
      cellPoint[2] = cell.side * 0.005;
    } else {
      bodyFrame(s, cellNow.v * cell.side, cellPoint, cellOut);
      [nx, ny, nz] = cellOut;
    }
    let tx = 1 - nx * nx, ty = -nx * ny, tz = -nx * nz;
    let length = Math.hypot(tx, ty, tz);
    if (length < 1e-3) { tx = 0; ty = 1; tz = 0; length = 1; }
    tx /= length; ty /= length; tz /= length;
    const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx;
    const spin = cell.seed * 6.2832;
    const cos = Math.cos(spin) * span, sin = Math.sin(spin) * span;
    matrix[at] = tx * cos + bx * sin; matrix[at + 1] = ty * cos + by * sin; matrix[at + 2] = tz * cos + bz * sin; matrix[at + 3] = 0;
    matrix[at + 4] = bx * cos - tx * sin; matrix[at + 5] = by * cos - ty * sin; matrix[at + 6] = bz * cos - tz * sin; matrix[at + 7] = 0;
    matrix[at + 8] = nx * span; matrix[at + 9] = ny * span; matrix[at + 10] = nz * span; matrix[at + 11] = 0;
    matrix[at + 12] = cellPoint[0] + nx * lift; matrix[at + 13] = cellPoint[1] + ny * lift; matrix[at + 14] = cellPoint[2] + nz * lift; matrix[at + 15] = 1;
  }
  mesh.instanceMatrix.needsUpdate = true;
  for (const attribute of [aLook, aGillX, aGillZ, aRound, aOpen]) attribute.needsUpdate = true;
}

function rebuild() {
  plan = buildPlan(state.genotype, { seed: state.seed, freckles: state.freckles, axanthicLine: state.line });
  pigmentKey = "";
  skinUniforms.uDarkTint.value.set(...plan.tints.dark);
  skinUniforms.uYellowTint.value.set(...plan.tints.yellow);
  captions = captionsFor(plan.look, state.freckles);
  story = storyBeats(captions, SECONDS);
  const named = (PRESETS.find(entry => entry.id === state.preset) || { named: "this one" }).named;
  story.closing = `And that is how ${named} gets its colors.`;
  story.hold = 1.2 + 0.26 * story.beats[story.beats.length - 1].text.split(" ").length;
  for (const mesh of cellMeshes) { embryo.remove(mesh); mesh.geometry.dispose(); mesh.dispose(); }
  cellMeshes = [
    instanced(plan.cells.filter(cell => cell.type !== IRIDOPHORE), pigmentMaterial, 3),
    instanced(plan.cells.filter(cell => cell.type === IRIDOPHORE), shinyMaterial, 4),
  ];
  embryo.add(...cellMeshes);
  light.uGfp.value = plan.gfp ? 1 : 0;
  eyeUniforms.uOcularTint.value.set(...plan.eye.ocularTint);
  gillShared.uShadeTint.value.set(...plan.gills.tint);
  renderGenes();
  renderReadout();
  dirty = true;
}

// ---------------------------------------------------------------- eye close-up

const eyeCanvas = $("eye");
const FLECKS = Array.from({ length: 120 }, (_, i) => {
  const a = (i * 2.399963) % (Math.PI * 2);
  return { a, r: 0.5 + 0.45 * ((i * 0.618034) % 1), order: (i * 0.754877) % 1, size: 0.035 + 0.03 * ((i * 0.381966) % 1) };
});

function drawEye(now) {
  const ctx = eyeCanvas.getContext("2d");
  const size = eyeCanvas.width;
  const mid = size / 2;
  const radius = size * 0.37;
  const mix = (a, b, k) => a.map((value, i) => value + (b[i] - value) * k);
  const paint = c => `rgb(${c.map(v => Math.round(v * 255)).join(",")})`;
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = "#e9d8cc";
  ctx.fillRect(0, 0, size, size);
  const ball = mix([0.93, 0.76, 0.76], plan.eye.ocularTint, now.ocular);
  const shade = ctx.createRadialGradient(mid - radius * 0.3, mid - radius * 0.35, radius * 0.1, mid, mid, radius);
  shade.addColorStop(0, paint(mix(ball, [1, 1, 1], 0.16)));
  shade.addColorStop(1, paint(mix(ball, [0, 0, 0], 0.25)));
  ctx.beginPath(); ctx.arc(mid, mid, radius, 0, Math.PI * 2); ctx.fillStyle = shade; ctx.fill();
  const strength = plan.eye.iris ? now.iris / plan.eye.iris : 0;
  for (const fleck of FLECKS) {
    if (fleck.order > plan.eye.iris * 0.92 || fleck.order / Math.max(plan.eye.iris, 0.01) > strength) continue;
    const x = mid + Math.cos(fleck.a) * fleck.r * radius;
    const y = mid + Math.sin(fleck.a) * fleck.r * radius;
    ctx.save();
    ctx.translate(x, y); ctx.rotate(fleck.a * 3);
    ctx.fillStyle = fleck.order * 7 % 1 > 0.5 ? "rgba(255,226,150,.95)" : "rgba(214,170,92,.95)";
    ctx.fillRect(-fleck.size * radius, -fleck.size * radius * 0.6, fleck.size * radius * 2, fleck.size * radius * 1.2);
    ctx.restore();
  }
  ctx.beginPath(); ctx.arc(mid, mid, radius * 0.42, 0, Math.PI * 2);
  ctx.fillStyle = paint(mix([0.6, 0.27, 0.31], [0.02, 0.02, 0.03], now.ocular)); ctx.fill();
  ctx.beginPath(); ctx.ellipse(mid - radius * 0.3, mid - radius * 0.36, radius * 0.16, radius * 0.1, -0.6, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.fill();
  if (state.blue) {
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = plan.gfp ? "#2fae6a" : "#22308f";
    ctx.fillRect(0, 0, size, size);
    ctx.globalCompositeOperation = "source-over";
  }
}

// ---------------------------------------------------------------- page

function renderGenes() {
  const holder = $("genes");
  holder.replaceChildren();
  for (const locus of LOCI) {
    const d = locus.dominant, r = locus.recessive;
    const choices = locus.id === "GFP"
      ? [[`${r}/${r}`, "none"], [`${d}/${r}`, "one copy"], [`${d}/${d}`, "two"]]
      : [[`${d}/${d}`, "none"], [`${d}/${r}`, "carrier"], [`${r}/${r}`, "shows"]];
    const row = make("div", "locus");
    row.append(make("span", "locus-name", TRAIT_LABEL[locus.id]));
    const group = make("div", "seg");
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", TRAIT_LABEL[locus.id]);
    for (const [pair, word] of choices) {
      const button = make("button");
      button.type = "button";
      button.setAttribute("aria-pressed", String(state.genotype[locus.id] === pair));
      button.append(make("b", "", pair), make("small", "", word));
      button.addEventListener("click", () => {
        state.genotype = referenceGenotype({ ...state.genotype, [locus.id]: pair });
        state.preset = "";
        rebuild();
      });
      group.append(button);
    }
    row.append(group);
    holder.append(row);
  }
  for (const chip of document.querySelectorAll("#presets button")) {
    chip.setAttribute("aria-pressed", String(chip.dataset.id === state.preset));
  }
  const white = plan && plan.traits.white === true;
  $("freckles").disabled = !white;
  $("freckles").value = String(Math.round(state.freckles * 100));
  $("freckle-row").hidden = !white;
  $("line-row").hidden = !(plan && plan.traits.axanthic === true);
}

function renderReadout() {
  const told = describePlan(plan);
  const preset = PRESETS.find(entry => entry.id === state.preset);
  const showing = LOCI.filter(locus => plan.genotype[locus.id] === `${locus.recessive}/${locus.recessive}` && TRAIT_WORD[locus.id])
    .map(locus => TRAIT_WORD[locus.id]);
  $("animal").textContent = preset ? preset.label : "Your own mix";
  $("animal-line").textContent = (showing.length ? `Shows ${showing.join(", ")}` : "No recessive color traits showing")
    + (plan.gfp ? ". Glows under blue light." : ".");
  const list = $("facts");
  list.replaceChildren();
  for (const [name, text] of told.rows) {
    list.append(make("dt", "", name), make("dd", "", text));
  }
  $("carried").textContent = told.carried.length
    ? `Carries unseen: ${told.carried.join(", ")}. Same look, but it can pass them on.` : "";
  const notes = $("notes");
  notes.replaceChildren(...told.notes.map(text => make("li", "", text)));
  const ringWord = plan.eye.irisUncertain ? "depends on the line" : plan.eye.iris ? "arrives last" : "never forms";
  $("eye-note").textContent = `Dark layer: ${plan.eye.ocular ? "grows in place" : "none"}. Ring: ${ringWord}.`;
}

const HIGHLIGHT = /\b(?:(clear)|(dark cells?|melanophores|melanin)|(yellow cells?|xanthophores)|(shiny cells?|iridophores|glittering ring))\b/i;
const HIGHLIGHT_ALL = new RegExp(HIGHLIGHT.source, "gi");
const HIGHLIGHT_CLASS = ["ink-clear", "ink-dark", "ink-yellow", "ink-shiny"];

/** One caption sentence as words that arrive one after another, with the cell names in their colors. */
function beatNode(text) {
  const line = make("p", "beat");
  // A named phrase stays in one piece: its inner spaces are hidden from the split into words.
  const words = text.replace(HIGHLIGHT_ALL, found => found.replace(/ /g, "\u00a0")).split(/ +/);
  words.forEach((word, order) => {
    const plain = word.replace(/\u00a0/g, " ");
    const piece = make("span", "w");
    piece.style.setProperty("--i", order);
    const found = HIGHLIGHT.exec(plain);
    if (found) {
      const ink = make("span", HIGHLIGHT_CLASS[found.slice(1).findIndex(Boolean)], found[0]);
      piece.append(plain.slice(0, found.index), ink, plain.slice(found.index + found[0].length));
    } else {
      piece.textContent = plain;
    }
    line.append(piece, " ");
  });
  return line;
}

let shownText = null;
let rested = 0;
let shownChapter = -1;
const chapterFills = [];

/** Swap the sentence on screen: the old one drifts out while the new one arrives. */
function showBeat(text) {
  if (text === shownText) return;
  shownText = text;
  const holder = $("caption");
  for (const old of [...holder.children]) {
    if (old.classList.contains("out")) { old.remove(); continue; }
    old.classList.add("out");
    setTimeout(() => old.remove(), 440);
  }
  const line = beatNode(text);
  // Let the old sentence clear before the new words start to arrive.
  line.classList.toggle("after", holder.children.length > 0);
  holder.append(line);
  $("caption-live").textContent = text;
}

function showChapter(index) {
  if (index === shownChapter) return;
  shownChapter = index;
  const line = $("chapter");
  line.replaceChildren(make("b", "", String(index + 1).padStart(2, "0")), make("i"), make("span", "", STAGES[index].label));
  line.classList.remove("in");
  void line.offsetWidth;
  line.classList.add("in");
}

function renderTimeline() {
  $("time").value = String(Math.round(state.t * 1000));
  showChapter(stageIndex(state.t));
  // Once the last sentence has had its time, frame() swaps in the closing line.
  if (rested <= story.hold) showBeat((story.beats.find(beat => state.t < beat.to) || story.beats[story.beats.length - 1]).text);
  chapterFills.forEach((fill, i) => {
    const from = STAGES[i].at, to = i + 1 < STAGES.length ? STAGES[i + 1].at : 1;
    fill.style.transform = `scaleX(${Math.min(1, Math.max(0, (state.t - from) / (to - from)))})`;
  });
  const mode = state.playing ? "playing" : state.t >= 1 ? "ended" : "paused";
  music.setPaused(mode === "paused");
  const play = $("play");
  if (play.dataset.state !== mode) {
    play.dataset.state = mode;
    play.setAttribute("aria-label", { playing: "Pause", paused: "Play", ended: "Replay" }[mode]);
  }
}

function setTime(t, playing = state.playing) {
  state.t = Math.min(1, Math.max(0, t));
  state.playing = playing;
  dirty = true;
}

function usePreset(preset, restart = true) {
  state.preset = preset.id;
  state.genotype = referenceGenotype(preset.genes);
  if (preset.freckles !== undefined) state.freckles = preset.freckles;
  setBlue(Boolean(preset.blue));
  rebuild();
  if (restart) setTime(0, true);
}

function setBlue(on) {
  state.blue = on;
  $("blue").checked = on;
  stage.classList.toggle("blue", on);
  dirty = true;
}

function togglePlay() {
  if (state.t >= 1) setTime(0, true); else setTime(state.t, !state.playing);
}

function buildPage() {
  for (const preset of PRESETS) {
    const tile = make("button");
    tile.type = "button";
    tile.dataset.id = preset.id;
    const swatch = make("i", "swatch");
    swatch.style.background = preset.swatch;
    tile.append(swatch, make("span", "", preset.label));
    tile.addEventListener("click", () => usePreset(preset));
    $("presets").append(tile);
  }
  STAGES.forEach((entry, i) => {
    const part = make("span");
    part.style.flex = String(((i + 1 < STAGES.length ? STAGES[i + 1].at : 1) - entry.at) * 100);
    const fill = make("i");
    part.append(fill);
    $("chapters").append(part);
    chapterFills.push(fill);
  });
  $("play").addEventListener("click", togglePlay);
  window.addEventListener("keydown", event => {
    if (event.code !== "Space" || event.target.closest("button, input, select, summary, a")) return;
    event.preventDefault();
    togglePlay();
  });
  $("time").addEventListener("input", event => setTime(Number(event.target.value) / 1000, false));
  $("freckles").addEventListener("input", event => {
    state.freckles = Number(event.target.value) / 100;
    state.preset = "";
    rebuild();
  });
  $("shuffle").addEventListener("click", () => { state.seed += 1; rebuild(); });
  $("blue").addEventListener("change", event => setBlue(event.target.checked));
  $("line").addEventListener("change", event => { state.line = event.target.value; rebuild(); });
  for (const button of document.querySelectorAll("#views button")) {
    button.addEventListener("click", () => useView(button.dataset.view));
  }
  for (const chip of document.querySelectorAll("#legend [data-layer]")) {
    chip.addEventListener("click", () => {
      const layer = Number(chip.dataset.layer);
      state.layers[layer] = !state.layers[layer];
      chip.setAttribute("aria-pressed", String(state.layers[layer]));
      dirty = true;
    });
  }
}

function markView(name) {
  for (const button of document.querySelectorAll("#views button")) {
    button.setAttribute("aria-pressed", String(button.dataset.view === name));
  }
}

/** Move the camera to a named view; instant on load and resize, a short glide on a click. */
function useView(name, instant = false) {
  const view = VIEWS[name];
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const whole = Math.max((BODY_LENGTH / 2 + 0.5) / (tan * camera.aspect), 2 / tan);
  const target = new THREE.Vector3(...view.target);
  const offset = new THREE.Vector3(...view.from).normalize().multiplyScalar(view.distance ?? whole * view.fit);
  state.view = name;
  userMovedCamera = false;
  swayFrom = offset;
  markView(name);
  if (instant) {
    controls.target.copy(target);
    camera.position.copy(target).add(offset);
    glide = null;
  } else {
    swaying = false;
    glide = { target, position: target.clone().add(offset), left: 1.1 };
  }
}

function fitView() {
  const width = stage.clientWidth, height = stage.clientHeight;
  if (!width || !height) return;
  renderer.setSize(width, height, false);
  // Where the page scrolls (the phone layout) an up or down swipe over the picture scrolls it;
  // a sideways drag still turns the embryo and a pinch still zooms.
  renderer.domElement.style.touchAction = matchMedia("(max-width: 900px)").matches ? "pan-y" : "none";
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  if (!userMovedCamera) useView(state.view, true);
}

function applyTime() {
  updatePigmentMap();
  const eye = eyeState(plan, state.t);
  eyeUniforms.uOcular.value = eye.ocular;
  eyeUniforms.uIris.value = eye.iris;
  const gill = gillState(state.t, plan);
  gillShared.uFlush.value = gill.flush;
  gillShared.uShade.value = state.layers[MELANOPHORE] ? gill.shade : 0;
  gillShared.uSprout.value = smooth((gill.growth - 0.3) / 0.6);
  for (const mesh of gills) {
    const spot = mesh.userData;
    const { origin, hang, axis, third } = spot;
    const size = spot.size = spot.length * (0.1 + 0.9 * gill.growth);
    mesh.matrix.makeBasis(hang.clone().multiplyScalar(size), axis.clone().multiplyScalar(size), third.clone().multiplyScalar(size));
    mesh.matrix.setPosition(origin);
    mesh.matrixWorldNeedsUpdate = true;
  }
  // After the gills: a cell on a stalk needs the gill's current size.
  for (const mesh of cellMeshes) placeCells(mesh, state.t);
  crest.material.opacity = 0.85 * smooth(state.t / 0.03) * (1 - smooth((state.t - 0.14) / 0.4));
  drawEye(eye);
  renderTimeline();
}

let before = performance.now();
function frame(now) {
  const passed = Math.min(0.1, (now - before) / 1000);
  before = now;
  if (state.playing) {
    // Stages with more to read play a little slower.
    state.t = Math.min(1, state.t + (passed / SECONDS) * story.pace[stageIndex(state.t)]);
    if (state.t >= 1) state.playing = false;
    dirty = true;
  }
  light.uTime.value += passed;
  const blueGoal = state.blue ? 1 : 0;
  light.uBlue.value += (blueGoal - light.uBlue.value) * Math.min(1, passed * 5);
  rested = state.t >= 1 ? rested + passed : 0;
  if (dirty) { applyTime(); dirty = false; }
  if (rested > story.hold) showBeat(story.closing);
  for (const specks of motes) {
    specks.rotation.y += passed * specks.userData.speed;
    specks.position.y = Math.sin(light.uTime.value * 0.07 + specks.userData.speed * 90) * 0.3;
  }
  embryo.rotation.z = Math.sin(light.uTime.value * 0.5) * 0.012;
  embryo.position.y = Math.sin(light.uTime.value * 0.37) * 0.035;
  if (glide) {
    const pull = 1 - Math.exp(-passed * 6);
    camera.position.lerp(glide.position, pull);
    controls.target.lerp(glide.target, pull);
    glide.left -= passed;
    if (glide.left <= 0) glide = null;
  } else if (swaying) {
    const angle = Math.sin(light.uTime.value * 0.2) * 0.4;
    camera.position.copy(controls.target).add(swayFrom.clone().applyAxisAngle(UPRIGHT, angle));
  }
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

document.body.classList.toggle("still", query.has("still"));
buildPage();
{
  const preset = PRESETS.find(entry => entry.id === query.get("preset")) || PRESETS[0];
  if (query.has("freckles")) state.freckles = Number(query.get("freckles"));
  usePreset(preset, false);
  if (query.has("freckles")) { state.freckles = Number(query.get("freckles")); rebuild(); }
  if (query.has("blue")) setBlue(query.get("blue") !== "0");
  if (query.has("t")) setTime(Number(query.get("t")), !query.has("pause"));
  if (VIEWS[query.get("view")]) state.view = query.get("view");
}
fitView();
new ResizeObserver(fitView).observe(stage);
requestAnimationFrame(now => { before = now; frame(now); window.embryoReady = true; });
