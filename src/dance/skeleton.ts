import { Bone, Object3D, Quaternion, Vector3 } from 'three';
import { BODY } from './body';
import { AT, type FlatPose } from './pose';

const RAD = Math.PI / 180;
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const RISE = 50 * RAD;
const POINT = 80 * RAD;

const q1 = new Quaternion();
const q2 = new Quaternion();
const q3 = new Quaternion();
const v1 = new Vector3();

type Side = 1 | -1;

interface LegJoints {
  hip: Object3D;
  knee: Object3D;
  ankle: Object3D;
}
interface ArmJoints {
  shoulder: Object3D;
  elbow: Object3D;
  wrist: Object3D;
}

/**
 * The dancer's joints. Has no meshes of its own, so tests can use it without a renderer.
 *
 * root: position on stage and facing. body: hip joints' midpoint, tipped by `lean`.
 */
export class Skeleton {
  readonly root = new Object3D();
  readonly body = new Object3D();
  readonly pelvis = new Bone();
  readonly waist = new Bone();
  readonly chest = new Bone();
  readonly neck = new Object3D();
  readonly legs: readonly [LegJoints, LegJoints];
  readonly arms: readonly [ArmJoints, ArmJoints];

  constructor() {
    this.root.add(this.body);
    this.pelvis.position.y = BODY.pelvis;
    this.waist.position.y = BODY.waist;
    this.chest.position.y = BODY.chest;
    this.neck.position.y = BODY.neck;
    this.body.add(this.pelvis);
    this.pelvis.add(this.waist);
    this.waist.add(this.chest);
    this.chest.add(this.neck);
    this.legs = [this.makeLeg(1), this.makeLeg(-1)];
    this.arms = [this.makeArm(1), this.makeArm(-1)];
  }

  private makeLeg(side: Side): LegJoints {
    const hip = new Object3D();
    const knee = new Object3D();
    const ankle = new Object3D();
    hip.position.x = side * BODY.hipWidth;
    knee.position.y = -BODY.thigh;
    ankle.position.y = -BODY.shin;
    this.body.add(hip);
    hip.add(knee);
    knee.add(ankle);
    return { hip, knee, ankle };
  }

  private makeArm(side: Side): ArmJoints {
    const shoulder = new Object3D();
    const elbow = new Object3D();
    const wrist = new Object3D();
    shoulder.position.set(side * BODY.shoulderWidth, BODY.shoulderHeight, 0);
    elbow.position.y = -BODY.upperArm;
    wrist.position.y = -BODY.forearm;
    this.chest.add(shoulder);
    shoulder.add(elbow);
    elbow.add(wrist);
    return { shoulder, elbow, wrist };
  }

  /** Sets every joint. Leaves `root` alone; the caller places it using `floorOffset`. */
  pose(p: FlatPose): void {
    this.body.quaternion.setFromAxisAngle(Z, -p[AT.lean + 1] * RAD).multiply(q1.setFromAxisAngle(X, p[AT.lean] * RAD));

    const [bend, side, twist] = [p[AT.spine], p[AT.spine + 1], p[AT.spine + 2]];
    for (const [joint, share] of [
      [this.pelvis, 0.3],
      [this.waist, 0.37],
      [this.chest, 0.33],
    ] as const) {
      joint.quaternion
        .setFromAxisAngle(Y, twist * share * RAD)
        .multiply(q1.setFromAxisAngle(Z, -side * share * RAD))
        .multiply(q1.setFromAxisAngle(X, bend * share * RAD));
    }
    this.neck.quaternion
      .setFromAxisAngle(Y, p[AT.head + 1] * RAD)
      .multiply(q1.setFromAxisAngle(Z, -p[AT.head + 2] * RAD))
      .multiply(q1.setFromAxisAngle(X, p[AT.head] * RAD));

    this.poseArm(0, 1, p, AT.armL);
    this.poseArm(1, -1, p, AT.armR);
    this.poseLeg(0, 1, p, AT.legL);
    this.poseLeg(1, -1, p, AT.legR);
  }

