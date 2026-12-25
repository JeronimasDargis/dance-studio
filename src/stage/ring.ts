import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';

/** Radius of the ring on the floor, in metres. */
const RADIUS = 0.62;
let texture: CanvasTexture | undefined;

/** A pale band with a dark edge on each side, so it stands out by its shape on a light floor and a dark one alike. */
function drawRing(): CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const pen = canvas.getContext('2d')!;
  const glow = pen.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  const stops: [number, string][] = [[0, 'rgba(255,240,190,0.22)'], [0.5, 'rgba(255,240,190,0.3)'], [0.6, 'rgba(46,18,30,0.75)'], [0.67, 'rgba(255,248,214,1)'], [0.83, 'rgba(255,248,214,1)'], [0.9, 'rgba(46,18,30,0.75)'], [1, 'rgba(46,18,30,0)']];
  for (const [at, colour] of stops) glow.addColorStop(at, colour);
  pen.fillStyle = glow;
  pen.fillRect(0, 0, size, size);
  const made = new CanvasTexture(canvas);
  made.colorSpace = SRGBColorSpace;
  return made;
}

/** The light under a dancer who has slipped. It is the same whatever they did. */
export function makeRing(): Mesh<PlaneGeometry, MeshBasicMaterial> {
  texture ??= drawRing();
  const ring = new Mesh(new PlaneGeometry(RADIUS * 2, RADIUS * 2), new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false, opacity: 0 }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.015;
  ring.visible = false;
  return ring;
}
