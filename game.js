// Campo Realista 3D Ultra Engine (Three.js PBR + Presets Gráficos + Física de Bola + Câmeras + Multiespectral)
const FIELD_LEN = 105; // metros reais FIFA (eixo X: -52.5 a +52.5)
const FIELD_WID = 68;  // metros reais FIFA (eixo Z: -34 a +34)
const HALF_LEN = FIELD_LEN / 2;
const HALF_WID = FIELD_WID / 2;
const GOAL_W = 7.32;
const GOAL_H = 2.44;
const GOAL_D = 2.2;
const MATCH_SECONDS = 90;

const CAMERAS = [
  { id: "broadcast", label: "🎥 Câm: Broadcast TV" },
  { id: "dynamic",   label: "🎥 Câm: Dinâmica Pro" },
  { id: "tactical",  label: "🎥 Câm: Aérea Tática" },
  { id: "third",     label: "🎥 Câm: 3ª Pessoa" }
];

const SPECTRUMS = [
  { id: "rgb",           label: "🌈 RGB Padrão",         css: "" },
  { id: "biomech",       label: "🦴 Biomecânica / Rig",  css: "" },
  { id: "multispectral", label: "🛰️ Multiespectral",     css: "spec-multispectral" },
  { id: "thermal",       label: "🌡️ Termográfica",       css: "spec-thermal" },
  { id: "night",         label: "🌙 Visão Noturna",      css: "spec-night" }
];

const GFX_PRESETS = {
  ultra: {
    id: "ultra",
    label: "⚡ Gráficos: Ultra",
    pixelRatioCap: 2,
    shadowMapSize: 2048,
    shadowsEnabled: true,
    desc: "Ultra ativa sombras de alta resolução, iluminação PBR completa e antialiasing."
  },
  balanced: {
    id: "balanced",
    label: "⚡ Gráficos: Equilibrado",
    pixelRatioCap: 1.5,
    shadowMapSize: 1024,
    shadowsEnabled: true,
    desc: "Equilibrado mantém sombras suaves e ótima nitidez com menor uso de GPU."
  },
  performance: {
    id: "performance",
    label: "⚡ Gráficos: Alto FPS",
    pixelRatioCap: 1,
    shadowMapSize: 512,
    shadowsEnabled: false,
    desc: "Alto FPS desativa sombras pesadas e reduz escala de pixel para máxima fluidez."
  }
};

const GFX_ORDER = ["ultra", "balanced", "performance"];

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
  replayMode: false,
  matchTime: 0,
  scoreHome: 0,
  scoreAway: 0,
  opponentStrength: 50,
  opponentName: "RIVAL FC",
  sprintActive: false,
  controlledIndex: 9,
  goalCooldown: 0,
  camIndex: 0,
  spectrumIndex: 0,
  gfxPreset: "ultra",
  shotCharging: false,
  shotChargeStart: 0,
  ball: {
    x: 0, y: 0.24, z: 0,
    vx: 0, vy: 0, vz: 0,
    spinY: 0,
    owner: null
  },
  homePlayers: [],
  awayPlayers: []
};

let lastMode = "career";
const keysDown = new Set();
const touchDirs = new Set();
const replayBuffer = [];

// ---------- THREE.JS SCENE SETUP ----------
let scene, camera, renderer, sunLight, ballMesh, ballShadowMesh, cursorRing, pitchMesh;
const playerMeshes = { home: [], away: [] };

function check3DAvailability() {
  const container = document.getElementById("webgl-container");
  if (!container) return false;
  if (typeof THREE === "undefined") {
    container.innerHTML =
      '<div style="height:100%;display:flex;align-items:center;justify-content:center;padding:16px;text-align:center;color:#e2e8f0;font-size:13px;">' +
      "Motor 3D (Three.js) não carregou nesta sessão. Verifique a internet e recarregue com Ctrl + Shift + R." +
      "</div>";
    return false;
  }
  return true;
}