  private poseArm(index: 0 | 1, side: Side, p: FlatPose, at: number): void {
    const arm = this.arms[index];
    swing(arm.shoulder.quaternion, p[at], side * p[at + 1]).multiply(q1.setFromAxisAngle(Y, -side * p[at + 2] * RAD));
    arm.elbow.quaternion.setFromAxisAngle(X, -p[at + 3] * RAD);
  }

  private poseLeg(index: 0 | 1, side: Side, p: FlatPose, at: number): void {
    const leg = this.legs[index];
    const foot = p[at + 4];
    swing(leg.hip.quaternion, p[at], side * p[at + 1]).multiply(q1.setFromAxisAngle(Y, side * p[at + 2] * RAD));
    leg.knee.quaternion.setFromAxisAngle(X, p[at + 3] * RAD);

    const pointed = q3.setFromAxisAngle(X, POINT);
    if (foot >= 2) {
      leg.ankle.quaternion.copy(pointed);
      return;
    }
    // On the floor the foot stays level (or raised on the ball), pointing where the knee points.
    const shin = q1.copy(this.body.quaternion).multiply(leg.hip.quaternion).multiply(leg.knee.quaternion);
    v1.set(0, 0, 1).applyQuaternion(shin);
    const level = q2
      .setFromAxisAngle(Y, Math.atan2(v1.x, v1.z))
      .multiply(leg.ankle.quaternion.setFromAxisAngle(X, RISE * Math.min(1, Math.max(0, foot))));
    leg.ankle.quaternion.copy(shin.invert().multiply(level));
    if (foot > 1) leg.ankle.quaternion.slerp(pointed, foot - 1);
  }

  /**
   * Where the body must be, relative to its spot on the floor, for the lowest contact point to
   * touch the ground and the weight to be over the chosen feet. Call after `pose`.
   */
  floorOffset(p: FlatPose, out: Vector3): Vector3 {
    this.localise();
    let lowest = Infinity;
    for (const point of this.contacts()) lowest = Math.min(lowest, point);
    out.set(0, -lowest, 0);
    this.legs.forEach((leg, i) => {
      const weight = p[AT.over + i];
      v1.setFromMatrixPosition(leg.ankle.matrixWorld);
      out.x -= v1.x * weight;
      out.z -= v1.z * weight;
    });
    return out;
  }

  /** Puts the root at the origin, facing front, and refreshes every joint's matrix. */
  private localise(): void {
    this.root.position.set(0, 0, 0);
    this.root.quaternion.identity();
    this.body.position.set(0, 0, 0);
    this.root.updateMatrixWorld(true);
  }

  /** Current heights of everything that can rest on the floor: soles, knees and seat. */
  *contacts(): Generator<number> {
    for (const leg of this.legs) {
      const m = leg.ankle.matrixWorld;
      yield v1.set(0, -BODY.ankle, BODY.toe).applyMatrix4(m).y;
      yield v1.set(0, -BODY.ankle, -BODY.heel).applyMatrix4(m).y;
      yield v1.setFromMatrixPosition(leg.knee.matrixWorld).y - BODY.kneeRadius;
    }
    yield v1.setFromMatrixPosition(this.pelvis.matrixWorld).y - BODY.seatRadius;
  }
}

/** Swings a limb from hanging down: forwards and to the side together, by the shortest route. */
function swing(q: Quaternion, forward: number, towardsLeft: number): Quaternion {
  const angle = Math.hypot(forward, towardsLeft);
  if (angle < 1e-6) return q.identity();
  return q.setFromAxisAngle(v1.set(-forward / angle, 0, towardsLeft / angle), angle * RAD);
}

let measuring: Skeleton | undefined;
/** Height at which a standing pose just touches the floor. */
export function floorHeight(pose: FlatPose): number {
  measuring ??= new Skeleton();
  measuring.pose(pose);
  return measuring.floorOffset(pose, new Vector3()).y;
}
