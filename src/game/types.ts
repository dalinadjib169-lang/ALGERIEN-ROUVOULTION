export type GamePhase =
  | 'menu'
  | 'briefing'
  | 'intro'
  | 'playing'
  | 'advancing'
  | 'paused'
  | 'victory'
  | 'defeat';

export type WeaponId = 'carbine' | 'smg' | 'shotgun' | 'sniper' | 'pistol' | 'lmg';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  shortName: string;
  role: string;
  damage: number;
  headshotMult: number;
  fireRate: number; // shots per second
  magSize: number;
  reserveStart: number;
  reloadTime: number; // seconds
  spread: number; // radians
  aimSpread: number;
  pellets: number;
  range: number;
  recoilKick: number;
  cameraFovAim: number;
  auto: boolean;
  tracerColor: number;
  muzzleScale: number;
  shellColor: number;
  shellSpeed: number;
  unlockMissionIndex: number;
}

export type CoverKind =
  | 'sandbag'
  | 'wall'
  | 'vehicle'
  | 'crate'
  | 'jersey'
  | 'pillar'
  | 'boulder'
  | 'fortress';

export interface CoverPlacement {
  id: string;
  kind: CoverKind;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  rotY?: number;
  vaultable: boolean;
  sidePeekOnly: boolean;
  destructible?: boolean;
}

export interface BarrelPlacement {
  id: string;
  x: number;
  z: number;
}

export type EnemyArchetype =
  | 'trooper'
  | 'suppressor'
  | 'rusher'
  | 'flanker'
  | 'boss';

export interface EnemySpawn {
  archetype: EnemyArchetype;
  x: number;
  z: number;
  coverId?: string;
}

export interface ZoneDef {
  id: string;
  label: string;
  objective: string;
  zStart: number;
  zAnchor: number;
  zMaxAdvance: number;
  zEnemyLine: number;
  enemies: EnemySpawn[];
}

export interface PropPlacement {
  kind:
    | 'watchtower'
    | 'ruinWall'
    | 'lampPost'
    | 'palm'
    | 'radar'
    | 'pipe'
    | 'cliffRock'
    | 'fortTower'
    | 'supplyTent'
    | 'concreteArch';
  x: number;
  z: number;
  scale?: number;
  rotY?: number;
}

export type EnvironmentTheme = 'desert' | 'city' | 'bunker' | 'convoy' | 'fortress';

export interface MissionAtmosphere {
  skyTop: number;
  skyHorizon: number;
  fogColor: number;
  fogDensity: number;
  groundColor: number;
  groundAccent: number;
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  rimColor: number;
  rimIntensity: number;
  ambientDustColor: number;
  exposure: number;
  indoor: boolean;
}

export interface MissionDef {
  id: string;
  index: number;
  title: string;
  location: string;
  theme: EnvironmentTheme;
  difficulty: 'Standard' | 'Hard' | 'Elite';
  briefing: string;
  objectiveSummary: string;
  corridorHalfWidth: number;
  corridorLength: number;
  atmosphere: MissionAtmosphere;
  covers: CoverPlacement[];
  barrels: BarrelPlacement[];
  props: PropPlacement[];
  zones: ZoneDef[];
}

export type PlayerAnimState =
  | 'idle'
  | 'run'
  | 'coverIdle'
  | 'coverSlide'
  | 'coverPeek'
  | 'coverTransfer'
  | 'vault'
  | 'jump'
  | 'reload'
  | 'punch'
  | 'elbow'
  | 'kick'
  | 'spinKick'
  | 'breakdance'
  | 'dodge'
  | 'counter'
  | 'hurt'
  | 'dead';

export type MeleeMoveName =
  | 'Jab-Cross'
  | 'Elbow Strike'
  | 'Roundhouse Kick'
  | 'Spin Kick'
  | 'Windmill Sweep'
  | 'Counter Takedown';

export interface HudHitIndicator {
  id: number;
  text: string;
  x: number; // % screen
  y: number; // % screen
  kind: 'normal' | 'crit' | 'melee' | 'counter' | 'explosion';
  age: number;
}

export interface WorldPrompt {
  visible: boolean;
  label: string;
  keyHint: string;
  x: number; // % screen
  y: number; // % screen
  kind: 'cover' | 'vault' | 'melee' | 'counter' | 'transfer';
}

export interface HudSnapshot {
  phase: GamePhase;
  missionIndex: number;
  missionTitle: string;
  missionLocation: string;
  zoneIndex: number;
  zoneCount: number;
  zoneObjective: string;
  enemiesRemaining: number;
  enemiesTotalZone: number;
  health: number;
  maxHealth: number;
  armor: number;
  maxArmor: number;
  suppressed: number; // 0..1
  inCover: boolean;
  isPeeking: boolean;
  coverKind: CoverKind | null;
  canVault: boolean;
  canCover: boolean;
  canTransferCover: boolean;
  canMelee: boolean;
  canCounter: boolean;
  meleeComboLabel: string;
  dodgeCooldown: number; // 0..1 ready=0
  weaponId: WeaponId;
  weaponName: string;
  ammoInMag: number;
  magSize: number;
  reserveAmmo: number;
  reloading: boolean;
  reloadProgress: number; // 0..1
  score: number;
  combo: number;
  comboTimer: number; // 0..1
  kills: number;
  meleeKills: number;
  headshots: number;
  accuracy: number;
  elapsedSec: number;
  bossActive: boolean;
  bossName: string;
  bossHealth: number;
  bossMaxHealth: number;
  bossPhase: number;
  bossTelegraph: string;
  hitMarker: number; // 0..1
  hitMarkerCrit: boolean;
  damageFlash: number; // 0..1
  aiming: boolean;
  crosshairX: number; // % screen
  crosshairY: number; // % screen
  muted: boolean;
  bannerText: string;
  bannerSub: string;
  bannerAlpha: number;
  prompts: WorldPrompt[];
  floatingHits: HudHitIndicator[];
  unlockedWeapons: WeaponId[];
  bestScoreForMission: number;
  starsEarned: number;
  heroReady?: boolean;
  loadingLabel?: string;
}

export interface MissionRecord {
  completed: boolean;
  bestScore: number;
  bestStars: number;
  bestTimeSec: number;
}

export interface SaveData {
  version: number;
  unlockedMissionIndex: number;
  unlockedWeapons: WeaponId[];
  missionRecords: Record<string, MissionRecord>;
  totalKills: number;
  totalMeleeKills: number;
  muted: boolean;
}
