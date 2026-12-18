window.addEventListener('error', (e) => {
  alert('ERRO: ' + e.message + '\nArquivo: ' + e.filename + '\nLinha: ' + e.lineno);
});
window.addEventListener('unhandledrejection', (e) => {
  alert('ERRO PROMISE: ' + (e.reason?.message || e.reason));
});

import { gameState } from './state.js';
import { createWorld } from './world.js?v=5';
import { createEntities } from './entities.js';
import { setupGameplay } from './gameplay.js?v=12';
import { setupUI } from './ui.js?v=12';

const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x060b14);
scene.fog = new THREE.FogExp2(0x060b14, 0.0022);

const camera = new THREE.PerspectiveCamera(
  48,
  window.innerWidth / window.innerHeight,
  0.5,
  1000
);
camera.position.set(0, 45, 85);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

const world = createWorld(scene);
const entities = createEntities(scene);
const ui = setupUI(world, entities);
const gameplay = setupGameplay(entities, camera, ui.registerGoal);

// Aplica as preferências salvas logo na abertura
world.buildStadium?.(gameState.stadiumLevel);
world.setPitchPattern?.(gameState.pitchPattern);
world.setTrackColor?.(gameState.trackColor);
world.applyLighting?.(gameState.lighting);

let previewAngle = 0;
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (!gameState.isPlaying) {
    if (gameState.previewRotate) {
      previewAngle += dt * 0.22;
      camera.position.set(Math.cos(previewAngle) * 88, 42, Math.sin(previewAngle) * 88);
      camera.lookAt(0, 4, 0);
    }
  } else {
    gameplay.update(dt);
    ui.updateScoreAndClock(dt);
  }

  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();
