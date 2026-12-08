import * as THREE from 'three';
import Renderer from 'expo-three/build/Renderer';
import type { AimState } from './aim';
import { levels } from './progression';
import { StreamEffects } from './StreamEffects';
import { classifyImpact, type Impact } from './streamPhysics';
import { bathroomConfigs } from './environment';

(globalThis as any).THREE = (globalThis as any).THREE || THREE;

export class BathroomScene {
  private renderer: Renderer;
  private gl: any;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private aim: AimState = { x: 0, y: 0 };
  private frameId: number | null = null;
  private started = false;
  private introStart: number | null = null;
  private introComplete: (() => void) | null = null;
  private door: THREE.Group | null = null;
  private view: 'front' | 'down' = 'front';
  private viewProgress = 0;
  private viewComplete: (() => void) | null = null;
  private lastFrame = 0;
  private smoothAim: AimState = { x: 0, y: 0 };
  private effects: StreamEffects;
  private action = false;
  private power = 0;
  private introSound: ((sound: 'step' | 'door') => void) | null = null;
  private lastStep = -1;
  private doorSoundStage = 0;
  private wallMaterial: THREE.MeshStandardMaterial | null = null;
  private floorMaterial: THREE.MeshStandardMaterial | null = null;
  private ceilingLight: THREE.PointLight | null = null;
  private floor: THREE.Mesh | null = null;
  private walls: THREE.Mesh[] = [];
  private accessories = new THREE.Group();
  private nextEvent = 0;
  private eventUntil = 0;
  private eventType: 'door' | 'light' | 'vibration' = 'door';
  private environmentSound: ((sound: 'door' | 'chime') => void) | null = null;
  private levelProps: THREE.Group[] = [];
  private level = 0;
  private targetRing: THREE.Mesh | null = null;
  private reticleCallback: ((x: number, y: number) => void) | null = null;
  private lastReticleUpdate = 0;
  private projectedImpact = new THREE.Vector3();

  constructor(gl: any, width: number, height: number) {
    this.gl = gl;
    this.renderer = new Renderer({ gl });
    this.renderer.setSize(gl.drawingBufferWidth, gl.drawingBufferHeight);
    this.renderer.setPixelRatio(1);
    this.renderer.setClearColor('#202729');

    this.camera = new THREE.PerspectiveCamera(64, width / height, 0.1, 100);
    this.camera.position.set(0, 1.62, 4.7);
    this.camera.lookAt(0, 1.1, 0);

    this.buildRoom();
    this.buildHallway();
    this.buildAccessories();
    this.effects = new StreamEffects(this.scene);
    this.buildLevelProps();
    this.setLevel(0);
  }

  setAim(aim: AimState) {
    this.aim = aim;
  }

