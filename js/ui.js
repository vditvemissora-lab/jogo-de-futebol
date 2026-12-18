import { gameState, saveGameState, BALL_RADIUS } from './state.js';

export function setupUI(world, entities) {
  // Desregistra Service Workers viejos para evitar caché trabado en el celular
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then((regs) => {
      regs.forEach((r) => r.unregister());
    }).catch(() => {});
  }

  function enterFullScreen() {
    const el = document.documentElement;
    if (!document.fullscreenElement) {
      if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
      else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
    }
    if (screen.orientation?.lock) screen.orientation.lock('landscape').catch(() => {});
  }

  document.getElementById('btn-fullscreen')?.addEventListener('click', enterFullScreen);
  document.getElementById('btn-hud-fullscreen')?.addEventListener('click', enterFullScreen);

  // Navegación por pestañas
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(btn.dataset.tab)?.classList.add('active');
    });
  });

  // Sincroniza valores guardados en la UI
  const syncStadiumLabels = () => {
    const coinsEl = document.getElementById('user-coins') || document.getElementById('coins-display');
    const levelEl = document.getElementById('stadium-level-text');
    const summaryLvl = document.getElementById('summary-stadium-lvl');
    const summaryCap = document.getElementById('summary-capacity');

    if (coinsEl) coinsEl.textContent = `🪙 ${gameState.coins.toLocaleString('pt-BR')}`;
    if (levelEl) levelEl.textContent = `${gameState.stadiumLevel} / 3`;
    if (summaryLvl) summaryLvl.textContent = gameState.stadiumLevel;
    if (summaryCap) summaryCap.textContent = (gameState.stadiumLevel * 18000).toLocaleString('pt-BR');
  };
  syncStadiumLabels();

  // Evolución del estadio
  document.getElementById('btn-upgrade-stadium')?.addEventListener('click', () => {
    if (gameState.stadiumLevel >= 3 || gameState.coins < 5000) return;
    gameState.coins -= 5000;
    gameState.stadiumLevel += 1;
    world.buildStadium?.(gameState.stadiumLevel);
    syncStadiumLabels();
    saveGameState();
  });

  // Césped y colores
  document.getElementById('select-pitch-pattern')?.addEventListener('change', (e) => {
    gameState.pitchPattern = e.target.value;
    world.setPitchPattern?.(e.target.value);
    saveGameState();
  });

  document.getElementById('color-track')?.addEventListener('input', (e) => {
    gameState.trackColor = e.target.value;
    world.setTrackColor?.(e.target.value);
    saveGameState();
  });

  document.getElementById('color-team')?.addEventListener('input', (e) => {
    gameState.teamColor = e.target.value;
    world.buildStadium?.(gameState.stadiumLevel);
    entities.setTeamJerseyColor?.(e.target.value);
    saveGameState();
  });

  // Editor de elenco
  const squadListEl = document.getElementById('squad-list');
  if (squadListEl) {
    squadListEl.innerHTML = '';
    gameState.squad.forEach((p, idx) => {
      const div = document.createElement('div');
      div.className = 'player-edit-item';
      div.innerHTML = `<span>#${p.num}</span><input type="text" value="${p.name}" maxlength="14" />`;
      div.querySelector('input')?.addEventListener('input', (e) => {
        gameState.squad[idx].name = e.target.value || `Jogador ${p.num}`;
        entities.refreshPlayerTags?.();
        saveGameState();
      });
      squadListEl.appendChild(div);
    });
  }

  // Táctica, iluminación y cámara
  document.getElementById('select-lighting')?.addEventListener('change', (e) => {
    gameState.lighting = e.target.value;
    world.applyLighting?.(e.target.value);
    saveGameState();
  });

  document.getElementById('select-formation')?.addEventListener('change', (e) => {
    gameState.formation = e.target.value;
    entities.applyFormation?.(e.target.value);
    saveGameState();
  });

  document.getElementById('select-camera')?.addEventListener('change', (e) => {
    gameState.cameraMode = e.target.value;
  });

  document.getElementById('btn-hud-cam')?.addEventListener('click', () => {
    const modes = ['broadcast', 'pro', 'top'];
    gameState.cameraMode = modes[(modes.indexOf(gameState.cameraMode) + 1) % modes.length];
  });

  // Pausar / Girar cámara en el menú
  const toggleCam = () => {
    gameState.previewRotate = !gameState.previewRotate;
  };
  document.getElementById('btn-toggle-cam-preview')?.addEventListener('click', toggleCam);
  document.getElementById('btn-toggle-cam')?.addEventListener('click', toggleCam);

  // Iniciar partido
  const startMatch = () => {
    enterFullScreen();
    gameState.isPlaying = true;
    gameState.phase = 'playing';
    gameState.scoreHome = 0;
    gameState.scoreAway = 0;
    gameState.matchSeconds = 0;

    const scoreHomeEl = document.getElementById('score-home');
    const scoreAwayEl = document.getElementById('score-away');
    if (scoreHomeEl) scoreHomeEl.textContent = '0';
    if (scoreAwayEl) scoreAwayEl.textContent = '0';

    entities.applyFormation?.(gameState.formation);
    entities.ballMesh.position.set(0, BALL_RADIUS, 0);
    entities.ballVel.set(0, 0, 0);

    document.getElementById('main-ui')?.classList.add('hidden');
    document.getElementById('match-hud')?.classList.remove('hidden');
  };
  document.getElementById('btn-play-match')?.addEventListener('click', startMatch);
  document.getElementById('btn-play')?.addEventListener('click', startMatch);

  // Salir del partido
  document.getElementById('btn-exit-match')?.addEventListener('click', () => {
    gameState.isPlaying = false;
    gameState.phase = 'menu';
    document.getElementById('match-hud')?.classList.add('hidden');
    document.getElementById('main-ui')?.classList.remove('hidden');
  });

  return {
    startMatch,
    toggleCam,
    updateScoreAndClock: (dt) => {
      gameState.matchSeconds += dt * 45;
      const mins = Math.min(90, Math.floor(gameState.matchSeconds / 60));
      const secs = Math.floor(gameState.matchSeconds % 60);
      const clockEl = document.getElementById('match-clock');
      if (clockEl) {
        clockEl.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
      }
    },
    registerGoal: (side) => {
      if (side === 'home') {
        gameState.scoreHome++;
        gameState.coins += 250;
        syncStadiumLabels();
        saveGameState();
      } else {
        gameState.scoreAway++;
      }
      const scoreHomeEl = document.getElementById('score-home');
      const scoreAwayEl = document.getElementById('score-away');
      if (scoreHomeEl) scoreHomeEl.textContent = gameState.scoreHome;
      if (scoreAwayEl) scoreAwayEl.textContent = gameState.scoreAway;
    }
  };
}
