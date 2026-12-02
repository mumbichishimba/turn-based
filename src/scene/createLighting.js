import * as THREE from 'three';

/**
 * Configures balanced studio daylight and soft shadow casting.
 * @param {THREE.Scene} scene
 */
export function createLighting(scene) {
  const hemisphereLight = new THREE.HemisphereLight(0xfffaf0, 0xc9bfb0, 0.75);
  scene.add(hemisphereLight);

  const keyLight = new THREE.DirectionalLight(0xfff5e6, 2.1);
  keyLight.position.set(6, 11, 5.5);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 26;
  const frustum = 6.5;
  keyLight.shadow.camera.left = -frustum;
  keyLight.shadow.camera.right = frustum;
  keyLight.shadow.camera.top = frustum;
  keyLight.shadow.camera.bottom = -frustum;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.025;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xdbe8f4, 0.55);
  fillLight.position.set(-7, 4.5, -5);
  scene.add(fillLight);

  return { hemisphereLight, keyLight, fillLight };
}
