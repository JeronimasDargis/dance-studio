import { Color, NeutralToneMapping, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import type { Placement } from '../dance/director';
import type { StudentProfile } from '../data/students';
import { Figure } from './figure';
import { makeRing } from './ring';
import { buildStudio, buildTheatre, type Backdrop } from './scenery';

export interface Shot {
  /** Centre of interest across the stage, and its height. */
  x: number;
  y: number;
  /** Width and height in metres that must stay in frame at the dancers. */
  width: number;
  height: number;
  /** Camera height. */
  from: number;
  /** Goes higher than `from` if that is what it takes to look down this steeply: metres up for each metre back. */
  tilt?: number;
}

/** The one 3D view in the game. Screens borrow its canvas rather than each making their own. */
export class Stage {
  readonly canvas: HTMLCanvasElement;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(28, 1, 0.8, 160);
  private readonly studio = buildStudio();
  private readonly theatre = buildTheatre();
  private readonly resize = new ResizeObserver(() => this.fit());
  private figures: Figure[] = [];
  private rings: ReturnType<typeof makeRing>[] = [];
  private cast: readonly StudentProfile[] = [];
  private readonly point = new Vector3();

  constructor() {
    this.renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: false });
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'stage-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.scene.add(this.studio.group, this.theatre.group);
    this.setPlace('studio');
  }

  /** Moves the canvas into a container and keeps it the same size. */
  mount(container: HTMLElement): void {
    this.resize.disconnect();
    container.prepend(this.canvas);
    this.resize.observe(container);
    this.fit();
  }

  setPlace(place: 'studio' | Backdrop): void {
    const inStudio = place === 'studio';
    this.studio.group.visible = inStudio;
    this.theatre.group.visible = !inStudio;
    this.scene.background = new Color(inStudio ? '#cfdbe6' : '#0d0912');
    this.renderer.toneMappingExposure = inStudio ? 0.82 : 0.95;
    if (!inStudio) this.theatre.setBackdrop(place);
  }

  /** Makes room for a big team: metres added to each side of the theatre, and to the depth of the studio. Shadows reach further in both. */
  setRoom(wider: number, deeper: number): void {
    this.theatre.widen(wider, deeper);
    this.studio.deepen(deeper);
  }

  setCast(cast: readonly StudentProfile[]): void {
    if (cast.length === this.cast.length && cast.every((c, i) => c === this.cast[i])) return;
    for (const f of this.figures) {
      this.scene.remove(f.group);
      f.dispose();
    }
    for (const ring of this.rings) {
      this.scene.remove(ring);
      ring.geometry.dispose();
      ring.material.dispose();
    }
    this.rings = cast.map(makeRing);
    for (const ring of this.rings) this.scene.add(ring);
    this.cast = cast;
    this.figures = cast.map((c) => new Figure(c));
    for (const f of this.figures) this.scene.add(f.group);
  }

  place(index: number, placement: Placement): void {
    this.figures[index]?.apply(placement);
    const ring = this.rings[index];
    if (!ring) return;
    ring.position.x = placement.x;
    ring.position.z = placement.z;
  }

  /** Takes a dancer off the floor, or brings them back. */
  show(index: number, here: boolean): void {
    const figure = this.figures[index];
    if (figure) figure.group.visible = here;
  }

  /** Lights the floor under a dancer: 0 is off, 1 is full. */
  light(index: number, strength: number): void {
    const ring = this.rings[index];
    ring.visible = strength > 0.01;
    ring.material.opacity = strength;
    ring.scale.setScalar(0.8 + 0.2 * strength);
  }

  render(shot: Shot): void {
    const half = Math.tan((this.camera.fov * Math.PI) / 360);
    const distance = Math.max(shot.height / 2 / half, shot.width / 2 / (half * this.camera.aspect));
    this.camera.position.set(shot.x, Math.max(shot.from, (shot.tilt ?? 0) * distance), distance);
    this.camera.lookAt(shot.x, shot.y, 0);
    this.renderer.render(this.scene, this.camera);
  }

  /** Where a dancer's head is on the canvas, in CSS pixels. */
  headOnScreen(index: number): { x: number; y: number } {
    const p = this.figures[index].headTo(this.point);
    p.y += 0.36;
    p.project(this.camera);
    return { x: ((p.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - p.y) / 2) * this.canvas.clientHeight };
  }

  /** The floor under a dancer, on the canvas, in CSS pixels. */
  feetOnScreen(index: number): { x: number; y: number } {
    const { x, z } = this.figures[index].group.position;
    this.point.set(x, 0, z).project(this.camera);
    return { x: ((this.point.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - this.point.y) / 2) * this.canvas.clientHeight };
  }

  /** Whoever is at a point on the canvas, or nobody if it is not on or near anyone. */
  dancerAt(x: number, y: number): number | null {
    let best: { index: number; far: number } | null = null;
    this.figures.forEach((figure, index) => {
      if (!figure.group.visible) return;
      const head = this.headOnScreen(index);
      const feet = this.feetOnScreen(index);
      const tall = feet.y - head.y;
      const past = Math.max(0, head.y - 22 - y, y - feet.y - 10);
      const far = Math.hypot(x - (head.x + feet.x) / 2, past);
      if (far < Math.max(24, tall * 0.28) && (!best || far < best.far)) best = { index, far };
    });
    return (best as { index: number } | null)?.index ?? null;
  }

  private fit(): void {
    const box = this.canvas.parentElement;
    if (!box || !box.clientWidth || !box.clientHeight) return;
    this.renderer.setSize(box.clientWidth, box.clientHeight);
    this.camera.aspect = box.clientWidth / box.clientHeight;
    this.camera.updateProjectionMatrix();
    this.onResize?.();
  }

  /** Resizing clears the canvas, so whoever is drawing should draw again. */
  onResize?: () => void;
}
