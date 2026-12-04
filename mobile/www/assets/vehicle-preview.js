const viewportWidth = 640;
const viewportHeight = 286;

function releaseModel(root) {
  if (!root) return;
  root.removeFromParent();
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  root.traverse(node => {
    if (!node.isMesh) return;
    geometries.add(node.geometry);
    for (const material of [node.material].flat()) {
      materials.add(material);
      for (const value of Object.values(material)) {
        if (value?.isTexture) textures.add(value);
      }
    }
  });
  for (const texture of textures) texture.dispose();
  for (const material of materials) material.dispose();
  for (const geometry of geometries) geometry.dispose();
}

export class VehiclePreview {
  constructor({ engine, models, colors, settings }) {
    this.engine = engine;
    this.models = models;
    this.colors = colors;
    this.settings = settings;
    this.panel = document.getElementById('vehiclePreview');
    this.canvas = this.panel.querySelector('canvas');
    this.status = this.panel.querySelector('[role=status]');
    this.buttons = this.panel.querySelectorAll('[data-vehicle-view]');
    this.view = 'front';
    this.panel.addEventListener('toggle', () => this.sync());
    this.canvas.addEventListener('webglcontextrestored', () => {
      requestAnimationFrame(() => this.sync());
    });
    for (const button of this.buttons) {
      button.addEventListener('click', () => {
        this.view = button.dataset.vehicleView;
        for (const option of this.buttons) {
          option.setAttribute('aria-pressed', String(option === button));
        }
        this.draw();
      });
    }
  }

  initRenderer() {
    const { Renderer, Scene, Camera, HemisphereLight, DirectionalLight, Loader } = this.engine;
    this.renderer = new Renderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'low-power',
    });
    this.renderer.setSize(viewportWidth, viewportHeight, false);
    this.scene = new Scene();
    this.camera = new Camera(-1, 1, 1, -1, 0.1, 80);
    this.loader = new Loader();
    this.scene.add(new HemisphereLight(0xe7f3ff, 0x9ca8bc, 1.8));
    const key = new DirectionalLight(0xfff0df, 1.95);
    key.position.set(-3, 7, -6);
    const fill = new DirectionalLight(0xc7dbff, 1.46);
    fill.position.set(4, 6, 7);
    this.scene.add(key, fill);
  }

  setStatus(text) {
    this.status.textContent = text;
    this.status.hidden = !text;
    const loading = Boolean(text);
    this.canvas.dataset.ready = String(!loading);
    this.canvas.style.visibility = loading ? 'hidden' : 'visible';
    for (const button of this.buttons) button.disabled = loading;
  }

  async sync() {
    if (!this.panel.open || this.panel.closest('[hidden]')) return;

    if (!this.renderer) {
      try {
        this.initRenderer();
      } catch (error) {
        this.setStatus('이 기기에서는 3D 미리보기를 열 수 없습니다.');
        return;
      }
    }

    const spec = this.models.find(model => model.id === this.settings.egoModel);
    if (this.modelId === spec.id && this.model) {
      this.request = null;
      this.draw();
      return;
    }
    if (this.request?.id === spec.id) return;

    const request = { id: spec.id };
    this.request = request;
    this.setStatus('차량 모델을 불러오는 중…');

    let model;
    try {
      if (spec.privateFile) {
        try {
          model = (await this.loader.loadAsync('./models/' + spec.privateFile)).scene;
        } catch {
          // Match the road view's fallback to the bundled model.
        }
      }
      model ??= (await this.loader.loadAsync('./models/' + spec.file)).scene;
      if (this.request !== request) {
        releaseModel(model);
        return;
      }

      const { Box, Vector } = this.engine;
      const bounds = new Box().setFromObject(model);
      if (bounds.isEmpty()) throw new Error('Vehicle preview has no geometry');
      releaseModel(this.model);
      this.model = model;
      this.modelId = spec.id;
      this.center = bounds.getCenter(new Vector());
      this.dimensions = bounds.getSize(new Vector());
      this.paint = new Set();
      model.traverse(node => {
        if (!node.isMesh) return;
        for (const material of [node.material].flat()) {
          if (material.name.split('.')[0].toLowerCase() === 'body') {
            this.paint.add(material);
            material.metalness = 0.12;
          }
        }
      });
      this.scene.add(model);
      this.draw();
    } catch {
      if (model !== this.model) releaseModel(model);
      if (this.request === request) {
        this.setStatus('차량 모델을 불러오지 못했습니다. 미리보기를 다시 열어 주세요.');
      }
    } finally {
      if (this.request === request) this.request = null;
    }
  }

  draw() {
    if (!this.model || this.modelId !== this.settings.egoModel ||
        !this.panel.open || this.panel.closest('[hidden]')) return;

    const color = this.colors.find(option => option.id === this.settings.egoColor);
    if (color) for (const material of this.paint) material.color.set(color.hex);

    const rear = this.view === 'rear';
    const orbit = this.dimensions.z * 2;
    this.camera.position.copy(this.center).add(
      new this.engine.Vector((rear ? -0.68 : 0.68) * orbit, 0.39 * orbit, (rear ? 0.89 : -0.89) * orbit),
    );
    this.camera.lookAt(this.center);
    const halfHeight = this.dimensions.y * .56 + this.dimensions.z * .15;
    this.camera.top = halfHeight;
    this.camera.bottom = -halfHeight;
    this.camera.right = halfHeight * viewportWidth / viewportHeight;
    this.camera.left = -this.camera.right;
    this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);
    this.canvas.dataset.model = this.modelId;
    this.setStatus('');
  }
}
