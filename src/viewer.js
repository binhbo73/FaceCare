import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SOURCES } from './records.js';

export class ModelViewer {
  constructor(container) {
    this.models = new Map();
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.01, 10000);
    this.camera.position.set(0, 0, 500);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.autoClear = false;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setClearColor(0, 0);
    this.renderer.domElement.setAttribute('aria-label', 'Khung nhìn mô hình và ảnh y khoa');
    this.renderer.domElement.setAttribute('role', 'img');
    container.append(this.renderer.domElement);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.addEventListener('change', () => this.invalidate());
    this.mode = 'overlay'; this.split = 0.5; this.wireframe = false; this.container = container;
    this.observer = new ResizeObserver(() => {
      const bounds = container.getBoundingClientRect();
      this.width = Math.max(bounds.width, 1); this.height = Math.max(bounds.height, 1);
      this.renderer.setSize(this.width, this.height, false);
      this.camera.aspect = this.width / this.height; this.camera.updateProjectionMatrix();
      this.invalidate();
    });
    this.observer.observe(container);
    this.renderer.setAnimationLoop(() => { this.controls.update(); if (this.dirty) this.render(); });
    this.renderer.domElement.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      container.dispatchEvent(new CustomEvent('viewer-error', { detail: 'WebGL mất kết nối. Hãy tải lại trang; các file đã lưu sẽ được khôi phục.' }));
    });
  }
  get mode() { return this._mode; }
  set mode(value) { this._mode = value; this.invalidate(); }
  get split() { return this._split; }
  set split(value) { this._split = value; this.invalidate(); }
  invalidate() { this.dirty = true; }

  prepare(asset, metadata) {
    let object, material;
    if (asset.kind === 'mesh') {
      const vertexColors = asset.geometry.hasAttribute('color');
      material = asset.triangles ? new THREE.MeshStandardMaterial({ color: vertexColors ? 0xffffff : 0xd8baa2,
        vertexColors, side: THREE.DoubleSide, roughness: 0.85, wireframe: this.wireframe }) :
        new THREE.PointsMaterial({ color: vertexColors ? 0xffffff : 0x4c8ac4, vertexColors, size: 2, sizeAttenuation: false });
      object = asset.triangles ? new THREE.Mesh(asset.geometry, material) : new THREE.Points(asset.geometry, material);
    } else {
      const texture = new THREE.CanvasTexture(asset.canvas); texture.colorSpace = THREE.SRGBColorSpace;
      material = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide, toneMapped: false });
      object = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    }
    material.opacity = metadata.opacity ?? 1; material.transparent = material.opacity < 1;
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8b9db2, 2.5));
    const light = new THREE.DirectionalLight(0xffffff, 2.5); light.position.set(1, 2, 3);
    const fill = new THREE.DirectionalLight(0xdceaff, 1.5); fill.position.set(-2, 0, -1);
    scene.add(light, fill, object);
    return { ...asset, ...metadata, object, scene };
  }
  install(slot, model) { this.remove(slot); this.models.set(slot, model); this.arrangeImages(); this.invalidate(); }
  arrangeImages() {
    const box = new THREE.Box3();
    for (const model of this.models.values()) if (model.kind === 'mesh') box.expandByObject(model.object);
    const center = box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3());
    const height = box.isEmpty() ? 200 : Math.max(box.getSize(new THREE.Vector3()).y, 1);
    for (const model of this.models.values()) if (model.kind !== 'mesh') {
      model.object.position.copy(center); model.object.scale.set(height * model.width / model.height, height, 1);
    }
  }
  visibleModels() {
    return SOURCES.filter((source) => this.models.get(source.id)?.visible).sort((a, b) => b.rank - a.rank).map((source) => [source.id, this.models.get(source.id)]);
  }
  render() {
    if (!this.width) return;
    this.dirty = false;
    const renderer = this.renderer;
    renderer.setScissorTest(false); renderer.setViewport(0, 0, this.width, this.height); renderer.clear();
    const visible = this.visibleModels();
    if (this.mode === 'split' && visible.length > 1) {
      const cut = Math.round(this.width * this.split);
      renderer.setScissorTest(true); renderer.setScissor(0, 0, cut, this.height);
      renderer.render(visible[0][1].scene, this.camera); renderer.clearDepth();
      renderer.setScissor(cut, 0, this.width - cut, this.height); renderer.render(visible[1][1].scene, this.camera);
      renderer.setScissorTest(false);
    } else {
      // Clear depth between sources so source priority also applies to intersecting 3D meshes.
      for (const [, model] of visible.reverse()) { renderer.clearDepth(); renderer.render(model.scene, this.camera); }
    }
  }
  fitCamera(camera, box) {
    if (box.isEmpty()) return;
    const sphere = box.getBoundingSphere(new THREE.Sphere()); const radius = Math.max(sphere.radius, 0.001);
    const halfFov = THREE.MathUtils.degToRad(camera.fov / 2);
    const angle = Math.min(halfFov, Math.atan(Math.tan(halfFov) * camera.aspect));
    const distance = radius / Math.sin(angle) * 1.06;
    camera.position.copy(sphere.center).add(new THREE.Vector3(0, 0, distance)); camera.up.set(0, 1, 0);
    camera.near = Math.max(radius / 1000, 0.000001); camera.far = distance * 30 + radius * 100;
    camera.lookAt(sphere.center); camera.updateProjectionMatrix();
    return { center: sphere.center, radius, distance };
  }
  reset() {
    const box = new THREE.Box3();
    for (const [, model] of this.visibleModels()) box.expandByObject(model.object);
    this.controls.reset(); const fit = this.fitCamera(this.camera, box); if (!fit) return;
    this.controls.target.copy(fit.center); this.controls.minDistance = fit.radius * 0.05; this.controls.maxDistance = fit.distance * 20;
    this.controls.update();
    this.invalidate();
  }
  thumbnail(model) {
    this.renderer.setScissorTest(false);
    const camera = this.camera.clone(); camera.aspect = 1.55;
    this.fitCamera(camera, new THREE.Box3().setFromObject(model.object));
    const previousSize = this.renderer.getSize(new THREE.Vector2()); this.renderer.setSize(260, 168, false);
    this.renderer.clear(); this.renderer.render(model.scene, camera);
    const canvas = document.createElement('canvas'); canvas.width = 260; canvas.height = 168;
    const context = canvas.getContext('2d'); context.fillStyle = '#e9f0fb'; context.fillRect(0, 0, 260, 168);
    context.drawImage(this.renderer.domElement, 0, 0, 260, 168);
    const result = canvas.toDataURL('image/jpeg', 0.82);
    this.renderer.setSize(previousSize.x, previousSize.y, false); this.render(); return result;
  }
  setTool(tool) {
    this.controls.mouseButtons.LEFT = { rotate: THREE.MOUSE.ROTATE, zoom: THREE.MOUSE.DOLLY, pan: THREE.MOUSE.PAN }[tool];
    this.renderer.domElement.style.cursor = tool === 'pan' ? 'move' : tool === 'zoom' ? 'zoom-in' : 'grab';
  }
  setDisplay(slot, options) {
    const model = this.models.get(slot); if (!model) return; Object.assign(model, options);
    model.object.material.opacity = model.opacity; model.object.material.transparent = model.opacity < 1; model.object.material.needsUpdate = true;
    this.invalidate();
  }
  setWireframe(value) {
    this.wireframe = value;
    for (const model of this.models.values()) if (model.kind === 'mesh' && model.triangles) model.object.material.wireframe = value;
    this.invalidate();
  }
  disposeModel(model) { model.object.geometry.dispose(); model.object.material.map?.dispose(); model.object.material.dispose(); }
  remove(slot) { const model = this.models.get(slot); if (model) { this.disposeModel(model); this.models.delete(slot); this.invalidate(); } }
  clear() { for (const key of [...this.models.keys()]) this.remove(key); }
  dispose() { this.observer.disconnect(); this.renderer.setAnimationLoop(null); this.controls.dispose(); this.clear(); this.renderer.dispose(); this.renderer.domElement.remove(); }
}
