import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const BACKGROUND_COLOR = 0x120e1c; // --bg-900

export class Viewer {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly controls: OrbitControls;

  private readonly container: HTMLElement;
  private readonly resizeObserver: ResizeObserver;
  private current: THREE.Object3D | null = null;
  private rafId = 0;
  private disposed = false;
  private cameraAnim: {
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
    start: number;
    duration: number;
  } | null = null;
  private pulseAnim: {
    start: number;
    duration: number;
    center: THREE.Vector3;
    basePos: THREE.Vector3;
  } | null = null;

  constructor(container: HTMLElement) {
    this.container = container;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(BACKGROUND_COLOR);

    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 10000);
    this.camera.position.set(120, 120, 120);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(this.renderer.domElement);

    const ambient = new THREE.AmbientLight(0xffffff, 0.5);
    const directional = new THREE.DirectionalLight(0xffffff, 1.0);
    directional.position.set(5, 10, 7);
    this.scene.add(ambient, directional);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();

    const loop = () => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(loop);
      this.updateAnimations(performance.now());
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  /** Reemplaza el modelo actual por object3D y encuadra la cámara. */
  setObject(object3D: THREE.Object3D): void {
    if (this.current) {
      this.scene.remove(this.current);
      disposeObject3D(this.current);
    }
    this.current = object3D;
    this.cameraAnim = null;
    this.pulseAnim = null;
    this.scene.add(object3D);
    this.frameObject(object3D);
  }

  /** Anima la cámara y el punto de mira hasta point (centroide de una zona). */
  focusOn(point: THREE.Vector3, durationMs = 500): void {
    const toTarget = point.clone();
    const dir = this.camera.position.clone().sub(this.controls.target);
    if (dir.lengthSq() < 1e-9) dir.set(1, 0.8, 1);
    const distance = Math.max(dir.length() * 0.75, 1);
    dir.normalize();
    const toPos = toTarget.clone().addScaledVector(dir, distance);
    this.cameraAnim = {
      fromPos: this.camera.position.clone(),
      toPos,
      fromTarget: this.controls.target.clone(),
      toTarget,
      start: performance.now(),
      duration: durationMs,
    };
  }

  /** Resalta el modelo temporalmente: escala 1.1 alrededor de su centro y vuelve. */
  pulseCurrent(durationMs = 450): void {
    if (!this.current) return;
    const box = new THREE.Box3().setFromObject(this.current);
    if (box.isEmpty()) return;
    this.pulseAnim = {
      start: performance.now(),
      duration: durationMs,
      center: box.getCenter(new THREE.Vector3()),
      basePos: this.current.position.clone(),
    };
  }

  private updateAnimations(now: number): void {
    if (this.cameraAnim) {
      const anim = this.cameraAnim;
      const t = Math.min(Math.max((now - anim.start) / anim.duration, 0), 1);
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      this.camera.position.lerpVectors(anim.fromPos, anim.toPos, ease);
      this.controls.target.lerpVectors(anim.fromTarget, anim.toTarget, ease);
      if (t >= 1) this.cameraAnim = null;
    }
    if (this.pulseAnim && this.current) {
      const anim = this.pulseAnim;
      const t = Math.min(Math.max((now - anim.start) / anim.duration, 0), 1);
      const scale = 1 + 0.1 * Math.sin(Math.PI * t);
      this.current.scale.setScalar(scale);
      this.current.position
        .copy(anim.basePos)
        .addScaledVector(anim.center.clone().sub(anim.basePos), 1 - scale);
      if (t >= 1) {
        this.current.scale.setScalar(1);
        this.current.position.copy(anim.basePos);
        this.pulseAnim = null;
      }
    }
  }

  /** Ajusta cámara y controls.target al Box3 del objeto. */
  frameObject(object3D: THREE.Object3D): void {
    object3D.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(object3D);
    if (box.isEmpty()) return;

    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const radius = Math.max(size.length() * 0.5, 0.001);

    const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const distance = (radius / Math.sin(fovRad / 2)) * 1.2;

    // Mantiene la dirección de vista actual; por defecto vista isométrica.
    const dir = this.camera.position.clone().sub(this.controls.target);
    if (dir.lengthSq() < 1e-6) dir.set(1, 0.8, 1);
    dir.normalize();

    this.camera.near = Math.max(distance / 1000, 0.01);
    this.camera.far = Math.max(distance * 100, 1000);
    this.camera.updateProjectionMatrix();

    this.controls.target.copy(center);
    this.camera.position.copy(center).addScaledVector(dir, distance);
    this.controls.update();
  }

  private resize(): void {
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.cameraAnim = null;
    this.pulseAnim = null;
    this.resizeObserver.disconnect();
    this.controls.dispose();
    if (this.current) {
      this.scene.remove(this.current);
      disposeObject3D(this.current);
      this.current = null;
    }
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

function disposeObject3D(object: THREE.Object3D): void {
  object.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const material = mesh.material;
    if (Array.isArray(material)) {
      for (const m of material) disposeMaterial(m);
    } else if (material) {
      disposeMaterial(material);
    }
  });
}

function disposeMaterial(material: THREE.Material): void {
  for (const value of Object.values(material)) {
    if (value && typeof value === 'object' && 'isTexture' in value) {
      (value as THREE.Texture).dispose();
    }
  }
  material.dispose();
}
