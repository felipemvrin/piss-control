import * as THREE from 'three';
import type { AimState } from './aim';
import { coherentNoise, defaultStreamConfig, sampleStream, type Impact, type StreamConfig } from './streamPhysics';

type Particle = { position: THREE.Vector3; velocity: THREE.Vector3; color: THREE.Color; life: number; duration: number; size: number };

export class StreamEffects {
  private stream: THREE.InstancedMesh;
  private drops: THREE.InstancedMesh;
  private stains: THREE.InstancedMesh;
  private transform = new THREE.Object3D();
  private previous = new THREE.Vector3();
  private next = new THREE.Vector3();
  private direction = new THREE.Vector3();
  private surfaceNormal = new THREE.Vector3();
  private readonly forwardNormal = new THREE.Vector3(0, 0, 1);
  private particles: Particle[];
  private particleIndex = 0;
  private stainIndex = 0;
  private stainCount = 0;
  private started = 0;
  private stopped = 0;
  private lastImpact = 0;
  private lastDroplet = 0;
  private active = false;
  private impact: Impact | null = null;
  private onImpact: ((impact: Impact) => void) | null = null;
  private config: StreamConfig = { ...defaultStreamConfig };

  constructor(scene: THREE.Scene) {
    const liquid = new THREE.MeshStandardMaterial({ color: '#e9c94b', roughness: 0.25, transparent: true, opacity: 0.85 });
    this.stream = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.025, 0.035, 1, 8), liquid, 12);
    this.drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 6), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25 }), 48);
    this.stains = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 12), new THREE.MeshBasicMaterial({ color: '#bba035', transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }), 80);
    this.stream.frustumCulled = false;
    this.drops.frustumCulled = false;
    this.stains.frustumCulled = false;
    this.stream.visible = false;
    this.drops.count = 0;
    this.stains.count = 0;
    this.particles = Array.from({ length: 48 }, () => ({ position: new THREE.Vector3(), velocity: new THREE.Vector3(), color: new THREE.Color(), life: 0, duration: 1, size: 0.03 }));
    scene.add(this.stream, this.drops, this.stains);
  }

  setImpactCallback(callback: (impact: Impact) => void) { this.onImpact = callback; }

  setDifficulty(index: number) {
    this.config = { ...defaultStreamConfig, stability: Math.max(0.6, 1 - index * 0.05), turbulence: 0.018 + index * 0.003, variation: 0.15 + index * 0.015 };
  }

  start(now: number) {
    this.active = true;
    this.started = now;
    this.stopped = 0;
    this.lastImpact = 0;
    this.lastDroplet = 0;
    this.stream.visible = true;
  }

  stop(now: number) {
    if (!this.active) return;
    this.active = false;
    this.stopped = now;
  }

  clear() {
    this.stainIndex = 0;
    this.stainCount = 0;
    this.stains.count = 0;
    this.particles.forEach((particle) => { particle.life = 0; });
    this.drops.count = 0;
    this.stream.visible = false;
    this.active = false;
    this.stopped = 0;
  }

  private emit(impact: Impact, now: number) {
    const count = Math.min(impact.particles, Math.round(impact.particles * this.config.dropletEmission));
    for (let index = 0; index < count; index++) {
      const particle = this.particles[this.particleIndex++ % this.particles.length];
      const angle = index * 2.4 + now * 0.003;
      const speed = impact.speed * 0.55 * (0.7 + Math.random() * 0.6);
      particle.position.set(impact.position.x, impact.position.y + 0.03, impact.position.z);
      particle.velocity.set(Math.cos(angle) * speed * 0.45, speed * (0.5 + Math.sin(impact.angle) * 0.35), Math.sin(angle) * speed * 0.45);
      particle.duration = 0.35 + Math.random() * 0.5;
      particle.life = particle.duration;
      particle.size = 0.012 + Math.random() * 0.025;
      particle.color.set(impact.surface === 'water' ? '#bce6e8' : '#e9c94b');
    }
    if (impact.surface !== 'water') {
      this.surfaceNormal.set(impact.normal.x, impact.normal.y, impact.normal.z);
      this.transform.position.set(impact.position.x, impact.position.y, impact.position.z).addScaledVector(this.surfaceNormal, 0.012);
      this.transform.quaternion.setFromUnitVectors(this.forwardNormal, this.surfaceNormal);
      const size = 0.025 + impact.intensity * 0.05;
      this.transform.scale.set(size, size * (0.6 + Math.random() * 0.8), 1);
      this.transform.updateMatrix();
      this.stains.setMatrixAt(this.stainIndex++ % 80, this.transform.matrix);
      this.stainCount = Math.min(80, this.stainCount + 1);
      this.stains.count = this.stainCount;
      this.stains.instanceMatrix.needsUpdate = true;
    }
  }

  update(now: number, delta: number, aim: AimState, power: number, target: number) {
    const seconds = now / 1000;
    const fading = this.stopped > 0 ? Math.max(0, 1 - (now - this.stopped) / 400) : 0;
    if (this.active || fading > 0) {
      const sample = sampleStream(seconds, (now - this.started) / 1000, aim, power, this.config, target);
      this.impact = sample.impact;
      const intensity = sample.intensity * (this.active ? 1 : fading);
      const end = sample.impact.position;
      this.previous.set(0, 1.4, -0.75);
      for (let index = 0; index < 12; index++) {
        const progress = (index + 1) / 12;
        const turbulence = Math.sin(progress * Math.PI) * this.config.turbulence;
        this.next.set(end.x * progress + coherentNoise(seconds * 2 + progress * 3, 5) * turbulence, 1.4 + (end.y - 1.4) * progress + Math.sin(progress * Math.PI) * 0.12, -0.75 + (end.z + 0.75) * progress);
        this.direction.subVectors(this.next, this.previous);
        this.transform.position.copy(this.previous).addScaledVector(this.direction, 0.5);
        const length = this.direction.length();
        this.transform.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, this.direction.normalize());
        this.transform.scale.set(Math.max(0.1, intensity), length, Math.max(0.1, intensity));
        this.transform.updateMatrix();
        this.stream.setMatrixAt(index, this.transform.matrix);
        this.previous.copy(this.next);
      }
      this.stream.instanceMatrix.needsUpdate = true;
      if (this.active && intensity > 0.1 && now - this.lastImpact > 120) {
        this.lastImpact = now;
        this.emit(sample.impact, now);
        this.onImpact?.(sample.impact);
      }
      if (this.active && intensity > 0.2 && now - this.lastDroplet > 220 / Math.max(0.1, this.config.dropletEmission)) {
        this.lastDroplet = now;
        const particle = this.particles[this.particleIndex++ % this.particles.length];
        particle.position.set(end.x * 0.7, 1.4 + (end.y - 1.4) * 0.7 + 0.08, -0.75 + (end.z + 0.75) * 0.7);
        particle.velocity.set(end.x * 0.3, -0.2, (end.z + 0.75) * 0.35);
        particle.duration = 0.45;
        particle.life = particle.duration;
        particle.size = 0.018;
        particle.color.set('#e9c94b');
      }
    } else {
      this.stream.visible = false;
    }
    let visible = 0;
    for (const particle of this.particles) {
      if (particle.life <= 0) continue;
      particle.life -= delta;
      if (particle.life <= 0) continue;
      particle.velocity.y -= 2.8 * delta;
      particle.velocity.multiplyScalar(Math.max(0, 1 - delta * 0.7));
      particle.position.addScaledVector(particle.velocity, delta);
      this.transform.position.copy(particle.position);
      this.transform.rotation.set(0, 0, 0);
      this.transform.scale.setScalar(particle.size * Math.min(1, particle.life / 0.15));
      this.transform.updateMatrix();
      this.drops.setMatrixAt(visible, this.transform.matrix);
      this.drops.setColorAt(visible++, particle.color);
    }
    this.drops.count = visible;
    if (visible) {
      this.drops.instanceMatrix.needsUpdate = true;
      if (this.drops.instanceColor) this.drops.instanceColor.needsUpdate = true;
    }
    return this.impact;
  }
}