function createStripeTexture(primaryHex, stripeHex) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = stripeHex;
  for (let i = 0; i < 8; i++) {
    ctx.fillRect(i * 32, 0, 16, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPitchTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 680;
  const ctx = canvas.getContext("2d");

  const stripes = 14;
  const sw = canvas.width / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? "#187a3d" : "#146933";
    ctx.fillRect(i * sw, 0, sw, canvas.height);
  }

  for (let i = 0; i < 6500; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.04)";
    ctx.fillRect(Math.random() * canvas.width, Math.random() * canvas.height, 2, 2);
  }

  ctx.strokeStyle = "rgba(255,255,255,0.92)";
  ctx.lineWidth = 4;
  const padX = 36;
  const padY = 28;
  const fw = canvas.width - padX * 2;
  const fh = canvas.height - padY * 2;

  ctx.strokeRect(padX, padY, fw, fh);

  ctx.beginPath();
  ctx.moveTo(canvas.width / 2, padY);
  ctx.lineTo(canvas.width / 2, padY + fh);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(canvas.width / 2, canvas.height / 2, 82, 0, Math.PI * 2);
  ctx.stroke();

  const penW = 145;
  const penH = 340;
  ctx.strokeRect(padX, canvas.height / 2 - penH / 2, penW, penH);
  ctx.strokeRect(padX + fw - penW, canvas.height / 2 - penH / 2, penW, penH);

  const sixW = 50;
  const sixH = 160;
  ctx.strokeRect(padX, canvas.height / 2 - sixH / 2, sixW, sixH);
  ctx.strokeRect(padX + fw - sixW, canvas.height / 2 - sixH / 2, sixW, sixH);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildHumanPlayerMesh(isHome, isGK) {
  const group = new THREE.Group();

  const jerseyTex = isGK
    ? createStripeTexture(isHome ? "#10b981" : "#9333ea", "#0f172a")
    : isHome
      ? createStripeTexture("#f59e0b", "#111827")
      : createStripeTexture("#1d4ed8", "#ffffff");

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd99b72, roughness: 0.52, metalness: 0.04 });
  const jerseyMat = new THREE.MeshStandardMaterial({ map: jerseyTex, roughness: 0.62, metalness: 0.05 });
  const shortMat = new THREE.MeshStandardMaterial({ color: isGK ? 0x111827 : (isHome ? 0xf59e0b : 0x0f172a), roughness: 0.68 });
  const sockMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72 });
  const bootMat = new THREE.MeshStandardMaterial({ color: isHome ? 0xef4444 : 0x38bdf8, roughness: 0.35, metalness: 0.15 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.82 });

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.44, 6, 12), jerseyMat);
  torso.position.y = 1.18;
  torso.castShadow = true;
  group.add(torso);

  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.24, 12), shortMat);
  pelvis.position.y = 0.86;
  pelvis.castShadow = true;
  group.add(pelvis);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 14), skinMat);
  head.position.y = 1.62;
  head.castShadow = true;
  group.add(head);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  hair.position.y = 1.64;
  group.add(hair);

  const makeArm = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(0, 1.38, side * 0.29);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.42, 4, 8), skinMat);
    arm.position.y = -0.22;
    arm.castShadow = true;
    pivot.add(arm);
    group.add(pivot);
    return pivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  const makeLeg = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(0, 0.78, side * 0.12);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.30, 4, 8), shortMat);
    thigh.position.y = -0.17;
    thigh.castShadow = true;
    pivot.add(thigh);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.32, 4, 8), sockMat);
    shin.position.y = -0.48;
    shin.castShadow = true;
    pivot.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.11), bootMat);
    boot.position.set(0.04, -0.69, 0);
    boot.castShadow = true;
    pivot.add(boot);

    group.add(pivot);
    return pivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  const rigGroup = new THREE.Group();
  const ringGeo = new THREE.TorusGeometry(0.36, 0.008, 6, 28);
  const r1 = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  r1.position.y = 1.15;
  const r2 = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  r2.position.y = 1.15;
  r2.rotation.y = Math.PI / 2;
  const r3 = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
  r3.position.y = 1.05;
  r3.rotation.x = Math.PI / 2;
  rigGroup.add(r1, r2, r3);
  rigGroup.visible = false;
  group.add(rigGroup);

  group.userData = { leftArm, rightArm, leftLeg, rightLeg, rigGroup };
  return group;
}

function applyGraphicsPreset() {
  const preset = GFX_PRESETS[state.gfxPreset] || GFX_PRESETS.ultra;
  const container = document.getElementById("webgl-container");
  const btnGfx = document.getElementById("btn-gfx");
  const hintGfx = document.getElementById("gfx-hint");

  if (btnGfx) btnGfx.textContent = preset.label;
  if (hintGfx) hintGfx.textContent = preset.desc;

  document.querySelectorAll(".gfx-opt").forEach((b) => {
    b.classList.toggle("active", b.dataset.gfx === preset.id);
  });

  if (renderer && container) {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap));
    renderer.setSize(container.clientWidth, Math.max(1, container.clientHeight));
    renderer.shadowMap.enabled = preset.shadowsEnabled;
    if (sunLight) {
      sunLight.castShadow = preset.shadowsEnabled;
      sunLight.shadow.mapSize.width = preset.shadowMapSize;
      sunLight.shadow.mapSize.height = preset.shadowMapSize;
      if (sunLight.shadow.map) {
        sunLight.shadow.map.dispose();
        sunLight.shadow.map = null;
      }
    }
  }
  if (pitchMesh) pitchMesh.receiveShadow = preset.shadowsEnabled;
}

function setGraphicsPreset(presetId) {
  if (!GFX_PRESETS[presetId]) return;
  state.gfxPreset = presetId;
  applyGraphicsPreset();
  setCommentary(`Qualidade gráfica ajustada para <strong>${GFX_PRESETS[presetId].label}</strong>.`);
}

function cycleGraphicsPreset() {
  const idx = GFX_ORDER.indexOf(state.gfxPreset);
  const next = GFX_ORDER[(idx + 1) % GFX_ORDER.length];
  setGraphicsPreset(next);
}

