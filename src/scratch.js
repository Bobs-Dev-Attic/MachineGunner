// Scratch objects shared by game.js and the modules split from it, so a value set in one method
// and read in another is the same object, as when they were one file. Never hold on to one.
import * as THREE from 'three';

export const _shA = new THREE.Vector3(), _shB = new THREE.Vector3(), _shC = new THREE.Vector3(), _shX = new THREE.Vector3(), _shY = new THREE.Vector3(), _shZ = new THREE.Vector3();
export const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _dir = new THREE.Vector3(), _v3 = new THREE.Vector3();
export const _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
export const _w = new THREE.Vector3(), _w2 = new THREE.Vector3(), _w3 = new THREE.Vector3(); // scratch that must not alias _v/_v2
export const raycaster = new THREE.Raycaster();
