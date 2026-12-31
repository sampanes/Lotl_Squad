/**
 * Embryo color viewer: draws the procedural embryo and plays the cell plan.
 * Rendering and page controls only; every rule lives in plan.mjs and the
 * genetics engine.
 */

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

import { LOCI, referenceGenotype } from "../../genetics/morph-rules.mjs";
import {
  IRIDOPHORE, MELANOPHORE, STAGES, XANTHOPHORE, buildPlan, captionsFor, cellState, describePlan,
  eyeState, gillState, stageIndex,
} from "./plan.mjs";
import { BODY_LENGTH, EYE_SPOT, GILL_SPOTS, bodyFrame, bodyPoint, finPoint } from "./shape.mjs";

const SECONDS = 30;
const TRAIT_LABEL = {
  D: "White (Lucy)", A: "Albino", M: "Melanoid", Cu: "Copper", Ax: "Axanthic", H: "Hypomelanistic", GFP: "GFP",
};
const PRESETS = [
  { id: "wild", label: "Wild type", genes: {} },
  { id: "lucy", label: "Lucy", genes: { D: "d/d" }, freckles: 0 },
  { id: "dirty-lucy", label: "Dirty Lucy", genes: { D: "d/d" }, freckles: 0.85 },
  { id: "golden", label: "Golden albino", genes: { A: "a/a" } },
  { id: "white-albino", label: "White albino", genes: { D: "d/d", A: "a/a" }, freckles: 0 },
  { id: "melanoid", label: "Melanoid", genes: { M: "m/m" } },
  { id: "copper", label: "Copper", genes: { Cu: "cu/cu" } },
  { id: "axanthic", label: "Axanthic", genes: { Ax: "ax/ax" } },
  { id: "mac", label: "MAC", genes: { M: "m/m", Ax: "ax/ax", Cu: "cu/cu" } },
  { id: "gfp-lucy", label: "GFP Lucy", genes: { D: "d/d", GFP: "GFP/gfp" }, freckles: 0.2, blue: true },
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
    float wrap = dot(n, uKey) * 0.5 + 0.5;
    float rim = pow(1.0 - max(dot(n, vView), 0.0), 2.6);
    vec3 day = base * (0.34 + 0.78 * wrap * wrap) + vec3(0.5, 0.82, 0.92) * rim * 0.34
      + vec3(0.3, 0.09, 0.07) * (1.0 - wrap) * 0.22;
    vec3 night = base * vec3(0.07, 0.11, 0.42) * (0.45 + 0.6 * wrap) + vec3(0.1, 0.2, 0.7) * rim * 0.45;
    vec3 glow = vec3(0.1, 0.82, 0.3) * (0.16 + 0.8 * wrap * wrap) + vec3(0.35, 1.0, 0.55) * rim * 0.4;
    return mix(day, mix(night, night * 0.25 + glow, uGfp), uBlue);
  }`;

const bodyMaterial = new THREE.ShaderMaterial({
  uniforms: light,
  side: THREE.DoubleSide,
  vertexShader: TISSUE_VERTEX,
  fragmentShader: `${TISSUE_LIGHT}
  void main() {
    float s = vSurface.x;
    float around = abs(vSurface.y);
    vec3 base = vec3(0.94, 0.87, 0.81);
    float yolk = smoothstep(1.45, 2.3, around) * smoothstep(0.17, 0.27, s) * (1.0 - smoothstep(0.5, 0.62, s));
    base = mix(base, vec3(0.97, 0.88, 0.6), yolk);
    float flank = smoothstep(0.3, 0.55, around) * (1.0 - smoothstep(1.15, 1.6, around))
      * smoothstep(0.2, 0.26, s) * (1.0 - smoothstep(0.88, 0.98, s));
    float chevron = fract(s * 46.0 + 0.9 * abs(around - 0.85));
    base *= 1.0 - 0.09 * smoothstep(0.4, 0.5, abs(chevron - 0.5)) * flank;
    gl_FragColor = vec4(lit(base), 1.0);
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
  uniforms: light,
  side: THREE.DoubleSide,
  transparent: true,
  depthWrite: false,
  vertexShader: TISSUE_VERTEX,
  fragmentShader: `${TISSUE_LIGHT}
  void main() {
    float facing = abs(dot(normalize(vNormal), vView));
    float rays = 0.9 + 0.1 * smoothstep(0.35, 0.5, abs(fract(vSurface.x * 90.0) - 0.5));
    float alpha = mix(0.62, 0.3, facing) * (1.0 - 0.4 * vSurface.y);
    gl_FragColor = vec4(lit(vec3(0.9, 0.9, 0.86) * rays), alpha);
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
      surface.push(s, j / columns);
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
    color: 0x9fe8ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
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

const gillUniforms = { ...light, uFlush: { value: 0 } };
const gillMaterial = new THREE.ShaderMaterial({
  uniforms: gillUniforms,
  vertexShader: TISSUE_VERTEX,
  fragmentShader: `${TISSUE_LIGHT}
  uniform float uFlush;
  void main() {
    gl_FragColor = vec4(lit(mix(vec3(0.93, 0.85, 0.8), vec3(1.0, 0.62, 0.64), uFlush)), 1.0);
  }`,
});

const embryo = new THREE.Group();
scene.add(embryo);
embryo.add(buildBody(), buildFin(true), buildFin(false));
const crest = buildCrest();
embryo.add(crest);

const gills = [];
{
  const point = [0, 0, 0], out = [0, 0, 0];
  const eyeGeometry = new THREE.SphereGeometry(EYE_SPOT.radius, 40, 28);
  const rod = (radius, length) => {
    const geometry = new THREE.CapsuleGeometry(radius, length, 6, 12);
    geometry.translate(0, length / 2, 0);
    geometry.setAttribute("surface", new THREE.Float32BufferAttribute(
      new Float32Array(geometry.attributes.position.count * 2), 2));
    return geometry;
  };
  const stalkGeometry = rod(0.034, 0.2);
  const filamentGeometry = rod(0.011, 0.085);
  for (const side of [1, -1]) {
    bodyFrame(EYE_SPOT.s, EYE_SPOT.phi * side, point, out);
    const eye = new THREE.Mesh(eyeGeometry, eyeMaterial);
    const outward = new THREE.Vector3(...out);
    eye.position.set(...point).addScaledVector(outward, -EYE_SPOT.radius * 0.5);
    eye.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), outward);
    embryo.add(eye);
    GILL_SPOTS.forEach((spot, order) => {
      bodyFrame(spot.s, spot.phi * side, point, out);
      const gill = new THREE.Group();
      gill.add(new THREE.Mesh(stalkGeometry, gillMaterial));
      gill.userData.filaments = [];
      for (let i = 0; i < 8; i++) {
        const filament = new THREE.Mesh(filamentGeometry, gillMaterial);
        filament.position.set(0, 0.05 + i * 0.021, 0);
        filament.rotation.set(0.5, 0, (i % 2 ? 1 : -1) * (1.25 - i * 0.03));
        gill.add(filament);
        gill.userData.filaments.push(filament);
      }
      const outwards = new THREE.Vector3(...out);
      const aim = outwards.clone().multiplyScalar(0.5).add(new THREE.Vector3(0.85, 0.3 - 0.3 * order, 0)).normalize();
      gill.position.set(...point).addScaledVector(outwards, -0.03);
      gill.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), aim);
      embryo.add(gill);
      gills.push(gill);
    });
  }
}

{
  const drift = new Float32Array(360 * 3);
  for (let i = 0; i < drift.length; i += 3) {
    drift[i] = (Math.random() - 0.5) * 16;
    drift[i + 1] = (Math.random() - 0.5) * 8;
    drift[i + 2] = (Math.random() - 0.5) * 10 - 1.5;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(drift, 3));
  const snow = new THREE.Points(geometry, new THREE.PointsMaterial({
    color: 0xbfe9e6, size: 0.03, transparent: true, opacity: 0.4, depthWrite: false,
  }));
  snow.name = "snow";
  scene.add(snow);
}

// ---------------------------------------------------------------- cells

const CELL_VERTEX = `
  attribute vec3 aTint;
  attribute vec4 aLook;
  uniform vec3 uKey;
  varying vec2 vUv;
  varying vec3 vTint;
  varying vec4 vLook;
  varying vec3 vNormal;
  varying float vGlint;
  void main() {
    vUv = uv;
    vTint = aTint;
    vLook = aLook;
    vec4 seen = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    mat3 turn = normalMatrix * mat3(instanceMatrix);
    vNormal = normalize(turn * vec3(0.0, 0.0, 1.0));
    float tiltX = fract(sin(aLook.w * 91.17) * 43758.5) - 0.5;
    float tiltY = fract(sin(aLook.w * 47.33) * 24634.6) - 0.5;
    vec3 plate = normalize(turn * normalize(vec3(tiltX * 1.2, tiltY * 1.2, 1.0)));
    vGlint = pow(max(dot(plate, normalize(uKey + normalize(-seen.xyz))), 0.0), 16.0);
    gl_Position = projectionMatrix * seen;
  }`;

const pigmentMaterial = new THREE.ShaderMaterial({
  uniforms: light,
  side: THREE.DoubleSide,
  transparent: true,
  depthWrite: false,
  vertexShader: CELL_VERTEX,
  fragmentShader: `
  uniform vec3 uKey;
  uniform float uBlue;
  varying vec2 vUv;
  varying vec3 vTint;
  varying vec4 vLook;
  varying vec3 vNormal;
  float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float seed = vLook.w;
    float yellow = step(0.5, vLook.z);
    float arms = 5.0 + floor(seed * 4.0);
    float turn = atan(p.y, p.x) + seed * 6.2832;
    float arm = mod(floor(turn * arms / 6.2832 + 0.5), arms);
    float reach = mix(0.35 + 0.65 * hash(arm + floor(seed * 977.0)), 1.0, yellow);
    float lobe = pow(abs(cos(turn * arms * 0.5)), mix(2.6, 0.9, yellow)) * reach;
    float wobble = 0.8 + 0.2 * sin(turn * 3.0 + seed * 20.0);
    float edge = mix(0.3, 0.46, yellow) + mix(0.6, 0.3, yellow) * lobe * wobble;
    float inside = 1.0 - smoothstep(edge - 0.1, edge, r);
    float fill = vLook.y;
    float pigment = (1.0 - smoothstep(edge * fill - 0.14, edge * fill, r)) * step(0.004, fill) * inside;
    float membrane = inside * (0.16 + 0.34 * smoothstep(edge - 0.3, edge - 0.06, r));
    float shade = 0.62 + 0.5 * (dot(normalize(vNormal), uKey) * 0.5 + 0.5);
    vec3 color = mix(vec3(0.6, 0.7, 0.8), vTint * shade, pigment);
    color = mix(color, color * vec3(0.12, 0.16, 0.5), uBlue);
    float alpha = max(membrane * (1.0 - pigment), pigment * 0.95) * vLook.x;
    if (alpha < 0.012) discard;
    gl_FragColor = vec4(color, alpha);
  }`,
});

const shinyMaterial = new THREE.ShaderMaterial({
  uniforms: light,
  side: THREE.DoubleSide,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexShader: CELL_VERTEX,
  fragmentShader: `
  uniform float uBlue;
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vTint;
  varying vec4 vLook;
  varying float vGlint;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float plate = 1.0 - smoothstep(0.5, 0.85, max(abs(p.x) * 0.9 + abs(p.y) * 0.5, abs(p.y)));
    float twinkle = 0.8 + 0.2 * sin(uTime * 2.4 + vLook.w * 60.0);
    float bright = (0.2 + 2.4 * vGlint) * twinkle * mix(1.0, 0.3, uBlue);
    gl_FragColor = vec4(vTint * bright, plate * vLook.x);
  }`,
});

let plan = null;
let captions = [];
let cellMeshes = [];
let dirty = true;

function instanced(cells, material, order) {
  const geometry = new THREE.PlaneGeometry(1, 1);
  const room = Math.max(1, cells.length);
  const tint = new Float32Array(room * 3);
  cells.forEach((cell, i) => tint.set(cell.tint, i * 3));
  geometry.setAttribute("aTint", new THREE.InstancedBufferAttribute(tint, 3));
  geometry.setAttribute("aLook", new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4));
  const mesh = new THREE.InstancedMesh(geometry, material, room);
  mesh.count = cells.length;
  mesh.visible = cells.length > 0;
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  mesh.userData.cells = cells;
  return mesh;
}

const cellPoint = [0, 0, 0], cellOut = [0, 0, 0], cellNow = {};

function placeCells(mesh, t) {
  const cells = mesh.userData.cells;
  const matrix = mesh.instanceMatrix.array;
  const look = mesh.geometry.attributes.aLook.array;
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    cellState(cell, t, cellNow);
    const alpha = state.layers[cell.type] ? cellNow.alpha : 0;
    const at = i * 16;
    look[i * 4] = alpha;
    look[i * 4 + 1] = cellNow.fill;
    look[i * 4 + 2] = cell.type;
    look[i * 4 + 3] = cell.seed;
    if (alpha < 0.004) { matrix.fill(0, at, at + 15); matrix[at + 15] = 1; continue; }
    const s = Math.min(0.998, Math.max(0.002, cellNow.s));
    let nx = 0, ny = 0, nz = cell.side;
    if (cell.where === "fin") {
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
    const cos = Math.cos(spin) * cell.size, sin = Math.sin(spin) * cell.size;
    const lift = cell.type === IRIDOPHORE ? 0.012 : 0.008;
    matrix[at] = tx * cos + bx * sin; matrix[at + 1] = ty * cos + by * sin; matrix[at + 2] = tz * cos + bz * sin; matrix[at + 3] = 0;
    matrix[at + 4] = bx * cos - tx * sin; matrix[at + 5] = by * cos - ty * sin; matrix[at + 6] = bz * cos - tz * sin; matrix[at + 7] = 0;
    matrix[at + 8] = nx * cell.size; matrix[at + 9] = ny * cell.size; matrix[at + 10] = nz * cell.size; matrix[at + 11] = 0;
    matrix[at + 12] = cellPoint[0] + nx * lift; matrix[at + 13] = cellPoint[1] + ny * lift; matrix[at + 14] = cellPoint[2] + nz * lift; matrix[at + 15] = 1;
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.geometry.attributes.aLook.needsUpdate = true;
}

function rebuild() {
  plan = buildPlan(state.genotype, { seed: state.seed, freckles: state.freckles, axanthicLine: state.line });
  captions = captionsFor(plan.look, state.freckles);
  for (const mesh of cellMeshes) { embryo.remove(mesh); mesh.geometry.dispose(); mesh.dispose(); }
  cellMeshes = [
    instanced(plan.cells.filter(cell => cell.type !== IRIDOPHORE), pigmentMaterial, 3),
    instanced(plan.cells.filter(cell => cell.type === IRIDOPHORE), shinyMaterial, 4),
  ];
  embryo.add(...cellMeshes);
  light.uGfp.value = plan.gfp ? 1 : 0;
  eyeUniforms.uOcularTint.value.set(...plan.eye.ocularTint);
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
  $("freckle-row").classList.toggle("off", !white);
  $("line-row").hidden = !(plan && plan.traits.axanthic === true);
}

function renderReadout() {
  const told = describePlan(plan);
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

function renderTimeline() {
  $("time").value = String(Math.round(state.t * 1000));
  const at = stageIndex(state.t);
  const caption = $("caption");
  if (caption.textContent !== captions[at]) caption.textContent = captions[at];
  document.querySelectorAll("#ticks button").forEach((tick, i) => tick.classList.toggle("on", i === at));
  $("play").textContent = state.playing ? "Pause" : state.t >= 1 ? "Replay" : "Play";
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

function buildPage() {
  for (const preset of PRESETS) {
    const chip = make("button", "", preset.label);
    chip.type = "button";
    chip.dataset.id = preset.id;
    chip.addEventListener("click", () => usePreset(preset));
    $("presets").append(chip);
  }
  STAGES.forEach((entry, i) => {
    const tick = make("button", "", entry.label);
    tick.type = "button";
    tick.style.left = `${entry.at * 100}%`;
    tick.addEventListener("click", () => setTime(entry.at + 0.001, true));
    $("ticks").append(tick);
    if (i === STAGES.length - 1) tick.classList.add("last");
  });
  $("play").addEventListener("click", () => {
    if (state.t >= 1) setTime(0, true); else setTime(state.t, !state.playing);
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
  for (const box of document.querySelectorAll("[data-layer]")) {
    box.addEventListener("change", () => { state.layers[Number(box.dataset.layer)] = box.checked; dirty = true; });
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
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  if (!userMovedCamera) useView(state.view, true);
}

function applyTime() {
  for (const mesh of cellMeshes) placeCells(mesh, state.t);
  const eye = eyeState(plan, state.t);
  eyeUniforms.uOcular.value = eye.ocular;
  eyeUniforms.uIris.value = eye.iris;
  const gill = gillState(state.t);
  gillUniforms.uFlush.value = gill.flush;
  const sprout = Math.max(0.001, smooth((gill.growth - 0.45) / 0.5));
  for (const group of gills) {
    group.scale.set(0.55 + 0.45 * gill.growth, 0.25 + 0.85 * gill.growth, 0.55 + 0.45 * gill.growth);
    for (const filament of group.userData.filaments) filament.scale.setScalar(sprout);
  }
  crest.material.opacity = 0.85 * smooth(state.t / 0.03) * (1 - smooth((state.t - 0.14) / 0.4));
  drawEye(eye);
  renderTimeline();
}

let before = performance.now();
function frame(now) {
  const passed = Math.min(0.1, (now - before) / 1000);
  before = now;
  if (state.playing) {
    state.t = Math.min(1, state.t + passed / SECONDS);
    if (state.t >= 1) state.playing = false;
    dirty = true;
  }
  light.uTime.value += passed;
  const blueGoal = state.blue ? 1 : 0;
  light.uBlue.value += (blueGoal - light.uBlue.value) * Math.min(1, passed * 5);
  if (dirty) { applyTime(); dirty = false; }
  scene.getObjectByName("snow").rotation.y += passed * 0.01;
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
