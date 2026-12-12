import { FIELD_W, FIELD_H, gameState } from './state.js';

export function setupGameplay(entities, camera, onGoalScored) {
  const { ballMesh, ballVel, homePlayers, awayPlayers, refreshPlayerTags } = entities;
  const inputVec = { x: 0, z: 0 };
  const keys = {};

  // Marcador no chão sob a bola para facilitar a leitura em movimento
  const ballMarker = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.72, 24),
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.8
    })
  );
  ballMarker.rotation.x = -Math.PI / 2;
  ballMarker.position.y = 0.04;
  (ballMesh.parent || camera.parent)?.add(ballMarker);

  // Redes simples nas balizas esquerda e direita
  const netMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    wireframe: true,
    transparent: true,
    opacity: 0.35
  });
  [-1, 1].forEach((side) => {
    const xGoal = side * (FIELD_W / 2);
    const xBack = xGoal + side * 2.2;
    const netBox = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.5, 7.32), netMat);
    netBox.position.set((xGoal + xBack) / 2, 1.25, 0);
    (ballMesh.parent || camera.parent)?.add(netBox);
  });

  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (e.code === 'Space') kickBall(0.68);
    if (e.code === 'KeyK') kickBall(1.05);
    if (e.code === 'KeyQ') switchNearestPlayer();
  });
  window.addEventListener('keyup', (e) => (keys[e.code] = false));

  // Joystick Touch
  const joyBase = document.getElementById('joystick-zone');
  const joyKnob = document.getElementById('joystick-stick');
  let joyActive = false;

  const handleJoy = (touch) => {
    const rect = joyBase.getBoundingClientRect();
    let dx = touch.clientX - (rect.left + rect.width / 2);
    let dy = touch.clientY - (rect.top + rect.height / 2);
    const maxR = 36;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    inputVec.x = dx / maxR;
    inputVec.z = dy / maxR;
  };

  joyBase.addEventListener('touchstart', (e) => {
    joyActive = true;
    handleJoy(e.touches[0]);
  });
  joyBase.addEventListener('touchmove', (e) => {
    if (joyActive) handleJoy(e.touches[0]);
  });
  joyBase.addEventListener('touchend', () => {
    joyActive = false;
    inputVec.x = 0;
    inputVec.z = 0;
    joyKnob.style.transform = 'translate(0px, 0px)';
  });

  function kickBall(power) {
    const ctrl = homePlayers[gameState.controlledIndex];
    if (!ctrl) return;
    if (ctrl.group.position.distanceTo(ballMesh.position) < 2.8) {
      const dir = new THREE.Vector3(
        Math.sin(ctrl.group.rotation.y),
        0.12,
        Math.cos(ctrl.group.rotation.y)
      );
      ballVel.copy(dir.multiplyScalar(power));
    }
  }

  function switchNearestPlayer() {
    let closest = 0;
    let minD = Infinity;
    homePlayers.forEach((hp, i) => {
      const d = hp.group.position.distanceTo(ballMesh.position);
      if (d < minD) {
        minD = d;
        closest = i;
      }
    });
    gameState.controlledIndex = closest;
    refreshPlayerTags();
  }

  document.getElementById('btn-pass').addEventListener('click', () => kickBall(0.68));
  document.getElementById('btn-shoot').addEventListener('click', () => kickBall(1.05));
  document.getElementById('btn-switch').addEventListener('click', switchNearestPlayer);

  function animateLegs(player, speed, dt) {
    if (speed > 0.2) {
      player.stride += dt * 14;
      player.leftLeg.rotation.x = Math.sin(player.stride) * 0.65;
      player.rightLeg.rotation.x = -Math.sin(player.stride) * 0.65;
    } else {
      player.leftLeg.rotation.x = 0;
      player.rightLeg.rotation.x = 0;
    }
  }

  function resetBallToCenter() {
    ballMesh.position.set(0, 0.32, 0);
    ballVel.set(0, 0, 0);
    ballMarker.position.set(0, 0.04, 0);
  }

  function update(dt) {
    // 1. Jogador Controlado
    let mx = inputVec.x;
    let mz = inputVec.z;
    if (keys['ArrowUp'] || keys['KeyW']) mz = -1;
    if (keys['ArrowDown'] || keys['KeyS']) mz = 1;
    if (keys['ArrowLeft'] || keys['KeyA']) mx = -1;
    if (keys['ArrowRight'] || keys['KeyD']) mx = 1;

    const ctrl = homePlayers[gameState.controlledIndex];
    const moveMag = Math.hypot(mx, mz);
    if (moveMag > 0.1) {
      mx /= moveMag;
      mz /= moveMag;
      ctrl.group.position.x = THREE.MathUtils.clamp(
        ctrl.group.position.x + mx * 14.5 * dt,
        -FIELD_W / 2,
        FIELD_W / 2
      );
      ctrl.group.position.z = THREE.MathUtils.clamp(
        ctrl.group.position.z + mz * 14.5 * dt,
        -FIELD_H / 2,
        FIELD_H / 2
      );
      ctrl.group.rotation.y = Math.atan2(mx, mz);
      animateLegs(ctrl, 1, dt);

      if (ctrl.group.position.distanceTo(ballMesh.position) < 1.4 && ballMesh.position.y < 1.0) {
        ballMesh.position.x = ctrl.group.position.x + mx * 0.85;
        ballMesh.position.z = ctrl.group.position.z + mz * 0.85;
        ballVel.set(mx * 0.12, 0, mz * 0.12);
      }
    } else {
      animateLegs(ctrl, 0, dt);
    }

    // 2. IA Aliada
    homePlayers.forEach((hp, idx) => {
      if (idx === gameState.controlledIndex) return;
      const targetX = idx === 0 ? hp.homePos.x : hp.homePos.x + ballMesh.position.x * 0.35;
      const targetZ =
        idx === 0
          ? THREE.MathUtils.clamp(ballMesh.position.z * 0.35, -3.5, 3.5)
          : hp.homePos.z + ballMesh.position.z * 0.25;
      const dx = targetX - hp.group.position.x;
      const dz = targetZ - hp.group.position.z;
      hp.group.position.x += dx * 1.6 * dt;
      hp.group.position.z += dz * 1.6 * dt;
      if (Math.hypot(dx, dz) > 0.3) hp.group.rotation.y = Math.atan2(dx, dz);
      animateLegs(hp, Math.hypot(dx, dz), dt);
    });

    // 3. IA Adversária
    let chaserIdx = 9;
    let bestD = Infinity;
    awayPlayers.forEach((ap, idx) => {
      if (idx === 0) return;
      const d = ap.group.position.distanceTo(ballMesh.position);
      if (d < bestD) {
        bestD = d;
        chaserIdx = idx;
      }
    });

    awayPlayers.forEach((ap, idx) => {
      let targetX;
      let targetZ;
      if (idx === 0) {
        targetX = ap.homePos.x;
        targetZ = THREE.MathUtils.clamp(ballMesh.position.z * 0.35, -3.5, 3.5);
      } else if (idx === chaserIdx) {
        targetX = ballMesh.position.x;
        targetZ = ballMesh.position.z;
      } else {
        targetX = ap.homePos.x + ballMesh.position.x * 0.32;
        targetZ = ap.homePos.z + ballMesh.position.z * 0.25;
      }
      const dx = targetX - ap.group.position.x;
      const dz = targetZ - ap.group.position.z;
      ap.group.position.x += dx * 1.75 * dt;
      ap.group.position.z += dz * 1.75 * dt;
      if (Math.hypot(dx, dz) > 0.3) ap.group.rotation.y = Math.atan2(dx, dz);
      animateLegs(ap, Math.hypot(dx, dz), dt);

      if (idx !== 0 && ap.group.position.distanceTo(ballMesh.position) < 1.2) {
        ballVel.set(-0.45, 0.08, (Math.random() - 0.5) * 0.25);
      }
    });

    // 4. Física da Bola e Limite de Velocidade (evita sumir num toque só)
    const maxSpeed = 1.25;
    if (ballVel.length() > maxSpeed) {
      ballVel.setLength(maxSpeed);
    }

    ballMesh.position.add(ballVel);
    ballMesh.rotation.x += ballVel.z * 2.2;
    ballMesh.rotation.z -= ballVel.x * 2.2;
    ballVel.x *= 0.965;
    ballVel.z *= 0.965;

    if (ballMesh.position.y > 0.32 || ballVel.y > 0) {
      ballVel.y -= 0.024;
      if (ballMesh.position.y <= 0.32 && ballVel.y < 0) {
        ballMesh.position.y = 0.32;
        ballVel.y = Math.abs(ballVel.y) > 0.05 ? -ballVel.y * 0.52 : 0;
      }
    }

    ballMarker.position.set(ballMesh.position.x, 0.04, ballMesh.position.z);

    // Segurança caso a bola saia muito longe
    if (Math.abs(ballMesh.position.x) > FIELD_W * 0.7 || Math.abs(ballMesh.position.z) > FIELD_H * 0.8) {
      resetBallToCenter();
    }

    if (Math.abs(ballMesh.position.z) > FIELD_H / 2) {
      ballMesh.position.z = Math.sign(ballMesh.position.z) * (FIELD_H / 2);
      ballVel.z *= -0.55;
    }

    if (Math.abs(ballMesh.position.x) > FIELD_W / 2) {
      if (Math.abs(ballMesh.position.z) < 3.8) {
        onGoalScored(ballMesh.position.x > 0 ? 'home' : 'away');
        resetBallToCenter();
      } else {
        ballMesh.position.x = Math.sign(ballMesh.position.x) * (FIELD_W / 2);
        ballVel.x *= -0.55;
      }
    }

    // 5. Câmeras acompanhando bem a bola
    if (gameState.cameraMode === 'broadcast') {
      const targetCam = new THREE.Vector3(
        ballMesh.position.x * 0.88,
        31,
        46 + Math.abs(ballMesh.position.z) * 0.2
      );
      camera.position.lerp(targetCam, 0.1);
      camera.lookAt(ballMesh.position.x * 0.92, 0.5, ballMesh.position.z * 0.65);
    } else if (gameState.cameraMode === 'pro') {
      camera.position.lerp(
        new THREE.Vector3(ctrl.group.position.x - 15, 9.5, ctrl.group.position.z),
        0.12
      );
      camera.lookAt(ballMesh.position.x + 6, 1.2, ballMesh.position.z);
    } else {
      camera.position.lerp(new THREE.Vector3(ballMesh.position.x * 0.72, 58, 12), 0.1);
      camera.lookAt(ballMesh.position.x * 0.72, 0, ballMesh.position.z * 0.5);
    }
  }

  return { update };
}