function init3DScene() {
  if (!check3DAvailability()) {
    setCommentary("Aviso: motor 3D indisponível nesta sessão; verifique a conexão e recarregue.");
    return;
  }
  const container = document.getElementById("webgl-container");

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x091622);
  scene.fog = new THREE.FogExp2(0x091622, 0.004);

  camera = new THREE.PerspectiveCamera(44, container.clientWidth / Math.max(1, container.clientHeight), 0.5, 450);
  camera.position.set(0, 38, 52);

  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.innerHTML = "";
  container.appendChild(renderer.domElement);

  const hemi = new THREE.HemisphereLight(0xdbeafe, 0x14532d, 0.9);
  scene.add(hemi);

  sunLight = new THREE.DirectionalLight(0xffffff, 1.35);
  sunLight.position.set(35, 65, 40);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 180;
  const d = 62;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  scene.add(sunLight);

  const pitchMat = new THREE.MeshStandardMaterial({ map: createPitchTexture(), roughness: 0.86, metalness: 0.02 });
  pitchMesh = new THREE.Mesh(new THREE.PlaneGeometry(FIELD_LEN + 10, FIELD_WID + 10), pitchMat);
  pitchMesh.rotation.x = -Math.PI / 2;
  pitchMesh.receiveShadow = true;
  scene.add(pitchMesh);

  const standMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
  const northStand = new THREE.Mesh(new THREE.BoxGeometry(FIELD_LEN + 24, 9, 10), standMat);
  northStand.position.set(0, 4.5, -HALF_WID - 11);
  const southStand = new THREE.Mesh(new THREE.BoxGeometry(FIELD_LEN + 24, 9, 10), standMat);
  southStand.position.set(0, 4.5, HALF_WID + 11);
  scene.add(northStand, southStand);

  const postMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.3, roughness: 0.25 });
  const netMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, wireframe: true, transparent: true, opacity: 0.35 });

  [-1, 1].forEach((side) => {
    const gx = side * HALF_LEN;
    const goalGroup = new THREE.Group();

    const pLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, GOAL_H, 10), postMat);
    pLeft.position.set(gx, GOAL_H / 2, -GOAL_W / 2);

    const pRight = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, GOAL_H, 10), postMat);
    pRight.position.set(gx, GOAL_H / 2, GOAL_W / 2);

    const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, GOAL_W, 10), postMat);
    crossbar.rotation.x = Math.PI / 2;
    crossbar.position.set(gx, GOAL_H, 0);

    const net = new THREE.Mesh(new THREE.BoxGeometry(GOAL_D, GOAL_H, GOAL_W, 4, 4, 8), netMat);
    net.position.set(gx + side * (GOAL_D / 2), GOAL_H / 2, 0);

    goalGroup.add(pLeft, pRight, crossbar, net);
    scene.add(goalGroup);
  });

  ballMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 20, 20),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.32, metalness: 0.08 })
  );
  ballMesh.castShadow = true;
  scene.add(ballMesh);

  ballShadowMesh = new THREE.Mesh(
    new THREE.CircleGeometry(0.26, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42 })
  );
  ballShadowMesh.rotation.x = -Math.PI / 2;
  ballShadowMesh.position.y = 0.02;
  scene.add(ballShadowMesh);

  cursorRing = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.75, 24),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
  );
  cursorRing.rotation.x = -Math.PI / 2;
  cursorRing.position.y = 0.04;
  scene.add(cursorRing);

  applyGraphicsPreset();

  window.addEventListener("resize", () => {
    if (!renderer || !camera || !container) return;
    camera.aspect = container.clientWidth / Math.max(1, container.clientHeight);
    camera.updateProjectionMatrix();
    applyGraphicsPreset();
  });
}

function rebuildSquadMeshes() {
  if (!scene) return;
  ["home", "away"].forEach((teamKey) => {
    playerMeshes[teamKey].forEach((m) => scene.remove(m));
    playerMeshes[teamKey] = [];
    const squad = teamKey === "home" ? state.homePlayers : state.awayPlayers;
    squad.forEach((p) => {
      const mesh = buildHumanPlayerMesh(teamKey === "home", p.role === "GK");
      mesh.position.set(p.x, 0, p.z);
      scene.add(mesh);
      playerMeshes[teamKey].push(mesh);
    });
  });
  applySpectrumStyle();
}

// ---------- SQUAD & MATCH RULES ----------
function createSquad(team) {
  const roles = [
    { role: "GK",  hx: -0.94, hz:  0.00 },
    { role: "DEF", hx: -0.62, hz: -0.58 },
    { role: "DEF", hx: -0.66, hz: -0.18 },
    { role: "DEF", hx: -0.66, hz:  0.18 },
    { role: "DEF", hx: -0.62, hz:  0.58 },
    { role: "MID", hx: -0.25, hz: -0.36 },
    { role: "MID", hx: -0.30, hz:  0.00 },
    { role: "MID", hx: -0.25, hz:  0.36 },
    { role: "FWD", hx:  0.08, hz: -0.48 },
    { role: "FWD", hx:  0.02, hz:  0.00 },
    { role: "FWD", hx:  0.08, hz:  0.48 }
  ];

  const sign = team === "home" ? 1 : -1;
  return roles.map((r, idx) => ({
    index: idx,
    team,
    role: r.role,
    homeX: r.hx * HALF_LEN * sign,
    homeZ: r.hz * HALF_WID * sign,
    x: r.hx * HALF_LEN * sign,
    z: r.hz * HALF_WID * sign,
    vx: 0,
    vz: 0,
    facing: team === "home" ? 0 : Math.PI,
    stridePhase: Math.random() * Math.PI * 2,
    stamina: 100,
    cooldown: 0
  }));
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
      : `${state.mode.toUpperCase()} 3D`;

  document.querySelectorAll(".range-btn:not(.gfx-opt)").forEach((btn) => {
    btn.classList.toggle("active", Number(btn.dataset.range) === state.competitivenessPct);
  });
}

