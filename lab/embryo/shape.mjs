/**
 * Procedural late-embryo body. Pure math, no rendering library, so the cell
 * plan and the renderer place things on the same surface.
 *
 * Coordinates: the body runs along X with the head at negative X, the back
 * (dorsal side) is +Y and the animal's sides are +Z and -Z.
 * A surface position is (s, phi): s runs 0 at the snout to 1 at the tail tip,
 * phi is the angle around the body, 0 on the midline of the back and PI on
 * the midline of the belly.
 */

export const BODY_LENGTH = 6;

/** Smooth curve through [s, value] control points (cubic Hermite). */
function profile(points) {
  const last = points.length - 1;
  const slope = points.map((_, i) => {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(last, i + 1)];
    return (b[1] - a[1]) / (b[0] - a[0]);
  });
  return s => {
    if (s <= points[0][0]) return points[0][1];
    if (s >= points[last][0]) return points[last][1];
    let i = 1;
    while (points[i][0] < s) i++;
    const [s0, v0] = points[i - 1];
    const [s1, v1] = points[i];
    const span = s1 - s0;
    const k = (s - s0) / span;
    const k2 = k * k;
    const k3 = k2 * k;
    return (2 * k3 - 3 * k2 + 1) * v0 + (k3 - 2 * k2 + k) * span * slope[i - 1]
      + (3 * k2 - 2 * k3) * v1 + (k3 - k2) * span * slope[i];
  };
}

const halfWidth = profile([[0, 0.36], [0.07, 0.54], [0.14, 0.57], [0.22, 0.45], [0.36, 0.5],
  [0.5, 0.38], [0.62, 0.22], [0.8, 0.12], [1, 0.03]]);
const backHeight = profile([[0, 0.3], [0.07, 0.45], [0.14, 0.49], [0.22, 0.42], [0.36, 0.44],
  [0.5, 0.4], [0.62, 0.33], [0.8, 0.24], [1, 0.05]]);
const bellyHeight = profile([[0, 0.3], [0.07, 0.42], [0.14, 0.45], [0.22, 0.5], [0.36, 0.8],
  [0.48, 0.66], [0.58, 0.37], [0.8, 0.24], [1, 0.05]]);
const spineHeight = profile([[0, -0.12], [0.15, 0.04], [0.4, 0.12], [0.7, 0.05], [1, 0]]);
const topFin = profile([[0.24, 0], [0.32, 0.16], [0.5, 0.32], [0.72, 0.52], [0.9, 0.4], [1, 0.03]]);
const bottomFin = profile([[0.56, 0], [0.64, 0.22], [0.78, 0.46], [0.9, 0.36], [1, 0.03]]);

const SNOUT = 0.05;
const STEP = 1e-3;

/** How far the fin rises above the back (top) or hangs below the tail (bottom). */
export function finHeight(s, top = true) {
  if (top) return s <= 0.24 ? 0 : topFin(s);
  return s <= 0.56 ? 0 : bottomFin(s);
}

/** Relative girth, used to spread cells evenly over the skin. */
export function girth(s) {
  return halfWidth(s) + backHeight(s);
}

/**
 * Surface point and an outward direction at (s, phi).
 * The direction ignores the body's taper, which is close enough to seat a
 * cell flat on the skin and far cheaper than differentiating the surface.
 */
export function bodyFrame(s, phi, point, outward) {
  const cap = s < SNOUT ? Math.sqrt(Math.max(0, 1 - (1 - s / SNOUT) ** 2)) : 1;
  const cos = Math.cos(phi);
  const sin = Math.sin(phi);
  const wide = halfWidth(s) * cap;
  const tall = (cos >= 0 ? backHeight(s) : bellyHeight(s)) * cap;
  const rise = (spineHeight(s + STEP) - spineHeight(s - STEP)) / (2 * STEP);
  const scale = 1 / Math.hypot(BODY_LENGTH, rise);
  const upX = -rise * scale;
  const upY = BODY_LENGTH * scale;
  const up = tall * cos;
  point[0] = BODY_LENGTH * (s - 0.5) + upX * up;
  point[1] = spineHeight(s) + upY * up;
  point[2] = wide * sin;
  if (outward) {
    const a = cos / Math.max(tall, 1e-4);
    const b = sin / Math.max(wide, 1e-4);
    const length = Math.hypot(a, b) || 1;
    outward[0] = upX * a / length;
    outward[1] = upY * a / length;
    outward[2] = b / length;
  }
  return point;
}

export function bodyPoint(s, phi, point = [0, 0, 0]) {
  return bodyFrame(s, phi, point, null);
}

/** Point on a fin: h is 0 at the body and 1 at the fin edge. */
export function finPoint(s, h, top, point = [0, 0, 0]) {
  bodyFrame(s, top ? 0 : Math.PI, point, null);
  const rise = (spineHeight(s + STEP) - spineHeight(s - STEP)) / (2 * STEP);
  const scale = 1 / Math.hypot(BODY_LENGTH, rise);
  const reach = (h * finHeight(s, top) - 0.02) * (top ? 1 : -1);
  point[0] += -rise * scale * reach;
  point[1] += BODY_LENGTH * scale * reach;
  return point;
}

/** Where the eyes and the three gill buds per side sit, as (s, phi). */
export const EYE_SPOT = Object.freeze({ s: 0.085, phi: 1.22, radius: 0.115 });
export const GILL_SPOTS = Object.freeze([
  Object.freeze({ s: 0.196, phi: 1.12 }),
  Object.freeze({ s: 0.204, phi: 1.38 }),
  Object.freeze({ s: 0.21, phi: 1.63 }),
]);
