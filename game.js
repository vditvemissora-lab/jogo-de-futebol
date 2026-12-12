const PITCH_W = 960;
const PITCH_H = 580;
const MARGIN_X = 56;
const MARGIN_Y = 42;
const FIELD_W = PITCH_W - MARGIN_X * 2;
const FIELD_H = PITCH_H - MARGIN_Y * 2;
const GOAL_H = 112;
const GOAL_DEPTH = 26;
const MATCH_SECONDS = 90;

const state = {
  matchesPlayed: 0,
  handicapLimitMatches: 5,
  teamStrength: 50,
  competitivenessPct: 20,
  rewardPoints: 100,
  currentRoom: null,
  mode: "career",
  running: false,
  paused: false,
  matchTime: 0,
  scoreHome: 0,
  scoreAway: 0,
  opponentStrength: 50,
  opponentName: "RIVAL FC",
  sprintActive: false,
  controlledIndex: 5,
  goalCooldown: 0,
  ball: {
    x: PITCH_W / 2,
    y: PITCH_H / 2,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    owner: null
  },
  homePlayers: [],
  awayPlayers: []
};

let lastMode = "career";
const keysDown = new Set();
const touchDirs = new Set();

function createSquad(team) {
  const roles = [
    { role: "GK", hx: 0.06, hy: 0.50 },
    { role: "DEF", hx: 0.24, hy: 0.24 },
    { role: "DEF", hx: 0.22, hy: 0.76 },
    { role: "MID", hx: 0.43, hy: 0.34 },
    { role: "MID", hx: 0.43, hy: 0.66 },
    { role: "FWD", hx: 0.62, hy: 0.50 },
    { role: "WING", hx: 0.56, hy: 0.22 }
  ];

  return roles.map((r, idx) => {
    const nx = team === "home" ? r.hx : 1 - r.hx;
    return {
      index: idx,
      team,
      role: r.role,
      homeNx: nx,
      homeNy: r.hy,
      x: MARGIN_X + nx * FIELD_W,
      y: MARGIN_Y + r.hy * FIELD_H,
      vx: 0,
      vy: 0,
      stamina: 100,
      cooldown: 0
    };
  });
}

function getMatchBounds() {
  const factor = state.competitivenessPct / 100;
  const minStrength = Math.max(10, Math.round(state.teamStrength * (1 - factor)));
  const maxStrength = Math.min(100, Math.round(state.teamStrength * (1 + factor)));
  return { minStrength, maxStrength };
}

function calculateReward(opponentStrength, resultDiff) {
  const baseReward = 40;
  const diffRatio = (opponentStrength - state.teamStrength) / Math.max(1, state.teamStrength);
  const multiplier = Math.max(0.5, Math.min(1.75, 1 + diffRatio * 1.5));
  const resultFactor = resultDiff > 0 ? 1.15 : resultDiff === 0 ? 0.65 : 0.35;
  return Math.max(10, Math.round(baseReward * multiplier * resultFactor));
}

function isHandicapActive() {
  return state.matchesPlayed < state.handicapLimitMatches;
}

function setCommentary(text) {
  const el = document.getElementById("commentary-banner");
  if (el) el.innerHTML = text;
}

