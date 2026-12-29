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
  rightHandBone: THREE.Object3D | null;
  backMountBone: THREE.Object3D | null;
  headBone: THREE.Object3D | null;
  materials: THREE.MeshStandardMaterial[];
  usedTexturedMesh: boolean;
  skinTransferRms: number;
  dispose: () => void;
}

export interface LoadedWeapon {
  group: THREE.Group;
  muzzleLocalPos: THREE.Vector3;
  length: number;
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
  'idle',
  'aimIdle',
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
  carbine: '/assets/weapons/assaultrifle.glb',
  smg: '/assets/weapons/smg.glb',
  shotgun: '/assets/weapons/shotgun.glb',
  sniper: '/assets/weapons/sniper.glb',
  pistol: '/assets/weapons/pistol.glb',
  lmg: '/assets/weapons/lmg_animated.glb',
  silencer: '/assets/weapons/silencer.glb',
  scope: '/assets/weapons/scope.glb',
};

const WEAPON_TARGET_LENGTHS: Record<WeaponId | 'pistol' | 'lmg', number> = {
  carbine: 0.88,
  smg: 0.58,
  shotgun: 0.94,
  sniper: 1.18,
  pistol: 0.25,
  lmg: 1.05,
};

function normalizeBoneName(raw: string): string {
  // Ensure consistent Mixamo prefix and strip FBX instance suffixes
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
 * Spatial-hash nearest-vertex skin-weight transfer.
 * Preserves the exact UVs, proportions, textures and normals of the textured hero mesh
 * while driving it with the real 42-bone Mixamo skeleton.
 */
function transferSkinWeights(
  targetGeo: THREE.BufferGeometry,
  sourceSkinned: THREE.SkinnedMesh,
  targetToSourceMatrix: THREE.Matrix4,
): { rmsError: number } | null {
  const srcPos = sourceSkinned.geometry.attributes.position as THREE.BufferAttribute | undefined;
  const srcSkinIdx = sourceSkinned.geometry.attributes.skinIndex as THREE.BufferAttribute | undefined;
  const srcSkinWt = sourceSkinned.geometry.attributes.skinWeight as THREE.BufferAttribute | undefined;
  const dstPos = targetGeo.attributes.position as THREE.BufferAttribute | undefined;
  if (!srcPos || !srcSkinIdx || !srcSkinWt || !dstPos) return null;

  // Build spatial grid over source vertices
  const cellSize = 0.06;
  const invCell = 1 / cellSize;
  const grid = new Map<string, number[]>();
  const keyOf = (ix: number, iy: number, iz: number) => `${ix},${iy},${iz}`;

  for (let i = 0; i < srcPos.count; i++) {
    const ix = Math.floor(srcPos.getX(i) * invCell);
    const iy = Math.floor(srcPos.getY(i) * invCell);
    const iz = Math.floor(srcPos.getZ(i) * invCell);
    const k = keyOf(ix, iy, iz);
    let arr = grid.get(k);
    if (!arr) {
      arr = [];
      grid.set(k, arr);
    }
    arr.push(i);
  }

  const outIdx = new Uint16Array(dstPos.count * 4);
  const outWt = new Float32Array(dstPos.count * 4);
  const tmpV = new THREE.Vector3();
  let sumSqDist = 0;
  let maxDist = 0;

  for (let i = 0; i < dstPos.count; i++) {
    tmpV.set(dstPos.getX(i), dstPos.getY(i), dstPos.getZ(i)).applyMatrix4(targetToSourceMatrix);
    const bx = Math.floor(tmpV.x * invCell);
    const by = Math.floor(tmpV.y * invCell);
    const bz = Math.floor(tmpV.z * invCell);

    let bestSrc = 0;
    let bestD2 = Infinity;

    // Expand search radius up to 2 cells (~12cm)
    for (let r = 0; r <= 2 && bestD2 > cellSize * cellSize * 0.25; r++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dy = -r; dy <= r; dy++) {
          for (let dz = -r; dz <= r; dz++) {
            if (r > 0 && Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) < r) continue;
            const bucket = grid.get(keyOf(bx + dx, by + dy, bz + dz));
            if (!bucket) continue;
            for (let b = 0; b < bucket.length; b++) {
              const s = bucket[b];
              const vx = srcPos.getX(s) - tmpV.x;
              const vy = srcPos.getY(s) - tmpV.y;
              const vz = srcPos.getZ(s) - tmpV.z;
              const d2 = vx * vx + vy * vy + vz * vz;
              if (d2 < bestD2) {
                bestD2 = d2;
                bestSrc = s;
              }
            }
          }
        }
      }
    }

    sumSqDist += bestD2;
    if (bestD2 > maxDist) maxDist = bestD2;

    const base = i * 4;
    outIdx[base] = srcSkinIdx.getX(bestSrc);
    outIdx[base + 1] = srcSkinIdx.getY(bestSrc);
    outIdx[base + 2] = srcSkinIdx.getZ(bestSrc);
    outIdx[base + 3] = srcSkinIdx.getW(bestSrc);

    const w0 = srcSkinWt.getX(bestSrc);
    const w1 = srcSkinWt.getY(bestSrc);
    const w2 = srcSkinWt.getZ(bestSrc);
    const w3 = srcSkinWt.getW(bestSrc);
    const wSum = w0 + w1 + w2 + w3 || 1;
    outWt[base] = w0 / wSum;
    outWt[base + 1] = w1 / wSum;
    outWt[base + 2] = w2 / wSum;
    outWt[base + 3] = w3 / wSum;
  }

  const rmsError = Math.sqrt(sumSqDist / Math.max(1, dstPos.count));
  targetGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(outIdx, 4));
  targetGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(outWt, 4));
  return { rmsError };
}

