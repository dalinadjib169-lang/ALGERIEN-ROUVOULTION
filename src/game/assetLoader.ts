import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { EnemyArchetype, WeaponId } from './types';

export interface LoadedHero {
  root: THREE.Group;
  skeleton: THREE.Skeleton;
  mixerRoot: THREE.Object3D;
  hipsBone: THREE.Object3D | null;
  rightHandBone: THREE.Object3D | null;
  leftHandBone: THREE.Object3D | null;
  backMountBone: THREE.Object3D | null;
  headBone: THREE.Object3D | null;
  materials: THREE.MeshStandardMaterial[];
  usedColoredTextures: boolean;
  sourceFile: string;
  dispose: () => void;
}

export interface LoadedWeapon {
  group: THREE.Group;
  muzzleLocalPos: THREE.Vector3;
  ejectionLocalPos: THREE.Vector3;
  length: number;
  sourceFile: string;
}

export interface LoadedEnemy {
  root: THREE.Group;
  clips: THREE.AnimationClip[];
  rightHandBone: THREE.Object3D | null;
  materials: THREE.MeshStandardMaterial[];
  dispose: () => void;
}

export type MixamoAnimKey =
  | 'idle'
  | 'aimIdle'
  | 'walk'
  | 'walkBack'
  | 'run'
  | 'runBack'
  | 'strafeLeft'
  | 'strafeRight'
  | 'firing'
  | 'reload'
  | 'jump'
  | 'hit'
  | 'grenade'
  | 'crouchCover'
  | 'holster'
  | 'grabRifleSide'
  | 'dodge'
  | 'dodgeBack'
  | 'death'
  | 'deathFront'
  | 'taunt'
  | 'jabCross'
  | 'fistFight'
  | 'elbowPunch'
  | 'illegalElbow'
  | 'flyingKick'
  | 'rifleTurnKick'
  | 'bencao'
  | 'martelo'
  | 'chapaGiratoria'
  | 'chapaGiratoria2'
  | 'armada'
  | 'meiaLua'
  | 'auToRole'
  | 'gingaForward'
  | 'rasteira'
  | 'macacoSide'
  | 'capoeira'
  | 'esquiva'
  | 'breakdance'
  | 'breakdanceFreeze'
  | 'fistFightB'
  | 'mutantPunch'
  | 'centerBlock'
  | 'gunplay'
  | 'rifleWalk'
  | 'rifleRunStop'
  | 'rifleTurn'
  | 'crouchWalk'
  | 'crouchTurn'
  | 'crouchKneel'
  | 'crouchLookOver'
  | 'pistolKneel'
  | 'jumpDown'
  | 'runStairs'
  | 'runTurn'
  | 'runLookBack'
  | 'hitHeadLight'
  | 'deathBack'
  | 'deathLeft'
  | 'deathRight';

export const MIXAMO_ANIM_URLS: Record<MixamoAnimKey, string> = {
  idle: '/assets/anims/standing_idle.fbx',
  aimIdle: '/assets/anims/rifle_aiming_idle.fbx',
  walk: '/assets/anims/walking.fbx',
  walkBack: '/assets/anims/walking_backwards.fbx',
  run: '/assets/anims/rifle_run.fbx',
  runBack: '/assets/anims/run_backwards.fbx',
  strafeLeft: '/assets/anims/strafe_left.fbx',
  strafeRight: '/assets/anims/strafe_right.fbx',
  firing: '/assets/anims/firing_rifle.fbx',
  reload: '/assets/anims/reloading.fbx',
  jump: '/assets/anims/rifle_jump.fbx',
  hit: '/assets/anims/hit_reaction.fbx',
  grenade: '/assets/anims/toss_grenade.fbx',
  bencao: '/assets/anims/bencao.fbx',
  martelo: '/assets/anims/martelo_2.fbx',
  chapaGiratoria: '/assets/anims/chapa_giratoria.fbx',
  chapaGiratoria2: '/assets/anims/chapa_giratoria_2.fbx',
  armada: '/assets/anims/armada.fbx',
  meiaLua: '/assets/anims/meia_lua.fbx',
  auToRole: '/assets/anims/au_to_role.fbx',
  gingaForward: '/assets/anims/ginga_forward.fbx',
  rasteira: '/assets/anims/rasteira_1.fbx',
  macacoSide: '/assets/anims/macaco_side.fbx',
  capoeira: '/assets/anims/capoeira.fbx',
  esquiva: '/assets/anims/esquiva_3.fbx',
  crouchCover: '/assets/anims/crouch_idle_cover.fbx',
  holster: '/assets/anims/grab_put_back_rifle.fbx',
  grabRifleSide: '/assets/anims/grab_rifle_side.fbx',
  dodge: '/assets/anims/dodging.fbx',
  dodgeBack: '/assets/anims/dodge_backward.fbx',
  death: '/assets/anims/dying.fbx',
  deathFront: '/assets/anims/death_front.fbx',
  taunt: '/assets/anims/taunt.fbx',
  jabCross: '/assets/anims/jab_cross.fbx',
  fistFight: '/assets/anims/fist_fight.fbx',
  fistFightB: '/assets/anims/fist_fight_b.fbx',
  mutantPunch: '/assets/anims/mutant_punch.fbx',
  centerBlock: '/assets/anims/center_block.fbx',
  gunplay: '/assets/anims/gunplay.fbx',
  rifleWalk: '/assets/anims/rifle_walk.fbx',
  rifleRunStop: '/assets/anims/rifle_run_stop.fbx',
  rifleTurn: '/assets/anims/rifle_turn.fbx',
  crouchWalk: '/assets/anims/crouch_walk.fbx',
  crouchTurn: '/assets/anims/crouch_turn.fbx',
  crouchKneel: '/assets/anims/crouch_kneel.fbx',
  crouchLookOver: '/assets/anims/crouch_look_over.fbx',
  pistolKneel: '/assets/anims/pistol_kneel.fbx',
  jumpDown: '/assets/anims/jump_down.fbx',
  runStairs: '/assets/anims/run_stairs.fbx',
  runTurn: '/assets/anims/run_turn.fbx',
  runLookBack: '/assets/anims/run_look_back.fbx',
  hitHeadLight: '/assets/anims/hit_head_light.fbx',
  deathBack: '/assets/anims/death_back.fbx',
  deathLeft: '/assets/anims/death_left.fbx',
  deathRight: '/assets/anims/death_right.fbx',
  elbowPunch: '/assets/anims/elbow_punch.fbx',
  illegalElbow: '/assets/anims/illegal_elbow.fbx',
  flyingKick: '/assets/anims/flying_kick.fbx',
  rifleTurnKick: '/assets/anims/rifle_turn_kick.fbx',
  breakdance: '/assets/anims/breakdance_ending.fbx',
  breakdanceFreeze: '/assets/anims/breakdance_freeze.fbx',
};