function cycleCamera() {
  state.camIndex = (state.camIndex + 1) % CAMERAS.length;
  const camCfg = CAMERAS[state.camIndex];
  document.getElementById("btn-cam").textContent = camCfg.label;
  setCommentary(`Ângulo alterado para <strong>${camCfg.label.replace("🎥 Câm: ", "")}</strong>.`);
}

function applySpectrumStyle() {
  const spec = SPECTRUMS[state.spectrumIndex];
  const stage = document.getElementById("pitch-stage");
  stage.classList.remove("spec-thermal", "spec-night", "spec-multispectral");
  if (spec.css) stage.classList.add(spec.css);

  const isBiomech = spec.id === "biomech";
  ["home", "away"].forEach((teamKey) => {
    playerMeshes[teamKey].forEach((mesh) => {
      if (mesh.userData?.rigGroup) {
        mesh.userData.rigGroup.visible = isBiomech;
      }
      mesh.traverse((child) => {
        if (child.isMesh && child.material && "wireframe" in child.material) {
          child.material.wireframe = isBiomech;
        }
      });
    });
  });
}

function cycleSpectrum() {
  state.spectrumIndex = (state.spectrumIndex + 1) % SPECTRUMS.length;
  const spec = SPECTRUMS[state.spectrumIndex];
  document.getElementById("btn-spectrum").textContent = spec.label;
  applySpectrumStyle();
  setCommentary(`Modo visual: <strong>${spec.label}</strong>.`);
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
  const statusEl = document.getElementById("friend-room-status");
  if (statusEl) statusEl.textContent = `Sala criada: ${code}. Pronto para iniciar.`;
  refreshHUD();
}

function joinFriendRoom() {
  const input = document.getElementById("friend-code-input");
  const code = input ? (input.value || "").trim().toUpperCase() : "";
  const statusEl = document.getElementById("friend-room-status");
  if (code.length < 4) {
    if (statusEl) statusEl.textContent = "Digite um código válido (mínimo 4 caracteres).";
    return;
  }
  state.currentRoom = code;
  state.mode = "friend";
  if (statusEl) statusEl.textContent = `Conectado à sala ${code}.`;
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
  state.controlledIndex = kickoffTeam === "home" ? 9 : 6;
  state.ball.x = 0;
  state.ball.y = 0.24;
  state.ball.z = 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.spinY = 0;
  state.ball.owner = { team: kickoffTeam, index: kickoffTeam === "home" ? 9 : 9 };
  rebuildSquadMeshes();
}

function startMatch(mode = "career") {
  lastMode = mode;
  state.mode = mode;
  state.replayMode = false;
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
  replayBuffer.length = 0;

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
  let dz = 0;
  if (keysDown.has("ArrowUp") || keysDown.has("KeyW") || touchDirs.has("up")) dz -= 1;
  if (keysDown.has("ArrowDown") || keysDown.has("KeyS") || touchDirs.has("down")) dz += 1;
  if (keysDown.has("ArrowLeft") || keysDown.has("KeyA") || touchDirs.has("left")) dx -= 1;
  if (keysDown.has("ArrowRight") || keysDown.has("KeyD") || touchDirs.has("right")) dx += 1;
  const len = Math.hypot(dx, dz);
  if (len > 0) {
    dx /= len;
    dz /= len;
  }
  return { dx, dz };
}

