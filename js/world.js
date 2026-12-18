import { FIELD_W, FIELD_H } from './state.js';

function createAdBoardTexture(brandText = 'VDITVEMISSORA') {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#071324';
  ctx.fillRect(0, 0, 1024, 128);
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(0, 0, 1024, 14);
  ctx.fillRect(0, 114, 1024, 14);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px Segoe UI, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  [170, 512, 854].forEach((xPos, idx) => {
    ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#38bdf8';
    ctx.fillText(brandText, xPos, 66);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}

function createPitchPatternTexture(pattern = 'stripes') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  if (pattern === 'checkered') {
    const size = 64;
    for (let y = 0; y < 512; y += size) {
      for (let x = 0; x < 512; x += size) {
        ctx.fillStyle = ((x / size + y / size) % 2 === 0) ? '#15803d' : '#166534';
        ctx.fillRect(x, y, size, size);
      }
    }
  } else if (pattern === 'circles') {
    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, 0, 512, 512);
    for (let r = 256; r > 0; r -= 32) {
      ctx.fillStyle = (Math.floor(r / 32) % 2 === 0) ? '#15803d' : '#166534';
      ctx.beginPath();
      ctx.arc(256, 256, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    const stripes = 12;
    const sw = 512 / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#15803d' : '#166534';
      ctx.fillRect(i * sw, 0, sw, 512);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createWorld(scene) {
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.65);
  scene.add(ambientLight);

  const dirLight = new THREE.DirectionalLight(0xffffff, 1.1);
  dirLight.position.set(35, 65, 40);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 1024;
  dirLight.shadow.mapSize.height = 1024;
  dirLight.shadow.camera.left = -60;
  dirLight.shadow.camera.right = 60;
  dirLight.shadow.camera.top = 45;
  dirLight.shadow.camera.bottom = -45;
  scene.add(dirLight);

  // Pista / Entorno
  const trackMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.85 });
  const track = new THREE.Mesh(
    new THREE.PlaneGeometry(FIELD_W + 30, FIELD_H + 28),
    trackMat
  );
  track.rotation.x = -Math.PI / 2;
  track.position.y = -0.04;
  track.receiveShadow = true;
  scene.add(track);

  // Gramado
  const pitchMat = new THREE.MeshStandardMaterial({
    map: createPitchPatternTexture('stripes'),
    roughness: 0.9
  });
  const pitch = new THREE.Mesh(
    new THREE.PlaneGeometry(FIELD_W + 14, FIELD_H + 12),
    pitchMat
  );
  pitch.rotation.x = -Math.PI / 2;
  pitch.receiveShadow = true;
  scene.add(pitch);

  // Linhas do campo
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const addLine = (w, h, x, z) => {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lineMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(x, 0.02, z);
    scene.add(line);
  };

  addLine(FIELD_W, 0.28, 0, -FIELD_H / 2);
  addLine(FIELD_W, 0.28, 0, FIELD_H / 2);
  addLine(0.28, FIELD_H, -FIELD_W / 2, 0);
  addLine(0.28, FIELD_H, FIELD_W / 2, 0);
  addLine(0.28, FIELD_H, 0, 0);

  const centerCircle = new THREE.Mesh(new THREE.RingGeometry(4.8, 5.1, 48), lineMat);
  centerCircle.rotation.x = -Math.PI / 2;
  centerCircle.position.y = 0.02;
  scene.add(centerCircle);

  // Traves
  const postMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
  [-1, 1].forEach((side) => {
    const xGoal = side * (FIELD_W / 2);
    const leftPost = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.5, 12), postMat);
    leftPost.position.set(xGoal, 1.25, -3.66);
    const rightPost = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.5, 12), postMat);
    rightPost.position.set(xGoal, 1.25, 3.66);
    const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 7.45, 12), postMat);
    crossbar.rotation.x = Math.PI / 2;
    crossbar.position.set(xGoal, 2.5, 0);
    scene.add(leftPost, rightPost, crossbar);
  });

  // Placas de publicidade
  const boardMat = new THREE.MeshStandardMaterial({
    map: createAdBoardTexture('VDITVEMISSORA'),
    roughness: 0.35,
    metalness: 0.15
  });
  [-1, 1].forEach((dir) => {
    const sideBoard = new THREE.Mesh(new THREE.BoxGeometry(FIELD_W + 4, 1.25, 0.45), boardMat);
    sideBoard.position.set(0, 0.625, dir * (FIELD_H / 2 + 2.2));
    sideBoard.castShadow = true;
    scene.add(sideBoard);

    const endBoard = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.25, FIELD_H + 4), boardMat);
    endBoard.position.set(dir * (FIELD_W / 2 + 3.2), 0.625, 0);
    endBoard.castShadow = true;
    scene.add(endBoard);
  });

  // Grupo das arquibancadas (atualizado sem vazar memória)
  const stadiumGroup = new THREE.Group();
  scene.add(stadiumGroup);
  const standMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });

  function buildStadium(level = 1) {
    while (stadiumGroup.children.length > 0) {
      const child = stadiumGroup.children.pop();
      child.geometry?.dispose();
    }
    const tiers = Math.max(1, Math.min(3, level));
    for (let t = 0; t < tiers; t++) {
      const h = 4 + t * 2.5;
      const offset = 12 + t * 7;
      const sideGeo = new THREE.BoxGeometry(FIELD_W + 20, h, 6);
      [-1, 1].forEach((dir) => {
        const stand = new THREE.Mesh(sideGeo, standMat);
        stand.position.set(0, h / 2, dir * (FIELD_H / 2 + offset));
        stadiumGroup.add(stand);
      });
    }
  }

  function setPitchPattern(pattern) {
    if (pitchMat.map) pitchMat.map.dispose();
    pitchMat.map = createPitchPatternTexture(pattern);
    pitchMat.needsUpdate = true;
  }

  function setTrackColor(hex) {
    trackMat.color.set(hex);
  }

  function applyLighting(mode) {
    if (mode === 'day') {
      scene.background = new THREE.Color(0x38bdf8);
      if (scene.fog) scene.fog.color.set(0x38bdf8);
      ambientLight.intensity = 0.9;
      dirLight.intensity = 1.25;
      dirLight.color.set(0xffffff);
    } else if (mode === 'sunset') {
      scene.background = new THREE.Color(0x7c2d12);
      if (scene.fog) scene.fog.color.set(0x7c2d12);
      ambientLight.intensity = 0.7;
      dirLight.intensity = 1.15;
      dirLight.color.set(0xfdba74);
    } else {
      scene.background = new THREE.Color(0x060b14);
      if (scene.fog) scene.fog.color.set(0x060b14);
      ambientLight.intensity = 0.65;
      dirLight.intensity = 1.1;
      dirLight.color.set(0xffffff);
    }
  }

  buildStadium(1);

  return {
    pitch,
    ambientLight,
    dirLight,
    buildStadium,
    setPitchPattern,
    setTrackColor,
    applyLighting
  };
}
