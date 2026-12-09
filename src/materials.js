// Shared material factory: the flat-shaded Lambert look used by props, vehicles and scenery.
import * as THREE from 'three';

/** A flat-shaded Lambert material of `color`, with any extra material options. */
export const lam = (color, o = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...o });
