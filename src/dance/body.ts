/** Body measurements in metres, for a dancer of average height. */
export const BODY = {
  hipWidth: 0.09,
  thigh: 0.42,
  shin: 0.41,
  /** Ankle joint to the sole. */
  ankle: 0.065,
  toe: 0.155,
  heel: 0.05,
  /** Hip joints up to the middle of the pelvis. */
  pelvis: 0.05,
  waist: 0.1,
  chest: 0.21,
  neck: 0.2,
  head: 0.17,
  shoulderWidth: 0.165,
  shoulderHeight: 0.15,
  upperArm: 0.27,
  forearm: 0.25,
  hand: 0.1,
  kneeRadius: 0.055,
  seatRadius: 0.12,
} as const;

export const LEG_LENGTH = BODY.thigh + BODY.shin;
