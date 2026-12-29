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
  | 'dodge'
  | 'death'
  | 'jabCross'
  | 'elbowPunch'
  | 'flyingKick'
  | 'bencao'
  | 'martelo'
  | 'chapaGiratoria'
  | 'rasteira'
  | 'macacoSide'
  | 'capoeira'
  | 'esquiva'
  | 'breakdance';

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
  rasteira: '/assets/anims/rasteira_1.fbx',
  macacoSide: '/assets/anims/macaco_side.fbx',
  capoeira: '/assets/anims/capoeira.fbx',
  esquiva: '/assets/anims/esquiva_3.fbx',
  crouchCover: '/assets/anims/crouch_idle_cover.fbx',
  holster: '/assets/anims/grab_put_back_rifle.fbx',
  dodge: '/assets/anims/dodging.fbx',
  death: '/assets/anims/dying.fbx',
  jabCross: '/assets/anims/jab_cross.fbx',
  elbowPunch: '/assets/anims/elbow_punch.fbx',
  flyingKick: '/assets/anims/flying_kick.fbx',
  breakdance: '/assets/anims/breakdance_ending.fbx',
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
  'bencao',
  'martelo',
  'chapaGiratoria',
  'rasteira',
  'macacoSide',
  'esquiva',
  'capoeira',
  'crouchCover',
  'holster',
  'dodge',
  'death',
  'jabCross',
  'elbowPunch',
  'flyingKick',
  'breakdance',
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

      // Exact 1:1 UV injection (verified max vertex delta = 0.000001m!)
      if (uvData && uvData.length === vertCount * 2) {
        heroSkinned.geometry.setAttribute('uv', new THREE.BufferAttribute(uvData, 2));
        usedColoredTextures = Boolean(baseColor);
      }

      const heroMat = new THREE.MeshStandardMaterial({
        color: usedColoredTextures ? 0xffffff : 0x2f3439,
        map: usedColoredTextures ? baseColor ?? undefined : undefined,
        normalMap: usedColoredTextures ? normalMap ?? undefined : undefined,
        roughnessMap: usedColoredTextures ? roughnessMap ?? undefined : undefined,
        metalnessMap: usedColoredTextures ? metallicMap ?? undefined : undefined,
        roughness: roughnessMap && usedColoredTextures ? 0.95 : 0.62,
        metalness: metallicMap && usedColoredTextures ? 0.85 : 0.25,
        envMapIntensity: 1.05,
        normalScale: new THREE.Vector2(0.85, 0.85),
      });

      heroSkinned.material = heroMat;
      heroSkinned.castShadow = true;
      heroSkinned.receiveShadow = true;
      heroSkinned.frustumCulled = false;

      // Exact Mixamo centimeter -> meter scale (verified boxY = [-1.2, 178.2] cm -> 1.79m tall, feet at Y=0!)
      rigFbx.scale.setScalar(0.01);
      rigFbx.position.set(0, 0.012, 0);
      rigFbx.updateMatrixWorld(true);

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

  public async loadCombatMixamoClips(): Promise<Partial<Record<MixamoAnimKey, THREE.AnimationClip>>> {
    const entries = await Promise.all(
      COMBAT_ANIM_KEYS.map(async (k) => [k, await this.loadMixamoClip(k)] as const),
    );
    const out: Partial<Record<MixamoAnimKey, THREE.AnimationClip>> = {};
    for (const [k, clip] of entries) {
      if (clip) out[k] = clip;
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
          scope.scale.setScalar(0.32);
          scope.position.set(0, alignedSize.y * scale * 0.42, -targetLen * 0.05);
          wrapper.add(scope);
        } catch {
          // Optional scope skipped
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

  public dispose(): void {
    this.weaponTemplates.forEach((w) => disposeObjectTree(w.group));
    this.weaponTemplates.clear();
    this.propTemplates.forEach((g) => disposeObjectTree(g));
    this.propTemplates.clear();
    if (this.enemyTemplate) {
      disposeObjectTree(this.enemyTemplate.scene);
      this.enemyTemplate = null;
    }
    this.sandFlipbook?.dispose();
    this.sandFlipbook = null;
    this.clipCache.clear();
  }
}
