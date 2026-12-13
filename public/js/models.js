// Low-poly models: balls, mallets, hoops, peg, player characters and spectators.
import * as THREE from '../vendor/three.module.min.js';
import { ps1Mat, mergeParts, mtx } from './ps1.js';
import { faceTex, hairTex, torsoTex, glassesTex, ballTex, shadowTex, shade } from './textures.js';
import { BALL_R } from './physics.js';

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, s = 8) => new THREE.CylinderGeometry(rt, rb, h, s);

export function makeBall(color) {
  const g = new THREE.IcosahedronGeometry(BALL_R, 1);
  const m = new THREE.Mesh(g, ps1Mat({ map: ballTex(color), color: 0xffffff }));
  return m;
}

export function makeShadow(size = 0.12) {
  const g = new THREE.PlaneGeometry(size, size);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, ps1Mat({ map: shadowTex(), transparent: true, unlit: true, color: 0xffffff, affine: false }));
  m.renderOrder = 1;
  return m;
}

export function makeMallet(accent = '#2456c9') {
  // Group origin = pivot; shaft hangs down -y; head along z at y=-len
  const parts = [];
  const len = 1.309;
  parts.push({ geo: cyl(0.014, 0.016, 0.89), color: '#d9c49a', matrix: mtx(0, -0.38 - 0.445, 0) });
  // grip wrap
  parts.push({ geo: cyl(0.018, 0.018, 0.2), color: '#2a2220', matrix: mtx(0, -0.48, 0) });
  // head (along z)
  parts.push({ geo: cyl(0.042, 0.042, 0.23, 8), color: '#6b3e22', matrix: mtx(0, -len, 0, Math.PI / 2) });
  parts.push({ geo: cyl(0.044, 0.044, 0.02, 8), color: '#c9a640', matrix: mtx(0, -len, 0.1, Math.PI / 2) });
  parts.push({ geo: cyl(0.044, 0.044, 0.02, 8), color: '#c9a640', matrix: mtx(0, -len, -0.1, Math.PI / 2) });
  parts.push({ geo: cyl(0.0425, 0.0425, 0.03, 8), color: accent, matrix: mtx(0, -len, 0, Math.PI / 2) });
  const g = mergeParts(parts);
  return new THREE.Mesh(g, ps1Mat({ vertexColors: true }));
}

export function makeHoop(course, crown = '#f4f4f4') {
  const off = course.halfGap + course.uprightR;
  const h = 0.31, r = 0.011;
  const parts = [
    { geo: cyl(r, r, h, 6), color: '#f4f4f4', matrix: mtx(-off, h / 2, 0) },
    { geo: cyl(r, r, h, 6), color: '#f4f4f4', matrix: mtx(off, h / 2, 0) },
    { geo: box(off * 2 + r * 2, 0.024, 0.024), color: crown, matrix: mtx(0, h, 0) },
  ];
  return new THREE.Mesh(mergeParts(parts), ps1Mat({ vertexColors: true }));
}

export function makePeg() {
  const parts = [];
  const r = 0.019, H = 0.46;
  parts.push({ geo: cyl(r, r, H - 0.12, 8), color: '#f2f2ee', matrix: mtx(0, (H - 0.12) / 2, 0) });
  ['#2456c9', '#c62a22', '#1b1b1e', '#e8c21e'].forEach((c, i) => {
    parts.push({ geo: cyl(r, r, 0.03, 8), color: c, matrix: mtx(0, H - 0.015 - i * 0.03, 0) });
  });
  parts.push({ geo: cyl(0.004, r, 0.02, 8), color: '#f2f2ee', matrix: mtx(0, H + 0.01, 0) });
  return new THREE.Mesh(mergeParts(parts), ps1Mat({ vertexColors: true }));
}

// ---------------- Characters ----------------
const LEAN_ADDRESS = 0.62;
const HIP_Y = 0.92;
const TORSO_H = 0.53;
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _up = new THREE.Vector3(0, -1, 0), _q = new THREE.Quaternion();

