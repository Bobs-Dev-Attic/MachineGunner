import * as THREE from 'three';
import * as CANNON from 'cannon-es';

// Deterministic PRNG so terrain/craters are identical every run.
export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = mulberry32(1944);
export const craters = [];
for (let i = 0; i < 26; i++) {
  craters.push({
    x: (rng() - 0.5) * 150,
    z: -12 - rng() * 140,
    r: 2.5 + rng() * 4,
    d: 0.6 + rng() * 1.1,
  });
}

// Height function shared by visuals, physics and AI.
export function heightAt(x, z) {
  let h = 0;
  h += Math.sin(x * 0.045) * 1.2 + Math.cos(z * 0.038) * 1.0;
  h += Math.sin(x * 0.13 + z * 0.07) * 0.35 + Math.cos(x * 0.09 - z * 0.15) * 0.3;
  // Rising ground behind the player, the defensive hill at the origin.
  const d2 = x * x + z * z;
  h += 2.2 * Math.exp(-d2 / 220);
  h += Math.max(0, z) * 0.08;
  // Distant ridges framing the battlefield.
  h += Math.max(0, Math.abs(x) - 70) * 0.25;
  h += Math.max(0, -z - 165) * 0.3;
  for (const c of craters) {
    const dx = x - c.x, dz = z - c.z;
    const q = (dx * dx + dz * dz) / (c.r * c.r);
    if (q < 1.6) {
      h -= c.d * Math.max(0, 1 - q);          // bowl
      h += c.d * 0.45 * Math.exp(-((q - 1.1) ** 2) * 12); // rim
    }
  }
  return h;
}

export function createTerrain(scene, world, groundMaterial) {
  // ---- visual mesh: flat shaded, per-face colour jitter for low-poly look
  const minX = -140, maxX = 140, minZ = -230, maxZ = 50, es = 2.5;
  const nx = Math.round((maxX - minX) / es), nz = Math.round((maxZ - minZ) / es);
  const positions = [], colors = [];
  const c1 = new THREE.Color(0x5b6b34), c2 = new THREE.Color(0x6e6239), c3 = new THREE.Color(0x4a3f2a);
  const tmp = new THREE.Color();
  const r = mulberry32(7);
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const x0 = minX + i * es, x1 = x0 + es, z0 = minZ + j * es, z1 = z0 + es;
      const p = [
        [x0, heightAt(x0, z0), z0], [x1, heightAt(x1, z0), z0],
        [x1, heightAt(x1, z1), z1], [x0, heightAt(x0, z1), z1],
      ];
      for (const tri of [[0, 3, 1], [1, 3, 2]]) {
        let cx = 0, cz = 0, cy = 0;
        for (const k of tri) { positions.push(...p[k]); cx += p[k][0]; cy += p[k][1]; cz += p[k][2]; }
        cx /= 3; cy /= 3; cz /= 3;
        // Mud near craters and the no-man's-land strip, grass elsewhere.
        let mud = 0;
        for (const c of craters) {
          const dd = Math.hypot(cx - c.x, cz - c.z) / c.r;
          if (dd < 1.4) mud = Math.max(mud, 1.4 - dd);
        }
        tmp.copy(c1).lerp(c2, Math.min(1, r() * 0.6 + (cz < -10 && cz > -150 ? 0.25 : 0)));
        tmp.lerp(c3, Math.min(1, mud));
        tmp.offsetHSL(0, 0, (r() - 0.5) * 0.04);
        for (let k = 0; k < 3; k++) colors.push(tmp.r, tmp.g, tmp.b);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  mesh.receiveShadow = true;
  scene.add(mesh);

  // ---- physics heightfield covering the playable battlefield
  const pMinX = -90, pMaxX = 90, pMinZ = -175, pMaxZ = 25, pes = 2;
  const pnx = Math.round((pMaxX - pMinX) / pes) + 1, pnz = Math.round((pMaxZ - pMinZ) / pes) + 1;
  const data = [];
  for (let i = 0; i < pnx; i++) {
    const row = [];
    // Heightfield local Y maps to world -Z after the -90deg X rotation.
    for (let j = 0; j < pnz; j++) row.push(heightAt(pMinX + i * pes, pMaxZ - j * pes));
    data.push(row);
  }
  const hf = new CANNON.Heightfield(data, { elementSize: pes });
  const body = new CANNON.Body({ mass: 0, material: groundMaterial });
  body.addShape(hf);
  body.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  body.position.set(pMinX, 0, pMaxZ);
  world.addBody(body);
  return mesh;
}

// Fast analytic ray vs terrain: march then bisect.
export function raycastTerrain(origin, dir, maxDist = 250) {
  let prevT = 0;
  const step = 0.6;
  for (let t = step; t <= maxDist; t += step) {
    const x = origin.x + dir.x * t, y = origin.y + dir.y * t, z = origin.z + dir.z * t;
    if (y < heightAt(x, z)) {
      let a = prevT, b = t;
      for (let k = 0; k < 8; k++) {
        const m = (a + b) / 2;
        const my = origin.y + dir.y * m;
        if (my < heightAt(origin.x + dir.x * m, origin.z + dir.z * m)) b = m; else a = m;
      }
      return b;
    }
    prevT = t;
  }
  return Infinity;
}
