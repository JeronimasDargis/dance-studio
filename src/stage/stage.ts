import { Color, NeutralToneMapping, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import type { Placement } from '../dance/director';
import type { StudentProfile } from '../data/students';
import { Figure } from './figure';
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
  private readonly camera = new PerspectiveCamera(28, 1, 0.1, 160);
  private readonly studio = buildStudio();
  private readonly theatre = buildTheatre();
  private readonly resize = new ResizeObserver(() => this.fit());
  private figures: Figure[] = [];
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
    this.cast = cast;
    this.figures = cast.map((c) => new Figure(c.look));
    for (const f of this.figures) this.scene.add(f.group);
  }

  place(index: number, placement: Placement): void {
    this.figures[index]?.apply(placement);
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
