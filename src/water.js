import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { heightAt, streamZ, streams, craters, pondLevel, MAP } from './terrain.js';

// Streams, canals and flooded shell holes: ribbons and discs of water that follow the
// channels terrain.js carves. One shader does running water, still ponds and ice.

// Drawn like everything else: flat-shaded polygons. The surface is a coarse mesh of uneven
// triangles that heave gently; each facet takes one flat tone from how it tilts to the light
// and the sky, a facet now and then catches the sun whole, and the banks wear a hard band of
// foam. No fine ripples, no glints: it should look made of the same stuff as the ground.
const VERT = /* glsl */`
#include <fog_pars_vertex>
uniform float uTime, uFlow, uIce, uRain;
attribute float aTone;
varying vec3 vW;
varying vec2 vUv;
varying float vTone;
void main() {
  vTone = aTone;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  // A slow swell: long, low waves running with the current (none under ice).
  float amp = (0.13 + uRain * 0.06) * (1.0 - uIce);
  wp.y += (sin(wp.x * 0.55 + wp.z * 0.2 + uTime * (0.8 + uFlow * 1.6)) * 0.6
         + sin(wp.z * 1.3 - wp.x * 0.35 + uTime * 1.1) * 0.4) * amp * (1.0 - smoothstep(0.85, 1.0, uv.y) * 0.6);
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
varying float vTone;
#include <fog_pars_fragment>
void main() {
  // The facet's own normal: one per triangle, so each is a flat plane of colour.
  vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
  if (N.y < 0.0) N = -N;
  vec3 V = normalize(cameraPosition - vW);
  float tilt = clamp(1.0 - N.y, 0.0, 1.0) * 30.0;            // how far this facet leans
  float lit = clamp(dot(N, uSunDir), 0.0, 1.0);
  float sky = 0.18 + 0.32 * pow(1.0 - max(dot(N, V), 0.0), 3.0) + tilt * 0.35;
  vec3 col = mix(uDeep, uSky, clamp(sky, 0.0, 0.85));
  col *= 0.86 + lit * 0.22;
  // Each triangle its own shade, a touch lighter or darker, like the ground's.
  col = mix(col * (0.88 + vTone * 0.2), uSky, vTone * 0.08);
  // A facet turned just right flashes with the sun, the whole of it at once.
  vec3 R = reflect(-V, N);
  col = mix(col, uSunCol * 0.85 + uSky * 0.15, step(0.985, dot(R, uSunDir)) * 0.55 * (1.0 - uDark));
  // A hard band of foam along the banks of running water.
  float foam = step(0.8, vUv.y) * step(0.01, uFlow) * (1.0 - uIce);
  col = mix(col, vec3(0.78, 0.8, 0.76) * (1.0 - uDark * 0.75), foam * 0.55);
  float a = mix(0.9, 0.97, uIce);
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

/** Every triangle its own three corners, with one random tone for the whole triangle. */
function faceted(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  const n = g.attributes.position.count, tone = new Float32Array(n);
  let seed = 1234567;
  for (let i = 0; i < n; i += 3) {
    seed = (seed * 16807) % 2147483647;
    tone[i] = tone[i + 1] = tone[i + 2] = seed / 2147483647;
  }
  g.setAttribute('aTone', new THREE.BufferAttribute(tone, 1));
  return g;
}

/** Builds the current map's water. Returns { group, mats, nearest(pos), update(...), dispose() }. */
export function createWater(scene) {
  const group = new THREE.Group();
  const mats = [];
  const ice = !!(MAP.water && MAP.water.ice);
  // Streams: a strip along the centre line, at the stream's surface height.
  for (const s of streams) {
    const xs = [], W = s.w * 0.92, across = [-1, -0.5, 0, 0.5, 1];
    for (let x = -140; x <= 140; x += 2.6) xs.push(x);
    const pos = [], uv = [], idx = [];
    // Uneven triangles: each inner point nudged a little, so the facets aren't a neat grid.
    let seed = 7 + s.z * 13;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
    for (const x of xs) {
      for (const a of across) {
        const inner = Math.abs(a) < 1, xj = x + (inner ? rnd() * 1.3 : 0);
        const zc = streamZ(s, xj), y = heightAt(xj, zc, true) + s.d * 0.55 + 0.02;
        pos.push(xj, y, zc + (a + (inner ? rnd() * 0.25 : 0)) * W); uv.push(xj / 10, Math.abs(a));
      }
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
    group.add(new THREE.Mesh(faceted(geo), mat));
  }
  // Flooded shell holes: discs at the water line, all in one mesh.
  const discs = [];
  for (const c of craters) {
    if (!c.pond) continue;
    const g = new THREE.CircleGeometry(c.r * 0.68, 7); // a few big facets
    g.rotateX(-Math.PI / 2);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0, Math.hypot(uv.getX(i) - 0.5, uv.getY(i) - 0.5) * 2);
    g.translate(c.x, pondLevel(c) + 0.01, c.z);
    discs.push(g);
  }
  if (discs.length) {
    const mat = makeMat(0, ice);
    mats.push(mat);
    group.add(new THREE.Mesh(faceted(mergeGeometries(discs)), mat));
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
