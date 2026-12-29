// Every tunable number in the game lives here. Units: metres, seconds, kilograms, radians.
// Axes: x runs along the court (goal to goal), z across it, y is up. The centre spot is the origin.

export const SIM = { HZ: 60, DT: 1 / 60, BALL_SUBSTEPS: 4, MAX_CATCHUP: 5 };

export const COURT = {
  L: 40, W: 20, LINE: 0.08,
  GOAL_W: 3, GOAL_H: 2, GOAL_D: 1, POST_R: 0.04,
  AREA_R: 6, PENALTY: 6, SECOND_PENALTY: 10, CENTRE_R: 3, SUB_ZONE: 5,
  RUNOFF_X: 2.6, RUNOFF_Z: 2.4, BOARD_H: 0.9,
};

export const BALL = {
  R: 0.1, MASS: 0.42,               // size 4: 62-64 cm round, 400-440 g
  INERTIA: 2 / 3,                   // hollow sphere, I = k m r^2
  E_COURT: 0.53,                    // dropped from 2 m it comes back to about 0.55 m
  E_POST: 0.62, E_BOARD: 0.4,
  MU_SLIDE: 0.55,                   // grip while the surface slips
  C_ROLL: 0.1,                      // rolling deceleration = C_ROLL * g, about 1 m/s^2
  REST_V: 0.35,                     // slower impacts than this do not bounce
  AIR_RHO: 1.2, CD_SLOW: 0.45, CD_FAST: 0.22, CD_V0: 9, CD_V1: 15, // drag crisis of a real ball
  CL_MAX: 0.38, SPIN_AIR: 0.25, SPIN_FLOOR: 5, // Magnus cap; spin decay per second in air, and about the vertical on the floor
  NET_K: 1500, NET_C: 42,           // net spring and damping, per unit of ball mass
  G: 9.81,
};

export const GAUGE = {
  TAP: 0.12,                        // a shorter press is a tap: the game picks the weight
  FULL: 0.85,                       // seconds from tap to a full bar
  CURVE: 1.35,                      // power = t^CURVE, slow start and quick finish
  SWEET: 0.82,                      // above this a shot starts to rise over the bar
  STUN_FULL: 1.05, STUN_CURVE: 1.15,
};

export const KICK = {
  // speeds are [empty gauge, full gauge, tap] in m/s; wind and follow are the locked wind-up and follow-through in seconds
  pass:     { speed: [6, 16, 9], wind: 0.1, follow: 0.16, loft: 0, spin: 0 },
  through:  { speed: [7, 17, 10], wind: 0.12, follow: 0.18, loft: 0, spin: 0 },
  shoot:    { speed: [15, 27, 21], wind: 0.17, follow: 0.26, spin: 6 },
  finesse:  { speed: [13, 21, 17], wind: 0.2, follow: 0.26, spin: 52 },
  stunPass:    { speed: [12, 22, 16], wind: 0.34, follow: 0.24, loft: 0, spin: 0 },
  stunThrough: { speed: [12, 20, 15], wind: 0.36, follow: 0.24, loft: 1, spin: -30 },
  stunShoot:   { speed: [22, 33, 27], wind: 0.42, follow: 0.34, spin: 34 }, // topspin: it dips
};

export const INPUT = {
  STICK_R: 56, DEAD: 0.14, WALK: 0.4,       // stick radius in CSS px, then magnitudes 0..1
  FLICK_PX: 24, FLICK_T: 0.22,              // a button swipe this long, this soon after the press
  STICK_HI: 0.8, STICK_LO: 0.45,            // a stick flick is LO to HI
  DOUBLE_FLICK_T: 0.36,
  DASH_TAP: 0.2, SKILL_WINDOW: 0.3, SKILL_TURN: 0.6,
  BUFFER: 0.2,                              // an action waits this long for the ball to be playable
  CANCEL_ANGLE: 0.7,
};

export const MOVE = {
  WALK: 1.9, JOG: 4.7, DASH: 7.5, WITH_BALL: 0.93, JOCKEY: 3.5,
  ACCEL: 11, BRAKE: 12, DASH_CURVE: 1.5,     // accel = ACCEL * (1 - v/vmax)^(1/DASH_CURVE): strong off the mark, thin at the top
  TURN: 11, TURN_V: 2.6,                    // turn rate = TURN / (1 + v/TURN_V)
  PLANT_ANGLE: 1.75, PLANT_V: 1.6,          // sharper turns than this must brake to PLANT_V first
  RADIUS: 0.32, HEIGHT: 1.78,
};

