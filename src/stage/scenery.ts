import {
  BoxGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight, DoubleSide, Group, HemisphereLight, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, SpotLight, SRGBColorSpace,
} from 'three';

/** Colours thrown on the backdrop: top, then horizon. */
export type Backdrop = readonly [string, string];

/** A bright rehearsal room: sprung wooden floor, pale wall, mirror and barre. */
export function buildStudio(): { group: Group; deepen(metres: number): void } {
  const group = new Group();
  /** Everything on the back wall. */
  const back = new Group();
  group.add(back);
  group.add(floor('#d9b58a', '#c79f72'));

  const wall = new Mesh(new PlaneGeometry(40, 9), new MeshStandardMaterial({ color: '#cfdbe6', roughness: 1 }));
  wall.position.set(0, 4.5, -3.4);
  wall.receiveShadow = true;
  back.add(wall);
  const skirting = new Mesh(new BoxGeometry(40, 0.16, 0.05), new MeshStandardMaterial({ color: '#f4f7fa' }));
  skirting.position.set(0, 0.08, -3.36);
  back.add(skirting);

  // Tall mirrors, suggested by a soft gradient rather than a real reflection.
  const glass = new MeshBasicMaterial({ map: gradient(['#dfeaf4', '#b4c8dc', '#cfdeea']), toneMapped: false });
  const frame = new MeshStandardMaterial({ color: '#f4f7fa', roughness: 0.6 });
  for (let i = -6; i <= 6; i++) {
    const surround = new Mesh(new BoxGeometry(2.36, 2.56, 0.04), frame);
    surround.position.set(i * 2.5, 1.62, -3.37);
    const mirror = new Mesh(new PlaneGeometry(2.24, 2.44), glass);
    mirror.position.set(i * 2.5, 1.62, -3.34);
    back.add(surround, mirror);
  }

  const wood = new MeshStandardMaterial({ color: '#a8703f', roughness: 0.5 });
  const barre = new Mesh(new CylinderGeometry(0.028, 0.028, 34, 12), wood);
  barre.rotation.z = Math.PI / 2;
  barre.position.set(0, 1.02, -3.08);
  barre.castShadow = true;
  back.add(barre);
  for (let i = -6; i <= 6; i++) {
    const bracket = new Mesh(new CylinderGeometry(0.014, 0.014, 0.28, 8), wood);
    bracket.rotation.x = Math.PI / 2;
    bracket.position.set(i * 2.5 + 1.25, 1.02, -3.22);
    back.add(bracket);
  }

  group.add(new HemisphereLight('#ffffff', '#d8b894', 1.9));
  const sun = new DirectionalLight('#fff3e0', 2.4);
  sun.position.set(-4, 7, 6);
  const reach = shadows(sun);
  group.add(sun);
  return {
    group,
    deepen(metres) {
      back.position.z = -metres;
      reach(metres > 2);
    },
  };
}