function switchToBestDefender() {
  let bestIdx = 1;
  let bestScore = Infinity;
  const ballTargetX = state.ball.x + state.ball.vx * 0.25;
  const ballTargetZ = state.ball.z + state.ball.vz * 0.25;

  state.homePlayers.forEach((p, idx) => {
    if (idx === 0 || idx === state.controlledIndex) return;
    const dist = Math.hypot(p.x - ballTargetX, p.z - ballTargetZ);
    const goalSidePenalty = p.x > state.ball.x + 4 ? 6 : 0;
    const score = dist + goalSidePenalty;
    if (score < bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  });
  state.controlledIndex = bestIdx;
  setCommentary("Cursor alternado para o marcador mais bem posicionado.");
}

function executePass(isThroughBall = false) {
  if (!state.running || state.paused) return;
  const owner = state.ball.owner;

  if (!owner || owner.team !== "home") {
    switchToBestDefender();
    return;
  }

  const passer = state.homePlayers[owner.index];
  if (!passer || passer.cooldown > 0) return;

  const { dx, dz } = getMoveVector();
  const aimAngle = (dx !== 0 || dz !== 0) ? Math.atan2(dz, dx) : passer.facing;

  let bestMate = null;
  let bestScore = -Infinity;
  state.homePlayers.forEach((mate, idx) => {
    if (idx === passer.index || idx === 0) return;
    const dist = Math.hypot(mate.x - passer.x, mate.z - passer.z);
    if (dist < 3 || dist > 48) return;
    const angToMate = Math.atan2(mate.z - passer.z, mate.x - passer.x);
    let angDiff = Math.abs(angToMate - aimAngle);
    if (angDiff > Math.PI) angDiff = Math.PI * 2 - angDiff;
    const score = Math.cos(angDiff) * 28 - dist * 0.35;
    if (score > bestScore) {
      bestScore = score;
      bestMate = mate;
    }
  });

  if (!bestMate) bestMate = state.homePlayers[Math.min(10, passer.index + 1)];

  const lead = isThroughBall ? 6.5 : 1.4;
  const targetX = Math.min(HALF_LEN - 2, bestMate.x + lead + bestMate.vx * 0.25);
  const targetZ = Math.max(-HALF_WID + 2, Math.min(HALF_WID - 2, bestMate.z + bestMate.vz * 0.25));

  const ang = Math.atan2(targetZ - passer.z, targetX - passer.x);
  const speed = isThroughBall ? 27 : 22;

  state.ball.owner = null;
  state.ball.vx = Math.cos(ang) * speed;
  state.ball.vz = Math.sin(ang) * speed;
  state.ball.vy = isThroughBall ? 2.4 : 0.4;
  passer.cooldown = 0.28;
  state.controlledIndex = bestMate.index;
  setCommentary(isThroughBall ? "Bola enfiada em profundidade!" : "Passe rasteiro!");
}

function triggerPass() { executePass(false); }
function triggerThroughBall() { executePass(true); }

function startChargeShot() {
  if (!state.running || state.paused) return;
  const owner = state.ball.owner;
  if (!owner || owner.team !== "home") {
    switchToBestDefender();
    return;
  }
  state.shotCharging = true;
  state.shotChargeStart = performance.now();
  document.getElementById("power-meter-wrap").classList.add("visible");
}

function cancelChargeShot() {
  state.shotCharging = false;
  document.getElementById("power-meter-wrap").classList.remove("visible");
  document.getElementById("power-meter-fill").style.width = "0%";
}

function releaseChargeShot() {
  if (!state.shotCharging) return;
  const elapsed = Math.min(1.0, (performance.now() - state.shotChargeStart) / 850);
  cancelChargeShot();

  const owner = state.ball.owner;
  if (!owner || owner.team !== "home") return;
  const shooter = state.homePlayers[owner.index];
  if (!shooter || shooter.cooldown > 0) return;

  const { dz } = getMoveVector();
  const targetZ = dz * (GOAL_W * 0.44);
  const ang = Math.atan2(targetZ - shooter.z, HALF_LEN - shooter.x);

  const power = 25 + elapsed * 16;
  state.ball.owner = null;
  state.ball.vx = Math.cos(ang) * power;
  state.ball.vz = Math.sin(ang) * power;
  state.ball.vy = 2.2 + elapsed * 4.6;
  state.ball.spinY = -dz * 3.8;
  shooter.cooldown = 0.35;
  setCommentary(elapsed > 0.72 ? "Bomba colocada no ângulo!" : "Finalização para o gol!");
}

function triggerInstantReplay() {
  if (replayBuffer.length < 20) {
    setCommentary("Ainda não há lances suficientes para replay.");
    return;
  }
  state.replayMode = true;
  let idx = 0;
  setCommentary("⏪ Replay instantâneo do último lance...");
  const timer = setInterval(() => {
    if (idx >= replayBuffer.length) {
      clearInterval(timer);
      state.replayMode = false;
      setCommentary("Fim do replay.");
      return;
    }
    const snap = replayBuffer[idx++];
    state.ball.x = snap.ball.x;
    state.ball.y = snap.ball.y;
    state.ball.z = snap.ball.z;
    snap.home.forEach((p, i) => {
      if (state.homePlayers[i]) {
        state.homePlayers[i].x = p.x;
        state.homePlayers[i].z = p.z;
      }
    });
    snap.away.forEach((p, i) => {
      if (state.awayPlayers[i]) {
        state.awayPlayers[i].x = p.x;
        state.awayPlayers[i].z = p.z;
      }
    });
  }, 32);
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
    setCommentary(`⚽ GOLAÇO DO SEU TIME! ${state.scoreHome} x ${state.scoreAway}`);
  } else {
    state.scoreAway += 1;
    setCommentary(`Gol de ${state.opponentName}. ${state.scoreHome} x ${state.scoreAway}`);
  }
  refreshHUD();
  resetPositions(scoringTeam === "home" ? "away" : "home");
}

