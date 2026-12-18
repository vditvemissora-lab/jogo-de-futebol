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
    chargeMode = mode;
    chargePower = 0.22;
    if (powerBarWrap) powerBarWrap.style.display = 'block';
  }

  function releaseCharge() {
    if (!chargeMode) return;
    const mode = chargeMode;
    const powerRatio = Math.min(1, Math.max(0.22, chargePower));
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
      if (dist < 2.2 || dist > 62) return;

      const dot = (dx * aimX + dz * aimZ) / dist;
      const forwardBonus = preferForward ? (dx * dirSign > 0 ? 12 : -8) : 0;
      const score = dot * 28 - dist * 0.25 + forwardBonus;
      if (score > bestScore) {
        bestScore = score;
        bestMate = { mate, idx };
      }
    });
    return bestMate;
  }

  function executePassFromPlayer(team, passerIdx, aimX, aimZ, power = 24, liftY = 0.16, preferForward = false) {
    const list = team === 'home' ? homePlayers : awayPlayers;
    const passer = list[passerIdx];
    if (!passer) return;

    const targetInfo = findBestTeammate(list, passerIdx, aimX, aimZ, preferForward);
    if (targetInfo) {
      const target = targetInfo.mate;
      const leadX = target.group.position.x + (target.vx || 0) * 0.2;
      const leadZ = target.group.position.z + (target.vz || 0) * 0.2;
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

  function getBestKicker() {
    const nearest = getClosestHomeToBall();
    const ctrl = homePlayers[gameState.controlledIndex];
    if (!ctrl || ctrl.group.position.distanceTo(ballMesh.position) > 3.2) {
      gameState.controlledIndex = nearest.idx;
      refreshPlayerTags();
      return homePlayers[nearest.idx];
    }
    return ctrl;
  }

  function triggerPass(powerRatio = 0.5) {
    if (!gameState.isPlaying) return;
    const ctrl = getBestKicker();
    if (!ctrl) return;

    const aimX = Math.sin(ctrl.group.rotation.y);
    const aimZ = Math.cos(ctrl.group.rotation.y);
    const power = 18 + powerRatio * 20;
    const liftY = powerRatio > 0.55 ? 0.24 : 0.1;
    executePassFromPlayer('home', gameState.controlledIndex, aimX, aimZ, power, liftY, false);
  }

  function triggerHighKick(powerRatio = 0.6) {
    if (!gameState.isPlaying) return;
    const ctrl = getBestKicker();
    if (!ctrl) return;

    ctrl.kickTimer = 0.3;
    const aimX = Math.sin(ctrl.group.rotation.y);
    const aimZ = Math.cos(ctrl.group.rotation.y);
    const power = 20 + powerRatio * 18;
    const liftY = 0.62 + powerRatio * 0.42;
    executePassFromPlayer('home', gameState.controlledIndex, aimX, aimZ, power, liftY, true);
  }

  function triggerShoot(powerRatio = 0.65) {
    if (!gameState.isPlaying) return;
    const ctrl = getBestKicker();
    if (!ctrl) return;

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

    if (dist < 4.5) {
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

    if (threatIncoming && distToGoal 
