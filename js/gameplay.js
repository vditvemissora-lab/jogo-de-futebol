import { FIELD_W, FIELD_H, BALL_RADIUS, gameState } from './state.js';

export function setupGameplay(entities, camera, onGoalScored) {
  const { ballMesh, ballVel, homePlayers, awayPlayers, refreshPlayerTags, applyFormation } = entities;
  const inputVec = { x: 0, z: 0 };
  const keys = {};
  let aiKickCooldown = 0.6;
  let minimapTimer = 0;

  // Estado de Sprint/Stamina, Pressão e Barra de Força
  let isSprinting = false;
  let isPressing = false;
  let chargeMode = null; // 'pass' | 'shoot' | 'high' | null
  let chargePower = 0;

  const powerBarWrap = document.getElementById('power-bar-container');
  const powerBarFill = document.getElementById('power-bar-fill');
  const staminaBarFill = document.getElementById('stamina-bar-fill');
  const minimapCanvas = document.getElementById('minimap-canvas');
  const minimapCtx = minimapCanvas ? minimapCanvas.getContext('2d') : null;

  const btnPassEl = document.getElementById('btn-pass');
  const btnShootEl = document.getElementById('btn-shoot');
  const btnSwitchEl = document.getElementById('btn-switch');

  // Vetores pré-alocados (zero garbage collection)
  const _kickDir = new THREE.Vector3();
  const _targetCam = new THREE.Vector3();
  const _lookAt = new THREE.Vector3();

  // Marcador no chão sob a bola
  const ballMarker = new THREE.Mesh(
    new THREE.RingGeometry(0.36, 0.56, 24),
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85
    })
  );
  ballMarker.rotation.x = -Math.PI / 2;
  ballMarker.position.y = 0.12;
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

  // Inicializa metadados nos 22 jogadores
  const initPlayerMeta = (p) => {
    if (p.kickTimer === undefined) p.kickTimer = 0;
    if (p.tackleTimer === undefined) p.tackleTimer = 0;
    if (p.vx === undefined) p.vx = 0;
    if (p.vz === undefined) p.vz = 0;
    if (p.stamina === undefined) p.stamina = 100;
  };
  homePlayers.forEach(initPlayerMeta);
  awayPlayers.forEach(initPlayerMeta);

  function hasPossession() {
    return gameState.lastTouchTeam === 'home';
  }

  function updateButtonLabels() {
    const hasBall = hasPossession();
    if (btnPassEl) {
      btnPassEl.textContent = hasBall ? 'PASSE' : 'PRESSÃO';
      btnPassEl.style.background = hasBall ? 'rgba(22,163,74,0.92)' : 'rgba(234,179,8,0.92)';
    }
    if (btnShootEl) {
      btnShootEl.textContent = hasBall ? 'CHUTE' : 'CARRINHO';
      btnShootEl.style.background = hasBall ? 'rgba(220,38,38,0.92)' : 'rgba(185,28,28,0.92)';
    }
    if (btnSwitchEl) {
      btnSwitchEl.textContent = hasBall ? 'ALTO' : 'TROCAR';
      btnSwitchEl.style.background = hasBall ? 'rgba(2,132,199,0.92)' : 'rgba(51,65,85,0.92)';
    }
  }

  function startCharge(mode) {
    if (!gameState.isPlaying) return;
    if (gameState.phase === 'throw_in' || gameState.phase === 'corner' || gameState.phase === 'goal_kick') {
      if (gameState.setPiece.team === 'home') executeSetPiece(mode === 'shoot' || mode === 'high');
      return;
    }
    if (gameState.phase !== 'playing') return;
    chargeMode = mode;
    chargePower = 0.2;
    if (powerBarWrap) powerBarWrap.style.display = 'block';
  }

  function releaseCharge() {
    if (!chargeMode) return;
    const mode = chargeMode;
    const powerRatio = Math.min(1, Math.max(0.2, chargePower));
    chargeMode = null;
    chargePower = 0;
    if (powerBarWrap) powerBarWrap.style.display = 'none';
    if (powerBarFill) powerBarFill.style.width = '0%';

    if (mode === 'pass') triggerPass(powerRatio);
    else if (mode === 'shoot') triggerShoot(powerRatio);
    else if (mode === 'high') triggerHighKick(powerRatio);
  }

  // ===== BOTÕES CONTEXTUAIS EM L (ATAQUE vs DEFESA) =====
  if (btnPassEl) {
    const onDown = (e) => {
      e.preventDefault();
      if (hasPossession()) startCharge('pass');
      else isPressing = true;
    };
    const onUp = (e) => {
      e.preventDefault();
      isPressing = false;
      if (chargeMode === 'pass') releaseCharge();
    };
    btnPassEl.addEventListener('touchstart', onDown, { passive: false });
    btnPassEl.addEventListener('touchend', onUp, { passive: false });
    btnPassEl.addEventListener('touchcancel', onUp, { passive: false });
    btnPassEl.addEventListener('mousedown', onDown);
    btnPassEl.addEventListener('mouseup', onUp);
    btnPassEl.addEventListener('mouseleave', onUp);
  }

  if (btnShootEl) {
    const onDown = (e) => {
      e.preventDefault();
      if (hasPossession()) startCharge('shoot');
      else triggerSlideTackle();
    };
    const onUp = (e) => {
      e.preventDefault();
      if (chargeMode === 'shoot') releaseCharge();
    };
    btnShootEl.addEventListener('touchstart', onDown, { passive: false });
    btnShootEl.addEventListener('touchend', onUp, { passive: false });
    btnShootEl.addEventListener('touchcancel', onUp, { passive: false });
    btnShootEl.addEventListener('mousedown', onDown);
    btnShootEl.addEventListener('mouseup', onUp);
    btnShootEl.addEventListener('mouseleave', onUp);
  }

  if (btnSwitchEl) {
    const onDown = (e) => {
      e.preventDefault();
      if (hasPossession()) startCharge('high');
      else triggerSwitch();
    };
    const onUp = (e) => {
      e.preventDefault();
      if (chargeMode === 'high') releaseCharge();
    };
    btnSwitchEl.addEventListener('touchstart', onDown, { passive: false });
    btnSwitchEl.addEventListener('touchend', onUp, { passive: false });
    btnSwitchEl.addEventListener('touchcancel', onUp, { passive: false });
    btnSwitchEl.addEventListener('mousedown', onDown);
    btnSwitchEl.addEventListener('mouseup', onUp);
    btnSwitchEl.addEventListener('mouseleave', onUp);
  }

  const btnSprint = document.getElementById('btn-sprint');
  if (btnSprint) {
    const sprintOn = (e) => { e.preventDefault(); isSprinting = true; };
    const sprintOff = (e) => { e.preventDefault(); isSprinting = false; };
    btnSprint.addEventListener('touchstart', sprintOn, { passive: false });
    btnSprint.addEventListener('touchend', sprintOff, { passive: false });
    btnSprint.addEventListener('touchcancel', sprintOff, { passive: false });
    btnSprint.addEventListener('mousedown', sprintOn);
    btnSprint.addEventListener('mouseup', sprintOff);
    btnSprint.addEventListener('mouseleave', sprintOff);
  }

  // Teclado
  window.addEventListener('keydown', (e) => {
    if (keys[e.code]) return;
    keys[e.code] = true;
    if (e.code === 'Space') {
      if (hasPossession()) startCharge('pass');
      else isPressing = true;
    }
    if (e.code === 'KeyK') {
      if (hasPossession()) startCharge('shoot');
      else triggerSlideTackle();
    }
    if (e.code === 'KeyQ') {
      if (hasPossession()) startCharge('high');
      else triggerSwitch();
    }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') isSprinting = true;
  });

  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
    if (e.code === 'Space') {
      isPressing = false;
      if (chargeMode === 'pass') releaseCharge();
    }
    if (e.code === 'KeyK' && chargeMode === 'shoot') releaseCharge();
    if (e.code === 'KeyQ' && chargeMode === 'high') releaseCharge();
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') isSprinting = false;
  });

  // Joystick Touch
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
      if (dist < 2.5 || dist > 58) return;

      const dot = (dx * aimX + dz * aimZ) / dist;
      const forwardBonus = preferForward ? (dx * dirSign > 0 ? 12 : -8) : 0;
      const score = dot * 28 - dist * 0.3 + forwardBonus;
      if (score > bestScore) {
        bestScore = score;
        bestMate = { mate, idx };
      }
    });
    return bestMate;
  }

  function executePassFromPlayer(team, passerIdx, aimX, aimZ, power = 24, liftY = 0.2, preferForward = false) {
    const list = team === 'home' ? homePlayers : awayPlayers;
    const passer = list[passerIdx];
    if (!passer) return;

    const targetInfo = findBestTeammate(list, passerIdx, aimX, aimZ, preferForward);
    if (targetInfo) {
      const target = targetInfo.mate;
      const leadX = target.group.position.x + (target.vx || 0) * 0.22;
      const leadZ = target.group.position.z + (target.vz || 0) * 0.22;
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
    aiKickCooldown = 0.35;
  }

  function getClosestHomeToBall() {
    let closest = 1;
    let minD = Infinity;
    homePlayers.forEach((hp, i) => {
      if (i === 0) return;
      const d = hp.group.position.distanceTo(ballMesh.position);
      if (d < minD) {
        minD = d;
        closest = i;
      }
    });
    return { idx: closest, dist: minD };
  }

  function triggerPass(powerRatio = 0.5) {
    if (!gameState.isPlaying || gameState.phase !== 'playing') return;
    let ctrl = homePlayers[gameState.controlledIndex];
    if (!ctrl) return;

    const nearest = getClosestHomeToBall();
    if (ctrl.group.position.distanceTo(ballMesh.position) > 4.5 && nearest.dist <= 7.0) {
      gameState.controlledIndex = nearest.idx;
      ctrl = homePlayers[nearest.idx];
      refreshPlayerTags();
    } else if (ctrl.group.position.distanceTo(ballMesh.position) > 7.0) {
      triggerSwitch();
      return;
    }

    const aimX = Math.sin(ctrl.group.rotation.y);
    const aimZ = Math.cos(ctrl.group.rotation.y);
    const power = 18 + powerRatio * 20;
    const liftY = powerRatio > 0.55 ? 0.24 : 0.1;
    executePassFromPlayer('home', gameState.controlledIndex, aimX, aimZ, power, liftY, false);
  }

  function triggerHighKick(powerRatio = 0.6) {
    if (!gameState.isPlaying || gameState.phase !== 'playing') return;
    let ctrl = homePlayers[gameState.controlledIndex];
    if (!ctrl) return;

    const nearest = getClosestHomeToBall();
    if (ctrl.group.position.distanceTo(ballMesh.position) > 4.5 && nearest.dist <= 7.0) {
      gameState.controlledIndex = nearest.idx;
      ctrl = homePlayers[nearest.idx];
      refreshPlayerTags();
    } else if (ctrl.group.position.distanceTo(ballMesh.position) > 7.0) {
      return;
    }

    ctrl.kickTimer = 0.3;
    const aimX = Math.sin(ctrl.group.rotation.y);
    const aimZ = Math.cos(ctrl.group.rotation.y);
    const power = 20 + powerRatio * 18;
    const liftY = 0.62 + powerRatio * 0.42;
    executePassFromPlayer('home', gameState.controlledIndex, aimX, aimZ, power, liftY, true);
  }

  function triggerShoot(powerRatio = 0.65) {
    if (!gameState.isPlaying || gameState.phase !== 'playing') return;
    let ctrl = homePlayers[gameState.controlledIndex];
    if (!ctrl) return;

    const nearest = getClosestHomeToBall();
    if (ctrl.group.position.distanceTo(ballMesh.position) > 4.5 && nearest.dist <= 7.0) {
      gameState.controlledIndex = nearest.idx;
      ctrl = homePlayers[nearest.idx];
      refreshPlayerTags();
    } else if (ctrl.group.position.distanceTo(ballMesh.position) > 7.0) {
      return;
    }

    ctrl.kickTimer = 0.3;
    const aimZ = Math.cos(ctrl.group.rotation.y) * 0.42;
    const liftY = 0.28 + powerRatio * 0.48;
    const power = 24 + powerRatio * 18;
    _kickDir.set(Math.sin(ctrl.group.rotation.y), liftY, aimZ).normalize();
    ballVel.copy(_kickDir).multiplyScalar(power);
    gameState.lastTouchTeam = 'home';
    aiKickCooldown = 0.38;
  }

  function triggerSwitch() {
    if (!gameState.isPlaying || gameState.phase !== 'playing') return;
    const nearest = getClosestHomeToBall();
    if (nearest.idx !== gameState.controlledIndex) {
      gameState.controlledIndex = nearest.idx;
      refreshPlayerTags();
    }
  }

  function triggerSlideTackle() {
    if (!gameState.isPlaying || gameState.phase !== 'playing') return;
    const ctrl = homePlayers[gameState.controlledIndex];
    if (!ctrl || ctrl.tackleTimer > 0) return;

    const dx = ballMesh.position.x - ctrl.group.position.x;
    const dz = ballMesh.position.z - ctrl.group.position.z;
    const dist = Math.hypot(dx, dz) || 1;
    const dirX = dx / dist;
    const dirZ = dz / dist;

    ctrl.tackleTimer = 0.45;
    ctrl.group.rotation.y = Math.atan2(dirX, dirZ);
    ctrl.vx = dirX * 22;
    ctrl.vz = dirZ * 22;

    if (dist < 4.2) {
      ballVel.set(dirX * 14, 1.2, dirZ * 14);
      gameState.lastTouchTeam = 'home';
      aiKickCooldown = 0.45;
    }
  }

  function animateBody(player, speed, dt) {
    if (player.tackleTimer > 0) {
      player.tackleTimer = Math.max(0, player.tackleTimer - dt);
      player.torso.rotation.x = -0.9;
      player.rightLeg.rotation.x = -1.2;
      player.leftLeg.rotation.x = 0.4;
      player.group.position.y = -0.35;
      return;
    }
    player.group.position.y = Math.max(0, player.group.position.y);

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
      player.torso.rotation.x = 0.14;
    } else {
      player.leftLeg.rotation.x *= 0.8;
      player.rightLeg.rotation.x *= 0.8;
      player.leftArm.rotation.x *= 0.8;
      player.rightArm.rotation.x *= 0.8;
      player.torso.rotation.x *= 0.8;
    }
  }

  function drawMinimap() {
    if (!minimapCtx || !minimapCanvas) return;
    const w = minimapCanvas.width;
    const h = minimapCanvas.height;
    minimapCtx.clearRect(0, 0, w, h);

    minimapCtx.strokeStyle = 'rgba(255,255,255,0.35)';
    minimapCtx.lineWidth = 1;
    minimapCtx.strokeRect(2, 2, w - 4, h - 4);
    minimapCtx.beginPath();
    minimapCtx.moveTo(w / 2, 2);
    minimapCtx.lineTo(w / 2, h - 2);
    minimapCtx.stroke();

    const toMapX = (x) => ((x + FIELD_W / 2) / FIELD_W) * (w - 8) + 4;
    const toMapY = (z) => ((z + FIELD_H / 2) / FIELD_H) * (h - 8) + 4;

    homePlayers.forEach((hp, i) => {
      minimapCtx.fillStyle = i === gameState.controlledIndex ? '#38bdf8' : '#2563eb';
      minimapCtx.beginPath();
      minimapCtx.arc(toMapX(hp.group.position.x), toMapY(hp.group.position.z), i === gameState.controlledIndex ? 3.5 : 2.5, 0, Math.PI * 2);
      minimapCtx.fill();
    });

    awayPlayers.forEach((ap) => {
      minimapCtx.fillStyle = '#ef4444';
      minimapCtx.beginPath();
      minimapCtx.arc(toMapX(ap.group.position.x), toMapY(ap.group.position.z), 2.5, 0, Math.PI * 2);
      minimapCtx.fill();
    });

    minimapCtx.fillStyle = '#facc15';
    minimapCtx.beginPath();
    minimapCtx.arc(toMapX(ballMesh.position.x), toMapY(ballMesh.position.z), 2.8, 0, Math.PI * 2);
    minimapCtx.fill();
  }

  function resetBallToCenter() {
    ballMesh.position.set(0, BALL_RADIUS, 0);
    ballVel.set(0, 0, 0);
    ballMarker.position.set(0, 0.12, 0);
    aiKickCooldown = 0.7;
    gameState.phase = 'playing';
  }

  function startSetPiece(type, team, x, z) {
    gameState.phase = type;
    gameState.setPiece.team = team;
    gameState.setPiece.x = x;
    gameState.setPiece.z = z;
    gameState.setPiece.timer = 1.0;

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
    aiKickCooldown = 0.5;
  }

  function updateGoalkeeper(gk, team, safeDt) {
    const goalX = team === 'home' ? -FIELD_W / 2 + 1.4 : FIELD_W / 2 - 1.4;
    const distToGoal = Math.abs(ballMesh.position.x - goalX);
    const threatIncoming = team === 'home' ? ballVel.x < -3 : ballVel.x > 3;
    const targetZ = THREE.MathUtils.clamp(ballMesh.position.z * (distToGoal < 14 ? 0.92 : 0.72), -3.55, 3.55);

    const dx = goalX - gk.group.position.x;
    const dz = targetZ - gk.group.position.z;
    const speed = distToGoal < 18 ? 13.5 : 5.8;

    gk.group.position.x += dx * 6 * safeDt;
    gk.group.position.z += THREE.MathUtils.clamp(dz * speed * safeDt, -0.65, 0.65);
    gk.group.rotation.y = team === 'home' ? Math.PI / 2 : -Math.PI / 2;

    if (threatIncoming && distToGoal < 15 && Math.abs(dz) > 0.35) {
      gk.torso.rotation.z = THREE.MathUtils.clamp(-dz * 0.45, -0.95, 0.95);
      gk.leftArm.rotation.x = -2.2;
      gk.rightArm.rotation.x = -2.2;
      gk.group.position.y = Math.min(0.65, gk.group.position.y + 4 * safeDt);
    } else {
      gk.torso.rotation.z *= 0.8;
      gk.group.position.y = Math.max(0, gk.group.position.y - 5 * safeDt);
      animateBody(gk, Math.abs(dz) * speed, safeDt);
    }

    const dist = Math.hypot(ballMesh.position.x - gk.group.position.x, ballMesh.position.z - gk.group.position.z);
    if (dist < 2.9 && ballMesh.position.y <= 3.0) {
      const clearDir = team === 'home' ? 1 : -1;
      const sideSign = ballMesh.position.z >= gk.group.position.z ? 1 : -1;
      gk.kickTimer = 0.28;
      if (threatIncoming) {
        ballVel.set(clearDir * 14, 4.2, sideSign * 17);
      } else {
        ballVel.set(clearDir * 24, 6.5, (Math.random() - 0.5) * 14);
      }
      gameState.lastTouchTeam = team;
      aiKickCooldown = 0.48;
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

  function getSectorTarget(p, idx, isHome, isAttacking) {
    const dir = isHome ? 1 : -1;
    const bx = ballMesh.position.x;
    const bz = ballMesh.position.z;
    let tx = p.homePos.x;
    let tz = p.homePos.z;

    if (idx >= 1 && idx <= 4) {
      tx = p.homePos.x + bx * 0.22;
      tx = isHome ? Math.min(tx, -2) : Math.max(tx, 2);
      tz = p.homePos.z * 0.85 + bz * 0.28;
    } else if (idx >= 5 && idx <= 7) {
      tx = p.homePos.x + bx * 0.42 + (isAttacking ? dir * 5 : dir * -4);
      tz = p.homePos.z + bz * 0.35;
    } else {
      tx = p.homePos.x + bx * 0.38 + (isAttacking ? dir * 12 : dir * -2);
      tx = isHome ? Math.max(tx, -12) : Math.min(tx, 12);
      tz = p.homePos.z * 1.05 + bz * 0.22;
    }

    return {
      x: THREE.MathUtils.clamp(tx, -FIELD_W / 2 + 4, FIELD_W / 2 - 4),
      z: THREE.MathUtils.clamp(tz, -FIELD_H / 2 + 3, FIELD_H / 2 - 3)
    };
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
    let ctrl = homePlayers[gameState.controlledIndex];

    updateButtonLabels();

    if (chargeMode) {
      chargePower = Math.min(1, chargePower + safeDt * 1.45);
      if (powerBarFill) {
        powerBarFill.style.width = `${Math.round(chargePower * 100)}%`;
        powerBarFill.style.background = chargePower > 0.8 ? '#ef4444' : chargePower > 0.45 ? '#facc15' : '#22c55e';
      }
    }

    if (gameState.phase === 'goal') {
      gameState.setPiece.timer -= safeDt;
      ballVel.multiplyScalar(Math.pow(0.15, safeDt));
      ballMesh.position.addScaledVector(ballVel, safeDt);

      const maxBack = FIELD_W / 2 + 1.9;
      if (ballMesh.position.x > maxBack) { ballMesh.position.x = maxBack; ballVel.x *= -0.25; }
      if (ballMesh.position.x < -maxBack) { ballMesh.position.x = -maxBack; ballVel.x *= -0.25; }
      ballMesh.position.z = THREE.MathUtils.clamp(ballMesh.position.z, -3.3, 3.3);
      ballMesh.position.y = Math.max(BALL_RADIUS, Math.min(2.2, ballMesh.position.y));

      ballMarker.position.set(ballMesh.position.x, 0.12, ballMesh.position.z);
      updateCamera(ctrl);
      if (gameState.setPiece.timer <= 0) {
        applyFormation(gameState.formation);
        resetBallToCenter();
      }
      return;
    }

    if (gameState.phase === 'throw_in' || gameState.phase === 'corner' || gameState.phase === 'goal_kick') {
      ballMarker.position.set(ballMesh.position.x, 0.12, ballMesh.position.z);
      gameState.setPiece.timer -= safeDt;
      if (gameState.setPiece.team === 'away' && gameState.setPiece.timer <= 0) {
        executeSetPiece(true);
      }
      updateCamera(ctrl);
      return;
    }

    if (aiKickCooldown > 0) aiKickCooldown -= safeDt;

    if (ctrl && ctrl.tackleTimer <= 0) {
      const ctrlDist = ctrl.group.position.distanceTo(ballMesh.position);
      if (ctrlDist > 3.5) {
        const nearest = getClosestHomeToBall();
        if (nearest.dist < ctrlDist - 1.8) {
          gameState.controlledIndex = nearest.idx;
          ctrl = homePlayers[nearest.idx];
          refreshPlayerTags();
        }
      }
    }

    // 1. Jogador Controlado (Carrinho, Pressão Automática ou Joystick/Teclado)
    if (ctrl && ctrl.tackleTimer > 0) {
      ctrl.group.position.x = THREE.MathUtils.clamp(ctrl.group.position.x + ctrl.vx * safeDt, -FIELD_W / 2, FIELD_W / 2);
      ctrl.group.position.z = THREE.MathUtils.clamp(ctrl.group.position.z + ctrl.vz * safeDt, -FIELD_H / 2, FIELD_H / 2);
      ctrl.vx *= Math.pow(0.2, safeDt);
      ctrl.vz *= Math.pow(0.2, safeDt);
      animateBody(ctrl, 0, safeDt);
    } else if (ctrl && isPressing && !hasPossession()) {
      const dx = ballMesh.position.x - ctrl.group.position.x;
      const dz = ballMesh.position.z - ctrl.group.position.z;
      const dist = Math.hypot(dx, dz);
      movePlayerToward(ctrl, ballMesh.position.x, ballMesh.position.z, 17.5, safeDt);
      if (dist < 1.8) {
        ballVel.set((dx / (dist || 1)) * 10, 0.4, (dz / (dist || 1)) * 10);
        gameState.lastTouchTeam = 'home';
        aiKickCooldown = 0.35;
      }
    } else {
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

        let speed = 15;
        if (isSprinting && ctrl.stamina > 5) {
          speed = 20.5;
          ctrl.stamina = Math.max(0, ctrl.stamina - 28 * safeDt);
        } else {
          ctrl.stamina = Math.min(100, ctrl.stamina + 14 * safeDt);
        }

        ctrl.vx = mx * speed;
        ctrl.vz = mz * speed;
        ctrl.group.position.x = THREE.MathUtils.clamp(ctrl.group.position.x + ctrl.vx * safeDt, -FIELD_W / 2, FIELD_W / 2);
        ctrl.group.position.z = THREE.MathUtils.clamp(ctrl.group.position.z + ctrl.vz * safeDt, -FIELD_H / 2, FIELD_H / 2);
        ctrl.group.rotation.y = Math.atan2(mx, mz);
        animateBody(ctrl, speed, safeDt);

        if (ctrl.group.position.distanceTo(ballMesh.position) < 1.45 && ballMesh.position.y < 1.0) {
          ballMesh.position.x = ctrl.group.position.x + mx * 0.72;
          ballMesh.position.z = ctrl.group.position.z + mz * 0.72;
          ballVel.set(mx * (speed * 0.68), 0, mz * (speed * 0.68));
          gameState.lastTouchTeam = 'home';
        }
      } else if (ctrl) {
        ctrl.vx = 0;
        ctrl.vz = 0;
        ctrl.stamina = Math.min(100, ctrl.stamina + 20 * safeDt);
        animateBody(ctrl, 0, safeDt);
      }
    }

    if (ctrl && staminaBarFill) {
      staminaBarFill.style.width = `${Math.round(ctrl.stamina)}%`;
      staminaBarFill.style.background = ctrl.stamina < 25 ? '#ef4444' : '#38bdf8';
    }

    // 2. Goleiros
    updateGoalkeeper(homePlayers[0], 'home', safeDt);
    updateGoalkeeper(awayPlayers[0], 'away', safeDt);

    // 3. Time da Casa por setor
    const homeAttacking = hasPossession();
    homePlayers.forEach((hp, idx) => {
      if (idx === 0 || idx === gameState.controlledIndex) return;
      const t = getSectorTarget(hp, idx, true, homeAttacking);
      movePlayerToward(hp, t.x, t.z, homeAttacking ? 9.6 : 8.5, safeDt);
    });

    // 4. IA Adversária por setor
    const awayAttacking = !homeAttacking;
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
        targetX = ballMesh.position.x;
        targetZ = ballMesh.position.z;
        spd = 11.2;
      } else if (idx === coverIdx && !awayAttacking) {
        targetX = ballMesh.position.x + 8.5;
        targetZ = ballMesh.position.z * 0.72;
        spd = 9.4;
      } else {
        const t = getSectorTarget(ap, idx, false, awayAttacking);
        targetX = t.x;
        targetZ = t.z;
        spd = 8.9;
      }

      movePlayerToward(ap, targetX, targetZ, spd, safeDt);

      if (ap.group.position.distanceTo(ballMesh.position) < 1.5 && aiKickCooldown <= 0) {
        const distToHomeGoal = Math.hypot(-FIELD_W / 2 - ap.group.position.x, -ap.group.position.z);
        const pressured = ctrl && ctrl.group.position.distanceTo(ap.group.position) < 7.0;

        if (distToHomeGoal < 28) {
          ap.kickTimer = 0.28;
          const aimZ = (Math.random() - 0.5) * 6.0;
          _kickDir.set(-FIELD_W / 2 - ap.group.position.x, 0.28, aimZ - ap.group.position.z).normalize();
          ballVel.copy(_kickDir).multiplyScalar(30);
          gameState.lastTouchTeam = 'away';
          aiKickCooldown = 0.9;
        } else if (pressured || Math.random() < 0.04) {
          executePassFromPlayer('away', idx, -1, (Math.random() - 0.5) * 0.85, 22, 0.22, true);
        } else {
          ballVel.set(-10.5, 0, (Math.random() - 0.5) * 2.5);
          gameState.lastTouchTeam = 'away';
          aiKickCooldown = 0.35;
        }
      }
    });

    // 5. Física da Bola
    if (!Number.isFinite(ballMesh.position.x) || !Number.isFinite(ballMesh.position.y) || !Number.isFinite(ballMesh.position.z) ||
        !Number.isFinite(ballVel.x) || !Number.isFinite(ballVel.y) || !Number.isFinite(ballVel.z)) {
      resetBallToCenter();
      return;
    }

    if (ballVel.length() > 40) ballVel.setLength(40);
    ballMesh.position.addScaledVector(ballVel, safeDt);
    ballMesh.rotation.x += ballVel.z * safeDt * 2.6;
    ballMesh.rotation.z -= ballVel.x * safeDt * 2.6;

    const onGround = ballMesh.position.y <= BALL_RADIUS + 0.05;
    const friction = Math.pow(onGround ? 0.25 : 0.78, safeDt);
    ballVel.x *= friction;
    ballVel.z *= friction;

    if (ballMesh.position.y > BALL_RADIUS || ballVel.y > 0.05) {
      ballVel.y -= 18.5 * safeDt;
      if (ballMesh.position.y <= BALL_RADIUS && ballVel.y < 0) {
        ballMesh.position.y = BALL_RADIUS;
        ballVel.y = Math.abs(ballVel.y) > 1.8 ? -ballVel.y * 0.56 : 0;
      }
    } else {
      ballMesh.position.y = BALL_RADIUS;
      ballVel.y = 0;
    }

    // 6. Linha de Fundo (Gol / Escanteio / Tiro de Meta)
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

    // 7. Linha Lateral
    if (Math.abs(ballMesh.position.z) > FIELD_H / 2) {
      const tx = THREE.MathUtils.clamp(ballMesh.position.x, -FIELD_W / 2 + 2, FIELD_W / 2 - 2);
      const tz = Math.sign(ballMesh.position.z) * (FIELD_H / 2);
      const throwTeam = gameState.lastTouchTeam === 'home' ? 'away' : 'home';
      startSetPiece('throw_in', throwTeam, tx, tz);
      return;
    }

    ballMarker.position.set(ballMesh.position.x, 0.12, ballMesh.position.z);

    minimapTimer += safeDt;
    if (minimapTimer >= 0.1) {
      minimapTimer = 0;
      drawMinimap();
    }

    updateCamera(ctrl);
  }

  return { update, resetBallToCenter };
}
