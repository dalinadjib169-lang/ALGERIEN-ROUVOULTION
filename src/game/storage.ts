import { SaveData, WeaponId } from './types';

const STORAGE_KEY = 'thawra_algeria_save_v1';
const LEGACY_STORAGE_KEY = 'sahara_warrior_save_v1';

const DEFAULT_SAVE: SaveData = {
  version: 2,
  unlockedMissionIndex: 4, // All missions selectable immediately
  unlockedWeapons: ['carbine', 'smg', 'shotgun', 'sniper', 'pistol', 'lmg'],
  missionRecords: {},
  totalKills: 0,
  totalMeleeKills: 0,
  muted: false,
};

export function loadSaveData(): SaveData {
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ||
      window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SAVE, missionRecords: {} };
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      version: 2,
      unlockedMissionIndex:
        typeof parsed.unlockedMissionIndex === 'number'
          ? Math.max(4, parsed.unlockedMissionIndex)
          : 4,
      unlockedWeapons: Array.isArray(parsed.unlockedWeapons) && parsed.unlockedWeapons.length > 0
        ? (parsed.unlockedWeapons as WeaponId[])
        : [...DEFAULT_SAVE.unlockedWeapons],
      missionRecords:
        parsed.missionRecords && typeof parsed.missionRecords === 'object'
          ? parsed.missionRecords
          : {},
      totalKills: typeof parsed.totalKills === 'number' ? parsed.totalKills : 0,
      totalMeleeKills: typeof parsed.totalMeleeKills === 'number' ? parsed.totalMeleeKills : 0,
      muted: Boolean(parsed.muted),
    };
  } catch {
    return { ...DEFAULT_SAVE, missionRecords: {} };
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors in restricted WebViews.
  }
}

export function recordMissionCompletion(
  missionId: string,
  score: number,
  stars: number,
  timeSec: number,
  kills: number,
  meleeKills: number,
): SaveData {
  const data = loadSaveData();
  const prev = data.missionRecords[missionId];
  data.missionRecords[missionId] = {
    completed: true,
    bestScore: Math.max(prev?.bestScore ?? 0, score),
    bestStars: Math.max(prev?.bestStars ?? 0, stars),
    bestTimeSec: prev ? Math.min(prev.bestTimeSec, timeSec) : timeSec,
  };
  data.totalKills += kills;
  data.totalMeleeKills += meleeKills;
  persistSaveData(data);
  return data;
}