function updateSimulation(dt) {
  if (state.shotCharging) {
    const pct = Math.min(100, ((performance.now() - state.shotChargeStart) / 850) * 100);
    document.getElementById("power-meter-fill").style.width = `${pct}%`;
  }

  if (!state.running || state.paused || state.replayMode) return;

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
  const homeSpeedScale = 0.85 + (homePow / 100) * 0.32;
  const awaySpeedScale = 0.85 + (awayPow / 100) * 0.32;

  const { dx, dz } = getMoveVector();
  const controlled = state.homePlayers[state.controlledIndex];
  const sprintMult = state.sprintActive && controlled && controlled.stamina > 5 ? 1.34 : 1.0;

  state.homePlayers.forEach((p, idx) => {
    if (p.cooldown > 0) p.cooldown = Math.max(0, p.cooldown - dt);

    let tx = p.homeX + state.ball.x * 0.36;
    let tz = p.homeZ + state.ball.z * 0.28;

    if (p.role === "GK") {
      tx = -HALF_LEN + 1.8;
      tz = Math.max(-GOAL_W * 0.45, Math.min(GOAL_W * 0.45, state.ball.z));
    }

    const isCtrl = idx === state.controlledIndex;
    if (isCtrl && (dx !== 0 || dz !== 0)) {
      const spd = 8.4 * homeSpeedScale * sprintMult;
      p.vx = dx * spd;
      p.vz = dz * spd;
      if (sprintMult > 1) p.stamina = Math.max(0, p.stamina - 24 * dt);
    } else {
      if (!isCtrl && state.ball.owner?.team !== "home" && idx === 6) {
        tx = state.ball.x;
        tz = state.ball.z;
      }
      const toX = tx - p.x;
      const toZ = tz - p.z;
      const dist = Math.hypot(toX, toZ);
      const spd = 6.8 * homeSpeedScale;
      if (dist > 0.5) {
        p.vx = (toX / dist) * Math.min(spd, dist * 3.5);
        p.vz = (toZ / dist) * Math.min(spd, dist * 3.5);
      } else {
        p.vx *= 0.72;
        p.vz *= 0.72;
      }
    }

    if (!state.sprintActive || (dx === 0 && dz === 0)) {
      p.stamina = Math.min(100, p.stamina + 12 * dt);
    }

    p.x = Math.max(-HALF_LEN - 0.5, Math.min(HALF_LEN + 0.5, p.x + p.vx * dt));
    p.z = Math.max(-HALF_WID, Math.min(HALF_WID, p.z + p.vz * dt));

    const speedMag = Math.hypot(p.vx, p.vz);
    if (speedMag > 0.4) {
      p.facing = Math.atan2(p.vz, p.vx);
      p.stridePhase += speedMag * dt * 2.1;
    }
  });

  let closestAwayIdx = 9;
  let closestAwayDist = Infinity;
  state.awayPlayers.forEach((p, idx) => {
    if (idx === 0) return;
    const d = Math.hypot(p.x - state.ball.x, p.z - state.ball.z);
    if (d < closestAwayDist) {
      closestAwayDist = d;
      closestAwayIdx = idx;
    }
  });

  state.awayPlayers.forEach((p, idx) => {
    if (p.cooldown > 0) p.cooldown = Math.max(0, p.cooldown - dt);

    let tx = p.homeX + state.ball.x * 0.36;
    let tz = p.homeZ + state.ball.z * 0.28;

    if (p.role === "GK") {
      tx = HALF_LEN - 1.8;
      tz = Math.max(-GOAL_W * 0.45, Math.min(GOAL_W * 0.45, state.ball.z));
    } else if (idx === closestAwayIdx || (state.ball.owner?.team === "away" && state.ball.owner.index === idx)) {
      tx = state.ball.x;
      tz = state.ball.z;
    }

    const toX = tx - p.x;
    const toZ = tz - p.z;
    const dist = Math.hypot(toX, toZ);
    const spd = 7.1 * awaySpeedScale;
    if (dist > 0.5) {
      p.vx = (toX / dist) * Math.min(spd, dist * 3.5);
      p.vz = (toZ / dist) * Math.min(spd, dist * 3.5);
    } else {
      p.vx *= 0.72;
      p.vz *= 0.72;
    }

    p.x = Math.max(-HALF_LEN - 0.5, Math.min(HALF_LEN + 0.5, p.x + p.vx * dt));
    p.z = Math.max(-HALF_WID, Math.min(HALF_WID, p.z + p.vz * dt));

    const speedMag = Math.hypot(p.vx, p.vz);
    if (speedMag > 0.4) {
      p.facing = Math.atan2(p.vz, p.vx);
      p.stridePhase += speedMag * dt * 2.1;
    }

    if (state.ball.owner?.team === "away" && state.ball.owner.index === idx && p.cooldown <= 0) {
      const distGoal = Math.hypot(-HALF_LEN - p.x, -p.z);
      if (distGoal < 24 && Math.random() < 0.035 * awaySpeedScale) {
        const aimZ = (Math.random() - 0.5) * (GOAL_W * 0.78);
        const ang = Math.atan2(aimZ - p.z, -HALF_LEN - p.x);
        state.ball.owner = null;
        state.ball.vx = Math.cos(ang) * (25 * awaySpeedScale);
        state.ball.vz = Math.sin(ang) * (25 * awaySpeedScale);
        state.ball.vy = 2.6;
        p.cooldown = 0.5;
      } else if (Math.random() < 0.02) {
        const mate = state.awayPlayers[Math.max(1, (idx + 2) % state.awayPlayers.length)];
        const ang = Math.atan2(mate.z - p.z, mate.x - p.x);
        state.ball.owner = null;
        state.ball.vx = Math.cos(ang) * 20;
        state.ball.vz = Math.sin(ang) * 20;
        state.ball.vy = 0.4;
        p.cooldown = 0.4;
      }
    }
  });

  if (state.ball.owner) {
    const carrier = state.ball.owner.team === "home"
      ? state.homePlayers[state.ball.owner.index]
      : state.awayPlayers[state.ball.owner.index];
    if (carrier) {
      state.ball.x = carrier.x + Math.cos(carrier.facing) * 0.65;
      state.ball.z = carrier.z + Math.sin(carrier.facing) * 0.65;
      state.ball.y = 0.24;
      state.ball.vx = carrier.vx;
      state.ball.vz = carrier.vz;
      state.ball.vy = 0;
    }
  } else {
    state.ball.vz += state.ball.spinY * state.ball.vx * 0.015 * dt;
    state.ball.spinY *= Math.pow(0.45, dt);

    state.ball.x += state.ball.vx * dt;
    state.ball.z += state.ball.vz * dt;
    state.ball.y += state.ball.vy * dt;

    const drag = state.ball.y <= 0.26 ? 0.34 : 0.72;
    state.ball.vx *= Math.pow(drag, dt);
    state.ball.vz *= Math.pow(drag, dt);

    if (state.ball.y > 0.24 || state.ball.vy > 0) {
      state.ball.vy -= 14.5 * dt;
      if (state.ball.y <= 0.24) {
        state.ball.y = 0.24;
        if (Math.abs(state.ball.vy) > 1.2) {
          state.ball.vy = -state.ball.vy * 0.56;
        } else {
          state.ball.vy = 0;
        }
      }
    }

    const inGoalZ = Math.abs(state.ball.z) <= GOAL_W / 2;
    const underBar = state.ball.y <= GOAL_H;
    if (state.ball.x >= HALF_LEN && inGoalZ && underBar) {
      handleGoal("home");
      return;
    }
    if (state.ball.x <= -HALF_LEN && inGoalZ && underBar) {
      handleGoal("away");
      return;
    }

    if (state.ball.z < -HALF_WID) {
      state.ball.z = -HALF_WID;
      state.ball.vz = Math.abs(state.ball.vz) * 0.65;
    } else if (state.ball.z > HALF_WID) {
      state.ball.z = HALF_WID;
      state.ball.vz = -Math.abs(state.ball.vz) * 0.65;
    }
    if (state.ball.x < -HALF_LEN) {
      state.ball.x = -HALF_LEN + 0.4;
      state.ball.vx = Math.abs(state.ball.vx) * 0.55;
    } else if (state.ball.x > HALF_LEN) {
      state.ball.x = HALF_LEN - 0.4;
      state.ball.vx = -Math.abs(state.ball.vx) * 0.55;
    }

    const checkPickup = (list, teamKey) => {
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if (p.cooldown > 0) continue;
        const d = Math.hypot(p.x - state.ball.x, p.z - state.ball.z);
        const reachY = p.role === "GK" ? 2.2 : 1.55;
        if (d < 1.15 && state.ball.y <= reachY) {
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

  replayBuffer.push({
    ball: { x: state.ball.x, y: state.ball.y, z: state.ball.z },
    home: state.homePlayers.map((p) => ({ x: p.x, z: p.z })),
    away: state.awayPlayers.map((p) => ({ x: p.x, z: p.z }))
  });
  if (replayBuffer.length > 120) replayBuffer.shift();
}

function updateBallVisualSpin(dt) {
  if (!ballMesh || state.replayMode) return;
  const speed = Math.hypot(state.ball.vx, state.ball.vz);
  if (speed > 0.15) {
    ballMesh.rotation.z -= (state.ball.vx * dt) / 0.24;
    ballMesh.rotation.x += (state.ball.vz * dt) / 0.24;
  }
}

function sync3DAndCamera(dt) {
  if (!renderer || !scene || !camera) return;

  ["home", "away"].forEach((teamKey) => {
    const list = teamKey === "home" ? state.homePlayers : state.awayPlayers;
    const meshes = playerMeshes[teamKey];
    list.forEach((p, idx) => {
      const m = meshes[idx];
      if (!m) return;
      m.position.set(p.x, 0, p.z);
      m.rotation.y = -p.facing;

      const speedMag = Math.hypot(p.vx, p.vz);
      const swing = speedMag > 0.35 ? Math.sin(p.stridePhase) * 0.65 : 0;
      if (m.userData?.leftLeg) {
        m.userData.leftLeg.rotation.z = swing;
        m.userData.rightLeg.rotation.z = -swing;
        m.userData.leftArm.rotation.z = -swing * 0.6;
        m.userData.rightArm.rotation.z = swing * 0.6;
      }
    });
  });

  if (ballMesh) ballMesh.position.set(state.ball.x, state.ball.y, state.ball.z);
  updateBallVisualSpin(dt);
  if (ballShadowMesh) ballShadowMesh.position.set(state.ball.x, 0.03, state.ball.z);

  const ctrl = state.homePlayers[state.controlledIndex];
  if (cursorRing && ctrl) {
    cursorRing.position.set(ctrl.x, 0.05, ctrl.z);
  }

  const camId = CAMERAS[state.camIndex].id;
  let desiredPos = new THREE.Vector3(state.ball.x * 0.55, 34, 46 + state.ball.z * 0.35);
  let lookAt = new THREE.Vector3(state.ball.x * 0.75, 0.8, state.ball.z * 0.55);

  if (camId === "dynamic") {
    desiredPos.set(state.ball.x - 16, 15, state.ball.z * 0.72 + 16);
    lookAt.set(state.ball.x + 8, 1.0, state.ball.z * 0.75);
  } else if (camId === "tactical") {
    desiredPos.set(state.ball.x * 0.25, 68, 8);
    lookAt.set(state.ball.x * 0.25, 0, 0);
  } else if (camId === "third" && ctrl) {
    desiredPos.set(ctrl.x - 11, 6.2, ctrl.z);
    lookAt.set(ctrl.x + 14, 1.3, ctrl.z * 0.8);
  }

  camera.position.lerp(desiredPos, Math.min(1, dt * 5.5));
  camera.lookAt(lookAt);

  renderer.render(scene, camera);
}

function drawRadar() {
  const radar = document.getElementById("radar-canvas");
  if (!radar) return;
  const ctx = radar.getContext("2d");
  const w = radar.width;
  const h = radar.height;
  ctx.clearRect(0, 0, w, h);

  ctx.strokeStyle = "rgba(255,255,255,0.45)";
  ctx.lineWidth = 1.2;
  ctx.strokeRect(4, 4, w - 8, h - 8);
  ctx.beginPath();
  ctx.moveTo(w / 2, 4);
  ctx.lineTo(w / 2, h - 4);
  ctx.stroke();

  const mapX = (fx) => ((fx + HALF_LEN) / FIELD_LEN) * (w - 12) + 6;
  const mapZ = (fz) => ((fz + HALF_WID) / FIELD_WID) * (h - 12) + 6;

  state.homePlayers.forEach((p, idx) => {
    ctx.fillStyle = idx === state.controlledIndex ? "#facc15" : "#38bdf8";
    ctx.beginPath();
    ctx.arc(mapX(p.x), mapZ(p.z), 3, 0, Math.PI * 2);
    ctx.fill();
  });

  state.awayPlayers.forEach((p) => {
    ctx.fillStyle = "#f87171";
    ctx.beginPath();
    ctx.arc(mapX(p.x), mapZ(p.z), 3, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(mapX(state.ball.x), mapZ(state.ball.z), 2.5, 0, Math.PI * 2);
  ctx.fill();
}

let lastTimestamp = performance.now();
let fpsFrames = 0;
let fpsAccum = 0;

function loop(now) {
  const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;

  fpsFrames += 1;
  fpsAccum += dt;
  if (fpsAccum >= 0.5) {
    const fpsEl = document.getElementById("fps-counter");
    if (fpsEl) fpsEl.textContent = `${Math.round(fpsFrames / fpsAccum)} FPS`;
    fpsFrames = 0;
    fpsAccum = 0;
  }

  updateSimulation(dt);
  sync3DAndCamera(dt);
  drawRadar();
  requestAnimationFrame(loop);
}

// Teclado
window.addEventListener("keydown", (e) => {
  keysDown.add(e.code);
  if (e.repeat) return;
  if (["KeyZ", "KeyJ"].includes(e.code)) triggerPass();
  if (e.code === "KeyI") triggerThroughBall();
  if (["KeyX", "KeyK"].includes(e.code)) startChargeShot();
  if (["ShiftLeft", "ShiftRight", "KeyL"].includes(e.code)) setSprint(true);
  if (e.code === "KeyC") cycleCamera();
  if (e.code === "KeyV") cycleSpectrum();
  if (e.code === "KeyG") cycleGraphicsPreset();
});

window.addEventListener("keyup", (e) => {
  keysDown.delete(e.code);
  if (["KeyX", "KeyK"].includes(e.code)) releaseChargeShot();
  if (["ShiftLeft", "ShiftRight", "KeyL"].includes(e.code)) setSprint(false);
});

// Controles touch direcionais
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

// PWA Install & Service Worker (opcional se sw.js existir na mesma pasta)
let deferredPrompt = null;
const installBtn = document.getElementById("install-btn");
if (installBtn) {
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
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    fetch("./sw.js", { method: "HEAD" })
      .then((res) => {
        if (res.ok) navigator.serviceWorker.register("./sw.js").catch(() => {});
      })
      .catch(() => {});
  });
}

init3DScene();
resetPositions("home");
refreshHUD();
requestAnimationFrame(loop);