function refreshHUD() {
  const active = isHandicapActive();
  const badge = document.getElementById("handicap-badge");
  const coinsEl = document.getElementById("coins-pill");
  const statsEl = document.getElementById("stats-pill");
  const { minStrength, maxStrength } = getMatchBounds();

  if (active) {
    badge.textContent = `Handicap inicial: ATIVO (${state.matchesPlayed}/${state.handicapLimitMatches})`;
    badge.classList.remove("off");
  } else {
    badge.textContent = "Handicap inicial: DESLIGADO (Simulação pura)";
    badge.classList.add("off");
  }

  coinsEl.textContent = `💰 ${state.rewardPoints} pts`;
  statsEl.textContent = `OVR ${state.teamStrength} • Faixa ±${state.competitivenessPct}% (${minStrength}–${maxStrength})`;

  document.getElementById("home-ovr").textContent = `FORÇA ${state.teamStrength}`;
  document.getElementById("away-ovr").textContent = state.running || state.matchTime > 0
    ? `FORÇA ${state.opponentStrength}`
    : "FORÇA --";
  document.getElementById("away-name").textContent = state.opponentName;
  document.getElementById("score-home").textContent = String(state.scoreHome);
  document.getElementById("score-away").textContent = String(state.scoreAway);

  const gameMinute = Math.min(90, Math.floor((state.matchTime / MATCH_SECONDS) * 90));
  document.getElementById("match-clock").textContent = `${String(gameMinute).padStart(2, "0")}'`;
  document.getElementById("match-mode-label").textContent =
    state.mode === "friend" && state.currentRoom
      ? `SALA ${state.currentRoom}`
      : state.mode.toUpperCase();

  document.querySelectorAll(".range-btn").forEach((btn) => {
    btn.classList.toggle("active", Number(btn.dataset.range) === state.competitivenessPct);
  });
}

function setCompetitiveness(pct) {
  state.competitivenessPct = pct;
  const hint = document.getElementById("range-hint");
  if (pct === 10) {
    hint.textContent = "Faixa ±10%: confrontos mais equilibrados; recompensa ajustada à força do rival.";
  } else if (pct === 20) {
    hint.textContent = "Faixa ±20% (padrão): rival mais forte paga mais; rival mais fraco paga menos.";
  } else {
    hint.textContent = "Faixa ±30%: maior variação de elenco permitida com bônus maior contra rivais fortes.";
  }
  refreshHUD();
}

function toggleDrawer(forceState) {
  const drawer = document.getElementById("menu-drawer");
  if (!drawer) return;
  if (typeof forceState === "boolean") {
    drawer.classList.toggle("hidden", !forceState);
  } else {
    drawer.classList.toggle("hidden");
  }
}

function hideOverlay() {
  document.getElementById("match-overlay").classList.add("hidden");
}

function startFromDrawer(mode) {
  toggleDrawer(false);
  startMatch(mode);
}

function createFriendRoom() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  state.currentRoom = code;
  state.mode = "friend";
  document.getElementById("friend-room-status").textContent = `Sala criada: ${code}. Pronto para iniciar.`;
  refreshHUD();
}

function joinFriendRoom() {
  const input = document.getElementById("friend-code-input");
  const code = (input.value || "").trim().toUpperCase();
  const statusEl = document.getElementById("friend-room-status");
  if (code.length < 4) {
    statusEl.textContent = "Digite um código válido (mínimo 4 caracteres).";
    return;
  }
  state.currentRoom = code;
  state.mode = "friend";
  statusEl.textContent = `Conectado à sala ${code}.`;
  refreshHUD();
}

const RIVAL_NAMES = [
  "ATLÉTICO NORTE",
  "REAL SERRA FC",
  "SPORT VALE",
  "UNIÃO SUL",
  "ESTRELA DO CAMPO",
  "NACIONAL LESTE"
];

function resetPositions(kickoffTeam = "home") {
  state.homePlayers = createSquad("home");
  state.awayPlayers = createSquad("away");
  state.controlledIndex = kickoffTeam === "home" ? 5 : 3;
  state.ball.x = PITCH_W / 2;
  state.ball.y = PITCH_H / 2;
  state.ball.z = 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.owner = { team: kickoffTeam, index: state.controlledIndex };
}

function startMatch(mode = "career") {
  lastMode = mode;
  state.mode = mode;
  hideOverlay();

  const { minStrength, maxStrength } = getMatchBounds();
  state.opponentStrength = Math.floor(Math.random() * (maxStrength - minStrength + 1)) + minStrength;
  state.opponentName = RIVAL_NAMES[Math.floor(Math.random() * RIVAL_NAMES.length)];

  state.matchTime = 0;
  state.scoreHome = 0;
  state.scoreAway = 0;
  state.paused = false;
  state.running = true;
  state.goalCooldown = 0;

  resetPositions("home");
  refreshHUD();

  const handicapNote = isHandicapActive()
    ? `Handicap inicial ativo (${state.matchesPlayed + 1}/${state.handicapLimitMatches})`
    : "Simulação pura ativa";
  setCommentary(`Apito inicial! ${state.opponentName} (Força ${state.opponentStrength}) — ${handicapNote}.`);
}

