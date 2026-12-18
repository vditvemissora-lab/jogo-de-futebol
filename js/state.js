export const FIELD_W = 105;
export const FIELD_H = 68;
export const BALL_RADIUS = 0.30;

export const FORMATIONS = {
  '4-3-3': [
    [-47, 0], [-32, 22], [-35, 8], [-35, -8], [-32, -22],
    [-16, 0], [-8, 15], [-6, -15], [14, 21], [18, 0], [14, -21]
  ],
  '4-4-2': [
    [-47, 0], [-32, 22], [-35, 8], [-35, -8], [-32, -22],
    [-10, 22], [-12, 7], [-12, -7], [-10, -22], [15, 9], [15, -9]
  ],
  '3-5-2': [
    [-47, 0], [-35, 16], [-37, 0], [-35, -16],
    [-14, 24], [-18, 8], [-18, -8], [-14, -24], [-4, 0], [16, 10], [16, -10]
  ]
};

const DEFAULT_SQUAD = [
  { num: 1, name: 'L. Santos', pos: 'GOL' },
  { num: 2, name: 'R. Silva', pos: 'LD' },
  { num: 3, name: 'M. Costa', pos: 'ZAG' },
  { num: 4, name: 'T. Rocha', pos: 'ZAG' },
  { num: 6, name: 'G. Alves', pos: 'LE' },
  { num: 5, name: 'D. Lima', pos: 'VOL' },
  { num: 8, name: 'V. Maia', pos: 'MC' },
  { num: 10, name: 'K. Ferraz', pos: 'MEI' },
  { num: 7, name: 'B. Nogueira', pos: 'PD' },
  { num: 9, name: 'A. Tavares', pos: 'CA' },
  { num: 11, name: 'E. Ribeiro', pos: 'PE' }
];

function loadSavedState() {
  try {
    const raw = localStorage.getItem('proleague_save');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

const saved = loadSavedState();

export const gameState = {
  coins: Number.isFinite(saved?.coins) ? saved.coins : 25000,
  stadiumLevel: Number.isFinite(saved?.stadiumLevel) ? saved.stadiumLevel : 1,
  pitchPattern: saved?.pitchPattern ?? 'stripes',
  trackColor: saved?.trackColor ?? '#1e3a5f',
  teamColor: saved?.teamColor ?? '#0055ff',
  lighting: saved?.lighting ?? 'night',
  formation: FORMATIONS[saved?.formation] ? saved.formation : '4-3-3',
  cameraMode: 'broadcast',
  phase: 'menu', // 'menu' | 'playing' | 'goal' | 'throw_in' | 'corner' | 'goal_kick'
  isPlaying: false,
  previewRotate: true,
  scoreHome: 0,
  scoreAway: 0,
  matchSeconds: 0,
  controlledIndex: 9,
  lastTouchTeam: 'home',
  setPiece: {
    team: 'home',
    x: 0,
    z: 0,
    timer: 0,
    takerIndex: 9
  },
  squad: Array.isArray(saved?.squad) && saved.squad.length === 11 ? saved.squad : DEFAULT_SQUAD
};

export function saveGameState() {
  try {
    localStorage.setItem('proleague_save', JSON.stringify({
      coins: gameState.coins,
      stadiumLevel: gameState.stadiumLevel,
      pitchPattern: gameState.pitchPattern,
      trackColor: gameState.trackColor,
      teamColor: gameState.teamColor,
      lighting: gameState.lighting,
      formation: gameState.formation,
      squad: gameState.squad
    }));
  } catch {
    // Falha silenciosa se o armazenamento estiver bloqueado
  }
}
