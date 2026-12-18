import { FORMATIONS, gameState, BALL_RADIUS } from './state.js';

function drawNameTag(ctx, canvas, text, isControlled) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = isControlled ? 'rgba(2, 132, 199, 0.94)' : 'rgba(15, 23, 42, 0.78)';
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(28, 12, 200, 42, 12);
  } else {
    ctx.rect(28, 12, 200, 42);
  }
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
}

function createReusableNameTag(text, isControlled) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  drawNameTag(ctx, canvas, text, isControlled);

  const texture = new THREE.CanvasTexture(canvas);
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(4.5, 1.7, 1);
  sprite.position.y = 3.35;
  sprite.userData = { canvas, ctx, texture };
  return sprite;
}

export function createEntities(scene) {
  // Geometrias compartilhadas (zero duplicação para os 22 jogadores)
  const sharedGeo = {
    torso: new THREE.BoxGeometry(0.68, 0.92, 0.38),
    head: new THREE.SphereGeometry(0.23, 14, 14),
    arm: new THREE.BoxGeometry(0.16, 0.68, 0.16),
    leg: new THREE.BoxGeometry(0.2, 0.84, 0.22),
    boot: new THREE.BoxGeometry(0.2, 0.14, 0.34),
    ring: new THREE.RingGeometry(0.58, 0.8, 24)
  };

  const sharedMat = {
    skin: new THREE.MeshStandardMaterial({ color: 0xd99b66, roughness: 0.65 }),
    homeShorts: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 }),
    awayShorts: new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 }),
    homeBoot: new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.4 }),
    awayBoot: new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 }),
    ring: new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide }),
    homeJersey: new THREE.MeshStandardMaterial({ color: gameState.teamColor, roughness: 0.55 }),
    awayJersey: new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55 })
  };

  function createPlayerMesh(playerData, isHome, startCoords) {
    const group = new THREE.Group();
    const jerseyMat = isHome ? sharedMat.homeJersey : sharedMat.awayJersey;
    const shortsMat = isHome ? sharedMat.homeShorts : sharedMat.awayShorts;
    const bootMat = isHome ? sharedMat.homeBoot : sharedMat.awayBoot;

    const torso = new THREE.Mesh(sharedGeo.torso, jerseyMat);
    torso.position.y = 1.32;
    torso.castShadow = true;

    const head = new THREE.Mesh(sharedGeo.head, sharedMat.skin);
    head.position.y = 2.04;
    head.castShadow = true;

    const leftArm = new THREE.Mesh(sharedGeo.arm, sharedMat.skin);
    leftArm.position.set(-0.44, 1.32, 0);
    leftArm.castShadow = true;

    const rightArm = new THREE.Mesh(sharedGeo.arm, sharedMat.skin);
    rightArm.position.set(0.44, 1.32, 0);
    rightArm.castShadow = true;

    const leftLeg = new THREE.Mesh(sharedGeo.leg, shortsMat);
    leftLeg.position.set(-0.17, 0.44, 0);
    leftLeg.castShadow = true;

    const rightLeg = new THREE.Mesh(sharedGeo.leg, shortsMat);
    rightLeg.position.set(0.17, 0.44, 0);
    rightLeg.castShadow = true;

    const leftBoot = new THREE.Mesh(sharedGeo.boot, bootMat);
    leftBoot.position.set(0, -0.38, 0.06);
    leftLeg.add(leftBoot);

    const rightBoot = new THREE.Mesh(sharedGeo.boot, bootMat);
    rightBoot.position.set(0, -0.38, 0.06);
    rightLeg.add(rightBoot);

    const ring = new THREE.Mesh(sharedGeo.ring, sharedMat.ring);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    ring.visible = false;

    const tag = createReusableNameTag(`${playerData.num} ${playerData.name}`, false);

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

  const ballMesh = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_RADIUS, 20, 20),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22, emissive: 0x222222 })
  );
  ballMesh.position.set(0, BALL_RADIUS, 0);
  ballMesh.castShadow = true;
  scene.add(ballMesh);

  const coords = FORMATIONS[gameState.formation] || FORMATIONS['4-3-3'];
  const homePlayers = gameState.squad.map((p, i) =>
    createPlayerMesh(p, true, coords[i])
  );
  const awayPlayers = gameState.squad.map((p, i) =>
    createPlayerMesh({ num: i + 1, name: `Rival ${i + 1}` }, false, [-coords[i][0], -coords[i][1]])
  );

  function refreshPlayerTags() {
    homePlayers.forEach((hp, idx) => {
      const active = idx === gameState.controlledIndex;
      hp.ring.visible = active;
      const { canvas, ctx, texture } = hp.tag.userData;
      drawNameTag(ctx, canvas, `${hp.data.num} ${hp.data.name}`, active);
      texture.needsUpdate = true;
    });
  }

  function applyFormation(formKey) {
    const layout = FORMATIONS[formKey] || FORMATIONS['4-3-3'];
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
    sharedMat.homeJersey.color.set(hex);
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