  resize(width: number, height: number) {
    this.camera.aspect = width / Math.max(height, 1);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.gl.drawingBufferWidth, this.gl.drawingBufferHeight);
  }

  setPower(power: number) {
    this.power = power;
  }

  setReticleCallback(callback: (x: number, y: number) => void) {
    this.reticleCallback = callback;
  }

  setLevel(index: number) {
    this.level = Math.max(0, Math.min(levels.length - 1, index));
    const config = levels[this.level];
    this.wallMaterial?.color.set(config.wall);
    this.floorMaterial?.color.set(config.floor);
    this.ceilingLight?.color.set(config.light);
    const environment = bathroomConfigs[this.level];
    if (this.ceilingLight) this.ceilingLight.intensity = environment.lightIntensity;
    if (this.floor) this.floor.scale.x = environment.roomWidth;
    this.walls.forEach((wall, index) => { wall.position.x = (index === 0 ? -1 : 1) * 4.5 * environment.roomWidth; });
    if (this.scene.fog instanceof THREE.Fog) this.scene.fog.far = environment.fogDistance;
    this.accessories.position.x = environment.objectOffset;
    this.nextEvent = 0;
    this.eventUntil = 0;
    this.targetRing?.scale.set(config.target, config.target * 0.72, 1);
    this.effects.setDifficulty(this.level);
    this.levelProps.forEach((group, candidate) => { group.visible = candidate === this.level; });
  }

  private buildLevelProps() {
    for (let index = 0; index < levels.length; index++) {
      const group = new THREE.Group();
      if (index > 0) {
        const material = new THREE.MeshStandardMaterial({ color: ['#9aa4a2', '#7c8984', '#694f48', '#baa789', '#657e86', '#546c60', '#d2bd67'][index], roughness: 0.6, metalness: 0.2 });
        const panel = new THREE.Mesh(new THREE.BoxGeometry(index === 4 || index === 5 ? 1.2 : 0.9, index === 4 || index === 5 ? 0.8 : 1.5, 0.08), material);
        panel.position.set(-2.5, 2.0, -3.68);
        group.add(panel);
        if (index === 4 || index === 5) {
          const window = new THREE.Mesh(new THREE.CircleGeometry(0.35, 24), new THREE.MeshStandardMaterial({ color: '#91bdc4', emissive: '#213b42' }));
          window.position.set(-2.5, 2.0, -3.62);
          group.add(window);
        }
        if (index === 6) {
          for (let item = 0; item < 3; item++) {
            const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22 + item * 0.1, 0.035, 8, 24), material);
            ring.position.set(-2.5, 2, -3.58 + item * 0.03);
            group.add(ring);
          }
        }
      }
      this.levelProps.push(group);
      this.scene.add(group);
    }
  }

  setView(view: 'front' | 'down', onComplete?: () => void) {
    this.view = view;
    this.viewComplete = onComplete ?? null;
  }

  setAction(active: boolean, power = 0) {
    this.action = active;
    if (active) {
      this.power = power;
      this.effects.start(performance.now());
    }
    else this.effects.stop(performance.now());
  }

  setImpactCallback(callback: (impact: Impact) => void) {
    this.effects.setImpactCallback(callback);
  }

  setEnvironmentCallback(callback: (sound: 'door' | 'chime') => void) {
    this.environmentSound = callback;
  }

  clearEffects() {
    this.effects.clear();
  }

  startIntro(onComplete: () => void, onSound?: (sound: 'step' | 'door') => void) {
    this.introStart = performance.now();
    this.introComplete = onComplete;
    this.introSound = onSound ?? null;
    this.lastStep = -1;
    this.doorSoundStage = 0;
    this.camera.position.set(0, 1.62, 9.5);
  }

  skipIntro() {
    if (this.introStart === null) return;
    this.finishIntro();
  }

  private finishIntro() {
    this.introStart = null;
    this.camera.position.set(0, 1.62, 4.7);
    if (this.door) this.door.rotation.y = 0;
    const complete = this.introComplete;
    this.introComplete = null;
    this.introSound = null;
    complete?.();
  }

  private buildHallway() {
    const material = new THREE.MeshStandardMaterial({ color: '#777d77', roughness: 0.9 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(3, 7), material);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, -0.01, 7.5);
    this.scene.add(floor);
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.5, 7), material);
      wall.position.set(side * 1.5, 1.75, 7.5);
      this.scene.add(wall);
    }
    const frame = new THREE.Mesh(new THREE.BoxGeometry(3, 0.3, 0.2), material);
    frame.position.set(0, 3.2, 5);
    this.scene.add(frame);
    this.door = new THREE.Group();
    this.door.position.set(-1.35, 0, 5);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(2.7, 3.05, 0.12), new THREE.MeshStandardMaterial({ color: '#4a504a', roughness: 0.8 }));
    panel.position.set(1.35, 1.525, 0);
    this.door.add(panel);
    this.scene.add(this.door);
  }

  private buildAccessories() {
    const metal = new THREE.MeshStandardMaterial({ color: '#77817c', metalness: 0.65, roughness: 0.38 });
    const plastic = new THREE.MeshStandardMaterial({ color: '#dae0d8', roughness: 0.6 });
    const dark = new THREE.MeshStandardMaterial({ color: '#424d49', roughness: 0.8 });
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.22, 16), plastic);
    roll.rotation.z = Math.PI / 2;
    roll.position.set(-1.3, 1.15, -3.55);
    this.accessories.add(roll);
    const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.17, 0.4, 12), metal);
    bin.position.set(-1.6, 0.2, -3.1);
    this.accessories.add(bin);
    const brush = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.45, 8), dark);
    brush.position.set(-0.95, 0.3, -2.8);
    this.accessories.add(brush);
    const brushBase = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.18, 12), metal);
    brushBase.position.set(-0.95, 0.09, -2.8);
    this.accessories.add(brushBase);
    const dispenser = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.1), plastic);
    dispenser.position.set(1.95, 1.12, -3.05);
    this.accessories.add(dispenser);
    const freshener = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 0.08), dark);
    freshener.position.set(-2.2, 1.95, -3.7);
    this.accessories.add(freshener);
    this.scene.add(this.accessories);
  }

  private buildRoom() {
    const scene = this.scene;
    scene.background = new THREE.Color('#202729');
    scene.fog = new THREE.Fog('#202729', 7, 17);

    const ambient = new THREE.HemisphereLight('#F2F5EE', '#626B68', 2.1);
    scene.add(ambient);
    const ceilingLight = new THREE.PointLight('#FFF1D8', 65, 12);
    this.ceilingLight = ceilingLight;
    ceilingLight.position.set(0, 3.5, 0.2);
    scene.add(ceilingLight);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(9, 10),
      new THREE.MeshStandardMaterial({ color: '#737D7A', roughness: 0.72, metalness: 0.05 }),
    );
    this.floorMaterial = floor.material;
    this.floor = floor;
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    floor.position.z = -0.8;
    scene.add(floor);

    const wallMaterial = new THREE.MeshStandardMaterial({ color: '#B8B9B0', roughness: 0.82 });
    this.wallMaterial = wallMaterial;
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(9, 5), wallMaterial);
    backWall.position.set(0, 2.5, -3.8);
    scene.add(backWall);
    const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(8, 5), wallMaterial);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(-4.5, 2.5, 0);
    scene.add(leftWall);
    const rightWall = leftWall.clone();
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.position.x = 4.5;
    scene.add(rightWall);
    this.walls.push(leftWall, rightWall);

    // Molduras y líneas de azulejos para dar escala al baño.
    const tileMaterial = new THREE.MeshStandardMaterial({ color: '#8D9691', roughness: 0.9 });
    for (let y = 0.7; y < 3.6; y += 0.72) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(8.95, 0.018, 0.025), tileMaterial);
      seam.position.set(0, y, -3.77);
      scene.add(seam);
    }
    for (let x = -4; x <= 4; x += 0.9) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.018, 3.4, 0.025), tileMaterial);
      seam.position.set(x, 1.8, -3.77);
      scene.add(seam);
    }

    // Inodoro estilizado de prototipo: tanque, pedestal y taza de porcelana.
    const porcelain = new THREE.MeshStandardMaterial({ color: '#F1F1E9', roughness: 0.2, metalness: 0.03 });
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.95, 0.25), porcelain);
    tank.position.set(0, 1.0, -2.85);
    scene.add(tank);
    const tankLid = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.07, 0.3), porcelain);
    tankLid.position.set(0, 1.51, -2.85);
    scene.add(tankLid);
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.4, 0.8, 32), porcelain);
    pedestal.position.set(0, 0.43, -2.0);
    scene.add(pedestal);
    const bowl = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.12, 16, 48), porcelain);
    bowl.rotation.x = Math.PI / 2;
    bowl.scale.set(1, 0.72, 1);
    bowl.position.set(0, 0.84, -2.0);
    scene.add(bowl);
    const opening = new THREE.Mesh(
      new THREE.CircleGeometry(0.37, 40),
      new THREE.MeshStandardMaterial({ color: '#343D3B', roughness: 0.3 }),
    );
    opening.rotation.x = -Math.PI / 2;
    opening.scale.y = 0.72;
    opening.position.set(0, 0.845, -2.0);
    scene.add(opening);
    this.targetRing = new THREE.Mesh(
      new THREE.RingGeometry(0.355, 0.37, 32),
      new THREE.MeshBasicMaterial({ color: '#B7F34A', transparent: true, opacity: 0.65, side: THREE.DoubleSide }),
    );
    this.targetRing.rotation.x = -Math.PI / 2;
    this.targetRing.position.set(0, 0.86, -2.0);
    scene.add(this.targetRing);

    // Espejo y lavamanos decorativos a la derecha.
    const mirror = new THREE.Mesh(
      new THREE.BoxGeometry(1.35, 1.5, 0.08),
      new THREE.MeshStandardMaterial({ color: '#52676B', metalness: 0.82, roughness: 0.12 }),
    );
    mirror.position.set(2.6, 2.25, -3.68);
    scene.add(mirror);
    const sink = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.16, 0.58), porcelain);
    sink.position.set(2.6, 0.92, -2.95);
    scene.add(sink);
    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.82, 0.5), new THREE.MeshStandardMaterial({ color: '#6A6258', roughness: 0.75 }));
    cabinet.position.set(2.6, 0.43, -2.95);
    scene.add(cabinet);

    // Alfombra y detalles de suelo.
    const mat = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.025, 0.8), new THREE.MeshStandardMaterial({ color: '#394D49', roughness: 1 }));
    mat.position.set(0, 0.018, -1.25);
    scene.add(mat);
  }

  start() {
    if (this.started) return;
    this.started = true;
    const render = () => {
      this.frameId = requestAnimationFrame(render);
      const now = performance.now();
      const delta = this.lastFrame ? Math.min((now - this.lastFrame) / 1000, 0.1) : 0;
      this.lastFrame = now;
      if (this.introStart !== null) {
        const elapsed = (now - this.introStart) / 1000;
        const progress = Math.min(elapsed / 5.5, 1);
        const step = Math.floor(elapsed * 10 / Math.PI);
        if (step !== this.lastStep && progress < 0.95) {
          this.lastStep = step;
          this.introSound?.('step');
        }
        if ((elapsed >= 1.4 && this.doorSoundStage === 0) || (elapsed >= 4.5 && this.doorSoundStage === 1)) {
          this.doorSoundStage += 1;
          this.introSound?.('door');
        }
        this.camera.position.z = 9.5 - Math.min(elapsed / 4.2, 1) * 4.8;
        this.camera.position.y = 1.62 + Math.sin(elapsed * 10) * 0.035 * Math.sin(progress * Math.PI);
        if (this.door) {
          const opening = Math.min(Math.max((elapsed - 1.4) / 0.8, 0), 1);
          const closing = Math.min(Math.max((elapsed - 4.5) / 0.8, 0), 1);
          this.door.rotation.y = -Math.PI * 0.52 * opening * (1 - closing);
        }
        if (progress === 1) this.finishIntro();
      } else {
        const target = this.view === 'down' ? 1 : 0;
        this.viewProgress = target > this.viewProgress
          ? Math.min(target, this.viewProgress + delta / 1.2)
          : Math.max(target, this.viewProgress - delta / 1.2);
        const eased = this.viewProgress * this.viewProgress * (3 - 2 * this.viewProgress);
        this.camera.position.set(0, 1.62, 4.7 - eased * 5.35);
        const environment = bathroomConfigs[this.level];
        this.camera.position.x += Math.sin(now / 1700) * 0.006;
        this.camera.position.y += Math.sin(now / 1200) * 0.008;
        if (!this.nextEvent) this.nextEvent = now + environment.eventInterval * 1000;
        if (now >= this.nextEvent) {
          const events = ['door', 'light', 'vibration'] as const;
          this.eventType = events[Math.floor(Math.random() * events.length)];
          this.eventUntil = now + 1300;
          this.nextEvent = now + (environment.eventInterval + Math.random() * 8) * 1000;
          this.environmentSound?.(this.eventType === 'door' ? 'door' : 'chime');
        }
        const eventActive = now < this.eventUntil;
        if (this.ceilingLight) this.ceilingLight.intensity = environment.lightIntensity * (eventActive && this.eventType === 'light' ? 0.55 + 0.45 * Math.abs(Math.sin(now / 80)) : 1);
        if (eventActive && this.eventType === 'vibration') this.camera.position.x += Math.sin(now / 75) * environment.eventStrength;
        if (this.door) this.door.rotation.y = eventActive && this.eventType === 'door' ? -0.2 * Math.sin((this.eventUntil - now) / 1300 * Math.PI) : 0;
        if (this.viewProgress === target && this.viewComplete) {
          const complete = this.viewComplete;
          this.viewComplete = null;
          complete();
        }
      }
      const eased = this.viewProgress * this.viewProgress * (3 - 2 * this.viewProgress);
      this.camera.lookAt(0, 1.1 - eased * 0.26, -2);
      this.smoothAim.x += (this.aim.x - this.smoothAim.x) * 0.12;
      this.smoothAim.y += (this.aim.y - this.smoothAim.y) * 0.12;
      this.camera.rotation.y += this.smoothAim.x * 0.12 * eased;
      this.camera.rotation.x += this.smoothAim.y * 0.08 * eased;
      this.camera.rotation.z = Math.sin(now / 800) * levels[this.level].sway * eased;
      this.camera.rotation.z += Math.sin(now / 1800) * 0.002;
      const impact = this.effects.update(now, delta, this.aim, this.power, levels[this.level].target);
      if (this.reticleCallback && this.introStart === null && this.viewProgress === 1 && now - this.lastReticleUpdate > 50) {
        this.lastReticleUpdate = now;
        this.camera.updateMatrixWorld();
        const position = this.action && impact ? impact.position : classifyImpact(this.aim.x * 0.85, -2 - this.aim.y * 0.7 - (this.power - 62) * 0.004, 1, levels[this.level].target).position;
        this.projectedImpact.set(position.x, position.y, position.z).project(this.camera);
        this.reticleCallback((this.projectedImpact.x + 1) / 2, (1 - this.projectedImpact.y) / 2);
      }
      this.renderer.render(this.scene, this.camera);
      // Expo GL necesita presentar explícitamente cada frame.
      this.gl.endFrameEXP();
    };
    render();
  }

  dispose() {
    if (this.frameId !== null) cancelAnimationFrame(this.frameId);
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        if (object instanceof THREE.InstancedMesh) object.dispose();
        geometries.add(object.geometry);
        const entries = Array.isArray(object.material) ? object.material : [object.material];
        entries.forEach((material) => materials.add(material));
      }
    });
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
    this.renderer.dispose();
    this.started = false;
  }
}
