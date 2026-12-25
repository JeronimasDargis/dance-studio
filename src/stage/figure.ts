import {
  BufferGeometry, CapsuleGeometry, CatmullRomCurve3, CylinderGeometry, Float32BufferAttribute, Group, Mesh,
  Skeleton as SkinSkeleton, SkinnedMesh, SphereGeometry, TorusGeometry, TubeGeometry, Uint16BufferAttribute, Vector3, type Material, type Object3D,
} from 'three';
import { BODY } from '../dance/body';
import type { Placement } from '../dance/director';
import { smooth } from '../dance/pose';
import { Skeleton } from '../dance/skeleton';
import type { StudentProfile } from '../data/students';
import { cloth, plain } from './cloth';

/** A horizontal slice of the torso: height above the pelvis, half width, half depth. */
type Ring = readonly [number, number, number];
/** The bare body, from between the legs up to the neck. Clothes are the same shape, a little further out. */
const TRUNK: readonly Ring[] = [
  [-0.115, 0.012, 0.012], [-0.105, 0.05, 0.05], [-0.075, 0.092, 0.08], [-0.03, 0.119, 0.098], [0.015, 0.118, 0.096], [0.05, 0.109, 0.088],
  [0.11, 0.099, 0.081], [0.17, 0.097, 0.079], [0.24, 0.107, 0.085], [0.31, 0.122, 0.092], [0.37, 0.134, 0.092],
  [0.42, 0.146, 0.083], [0.455, 0.152, 0.071], [0.482, 0.14, 0.06], [0.5, 0.108, 0.053], [0.512, 0.068, 0.048], [0.518, 0.036, 0.036],
];

/** The body's half width and half depth at any height. */
function girth(y: number): readonly [number, number] {
  const i = Math.min(TRUNK.length - 1, Math.max(1, TRUNK.findIndex((r) => r[0] >= y)));
  const [[low, w0, d0], [high, w1, d1]] = [TRUNK[i - 1], TRUNK[i]];
  const t = (y - low) / (high - low);
  return [w0 + (w1 - w0) * t, d0 + (d1 - d0) * t];
}

/**
 * Cloth wrapped round the body between two heights, `gap` metres out from the skin. Its edges turn in to the
 * body, so there is never a hole to see through. `loose` holds it off the waist, as a shirt hangs.
 */
function wrap(from: number, to: number, gap = 0, loose = 0): Ring[] {
  const heights = [from, ...TRUNK.map((r) => r[0]).filter((y) => y > from + 0.01 && y < to - 0.01), to];
  const rings = heights.map((y): Ring => {
    const [width, depth] = girth(y);
    return [y, Math.max(width + gap, y < 0.4 ? loose : 0), Math.max(depth + gap, y < 0.4 ? loose * 0.8 : 0)];
  });
  const edge = (y: number): Ring => [y, girth(y)[0] * 0.95, girth(y)[1] * 0.95];
  return gap ? [edge(from), ...rings, edge(to)] : rings;
}
const AROUND = 32;

