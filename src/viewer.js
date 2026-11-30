import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { parsePly } from './ply.js';

export class ModelViewer {
  constructor(container) {
    this.models = new Map();
    this.view = 'face';
    this.wireframe = false;
    this.opacity = 1;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.01, 10000);
    this.camera.position.set(0, 0, 3);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(0, 0);
    this.renderer.domElement.setAttribute('aria-label', 'Khung hiển thị mô hình 3D');
    this.renderer.domElement.setAttribute('role', 'img');
    container.append(this.renderer.domElement);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8b9db2, 2.5));
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.5);
    keyLight.position.set(1, 2, 3);
    this.scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xdceaff, 1.5);
    fillLight.position.set(-2, 0, -1);
    this.scene.add(fillLight);
    this.observer = new ResizeObserver(() => {
      const { width, height } = container.getBoundingClientRect();
      this.renderer.setSize(Math.max(width, 1), Math.max(height, 1), false);
      this.camera.aspect = Math.max(width, 1) / Math.max(height, 1);
      this.camera.updateProjectionMatrix();
    });
    this.observer.observe(container);
    this.renderer.setAnimationLoop(() => {
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    });
    this.renderer.domElement.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      container.dispatchEvent(new CustomEvent('viewer-error', { detail: 'WebGL đã mất kết nối. Vui lòng tải lại trang và mở lại file.' }));
    });
  }

  load(slot, buffer, file) {
    const parsed = parsePly(buffer);
    const hasColors = parsed.geometry.hasAttribute('color');
    const material = parsed.triangles ? new THREE.MeshStandardMaterial({
      color: hasColors ? 0xffffff : 0xd7b99e,
      vertexColors: hasColors,
      side: THREE.DoubleSide,
      roughness: 0.8,
      wireframe: this.wireframe,
    }) : new THREE.PointsMaterial({
      color: hasColors ? 0xffffff : 0x3773af,
      vertexColors: hasColors,
      size: 2,
      sizeAttenuation: false,
    });
    material.opacity = this.opacity;
    material.transparent = this.opacity < 1;
    const object = parsed.triangles ? new THREE.Mesh(parsed.geometry, material) : new THREE.Points(parsed.geometry, material);
    const previous = this.models.get(slot);
    this.scene.add(object);
    this.models.set(slot, { ...parsed, object, name: file.name, size: file.size });
    if (previous) this.disposeModel(previous);
    this.show(slot);
  }

  show(slot) {
    this.view = slot;
    for (const [key, model] of this.models) model.object.visible = slot === 'all' || slot === key;
    this.reset();
  }

  visibleModels() {
    return [...this.models.entries()].filter(([, model]) => model.object.visible);
  }

  reset() {
    const box = new THREE.Box3();
    for (const [, model] of this.visibleModels()) box.expandByObject(model.object);
    if (box.isEmpty()) return;
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const radius = Math.max(sphere.radius, 0.001);
    const halfFov = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const limitingAngle = Math.min(halfFov, Math.atan(Math.tan(halfFov) * this.camera.aspect));
    const distance = radius / Math.sin(limitingAngle) * 1.15;
    this.controls.reset();
    this.controls.target.copy(sphere.center);
    this.camera.position.copy(sphere.center).add(new THREE.Vector3(0, 0, distance));
    this.camera.up.set(0, 1, 0);
    this.camera.near = Math.max(radius / 1000, 0.000001);
    this.camera.far = distance + radius * 100;
    this.controls.minDistance = radius * 0.05;
    this.controls.maxDistance = distance * 20;
    this.camera.updateProjectionMatrix();
    this.controls.update();
  }

  setTool(tool) {
    this.controls.mouseButtons.LEFT = { rotate: THREE.MOUSE.ROTATE, zoom: THREE.MOUSE.DOLLY, pan: THREE.MOUSE.PAN }[tool];
    this.renderer.domElement.style.cursor = tool === 'pan' ? 'move' : tool === 'zoom' ? 'zoom-in' : 'grab';
  }

  setDisplay({ wireframe = this.wireframe, opacity = this.opacity }) {
    this.wireframe = wireframe;
    this.opacity = opacity;
    for (const model of this.models.values()) {
      if (model.triangles) model.object.material.wireframe = wireframe;
      model.object.material.opacity = opacity;
      model.object.material.transparent = opacity < 1;
      model.object.material.needsUpdate = true;
    }
  }

  remove(slot) {
    const model = this.models.get(slot);
    if (!model) return;
    this.models.delete(slot);
    this.disposeModel(model);
    this.show(this.view === slot ? (this.models.keys().next().value ?? 'face') : this.view);
  }

  disposeModel(model) {
    this.scene.remove(model.object);
    model.geometry.dispose();
    model.object.material.dispose();
  }

  dispose() {
    this.observer.disconnect();
    this.renderer.setAnimationLoop(null);
    this.controls.dispose();
    for (const model of this.models.values()) this.disposeModel(model);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
