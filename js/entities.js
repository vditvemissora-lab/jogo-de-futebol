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

  // Setinha indicadora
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
  sprite.position.y = 3.2;
  return sprite;
}

function createPlayerMesh(scene, playerData, colorHex, isHome, startCoords) {
  const group = new THREE.Group();
  const jerseyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.6 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd99b66, roughness: 0.7 });
  const shortsMat = new THREE.MeshStandardMaterial({ color: isHome ? 0xffffff : 0x111827 });

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.95, 12), jerseyMat);
  torso.position.y = 1.25;
  torso.castShadow = true;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 16), skinMat);
  head.position.y = 1.95;
  head.castShadow = true;

  const leftLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.85, 8), shortsMat);
  leftLeg.position.set(-0.14, 0.42, 0);
  const rightLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.85, 8), shortsMat);
  rightLeg.position.set(0.14, 0.42, 0);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.75, 24),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  ring.visible = false;

  const tag = createNameTagSprite(`${playerData.num} ${playerData.name}`, false);

  group.add(torso, head, leftLeg, rightLeg, ring, tag);
  group.position.set(startCoords[0], 0, startCoords[1]);
  scene.add(group);

  return {
    group,
    torso,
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
    new THREE.SphereGeometry(0.32, 24, 24),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 })
  );
  ballMesh.position.set(0, 0.32, 0);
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