function togglePause() {
  if (!state.running) return;
  state.paused = !state.paused;
  document.getElementById("btn-pause-match").textContent = state.paused ? "▶ Continuar" : "⏸ Pausar";
  setCommentary(state.paused ? "Partida pausada." : "Bola em jogo!");
}

function setSprint(active) {
  state.sprintActive = active;
}

function getMoveVector() {
  let dx = 0;
  let dy = 0;
  if (keysDown.has("ArrowUp") || keysDown.has("KeyW") || touchDirs.has("up")) dy -= 1;
  if (keysDown.has("ArrowDown") || keysDown.has("KeyS") || touchDirs.has("down")) dy += 1;
  if (keysDown.has("ArrowLeft") || keysDown.has("KeyA") || touchDirs.has("left")) dx -= 1;
  if (keysDown.has("ArrowRight") || keysDown.has("KeyD") || touchDirs.has("right")) dx += 1;
  const len = Math.hypot(dx, dy);
  if (len > 0) {
    dx /= len;
    dy /= len;
  }
  return { dx, dy };
}

function triggerPass() {
  if (!state.running || state.paused) return;
  const owner = state.ball.owner;

  if (!owner || owner.team !== "home") {
    let bestIdx = 1;
    let bestDist = Infinity;
    state.homePlayers.forEach((p, idx) => {
      if (idx === 0) return;
      const d = Math.hypot(p.x - state.ball.x, p.y - state.ball.y);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = idx;
      }
    });
    state.controlledIndex = bestIdx;
    setCommentary("Trocou o jogador controlado.");
    return;
  }

  const passer = state.homePlayers[owner.index];
  if (!passer || passer.cooldown > 0) return;

  let target = null;
  let bestScore = -Infinity;
  state.homePlayers.forEach((mate, idx) => {
    if (idx === passer.index || idx === 0) return;
    const dist = Math.hypot(mate.x - passer.x, mate.y - passer.y);
    const forwardBonus = (mate.x - passer.x) * 0.45;
    const score = forwardBonus - dist * 0.25;
    if (score > bestScore && dist > 30) {
      bestScore = score;
      target = mate;
    }
  });

  if (!target) target = state.homePlayers[Math.min(6, passer.index + 1)];

  const angle = Math.atan2(target.y - passer.y, target.x - passer.x);
  const speed = 460;
  state.ball.owner = null;
  state.ball.vx = Math.cos(angle) * speed;
  state.ball.vy = Math.sin(angle) * speed;
  passer.cooldown = 0.28;
  state.controlledIndex = target.index;
  setCommentary("Passe acionado!");
}

function triggerShoot() {
  if (!state.running || state.paused) return;
  const owner = state.ball.owner;
  if (!owner || owner.team !== "home") return;

  const shooter = state.homePlayers[owner.index];
  if (!shooter || shooter.cooldown > 0) return;

  const goalX = MARGIN_X + FIELD_W;
  const { dy } = getMoveVector();
  const targetY = PITCH_H / 2 + dy * (GOAL_H * 0.36);
  const angle = Math.atan2(targetY - shooter.y, goalX - shooter.x);

  const powerBoost = state.sprintActive ? 1.12 : 1.0;
  const speed = 640 * powerBoost;

  state.ball.owner = null;
  state.ball.vx = Math.cos(angle) * speed;
  state.ball.vy = Math.sin(angle) * speed;
  state.ball.vz = 135;
  shooter.cooldown = 0.35;
  setCommentary("Chute em direção ao gol!");
}