/**
 * Strip XZ horizontal root motion from Hips position tracks so movement stays
 * cleanly controlled by gameplay physics while preserving natural Y bounce.
 */
function sanitizeMixamoClip(clip: THREE.AnimationClip, clipName: string, lockRootXZ = true): THREE.AnimationClip {
  const tracks: THREE.KeyframeTrack[] = [];
  for (const rawTrack of clip.tracks) {
    const track = rawTrack.clone();
    // Normalize dot-separated bone name so FBX rig matches pack animation clips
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
      // Drop non-hip bone scale tracks that can distort Mixamo/Meshy proportions
      if (propPart === '.scale') {
        continue;
      }
      // Drop non-hip position tracks to prevent bone stretching across rigs
      if (propPart === '.position' && !/hips/i.test(bonePart)) {
        continue;
      }
    }
    tracks.push(track);
  }
  const clean = new THREE.AnimationClip(clipName, clip.duration, tracks);
  return clean;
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
   * Loads the primary hero character (`Meshy_AI_Black_Sentinel`) preserving
   * exact proportions, textures, and colors, bound to the 42-bone Mixamo skeleton.
   */
  public async loadHeroCharacter(targetHeight = 1.82): Promise<LoadedHero | null> {
    try {
      const [rigFbx, texturedFbx, baseColor, normalMap, roughnessMap, metallicMap] =
        await Promise.all([
          this.loadFBX('/assets/hero/black_sentinel_rig.fbx'),
          this.loadFBX('/assets/hero/black_sentinel_textured.fbx').catch(() => null),
          this.loadTex('/assets/hero/black_sentinel_basecolor.png', true).catch(() => null),
          this.loadTex('/assets/hero/black_sentinel_normal.png', false).catch(() => null),
          this.loadTex('/assets/hero/black_sentinel_roughness.png', false).catch(() => null),
          this.loadTex('/assets/hero/black_sentinel_metallic.png', false).catch(() => null),
        ]);

      // Normalize all bone names inside the rig so animation clips bind identically
      rigFbx.traverse((obj) => {
        if (obj.name && /mixamorig/i.test(obj.name)) {
          obj.name = normalizeBoneName(obj.name);
        }
      });

      // Find the rigged SkinnedMesh inside black_sentinel_rig.fbx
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
      const skeleton = heroSkinned.skeleton;
      rigFbx.updateMatrixWorld(true);

      // Compute rig scale to hit exact human target height (default 1.82m)
      const rigBox = new THREE.Box3().setFromObject(rigFbx);
      const rigSize = rigBox.getSize(new THREE.Vector3());
      const scale = rigSize.y > 0.001 ? targetHeight / rigSize.y : 0.01;
      rigFbx.scale.multiplyScalar(scale);
      rigFbx.updateMatrixWorld(true);

      const postBox = new THREE.Box3().setFromObject(rigFbx);
      const postCenter = postBox.getCenter(new THREE.Vector3());
      rigFbx.position.x -= postCenter.x;
      rigFbx.position.z -= postCenter.z;
      rigFbx.position.y -= postBox.min.y;

      const root = new THREE.Group();
      root.name = 'hero_black_sentinel';
      root.add(rigFbx);

      // Create authentic PBR material from Meshy textures
      const pbrMat = new THREE.MeshStandardMaterial({
        color: baseColor ? 0xffffff : 0x2a2f34,
        map: baseColor ?? undefined,
        normalMap: normalMap ?? undefined,
        roughnessMap: roughnessMap ?? undefined,
        metalnessMap: metallicMap ?? undefined,
        roughness: roughnessMap ? 1.0 : 0.62,
        metalness: metallicMap ? 1.0 : 0.25,
        envMapIntensity: 0.9,
      });

      const materials: THREE.MeshStandardMaterial[] = [pbrMat];
      let usedTexturedMesh = false;
      let skinTransferRms = 1;

      // Attempt exact UV-mapped textured mesh binding onto the Mixamo skeleton
      if (texturedFbx && baseColor) {
        let texMesh: THREE.Mesh | null = null;
        texturedFbx.traverse((obj) => {
          if (!texMesh && (obj as THREE.Mesh).isMesh) {
            texMesh = obj as THREE.Mesh;
          }
        });

        if (texMesh) {
          const tMesh = texMesh as THREE.Mesh;
          if (tMesh.geometry.attributes.uv) {
            texturedFbx.updateMatrixWorld(true);
            // Measure both meshes in local space of heroSkinned for accurate transfer
            const srcGeoBox = new THREE.Box3().setFromBufferAttribute(
              heroSkinned.geometry.attributes.position as THREE.BufferAttribute,
            );
            const dstGeoBox = new THREE.Box3().setFromBufferAttribute(
              tMesh.geometry.attributes.position as THREE.BufferAttribute,
            );
            const srcSize = srcGeoBox.getSize(new THREE.Vector3());
            const dstSize = dstGeoBox.getSize(new THREE.Vector3());
            const srcCenter = srcGeoBox.getCenter(new THREE.Vector3());
            const dstCenter = dstGeoBox.getCenter(new THREE.Vector3());

            // Compute uniform scale matching bounding height (no distortion!)
            const fitScale = dstSize.y > 0.0001 ? srcSize.y / dstSize.y : 1;
            const alignMat = new THREE.Matrix4()
              .makeTranslation(srcCenter.x, srcBoxMinY(srcGeoBox), srcCenter.z)
              .multiply(new THREE.Matrix4().makeScale(fitScale, fitScale, fitScale))
              .multiply(new THREE.Matrix4().makeTranslation(-dstCenter.x, -srcBoxMinY(dstGeoBox), -dstCenter.z));

            const transferredGeo = tMesh.geometry.clone();
            const transfer = transferSkinWeights(transferredGeo, heroSkinned, alignMat);

            if (transfer && transfer.rmsError < srcSize.y * 0.08) {
              // Transform geometry vertices cleanly into heroSkinned's exact local bind frame
              transferredGeo.applyMatrix4(alignMat);
              transferredGeo.computeBoundingBox();
              transferredGeo.computeBoundingSphere();

              const coloredSkinned = new THREE.SkinnedMesh(transferredGeo, pbrMat);
              coloredSkinned.name = 'hero_black_sentinel_textured';
              coloredSkinned.castShadow = true;
              coloredSkinned.receiveShadow = true;
              coloredSkinned.frustumCulled = false;
              coloredSkinned.bind(skeleton, heroSkinned.bindMatrix.clone());

              // Hide untextured proxy mesh and attach exact colored SkinnedMesh
              heroSkinned.parent?.add(coloredSkinned);
              heroSkinned.visible = false;

              usedTexturedMesh = true;
              skinTransferRms = transfer.rmsError;
            } else if (transfer) {
              skinTransferRms = transfer.rmsError;
            }
          }
        }
        disposeObjectTree(texturedFbx);
      }

      if (!usedTexturedMesh) {
        // Fallback: preserve rigged geometry with tactical dark-olive/amber material
        const fallbackMat = new THREE.MeshStandardMaterial({
          color: 0x3b443c,
          roughness: 0.56,
          metalness: 0.34,
          envMapIntensity: 0.9,
        });
        heroSkinned.material = fallbackMat;
        heroSkinned.castShadow = true;
        heroSkinned.receiveShadow = true;
        heroSkinned.frustumCulled = false;
        materials.push(fallbackMat);
      }

      // Add subtle grounded contact shadows cleanly by engine caller
      const rightHandBone = findBone(rigFbx, ['mixamorigRightHand', 'RightHand']);
      const backMountBone = findBone(rigFbx, ['mixamorigSpine2', 'mixamorigSpine1', 'Spine2']);
      const headBone = findBone(rigFbx, ['mixamorigHead', 'Head']);

      return {
        root,
        skeleton,
        mixerRoot: rigFbx,
        rightHandBone,
        backMountBone,
        headBone,
        materials,
        usedTexturedMesh,
        skinTransferRms,
        dispose: () => {
          disposeObjectTree(root);
          baseColor?.dispose();
          normalMap?.dispose();
          roughnessMap?.dispose();
          metallicMap?.dispose();
        },
      };
    } catch (err) {
      console.warn('[AssetLoader] Hero load failed, using procedural rig:', err);
      return null;
    }
  }

  /**
   * Loads a single Mixamo FBX animation clip, strips its redundant mesh immediately,
   * locks XZ root motion, and caches the lightweight AnimationClip.
   */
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
        // Keep vertical bob, lock horizontal XZ teleporting
        const clip = sanitizeMixamoClip(rawClip, key, true);
        this.clipCache.set(key, clip);
        disposeObjectTree(fbx);
        return clip;
      })
      .catch(() => null);

    this.clipPromises.set(key, p);
    return p;
  }

  /**
   * Loads core locomotion/shooting animations immediately, then streams Capoeira/melee/breakdance clips.
   */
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
   * Loads and caches a real weapon GLB normalized to realistic length with barrel along -Z.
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
        length: cached.length,
      };
    }

    try {
      const gltf = await this.loadGLTF(WEAPON_URLS[id]);
      const model = gltf.scene;
      model.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.castShadow = true;
          m.receiveShadow = true;
        }
      });

      const wrapper = new THREE.Group();
      wrapper.add(model);
      wrapper.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());

      // Align longest horizontal axis along -Z (forward barrel direction)
      const isXLonger = size.x > size.z;
      if (isXLonger) {
        model.rotation.y = Math.PI / 2;
      }
      model.position.sub(center);

      wrapper.updateMatrixWorld(true);
      const alignedBox = new THREE.Box3().setFromObject(wrapper);
      const alignedSize = alignedBox.getSize(new THREE.Vector3());
      const targetLen = WEAPON_TARGET_LENGTHS[id];
      const maxHoriz = Math.max(alignedSize.x, alignedSize.z, 0.01);
      const scale = targetLen / maxHoriz;
      wrapper.scale.setScalar(scale);

      // Attach optional real tactical scope & silencer GLBs to carbines/snipers
      if (withAttachments && (id === 'carbine' || id === 'sniper')) {
        try {
          if (id === 'sniper') {
            const scopeGltf = await this.loadGLTF(WEAPON_URLS.scope);
            const scope = scopeGltf.scene;
            scope.scale.setScalar(0.32 / Math.max(0.01, scale));
            scope.position.set(0, alignedSize.y * 0.48, alignedSize.z * 0.06);
            wrapper.add(scope);
          }
          const silGltf = await this.loadGLTF(WEAPON_URLS.silencer);
          const sil = silGltf.scene;
          sil.scale.setScalar(0.18 / Math.max(0.01, scale));
          sil.position.set(0, alignedSize.y * 0.08, -alignedSize.z * 0.56);
          wrapper.add(sil);
        } catch {
          // Optional attachments skipped if unavailable
        }
      }

      wrapper.updateMatrixWorld(true);
      const finalBox = new THREE.Box3().setFromObject(wrapper);
      const muzzleLocalPos = new THREE.Vector3(0, finalBox.max.y * 0.12, finalBox.min.z - 0.04);
      const loaded: LoadedWeapon = {
        group: wrapper,
        muzzleLocalPos,
        length: targetLen,
      };
      this.weaponTemplates.set(cacheKey, loaded);

      return {
        group: wrapper.clone(true),
        muzzleLocalPos: muzzleLocalPos.clone(),
        length: targetLen,
      };
    } catch {
      return null;
    }
  }

  /**
   * Loads the real rigged 43-bone animated enemy soldier GLB (`soldier_enemy.glb`).
   * Uses SkeletonUtils.clone so every enemy instance has an independent skeleton & AnimationMixer.
   */
  public async loadEnemySoldier(archetype: EnemyArchetype): Promise<LoadedEnemy | null> {
    try {
      if (!this.enemyTemplate) {
        const gltf = await this.loadGLTF('/assets/hero/soldier_enemy.glb');
        this.enemyTemplate = { scene: gltf.scene, clips: gltf.animations };
      }

      const clone = SkeletonUtils.clone(this.enemyTemplate.scene) as THREE.Group;
      const box = new THREE.Box3().setFromObject(clone);
      const size = box.getSize(new THREE.Vector3());
      const targetHeight = archetype === 'boss' ? 2.48 : archetype === 'suppressor' ? 1.96 : 1.78;
      const s = size.y > 0.01 ? targetHeight / size.y : 1;
      clone.scale.setScalar(s);

      // Tint materials subtly per role for instant tactical silhouette readability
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

  /**
   * Loads real GLB world/cover props (`truck`, `suv`, `barrel`, `crate_stack`, `wall_reinforced`, etc.).
   */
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
      const obj = await this.loadOBJ(`/assets/weapons/${name}.obj`);
      return obj;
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

function srcBoxMinY(box: THREE.Box3): number {
  return box.min.y;
}