function torsoGeometry(rings: readonly Ring[]): BufferGeometry {
  const [position, bones, weights, index]: number[][] = [[], [], [], []];
  const waistAt = BODY.waist;
  const chestAt = BODY.waist + BODY.chest;
  rings.forEach(([y, width, depth], r) => {
    const toWaist = smooth((y - waistAt + 0.07) / 0.14);
    const toChest = smooth((y - chestAt + 0.09) / 0.18);
    for (let i = 0; i < AROUND; i++) {
      const a = (i / AROUND) * Math.PI * 2;
      position.push(Math.cos(a) * width, y, Math.sin(a) * depth);
      bones.push(0, 1, 2, 0);
      weights.push(1 - toWaist, toWaist * (1 - toChest), toWaist * toChest, 0);
      if (r === 0) continue;
      const [here, next] = [r * AROUND + i, r * AROUND + ((i + 1) % AROUND)];
      index.push(here - AROUND, here, next, here - AROUND, next, next - AROUND);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(bones, 4));
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** A simple 3D dancer: a skeleton dressed in simple rounded shapes. */
export class Figure {
  readonly group = new Group();
  private readonly skeleton = new Skeleton();

  private readonly look: StudentProfile['look'];

  constructor(private readonly profile: StudentProfile) {
    const { look } = profile;
    this.look = look;
    this.group.add(this.skeleton.root);
    this.group.scale.setScalar(look.height);
    this.dress();
  }

  apply(p: Placement): void {
    const scale = this.look.height;
    this.skeleton.pose(p.pose);
    this.skeleton.root.rotation.y = (p.yaw * Math.PI) / 180;
    this.group.position.set(p.x, p.y * scale, p.z);
  }

  /** Top of the head in world space, for name tags. */
  headTo<T extends { setFromMatrixPosition(m: Object3D['matrixWorld']): T }>(out: T): T {
    return out.setFromMatrixPosition(this.skeleton.neck.matrixWorld);
  }

  dispose(): void {
    this.group.traverse((o) => {
      if (o instanceof Mesh) {
        (o.geometry as BufferGeometry).dispose();
        if (o instanceof SkinnedMesh) o.skeleton.dispose();
        (o.material as Material).dispose();
      }
    });
  }

  private dress(): void {
    const { look, skeleton: s, profile: { uniform } } = this;
    const skin = plain(look.skin);
    const hair = plain(look.hair, 0.9, 0.35);
    const black = cloth('black');
    const bottoms = cloth(uniform.colour);
    const { top, legs, socks } = uniform;

    // Skin is only drawn where it shows, so a fold can never push it through the cloth.
    if (top === 'shirt') {
      this.addTorso(wrap(-0.115, 0.06, 0.004), bottoms);
      this.addTorso(wrap(0.028, 0.505, 0.008, 0.114), black);
    } else if (top === 'crop') {
      this.addTorso(wrap(-0.115, 0.09, 0.003), bottoms);
      this.addTorso(wrap(0.07, 0.29), skin);
      this.addTorso(wrap(0.262, 0.49, 0.005), black);
    } else {
      this.addTorso(wrap(-0.115, 0.05, 0.005), bottoms);
      this.addTorso(wrap(0.03, 0.405, 0.004), black);
      this.addTorso(wrap(0.38, 0.518), skin);
      for (const side of [1, -1]) this.addStrap(side, black);
    }
    if (top !== 'leotard') this.addTorso(wrap(0.47, 0.518), skin);
    add(s.chest, new CylinderGeometry(0.04, 0.046, 0.13, 16), skin, [0, 0.21, 0]);

    // Head: the face is marked just enough to read which way it is looking.
    add(s.neck, new SphereGeometry(0.108, 28, 22), skin, [0, 0.115, 0.005], [0.9, 1.1, 0.98]);
    add(s.neck, new SphereGeometry(0.016, 12, 10), skin, [0, 0.1, 0.112]);
    const ink = plain('#20161a');
    for (const side of [1, -1]) add(s.neck, new SphereGeometry(0.0125, 10, 8), ink, [side * 0.038, 0.125, 0.098]);
    this.addHair(hair);
    if (look.band) {
      const band = add(s.neck, new TorusGeometry(0.111, 0.0085, 10, 40), plain(look.band), [0, 0.172, -0.004], [0.93, 1, 2.2], 0, Math.PI / 2 - 0.32);
      band.receiveShadow = false;
    }

    s.arms.forEach((arm) => {
      const shirt = top === 'shirt';
      add(arm.shoulder, new SphereGeometry(shirt ? 0.054 : 0.047, 18, 14), top === 'leotard' ? skin : black, [0, -0.004, 0]);
      if (shirt) limb(arm.shoulder, 0.053, 0.056, 0.155, black);
      limb(arm.shoulder, 0.036, 0.031, BODY.upperArm, skin);
      add(arm.elbow, new SphereGeometry(0.032, 14, 10), skin);
      limb(arm.elbow, 0.031, 0.022, BODY.forearm, skin);
      add(arm.wrist, new SphereGeometry(0.03, 14, 10), skin, [0, -0.045, 0], [0.55, 1.6, 0.95]);
    });

    const sock = plain('#f6f5f1');
    s.legs.forEach((leg) => {
      if (legs === 'shorts') {
        // Loose and nearly to the knee over a shirt, short and close under a leotard or crop top.
        const loose = top === 'shirt';
        add(leg.hip, new SphereGeometry(loose ? 0.081 : 0.079, 18, 14), bottoms);
        if (loose) limb(leg.hip, 0.081, 0.084, 0.27, bottoms);
        else limb(leg.hip, 0.079, 0.0715, 0.15, bottoms);
        limb(leg.hip, 0.074, 0.05, BODY.thigh, skin);
        add(leg.knee, new SphereGeometry(0.051, 16, 12), skin);
        limb(leg.knee, 0.05, 0.032, BODY.shin, skin);
      } else {
        // Trousers fall nearly straight. Leggings follow the leg and stop above the ankle.
        const [hip, knee, hem, length] = legs === 'trousers' ? [0.081, 0.059, 0.056, 0.372] : [0.076, 0.051, 0.0365, 0.335];
        add(leg.hip, new SphereGeometry(hip, 18, 14), bottoms);
        limb(leg.hip, hip - 0.001, knee, BODY.thigh, bottoms);
        add(leg.knee, new SphereGeometry(knee, 16, 12), bottoms);
        limb(leg.knee, knee, hem, length, bottoms);
        add(leg.knee, new CylinderGeometry(0.035, 0.032, 0.1, 16), skin, [0, 0.05 - BODY.shin, 0]);
      }
      const foot = socks ? sock : skin;
      if (socks) add(leg.knee, new CylinderGeometry(0.041, 0.036, 0.13, 16), sock, [0, 0.065 - BODY.shin, 0]);
      add(leg.ankle, new SphereGeometry(0.036, 14, 10), foot);
      add(leg.ankle, new CapsuleGeometry(0.031, 0.135, 8, 14), foot, [0, -0.034, 0.052], [1.05, 1, 0.98], 0, Math.PI / 2);
    });
  }

  /** A leotard's shoulder strap, lying on the skin from the front over to the back. */
  private addStrap(side: number, material: Material): void {
    const x = 0.074;
    const rise = [0.395, 0.42, 0.45, 0.475, 0.493];
    const lie = (y: number, face: number) => {
      const [width, depth] = girth(y);
      return new Vector3(side * x, y, face * depth * Math.sqrt(Math.max(0, 1 - (x / width) ** 2)));
    };
    const over = new Vector3(side * x, 0.512, 0);
    const path = new CatmullRomCurve3([...rise.map((y) => lie(y, 1)), over, ...rise.reverse().map((y) => lie(y, -1))]);
    // Everything above the ribs moves with the chest, so the strap can hang from it directly.
    add(this.skeleton.chest, new TubeGeometry(path, 28, 0.0125, 8), material, [0, -BODY.waist - BODY.chest, 0]);
  }

  /** One smooth surface that bends with the pelvis, waist and chest. */
  private addTorso(rings: readonly Ring[], material: Material): void {
    const { root, body, pelvis, waist, chest } = this.skeleton;
    const mesh = new SkinnedMesh(torsoGeometry(rings), material);
    mesh.position.y = BODY.pelvis;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    body.add(mesh);
    root.updateMatrixWorld(true);
    mesh.bind(new SkinSkeleton([pelvis, waist, chest]));
  }

  private addHair(hair: Material): void {
    const { neck } = this.skeleton;
    // A cap tipped back so the face stays clear.
    const cap = add(neck, new SphereGeometry(0.118, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.52), hair, [0, 0.128, -0.008], [0.93, 1.06, 1]);
    cap.rotation.x = -0.42;
    switch (this.look.hairStyle) {
      case 'bun':
        add(neck, new SphereGeometry(0.052, 18, 14), hair, [0, 0.235, -0.055]);
        break;
      case 'ponytail':
        add(neck, new SphereGeometry(0.03, 14, 10), hair, [0, 0.18, -0.115]);
        add(neck, new CapsuleGeometry(0.032, 0.15, 8, 14), hair, [0, 0.09, -0.155], [1, 1, 0.8], 0, 0.25);
        break;
      case 'curls':
        for (let i = 0; i < 22; i++) {
          // Even spread over the back and top of the head.
          const y = 1 - (i / 21) * 1.25;
          const r = Math.sqrt(Math.max(0, 1 - y * y));
          const a = i * 2.4;
          const z = Math.sin(a) * r;
          if (z > 0.35 && y < 0.75) continue;
          add(neck, new SphereGeometry(0.047, 12, 10), hair, [Math.cos(a) * r * 0.105, 0.135 + y * 0.105, z * 0.105 - 0.015]);
        }
        break;
      case 'bob':
        // Falls to the jaw at the back and sides.
        add(neck, new SphereGeometry(0.122, 26, 16, Math.PI * 0.94, Math.PI * 1.12, Math.PI * 0.3, Math.PI * 0.42), hair, [0, 0.1, -0.012], [0.98, 1.12, 0.98]).rotation.y = 0;
        for (const side of [1, -1]) add(neck, new CapsuleGeometry(0.03, 0.08, 6, 12), hair, [side * 0.1, 0.085, -0.01], [0.6, 1, 1.3]);
        add(neck, new CapsuleGeometry(0.05, 0.1, 6, 14), hair, [0, 0.08, -0.085], [1.7, 1, 0.7], Math.PI / 2);
        break;
      case 'plaits':
        for (const side of [1, -1]) {
          [0.085, 0.045, 0.005, -0.03].forEach((y, i) => add(neck, new SphereGeometry(0.027 - i * 0.003, 12, 10), hair, [side * (0.105 + i * 0.004), y, -0.035]));
        }
        break;
      case 'long':
        // Straight down the back, past the shoulders.
        for (const side of [1, -1]) add(neck, new CapsuleGeometry(0.028, 0.1, 6, 12), hair, [side * 0.1, 0.08, -0.03], [0.6, 1, 1.3]);
        add(neck, new CapsuleGeometry(0.052, 0.2, 8, 16), hair, [0, 0.01, -0.095], [1.75, 1, 0.65]);
        break;
      case 'afro':
        add(neck, new SphereGeometry(0.158, 28, 20), hair, [0, 0.175, -0.052], [1.04, 1, 0.92]);
        break;
      case 'quiff':
        // Swept up and back from the forehead.
        [[-0.05, 0.215, 0.06], [0, 0.235, 0.062], [0.05, 0.225, 0.055], [-0.025, 0.25, 0.015], [0.03, 0.25, 0.01]].forEach(([x, y, z]) => add(neck, new SphereGeometry(0.046, 14, 12), hair, [x, y, z], [1, 1, 1.15]));
        break;
      case 'bowl':
        // One length all round, with a straight fringe.
        add(neck, new SphereGeometry(0.127, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.41), hair, [0, 0.135, 0.002], [0.98, 0.98, 1.02]);
        add(neck, new CylinderGeometry(0.123, 0.12, 0.1, 28, 1, true, Math.PI * 0.3, Math.PI * 1.4), hair, [0, 0.122, 0]);
        break;
      case 'puffs':
        for (const side of [1, -1]) add(neck, new SphereGeometry(0.07, 18, 14), hair, [side * 0.1, 0.225, -0.03]);
        break;
      case 'crop':
        add(neck, new SphereGeometry(0.06, 16, 12), hair, [0.015, 0.215, 0.045], [1.25, 0.6, 1]);
        break;
    }
  }
}

function add(
  parent: Object3D,
  geometry: BufferGeometry,
  material: Material,
  position: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1],
  rollZ = 0,
  pitchX = 0,
): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  mesh.rotation.set(pitchX, 0, rollZ);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** A tapered limb hanging down from a joint. */
function limb(joint: Object3D, from: number, to: number, length: number, material: Material): void {
  add(joint, new CylinderGeometry(from, to, length, 18), material, [0, -length / 2, 0]);
}
