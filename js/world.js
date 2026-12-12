import { FIELD_W, FIELD_H, gameState } from './state.js';

export function createWorld(scene) {
  const ambientLight = new THREE.AmbientLight(0x90a4ae, 0.65);
  scene.add(ambientLight);

  const sunLight = new THREE.DirectionalLight(0xffffff, 1.15);
  sunLight.position.set(60, 110, 50);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 300;
  const d = 80;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  scene.add(sunLight);

  const floodlights = [];
  [[-58, 38, -42], [58, 38, -42], [-58, 38, 42], [58, 38, 42]].forEach(([x, y, z]) => {
    const spot = new THREE.SpotLight(0xe0f2fe, 0.95, 220, Math.PI / 3, 0.4, 1);
    spot.position.set(x, y, z);
    scene.add(spot);
    floodlights.push(spot);
  });

  function createPitchTexture(pattern) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#1b5e20';
    ctx.fillRect(0, 0, 1024, 512);

    if (pattern === 'stripes') {
      for (let i = 0; i < 16; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#237a2b' : '#1b5e20';
        ctx.fillRect(i * 64, 0, 64, 512);
      }
    } else if (pattern === 'checkered') {
      for (let c = 0; c < 16; c++) {
        for (let r = 0; r < 10; r++) {
          ctx.fillStyle = (c + r) % 2 === 0 ? '#237a2b' : '#1b5e20';
          ctx.fillRect(c * 64, r * 51.2, 64, 51.2);
        }
      }
    } else {
      for (let r = 520; r > 0; r -= 40) {
        ctx.beginPath();
        ctx.arc(512, 256, r, 0, Math.PI * 2);
        ctx.fillStyle = (r / 40) % 2 === 0 ? '#237a2b' : '#1b5e20';
        ctx.fill();
      }
    }

    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 5;
    ctx.strokeRect(24, 20, 976, 472);
    ctx.beginPath();
    ctx.moveTo(512, 20);
    ctx.lineTo(512, 492);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(512, 256, 75, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeRect(24, 116, 150, 280);
    ctx.strokeRect(850, 116, 150, 280);
    ctx.strokeRect(24, 186, 55, 140);
    ctx.strokeRect(945, 186, 55, 140);

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 8;
    return tex;
  }

  const pitchMat = new THREE.MeshStandardMaterial({ map: createPitchTexture(gameState.pitchPattern), roughness: 0.85 });
  const pitchMesh = new THREE.Mesh(new THREE.PlaneGeometry(FIELD_W, FIELD_H), pitchMat);
  pitchMesh.rotation.x = -Math.PI / 2;
  pitchMesh.receiveShadow = true;
  scene.add(pitchMesh);

  // Placas de publicidade ao redor do gramado
  const boardMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 });
  [-1, 1].forEach((dir) => {
    const sideBoard = new THREE.Mesh(new THREE.BoxGeometry(FIELD_W + 4, 1.1, 0.4), boardMat);
    sideBoard.position.set(0, 0.55, dir * (FIELD_H / 2 + 2.2));
    sideBoard.castShadow = true;
    scene.add(sideBoard);

    const endBoard = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.1, FIELD_H + 4), boardMat);
    endBoard.position.set(dir * (FIELD_W / 2 + 3.2), 0.55, 0);
    endBoard.castShadow = true;
    scene.add(endBoard);
  });

  // Pista e Solo Urbano
  const trackMat = new THREE.MeshStandardMaterial({ color: gameState.trackColor, roughness: 0.9 });
  const trackMesh = new THREE.Mesh(new THREE.BoxGeometry(132, 0.4, 92), trackMat);
  trackMesh.position.y = -0.22;
  trackMesh.receiveShadow = true;
  scene.add(trackMesh);

  const cityGround = new THREE.Mesh(
    new THREE.PlaneGeometry(950, 950),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.95 })
  );
  cityGround.rotation.x = -Math.PI / 2;
  cityGround.position.y = -0.45;
  cityGround.receiveShadow = true;
  scene.add(cityGround);

  // Traves
  [-FIELD_W / 2, FIELD_W / 2].forEach((xPos) => {
    const postMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 });
    const lPost = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.5), postMat);
    lPost.position.set(xPos, 1.25, -3.66);
    const rPost = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.5), postMat);
    rPost.position.set(xPos, 1.25, 3.66);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 7.46), postMat);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(xPos, 2.5, 0);
    scene.add(lPost, rPost, bar);
  });

  // Estádio Evolutivo com degraus nas arquibancadas
  const stadiumGroup = new THREE.Group();
  scene.add(stadiumGroup);

  function buildStadium(level) {
    while (stadiumGroup.children.length > 0) stadiumGroup.remove(stadiumGroup.children[0]);

    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });
    const seatMat = new THREE.MeshStandardMaterial({ color: gameState.teamColor, roughness: 0.55 });
    const stepMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.75 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.35, roughness: 0.4 });

    for (let t = 0; t < level; t++) {
      const offset = t * 6.0;
      const height = 6 + t * 5.5;

      [-1, 1].forEach((dir) => {
        // Arquibancada + degrau frontal
        const stand = new THREE.Mesh(new THREE.BoxGeometry(124 + offset * 2, 5, 8), seatMat);
        stand.position.set(0, height - 2.5, dir * (46 + offset));
        stand.castShadow = true;
        stand.receiveShadow = true;
        stadiumGroup.add(stand);

        const step = new THREE.Mesh(new THREE.BoxGeometry(124 + offset * 2, 2.5, 3.5), stepMat);
        step.position.set(0, height - 3.75, dir * (41.5 + offset));
        stadiumGroup.add(step);

        const wall = new THREE.Mesh(new THREE.BoxGeometry(126 + offset * 2, height, 1.5), concreteMat);
        wall.position.set(0, height / 2, dir * (50 + offset));
        stadiumGroup.add(wall);

        const endStand = new THREE.Mesh(new THREE.BoxGeometry(8, 5, 86 + offset * 2), seatMat);
        endStand.position.set(dir * (66 + offset), height - 2.5, 0);
        endStand.castShadow = true;
        stadiumGroup.add(endStand);

        const endWall = new THREE.Mesh(new THREE.BoxGeometry(1.5, height, 88 + offset * 2), concreteMat);
        endWall.position.set(dir * (70 + offset), height / 2, 0);
        stadiumGroup.add(endWall);
      });
    }

    if (level >= 2) {
      const roofY = 6 + level * 5.5 + 2;
      [-1, 1].forEach((dir) => {
        const roof = new THREE.Mesh(new THREE.BoxGeometry(138, 0.9, 15), roofMat);
        roof.position.set(0, roofY, dir * (48 + (level - 1) * 4.5));
        roof.castShadow = true;
        stadiumGroup.add(roof);
      });
    }

    [[-66, -46], [66, -46], [-66, 46], [66, 46]].forEach(([x, z]) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 36), concreteMat);
      pole.position.set(x, 18, z);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(5.5, 3.2, 1.2), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      panel.position.set(x, 36, z);
      panel.lookAt(0, 0, 0);
      stadiumGroup.add(pole, panel);
    });
  }

  // Cidade ao redor
  const buildingMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });
  const roofAccentMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });
  const windowMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

  for (let i = 0; i < 90; i++) {
    const angle = (i / 90) * Math.PI * 2;
    const radius = 128 + (i % 7) * 28;
    const bx = Math.cos(angle) * radius;
    const bz = Math.sin(angle) * radius;
    const bh = 14 + ((i * 17) % 48);
    const bw = 12 + (i % 8);

    const bMesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bw), buildingMat);
    bMesh.position.set(bx, bh / 2 - 0.4, bz);
    bMesh.castShadow = true;
    scene.add(bMesh);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.6, 1.0, bw + 0.6), roofAccentMat);
    cap.position.set(bx, bh - 0.2, bz);
    scene.add(cap);

    if (i % 2 === 0) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.2, 1.2, bw + 0.2), windowMat);
      win.position.set(bx, bh * 0.65, bz);
      scene.add(win);
    }
  }

  function applyLighting(mode) {
    if (mode === 'night') {
      scene.background.set(0x060b14);
      scene.fog.color.set(0x060b14);
      sunLight.intensity = 0.65;
      floodlights.forEach((f) => (f.intensity = 1.05));
    } else if (mode === 'sunset') {
      scene.background.set(0x7c2d12);
      scene.fog.color.set(0x7c2d12);
      sunLight.color.set(0xfdba74);
      sunLight.intensity = 1.3;
      floodlights.forEach((f) => (f.intensity = 0.45));
    } else {
      scene.background.set(0x38bdf8);
      scene.fog.color.set(0x38bdf8);
      sunLight.color.set(0xffffff);
      sunLight.intensity = 1.6;
      floodlights.forEach((f) => (f.intensity = 0));
    }
  }

  buildStadium(gameState.stadiumLevel);
  applyLighting(gameState.lighting);

  return {
    buildStadium,
    applyLighting,
    setPitchPattern: (pat) => {
      pitchMat.map = createPitchTexture(pat);
      pitchMat.needsUpdate = true;
    },
    setTrackColor: (hex) => trackMat.color.set(hex)
  };
}
