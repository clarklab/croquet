// Tiny particle system (instanced billboard quads) and aim-guide dot trails.
import * as THREE from '../vendor/three.module.min.js';
import { ps1Mat } from './ps1.js';

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

export class Particles {
  constructor(scene, max = 240) {
    const g = new THREE.PlaneGeometry(1, 1);
    this.mesh = new THREE.InstancedMesh(g, ps1Mat({ unlit: true, side: THREE.DoubleSide }), max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.setColorAt(0, _c.set(1, 1, 1));
    scene.add(this.mesh);
    this.p = [];
    this.max = max;
  }
  burst(x, y, z, n, opts = {}) {
    const cols = opts.colors || ['#ffffff'];
    for (let i = 0; i < n && this.p.length < this.max; i++) {
      const a = Math.random() * Math.PI * 2, u = Math.random();
      const sp = (opts.speed || 2) * (0.4 + Math.random() * 0.8);
      this.p.push({
        x, y, z,
        vx: Math.cos(a) * sp * (opts.spread || 1), vy: (opts.up || 2) * (0.5 + u), vz: Math.sin(a) * sp * (opts.spread || 1),
        life: (opts.life || 1) * (0.6 + Math.random() * 0.6), age: 0,
        size: (opts.size || 0.05) * (0.6 + Math.random() * 0.8),
        col: new THREE.Color(cols[i % cols.length]),
        g: opts.gravity !== undefined ? opts.gravity : 6,
        drag: opts.drag || 0.5,
        spin: Math.random() * 6,
      });
    }
  }
  update(dt, camera) {
    let k = 0;
    const q = camera.quaternion;
    for (let i = this.p.length - 1; i >= 0; i--) {
      const p = this.p[i];
      p.age += dt;
      if (p.age > p.life) { this.p.splice(i, 1); continue; }
      p.vy -= p.g * dt;
      const d = Math.exp(-p.drag * dt);
      p.vx *= d; p.vz *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.01) { p.y = 0.01; p.vy = 0; p.vx *= 0.6; p.vz *= 0.6; }
    }
    for (const p of this.p) {
      const s = p.size * (1 - Math.max(0, (p.age - p.life * 0.7) / (p.life * 0.3)));
      _m.compose(_p.set(p.x, p.y, p.z), q, _s.set(s, s * (0.5 + 0.5 * Math.abs(Math.sin(p.age * p.spin * 3))), s));
      this.mesh.setMatrixAt(k, _m);
      this.mesh.setColorAt(k, p.col);
      k++;
    }
    this.mesh.count = k;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

// Dotted ground trail for aim guide (dynamic geometry).
export class DotTrail {
  constructor(scene, color = '#ffffff', max = 260) {
    this.max = max;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 6 * 3);
    this.col = new Float32Array(max * 6 * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(max * 18), 3));
    this.geo = g;
    this.mesh = new THREE.Mesh(g, ps1Mat({ unlit: true, vertexColors: true, fog: false, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.color = new THREE.Color(color);
    scene.add(this.mesh);
    g.setDrawRange(0, 0);
  }
  set(points, opts = {}) {
    const n = Math.min(points.length, this.max);
    const s = opts.size || 0.05;
    const c = opts.color ? new THREE.Color(opts.color) : this.color;
    let o = 0;
    for (let i = 0; i < n; i++) {
      const [x, z, f = 1] = points[i];
      const y = 0.012;
      const verts = [[x, y, z - s], [x - s, y, z], [x + s, y, z], [x + s, y, z], [x - s, y, z], [x, y, z + s]];
      // diamond made of two triangles
      const v2 = [[x, y, z - s], [x - s, y, z], [x, y, z + s], [x, y, z - s], [x, y, z + s], [x + s, y, z]];
      for (const v of v2) {
        this.pos[o] = v[0]; this.pos[o + 1] = v[1]; this.pos[o + 2] = v[2];
        this.col[o] = c.r * f; this.col[o + 1] = c.g * f; this.col[o + 2] = c.b * f;
        o += 3;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
    this.geo.setDrawRange(0, n * 6);
  }
  clear() { this.geo.setDrawRange(0, 0); }
}