function getEffectiveTeamPower(team) {
  const base = team === "home" ? state.teamStrength : state.opponentStrength;
  if (team === "home" && isHandicapActive()) {
    return Math.min(100, base + 6);
  }
  return base;
}

function finishMatch() {
  state.running = false;
  state.matchesPlayed += 1;

  const diff = state.scoreHome - state.scoreAway;
  const earned = calculateReward(state.opponentStrength, diff);
  state.rewardPoints += earned;

  if (diff > 0) {
    state.teamStrength = Math.min(100, state.teamStrength + 2);
  } else if (diff === 0) {
    state.teamStrength = Math.min(100, state.teamStrength + 1);
  }

  refreshHUD();

  const handicapJustEnded = state.matchesPlayed === state.handicapLimitMatches;
  const outcomeLabel = diff > 0 ? "Vitória!" : diff === 0 ? "Empate!" : "Derrota!";

  document.getElementById("overlay-title").textContent =
    `${outcomeLabel} ${state.scoreHome} x ${state.scoreAway}`;
  document.getElementById("overlay-summary").innerHTML =
    `Rival: <strong>${state.opponentName}</strong> (Força ${state.opponentStrength}) • ` +
    `Recompensa: <strong>+${earned} pts</strong> • Nova força: <strong>${state.teamStrength}</strong>.<br/>` +
    (handicapJustEnded
      ? "<strong>Fase inicial concluída:</strong> handicap desligado a partir da próxima partida!"
      : isHandicapActive()
        ? `Handicap inicial ativo (${state.matchesPlayed}/${state.handicapLimitMatches} partidas).`
        : "Simulação pura sem handicap.");

  document.getElementById("match-overlay").classList.remove("hidden");
  setCommentary(`Fim de jogo: ${state.scoreHome} x ${state.scoreAway} (+${earned} pts).`);
}

function handleGoal(scoringTeam) {
  if (state.goalCooldown > 0) return;
  state.goalCooldown = 1.6;

  if (scoringTeam === "home") {
    state.scoreHome += 1;
    setCommentary(`⚽ GOOOL DO SEU TIME! ${state.scoreHome} x ${state.scoreAway}`);
  } else {
    state.scoreAway += 1;
    setCommentary(`Gol de ${state.opponentName}. ${state.scoreHome} x ${state.scoreAway}`);
  }
  refreshHUD();
  resetPositions(scoringTeam === "home" ? "away" : "home");
}

