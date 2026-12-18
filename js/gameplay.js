import { FIELD_W, FIELD_H, BALL_RADIUS, gameState } from './state.js';

export function setupGameplay(entities, camera, onGoalScored) {
  const { ballMesh, ballVel, homePlayers, awayPlayers, refreshPlayerTags, applyFormation } = entities;
  const inputVec = { x: 0, z: 0 };
  const keys = {};
  let aiKickCooldown = 0.8;

  // Vetores pré-alocados (zero garbage collection no loop de 60 FPS)
  const _kickDir = new THREE.Vector3();
  const _targetCam = new THREE.Vector3();
  const _lookAt = new THREE.Vector3();

  // Marcador no chão sob a bola
  const ballMarker = new THREE.Mesh(
    new THREE.RingGeometry(0.6, 0.92, 24),
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85
    })
  );
  ballMarker.rotation.x = -Math.PI / 2;
  ballMarker.position.y = 0.15;
  (ballMesh.parent || camera.parent)?.add(ballMarker);

  // Redes nas balizas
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

  // Inicializa metadados de animação/stamina nos 22 jogadores sem alterar entities.js
  const initPlayerMeta = (p) => {
    if (p.kickTimer === undefined) p.kickTimer = 0;
    if (p.vx === undefined) p.vx = 0;
    if (p.vz === undefined) p.vz = 0;
  };
  homePlayers.forEach(initPlayerMeta);
  awayPlayers.forEach(initPlayerMeta);

  // Teclado
  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (e.code === 'Space') triggerPass();
    if (e.code === 'KeyK') triggerShoot();
    if (e.code === 'KeyQ') triggerSwitchOrTackle();
  });
  window.addEventListener('keyup', (e) => (keys[e.code] = false));

  // Joystick Touch multi-touch blindado
  const joyBase = document.getElementById('joystick-zone');
  const joyKnob = document.getElementById('joystick-stick');
  let activeTouchId = null;

  const handleJoy = (touch) => {
    if (!joyBase || !joyKnob) return;
    const rect = joyBase.getBoundingClientRect();
    let dx = touch.clientX - (rect.left + rect.width / 2);
    let dy = touch.clientY - (rect.top + rect.height / 2);
    const maxR = 36;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR && dist > 0) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    inputVec.x = dx / maxR;
    inputVec.z = dy / maxR;
  };

  const resetJoy = () => {
    activeTouchId = null;
    inputVec.x = 0;
    inputVec.z = 0;
    if (joyKnob) joyKnob.style.transform = 'translate(0px, 0px)';
  };

  if (joyBase && joyKnob) {
    joyBase.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (activeTouchId === null && e.changedTouches.length > 0) {
        activeTouchId = e.changedTouches[0].identifier;
        handleJoy(e.changedTouches[0]);
      }
    }, { passive: false });

    joyBase.addEventListener('touchmove', (e) => {
      e.preventDefault();
      if (activeTouchId === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === activeTouchId) {
          handleJoy(e.changedTouches[i]);
          break;
        }
      }
    }, { passive: false });

    const onTouchEnd = (e) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === activeTouchId) {
          resetJoy();
          break;
        }
      }
    };
    joyBase.addEventListener('touchend', onTouchEnd);
    joyBase.addEventListener('touchcancel', onTouchEnd);
  }

  function findBestTeammate(teamPlayers, passerIdx, aimX, aimZ, preferForward = false) {
    const passer = teamPlayers[passerIdx];
    if (!passer) return null;
    const dirSign = teamPlayers === homePlayers ? 1 : -1;
    let bestMate = null;
    let bestScore = -Infinity;

    teamPlayers.forEach((mate, idx) => {
      if (idx === passerIdx || idx === 0) return;
      const dx = mate.group.position.x - passer.group.position.x;
      const dz = mate.group.position.z - passer.group.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 3.0 || dist > 56) return;

      const dot = (dx * aimX + dz * aimZ) / dist;
      const forwardBonus = preferForward ? (dx * dirSign > 0 ? 12 : -8) : 0;
      const score = dot * 30 - dist * 0.32 + forwardBonus;
      if (score > bestScore) {
        bestScore = score;
        bestMate = { mate, idx };
      }
    });
    return bestMate;
  }

  function executePassFromPlayer(team, passerIdx, aimX, aimZ, power = 24, liftY = 0.35, preferForward = false) {
    const list = team === 'home' ? homePlayers : awayPlayers;
    const passer = list[passerIdx];
    if (!passer) return;

    const targetInfo = findBestTeammate(list, passerIdx, aimX, aimZ, preferForward);
    if (targetInfo) {
      const target = targetInfo.mate;
      const leadX = target.group.position.x + (target.vx || 0) * 0.25;
      const leadZ = target.group.position.z + (target.vz || 0) * 0.25;
      _kickDir.set(leadX - ballMesh.position.x, liftY, leadZ - ballMesh.position.z).normalize();
      if (team === 'home') {
        gameState.controlledIndex = targetInfo.idx;
        refreshPlayerTags();
      }
    } else {
      _kickDir.set(aimX, liftY, aimZ).normalize();
    }

    passer.kickTimer = 0.26;
    ballVel.copy(_kickDir).multiplyScalar(power);
    gameState.lastTouchTeam = team;
    aiKickCooldown = 0.45;
  }

  function triggerPass() {
    if (!gameState.isPlaying) return;
    if (gameState.phase === 'throw_in' || gameState.phase === 'corner' || gameState.phase === 'goal_kick') {
      if (gameState.setPiece.team === 'home') executeSetPiece(false);
      return;
    }
    if (gameState.phase !== 'playing') return;

    const ctrl = homePlayers[gameState.controlledIndex];
    if (!ctrl || ctrl.group.position.distanceTo(ballMesh.position) > 3.2) {
      triggerSwitchOrTackle();
      return;
    }
    const aimX = Math.sin(ctrl.group.rotation.y);
    const aimZ = Math.cos(ctrl.group.rotation.y);
    executePassFromPlayer('home', gameState.controlledIndex, aimX, aimZ, 25, 0.25, false);
  }

  function triggerShoot() {
    if (!gameState.isPlaying) return;
    if (gameState.phase === 'throw_in' || gameState.phase === 'corner' || gameState.phase === 'goal_kick') {
      if (gameState.setPiece.team === 'home') executeSetPiece(true);
      return;
    }
    if (gameState.phase !== 'playing') return;

    const ctrl = homePlayers[gameState.controlledIndex];
    if (!ctrl || ctrl.group.position.distanceTo(ballMesh.position) > 3.2) return;
    ctrl.kickTimer = 0.3;
    const aimZ = Math.cos(ctrl.group.rotation.y) * 0.45;
    _kickDir.set(Math.sin(ctrl.group.rotation.y), 0.22, aimZ + (ctrl.group.position.z < 0 ? 0.12 : -0.12)).normalize();
    ballVel.copy(_kickDir).multiplyScalar(36);
    gameState.lastTouchTeam = 'home';
    aiKickCooldown = 0.45;
  }

  function triggerSwitchOrTackle() {
    if (!gameState.isPlaying || gameState.phase !== 'playing') return;
    const ctrl = homePlayers[gameState.controlledIndex];

    // Se estiver defendendo e perto da bola: dá o bote/desarme
    if (ctrl && gameState.lastTouchTeam === 'away' && ctrl.group.position.distanceTo(ballMesh.position) < 2.8) {
      ctrl.kickTimer = 0.28;
      const dx = Math.sin(ctrl.group.rotation.y);
      const dz = Math.cos(ctrl.group.rotation.y);
      ballVel.set(dx * 11, 0.2, dz * 11);
      gameState.lastTouchTeam = 'home';
      aiKickCooldown = 0.4;
      return;
    }

    // Caso contrário: troca para o marcador mais próximo com boa posição
    let closest = 1;
    let minScore = Infinity;
    homePlayers.forEach((hp, i) => {
      if (i === 0 || i === gameState.controlledIndex) return;
      const d = hp.group.position.distanceTo(ballMesh.position);
      const behindPenalty = hp.group.position.x > ballMesh.position.x + 5 ? 8 : 0;
      const score = d + behindPenalty;
      if (score < minScore) {
        minScore = score;
        closest = i;
      }
    });
    gameState.controlledIndex = closest;
    refreshPlayerTags();
  }

  document.getElementById('btn-pass')?.addEventListener('click', triggerPass);
  document.getElementById('btn-shoot')?.addEventListener('click', triggerShoot);
  document.getElementById('btn-switch')?.addEventListener('click', triggerSwitchOrTackle);

  function animateBody(player, speed, dt) {
    if (player.kickTimer > 0) {
      player.kickTimer = Math.max(0, player.kickTimer - dt);
      player.rightLeg.rotation.x = -1.05;
      player.leftLeg.rotation.x = 0.32;
      player.leftArm.rotation.x = -0.5;
      player.rightArm.rotation.x = 0.5;
      player.torso.rotation.x = -0.15;
      return;
    }

    if (speed > 0.25) {
      const freq = 10 + Math.min(8, speed * 0.45);
      player.stride += dt * freq;
      const legSwing = Math.sin(player.stride) * 0.68;
      player.leftLeg.rotation.x = legSwing;
      player.rightLeg.rotation.x = -legSwing;
      player.leftArm.rotation.x = -legSwing * 0.65;
      player.rightArm.rotation.x = legSwing * 0.65;
      player.torso.rotation.x = 0.14; // inclinação natural de corrida
    } else {
      player.leftLeg.rotation.x *= 0.8;
      player.rightLeg.rotation.x *= 0.8;
      player.leftArm.rotation.x *= 0.8;
      player.rightArm.rotation.x *= 0.8;
      player.torso.rotation.x *= 0.8;
    }
  }

  function resetBallToCenter() {
    ballMesh.position.set(0, BALL_RADIUS, 0);
    ballVel.set(0, 0, 0);
    ballMarker.position.set(0, 0.15, 0);
    aiKickCooldown = 0.9;
    gameState.phase = 'playing';
  }

  function startSetPiece(type, team, x, z) {
    gameState.phase = type;
    gameState.setPiece.team = team;
    gameState.setPiece.x = x;
    gameState.setPiece.z = z;
    gameState.setPiece.timer = 1.05;

    const list = team === 'home' ? homePlayers : awayPlayers;
    let takerIdx = 0;
    if (type !== 'goal_kick') {
      let minD = Infinity;
      list.forEach((p, idx) => {
        if (idx === 0) return;
        const d = Math.hypot(p.group.position.x - x, p.group.position.z - z);
        if (d < minD) {
          minD = d;
          takerIdx = idx;
        }
      });
    }
    gameState.setPiece.takerIndex = takerIdx;

    ballMesh.position.set(x, BALL_RADIUS, z);
    ballVel.set(0, 0, 0);

    const taker = list[takerIdx];
    if (taker) {
      const offsetX = type === 'goal_kick' ? (team === 'home' ? -1.1 : 1.1) : 0;
      const offsetZ = type === 'throw_in' ? (z > 0 ? 0.9 : -0.9) : 0;
      taker.group.position.set(x + offsetX, 0, z + offsetZ);
      taker.group.rotation.y = Math.atan2((team === 'home' ? 1 : -1), 0);
    }

    if (team === 'home') {
      gameState.controlledIndex = takerIdx;
      refreshPlayerTags();
    }
  }

  function executeSetPiece(isCrossOrLong = false) {
    const { team, takerIndex, x, z } = gameState.setPiece;
    const type = gameState.phase;
    const dirX = team === 'home' ? 1 : -1;

    if (type === 'corner') {
      const targetX = x - dirX * 8.5;
      _kickDir.set(targetX - x, 0.42, -z).normalize();
      ballVel.copy(_kickDir).multiplyScalar(23);
    } else if (type === 'goal_kick') {
      executePassFromPlayer(team, 0, dirX, (Math.random() - 0.5) * 0.6, isCrossOrLong ? 29 : 21, 0.35, true);
    } else if (type === 'throw_in') {
      executePassFromPlayer(team, takerIndex, dirX * 0.65, z > 0 ? -1 : 1, 18, 0.2, false);
    }

    gameState.lastTouchTeam = team;
    gameState.phase = 'playing';
    aiKickCooldown = 0.6;
  }

  function updateGoalkeeper(gk, team, safeDt) {
    const goalX = team === 'home' ? -FIELD_W / 2 + 1.5 : FIELD_W / 2 - 1.5;
    const targetZ = THREE.MathUtils.clamp(ballMesh.position.z * 0.72, -3.4, 3.4);
    const dx = goalX - gk.group.position.x;
    const dz = targetZ - gk.group.position.z;

    const speed = Math.abs(ballMesh.position.x - goalX) < 13 ? 8.2 : 4.2;
    gk.group.position.x += dx * 4 * safeDt;
    gk.group.position.z += THREE.MathUtils.clamp(dz * speed * safeDt, -0.38, 0.38);
    gk.group.rotation.y = team === 'home' ? Math.PI / 2 : -Math.PI / 2;
    animateBody(gk, Math.abs(dz) * speed, safeDt);

    const dist = Math.hypot(ballMesh.position.x - gk.group.position.x, ballMesh.position.z - gk.group.position.z);
    if (dist < 1.9 && ballMesh.position.y <= 2.6 && aiKickCooldown <= 0) {
      const clearDir = team === 'home' ? 1 : -1;
      gk.kickTimer = 0.25;
      if (ballVel.length() > 16) {
        ballVel.set(clearDir * 15, 3.0, (Math.random() - 0.5) * 18);
      } else {
        executePassFromPlayer(team, 0, clearDir, (Math.random() - 0.5) * 0.8, 21, 0.25, true);
      }
      gameState.lastTouchTeam = team;
      aiKickCooldown = 0.65;
    }
  }

  function movePlayerToward(p, targetX, targetZ, maxSpeed, safeDt) {
    const dx = targetX - p.group.position.x;
    const dz = targetZ - p.group.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.35) {
      const stepSpeed = Math.min(maxSpeed, dist * 3.8);
      p.vx = (dx / dist) * stepSpeed;
      p.vz = (dz / dist) * stepSpeed;
      p.group.position.x = THREE.MathUtils.clamp(p.group.position.x + p.vx * safeDt, -FIELD_W / 2 + 1, FIELD_W / 2 - 1);
      p.group.position.z = THREE.MathUtils.clamp(p.group.position.z + p.vz * safeDt, -FIELD_H / 2 + 1, FIELD_H / 2 - 1);
      p.group.rotation.y = Math.atan2(p.vx, p.vz);
      animateBody(p, stepSpeed, safeDt);
    } else {
      p.vx *= 0.7;
      p.vz *= 0.7;
      animateBody(p, 0, safeDt);
    }
  }

  function updateCamera(ctrl) {
    if (gameState.cameraMode === 'broadcast') {
      _targetCam.set(ballMesh.position.x * 0.85, 28, 42 + Math.abs(ballMesh.position.z) * 0.2);
      camera.position.lerp(_targetCam, 0.1);
      _lookAt.set(ballMesh.position.x * 0.9, 0.6, ballMesh.position.z * 0.65);
      camera.lookAt(_lookAt);
    } else if (gameState.cameraMode === 'pro' && ctrl) {
      _targetCam.set(ctrl.group.position.x - 15, 9.5, ctrl.group.position.z);
      camera.position.lerp(_targetCam, 0.12);
      _lookAt.set(ballMesh.position.x + 6, 1.2, ballMesh.position.z);
      camera.lookAt(_lookAt);
    } else {
      _targetCam.set(ballMesh.position.x * 0.72, 54, 12);
      camera.position.lerp(_targetCam, 0.1);
      _lookAt.set(ballMesh.position.x * 0.72, 0, ballMesh.position.z * 0.5);
      camera.lookAt(_lookAt);
    }
  }

  function update(dt) {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
    const ctrl = homePlayers[gameState.controlledIndex];

    // Comemoração de gol antes do reinício no centro
    if (gameState.phase === 'goal') {
      gameState.setPiece.timer -= safeDt;
      ballVel.multiplyScalar(Math.pow(0.2, safeDt));
      ballMesh.position.addScaledVector(ballVel, safeDt);
      ballMarker.position.set(ballMesh.position.x, 0.15, ballMesh.position.z);
      updateCamera(ctrl);
      if (gameState.setPiece.timer <= 0) {
        applyFormation(gameState.formation);
        resetBallToCenter();
      }
      return;
    }

    // Bolas paradas (lateral, escanteio, tiro de meta)
    if (gameState.phase === 'throw_in' || gameState.phase === 'corner' || gameState.phase === 'goal_kick') {
      ballMarker.position.set(ballMesh.position.x, 0.15, ballMesh.position.z);
      gameState.setPiece.timer -= safeDt;
      if (gameState.setPiece.team === 'away' && gameState.setPiece.timer <= 0) {
        executeSetPiece(true);
      }
      updateCamera(ctrl);
      return;
    }

    if (aiKickCooldown > 0) aiKickCooldown -= safeDt;

    // 1. Jogador Controlado
    let mx = inputVec.x;
    let mz = inputVec.z;
    if (keys['ArrowUp'] || keys['KeyW']) mz = -1;
    if (keys['ArrowDown'] || keys['KeyS']) mz = 1;
    if (keys['ArrowLeft'] || keys['KeyA']) mx = -1;
    if (keys['ArrowRight'] || keys['KeyD']) mx = 1;

    const moveMag = Math.hypot(mx, mz);
    if (ctrl && moveMag > 0.1) {
      mx /= moveMag;
      mz /= moveMag;
      ctrl.vx = mx * 15;
      ctrl.vz = mz * 15;
      ctrl.group.position.x = THREE.MathUtils.clamp(ctrl.group.position.x + ctrl.vx * safeDt, -FIELD_W / 2, FIELD_W / 2);
      ctrl.group.position.z = THREE.MathUtils.clamp(ctrl.group.position.z + ctrl.vz * safeDt, -FIELD_H / 2, FIELD_H / 2);
      ctrl.group.rotation.y = Math.atan2(mx, mz);
      animateBody(ctrl, 15, safeDt);

      if (ctrl.group.position.distanceTo(ballMesh.position) < 1.65 && ballMesh.position.y < 1.3) {
        ballMesh.position.x = ctrl.group.position.x + mx * 1.05;
        ballMesh.position.z = ctrl.group.position.z + mz * 1.05;
        ballVel.set(mx * 10, 0, mz * 10);
        gameState.lastTouchTeam = 'home';
      }
    } else if (ctrl) {
      ctrl.vx = 0;
      ctrl.vz = 0;
      animateBody(ctrl, 0, safeDt);
    }

    // 2. Goleiros
    updateGoalkeeper(homePlayers[0], 'home', safeDt);
    updateGoalkeeper(awayPlayers[0], 'away', safeDt);

    // 3. Bloco tático do SEU time (ataque projeta e abre; defesa compacta)
    const homeAttacking = gameState.lastTouchTeam === 'home';
    const homeShiftX = homeAttacking ? 16 : -10;
    const homeSpreadZ = homeAttacking ? 1.12 : 0.78;

    homePlayers.forEach((hp, idx) => {
      if (idx === 0 || idx === gameState.controlledIndex) return;
      const isForward = idx >= 8;
      const attackPush = (homeAttacking && isForward) ? 10 : 0;
      const targetX = THREE.MathUtils.clamp(hp.homePos.x + ballMesh.position.x * 0.45 + homeShiftX + attackPush, -FIELD_W / 2 + 4, FIELD_W / 2 - 4);
      const targetZ = THREE.MathUtils.clamp(hp.homePos.z * homeSpreadZ + ballMesh.position.z * 0.35, -FIELD_H / 2 + 3, FIELD_H / 2 - 3);
      movePlayerToward(hp, targetX, targetZ, homeAttacking ? 9.5 : 8.5, safeDt);
    });

    // 4. IA Adversária: Pressão do 1º + Cobertura do 2º + Compactação do resto
    const awayAttacking = gameState.lastTouchTeam === 'away';
    const awayShiftX = awayAttacking ? -16 : 10;
    const awaySpreadZ = awayAttacking ? 1.1 : 0.78;

    let chaserIdx = 1;
    let coverIdx = 2;
    let bestD = Infinity;
    let secondD = Infinity;

    awayPlayers.forEach((ap, idx) => {
      if (idx === 0) return;
      const d = ap.group.position.distanceTo(ballMesh.position);
      if (d < bestD) {
        secondD = bestD;
        coverIdx = chaserIdx;
        bestD = d;
        chaserIdx = idx;
      } else if (d < secondD) {
        secondD = d;
        coverIdx = idx;
      }
    });

    awayPlayers.forEach((ap, idx) => {
      if (idx === 0) return;
      let targetX, targetZ, spd;

      if (idx === chaserIdx) {
        // 1º marcador: pressão direta na bola
        targetX = ballMesh.position.x;
        targetZ = ballMesh.position.z;
        spd = 11.2;
      } else if (idx === coverIdx && !awayAttacking) {
        // 2º marcador: fecha linha de passe entre bola e o próprio gol
        targetX = ballMesh.position.x + 8.5;
        targetZ = ballMesh.position.z * 0.75;
        spd = 9.4;
      } else {
        // Restante do time: compacta ou projeta ataque
        const isForward = idx >= 8;
        const attackPush = (awayAttacking && isForward) ? -10 : 0;
        targetX = THREE.MathUtils.clamp(ap.homePos.x + ballMesh.position.x * 0.45 + awayShiftX + attackPush, -FIELD_W / 2 + 4, FIELD_W / 2 - 4);
        targetZ = THREE.MathUtils.clamp(ap.homePos.z * awaySpreadZ + ballMesh.position.z * 0.35, -FIELD_H / 2 + 3, FIELD_H / 2 - 3);
        spd = 8.8;
      }

      movePlayerToward(ap, targetX, targetZ, spd, safeDt);

      // Decisão da IA com a bola
      if (ap.group.position.distanceTo(ballMesh.position) < 1.5 && aiKickCooldown <= 0) {
        const distToHomeGoal = Math.hypot(-FIELD_W / 2 - ap.group.position.x, -ap.group.position.z);
        const pressured = ctrl && ctrl.group.position.distanceTo(ap.group.position) < 6.5;

        if (distToHomeGoal < 24) {
          // Finaliza buscando os cantos
          ap.kickTimer = 0.28;
          const aimZ = (Math.random() - 0.5) * 6.0;
          _kickDir.set(-FIELD_W / 2 - ap.group.position.x, 0.16, aimZ - ap.group.position.z).normalize();
          ballVel.copy(_kickDir).multiplyScalar(29);
          gameState.lastTouchTeam = 'away';
          aiKickCooldown = 0.85;
        } else if (pressured) {
          // Pressionado: toca para um companheiro livre
          executePassFromPlayer('away', idx, -1, (Math.random() - 0.5) * 0.9, 22, 0.28, true);
        } else {
          // Espaço livre: conduz em direção ao gol adversário
          ballVel.set(-11.0, 0, (Math.random() - 0.5) * 3.5);
          gameState.lastTouchTeam = 'away';
          aiKickCooldown = 0.42;
        }
      }
    });

    // 5. Física da Bola blindada contra NaN/Infinity
    if (!Number.isFinite(ballMesh.position.x) || !Number.isFinite(ballMesh.position.y) || !Number.isFinite(ballMesh.position.z) ||
        !Number.isFinite(ballVel.x) || !Number.isFinite(ballVel.y) || !Number.isFinite(ballVel.z)) {
      resetBallToCenter();
      return;
    }

    if (ballVel.length() > 38) ballVel.setLength(38);
    ballMesh.position.addScaledVector(ballVel, safeDt);
    ballMesh.rotation.x += ballVel.z * safeDt * 1.8;
    ballMesh.rotation.z -= ballVel.x * safeDt * 1.8;

    const friction = Math.pow(0.28, safeDt);
    ballVel.x *= friction;
    ballVel.z *= friction;

    if (ballMesh.position.y > BALL_RADIUS || ballVel.y > 0) {
      ballVel.y -= 28 * safeDt;
      if (ballMesh.position.y <= BALL_RADIUS && ballVel.y < 0) {
        ballMesh.position.y = BALL_RADIUS;
        ballVel.y = Math.abs(ballVel.y) > 1.5 ? -ballVel.y * 0.45 : 0;
      }
    } else {
      ballMesh.position.y = BALL_RADIUS;
      ballVel.y = 0;
    }

    // 6. Regras de Linha de Fundo (Gol / Escanteio / Tiro de Meta)
    if (Math.abs(ballMesh.position.x) > FIELD_W / 2) {
      const scoredSide = ballMesh.position.x > 0 ? 'home' : 'away';
      const defendingTeam = ballMesh.position.x < 0 ? 'home' : 'away';
      const attackingTeam = defendingTeam === 'home' ? 'away' : 'home';

      if (Math.abs(ballMesh.position.z) < 3.66 && ballMesh.position.y <= 2.5) {
        onGoalScored(scoredSide);
        gameState.phase = 'goal';
        gameState.setPiece.timer = 1.4;
        return;
      } else if (gameState.lastTouchTeam === defendingTeam) {
        const cx = defendingTeam === 'home' ? -FIELD_W / 2 + 0.6 : FIELD_W / 2 - 0.6;
        const cz = ballMesh.position.z >= 0 ? FIELD_H / 2 - 0.6 : -FIELD_H / 2 + 0.6;
        startSetPiece('corner', attackingTeam, cx, cz);
        return;
      } else {
        const gx = defendingTeam === 'home' ? -FIELD_W / 2 + 5.5 : FIELD_W / 2 - 5.5;
        startSetPiece('goal_kick', defendingTeam, gx, 0);
        return;
      }
    }

    // 7. Regra de Linha Lateral
    if (Math.abs(ballMesh.position.z) > FIELD_H / 2) {
      const tx = THREE.MathUtils.clamp(ballMesh.position.x, -FIELD_W / 2 + 2, FIELD_W / 2 - 2);
      const tz = Math.sign(ballMesh.position.z) * (FIELD_H / 2);
      const throwTeam = gameState.lastTouchTeam === 'home' ? 'away' : 'home';
      startSetPiece('throw_in', throwTeam, tx, tz);
      return;
    }

    ballMarker.position.set(ballMesh.position.x, 0.15, ballMesh.position.z);
    updateCamera(ctrl);
  }

  return { update, resetBallToCenter };
}
