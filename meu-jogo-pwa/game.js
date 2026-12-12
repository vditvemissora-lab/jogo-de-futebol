const gameState = {
  matchesPlayed: 0,
  handicapLimitMatches: 5,
  teamStrength: 50,
  competitivenessPct: 20, // 10, 20 ou 30
  rewardPoints: 100,
  currentRoom: null
};

function getMatchBounds() {
  const factor = gameState.competitivenessPct / 100;
  const minStrength = Math.max(1, Math.round(gameState.teamStrength * (1 - factor)));
  const maxStrength = Math.min(100, Math.round(gameState.teamStrength * (1 + factor)));
  return { minStrength, maxStrength };
}

function calculateReward(opponentStrength) {
  const baseReward = 40;
  const diffRatio = (opponentStrength - gameState.teamStrength) / Math.max(1, gameState.teamStrength);
  // Rival mais forte (+20% ou +30%) aumenta recompensa; rival mais fraco reduz
  const multiplier = Math.max(0.5, Math.min(1.6, 1 + diffRatio * 1.5));
  return Math.max(15, Math.round(baseReward * multiplier));
}

function refreshHUD() {
  const handicapActive = gameState.matchesPlayed < gameState.handicapLimitMatches;
  const badge = document.getElementById("handicap-status");
  const coinsEl = document.getElementById("coins-display");
  const infoEl = document.getElementById("player-info");
  const { minStrength, maxStrength } = getMatchBounds();

  if (handicapActive) {
    badge.textContent = `Handicap inicial: ATIVO (${gameState.matchesPlayed}/${gameState.handicapLimitMatches} partidas)`;
    badge.classList.remove("off");
  } else {
    badge.textContent = "Handicap inicial: DESLIGADO (Simulação pura)";
    badge.classList.add("off");
  }

  coinsEl.textContent = `💰 ${gameState.rewardPoints} pts`;
  infoEl.textContent =
    `Partidas: ${gameState.matchesPlayed} | Força: ${gameState.teamStrength} | ` +
    `Faixa (±${gameState.competitivenessPct}%): ${minStrength}–${maxStrength}`;

  document.querySelectorAll(".range-btn").forEach((btn) => {
    const val = Number(btn.dataset.range);
    btn.classList.toggle("active", val === gameState.competitivenessPct);
  });
}

function setCompetitiveness(pct) {
  gameState.competitivenessPct = pct;
  const hint = document.getElementById("range-hint");
  if (pct === 10) {
    hint.textContent = "Faixa ±10%: confrontos mais próximos da sua força; recompensa equilibrada.";
  } else if (pct === 20) {
    hint.textContent = "Faixa ±20% (padrão): rival mais forte paga mais; rival mais fraco paga menos.";
  } else {
    hint.textContent = "Faixa ±30%: maior variação de elenco permitida, com bônus maior contra rivais fortes.";
  }
  refreshHUD();
}

function closePanels() {
  document.querySelectorAll(".panel").forEach((panel) => panel.classList.remove("active"));
}

function openMode(modeName) {
  closePanels();
  const panel = document.getElementById(`panel-${modeName}`);
  if (panel) panel.classList.add("active");
}

function playSimulatedMatch(modeLabel) {
  const { minStrength, maxStrength } = getMatchBounds();
  const opponentStrength =
    Math.floor(Math.random() * (maxStrength - minStrength + 1)) + minStrength;

  const earned = calculateReward(opponentStrength);
  gameState.matchesPlayed += 1;
  gameState.rewardPoints += earned;
  gameState.teamStrength = Math.min(100, gameState.teamStrength + 3);

  const handicapJustEnded = gameState.matchesPlayed === gameState.handicapLimitMatches;
  refreshHUD();

  const summary =
    `[${modeLabel}] Rival força ${opponentStrength} (sua força: ${gameState.teamStrength}) • ` +
    `Recompensa: +${earned} pts.` +
    (handicapJustEnded ? " Fase inicial concluída: handicap desligado!" : "");

  if (modeLabel === "Carreira") {
    document.getElementById("career-details").textContent = summary;
  } else {
    document.getElementById("online-status").textContent = summary;
  }
}

function createRoomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i += 1) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  gameState.currentRoom = code;
  document.getElementById("friend-status").innerHTML =
    `Sala criada! Código: <strong>${code}</strong><br/>Compartilhe com seu amigo para conectar.`;
}

function joinRoomCode() {
  const input = document.getElementById("room-input");
  const code = input.value.trim().toUpperCase();
  const box = document.getElementById("friend-status");

  if (code.length < 4) {
    box.textContent = "Código inválido. Digite pelo menos 4 caracteres.";
    return;
  }

  gameState.currentRoom = code;
  box.textContent = `Conectado à sala ${code}. Tudo pronto para iniciar a partida.`;
}

// Instalação PWA (Add to Home Screen)
let deferredPrompt = null;
const installBtn = document.getElementById("install-btn");

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredPrompt = event;
  installBtn.style.display = "block";
});

installBtn.addEventListener("click", async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  installBtn.style.display = "none";
});

// Registro do Service Worker
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((error) => {
      console.error("Falha ao registrar Service Worker:", error);
    });
  });
}

refreshHUD();