function updateSimulation(dt) {
  if (!state.running || state.paused) return;

  state.matchTime += dt;
  if (Math.floor(state.matchTime * 2) !== Math.floor((state.matchTime - dt) * 2)) {
    refreshHUD();
  }

  if (state.goalCooldown > 0) {
    state.goalCooldown = Math.max(0, state.goalCooldown - dt);
  }

  if (state.matchTime >= MATCH_SECONDS) {
    finishMatch();
    return;
  }

  const homePow = getEffectiveTeamPower("home");
  const awayPow = getEffectiveTeamPower("away");
  const homeSpeedScale = 0.82 + (homePow / 100) * 0.34;
  const awaySpeedScale = 0.82 + (awayPow / 100) * 0.34;

  const { dx, dy } = getMoveVector();
  const sprintMult = state.sprintActive && state.homePlayers[state.controlledIndex]?.stamina > 5 ? 1.32 : 1.0;

  state.homePlayers.forEach((p, idx) => {
    if (p.cooldown > 0) p.cooldown = Math.max(0, p.cooldown - dt);

    let tx = MARGIN_X + p.homeNx * FIELD_W + (state.ball.x - PITCH_W / 2) * 0.35;
    let ty = MARGIN_Y + p.homeNy * FIELD_H + (state.ball.y - PITCH_H / 2) * 0.35;

    if (p.role === "GK") {
      tx = MARGIN_X + 18;
      ty = Math.max(PITCH_H / 2 - GOAL_H * 0.45, Math.min(PITCH_H / 2 + GOAL_H * 0.45, state.ball.y));
    }

    const isControlled = idx === state.controlledIndex;
    if (isControlled && (dx !== 0 || dy !== 0)) {
      const spd = 215 * homeSpeedScale * sprintMult;
      p.vx = dx * spd;
      p.vy = dy * spd;
      if (sprintMult > 1) p.stamina = Math.max(0, p.stamina - 28 * dt);
    } else {
      if (!isControlled && state.ball.owner?.team !== "home" && idx === 3) {
        tx = state.ball.x;
        ty = state.ball.y;
      }
      const toX = tx - p.x;
      const toY = ty - p.y;
      const dist = Math.hypot(toX, toY);
      const spd = 165 * homeSpeedScale;
      if (dist > 6) {
        p.vx = (toX / dist) * Math.min(spd, dist * 4);
        p.vy = (toY / dist) * Math.min(spd, dist * 4);
      } else {
        p.vx *= 0.75;
        p.vy *= 0.75;
      }
    }

    if (!state.sprintActive || (dx === 0 && dy === 0)) {
      p.stamina = Math.min(100, p.stamina + 14 * dt);
    }

    p.x = Math.max(MARGIN_X - 8, Math.min(MARGIN_X + FIELD_W + 8, p.x + p.vx * dt));
    p.y = Math.max(MARGIN_Y, Math.min(MARGIN_Y + FIELD_H, p.y + p.vy * dt));
  });

  let closestAwayIdx = 5;
  let closestAwayDist = Infinity;
  state.awayPlayers.forEach((p, idx) => {
    if (idx === 0) return;
    const d = Math.hypot(p.x - state.ball.x, p.y - state.ball.y);
    if (d < closestAwayDist) {
      closestAwayDist = d;
      closestAwayIdx = idx;
    }
  });

  state.awayPlayers.forEach((p, idx) => {
    if (p.cooldown > 0) p.cooldown = Math.max(0, p.cooldown - dt);

    let tx = MARGIN_X + p.homeNx * FIELD_W + (state.ball.x - PITCH_W / 2) * 0.35;
    let ty = MARGIN_Y + p.homeNy * FIELD_H + (state.ball.y - PITCH_H / 2) * 0.35;

    if (p.role === "GK") {
      tx = MARGIN_X + FIELD_W - 18;
      ty = Math.max(PITCH_H / 2 - GOAL_H * 0.45, Math.min(PITCH_H / 2 + GOAL_H * 0.45, state.ball.y));
    } else if (idx === closestAwayIdx || (state.ball.owner?.team === "away" && state.ball.owner.index === idx)) {
      tx = state.ball.x;
      ty = state.ball.y;
    }

    const toX = tx - p.x;
    const toY = ty - p.y;
    const dist = Math.hypot(toX, toY);
    const spd = 175 * awaySpeedScale;
    if (dist > 6) {
      p.vx = (toX / dist) * Math.min(spd, dist * 4);
      p.vy = (toY / dist) * Math.min(spd, dist * 4);
    } else {
      p.vx *= 0.75;
      p.vy *= 0.75;
    }

    p.x = Math.max(MARGIN_X - 8, Math.min(MARGIN_X + FIELD_W + 8, p.x + p.vx * dt));
    p.y = Math.max(MARGIN_Y, Math.min(MARGIN_Y + FIELD_H, p.y + p.vy * dt));

    if (state.ball.owner?.team === "away" && state.ball.owner.index === idx && p.cooldown <= 0) {
      const distToGoal = Math.hypot(MARGIN_X - p.x, PITCH_H / 2 - p.y);
      if (distToGoal < 250 && Math.random() < 0.035 * awaySpeedScale) {
        const aimY = PITCH_H / 2 + (Math.random() - 0.5) * (GOAL_H * 0.75);
        const ang = Math.atan2(aimY - p.y, MARGIN_X - p.x);
        state.ball.owner = null;
        state.ball.vx = Math.cos(ang) * (540 * awaySpeedScale);
        state.ball.vy = Math.sin(ang) * (540 * awaySpeedScale);
        p.cooldown = 0.55;
      } else if (Math.random() < 0.018) {
        const mate = state.awayPlayers[Math.max(1, (idx + 1) % state.awayPlayers.length)];
        const ang = Math.atan2(mate.y - p.y, mate.x - p.x);
        state.ball.owner = null;
        state.ball.vx = Math.cos(ang) * 420;
        state.ball.vy = Math.sin(ang) * 420;
        p.cooldown = 0.4;
      }
    }
  });

  if (state.ball.owner) {
    const carrier = state.ball.owner.team === "home"
      ? state.homePlayers[state.ball.owner.index]
      : state.awayPlayers[state.ball.owner.index];
    if (carrier) {
      const dirX = carrier.vx >= 0 ? 1 : -1;
      state.ball.x = carrier.x + dirX * 11;
      state.ball.y = carrier.y + 4;
      state.ball.z = 0;
      state.ball.vx = carrier.vx;
      state.ball.vy = carrier.vy;
    }
  } else {
    state.ball.x += state.ball.vx * dt;
    state.ball.y += state.ball.vy * dt;
    state.ball.vx *= Math.pow(0.28, dt);
    state.ball.vy *= Math.pow(0.28, dt);

    if (state.ball.z > 0 || state.ball.vz > 0) {
      state.ball.z = Math.max(0, state.ball.z + state.ball.vz * dt);
      state.ball.vz -= 420 * dt;
      if (state.ball.z === 0) state.ball.vz = 0;
    }

    const inGoalY = Math.abs(state.ball.y - PITCH_H / 2) <= GOAL_H / 2;
    if (state.ball.x >= MARGIN_X + FIELD_W && inGoalY && state.ball.z < 36) {
      handleGoal("home");
      return;
    }
    if (state.ball.x <= MARGIN_X && inGoalY && state.ball.z < 36) {
      handleGoal("away");
      return;
    }

    if (state.ball.y < MARGIN_Y) {
      state.ball.y = MARGIN_Y;
      state.ball.vy = Math.abs(state.ball.vy) * 0.72;
    } else if (state.ball.y > MARGIN_Y + FIELD_H) {
      state.ball.y = MARGIN_Y + FIELD_H;
      state.ball.vy = -Math.abs(state.ball.vy) * 0.72;
    }

    if (state.ball.x < MARGIN_X) {
      state.ball.x = MARGIN_X + 6;
      state.ball.vx = Math.abs(state.ball.vx) * 0.55;
    } else if (state.ball.x > MARGIN_X + FIELD_W) {
      state.ball.x = MARGIN_X + FIELD_W - 6;
      state.ball.vx = -Math.abs(state.ball.vx) * 0.55;
    }

    const checkPickup = (teamList, teamKey) => {
      for (let i = 0; i < teamList.length; i++) {
        const p = teamList[i];
        if (p.cooldown > 0) continue;
        const d = Math.hypot(p.x - state.ball.x, p.y - state.ball.y);
        if (d < 16 && state.ball.z < 24) {
          state.ball.owner = { team: teamKey, index: i };
          if (teamKey === "home" && i !== 0) {
            state.controlledIndex = i;
          }
          return true;
        }
      }
      return false;
    };

    if (!checkPickup(state.homePlayers, "home")) {
      checkPickup(state.awayPlayers, "away");
    }
  }
}

