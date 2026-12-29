// Ball flight, bounce, roll and goal frame. Plain numbers, no renderer, no Math.random: same start, same path.
import { BALL as B, COURT as C, SIM } from './constants.js';

const H = SIM.DT / SIM.BALL_SUBSTEPS, AREA = Math.PI * B.R * B.R, HL = C.L / 2, HW = C.W / 2;
const POST_X = HL - C.POST_R, POST_Z = C.GOAL_W / 2 + C.POST_R, BAR_Y = C.GOAL_H + C.POST_R;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export const newBall = () => ({ x: 0, y: B.R, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, net: 0, hit: 0, hitV: 0 });
export const copyBall = (a, b) => Object.assign(b, a);
export const ballSpeed = (b) => Math.hypot(b.vx, b.vy, b.vz);
export const HIT = { FLOOR: 1, POST: 2, NET: 4, BOARD: 8 };

// Put the ball down moving at (vx, vz), already rolling.
export function setRolling(b, vx, vz) { b.vx = vx; b.vz = vz; b.wx = vz / B.R; b.wz = -vx / B.R; b.wy = 0; if (b.y < B.R + 0.02) { b.y = B.R; b.vy = 0; } }

// Contact with a surface of normal n. jn is the normal impulse per unit mass. Friction acts on the slip at the contact point.
function grip(b, nx, ny, nz, jn, mu) {
  const vn = b.vx * nx + b.vy * ny + b.vz * nz, r = B.R;
  // slip = tangential v + w x (-r n)
  const sx = b.vx - vn * nx - r * (b.wy * nz - b.wz * ny), sy = b.vy - vn * ny - r * (b.wz * nx - b.wx * nz), sz = b.vz - vn * nz - r * (b.wx * ny - b.wy * nx);
  const s = Math.hypot(sx, sy, sz); if (s < 1e-6) return;
  const j = Math.min(s / (1 + 1 / B.INERTIA), mu * jn), k = -j / s, jx = sx * k, jy = sy * k, jz = sz * k, q = -1 / (B.INERTIA * r);
  b.vx += jx; b.vy += jy; b.vz += jz;
  b.wx += q * (ny * jz - nz * jy); b.wy += q * (nz * jx - nx * jz); b.wz += q * (nx * jy - ny * jx);
}
function bounce(b, nx, ny, nz, depth, e, mu, flag) {
  b.x += nx * depth; b.y += ny * depth; b.z += nz * depth;
  const vn = b.vx * nx + b.vy * ny + b.vz * nz; if (vn >= 0) return;
  const jn = -(1 + e) * vn; grip(b, nx, ny, nz, jn, mu);
  b.vx += nx * jn; b.vy += ny * jn; b.vz += nz * jn; b.hit |= flag; b.hitV = Math.max(b.hitV, -vn);
}
// Soft net wall: a damped spring that gives almost nothing back, so a shot drops in the net.
function net(b, nx, ny, nz, depth) {
  if (depth <= 0) return; const vn = b.vx * nx + b.vy * ny + b.vz * nz, a = Math.max(0, (vn < 0.6 ? B.NET_K * depth : 0) - B.NET_C * vn) * H;
  b.vx += nx * a; b.vy += ny * a; b.vz += nz * a; const d = 1 - 5 * H; b.vx *= d; b.vz *= d; b.hit |= HIT.NET; b.hitV = Math.max(b.hitV, -vn);
}

