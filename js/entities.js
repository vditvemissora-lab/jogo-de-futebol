import { FORMATIONS, gameState } from './state.js';

function createNameTagSprite(text, isControlled) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = isControlled ? 'rgba(2, 132, 199, 0.94)' : 'rgba(15, 23, 42, 0.78)';
  ctx.beginPath();
  ctx.roundRect(28, 12, 200, 42, 12);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, 128, 40);

  ctx.fillStyle = isControlled ? '#38bdf8' : '#94a3b8';
  ctx.beginPath();
  ctx.moveTo(116, 58);
  ctx.lineTo(140, 58);
  ctx.lineTo(128, 76);
  ctx.closePath();
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true }));
  sprite.scale.set(4.5, 1.7, 1);
  sprite.position.y = 3.35;
  return sprite;
}

function createPlayerMesh(scene, playerData, colorHex, isHome, startCoords) {
  const group = new THREE.Group();

  const jerseyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.55 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd99b66, roughness: 0.65 });
  const shortsMat = new THREE.MeshStandardMaterial({ color: isHome ? 0xf8fafc : 0x0f172a, roughness: 0.7 });
  const bootMat = new THREE.MeshStandardMaterial({ color: isHome ? 0x38bdf8 : 0xfacc15, roughness: 0.4 });

  // Tronco + ombros
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.92, 0.38), jerseyMat);
  torso.position.y = 1.32;
  torso.castShadow = true;

  // Cabeça
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 16, 16), skinMat);
  head.position.y = 2.04;
  head.castShadow = true;

  // Braços esquerdo e direito
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.68, 0.16), skinMat);
  leftArm.position.set(-0.44, 1.32, 0);
  leftArm.castShadow = true;

  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.68, 0.16), skinMat);
  rightArm.position.set(0.44, 1.32, 0);
  rightArm.castShadow = true;

  // Pernas + calção + chuteiras
  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.84, 0.22), shortsMat);
  leftLeg.position.set(-0.17, 0.44, 0);
  leftLeg.castShadow = true;

  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.84, 0.22), shortsMat);
  rightLeg.position.set(0.17, 0.44, 0);
  rightLeg.castShadow = true;

  const leftBoot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.34), bootMat);
  leftBoot.position.set(0, -0.38, 0.06);
  leftLeg.add(leftBoot);

  const rightBoot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.34), bootMat);
  rightBoot.position.set(0, -0.38, 0.06);
  rightLeg.add(rightBoot);

  // Indicador no chão para o jogador controlado
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.58, 0.8, 24),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  ring.visible = false;

  const tag = createNameTagSprite(`${playerData.num} ${playerData.name}`, false);

  group.add(torso, head, leftArm, rightArm, leftLeg, rightLeg, ring, tag);
  group.position.set(startCoords[0], 0, startCoords[1]);
  scene.add(group);

  return {
    group,
    torso,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    ring,
    tag,
    data: playerData,
    stride: 0,
    homePos: new THREE.Vector3(startCoords[0], 0, startCoords[1])
  };
}

export function createEntities(scene) {
  const ballMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 24, 24),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22, emissive: 0x222222 })
  );
  ballMesh.position.set(0, 0.55, 0);
  ballMesh.castShadow = true;
  scene.add(ballMesh);

  const coords = FORMATIONS[gameState.formation];
  const homePlayers = gameState.squad.map((p, i) =>
    createPlayerMesh(scene, p, gameState.teamColor, true, coords[i])
  );
  const awayPlayers = gameState.squad.map((p, i) =>
    createPlayerMesh(scene, { num: i + 1, name: `Rival ${i + 1}` }, '#dc2626', false, [-coords[i][0], -coords[i][1]])
  );

  function refreshPlayerTags() {
    homePlayers.forEach((hp, idx) => {
      const active = idx === gameState.controlledIndex;
      hp.ring.visible = active;
      hp.group.remove(hp.tag);
      hp.tag = createNameTagSprite(`${hp.data.num} ${hp.data.name}`, active);
      hp.group.add(hp.tag);
    });
  }

  function applyFormation(formKey) {
    const layout = FORMATIONS[formKey];
    homePlayers.forEach((hp, i) => {
      hp.homePos.set(layout[i][0], 0, layout[i][1]);
      hp.group.position.copy(hp.homePos);
    });
    awayPlayers.forEach((ap, i) => {
      ap.homePos.set(-layout[i][0], 0, -layout[i][1]);
      ap.group.position.copy(ap.homePos);
    });
  }

  function setTeamJerseyColor(hex) {
    homePlayers.forEach((hp) => hp.torso.material.color.set(hex));
  }

  refreshPlayerTags();

  return {
    ballMesh,
    ballVel: new THREE.Vector3(0, 0, 0),
    homePlayers,
    awayPlayers,
    refreshPlayerTags,
    applyFormation,
    setTeamJerseyColor
  };
}