function drawPitch(ctx) {
  const stripeCount = 10;
  const stripeW = FIELD_W / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? "#157a3c" : "#126b34";
    ctx.fillRect(MARGIN_X + i * stripeW, MARGIN_Y, stripeW, FIELD_H);
  }

  ctx.strokeStyle = "rgba(255, 255, 255, 0.78)";
  ctx.lineWidth = 2.5;
  ctx.strokeRect(MARGIN_X, MARGIN_Y, FIELD_W, FIELD_H);

  ctx.beginPath();
  ctx.moveTo(PITCH_W / 2, MARGIN_Y);
  ctx.lineTo(PITCH_W / 2, MARGIN_Y + FIELD_H);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(PITCH_W / 2, PITCH_H / 2, 68, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(PITCH_W / 2, PITCH_H / 2, 4, 0, Math.PI * 2);
  ctx.fillStyle = "#fff";
  ctx.fill();

  const penW = 115;
  const penH = 240;
  ctx.strokeRect(MARGIN_X, PITCH_H / 2 - penH / 2, penW, penH);
  ctx.strokeRect(MARGIN_X + FIELD_W - penW, PITCH_H / 2 - penH / 2, penW, penH);

  ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
  ctx.fillRect(MARGIN_X - GOAL_DEPTH, PITCH_H / 2 - GOAL_H / 2, GOAL_DEPTH, GOAL_H);
  ctx.strokeRect(MARGIN_X - GOAL_DEPTH, PITCH_H / 2 - GOAL_H / 2, GOAL_DEPTH, GOAL_H);

  ctx.fillRect(MARGIN_X + FIELD_W, PITCH_H / 2 - GOAL_H / 2, GOAL_DEPTH, GOAL_H);
  ctx.strokeRect(MARGIN_X + FIELD_W, PITCH_H / 2 - GOAL_H / 2, GOAL_DEPTH, GOAL_H);
}

