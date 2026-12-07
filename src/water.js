import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { heightAt, streamZ, streams, craters, pondLevel, MAP } from './terrain.js';

// Streams, canals and flooded shell holes: ribbons and discs of water that follow the
// channels terrain.js carves. One shader does running water, still ponds and ice.

const VERT = /* glsl */`
#include <fog_pars_vertex>
varying vec3 vW;
varying vec2 vUv;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz; vUv = uv;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAG = /* glsl */`
uniform float uTime, uFlow, uIce, uRain, uDark;
uniform vec3 uDeep, uSky, uSunDir, uSunCol;
varying vec3 vW;
varying vec2 vUv;
#include <fog_pars_fragment>
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float waves(vec2 p) {
  return noise(p * 0.9 + vec2(uTime * uFlow * 1.6, uTime * 0.13)) * 0.6
       + noise(p * 2.3 - vec2(uTime * uFlow * 2.4, -uTime * 0.21)) * 0.4;
}
void main() {
  vec2 p = vW.xz;
  float e = 0.08, amp = mix(0.32, 0.03, uIce);
  float h0 = waves(p);
  vec3 N = normalize(vec3((h0 - waves(p + vec2(e, 0.0))) / e * amp, 1.0, (h0 - waves(p + vec2(0.0, e))) / e * amp));
  // Raindrop rings.
  if (uRain > 0.01 && uIce < 0.5) {
    vec2 c = floor(p * 1.5), f = fract(p * 1.5) - 0.5 - (vec2(hash(c + 3.1), hash(c + 7.7)) - 0.5) * 0.4;
    float r = hash(c), t = fract(uTime * 0.9 + r * 7.0);
    float ring = abs(length(f) - t * 0.45);
    float k = (1.0 - smoothstep(0.0, 0.05, ring)) * (1.0 - t) * uRain * step(r, 0.6);
    N.xz += normalize(f + 1e-4) * k * 0.7; N = normalize(N);
  }
  vec3 V = normalize(cameraPosition - vW);
  float fres = 0.14 + 0.86 * pow(1.0 - max(dot(N, V), 0.0), 4.0);
  vec3 col = mix(uDeep, uSky, fres);
  vec3 R = reflect(-V, N);
  col += uSunCol * pow(max(dot(R, uSunDir), 0.0), mix(80.0, 220.0, uIce)) * 1.5;
  // Foam along the banks of running water; cracks in ice.
  float edge = smoothstep(0.72, 1.0, vUv.y);
  float foam = edge * (0.4 + 0.6 * noise(p * 4.0 + vec2(uTime * uFlow * 3.0, 0.0)));
  col = mix(col, vec3(0.8, 0.82, 0.78) * (1.0 - uDark * 0.75), foam * 0.4 * (1.0 - uIce) * step(0.01, uFlow));
  if (uIce > 0.5) {
    float cr = 1.0 - smoothstep(0.0, 0.035, abs(noise(p * 0.8) - 0.5));
    col = mix(col, col * 0.62, cr * 0.7);
  }
  float a = mix(0.84, 0.96, uIce) * (1.0 - smoothstep(0.9, 1.0, vUv.y) * 0.5);
  gl_FragColor = vec4(col, a);
  #include <fog_fragment>
  gl_FragColor.rgb = max(gl_FragColor.rgb, 0.0);
  // Its colours are meant as they appear on screen: pass them through the renderer's output
  // encoding (a no-op on screen, correct when the frame goes through depth of field).
  gl_FragColor.rgb = mix(gl_FragColor.rgb / 12.92, pow((gl_FragColor.rgb + 0.055) / 1.055, vec3(2.4)), step(0.04045, gl_FragColor.rgb));
  #include <colorspace_fragment>
}`;

function makeMat(flow, ice) {
  return new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 }, uFlow: { value: flow }, uIce: { value: ice ? 1 : 0 }, uRain: { value: 0 }, uDark: { value: 0 },
      uDeep: { value: new THREE.Color(ice ? 0x9fb4be : 0x27352f) }, uSky: { value: new THREE.Color(0x9aa6a8) },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(0xffffff) },
    }]),
  });
}

/** Builds the current map's water. Returns { group, mats, nearest(pos), update(...), dispose() }. */
export function createWater(scene) {
  const group = new THREE.Group();
  const mats = [];
  const ice = !!(MAP.water && MAP.water.ice);
  // Streams: a strip along the centre line, at the stream's surface height.
  for (const s of streams) {
    const xs = [], W = s.w * 0.92, across = [-1, -0.5, 0, 0.5, 1];
    for (let x = -140; x <= 140; x += 2) xs.push(x);
    const pos = [], uv = [], idx = [];
    for (const x of xs) {
      const zc = streamZ(s, x), y = heightAt(x, zc, true) + s.d * 0.55 + 0.02;
      for (const a of across) { pos.push(x, y, zc + a * W); uv.push(x / 10, Math.abs(a)); }
    }
    const n = across.length;
    for (let i = 0; i < xs.length - 1; i++) {
      for (let j = 0; j < n - 1; j++) {
        const a = i * n + j, b = a + n;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    const mat = makeMat(s.ice ? 0 : s.flow, s.ice);
    mats.push(mat);
    group.add(new THREE.Mesh(geo, mat));
  }
  // Flooded shell holes: discs at the water line, all in one mesh.
  const discs = [];
  for (const c of craters) {
    if (!c.pond) continue;
    const g = new THREE.CircleGeometry(c.r * 0.68, 12);
    g.rotateX(-Math.PI / 2);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0, Math.hypot(uv.getX(i) - 0.5, uv.getY(i) - 0.5) * 2);
    g.translate(c.x, pondLevel(c) + 0.01, c.z);
    discs.push(g);
  }
  if (discs.length) {
    const mat = makeMat(0, ice);
    mats.push(mat);
    group.add(new THREE.Mesh(mergeGeometries(discs), mat));
  }
  scene.add(group);

  return {
    group, mats,
    /** Distance from `pos` to the nearest running water (for the babbling-brook ambience). */
    streamDistance(pos) {
      let best = Infinity;
      for (const s of streams) if (!s.ice) best = Math.min(best, Math.abs(pos.z - streamZ(s, pos.x)));
      return best;
    },
    update(t, { sky, sunDir, sunCol, rain, dark }) {
      for (const m of mats) {
        const u = m.uniforms;
        u.uTime.value = t; u.uRain.value = rain; u.uDark.value = dark;
        u.uSky.value.copy(sky); u.uSunDir.value.copy(sunDir); u.uSunCol.value.copy(sunCol);
      }
    },
    dispose() {
      scene.remove(group);
      group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      for (const m of mats) m.dispose();
    },
  };
}
