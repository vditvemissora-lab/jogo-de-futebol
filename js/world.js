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
