import * as THREE from 'three';
import { EnvironmentTheme } from './types';

export interface MaterialLibrary {
  ground: THREE.MeshStandardMaterial;
  road: THREE.MeshStandardMaterial;
  sandbag: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  crate: THREE.MeshStandardMaterial;
  vehicleBody: THREE.MeshStandardMaterial;
  vehicleDark: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  rock: THREE.MeshStandardMaterial;
  metalDark: THREE.MeshStandardMaterial;
  metalTrim: THREE.MeshStandardMaterial;
  fortress: THREE.MeshStandardMaterial;
  barrel: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  skyDome: THREE.ShaderMaterial;
  dispose: () => void;
}

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function hexToRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function createGroundTexture(theme: EnvironmentTheme, baseHex: number, accentHex: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512);
  const [br, bg, bb] = hexToRgb(baseHex);
  const [ar, ag, ab] = hexToRgb(accentHex);

  ctx.fillStyle = `rgb(${br},${bg},${bb})`;
  ctx.fillRect(0, 0, 512, 512);

  if (theme === 'desert' || theme === 'convoy' || theme === 'fortress') {
    // Wind-blown sand ripples
    for (let y = 0; y < 512; y += 8) {
      const wave = Math.sin(y * 0.08) * 14;
      ctx.strokeStyle = `rgba(${ar},${ag},${ab},${0.16 + 0.08 * Math.sin(y * 0.14)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let x = 0; x <= 512; x += 32) {
        const dy = Math.sin((x + wave) * 0.04) * 3;
        if (x === 0) ctx.moveTo(x, y + dy);
        else ctx.lineTo(x, y + dy);
      }
      ctx.stroke();
    }
    // Grit speckles
    for (let i = 0; i < 3200; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const s = 1 + Math.random() * 2.2;
      const bright = Math.random() > 0.5 ? 25 : -25;
      ctx.fillStyle = `rgba(${Math.min(255, Math.max(0, br + bright))},${Math.min(255, Math.max(0, bg + bright))},${Math.min(255, Math.max(0, bb + bright))},0.35)`;
      ctx.fillRect(x, y, s, s);
    }
  } else if (theme === 'city') {
    // Cracked urban asphalt / tiles
    for (let i = 0; i < 3800; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const v = Math.floor(Math.random() * 34 - 17);
      ctx.fillStyle = `rgba(${Math.max(0, br + v)},${Math.max(0, bg + v)},${Math.max(0, bb + v)},0.45)`;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.strokeStyle = `rgba(${ar},${ag},${ab},0.4)`;
    ctx.lineWidth = 2;
    for (let i = 0; i < 16; i++) {
      ctx.beginPath();
      let x = Math.random() * 512;
      let y = Math.random() * 512;
      ctx.moveTo(x, y);
      for (let s = 0; s < 5; s++) {
        x += (Math.random() - 0.5) * 48;
        y += (Math.random() - 0.5) * 48;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else {
    // Bunker concrete floor panels with hazard edge marks
    ctx.strokeStyle = `rgba(${ar},${ag},${ab},0.85)`;
    ctx.lineWidth = 4;
    for (let p = 0; p < 512; p += 128) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, 512);
      ctx.moveTo(0, p);
      ctx.lineTo(512, p);
      ctx.stroke();
    }
    for (let i = 0; i < 1800; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.04})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  return tex;
}

function createBurlapTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);
  ctx.fillStyle = '#9c8561';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 4) {
    ctx.fillStyle = i % 8 === 0 ? 'rgba(65,48,30,0.22)' : 'rgba(210,190,150,0.16)';
    ctx.fillRect(0, i, 256, 2);
    ctx.fillRect(i, 0, 2, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createConcreteTexture(base = '#8f8b83'): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const shade = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(20,18,15,0.09)';
    ctx.fillStyle = shade;
    ctx.fillRect(x, y, 2 + Math.random() * 3, 2 + Math.random() * 3);
  }
  // Subtle grime at base
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(25,20,16,0.34)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createCrateTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);
  ctx.fillStyle = '#5c6648';
  ctx.fillRect(0, 0, 256, 256);
  // Slats
  ctx.strokeStyle = 'rgba(28,32,20,0.65)';
  ctx.lineWidth = 4;
  for (let y = 0; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  // Frame border
  ctx.strokeStyle = '#3c4330';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, 238, 238);
  // Diagonal brace
  ctx.beginPath();
  ctx.moveTo(18, 18);
  ctx.lineTo(238, 238);
  ctx.stroke();
  // Stencil stripe
  ctx.fillStyle = '#d6a449';
  ctx.fillRect(36, 114, 72, 16);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBarrelTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);
  ctx.fillStyle = '#a82c22';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#e5a93c';
  ctx.fillRect(0, 108, 256, 36);
  ctx.fillStyle = '#221e1c';
  ctx.fillRect(0, 96, 256, 10);
  ctx.fillRect(0, 146, 256, 10);
  // Wear streaks
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = 'rgba(30,22,18,0.18)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 24);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128);
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.62)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

export function createMaterialLibrary(
  theme: EnvironmentTheme,
  groundColor: number,
  groundAccent: number,
  skyTop: number,
  skyHorizon: number,
  maxAniso: number,
): MaterialLibrary {
  const groundTex = createGroundTexture(theme, groundColor, groundAccent);
  const burlapTex = createBurlapTexture();
  const concreteTex = createConcreteTexture(
    theme === 'bunker' ? '#585f66' : theme === 'fortress' ? '#7d6350' : '#968f82',
  );
  const crateTex = createCrateTexture();
  const barrelTex = createBarrelTexture();
  const shadowTex = createContactShadowTexture();

  [groundTex, burlapTex, concreteTex, crateTex, barrelTex].forEach((t) => {
    t.anisotropy = Math.min(8, maxAniso);
  });

  const ground = new THREE.MeshStandardMaterial({
    map: groundTex,
    roughness: theme === 'bunker' ? 0.72 : 0.94,
    metalness: theme === 'bunker' ? 0.12 : 0.02,
  });

  const road = new THREE.MeshStandardMaterial({
    color: theme === 'convoy' ? 0x3f3c3a : theme === 'city' ? 0x454341 : theme === 'bunker' ? 0x32363d : 0x7e6b52,
    roughness: 0.88,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const sandbag = new THREE.MeshStandardMaterial({
    map: burlapTex,
    roughness: 0.95,
    metalness: 0.0,
  });

  const concrete = new THREE.MeshStandardMaterial({
    map: concreteTex,
    roughness: 0.88,
    metalness: 0.05,
  });

  const crate = new THREE.MeshStandardMaterial({
    map: crateTex,
    roughness: 0.76,
    metalness: 0.12,
  });

  const vehicleBody = new THREE.MeshStandardMaterial({
    color: theme === 'city' ? 0x5c4c40 : theme === 'convoy' ? 0x7d7255 : 0x6f684e,
    roughness: 0.56,
    metalness: 0.42,
  });

  const vehicleDark = new THREE.MeshStandardMaterial({
    color: 0x252422,
    roughness: 0.85,
    metalness: 0.2,
  });

  const glass = new THREE.MeshStandardMaterial({
    color: 0x384654,
    roughness: 0.14,
    metalness: 0.85,
  });

  const rock = new THREE.MeshStandardMaterial({
    color: theme === 'convoy' ? 0x8b4d32 : theme === 'fortress' ? 0x6d5041 : 0x997954,
    roughness: 0.96,
    metalness: 0.02,
  });

  const metalDark = new THREE.MeshStandardMaterial({
    color: 0x2e3238,
    roughness: 0.42,
    metalness: 0.78,
  });

  const metalTrim = new THREE.MeshStandardMaterial({
    color: 0x968c7a,
    roughness: 0.34,
    metalness: 0.84,
  });

  const fortress = new THREE.MeshStandardMaterial({
    map: concreteTex,
    color: 0x8e6e58,
    roughness: 0.9,
    metalness: 0.08,
  });

  const barrel = new THREE.MeshStandardMaterial({
    map: barrelTex,
    roughness: 0.46,
    metalness: 0.52,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });

  const skyDome = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(skyTop) },
      bottomColor: { value: new THREE.Color(skyHorizon) },
      exponent: { value: 0.75 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 bottomColor;
      uniform float exponent;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        float t = pow(max(h, 0.0), exponent);
        gl_FragColor = vec4(mix(bottomColor, topColor, t), 1.0);
      }
    `,
  });

  return {
    ground,
    road,
    sandbag,
    concrete,
    crate,
    vehicleBody,
    vehicleDark,
    glass,
    rock,
    metalDark,
    metalTrim,
    fortress,
    barrel,
    contactShadow,
    skyDome,
    dispose: () => {
      [groundTex, burlapTex, concreteTex, crateTex, barrelTex, shadowTex].forEach((t) => t.dispose());
      [
        ground,
        road,
        sandbag,
        concrete,
        crate,
        vehicleBody,
        vehicleDark,
        glass,
        rock,
        metalDark,
        metalTrim,
        fortress,
        barrel,
        contactShadow,
        skyDome,
      ].forEach((m) => m.dispose());
    },
  };
}