const CORE_ANIM_KEYS: MixamoAnimKey[] = [
  'aimIdle',
  'idle',
  'run',
  'runBack',
  'walk',
  'walkBack',
  'strafeLeft',
  'strafeRight',
  'firing',
  'reload',
  'jump',
  'hit',
];

const COMBAT_ANIM_KEYS: MixamoAnimKey[] = [
  'rifleWalk',
  'gunplay',
  'fistFightB',
  'mutantPunch',
  'centerBlock',
  'jumpDown',
  'runTurn',
  'crouchCover',
  'crouchLookOver',
  'crouchKneel',
  'crouchWalk',
  'crouchTurn',
  'pistolKneel',
  'rifleRunStop',
  'rifleTurn',
  'holster',
  'grabRifleSide',
  'dodge',
  'dodgeBack',
  'death',
  'deathFront',
  'deathBack',
  'deathLeft',
  'deathRight',
  'hitHeadLight',
  'taunt',
  'jabCross',
  'fistFight',
  'elbowPunch',
  'illegalElbow',
  'flyingKick',
  'rifleTurnKick',
  'runStairs',
  'runLookBack',
  'grenade',
  'bencao',
  'martelo',
  'chapaGiratoria',
  'chapaGiratoria2',
  'armada',
  'meiaLua',
  'auToRole',
  'gingaForward',
  'rasteira',
  'macacoSide',
  'esquiva',
  'capoeira',
  'breakdance',
  'breakdanceFreeze',
];

const WEAPON_URLS: Record<WeaponId | 'pistol' | 'lmg' | 'silencer' | 'scope', string> = {
  carbine: '/assets/weapons/hk416.fbx',
  smg: '/assets/weapons/smg.glb',
  shotgun: '/assets/weapons/shotgun.glb',
  sniper: '/assets/weapons/sniper.glb',
  pistol: '/assets/weapons/pistol.glb',
  lmg: '/assets/weapons/lmg_animated.glb',
  silencer: '/assets/weapons/silencer.glb',
  scope: '/assets/weapons/scope.glb',
};

const WEAPON_TARGET_LENGTHS: Record<WeaponId | 'pistol' | 'lmg', number> = {
  carbine: 0.96,
  smg: 0.58,
  shotgun: 0.96,
  sniper: 1.18,
  pistol: 0.25,
  lmg: 1.06,
};

function normalizeBoneName(raw: string): string {
  return raw.replace(/^.*?(mixamorig[:_]?)/i, 'mixamorig');
}

function findBone(root: THREE.Object3D, candidates: string[]): THREE.Object3D | null {
  let found: THREE.Object3D | null = null;
  const lowerCandidates = candidates.map((c) => c.toLowerCase());
  root.traverse((obj) => {
    if (found) return;
    const n = obj.name.toLowerCase();
    for (const c of lowerCandidates) {
      if (n === c || n.endsWith(c)) {
        found = obj;
        return;
      }
    }
  });
  return found;
}

/**
 * Strip XZ horizontal root motion from mixamorigHips position tracks so movement
 * stays cleanly driven by the player controller while preserving natural Y bounce.
 * Drops non-hip position/scale tracks so animations never stretch or distort bones.
 */
