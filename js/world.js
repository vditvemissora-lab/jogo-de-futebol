import { FIELD_W, FIELD_H } from './state.js';

function createAdBoardTexture(brandText = 'VDITVEMISSORA') {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  // Faixa base escura com detalhe de transmissão
  ctx.fillStyle = '#071324';
  ctx.fillRect(0, 0, 1024, 128);

  ctx.fillStyle = '#0284c7';
  ctx.fillRect(0, 0, 1024, 14);
  ctx.fillRect(0, 114, 1024, 14);

  // Repete o patrocinador ao longo da placa
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px Segoe UI, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const slots = [170, 512, 854];
  slots.forEach((xPos, idx) => {
    ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#38bdf8';
    ctx.fillText(brandText, xPos, 66);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}

export function createWorld(scene) {
  // Iluminação do estádio
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.65);
  scene.add(ambientLight);

  const dirLight = new THREE.DirectionalLight(0xffffff, 1.1);
  dirLight.position.set(35, 65, 40);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 2048;
  dirLight.shadow.mapSize.height = 2048;
  dirLight.shadow.camera.left = -60;
  dirLight.shadow.camera.right = 60;
  dirLight.shadow.camera.top = 45;
  dirLight.shadow.camera.bottom = -45;
  scene.add(dirLight);

  // Gramado
  const pitch = new THREE.Mesh(
    new THREE.PlaneGeometry(FIELD_W + 14, FIELD_H + 12),
    new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.9 })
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

  // Bordas e meio de campo
  addLine(FIELD_W, 0.28, 0, -FIELD_H / 2);
  addLine(FIELD_W, 0.28, 0, FIELD_H / 2);
  addLine(0.28, FIELD_H, -FIELD_W / 2, 0);
  addLine(0.28, FIELD_H, FIELD_W / 2, 0);
  addLine(0.28, FIELD_H, 0, 0);

  // Círculo central
  const centerCircle = new THREE.Mesh(new THREE.RingGeometry(4.8, 5.1, 48), lineMat);
  centerCircle.rotation.x = -Math.PI / 2;
  centerCircle.position.y = 0.02;
  scene.add(centerCircle);

  // Traves esquerda e direita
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

  // Placas de publicidade ao redor do gramado com o patrocinador VDITVEMISSORA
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

  return { pitch, ambientLight, dirLight };
}