export const POSES = {
  address: { lean: LEAN_ADDRESS, py: 0, pz: 0, phi: 0, head: -0.55, left: 'mallet', bob: 0 },
  stand: { lean: 0.04, py: -0.12, pz: -0.04, phi: -0.12, head: 0.0, left: 'hip', bob: 0 },
  watch: { lean: 0.1, py: -0.12, pz: -0.06, phi: -0.16, head: 0.12, left: 'hip', bob: 0 },
  celebrate: { lean: -0.12, py: 0.05, pz: 0, phi: -2.75, head: 0.3, left: 'mallet', bob: 1 },
  dismay: { lean: 0.35, py: -0.12, pz: -0.04, phi: -0.08, head: -0.5, left: 'head', bob: 0 },
};

export class Character {
  constructor(char, accent = '#2456c9') {
    this.char = char;
    const look = char.look;
    this.look = look;
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    const solid = (c) => ps1Mat({ color: c, screendoor: true });
    // --- legs & hips ---
    const trousers = look.trousers;
    const shoe = look.coat ? '#1a1410' : '#f4f1ea';
    const legParts = [];
    if (look.skirt) {
      legParts.push({ geo: cyl(0.2, 0.29, 0.55, 8), color: look.top, matrix: mtx(0, HIP_Y - 0.25, 0) });
      legParts.push({ geo: box(0.1, 0.45, 0.11), color: '#e8d6c6', matrix: mtx(-0.1, 0.27, 0) });
      legParts.push({ geo: box(0.1, 0.45, 0.11), color: '#e8d6c6', matrix: mtx(0.1, 0.27, 0) });
    } else {
      legParts.push({ geo: box(0.15, HIP_Y - 0.06, 0.17), color: trousers, matrix: mtx(-0.11, (HIP_Y + 0.06) / 2, 0.02, 0, 0, 0.04) });
      legParts.push({ geo: box(0.15, HIP_Y - 0.06, 0.17), color: trousers, matrix: mtx(0.11, (HIP_Y + 0.06) / 2, 0.02, 0, 0, -0.04) });
      legParts.push({ geo: box(0.36, 0.16, 0.22), color: trousers, matrix: mtx(0, HIP_Y - 0.02, 0.01) });
    }
    legParts.push({ geo: box(0.13, 0.08, 0.28), color: shoe, matrix: mtx(-0.13, 0.04, -0.04) });
    legParts.push({ geo: box(0.13, 0.08, 0.28), color: shoe, matrix: mtx(0.13, 0.04, -0.04) });
    if (look.coat) {
      // long overcoat skirt
      legParts.push({ geo: box(0.44, 0.5, 0.27), color: look.top, matrix: mtx(0, HIP_Y - 0.22, 0.01) });
      legParts.push({ geo: box(0.02, 0.5, 0.01), color: shade(look.top, 1.8), matrix: mtx(0.0, HIP_Y - 0.22, -0.13) });
    }
    this.legs = new THREE.Mesh(mergeParts(legParts), ps1Mat({ vertexColors: true }));
    this.body.add(this.legs);

    // --- torso ---
    this.torso = new THREE.Group();
    this.torso.position.y = HIP_Y;
    this.body.add(this.torso);
    const topCol = look.vest || look.top;
    const tTex = torsoTex(look);
    const torsoMats = [solid(topCol), solid(topCol), solid(look.coat ? look.top : topCol), solid(topCol), solid(topCol), ps1Mat({ map: tTex })];
    const tw = look.coat ? 0.44 : 0.4;
    const torsoMesh = new THREE.Mesh(box(tw, 0.56, 0.25), torsoMats);
    torsoMesh.position.y = 0.28;
    this.torso.add(torsoMesh);
    if (look.coat) {
      // turned-up collar
      const col = new THREE.Mesh(box(0.3, 0.1, 0.22), solid(shade(look.top, 1.3)));
      col.position.set(0, 0.57, 0.02);
      this.torso.add(col);
    }
    const neck = new THREE.Mesh(box(0.1, 0.1, 0.1), solid(look.skin));
    neck.position.y = 0.6;
    this.torso.add(neck);

    // --- head ---
    this.head = new THREE.Group();
    this.head.position.y = 0.63;
    this.torso.add(this.head);
    const side = ps1Mat({ map: hairTex(look, true) });
    const top = ps1Mat({ map: hairTex(look, false) });
    const headMats = [side, side, top, solid(look.skin), top, ps1Mat({ map: faceTex(look) })];
    const headMesh = new THREE.Mesh(box(0.2, 0.25, 0.22), headMats);
    headMesh.position.y = 0.13;
    this.head.add(headMesh);
    this.addHair(look);
    if (look.beard) {
      const bt = hairTex({ hair: look.beard, hairStyle: 'short', skin: look.skin, hairSide: look.beardDark });
      const beard = new THREE.Mesh(box(0.19, 0.08, 0.1), ps1Mat({ map: bt }));
      beard.position.set(0, 0.02, -0.07);
      this.head.add(beard);
    }
    if (look.glasses && look.rectGlasses || look.shades) {
      const gm = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.055), ps1Mat({ map: glassesTex(look.shades ? '#0c0c0c' : look.glasses), alphaTest: true, side: THREE.DoubleSide }));
      gm.position.set(0, 0.145, -0.116);
      gm.rotation.y = Math.PI;
      this.head.add(gm);
      // temple arms
      const armG = box(0.008, 0.008, 0.2);
      for (const sx of [-1, 1]) {
        const a = new THREE.Mesh(armG, solid(look.shades ? '#0c0c0c' : look.glasses));
        a.position.set(sx * 0.103, 0.16, -0.02);
        this.head.add(a);
      }
    }
    this.addHat(look);

    // --- arms (stretchy, endpoint-driven) ---
    const sleeve = look.coat ? look.top : look.top;
    this.arms = [];
    for (const sx of [-1, 1]) {
      const g = new THREE.Group();
      const sl = new THREE.Mesh(box(0.11, 1, 0.11), solid(sleeve));
      sl.position.y = -0.5;
      g.add(sl);
      if (look.vest && !look.coat) {
        const cuff = new THREE.Mesh(box(0.115, 0.06, 0.115), solid('#ffffff'));
        cuff.position.y = -0.95;
        g.add(cuff);
      }
      const hand = new THREE.Mesh(box(0.08, 0.1, 0.08), solid(look.skin));
      this.body.add(g);
      this.body.add(hand);
      this.arms.push({ g, hand, sx });
    }

    // --- mallet / swing ---
    this.swing = new THREE.Group();
    this.mallet = makeMallet(accent);
    this.swing.add(this.mallet);
    this.body.add(this.swing);

    // shadow
    this.shadow = makeShadow(0.9);
    this.shadow.position.y = 0.012;
    this.root.add(this.shadow);

    // all character materials support dithered (screen-door) transparency
    this.mats = [];
    this.root.traverse(o => {
      if (!o.material || o === this.shadow) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      ms.forEach((m, i) => {
        if (!('SCREENDOOR' in m.defines)) { m.defines.SCREENDOOR = ''; m.needsUpdate = true; }
        this.mats.push(m);
      });
    });
    this.opacity = 1;
    this.pose = { ...POSES.stand };
    this.target = POSES.stand;
    this.phiOverride = null;
    this.t = Math.random() * 10;
    this.jump = 0;
    this.update(0);
  }

  addHair(look) {
    const hairMat = ps1Mat({ map: hairTex(look, false) });
    const add = (geo, x, y, z, rx = 0, mat = hairMat) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.x = rx; this.head.add(m); return m; };
    switch (look.hairStyle) {
      case 'ivey':
        // swept-up top, short greying sides
        add(box(0.19, 0.07, 0.2), 0, 0.27, 0.0);
        add(box(0.17, 0.05, 0.08), 0, 0.3, -0.06, -0.3);
        add(box(0.214, 0.12, 0.17), 0, 0.2, 0.03, 0, ps1Mat({ map: hairTex(look, true) }));
        break;
      case 'bun': add(box(0.22, 0.06, 0.23), 0, 0.27, 0.01); add(box(0.1, 0.1, 0.1), 0, 0.27, 0.13); break;
      case 'long': add(box(0.22, 0.06, 0.23), 0, 0.27, 0.01); add(box(0.23, 0.3, 0.06), 0, 0.08, 0.11); break;
      case 'puff': add(box(0.27, 0.16, 0.25), 0, 0.31, 0.02); break;
      case 'spiky':
        add(box(0.21, 0.04, 0.23), 0, 0.27, 0.0);
        for (let i = 0; i < 5; i++) { const s = add(cyl(0, 0.04, 0.1, 4), -0.07 + i * 0.035, 0.32, (i % 2) * 0.05 - 0.02); s.rotation.z = (i - 2) * 0.2; }
        break;
      case 'swoop': add(box(0.22, 0.07, 0.24), 0, 0.28, 0.0); add(box(0.15, 0.05, 0.08), 0.03, 0.28, -0.12, 0.2); break;
      case 'side': add(box(0.21, 0.05, 0.23), 0, 0.27, 0.0); break;
      case 'bald': break;
      default: add(box(0.21, 0.05, 0.23), 0, 0.27, 0.0);
    }
  }

  addHat(look) {
    if (!look.hat) return;
    const c = look.hatColor || '#eee';
    const parts = [];
    if (look.hat === 'panama') {
      parts.push({ geo: cyl(0.19, 0.19, 0.015, 10), color: c, matrix: mtx(0, 0.275, 0) });
      parts.push({ geo: cyl(0.1, 0.12, 0.1, 8), color: c, matrix: mtx(0, 0.33, 0) });
      parts.push({ geo: cyl(0.121, 0.121, 0.025, 8), color: '#2a2a2a', matrix: mtx(0, 0.295, 0) });
    } else if (look.hat === 'sunhat') {
      parts.push({ geo: cyl(0.26, 0.27, 0.015, 12), color: c, matrix: mtx(0, 0.27, 0) });
      parts.push({ geo: cyl(0.11, 0.13, 0.09, 8), color: c, matrix: mtx(0, 0.32, 0) });
      parts.push({ geo: cyl(0.131, 0.131, 0.03, 8), color: '#d77fa0', matrix: mtx(0, 0.295, 0) });
    } else if (look.hat === 'cap') {
      parts.push({ geo: box(0.22, 0.06, 0.24), color: c, matrix: mtx(0, 0.29, 0.0) });
      parts.push({ geo: box(0.2, 0.015, 0.08), color: shade(c, 0.8), matrix: mtx(0, 0.27, -0.14) });
    } else if (look.hat === 'visor') {
      parts.push({ geo: box(0.22, 0.04, 0.23), color: c, matrix: mtx(0, 0.24, 0.0) });
      parts.push({ geo: box(0.2, 0.012, 0.1), color: '#2a8a3a', matrix: mtx(0, 0.23, -0.15) });
    }
    const m = new THREE.Mesh(mergeParts(parts), ps1Mat({ vertexColors: true }));
    this.head.add(m);
  }

  setPose(name) { this.target = POSES[name]; this.poseName = name; }
  setOpacity(o) {
    if (Math.abs(o - this.opacity) < 0.001) return;
    this.opacity = o;
    for (const m of this.mats) m.uniforms.uOpacity.value = o;
  }

  // world position of the mallet head at contact in root-local space
  static contactOffset() {
    // shoulder mid at address: (0, HIP_Y + TORSO_H*cos(lean), -TORSO_H*sin(lean))
    return -(TORSO_H + 0.03) * Math.sin(LEAN_ADDRESS);
  }

  update(dt) {
    this.t += dt;
    const p = this.pose, T = this.target;
    const k = 1 - Math.exp(-dt * 9);
    for (const key of ['lean', 'py', 'pz', 'phi', 'head']) p[key] += (T[key] - p[key]) * k;
    p.left = T.left;
    // idle breathing / sway
    const breath = Math.sin(this.t * 1.8) * 0.012;
    let bob = 0;
    if (T.bob) { bob = Math.abs(Math.sin(this.t * 7)) * 0.18; }
    this.body.position.y = bob;
    this.torso.rotation.x = -(p.lean + breath);
    this.head.rotation.x = p.head - p.lean * 0.1;
    if (this.poseName === 'stand' || this.poseName === 'watch') this.head.rotation.y = Math.sin(this.t * 0.4) * 0.3;
    else this.head.rotation.y *= 0.9;
    // shoulders in body space
    const lean = p.lean + breath;
    const sy = HIP_Y + (TORSO_H) * Math.cos(lean), sz = -(TORSO_H) * Math.sin(lean);
    const phi = this.phiOverride !== null ? this.phiOverride : p.phi;
    this.swing.position.set(0, sy + p.py, sz + p.pz);
    this.swing.rotation.x = -phi;
    this.swing.updateMatrix();
    // arms: shoulder → hand on shaft
    for (const a of this.arms) {
      const sh = _v.set(a.sx * 0.21, sy - 0.03 * Math.cos(lean), sz + 0.03 * Math.sin(lean));
      let hand;
      if (a.sx < 0 && p.left === 'hip') hand = _v2.set(-0.26, HIP_Y - 0.1, sz * 0.3 + 0.02);
      else if (a.sx < 0 && p.left === 'head') hand = _v2.set(-0.05, sy + 0.25, sz - 0.12);
      else {
        const along = a.sx < 0 ? 0.42 : 0.52;
        hand = _v2.set(a.sx * 0.03, -along, 0).applyMatrix4(this.swing.matrix);
      }
      const dir = hand.clone().sub(sh);
      const len = dir.length();
      a.g.position.copy(sh);
      _q.setFromUnitVectors(_up, dir.normalize());
      a.g.quaternion.copy(_q);
      a.g.scale.set(1, Math.max(0.2, len - 0.04), 1);
      a.hand.position.copy(hand);
      a.hand.quaternion.copy(_q);
    }
  }
}