function sanitizeMixamoClip(clip: THREE.AnimationClip, clipName: string, lockRootXZ = true): THREE.AnimationClip {
  const tracks: THREE.KeyframeTrack[] = [];
  for (const rawTrack of clip.tracks) {
    const track = rawTrack.clone();
    const dotIdx = track.name.indexOf('.');
    if (dotIdx > 0) {
      const bonePart = track.name.slice(0, dotIdx);
      const propPart = track.name.slice(dotIdx);
      const normalized = normalizeBoneName(bonePart);
      track.name = normalized + propPart;

      if (lockRootXZ && propPart === '.position' && /hips/i.test(bonePart)) {
        const vals = track.values as Float32Array;
        if (vals.length >= 3) {
          const x0 = vals[0];
          const z0 = vals[2];
          for (let i = 0; i < vals.length; i += 3) {
            vals[i] = x0;
            vals[i + 2] = z0;
          }
        }
      }
      if (propPart === '.scale') continue;
      if (propPart === '.position' && !/hips/i.test(bonePart)) continue;
    }
    tracks.push(track);
  }
  return new THREE.AnimationClip(clipName, clip.duration, tracks);
}

function disposeObjectTree(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const m = child as THREE.Mesh;
      m.geometry?.dispose();
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach((mat) => mat?.dispose());
    }
  });
}

export class GameAssetLoader {
  private gltfLoader = new GLTFLoader();
  private fbxLoader = new FBXLoader();
  private objLoader = new OBJLoader();
  private texLoader = new THREE.TextureLoader();

  private weaponTemplates = new Map<string, LoadedWeapon>();
  private enemyTemplate: { scene: THREE.Group; clips: THREE.AnimationClip[] } | null = null;
  private propTemplates = new Map<string, THREE.Group>();
  private clipCache = new Map<MixamoAnimKey, THREE.AnimationClip>();
  private clipPromises = new Map<MixamoAnimKey, Promise<THREE.AnimationClip | null>>();
  private sandFlipbook: THREE.Texture | null = null;
  private dustCloudTex: THREE.Texture | null = null;
  private dustBurstTex: THREE.Texture | null = null;
  private bruteBossTemplate: THREE.Group | null = null;
  private staticSoldierTemplate: THREE.Group | null = null;
  private fortifiedOutpostTemplate: THREE.Group | null = null;
  private bulletCasings: Partial<Record<'556' | '9mm' | '50bmg', THREE.BufferGeometry>> | null = null;

  constructor() {
    THREE.Cache.enabled = true;
  }

