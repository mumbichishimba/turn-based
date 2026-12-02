import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const DEFAULT_POSITION = new THREE.Vector3(6.2, 5.4, 7.6);
const DEFAULT_TARGET = new THREE.Vector3(0, 0.75, 0);

/**
 * Creates the PerspectiveCamera and damped OrbitControls.
 * @param {HTMLCanvasElement} domElement
 */
export function createCamera(domElement) {
  const camera = new THREE.PerspectiveCamera(
    42,
    window.innerWidth / window.innerHeight,
    0.1,
    100
  );
  camera.position.copy(DEFAULT_POSITION);

  const controls = new OrbitControls(camera, domElement);
  controls.target.copy(DEFAULT_TARGET);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 3.2;
  controls.maxDistance = 18;
  controls.maxPolarAngle = Math.PI * 0.485;
  controls.update();

  let resetProgress = 1;
  const resetStartPos = new THREE.Vector3();
  const resetStartTarget = new THREE.Vector3();

  // Cancel smooth camera reset if the user grabs the controls mid-transition.
  controls.addEventListener('start', () => {
    resetProgress = 1;
  });

  function resetView() {
    resetStartPos.copy(camera.position);
    resetStartTarget.copy(controls.target);
    resetProgress = 0;
  }

  function update(delta) {
    if (resetProgress < 1) {
      resetProgress = Math.min(1, resetProgress + delta * 2.4);
      const eased = 1 - Math.pow(1 - resetProgress, 3);
      camera.position.lerpVectors(resetStartPos, DEFAULT_POSITION, eased);
      controls.target.lerpVectors(resetStartTarget, DEFAULT_TARGET, eased);
    }
    controls.update();
  }

  function resize(width, height) {
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  return {
    camera,
    controls,
    resetView,
    update,
    resize,
    dispose() {
      controls.dispose();
    },
  };
}