function drawPlayers(ctx) {
  const drawTeam = (list, isHome) => {
    list.forEach((p, idx) => {
      ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 9, 11, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      if (isHome && idx === state.controlledIndex) {
        ctx.strokeStyle = "#fde047";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 15, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = p.role === "GK"
        ? (isHome ? "#f59e0b" : "#a855f7")
        : (isHome ? "#2563eb" : "#dc2626");
      ctx.beginPath();
      ctx.arc(p.x, p.y, 10.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.6;
      ctx.stroke();
    });
  };

  drawTeam(state.homePlayers, true);
  drawTeam(state.awayPlayers, false);
}

function drawBall(ctx) {
  const bx = state.ball.x;
  const by = state.ball.y - state.ball.z * 0.45;
  const r = 6.2 + state.ball.z * 0.03;

  ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
  ctx.beginPath();
  ctx.ellipse(state.ball.x, state.ball.y + 4, 6, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(bx, by, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function renderFrame() {
  const canvas = document.getElementById("pitch-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, PITCH_W, PITCH_H);
  drawPitch(ctx);
  drawPlayers(ctx);
  drawBall(ctx);
}

let lastTimestamp = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  updateSimulation(dt);
  renderFrame();
  requestAnimationFrame(loop);
}

window.addEventListener("keydown", (e) => {
  keysDown.add(e.code);
  if (["KeyZ", "KeyJ"].includes(e.code)) triggerPass();
  if (["KeyX", "KeyK"].includes(e.code)) triggerShoot();
  if (["ShiftLeft", "ShiftRight", "KeyL"].includes(e.code)) setSprint(true);
});

window.addEventListener("keyup", (e) => {
  keysDown.delete(e.code);
  if (["ShiftLeft", "ShiftRight", "KeyL"].includes(e.code)) setSprint(false);
});

document.querySelectorAll(".pad-btn").forEach((btn) => {
  const dir = btn.dataset.dir;
  const press = (ev) => {
    ev.preventDefault();
    touchDirs.add(dir);
    btn.classList.add("pressed");
  };
  const release = (ev) => {
    ev.preventDefault();
    touchDirs.delete(dir);
    btn.classList.remove("pressed");
  };
  btn.addEventListener("mousedown", press);
  btn.addEventListener("mouseup", release);
  btn.addEventListener("mouseleave", release);
  btn.addEventListener("touchstart", press, { passive: false });
  btn.addEventListener("touchend", release, { passive: false });
  btn.addEventListener("touchcancel", release, { passive: false });
});

let deferredPrompt = null;
const installBtn = document.getElementById("install-btn");
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  installBtn.style.display = "inline-block";
});

installBtn.addEventListener("click", async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  installBtn.style.display = "none";
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

resetPositions("home");
refreshHUD();
requestAnimationFrame(loop);