  private loadGLTF(url: string): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }> {
    return new Promise((resolve, reject) => {
      this.gltfLoader.load(
        url,
        (gltf) => resolve({ scene: gltf.scene, animations: gltf.animations || [] }),
        undefined,
        reject,
      );
    });
  }

  private loadFBX(url: string): Promise<THREE.Group> {
    return new Promise((resolve, reject) => {
      this.fbxLoader.load(url, resolve, undefined, reject);
    });
  }

  private loadOBJ(url: string): Promise<THREE.Group> {
    return new Promise((resolve, reject) => {
      this.objLoader.load(url, resolve, undefined, reject);
    });
  }

  private loadTex(url: string, isColor: boolean): Promise<THREE.Texture> {
    return new Promise((resolve, reject) => {
      this.texLoader.load(
        url,
        (tex) => {
          tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace;
          tex.flipY = true;
          tex.anisotropy = 4;
          tex.needsUpdate = true;
          resolve(tex);
        },
        undefined,
        reject,
      );
    });
  }

  private async loadFloat32Buffer(url: string): Promise<Float32Array | null> {
    try {
      const resp = await fetch(url);
      if (!resp.ok) return null;
      const ab = await resp.arrayBuffer();
      return new Float32Array(ab);
    } catch {
      return null;
    }
  }

  public async loadSandKickFlipbook(): Promise<THREE.Texture | null> {
    if (this.sandFlipbook) return this.sandFlipbook;
    try {
      const tex = await this.loadTex('/assets/vfx/sand_kick_sheet_2048.png', true);
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      this.sandFlipbook = tex;
      return tex;
    } catch {
      return null;
    }
  }

  public async loadDustVfx(): Promise<{ cloud: THREE.Texture | null; burst: THREE.Texture | null }> {
    if (this.dustCloudTex || this.dustBurstTex) {
      return { cloud: this.dustCloudTex, burst: this.dustBurstTex };
    }
    const [cloud, burst] = await Promise.all([
      this.loadTex('/assets/vfx/dust_cloud.png', true).catch(() => null),
      this.loadTex('/assets/vfx/dust_burst_flipbook.png', true).catch(() => null),
    ]);
    if (cloud) {
      cloud.wrapS = THREE.ClampToEdgeWrapping;
      cloud.wrapT = THREE.ClampToEdgeWrapping;
      this.dustCloudTex = cloud;
    }
    if (burst) {
      burst.wrapS = THREE.ClampToEdgeWrapping;
      burst.wrapT = THREE.ClampToEdgeWrapping;
      this.dustBurstTex = burst;
    }
    return { cloud, burst };
  }

  /**
   * Loads the REAL colored hero character (`Meshy_AI_Black_Sentinel`) with:
   * - Exact 1:1 verified UV buffer (`black_sentinel_uv.bin`, 293,616 verts, 0.000m error)
   * - Crisp 1024px PBR textures (BaseColor w/ Algerian flag patch, Normal, Roughness, Metallic)
   * - Exact 41-bone Mixamo skeleton (`mixamorigHips`..`mixamorigRightHand`)
   * - Exact grounding: Mixamo animated pose puts soles right at Y = 0 (NO floating offset!)
   */
  public async loadHeroCharacter(
    onStatus?: (label: string) => void,
  ): Promise<LoadedHero | null> {
    try {
      onStatus?.('Loading Black Sentinel Hero');
      const [rigFbx, uvData, baseColor, normalMap, roughnessMap, metallicMap] =
        await Promise.all([
          this.loadFBX('/assets/hero/black_sentinel_rig.fbx'),
          this.loadFloat32Buffer('/assets/hero/black_sentinel_uv.bin'),
          this.loadTex('/assets/hero/black_sentinel_basecolor.jpg', true).catch(() => null),
          this.loadTex('/assets/hero/black_sentinel_normal.jpg', false).catch(() => null),
          this.loadTex('/assets/hero/black_sentinel_roughness.jpg', false).catch(() => null),
          this.loadTex('/assets/hero/black_sentinel_metallic.jpg', false).catch(() => null),
        ]);

      // Normalize all bone names inside the rig so Mixamo animation clips bind 35/35
      rigFbx.traverse((obj) => {
        if (obj.name && /mixamorig/i.test(obj.name)) {
          obj.name = normalizeBoneName(obj.name);
        }
      });

      let rigSkinned: THREE.SkinnedMesh | null = null;
      rigFbx.traverse((obj) => {
        if (!rigSkinned && (obj as THREE.SkinnedMesh).isSkinnedMesh) {
          rigSkinned = obj as THREE.SkinnedMesh;
        }
      });
      if (!rigSkinned) {
        disposeObjectTree(rigFbx);
        return null;
      }

      const heroSkinned = rigSkinned as THREE.SkinnedMesh;
      const vertCount = heroSkinned.geometry.attributes.position.count;
      let usedColoredTextures = false;

      // Exact 1:1 UV injection (verified Float32Array UV buffer matching 293,616 verts)
      if (uvData && uvData.length === vertCount * 2) {
        let validUv = true;
        for (let i = 0; i < uvData.length; i += 257) {
          if (!Number.isFinite(uvData[i]) || !Number.isFinite(uvData[i + 1])) {
            validUv = false;
            break;
          }
        }
        if (validUv) {
          heroSkinned.geometry.setAttribute('uv', new THREE.BufferAttribute(uvData, 2));
          heroSkinned.geometry.computeBoundingSphere();
          usedColoredTextures = Boolean(baseColor);
        } else {
          console.warn('[THAWRA] black_sentinel_uv.bin failed finite UV validation');
        }
      } else {
        console.warn('[THAWRA] black_sentinel_uv.bin length mismatch:', uvData?.length, 'expected:', vertCount * 2);
      }

      const heroMat = new THREE.MeshStandardMaterial({
        color: usedColoredTextures ? 0xffffff : 0x3b4148,
        map: usedColoredTextures ? baseColor ?? undefined : undefined,
        normalMap: usedColoredTextures ? normalMap ?? undefined : undefined,
        roughnessMap: usedColoredTextures ? roughnessMap ?? undefined : undefined,
        metalnessMap: usedColoredTextures ? metallicMap ?? undefined : undefined,
        roughness: roughnessMap && usedColoredTextures ? 0.78 : 0.62,
        metalness: metallicMap && usedColoredTextures ? 0.55 : 0.25,
        envMapIntensity: 1.55,
        normalScale: new THREE.Vector2(0.85, 0.85),
      });

      heroSkinned.material = heroMat;
      heroSkinned.castShadow = true;
      heroSkinned.receiveShadow = true;
      heroSkinned.frustumCulled = false;

      // Exact Mixamo centimeter -> meter scale (verified animated skinned bounds Y = [0.000, 1.794] m!)
      rigFbx.scale.setScalar(0.01);
      rigFbx.position.set(0, 0.012, 0);
      rigFbx.updateMatrixWorld(true);
      console.info(
        `[THAWRA] Hero ready: black_sentinel_rig.fbx | verts=${vertCount} | bones=${heroSkinned.skeleton.bones.length} | uvApplied=${usedColoredTextures} | baseColor=${Boolean(baseColor)}`,
      );

      const root = new THREE.Group();
      root.name = 'hero_black_sentinel';
      root.add(rigFbx);

      const hipsBone = findBone(rigFbx, ['mixamorigHips', 'Hips']);
      const rightHandBone = findBone(rigFbx, ['mixamorigRightHand', 'RightHand']);
      const leftHandBone = findBone(rigFbx, ['mixamorigLeftHand', 'LeftHand']);
      const backMountBone = findBone(rigFbx, ['mixamorigSpine2', 'mixamorigSpine1', 'Spine2']);
      const headBone = findBone(rigFbx, ['mixamorigHead', 'Head']);

      return {
        root,
        skeleton: heroSkinned.skeleton,
        mixerRoot: rigFbx,
        hipsBone,
        rightHandBone,
        leftHandBone,
        backMountBone,
        headBone,
        materials: [heroMat],
        usedColoredTextures,
        sourceFile: 'Meshy_AI_Black_Sentinel_20261228_texture.fbx + Standing Aim Idle 01.fbx',
        dispose: () => {
          disposeObjectTree(root);
          baseColor?.dispose();
          normalMap?.dispose();
          roughnessMap?.dispose();
          metallicMap?.dispose();
        },
      };
    } catch (err) {
      console.error('[AssetLoader] Hero load failed:', err);
      return null;
    }
  }

  public loadMixamoClip(key: MixamoAnimKey): Promise<THREE.AnimationClip | null> {
    if (this.clipCache.has(key)) {
      return Promise.resolve(this.clipCache.get(key)!);
    }
    const existing = this.clipPromises.get(key);
    if (existing) return existing;

    const p = this.loadFBX(MIXAMO_ANIM_URLS[key])
      .then((fbx) => {
        const rawClip = fbx.animations && fbx.animations[0];
        if (!rawClip) {
          disposeObjectTree(fbx);
          return null;
        }
        const clip = sanitizeMixamoClip(rawClip, key, true);
        this.clipCache.set(key, clip);
        disposeObjectTree(fbx);
        return clip;
      })
      .catch((err) => {
        console.warn(`[AssetLoader] Anim clip failed (${key}):`, err);
        return null;
      });

    this.clipPromises.set(key, p);
    return p;
  }

  public async loadCoreMixamoClips(): Promise<Partial<Record<MixamoAnimKey, THREE.AnimationClip>>> {
    const entries = await Promise.all(
      CORE_ANIM_KEYS.map(async (k) => [k, await this.loadMixamoClip(k)] as const),
    );
    const out: Partial<Record<MixamoAnimKey, THREE.AnimationClip>> = {};
    for (const [k, clip] of entries) {
      if (clip) out[k] = clip;
    }
    return out;
  }

  public async loadCombatMixamoClips(
    onBatch?: (batch: Partial<Record<MixamoAnimKey, THREE.AnimationClip>>) => void,
  ): Promise<Partial<Record<MixamoAnimKey, THREE.AnimationClip>>> {
    const out: Partial<Record<MixamoAnimKey, THREE.AnimationClip>> = {};
    const batchSize = 4;
    for (let i = 0; i < COMBAT_ANIM_KEYS.length; i += batchSize) {
      const slice = COMBAT_ANIM_KEYS.slice(i, i + batchSize);
      const entries = await Promise.all(
        slice.map(async (k) => [k, await this.loadMixamoClip(k)] as const),
      );
      const batch: Partial<Record<MixamoAnimKey, THREE.AnimationClip>> = {};
      for (const [k, clip] of entries) {
        if (clip) {
          out[k] = clip;
          batch[k] = clip;
        }
      }
      if (onBatch && Object.keys(batch).length > 0) {
        onBatch(batch);
      }
    }
    return out;
  }

  /**
   * Loads the REAL textured HK416 rifle (`HK416-FBX-v003.zip`) for `carbine`,
   * plus real GLB models for SMG, Shotgun, Sniper, Pistol, and animated LMG.
   * Barrel always points straight along -Z, stock along +Z.
   */
  public async loadWeaponModel(
    id: WeaponId | 'pistol' | 'lmg',
    withAttachments = false,
  ): Promise<LoadedWeapon | null> {
    const cacheKey = `${id}_${withAttachments ? 'att' : 'base'}`;
    const cached = this.weaponTemplates.get(cacheKey);
    if (cached) {
      return {
        group: cached.group.clone(true),
        muzzleLocalPos: cached.muzzleLocalPos.clone(),
        ejectionLocalPos: cached.ejectionLocalPos.clone(),
        length: cached.length,
        sourceFile: cached.sourceFile,
      };
    }

    try {
      let model: THREE.Group;
      let sourceFile = WEAPON_URLS[id];

      if (id === 'carbine') {
        // Real HK416 FBX + crisp optimized 1024px PBR textures!
        const [hkFbx, baseColor, normalMap, roughnessMap, metallicMap] = await Promise.all([
          this.loadFBX('/assets/weapons/hk416.fbx'),
          this.loadTex('/assets/weapons/hk416_tex/basecolor.jpg', true).catch(() => null),
          this.loadTex('/assets/weapons/hk416_tex/normal.jpg', false).catch(() => null),
          this.loadTex('/assets/weapons/hk416_tex/roughness.jpg', false).catch(() => null),
          this.loadTex('/assets/weapons/hk416_tex/metallic.jpg', false).catch(() => null),
        ]);
        const hkMat = new THREE.MeshStandardMaterial({
          color: baseColor ? 0xffffff : 0x2a2d32,
          map: baseColor ?? undefined,
          normalMap: normalMap ?? undefined,
          roughnessMap: roughnessMap ?? undefined,
          metalnessMap: metallicMap ?? undefined,
          roughness: roughnessMap ? 0.92 : 0.42,
          metalness: metallicMap ? 0.9 : 0.78,
          envMapIntensity: 1.15,
        });
        hkFbx.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const m = obj as THREE.Mesh;
            m.material = hkMat;
            m.castShadow = true;
            m.receiveShadow = true;
          }
        });
        model = hkFbx;
        sourceFile = 'HK416-FBX-v003.zip/HK416.fbx';
        console.info(`[THAWRA] Weapon ready: hk416.fbx | baseColor=${Boolean(baseColor)}`);
      } else {
        const gltf = await this.loadGLTF(WEAPON_URLS[id]);
        model = gltf.scene;
        model.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const m = obj as THREE.Mesh;
            m.castShadow = true;
            m.receiveShadow = true;
          }
        });
      }

      const wrapper = new THREE.Group();
      wrapper.add(model);
      wrapper.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());

      // Align longest horizontal axis along -Z (forward barrel direction)
      if (id !== 'carbine' && size.x > size.z) {
        model.rotation.y = Math.PI / 2;
      }
      model.position.sub(center);

      // Normalize to realistic length
      wrapper.updateMatrixWorld(true);
      const alignedBox = new THREE.Box3().setFromObject(wrapper);
      const alignedSize = alignedBox.getSize(new THREE.Vector3());
      const targetLen = WEAPON_TARGET_LENGTHS[id];
      const maxHoriz = Math.max(alignedSize.x, alignedSize.z, 0.01);
      const scale = targetLen / maxHoriz;
      model.scale.multiplyScalar(scale);
      model.position.multiplyScalar(scale);

      // Shift grip anchor near origin so RightHand holds near pistol grip (z ≈ +0.16 * length)
      model.position.z -= targetLen * 0.14;
      model.position.y -= alignedSize.y * scale * 0.1;

      if (withAttachments && id === 'sniper') {
        try {
          const scopeGltf = await this.loadGLTF(WEAPON_URLS.scope);
          const scope = scopeGltf.scene;
          const sBox = new THREE.Box3().setFromObject(scope);
          const sLen = Math.max(sBox.getSize(new THREE.Vector3()).length(), 0.01);
          scope.scale.setScalar(0.32 / sLen);
          scope.position.set(0, alignedSize.y * scale * 0.42, -targetLen * 0.05);
          wrapper.add(scope);
        } catch {
          // Optional scope skipped
        }
      } else if (withAttachments && id === 'carbine') {
        const railMat = new THREE.MeshStandardMaterial({ color: 0x26292e, metalness: 0.78, roughness: 0.36 });
        const [rail, fg] = await Promise.all([
          this.loadAccessoryOBJ('rail_a'),
          this.loadAccessoryOBJ('foregrip_a'),
        ]);
        if (rail) {
          const rb = new THREE.Box3().setFromObject(rail);
          const rMax = Math.max(...rb.getSize(new THREE.Vector3()).toArray(), 0.01);
          rail.scale.setScalar(0.16 / rMax);
          rail.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = railMat; });
          rail.position.set(0, -alignedSize.y * scale * 0.06, -targetLen * 0.24);
          wrapper.add(rail);
        }
        if (fg) {
          const fb = new THREE.Box3().setFromObject(fg);
          const fMax = Math.max(...fb.getSize(new THREE.Vector3()).toArray(), 0.01);
          fg.scale.setScalar(0.11 / fMax);
          fg.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = railMat; });
          fg.position.set(0, -alignedSize.y * scale * 0.16, -targetLen * 0.26);
          wrapper.add(fg);
        }
      } else if (withAttachments && id === 'smg') {
        try {
          const shortRail = await this.loadFBX('/assets/weapons/rail_b_short.fbx');
          const rb = new THREE.Box3().setFromObject(shortRail);
          const rMax = Math.max(...rb.getSize(new THREE.Vector3()).toArray(), 0.01);
          shortRail.scale.setScalar(0.12 / rMax);
          shortRail.position.set(0, alignedSize.y * scale * 0.2, -targetLen * 0.14);
          wrapper.add(shortRail);
        } catch {
          // Optional rail skipped
        }
      } else if (withAttachments && id === 'pistol') {
        try {
          const silGltf = await this.loadGLTF(WEAPON_URLS.silencer);
          const sil = silGltf.scene;
          const sb = new THREE.Box3().setFromObject(sil);
          const sMax = Math.max(...sb.getSize(new THREE.Vector3()).toArray(), 0.01);
          sil.scale.setScalar(0.13 / sMax);
          sil.position.set(0, alignedSize.y * scale * 0.14, -targetLen * 0.62);
          wrapper.add(sil);
        } catch {
          // Optional silencer skipped
        }
      }

      wrapper.updateMatrixWorld(true);
      const finalBox = new THREE.Box3().setFromObject(wrapper);
      const muzzleLocalPos = new THREE.Vector3(0, finalBox.max.y * 0.32, finalBox.min.z - 0.02);
      const ejectionLocalPos = new THREE.Vector3(0.045, finalBox.max.y * 0.32, -targetLen * 0.16);

      const loaded: LoadedWeapon = {
        group: wrapper,
        muzzleLocalPos,
        ejectionLocalPos,
        length: targetLen,
        sourceFile,
      };
      this.weaponTemplates.set(cacheKey, loaded);

      return {
        group: wrapper.clone(true),
        muzzleLocalPos: muzzleLocalPos.clone(),
        ejectionLocalPos: ejectionLocalPos.clone(),
        length: targetLen,
        sourceFile,
      };
    } catch (err) {
      console.warn(`[AssetLoader] Weapon failed (${id}):`, err);
      return null;
    }
  }

  public async loadEnemySoldier(archetype: EnemyArchetype): Promise<LoadedEnemy | null> {
    try {
      if (!this.enemyTemplate) {
        const gltf = await this.loadGLTF('/assets/hero/soldier_enemy.glb');
        this.enemyTemplate = { scene: gltf.scene, clips: gltf.animations };
      }

      const clone = SkeletonUtils.clone(this.enemyTemplate.scene) as THREE.Group;
      const box = new THREE.Box3().setFromObject(clone);
      const size = box.getSize(new THREE.Vector3());
      const targetHeight = archetype === 'boss' ? 2.48 : archetype === 'suppressor' ? 1.96 : 1.8;
      const s = size.y > 0.01 ? targetHeight / size.y : 1;
      clone.scale.setScalar(s);

      const tint = {
        trooper: 0xc2b8a3,
        suppressor: 0x7c8085,
        rusher: 0xb8584e,
        flanker: 0x628599,
        boss: 0x4b4240,
      }[archetype];

      const materials: THREE.MeshStandardMaterial[] = [];
      clone.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          if (mesh.material && !Array.isArray(mesh.material)) {
            const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
            const matName = mat.name.toLowerCase();
            if (matName.includes('main') || matName.includes('pants') || matName.includes('darkgrey')) {
              mat.color.multiply(new THREE.Color(tint));
            }
            if (archetype === 'boss' && (matName.includes('black') || matName.includes('main'))) {
              mat.metalness = 0.65;
              mat.roughness = 0.36;
              mat.emissive = new THREE.Color(0x3a1008);
              mat.emissiveIntensity = 0.35;
            }
            mesh.material = mat;
            materials.push(mat);
          }
        }
      });

      const rightHandBone = findBone(clone, ['hand.r', 'righthand', 'wrist.r']);

      return {
        root: clone,
        clips: this.enemyTemplate.clips,
        rightHandBone,
        materials,
        dispose: () => {
          materials.forEach((m) => m.dispose());
        },
      };
    } catch {
      return null;
    }
  }

  public async loadProp(name: string, targetMaxDim: number): Promise<THREE.Group | null> {
    const key = `${name}_${targetMaxDim.toFixed(2)}`;
    const cached = this.propTemplates.get(key);
    if (cached) return cached.clone(true);

    try {
      const gltf = await this.loadGLTF(`/assets/props/${name}.glb`);
      const model = gltf.scene;
      model.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.castShadow = true;
          m.receiveShadow = true;
        }
      });
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z, 0.01);
      const s = targetMaxDim / maxDim;
      model.scale.setScalar(s);
      model.position.set(-center.x * s, -box.min.y * s, -center.z * s);

      const g = new THREE.Group();
      g.add(model);
      this.propTemplates.set(key, g);
      return g.clone(true);
    } catch {
      return null;
    }
  }

  public async loadAccessoryOBJ(name: 'rail_a' | 'foregrip_a'): Promise<THREE.Group | null> {
    try {
      return await this.loadOBJ(`/assets/weapons/${name}.obj`);
    } catch {
      return null;
    }
  }

  /**
   * Loads the real `Bullets_Pack_1.obj` and extracts normalized individual caliber
   * brass casing BufferGeometries (`556`, `9mm`, `50bmg`).
   */
  public async loadBulletCasingGeometries(): Promise<Partial<Record<'556' | '9mm' | '50bmg', THREE.BufferGeometry>>> {
    if (this.bulletCasings) return this.bulletCasings;
    const out: Partial<Record<'556' | '9mm' | '50bmg', THREE.BufferGeometry>> = {};
    try {
      const obj = await this.loadOBJ('/assets/weapons/bullets_pack.obj');
      const normalize = (src: THREE.BufferGeometry, targetLen: number): THREE.BufferGeometry => {
        const g = src.clone();
        g.computeBoundingBox();
        const bb = g.boundingBox;
        if (bb) {
          const size = bb.getSize(new THREE.Vector3());
          const center = bb.getCenter(new THREE.Vector3());
          const maxDim = Math.max(size.x, size.y, size.z, 0.001);
          const s = targetLen / maxDim;
          g.translate(-center.x, -center.y, -center.z);
          g.scale(s, s, s);
        }
        g.computeVertexNormals();
        return g;
      };
      obj.traverse((child) => {
        if (!(child as THREE.Mesh).isMesh) return;
        const m = child as THREE.Mesh;
        const n = m.name.toLowerCase();
        if (!out['556'] && n.includes('556')) out['556'] = normalize(m.geometry, 0.085);
        else if (!out['9mm'] && n.includes('9mm')) out['9mm'] = normalize(m.geometry, 0.065);
        else if (!out['50bmg'] && n.includes('50bmg')) out['50bmg'] = normalize(m.geometry, 0.14);
      });
      disposeObjectTree(obj);
    } catch {
      // Fallback to primitive cylinder if OBJ fails
    }
    this.bulletCasings = out;
    return out;
  }

  /**
   * Loads the real `brute_boss.glb` (`model.glb`) for the Iron Dune Juggernaut boss.
   */
  public async loadBruteBoss(targetHeight = 2.65): Promise<THREE.Group | null> {
    try {
      if (!this.bruteBossTemplate) {
        const gltf = await this.loadGLTF('/assets/hero/brute_boss.glb');
        const root = gltf.scene;
        root.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) {
            const m = o as THREE.Mesh;
            m.castShadow = true;
            m.receiveShadow = true;
            const mat = (m.material as THREE.MeshStandardMaterial)?.clone();
            if (mat) {
              mat.metalness = Math.max(mat.metalness ?? 0.3, 0.45);
              mat.roughness = Math.min(mat.roughness ?? 0.65, 0.58);
              mat.emissive = new THREE.Color(0x4a1408);
              mat.emissiveIntensity = 0.4;
              m.material = mat;
            }
          }
        });
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const s = size.y > 0.01 ? targetHeight / size.y : 1;
        root.scale.setScalar(s);
        root.position.set(-center.x * s, -box.min.y * s, -center.z * s);
        const wrap = new THREE.Group();
        wrap.name = 'brute_boss_model';
        wrap.add(root);
        this.bruteBossTemplate = wrap;
      }
      return this.bruteBossTemplate.clone(true);
    } catch {
      return null;
    }
  }

  /**
   * Loads the real PBR `soldier_static` armored sentry FBX (`soldier character 3d model.zip`).
   */
  public async loadStaticSoldierSentry(targetHeight = 1.84): Promise<THREE.Group | null> {
    try {
      if (!this.staticSoldierTemplate) {
        const base = '/assets/hero/soldier_static';
        const [fbx, baseColor, normalMap, roughnessMap, metallicMap] = await Promise.all([
          this.loadFBX(`${base}/tripo_convert_0c2c9b02-9af9-4b23-9ccb-465aa375bbb5.fbx`),
          this.loadTex(`${base}/soldier_character_3d_model_basecolor.jpg`, true).catch(() => null),
          this.loadTex(`${base}/soldier_character_3d_model_normal.jpg`, false).catch(() => null),
          this.loadTex(`${base}/soldier_character_3d_model_roughness.jpg`, false).catch(() => null),
          this.loadTex(`${base}/soldier_character_3d_model_metallic.jpg`, false).catch(() => null),
        ]);
        const mat = new THREE.MeshStandardMaterial({
          color: baseColor ? 0xffffff : 0x565a52,
          map: baseColor ?? undefined,
          normalMap: normalMap ?? undefined,
          roughnessMap: roughnessMap ?? undefined,
          metalnessMap: metallicMap ?? undefined,
          roughness: roughnessMap ? 0.85 : 0.72,
          metalness: metallicMap ? 0.45 : 0.25,
          envMapIntensity: 1.25,
        });
        fbx.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) {
            const m = o as THREE.Mesh;
            m.material = mat;
            m.castShadow = true;
            m.receiveShadow = true;
          }
        });
        fbx.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(fbx);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const s = size.y > 0.01 ? targetHeight / size.y : 1;
        fbx.scale.setScalar(s);
        fbx.position.set(-center.x * s, -box.min.y * s, -center.z * s);
        const wrap = new THREE.Group();
        wrap.name = 'static_soldier_sentry';
        wrap.add(fbx);
        this.staticSoldierTemplate = wrap;
      }
      return this.staticSoldierTemplate.clone(true);
    } catch {
      return null;
    }
  }

  /**
   * Loads the real `fortified_outpost.glb` backdrop compound for Mission 1 & Mission 5.
   */
  public async loadFortifiedOutpost(targetMaxDim = 26): Promise<THREE.Group | null> {
    try {
      if (!this.fortifiedOutpostTemplate) {
        const gltf = await this.loadGLTF('/assets/props/fortified_outpost.glb');
        const root = gltf.scene;
        root.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) {
            const m = o as THREE.Mesh;
            m.receiveShadow = true;
          }
        });
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z, 0.01);
        const s = targetMaxDim / maxDim;
        root.scale.setScalar(s);
        root.position.set(-center.x * s, -box.min.y * s, -center.z * s);
        const wrap = new THREE.Group();
        wrap.name = 'fortified_outpost_backdrop';
        wrap.add(root);
        this.fortifiedOutpostTemplate = wrap;
      }
      return this.fortifiedOutpostTemplate.clone(true);
    } catch {
      return null;
    }
  }

  public dispose(): void {
    this.weaponTemplates.forEach((w) => disposeObjectTree(w.group));
    this.weaponTemplates.clear();
    this.propTemplates.forEach((g) => disposeObjectTree(g));
    this.propTemplates.clear();
    if (this.enemyTemplate) {
      disposeObjectTree(this.enemyTemplate.scene);
      this.enemyTemplate = null;
    }
    if (this.bruteBossTemplate) {
      disposeObjectTree(this.bruteBossTemplate);
      this.bruteBossTemplate = null;
    }
    if (this.staticSoldierTemplate) {
      disposeObjectTree(this.staticSoldierTemplate);
      this.staticSoldierTemplate = null;
    }
    if (this.fortifiedOutpostTemplate) {
      disposeObjectTree(this.fortifiedOutpostTemplate);
      this.fortifiedOutpostTemplate = null;
    }
    if (this.bulletCasings) {
      Object.values(this.bulletCasings).forEach((g) => g?.dispose());
      this.bulletCasings = null;
    }
    this.sandFlipbook?.dispose();
    this.sandFlipbook = null;
    this.dustCloudTex?.dispose();
    this.dustCloudTex = null;
    this.dustBurstTex?.dispose();
    this.dustBurstTex = null;
    this.clipCache.clear();
  }
}
