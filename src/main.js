import * as THREE from 'three';
import './style.css';
import { createRenderer } from './scene/createRenderer.js';
import { createCamera } from './scene/createCamera.js';
import { createLighting } from './scene/createLighting.js';
import { createStage } from './scene/createStage.js';

const STUDIO_COLOR = 0xece7de;

const canvas = document.getElementById('scene-canvas');
const selectionStatusEl = document.getElementById('selection-status');
const btnToggleMotion = document.getElementById('btn-toggle-motion');
const btnToggleWireframe = document.getElementById('btn-toggle-wireframe');
const btnResetCamera = document.getElementById('btn-reset-camera');
const fpsReadoutEl = document.getElementById('fps-readout');

// Scene & atmosphere
const scene = new THREE.Scene();
scene.background = new THREE.Color(STUDIO_COLOR);
scene.fog = new THREE.Fog(STUDIO_COLOR, 14, 34);

// Renderer & IBL environment
const { renderer, environmentTexture } = createRenderer(canvas);
scene.environment = environmentTexture;
scene.environmentIntensity = 0.65;

// Camera, lighting, and starter stage
const { camera, resetView, update: updateCamera, resize: resizeCamera } =
  createCamera(canvas);
createLighting(scene);
const stage = createStage(scene);

// Interactive state
let isPaused = false;
let isWireframe = false;

btnToggleMotion.addEventListener('click', () => {
  isPaused = !isPaused;
  btnToggleMotion.textContent = isPaused ? 'Resume' : 'Pause';
  btnToggleMotion.setAttribute('aria-pressed', String(isPaused));
});

btnToggleWireframe.addEventListener('click', () => {
  isWireframe = !isWireframe;
  stage.setWireframe(isWireframe);
  btnToggleWireframe.setAttribute('aria-pressed', String(isWireframe));
});

btnResetCamera.addEventListener('click', () => {
  resetView();
});

// Pointer raycasting for hover & click selection
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pointerDownPos = null;

function updatePointer(event) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
}

function pickMesh() {
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(stage.interactiveMeshes, false);
  return hits.length > 0 ? hits[0].object : null;
}

canvas.addEventListener('pointermove', (event) => {
  updatePointer(event);
  const hit = pickMesh();
  stage.setHovered(hit);
  canvas.classList.toggle('is-hovering', Boolean(hit));
});

canvas.addEventListener('pointerleave', () => {
  stage.setHovered(null);
  canvas.classList.remove('is-hovering');
});

canvas.addEventListener('pointerdown', (event) => {
  pointerDownPos = { x: event.clientX, y: event.clientY };
});

canvas.addEventListener('pointerup', (event) => {
  if (!pointerDownPos) return;
  const dx = event.clientX - pointerDownPos.x;
  const dy = event.clientY - pointerDownPos.y;
  pointerDownPos = null;

  // Ignore drags that were intended to orbit the camera
  if (Math.hypot(dx, dy) > 6) return;

  updatePointer(event);
  const hit = pickMesh();
  stage.setSelected(hit);

  if (hit) {
    selectionStatusEl.textContent = `Selected: ${hit.userData.label}`;
  } else {
    selectionStatusEl.textContent = 'Three.js · Drag to orbit · Click an object';
  }
});

// Responsive resize handling
function handleResize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  resizeCamera(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(width, height, false);
}

window.addEventListener('resize', handleResize);

// Render loop using Three.js Timer (handles Page Visibility cleanly)
const timer = new THREE.Timer();
timer.connect(document);

let frameCount = 0;
let fpsAccumulator = 0;

function animate(timestamp) {
  timer.update(timestamp);
  const delta = Math.min(timer.getDelta(), 0.1);
  const elapsed = timer.getElapsed();

  stage.update(delta, elapsed, isPaused);
  updateCamera(delta);
  renderer.render(scene, camera);

  frameCount += 1;
  fpsAccumulator += delta;
  if (fpsAccumulator >= 0.4) {
    const fps = Math.round(frameCount / fpsAccumulator);
    fpsReadoutEl.textContent = `${fps} FPS`;
    frameCount = 0;
    fpsAccumulator = 0;
  }
}

renderer.setAnimationLoop(animate);
