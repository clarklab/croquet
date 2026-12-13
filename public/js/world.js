// Venue construction: lawn, hoops, peg, surroundings, buildings, crowd, sky & lighting.
import * as THREE from '../vendor/three.module.min.js';
import { ps1Mat, mergeParts, mtx, SHARED, nearestTex } from './ps1.js';
import * as TX from './textures.js';
import { makeHoop, makePeg, Spectator } from './models.js';

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, s = 8) => new THREE.CylinderGeometry(rt, rb, h, s);

// Box with UVs scaled to world size (tile = metres per texture repeat)
function tiledBox(w, h, d, tile = 3) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    for (let i = 0; i < 4; i++) {
      const k = f * 4 + i;
      uv.setXY(k, uv.getX(k) * dims[f][0] / tile, uv.getY(k) * dims[f][1] / tile);
    }
  }
  return g;
}

// Triangular prism roof along x. width w, depth d, height h
function roofGeo(w, d, h, over = 0.4) {
  const W = w / 2 + over, D = d / 2 + over;
  const v = [
    // left slope
    -W, 0, D, W, 0, D, W, h, 0, -W, 0, D, W, h, 0, -W, h, 0,
    // right slope
    W, 0, -D, -W, 0, -D, -W, h, 0, W, 0, -D, -W, h, 0, W, h, 0,
    // gable ends
    -W, 0, -D, -W, 0, D, -W, h, 0,
    W, 0, D, W, 0, -D, W, h, 0,
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  const s = Math.hypot(D, h);
  const uv = [0, 0, 2 * W / 2, 0, 2 * W / 2, s / 2, 0, 0, 2 * W / 2, s / 2, 0, s / 2,
    0, 0, 2 * W / 2, 0, 2 * W / 2, s / 2, 0, 0, 2 * W / 2, s / 2, 0, s / 2,
    0, 0, 1, 0, 0.5, 0.5, 0, 0, 1, 0, 0.5, 0.5];
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

function at(m, x, y, z) { m.position.set(x, y, z); return m; }
function pyramidGeo(w, h) { const g = new THREE.ConeGeometry(w * 0.7071, h, 4, 1); g.rotateY(Math.PI / 4); return g; }

export const TIMES = {
  morning: { top: '#5d8fd0', mid: '#a8c8ea', hor: '#efe4d2', clouds: 0.45, sun: [0.7, 0.35, -0.3], light: '#ffe6c4', li: 1.0, sky: '#8ea6c8', sk: 0.62, ground: '#5e6a44', gr: 0.45, fog: '#d4dbe0', near: 45, far: 170, sunCol: '#fff2d0' },
  noon: { top: '#2f6fcf', mid: '#78ace8', hor: '#dcebf6', clouds: 0.35, sun: [0.2, 0.92, 0.3], light: '#fff8ec', li: 0.95, sky: '#92aed0', sk: 0.6, ground: '#5a6a40', gr: 0.4, fog: '#d2e2ee', near: 50, far: 190, sunCol: '#fffbe8' },
  afternoon: { top: '#3a76cc', mid: '#86b4e6', hor: '#e6eef2', clouds: 0.55, sun: [-0.55, 0.6, 0.45], light: '#fff0da', li: 1.0, sky: '#90a8c8', sk: 0.58, ground: '#5a6a40', gr: 0.42, fog: '#d8e2ea', near: 50, far: 190, sunCol: '#fff4dc' },
  overcast: { top: '#7f878f', mid: '#a7adb2', hor: '#c9ccca', clouds: 1, cloudCol: '#dfe2e4', sun: [0.3, 0.8, 0.2], light: '#c8ccd0', li: 0.55, sky: '#b0b4b8', sk: 0.78, ground: '#6a6e60', gr: 0.55, fog: '#b9bdbe', near: 30, far: 130, sunCol: null },
  golden: { top: '#3f5fa8', mid: '#e0a27a', hor: '#f8d49a', clouds: 0.5, cloudCol: '#ffe0c0', sun: [-0.8, 0.3, 0.2], light: '#ffc488', li: 0.92, sky: '#9a8ab0', sk: 0.55, fill: '#ffd0a0', fi: 0.4, ground: '#6a5a3a', gr: 0.45, fog: '#ecc8a2', near: 40, far: 160, sunCol: '#ffd890' },
  sunset: { top: '#232463', mid: '#c4566e', hor: '#ffa450', clouds: 0.55, cloudCol: '#ff9a8a', sun: [-0.35, 0.32, -0.88], light: '#ffb070', li: 1.05, sky: '#a080b0', sk: 0.78, fill: '#ffb890', fi: 0.55, ground: '#6a5a40', gr: 0.55, fog: '#d48070', near: 35, far: 150, sunCol: '#ffb070' },
  night: { top: '#03050c', mid: '#0c1630', hor: '#1e2a48', clouds: 0.15, cloudCol: '#2a3450', stars: true, sun: [0.15, 1, 0.25], light: '#eef4ff', li: 0.95, sky: '#3a4664', sk: 0.6, fill: '#c8d8ff', fi: 0.45, ground: '#222a22', gr: 0.5, fog: '#0d1424', near: 38, far: 120, sunCol: null, flood: true },
};

export function applyTime(t) {
  const T = TIMES[t];
  SHARED.uLightDir.value.set(...T.sun).normalize();
  SHARED.uLightColor.value.set(T.light).multiplyScalar(T.li);
  SHARED.uSky.value.set(T.sky).multiplyScalar(T.sk);
  SHARED.uGround.value.set(T.ground).multiplyScalar(T.gr);
  SHARED.uFogColor.value.set(T.fog);
  SHARED.uFillColor.value.set(T.fill || T.sky).multiplyScalar(T.fi || 0.3);
  // fill comes from the side opposite the sun
  SHARED.uFillDir.value.set(-T.sun[0], 0.5, -T.sun[2] + 0.3).normalize();
  SHARED.uFogNear.value = T.near;
  SHARED.uFogFar.value = T.far;
  return T;
}

export class World {
  constructor(venue, course, opts = {}) {
    this.venue = venue;
    this.course = course;
    this.scene = new THREE.Scene();
    this.spectators = [];
    this.animated = [];
    this.time = venue.time;
    const T = applyTime(venue.time);
    this.T = T;
    this.scene.background = new THREE.Color(T.fog);
    let s = Math.floor(venue.seed * 1000);
    this.rng = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    this.buildSky(T);
    this.buildLawn();
    this.buildCourtFurniture();
    this.buildSurrounds();
    this.buildBuilding();
    this.buildCrowd();
    if (T.flood) this.buildFloodlights();
    this.buildScoreboard();
    this.buildCommissionerBanner();
  }

  // A big hanging banner of the league's Commissioner, Thomas Ivey, at every venue
  buildCommissionerBanner() {
    if (!World.commissioner) return;
    const c = document.createElement('canvas'); c.width = 192; c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#14361f'; g.fillRect(0, 0, 192, 64);
    g.fillStyle = '#e8c25a'; g.fillRect(0, 0, 192, 3); g.fillRect(0, 61, 192, 3);
    g.drawImage(World.commissioner, 4, 4, 56, 56);
    g.strokeStyle = '#e8c25a'; g.lineWidth = 2; g.strokeRect(4, 4, 56, 56);
    g.textAlign = 'left'; g.fillStyle = '#e8c25a'; g.font = 'bold 10px sans-serif';
    g.fillText('PRO CROQUET LEAGUE', 68, 18);
    g.fillStyle = '#ffffff'; g.font = 'bold 17px sans-serif';
    g.fillText('THOMAS IVEY', 68, 38, 120);
    g.fillStyle = '#cfe7c6'; g.font = '10px sans-serif';
    g.fillText('COMMISSIONER', 68, 53);
    const tex = nearestTex(c);
    const { W, L, margin } = this.course;
    const grp = new THREE.Group();
    const ban = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 1.5, 4, 1), ps1Mat({ map: tex, side: THREE.DoubleSide, wave: 0.15 }));
    ban.position.y = 3.1;
    grp.add(ban);
    const posts = mergeParts([
      { geo: cyl(0.06, 0.07, 4, 6), color: '#e8e4da', matrix: mtx(-2.35, 2, 0) },
      { geo: cyl(0.06, 0.07, 4, 6), color: '#e8e4da', matrix: mtx(2.35, 2, 0) },
      { geo: cyl(0.03, 0.03, 4.8, 4), color: '#e8e4da', matrix: mtx(0, 3.9, 0, 0, 0, Math.PI / 2) },
    ]);
    grp.add(new THREE.Mesh(posts, ps1Mat({ vertexColors: true })));
    grp.position.set(W * 0.22, 0, -(L / 2 + margin + 3.5));
    this.add(grp);
  }

  add(o) { this.scene.add(o); return o; }

  buildSky(T) {
    const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 16, 10), ps1Mat({
      map: TX.skyTex(T.top, T.mid, T.hor, T.clouds, T.cloudCol || '#ffffff', T.stars, this.venue.seed), unlit: true, fog: false, side: THREE.BackSide, affine: false,
    }));
    sky.material.depthWrite = false;
    sky.renderOrder = -10;
    // map sphere UV v so horizon sits at the gradient bottom
    const uv = sky.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) { const v = uv.getY(i); uv.setY(i, Math.max(0.0, (v - 0.5) * 2) * 0.98 + 0.01); }
    this.sky = this.add(sky);
    if (T.sunCol) {
      const d = new THREE.Vector3(...T.sun).normalize();
      const sun = new THREE.Mesh(new THREE.CircleGeometry(9, 12), ps1Mat({ color: T.sunCol, unlit: true, fog: false }));
      sun.position.copy(d.clone().multiplyScalar(250));
      sun.lookAt(0, 0, 0);
      sun.renderOrder = -9;
      sun.material.depthWrite = false;
      this.add(sun);
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), ps1Mat({ map: TX.radialTex(), color: T.sunCol, unlit: true, fog: false, transparent: true, additive: true, opacity: 0.55, affine: false }));
      glow.position.copy(d.clone().multiplyScalar(240));
      glow.lookAt(0, 0, 0);
      glow.renderOrder = -8;
      this.add(glow);
    }
    // distant hills and treeline rings
    const hillCol = TX.shade(this.time === 'night' ? '#0e1a18' : this.time === 'sunset' ? '#5a3a4a' : '#6f8a6a', 1);
    const hills = new THREE.Mesh(new THREE.CylinderGeometry(200, 200, 40, 24, 1, true), ps1Mat({ map: TX.hillTex(hillCol), unlit: true, alphaTest: true, side: THREE.BackSide, affine: false }));
    hills.position.y = 8; hills.geometry.attributes.uv.array.forEach((v, i, a) => { if (i % 2 === 0) a[i] = v * 3; });
    this.add(hills);
    const tlCol = this.time === 'night' ? '#0a140c' : this.time === 'sunset' ? '#3a3030' : this.time === 'golden' ? '#4a5a2a' : '#2f5a2a';
    const tl = new THREE.Mesh(new THREE.CylinderGeometry(95, 95, 16, 32, 1, true), ps1Mat({ map: TX.treelineTex(tlCol), alphaTest: true, side: THREE.BackSide, unlit: true, affine: false }));
    tl.position.y = 7.5; tl.geometry.attributes.uv.array.forEach((v, i, a) => { if (i % 2 === 0) a[i] = v * 6; });
    this.add(tl);
    // far ground
    const fg = new THREE.Mesh(new THREE.CircleGeometry(260, 24), ps1Mat({ map: TX.roughGrassTex(), color: this.lawnTint(0.62) }));
    fg.rotation.x = -Math.PI / 2; fg.position.y = -0.03;
    fg.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * 120; });
    this.add(fg);
  }

  lawnTint(f = 1) {
    const base = { night: '#4e8a52', sunset: '#86a050', golden: '#8cb048', overcast: '#7aa05a' }[this.time] || '#7cb84e';
    return new THREE.Color(base).multiplyScalar(f);
  }

  buildLawn() {
    const { W, L, margin } = this.course;
    const X0 = -W / 2 - margin, X1 = W / 2 + margin, Z0 = -L / 2 - margin, Z1 = L / 2 + margin;
    const cell = 1;
    const nx = Math.ceil((X1 - X0) / cell), nz = Math.ceil((Z1 - Z0) / cell);
    const pos = [], col = [], nor = [], uv = [];
    const stripeW = W / Math.round(W / 1.8);
    const light = this.lawnTint(1.06), dark = this.lawnTint(0.84);
    const rough = this.venue.W < 18;
    const c = new THREE.Color();
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x0 = X0 + i * cell, z0 = Z0 + j * cell;
      const x1 = Math.min(X1, x0 + cell), z1 = Math.min(Z1, z0 + cell);
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      const si = Math.floor((cx + W / 2) / stripeW);
      const sj = Math.floor((cz + L / 2) / (stripeW * 1.4));
      c.copy(si % 2 ? light : dark);
      c.multiplyScalar(sj % 2 ? 1.025 : 0.975);
      if (rough && this.rng() < 0.08) c.lerp(new THREE.Color('#a89a5a'), 0.25 + this.rng() * 0.2);
      else c.multiplyScalar(0.97 + this.rng() * 0.06);
      const quad = [[x0, z0], [x0, z1], [x1, z1], [x0, z0], [x1, z1], [x1, z0]];
      for (const [x, z] of quad) {
        pos.push(x, 0, z); nor.push(0, 1, 0); col.push(c.r, c.g, c.b); uv.push(x / 2.2, z / 2.2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    this.lawn = this.add(new THREE.Mesh(g, ps1Mat({ map: TX.grassTex(), vertexColors: true })));

    // surrounding rough grass (frame around the lawn)
    const R = 16;
    const rparts = [
      [X0 - R, Z0 - R, X1 + R, Z0], [X0 - R, Z1, X1 + R, Z1 + R], [X0 - R, Z0, X0, Z1], [X1, Z0, X1 + R, Z1],
    ];
    const rp = [];
    for (const [a, b, cc, d] of rparts) {
      const geo = new THREE.PlaneGeometry(cc - a, d - b, Math.ceil((cc - a) / 3), Math.ceil((d - b) / 3));
      geo.rotateX(-Math.PI / 2);
      geo.translate((a + cc) / 2, -0.01, (b + d) / 2);
      const u = geo.attributes.uv, p = geo.attributes.position;
      for (let k = 0; k < u.count; k++) u.setXY(k, p.getX(k) / 3, p.getZ(k) / 3);
      rp.push({ geo, color: this.lawnTint(0.78) });
    }
    this.add(new THREE.Mesh(mergeParts(rp), ps1Mat({ map: TX.roughGrassTex(), vertexColors: true })));

    // boundary lines
    const lw = 0.06, y = 0.006;
    const lines = [
      { geo: new THREE.PlaneGeometry(W + lw, lw), matrix: mtx(0, y, -L / 2, -Math.PI / 2) },
      { geo: new THREE.PlaneGeometry(W + lw, lw), matrix: mtx(0, y, L / 2, -Math.PI / 2) },
      { geo: new THREE.PlaneGeometry(lw, L + lw), matrix: mtx(-W / 2, y, 0, -Math.PI / 2) },
      { geo: new THREE.PlaneGeometry(lw, L + lw), matrix: mtx(W / 2, y, 0, -Math.PI / 2) },
    ];
    // baulk tick marks / yard-line corner marks
    const yd = this.course.yard;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      lines.push({ geo: new THREE.PlaneGeometry(0.04, 0.3), matrix: mtx(sx * (W / 2 - yd), y, sz * (L / 2 - 0.15), -Math.PI / 2) });
      lines.push({ geo: new THREE.PlaneGeometry(0.3, 0.04), matrix: mtx(sx * (W / 2 - 0.15), y, sz * (L / 2 - yd), -Math.PI / 2) });
    }
    lines.forEach(l => l.color = '#f6f6f0');
    this.add(new THREE.Mesh(mergeParts(lines), ps1Mat({ vertexColors: true, color: this.time === 'night' ? 0xcfd8e8 : 0xffffff })));
  }

  buildCourtFurniture() {
    const c = this.course;
    this.hoopMeshes = c.hoops.map((h, i) => {
      // hoop 1 has a blue crown, rover (centre-south in our layout's last) red
      const crown = i === c.seq[0].hoop ? '#2456c9' : i === c.seq[c.seq.length - 1].hoop ? '#c62a22' : '#f4f4f4';
      const m = makeHoop(c, crown);
      m.position.set(h.x, 0, h.z);
      return this.add(m);
    });
    this.peg = this.add(makePeg());
    // corner flags: I blue (SW), II red (NW), III black (NE), IV yellow (SE)
    const { W, L } = c;
    const corners = [[-W / 2, L / 2, '#2456c9'], [-W / 2, -L / 2, '#c62a22'], [W / 2, -L / 2, '#1b1b1e'], [W / 2, L / 2, '#e8c21e']];
    const flagParts = [], poleParts = [];
    corners.forEach(([x, z, col]) => {
      poleParts.push({ geo: cyl(0.012, 0.012, 0.5, 5), color: '#f0f0f0', matrix: mtx(x, 0.25, z) });
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.15, 4, 1), ps1Mat({ map: TX.flagTex(col), side: THREE.DoubleSide, wave: 1 }));
      fl.geometry.translate(0.11, 0, 0);
      fl.position.set(x, 0.42, z);
      fl.rotation.y = Math.atan2(-x, -z) + Math.PI / 2;
      this.add(fl);
    });
    this.add(new THREE.Mesh(mergeParts(poleParts), ps1Mat({ vertexColors: true })));
    // boundary boards (kickboards) at the margin
    const m = c.margin;
    const bw = 0.04, bh = 0.09;
    const X = W / 2 + m, Z = L / 2 + m;
    const boards = [
      { geo: box(2 * X + bw, bh, bw), matrix: mtx(0, bh / 2, -Z) },
      { geo: box(2 * X + bw, bh, bw), matrix: mtx(0, bh / 2, Z) },
      { geo: box(bw, bh, 2 * Z), matrix: mtx(-X, bh / 2, 0) },
      { geo: box(bw, bh, 2 * Z), matrix: mtx(X, bh / 2, 0) },
    ];
    boards.forEach(b => b.color = '#7a5232');
    this.add(new THREE.Mesh(mergeParts(boards), ps1Mat({ vertexColors: true })));
  }

  buildSurrounds() {
    const { W, L, margin } = this.course;
    const X = W / 2 + margin, Z = L / 2 + margin;
    const rng = this.rng;
    // advertising boards (east/west sides & south)
    const groups = {};
    const addBoard = (x, z, ry, idx) => {
      (groups[idx] = groups[idx] || []).push({ geo: tiledBox(3, 0.55, 0.08, 1), matrix: mtx(x, 0.32, z, 0, ry) });
    };
    let k = Math.floor(rng() * 8);
    for (let z = -Z + 2; z < Z - 2; z += 3.2) { addBoard(X + 1.0, z, -Math.PI / 2, k++ % TX.SPONSOR_COUNT); addBoard(-X - 1.0, z, Math.PI / 2, k++ % TX.SPONSOR_COUNT); }
    for (let x = -X + 2; x < X - 2; x += 3.2) addBoard(x, Z + 1.0, Math.PI, k++ % TX.SPONSOR_COUNT);
    for (const idx in groups) {
      const geo = mergeParts(groups[idx].map(p => ({ ...p, color: '#ffffff' })));
      // only the court-facing side is textured nicely; others take the texture too (fine for PS1)
      this.add(new THREE.Mesh(geo, ps1Mat({ map: TX.bannerTex(+idx), vertexColors: true, affine: false })));
    }
    // board legs
    // hedges enclosing the venue
    const HX = X + 9, HZ = Z + 9;
    const hedge = [
      { geo: tiledBox(2 * HX, 1.6, 1.2, 2), matrix: mtx(0, 0.8, HZ) },
      { geo: tiledBox(1.2, 1.6, 2 * HZ, 2), matrix: mtx(-HX, 0.8, 0) },
      { geo: tiledBox(1.2, 1.6, 2 * HZ, 2), matrix: mtx(HX, 0.8, 0) },
    ];
    hedge.forEach(h => h.color = this.time === 'night' ? '#5a7a5a' : '#ffffff');
    this.add(new THREE.Mesh(mergeParts(hedge), ps1Mat({ map: TX.leafTex('#3d6e2e'), vertexColors: true })));
    // trees
    const trunks = [], leaves = [];
    const tree = (x, z, s = 1, kind = rng() < 0.3 ? 'poplar' : 'oak') => {
      const leafCol = new THREE.Color().setHSL(0.26 + rng() * 0.06, 0.45, 0.33 + rng() * 0.1);
      if (this.time === 'golden' || this.time === 'sunset') leafCol.offsetHSL(-0.04, 0, 0);
      if (kind === 'poplar') {
        trunks.push({ geo: cyl(0.12 * s, 0.18 * s, 2 * s, 5), color: '#5a4230', matrix: mtx(x, s, z) });
        leaves.push({ geo: new THREE.IcosahedronGeometry(1, 0), color: leafCol, matrix: mtx(x, 5 * s, z, 0, rng() * 3, 0, 1.4 * s, 4.2 * s, 1.4 * s) });
      } else {
        trunks.push({ geo: cyl(0.2 * s, 0.32 * s, 3.2 * s, 6), color: '#5a4230', matrix: mtx(x, 1.6 * s, z) });
        for (let i = 0; i < 3; i++) {
          const r = (1.8 + rng() * 1.2) * s;
          leaves.push({ geo: new THREE.IcosahedronGeometry(1, 0), color: leafCol.clone().multiplyScalar(0.9 + rng() * 0.2), matrix: mtx(x + (rng() - 0.5) * 2.2 * s, (3.6 + rng() * 1.8) * s, z + (rng() - 0.5) * 2.2 * s, rng() * 3, rng() * 3, 0, r, r * 0.85, r) });
        }
      }
    };
    for (let i = 0; i < 46; i++) {
      const a = rng() * Math.PI * 2;
      const side = Math.floor(rng() * 4);
      let x, z;
      if (side === 0) { x = (rng() * 2 - 1) * (HX + 12); z = HZ + 3 + rng() * 14; }
      else if (side === 1) { x = -HX - 3 - rng() * 14; z = (rng() * 2 - 1) * (HZ + 10); }
      else if (side === 2) { x = HX + 3 + rng() * 14; z = (rng() * 2 - 1) * (HZ + 10); }
      else { x = (rng() * 2 - 1) * (HX + 20); z = -HZ - 12 - rng() * 18; }
      tree(x, z, 0.9 + rng() * 0.7);
    }
    // feature trees just inside hedges
    tree(-HX + 3, HZ - 3, 1.3, 'oak'); tree(HX - 3, HZ - 4, 1.1, 'oak');
    this.add(new THREE.Mesh(mergeParts(trunks), ps1Mat({ map: TX.barkTex(), vertexColors: true })));
    const leafMesh = new THREE.Mesh(mergeParts(leaves), ps1Mat({ map: TX.leafTex('#6a9a4a'), vertexColors: true }));
    this.add(leafMesh);

    // west side: parasols, tea table, deck chairs
    const furn = [];
    const umbrellas = [];
    for (let i = 0; i < 3; i++) {
      const z = -Z * 0.5 + i * Z * 0.5;
      const x = -X - 3.6;
      furn.push({ geo: cyl(0.025, 0.025, 2.2, 5), color: '#eeeeee', matrix: mtx(x, 1.1, z) });
      furn.push({ geo: cyl(0.55, 0.55, 0.05, 8), color: '#f4f1ea', matrix: mtx(x, 0.72, z) });
      furn.push({ geo: cyl(0.05, 0.05, 0.7, 5), color: '#dddddd', matrix: mtx(x, 0.35, z) });
      const u = new THREE.Mesh(new THREE.ConeGeometry(1.4, 0.5, 8, 1, true), ps1Mat({ map: TX.stripeTex(i % 2 ? '#c62a22' : '#1f6a3a', '#f4f1ea', 8), side: THREE.DoubleSide }));
      u.position.set(x, 2.1, z);
      this.add(u);
      // deck chairs
      for (const dz of [-1, 1]) {
        furn.push({ geo: box(0.55, 0.05, 0.9), color: i % 2 ? '#2456c9' : '#e8c21e', matrix: mtx(x + 0.9, 0.35, z + dz * 1.0, 0, 0, -0.6) });
        furn.push({ geo: box(0.05, 0.4, 0.05), color: '#8a5a32', matrix: mtx(x + 1.2, 0.2, z + dz * 1.0 - 0.35) });
        furn.push({ geo: box(0.05, 0.4, 0.05), color: '#8a5a32', matrix: mtx(x + 1.2, 0.2, z + dz * 1.0 + 0.35) });
      }
    }
    // benches for spectators: east side and south end
    this.seats = [];
    for (let row = 0; row < 2; row++) {
      for (let z = -Z * 0.75; z < Z * 0.75; z += 3.4) {
        const x = X + 2.4 + row * 1.3;
        furn.push({ geo: box(0.5, 0.06, 3.0), color: '#8a5a32', matrix: mtx(x, 0.44 + row * 0.4, z) });
        furn.push({ geo: box(0.06, 0.5, 3.0), color: '#7a4a28', matrix: mtx(x + 0.25, 0.7 + row * 0.4, z) });
        furn.push({ geo: box(0.4, 0.44 + row * 0.4, 0.06), color: '#5a3a22', matrix: mtx(x, (0.44 + row * 0.4) / 2, z - 1.4) });
        furn.push({ geo: box(0.4, 0.44 + row * 0.4, 0.06), color: '#5a3a22', matrix: mtx(x, (0.44 + row * 0.4) / 2, z + 1.4) });
        if (row === 1) furn.push({ geo: box(0.6, 0.4, 3.0), color: '#6a4a30', matrix: mtx(x, 0.2, z) });
        for (let s = -1; s <= 1; s++) this.seats.push({ x, y: row * 0.4, z: z + s * 0.95, ry: Math.PI / 2 });
      }
    }
    for (let x = -X * 0.6; x < X * 0.6; x += 3.4) {
      const z = Z + 2.6;
      furn.push({ geo: box(3.0, 0.06, 0.5), color: '#8a5a32', matrix: mtx(x, 0.44, z) });
      furn.push({ geo: box(3.0, 0.5, 0.06), color: '#7a4a28', matrix: mtx(x, 0.7, z + 0.25) });
      furn.push({ geo: box(0.06, 0.44, 0.4), color: '#5a3a22', matrix: mtx(x - 1.4, 0.22, z) });
      furn.push({ geo: box(0.06, 0.44, 0.4), color: '#5a3a22', matrix: mtx(x + 1.4, 0.22, z) });
      for (let s = -1; s <= 1; s++) this.seats.push({ x: x + s * 0.95, y: 0, z, ry: 0 });
    }
    // bunting along the east stand
    const bunt = [];
    const poles = [];
    const bx = X + 4.6;
    const cols = ['#c62a22', '#f4f1ea', '#2456c9', '#e8c21e', '#2f8a3a'];
    let ci = 0;
    for (let z0 = -Z * 0.8; z0 < Z * 0.8; z0 += 6) {
      poles.push({ geo: cyl(0.04, 0.05, 3, 5), color: '#eeeeee', matrix: mtx(bx, 1.5, z0) });
      for (let t = 0.05; t < 1; t += 0.1) {
        const z = z0 + t * 6, y = 2.9 - Math.sin(t * Math.PI) * 0.6;
        const tri = new THREE.BufferGeometry();
        tri.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.15, 0, 0, 0.15, 0, -0.32, 0], 3));
        tri.setAttribute('normal', new THREE.Float32BufferAttribute([1, 0, 0, 1, 0, 0, 1, 0, 0], 3));
        tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
        bunt.push({ geo: tri, color: cols[ci++ % cols.length], matrix: mtx(bx, y, z) });
      }
    }
    poles.push({ geo: cyl(0.04, 0.05, 3, 5), color: '#eeeeee', matrix: mtx(bx, 1.5, Z * 0.8 + 0.2) });
    this.add(new THREE.Mesh(mergeParts(bunt), ps1Mat({ vertexColors: true, side: THREE.DoubleSide, unlit: false })));
    this.add(new THREE.Mesh(mergeParts(furn.concat(poles)), ps1Mat({ vertexColors: true })));

    // birds
    this.birds = [];
    if (this.time !== 'night') {
      const bg = new THREE.BufferGeometry();
      bg.setAttribute('position', new THREE.Float32BufferAttribute([-0.4, 0.1, 0, 0, 0, 0.1, 0, 0, -0.1, 0.4, 0.1, 0, 0, 0, -0.1, 0, 0, 0.1], 3));
      bg.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
      for (let i = 0; i < 5; i++) {
        const b = new THREE.Mesh(bg, ps1Mat({ color: '#2a2a2a', unlit: true, side: THREE.DoubleSide }));
        b.userData = { r: 30 + rng() * 30, h: 18 + rng() * 10, s: 0.08 + rng() * 0.08, a: rng() * 6, cx: (rng() - 0.5) * 30, cz: -20 - rng() * 30 };
        this.birds.push(this.add(b));
      }
    }
  }

  buildBuilding() {
    const { L, margin, W } = this.course;
    const zb = -(L / 2 + margin + 9 + 5);
    const g = new THREE.Group();
    g.position.set(0, 0, zb);
    const v = this.venue.building;
    const lit = this.time === 'night' || this.time === 'sunset';
    const wallMesh = (geo, kind, opts = {}) => new THREE.Mesh(geo, ps1Mat({ map: TX.facadeTex(kind, { ...opts, lit }) }));
    const roofMat = (c) => ps1Mat({ map: TX.roofTex(c) });
    const addRoof = (w, d, h, y, col, x = 0, z = 0) => { const r = new THREE.Mesh(roofGeo(w, d, h), roofMat(col)); r.position.set(x, y, z); g.add(r); return r; };
    const flag = (x, y, z, h = 7) => {
      const p = new THREE.Mesh(cyl(0.06, 0.08, h, 5), ps1Mat({ color: '#eeeeee' }));
      p.position.set(x, y + h / 2, z); g.add(p);
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1, 6, 1), ps1Mat({ map: TX.plaqueTex('PCL', '#14361f', '#e8c25a'), side: THREE.DoubleSide, wave: 1 }));
      fl.geometry.translate(0.8, 0, 0);
      fl.position.set(x, y + h - 0.6, z); g.add(fl);
    };
    if (v === 'clubhouse' || v === 'pavilion') {
      const w = 18, d = 7, h = 3.6;
      g.add(at(wallMesh(tiledBox(w, h, d, 3.2), 'weather', { frame: '#2d4a33' }), 0, h / 2, 0));
      addRoof(w, d, 2.4, h, v === 'pavilion' ? '#2f5a3a' : '#7a3a2a');
      // veranda
      const ver = [];
      ver.push({ geo: box(w, 0.25, 3), color: '#efeee6', matrix: mtx(0, 0.12, d / 2 + 1.5) });
      for (let x = -w / 2 + 0.5; x <= w / 2; x += 2.5) ver.push({ geo: box(0.18, 2.9, 0.18), color: '#f4f4ee', matrix: mtx(x, 1.6, d / 2 + 2.8) });
      ver.push({ geo: box(w + 0.4, 0.15, 3.4), color: '#2d4a33', matrix: mtx(0, 3.1, d / 2 + 1.6, 0.12) });
      ver.push({ geo: box(w, 0.1, 0.1), color: '#f4f4ee', matrix: mtx(0, 0.9, d / 2 + 2.8) });
      g.add(new THREE.Mesh(mergeParts(ver), ps1Mat({ vertexColors: true })));
      const plq = new THREE.Mesh(new THREE.PlaneGeometry(4, 1), ps1Mat({ map: TX.plaqueTex(this.venue.name.toUpperCase()) }));
      plq.position.set(0, h + 0.7, d / 2 + 0.95); plq.rotation.x = -0.1; g.add(plq);
      if (v === 'pavilion') {
        const tw = new THREE.Mesh(tiledBox(2.4, 2.4, 2.4, 2.4), ps1Mat({ map: TX.facadeTex('weather', { noWindow: true }) }));
        tw.position.set(0, h + 2.4, 0); g.add(tw);
        const clock = new THREE.Mesh(new THREE.CircleGeometry(0.8, 12), ps1Mat({ map: clockTex() }));
        clock.position.set(0, h + 2.4, 1.21); g.add(clock);
        const sp = new THREE.Mesh(pyramidGeo(3, 2.4), roofMat('#2f5a3a')); sp.position.set(0, h + 4.8, 0); g.add(sp);
        flag(0, h + 6, 0, 3);
      } else flag(w / 2 + 2, 0, d / 2 + 2);
    } else if (v === 'manor') {
      const w = 30, d = 11, h = 8;
      g.position.z -= 4;
      g.add(at(wallMesh(tiledBox(w, h, d, 3.4), 'stone', { frame: '#f0ece0' }), 0, h / 2, 0));
      addRoof(w, d, 3.5, h, '#4a4f5a');
      for (const wx of [-10, -3, 3, 10]) { const ch = new THREE.Mesh(tiledBox(1, 2.4, 1, 1), ps1Mat({ map: TX.facadeTex('brick', { noWindow: true }) })); ch.position.set(wx, h + 2.6, 0); g.add(ch); }
      // wings
      for (const sx of [-1, 1]) {
        const wing = wallMesh(tiledBox(8, 6, 8, 3.4), 'stone', { frame: '#f0ece0' });
        wing.position.set(sx * 17, 3, 6); g.add(wing);
        const r = addRoof(8, 8, 2.6, 6, '#4a4f5a', sx * 17, 6); r.rotation.y = Math.PI / 2;
      }
      // portico
      const por = [];
      for (const x of [-3, -1, 1, 3]) por.push({ geo: cyl(0.3, 0.34, 5, 8), color: '#f2efe4', matrix: mtx(x, 2.5, d / 2 + 2) });
      por.push({ geo: box(8, 0.6, 3), color: '#efe8d8', matrix: mtx(0, 5.3, d / 2 + 1.5) });
      por.push({ geo: box(8, 0.5, 4), color: '#e2dccb', matrix: mtx(0, 0.25, d / 2 + 2) });
      g.add(new THREE.Mesh(mergeParts(por), ps1Mat({ vertexColors: true })));
      const ped = new THREE.Mesh(roofGeo(8, 3, 1.4, 0.1), ps1Mat({ color: '#efe8d8' })); ped.position.set(0, 5.6, d / 2 + 1.5); g.add(ped);
      const plq = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.1), ps1Mat({ map: TX.plaqueTex('IVEY ESTATE', '#1a1a1a', '#e8c25a') }));
      plq.position.set(0, 5.3, d / 2 + 3.02); g.add(plq);
      flag(14, 0, d / 2 + 4, 9);
      // fountain
      const fo = [];
      fo.push({ geo: cyl(2.2, 2.4, 0.5, 12), color: '#d8d2c2', matrix: mtx(0, 0.25, d / 2 + 8) });
      fo.push({ geo: cyl(1.9, 1.9, 0.1, 12), color: '#3a6a9a', matrix: mtx(0, 0.45, d / 2 + 8) });
      fo.push({ geo: cyl(0.3, 0.4, 1.6, 8), color: '#d8d2c2', matrix: mtx(0, 0.8, d / 2 + 8) });
      fo.push({ geo: cyl(0.9, 0.5, 0.3, 8), color: '#d8d2c2', matrix: mtx(0, 1.6, d / 2 + 8) });
      g.add(new THREE.Mesh(mergeParts(fo), ps1Mat({ vertexColors: true })));
    } else if (v === 'church') {
      g.position.x = -6;
      g.add(at(wallMesh(tiledBox(14, 6, 7, 3.5), 'stone', { frame: '#6a5a4a' }), 0, 3, 0));
      addRoof(14, 7, 3.6, 6, '#4a4f5a');
      const tw = wallMesh(tiledBox(4.2, 13, 4.2, 4.2), 'stone', { frame: '#6a5a4a' }); tw.position.set(9, 6.5, 0); g.add(tw);
      const sp = new THREE.Mesh(pyramidGeo(4.6, 7), roofMat('#4a4f5a')); sp.position.set(9, 16.5, 0); g.add(sp);
      const clock = new THREE.Mesh(new THREE.CircleGeometry(0.9, 12), ps1Mat({ map: clockTex() })); clock.position.set(9, 10.5, 2.12); g.add(clock);
      // gravestones
      const gs = [];
      for (let i = 0; i < 10; i++) gs.push({ geo: box(0.6, 0.9, 0.15), color: '#9a9a92', matrix: mtx(-8 + (i % 5) * 1.6, 0.45, 6 + Math.floor(i / 5) * 1.8, 0, 0, (this.rng() - 0.5) * 0.15) });
      g.add(new THREE.Mesh(mergeParts(gs), ps1Mat({ vertexColors: true })));
    } else if (v === 'pub') {
      g.add(at(wallMesh(tiledBox(13, 5.2, 7, 3.2), 'tudor', { frame: '#2a1e16' }), 0, 2.6, 0));
      addRoof(13, 7, 3.2, 5.2, '#7a6a4a');
      const ch = new THREE.Mesh(tiledBox(1, 2.2, 1, 1), ps1Mat({ map: TX.facadeTex('brick', { noWindow: true }) })); ch.position.set(4.5, 7.8, 0); g.add(ch);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.4), ps1Mat({ map: TX.plaqueTex('THE MALLET & HOOP', '#5a1a14', '#e8c25a'), side: THREE.DoubleSide }));
      sign.position.set(-5, 3.2, 4.6); g.add(sign);
      const post = new THREE.Mesh(box(0.15, 4, 0.15), ps1Mat({ color: '#3a2a1a' })); post.position.set(-5, 2, 4.4); g.add(post);
      // picnic tables
      const pt = [];
      for (const x of [-3, 1, 5]) {
        pt.push({ geo: box(1.8, 0.08, 0.8), color: '#8a5a32', matrix: mtx(x, 0.75, 6) });
        pt.push({ geo: box(1.8, 0.06, 0.3), color: '#8a5a32', matrix: mtx(x, 0.45, 5.3) });
        pt.push({ geo: box(1.8, 0.06, 0.3), color: '#8a5a32', matrix: mtx(x, 0.45, 6.7) });
        pt.push({ geo: box(0.1, 0.75, 1.6), color: '#6a4a28', matrix: mtx(x - 0.7, 0.37, 6) });
        pt.push({ geo: box(0.1, 0.75, 1.6), color: '#6a4a28', matrix: mtx(x + 0.7, 0.37, 6) });
      }
      g.add(new THREE.Mesh(mergeParts(pt), ps1Mat({ vertexColors: true })));
    } else if (v === 'shed') {
      g.add(at(wallMesh(tiledBox(6, 2.6, 3.5, 3), 'shed', { frame: '#e8e0c8' }), -6, 1.3, 0));
      addRoof(6, 3.5, 1.2, 2.6, '#3a3a3a', -6, 0);
      // greenhouse
      const gh = new THREE.Mesh(box(5, 2.4, 3), ps1Mat({ color: '#cfe6ee', transparent: true, opacity: 0.45, screendoor: true }));
      gh.position.set(3, 1.2, 0); g.add(gh);
      const ghr = new THREE.Mesh(roofGeo(5, 3, 1, 0.05), ps1Mat({ color: '#cfe6ee', screendoor: true, opacity: 0.5, side: THREE.DoubleSide })); ghr.position.set(3, 2.4, 0); g.add(ghr);
      // veg rows
      const veg = [];
      for (let r = 0; r < 6; r++) {
        veg.push({ geo: box(9, 0.15, 0.6), color: '#5a3e28', matrix: mtx(0, 0.07, 4 + r * 1.2) });
        for (let i = 0; i < 12; i++) veg.push({ geo: new THREE.IcosahedronGeometry(0.22, 0), color: r % 2 ? '#4a8a3a' : '#7aa83a', matrix: mtx(-4.2 + i * 0.75, 0.25, 4 + r * 1.2) });
      }
      // sunflowers
      for (let i = 0; i < 6; i++) {
        veg.push({ geo: cyl(0.03, 0.03, 2, 4), color: '#4a7a2a', matrix: mtx(-9 + i * 0.6, 1, 2) });
        veg.push({ geo: cyl(0.22, 0.22, 0.05, 8), color: '#f2c21e', matrix: mtx(-9 + i * 0.6, 2.05, 2.05, Math.PI / 2.4) });
      }
      g.add(new THREE.Mesh(mergeParts(veg), ps1Mat({ vertexColors: true })));
      flag(-10, 0, 1, 5);
    }
    // tea tent on the west side for bigger venues
    if (W >= 20) {
      const tent = new THREE.Group();
      tent.position.set(-(W / 2 + margin + 6), 0, -L * 0.25);
      const walls = new THREE.Mesh(box(4, 2.2, 6), ps1Mat({ map: TX.stripeTex('#f4f1ea', '#2f6a3a', 10) }));
      walls.position.y = 1.1; tent.add(walls);
      const tr = new THREE.Mesh(roofGeo(6, 4, 1.4, 0.3), ps1Mat({ map: TX.stripeTex('#f4f1ea', '#2f6a3a', 10) }));
      tr.rotation.y = Math.PI / 2; tr.position.y = 2.2; tent.add(tr);
      this.add(tent);
    }
    this.add(g);
    this.building = g;
  }

  buildCrowd() {
    const n = Math.min(this.venue.crowd, this.seats.length);
    const seats = this.seats.slice();
    // shuffle
    for (let i = seats.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [seats[i], seats[j]] = [seats[j], seats[i]]; }
    for (let i = 0; i < n; i++) {
      const s = seats[i];
      const sp = new Spectator(this.rng, true);
      sp.group.position.set(s.x, s.y, s.z);
      sp.group.rotation.y = s.ry;
      this.spectators.push(sp);
      this.add(sp.group);
    }
    // a few standing near the tea tables
    for (let i = 0; i < Math.floor(n / 6); i++) {
      const sp = new Spectator(this.rng, false);
      const { W, L, margin } = this.course;
      sp.group.position.set(-(W / 2 + margin + 2.2 + this.rng() * 1.5), 0, (this.rng() - 0.5) * L * 0.9);
      sp.group.rotation.y = -Math.PI / 2;
      this.spectators.push(sp);
      this.add(sp.group);
    }
  }

  buildFloodlights() {
    const { W, L, margin } = this.course;
    const X = W / 2 + margin + 5, Z = L / 2 + margin + 4;
    const parts = [], lamps = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      parts.push({ geo: cyl(0.15, 0.25, 16, 6), color: '#7a7a82', matrix: mtx(sx * X, 8, sz * Z) });
      parts.push({ geo: box(3, 1.6, 0.4), color: '#3a3a42', matrix: mtx(sx * X, 16.5, sz * Z, 0, Math.atan2(sx, sz)) });
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), ps1Mat({ map: TX.radialTex(), color: '#dfeaff', unlit: true, transparent: true, additive: true, opacity: 0.8, fog: false, affine: false }));
      glow.position.set(sx * X * 0.97, 16.5, sz * Z * 0.97);
      lamps.push(glow);
      this.add(glow);
      const face = new THREE.Mesh(box(2.8, 1.4, 0.1), ps1Mat({ color: '#f4f8ff', unlit: true, fog: false }));
      face.position.set(sx * X * 0.985, 16.5, sz * Z * 0.985);
      face.rotation.y = Math.atan2(sx, sz);
      this.add(face);
    }
    this.add(new THREE.Mesh(mergeParts(parts), ps1Mat({ vertexColors: true })));
    this.lamps = lamps;
  }

  buildScoreboard() {
    const { W, L, margin } = this.course;
    this.sbCanvas = TX.scoreboardCanvas();
    this.sbTex = nearestTex(this.sbCanvas);
    const g = new THREE.Group();
    const board = new THREE.Mesh(new THREE.PlaneGeometry(4, 2), ps1Mat({ map: this.sbTex, unlit: this.time === 'night', affine: false }));
    board.position.y = 2.6;
    g.add(board);
    const frame = new THREE.Mesh(mergeParts([
      { geo: box(4.3, 2.3, 0.2), color: '#2d4a33', matrix: mtx(0, 2.6, -0.12) },
      { geo: box(0.2, 1.6, 0.2), color: '#2d4a33', matrix: mtx(-1.6, 0.8, -0.1) },
      { geo: box(0.2, 1.6, 0.2), color: '#2d4a33', matrix: mtx(1.6, 0.8, -0.1) },
      { geo: roofGeo(4.3, 0.6, 0.5, 0.1), color: '#7a3a2a', matrix: mtx(0, 3.75, -0.1) },
    ]), ps1Mat({ vertexColors: true }));
    g.add(frame);
    g.position.set(W / 2 + margin + 3, 0, L / 2 + margin + 4);
    g.rotation.y = Math.atan2(-g.position.x, -g.position.z) + Math.PI;
    g.rotation.y = -Math.PI * 0.8;
    this.add(g);
    this.scoreboard = g;
  }

  updateScoreboard(names, scores, total, active) {
    const c = this.sbCanvas, g = c.getContext('2d');
    g.fillStyle = '#10261a'; g.fillRect(0, 0, 128, 64);
    g.fillStyle = '#e8c25a'; g.font = 'bold 9px sans-serif'; g.textAlign = 'center';
    g.fillText(this.venue.name.toUpperCase(), 64, 10, 120);
    g.fillRect(4, 13, 120, 1);
    const cols = ['#4a7aff', '#ff5a4a'];
    for (let i = 0; i < names.length; i++) {
      const y = 28 + i * 18;
      g.fillStyle = cols[i]; g.fillRect(6, y - 8, 8, 8);
      g.fillStyle = i === active ? '#ffffff' : '#c8d4c8'; g.font = 'bold 10px sans-serif'; g.textAlign = 'left';
      g.fillText(names[i].toUpperCase().slice(0, 12), 18, y, 80);
      g.textAlign = 'right'; g.fillStyle = '#ffe9a0'; g.font = 'bold 13px monospace';
      g.fillText(String(scores[i]), 122, y + 1);
    }
    g.fillStyle = '#8aa08a'; g.font = '8px sans-serif'; g.textAlign = 'center';
    g.fillText(`FIRST TO ${total}`, 64, 62);
    this.sbTex.needsUpdate = true;
  }

  cheer(amount = 1) {
    for (const s of this.spectators) s.cheer(amount * (0.6 + Math.random() * 0.4), Math.random() * 0.3);
  }

  update(dt, t) {
    SHARED.uTime.value = t;
    for (const s of this.spectators) s.update(dt);
    for (const b of this.birds) {
      const u = b.userData; u.a += dt * u.s;
      b.position.set(u.cx + Math.cos(u.a) * u.r, u.h + Math.sin(u.a * 3) * 1.5, u.cz + Math.sin(u.a) * u.r);
      b.rotation.y = -u.a;
      b.scale.y = 1 + Math.sin(t * 10 + u.r) * 0.8;
    }
  }
}

function clockTex() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d');
  g.fillStyle = '#f4f1e6'; g.beginPath(); g.arc(16, 16, 15, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#1a1a1a'; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#1a1a1a';
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.fillRect(16 + Math.cos(a) * 12 - 1, 16 + Math.sin(a) * 12 - 1, 2, 2); }
  g.lineWidth = 2; g.beginPath(); g.moveTo(16, 16); g.lineTo(16, 6); g.moveTo(16, 16); g.lineTo(23, 18); g.stroke();
  return nearestTex(c);
}