export const DRIBBLE = {
  REACH: 0.62, KEEP: 1.35,                  // take the ball inside REACH, lose it outside KEEP
  LEAD: 0.42, LEAD_DASH: 0.72, TOUCH: 0.26, TOUCH_DASH: 0.36,
  SHARP_LEAD: 2.5, SHARP_T: 0.5, SHARP_BOOST: 1.16,
  CONTROL_V: 17,                            // a faster ball bounces off the first touch
  KICK_REACH: 0.95,
};

export const SKILL = {
  soleRoll:  { t: 0.34, min: 60, immune: 0.18 },
  doubleTap: { t: 0.36, min: 70, immune: 0.24 },
  marseille: { t: 0.58, min: 78, immune: 0.4 },
  BALL_DIST: 0.95,
};

export const DEFEND = {
  MATCHUP_R: 2.1, MATCHUP_HALF: 0.96, INTERCEPT_REACH: 0.95, // cone radius, half angle, and how far a leg gets
  JOCKEY_GAP: 1.5, STEAL_R: 0.72, TACKLE_R: 1.0, TACKLE_CD: 0.6, CHARGE_R: 0.85,
};

export const TACTICS = { SHOOT_R: 15, MARK: 0.45, AUTO_SWITCH: 3.5, AUTO_SWITCH_T: 0.35 }; // shooting range (m); how far a defender leaves the shape for a rival (0..1); hand the user a nearer defender after this gap and delay
export const KEEPER = { REACT: 0.14, SPEED: 3.4, DIVE: 6.2, REACH: 0.42, CATCH_V: 13, OUT: 1.6, HOLD: 0.9 };

export const RULES = {
  HALF: 180, BREAK: 5,                      // ball-in-play seconds per half (the real one is 1200), and the pause between halves
  LIMIT: 4, FREE: 8,                        // the four-second rule; kick-offs and penalties have no limit, the computer takes them after FREE
  KEEP: 4,                                  // the keeper may hold the ball this long in the own half
  RIVALS: 5, RIVALS_KICKOFF: 3,             // metres
  FOULS: 5,                                 // direct-free-kick fouls a team may make per half; the next one is a 10 m kick
  SHORT: 0.1,                               // a sending-off costs this share of a half (2 of 20 minutes), or until a goal goes in
  MIN_MEN: 3,                               // fewer players than this and the match is over
  WALL: 14,                                 // a free kick closer than this gets a wall of two
  DEAD: { line: 0.7, foul: 1.7, card: 2.5 },// pause between the whistle and the restart
};
export const FOUL = {                       // chance that a challenge is a foul, and how bad it is
  MISS: 0.17, WON: 0.05, BEHIND: 0.3, SPEED: 0.03, CHARGE: 0.03, BEHIND_A: 2.1, // per failed or won tackle; added from behind; added per m/s; shoulder charge; angle that counts as behind
  YELLOW: 0.93, RED: 1.27,                  // severity = 0.4 from behind + 0.07 per m/s + up to 0.5 of luck
  LAST_MAN_R: 14,                           // stopping a player who is through on goal inside this range
};
export const FITNESS = { DRAIN: 0.95, REST: 1.6, SUB_AT: 0.5, SUB_GAIN: 0.25 }; // per half at a steady jog; recovery per half on the bench; when the coach acts

// ---------- picture ----------
export const LOOK = {
  COURT_ROUGH: 0.24, COURT_ROUGH_SCUFF: 0.34, // polished coat, and how much rougher a scuff gets
  COURT_F0: 0.045, REFLECT: 1.15,             // polyurethane reflects 4.5% head on; gain on the mirror
  REFLECT_LOD: 5.2,                           // mirror mip = roughness * this
  TEX_M: 4, TEX_PX: 1024,                     // court texture tile
  EXPOSURE: 0.82, BLOOM_T: 1.1, BLOOM_KNEE: 0.5, BLOOM: 0.16,
  FOG: 0.0045, SHAFT: 0.03,                   // haze per metre, light-shaft strength
  DRS: [1, 0.88, 0.76, 0.66, 0.56], DRS_SLOW: 18.4, DRS_FAST: 17.1, // render scales; frame ms that moves down or up
};