function sub(b) {
  // air: gravity, drag, Magnus
  const v = ballSpeed(b); let ax = 0, ay = -B.G, az = 0;
  const floor = b.y <= B.R + 1e-4 && Math.abs(b.vy) < B.REST_V;
  if (v > 0.05) {
    const t = clamp((v - B.CD_V0) / (B.CD_V1 - B.CD_V0), 0, 1), cd = B.CD_SLOW + (B.CD_FAST - B.CD_SLOW) * t, q = 0.5 * B.AIR_RHO * AREA / B.MASS;
    ax -= q * cd * v * b.vx; ay -= q * cd * v * b.vy; az -= q * cd * v * b.vz;
    const w = Math.hypot(b.wx, b.wy, b.wz);
    if (!floor && w > 0.5) { // lift coefficient 1 / (2 + 1/S) with S = r w / v, along w x v
      const S = B.R * w / v, k = q * Math.min(B.CL_MAX, 1 / (2 + 1 / S)) * v / w;
      ax += k * (b.wy * b.vz - b.wz * b.vy); ay += k * (b.wz * b.vx - b.wx * b.vz); az += k * (b.wx * b.vy - b.wy * b.vx);
    }
  }
  b.vx += ax * H; b.vz += az * H; if (!floor) b.vy += ay * H;
  if (!floor) { const sd = 1 - B.SPIN_AIR * H; b.wx *= sd; b.wy *= sd; b.wz *= sd; }

  if (floor) { // resting contact: slide until it rolls, then lose speed slowly
    b.y = B.R; b.vy = 0; grip(b, 0, 1, 0, B.G * H, B.MU_SLIDE);
    const s = Math.hypot(b.vx, b.vz), d = B.C_ROLL * B.G * H, k = s > d ? (s - d) / s : 0; b.vx *= k; b.vz *= k; b.wx *= k; b.wz *= k; b.wy *= 1 - B.SPIN_FLOOR * H;
  }
  b.x += b.vx * H; b.y += b.vy * H; b.z += b.vz * H;
  if (b.y < B.R) { const e = -b.vy < B.REST_V ? 0 : B.E_COURT; bounce(b, 0, 1, 0, B.R - b.y, e, B.MU_SLIDE, e ? HIT.FLOOR : 0); }

  // goal frame and net
  const s = b.x < 0 ? -1 : 1, X = b.x * s;
  if (X > HL - 0.4) {
    const R = B.R + C.POST_R, sz = b.z < 0 ? -1 : 1;
    if (b.y < BAR_Y) { const dx = X - POST_X, dz = b.z * sz - POST_Z, d = Math.hypot(dx, dz); if (d < R && d > 1e-6) bounce(b, s * dx / d, 0, sz * dz / d, R - d, B.E_POST, 0.3, HIT.POST); }
    if (Math.abs(b.z) < POST_Z) { const dx = X - POST_X, dy = b.y - BAR_Y, d = Math.hypot(dx, dy); if (d < R && d > 1e-6) bounce(b, s * dx / d, dy / d, 0, R - d, B.E_POST, 0.3, HIT.POST); }
    const inX = b.x * s, over = inX - HL;
    if (!b.net && over > 0 && over < C.GOAL_D && Math.abs(b.z) < C.GOAL_W / 2 && b.y < C.GOAL_H && (inX - b.vx * s * H) <= HL + 0.02) b.net = s;
    if (b.net) {
      if (over < -0.05) b.net = 0;
      else { net(b, -s, 0, 0, over + B.R - C.GOAL_D); if (over > 0.05) { net(b, 0, 0, -sz, Math.abs(b.z) + B.R - POST_Z); net(b, 0, -1, 0, b.y + B.R - BAR_Y); } }
    } else if (over > 0.05 && over < C.GOAL_D + B.R && Math.abs(b.z) < POST_Z + B.R && b.y < BAR_Y + B.R) { // from outside: side, back or roof
      const dz = POST_Z + B.R - Math.abs(b.z), dx = C.GOAL_D + B.R - over, dy = BAR_Y + B.R - b.y;
      if (dz <= dx && dz <= dy) bounce(b, 0, 0, sz, dz, 0.1, 0.5, HIT.NET); else if (dx <= dy) bounce(b, s, 0, 0, dx, 0.1, 0.5, HIT.NET); else bounce(b, 0, 1, 0, dy, 0.1, 0.5, HIT.NET);
    }
  } else b.net = 0;

  // boards around the run-off, then an invisible wall higher up so a wild shot stays in the hall
  const bx = HL + C.RUNOFF_X - B.R, bz = HW + C.RUNOFF_Z - B.R, eb = b.y < C.BOARD_H ? B.E_BOARD : 0.15;
  if (Math.abs(b.x) > bx) bounce(b, -Math.sign(b.x), 0, 0, Math.abs(b.x) - bx, eb, 0.4, HIT.BOARD);
  if (Math.abs(b.z) > bz) bounce(b, 0, 0, -Math.sign(b.z), Math.abs(b.z) - bz, eb, 0.4, HIT.BOARD);
}