/** A dark theatre with a lit backdrop, so every line of the body reads clearly. */
export function buildTheatre(): { group: Group; setBackdrop(colours: Backdrop): void; widen(metres: number, deeper: number): void } {
  const group = new Group();
  group.add(floor('#5a4038', '#4d352f'));

  const backdropMaterial = new MeshBasicMaterial({ toneMapped: false });
  const backdrop = new Mesh(new PlaneGeometry(24, 4.6), backdropMaterial);
  backdrop.position.set(0, 2.3, -4.6);
  group.add(backdrop);

  const velvet = new MeshStandardMaterial({ color: '#b01c40', roughness: 0.9, side: DoubleSide });
  const wings: { curtain: Mesh; side: number; x: number }[] = [];
  for (const side of [-1, 1]) {
    for (const [x, z] of [[6.9, -3], [7.9, -1.3], [9.2, 0.8]] as const) {
      const curtain = new Mesh(folds(3.4, 9), velvet);
      curtain.position.set(side * x, 4.5, z);
      curtain.receiveShadow = true;
      group.add(curtain);
      wings.push({ curtain, side, x });
    }
  }
  const pelmet = new Mesh(folds(26, 6), velvet);
  pelmet.position.set(0, 6.7, -2.7);
  group.add(pelmet);

  group.add(new HemisphereLight('#e6e9ff', '#8a5a4a', 1.7));
  const key = new DirectionalLight('#fff1dc', 2.3);
  key.position.set(-3, 8, 8);
  const reach = shadows(key);
  group.add(key);
  for (const [x, colour] of [[-7, '#ff9a6b'], [7, '#7aa2ff']] as const) {
    const wing = new SpotLight(colour, 160, 26, 0.6, 0.8);
    wing.position.set(x, 5, -2.5);
    wing.target.position.set(0, 0.9, 0);
    group.add(wing, wing.target);
  }
  return {
    group,
    setBackdrop([top, horizon]) {
      backdropMaterial.map?.dispose();
      backdropMaterial.map = gradient([top, mix(top, horizon, 0.45), horizon]);
      backdropMaterial.needsUpdate = true;
    },
    widen(metres, deeper) {
      reach(deeper > 2);
      for (const { curtain, side, x } of wings) curtain.position.x = side * (x + metres);
      backdrop.scale.x = pelmet.scale.x = 1 + metres / 9;
    },
  };
}

/** Gives a light shadows, and a way to cover more floor for a crowd, which makes them a little softer. */
function shadows(light: DirectionalLight): (crowd: boolean) => void {
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  light.shadow.radius = 5;
  light.shadow.bias = -0.0006;
  light.shadow.normalBias = 0.045;
  const reach = (crowd: boolean) => {
    const more = crowd ? 1.3 : 1;
    Object.assign(light.shadow.camera, { left: -8 * more, right: 8 * more, top: 6 * more, bottom: -5 * more, near: 1, far: 24 });
    light.shadow.camera.updateProjectionMatrix();
  };
  reach(false);
  return reach;
}

/** Boards running towards the audience, with staggered joints. */
function floor(light: string, dark: string): Mesh {
  const size = 1024;
  const boards = 16;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  const [a, b] = [new Color(light), new Color(dark)];
  const tone = (n: number) => `#${a.clone().lerp(b, n).getHexString()}`;
  const width = size / boards;
  for (let i = 0; i < boards; i++) {
    const joint = ((i * 389) % size) | 0;
    g.fillStyle = tone(((i * 7) % 10) / 10);
    g.fillRect(i * width, 0, width, joint);
    g.fillStyle = tone(((i * 3 + 4) % 10) / 10);
    g.fillRect(i * width, joint, width, size - joint);
    g.fillStyle = tone(1.5);
    g.fillRect(i * width, 0, 2, size);
    g.fillRect(i * width, joint, width, 2);
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.set(16, 10);
  map.anisotropy = 16;
  const mesh = new Mesh(new PlaneGeometry(40, 40), new MeshStandardMaterial({ map, roughness: 0.62 }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.z = 15;
  mesh.receiveShadow = true;
  return mesh;
}

function folds(width: number, height: number): PlaneGeometry {
  const geometry = new PlaneGeometry(width, height, Math.ceil(width * 14), 1);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 9) * 0.13 + Math.sin(p.getX(i) * 4.1) * 0.05);
  geometry.computeVertexNormals();
  return geometry;
}

function gradient(stops: readonly string[]): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 256;
  const g = canvas.getContext('2d')!;
  const fill = g.createLinearGradient(0, 0, 0, 256);
  stops.forEach((c, i) => fill.addColorStop(i / (stops.length - 1), c));
  g.fillStyle = fill;
  g.fillRect(0, 0, 4, 256);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

const mix = (a: string, b: string, amount: number) => `#${new Color(a).lerp(new Color(b), amount).getHexString()}`;
