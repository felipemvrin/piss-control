import * as THREE from 'three';
import Renderer from 'expo-three/build/Renderer';
import type { AimState } from './aim';

(globalThis as any).THREE = (globalThis as any).THREE || THREE;

export class BathroomScene {
  private renderer: Renderer;
  private gl: any;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private aim: AimState = { x: 0, y: 0 };
  private frameId: number | null = null;
  private started = false;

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
  }

  setAim(aim: AimState) {
    this.aim = aim;
  }

  private buildRoom() {
    const scene = this.scene;
    scene.background = new THREE.Color('#202729');
    scene.fog = new THREE.Fog('#202729', 7, 17);

    const ambient = new THREE.HemisphereLight('#F2F5EE', '#626B68', 2.1);
    scene.add(ambient);
    const ceilingLight = new THREE.PointLight('#FFF1D8', 65, 12);
    ceilingLight.position.set(0, 3.5, 0.2);
    scene.add(ceilingLight);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(9, 10),
      new THREE.MeshStandardMaterial({ color: '#737D7A', roughness: 0.72, metalness: 0.05 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    floor.position.z = -0.8;
    scene.add(floor);

    const wallMaterial = new THREE.MeshStandardMaterial({ color: '#B8B9B0', roughness: 0.82 });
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
    opening.position.set(0, 0.845, -2.0);
    scene.add(opening);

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
      const targetYaw = this.aim.x * 0.22;
      const targetPitch = this.aim.y * 0.13;
      this.camera.rotation.y += (targetYaw - this.camera.rotation.y) * 0.12;
      this.camera.rotation.x += (targetPitch - this.camera.rotation.x) * 0.12;
      this.renderer.render(this.scene, this.camera);
      // Expo GL necesita presentar explícitamente cada frame.
      this.gl.endFrameEXP();
    };
    render();
  }

  dispose() {
    if (this.frameId !== null) cancelAnimationFrame(this.frameId);
    this.renderer.dispose();
    this.started = false;
  }
}
