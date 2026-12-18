import { gameState } from './state.js';
import { createWorld } from './world.js';
import { createEntities } from './entities.js';
import { setupGameplay } from './gameplay.js';
import { setupUI } from './ui.js';

const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x060b14);
scene.fog = new THREE.FogExp2(0x060b14, 0.0022);

const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.5, 1000);
camera.position.set(0, 45, 85);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

const world = createWorld(scene);
const entities = createEntities(scene);
const ui = setupUI(world, entities);
const gameplay = setupGameplay(entities, camera, ui.registerGoal);

// --- CARREGAMENTO SEGURO DO PERSONAGEM 3D E ANIMAÇÕES ---
let mixer = null;
const animationsMap = {};

if (typeof THREE.GLTFLoader === 'function' && typeof THREE.FBXLoader === 'function') {
  try {
    const gltfLoader = new THREE.GLTFLoader();
    const fbxLoader = new THREE.FBXLoader();

    gltfLoader.load(
      './models/Orc_Male.glb',
      (gltf) => {
        const player = gltf.scene;
        player.scale.set(1, 1, 1);
        player.position.set(5, 0, 5); // Fora do centro (0,0,0) para não cobrir a bola

        player.traverse((child) => {
          if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });

        scene.add(player);
        mixer = new THREE.AnimationMixer(player);

        const animFiles = {
          idle: './models/Breathing Idle (1).fbx',
          run: './models/Running.fbx',
          jog: './models/Jogging.fbx',
          walk: './models/Walking.fbx',
          pass: './models/Soccer Pass.fbx',
          penalty: './models/Soccer Penalty Kick.fbx',
          tackle: './models/Soccer Tackle.fbx',
          cheer: './models/Cheering.fbx'
        };

        Object.entries(animFiles).forEach(([key, path]) => {
          fbxLoader.load(
            path,
            (anim) => {
              if (anim.animations.length > 0) {
                animationsMap[key] = mixer.clipAction(anim.animations[0]);
              }
              if (key === 'idle' && animationsMap.idle) {
                animationsMap.idle.play();
              }
            },
            undefined,
            (err) => console.warn(`Aviso: não carregou ${path}`, err)
          );
        });
      },
      undefined,
      (err) => console.warn('Aviso: não carregou Orc_Male.glb', err)
    );
  } catch (e) {
    console.warn('Erro ao iniciar loaders 3D:', e);
  }
} else {
  console.warn('GLTFLoader ou FBXLoader não encontrados no index.html. Jogo iniciando sem o modelo 3D.');
}

export function playAnimation(name) {
  if (!animationsMap[name]) return;
  Object.values(animationsMap).forEach((action) => action.stop());
  animationsMap[name].reset().play();
}
// --------------------------------------------------

let previewAngle = 0;
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (mixer) {
    mixer.update(dt);
  }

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