// --- Spectators ---
const SKINS = ['#f1c7a5', '#e3ad86', '#c68a62', '#8d5a3b', '#5e3a24', '#f4d0b5'];
const HAIRS = ['#2a1a10', '#5a3a20', '#a87a3a', '#d8c07a', '#cfcfcf', '#7a2a14', '#111111'];
const CLOTHES = ['#f4f1e6', '#d9e4f2', '#f2d7d7', '#2a4a7a', '#7a2a3a', '#3a6a3a', '#e8c25a', '#a8a8b8', '#f0b8c8', '#5a8ac8'];

export class Spectator {
  constructor(rng, seated = true) {
    const r = () => rng();
    const pick = a => a[Math.floor(r() * a.length)];
    const skin = pick(SKINS), hair = pick(HAIRS), cloth = pick(CLOTHES), legs = r() < 0.5 ? '#f1eee4' : pick(['#3a3a4a', '#6a5a4a', '#2a3a5a']);
    this.group = new THREE.Group();
    const parts = [];
    const sitY = seated ? 0.45 : 0.9;
    if (seated) {
      parts.push({ geo: box(0.32, 0.14, 0.42), color: legs, matrix: mtx(0, sitY, -0.12) });
      parts.push({ geo: box(0.3, 0.45, 0.14), color: legs, matrix: mtx(0, 0.23, -0.3) });
    } else {
      parts.push({ geo: box(0.3, 0.9, 0.16), color: legs, matrix: mtx(0, 0.45, 0) });
    }
    parts.push({ geo: box(0.38, 0.5, 0.22), color: cloth, matrix: mtx(0, sitY + 0.32, 0) });
    this.body = new THREE.Mesh(mergeParts(parts), ps1Mat({ vertexColors: true }));
    this.group.add(this.body);
    const hp = [];
    hp.push({ geo: box(0.19, 0.22, 0.2), color: skin, matrix: mtx(0, 0.11, 0) });
    hp.push({ geo: box(0.2, 0.07, 0.21), color: hair, matrix: mtx(0, 0.23, 0.01) });
    hp.push({ geo: box(0.2, 0.14, 0.06), color: hair, matrix: mtx(0, 0.15, 0.09) });
    // eyes
    hp.push({ geo: box(0.03, 0.025, 0.01), color: '#222', matrix: mtx(-0.045, 0.13, -0.1) });
    hp.push({ geo: box(0.03, 0.025, 0.01), color: '#222', matrix: mtx(0.045, 0.13, -0.1) });
    const hatRoll = r();
    if (hatRoll < 0.3) {
      hp.push({ geo: cyl(0.17, 0.17, 0.012, 8), color: '#ece0b8', matrix: mtx(0, 0.25, 0) });
      hp.push({ geo: cyl(0.09, 0.11, 0.08, 8), color: '#ece0b8', matrix: mtx(0, 0.29, 0) });
    } else if (hatRoll < 0.4) {
      hp.push({ geo: cyl(0.2, 0.2, 0.012, 8), color: pick(['#f6c8d8', '#f8f0d0', '#c8e0f8']), matrix: mtx(0, 0.25, 0) });
      hp.push({ geo: cyl(0.09, 0.11, 0.07, 8), color: '#f8f0d0', matrix: mtx(0, 0.285, 0) });
    }
    this.head = new THREE.Mesh(mergeParts(hp), ps1Mat({ vertexColors: true }));
    this.head.position.y = sitY + 0.62;
    this.group.add(this.head);
    this.arms = [];
    for (const sx of [-1, 1]) {
      const g = new THREE.Group();
      g.position.set(sx * 0.23, sitY + 0.52, 0);
      const ag = mergeParts([{ geo: box(0.09, 0.44, 0.09), color: cloth, matrix: mtx(0, -0.22, 0) }, { geo: box(0.07, 0.08, 0.07), color: skin, matrix: mtx(0, -0.47, 0) }]);
      const a = new THREE.Mesh(ag, ps1Mat({ vertexColors: true }));
      g.add(a);
      this.group.add(g);
      this.arms.push({ g, sx });
    }
    this.t = r() * 10;
    this.speed = 0.7 + r() * 0.6;
    this.excite = 0;
    this.mood = 'idle';
    this.sitY = sitY;
  }
  cheer(amount = 1, delay = 0) { this.excite = Math.max(this.excite, amount); this.delay = delay; }
  update(dt) {
    this.t += dt * this.speed;
    if (this.delay > 0) { this.delay -= dt; }
    const ex = this.delay > 0 ? 0 : this.excite;
    this.excite = Math.max(0, this.excite - dt * 0.25);
    this.head.rotation.y = Math.sin(this.t * 0.5) * 0.4;
    this.head.position.y = this.sitY + 0.62 + (ex > 0.6 ? Math.abs(Math.sin(this.t * 9)) * 0.04 : 0);
    for (const a of this.arms) {
      if (ex > 0.05) {
        const clap = Math.sin(this.t * 22) * 0.25;
        a.g.rotation.x = -1.2 - (ex > 0.8 ? 0.8 : 0);
        a.g.rotation.z = a.sx * (0.35 + clap);
      } else {
        a.g.rotation.x = -0.5 + Math.sin(this.t * 0.7 + a.sx) * 0.03;
        a.g.rotation.z = a.sx * 0.08;
      }
    }
  }
}