// One 60 Hz tick. hit holds the surfaces touched during the tick, hitV the hardest impact speed.
export function stepBall(b) { b.hit = 0; b.hitV = 0; for (let i = 0; i < SIM.BALL_SUBSTEPS; i++) sub(b); }

// ---------- launch solvers: they fly the real simulation, so whatever the physics does the aim allows for ----------
const tmp = newBall();
// Where does the ball cross the plane x = px (or pass closest to a point)? Returns { t, y, z } or null.
export function crossX(b, px, maxT = 2) {
  copyBall(b, tmp); const n = maxT * SIM.HZ, side = Math.sign(px - tmp.x);
  for (let i = 1; i <= n; i++) {
    const ox = tmp.x, oy = tmp.y, oz = tmp.z; stepBall(tmp);
    if ((px - tmp.x) * side <= 0) { const k = (px - ox) / (tmp.x - ox || 1); return { t: (i - 1 + k) * SIM.DT, y: oy + (tmp.y - oy) * k, z: oz + (tmp.z - oz) * k }; }
    if (tmp.vx * side <= 0.05) return null;
  }
  return null;
}
// Ground pass that reaches distance d still moving at `arrive`. Rolling loss first, then two corrections for air drag.
export function passSpeed(d, arrive) {
  let v = Math.sqrt(arrive * arrive + 2 * B.C_ROLL * B.G * d);
  for (let k = 0; k < 2; k++) { Object.assign(tmp, newBall(), { x: -19 }); setRolling(tmp, v, 0); let s = 0; while (s < d && tmp.vx > 0.1 && tmp.x < 18) { stepBall(tmp); s = tmp.x + 19; } v += arrive - tmp.vx; }
  return v;
}
// Aim a strike of a given speed and spin so that it crosses x = px at (ty, tz). spin: side about y, top about the axis across the shot.
export function aimStrike(b, px, ty, tz, speed, side, top) {
  const dx = px - b.x; let az = Math.atan2(tz - b.z, Math.abs(dx)), el = Math.atan2(ty - b.y, Math.hypot(dx, tz - b.z)), best = null, err = 1e9;
  for (let i = 0; i < 7; i++) {
    const t = { ...b, net: 0 }; launch(t, Math.sign(dx) * Math.cos(az), Math.sin(az), el, speed, side, top);
    const c = crossX(t, px); if (!c) { el += 0.06; continue; }
    const ey = ty - c.y, ez = tz - c.z, e = Math.hypot(ey, ez); if (e < err) { err = e; best = t; } if (e < 0.02) break;
    const D = Math.max(1, Math.hypot(dx, tz - b.z)); az += 0.8 * ez * Math.cos(az) / D; el = clamp(el + 0.8 * ey / D, 0, 1.1);
  }
  if (!best) { best = { ...b }; launch(best, Math.sign(dx) * Math.cos(az), Math.sin(az), 0.1, speed, side, top); }
  return best;
}
export function launch(b, dx, dz, el, speed, side, top) {
  const c = Math.cos(el) * speed; b.vx = dx * c; b.vz = dz * c; b.vy = Math.sin(el) * speed;
  b.wx = dz * top; b.wz = -dx * top; b.wy = side; // top > 0 rolls forward, so it dips
}
