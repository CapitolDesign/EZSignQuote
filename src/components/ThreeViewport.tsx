import React, { useEffect, useRef, useState, useImperativeHandle, forwardRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createNoise2D } from 'simplex-noise';
import {
  ColorPlane,
  OuterEdgeProfile,
  SelectedAttachmentState,
  SupportBarRect,
} from '../types';
import { generatePrintedDecPatternDataUrl, isGreenScreen, sanitizePixel } from '../utils/svgPalette';

export interface AttachmentPlacementConfig {
  shape: 'round' | 'square' | 'glb';
  size: number;
  length: number;
  color: string;
  snapToBack: boolean;
  faceDir: 'front' | 'normal';
  glbUnit: 'in' | 'mm';
  glbBackImage: boolean;
}

export interface LoadedGlbModelInfo {
  signName: string;
  dimensions: { w: number; h: number; d: number };
  planes: ColorPlane[];
  returnColor?: string;
  returnMode?: 'match' | 'custom';
  returnName?: string;
  supportBars?: SupportBarRect[];
  racewayDepth?: number;
  racewayHeight?: number;
  racewayColor?: string;
  projectedImage?: HTMLImageElement;
}

export interface ThreeViewportRef {
  buildMeshFromImage: (
    image: HTMLImageElement,
    widthIn: number,
    heightIn: number,
    depthIn: number,
    colorPlanes: ColorPlane[],
    returnColor: string,
    returnMode: 'match' | 'custom',
    stepWallColor: 'neighbor' | 'surface',
    textureType: 'none' | 'wood' | 'pebble',
    invert: boolean,
    meshQuality: number,
    supportBars: SupportBarRect[],
    racewayDepth: number,
    racewayHeight: number,
    racewayColorMode: 'chroma' | 'custom',
    racewayColor: string,
    outerPerimIdx: number,
    outerEdgeProfile?: OuterEdgeProfile,
    outerEdgeSize?: number
  ) => void;
  updateOverlayTexture: (
    overlayImage: HTMLImageElement | null,
    widthIn: number,
    heightIn: number,
    depthIn: number,
    maxPlaneDepth?: number,
    overlayRes?: number
  ) => void;
  takeSnapshot: (transparentBg?: boolean) => string;
  exportGLTF: (
    modelName: string,
    includeTextures: boolean,
    colorPlanes: ColorPlane[],
    returnColor: string,
    returnName: string,
    supportBars: SupportBarRect[],
    racewayDepth: number,
    racewayHeight: number,
    racewayColorMode: 'chroma' | 'custom',
    racewayColor: string,
    widthIn: number,
    heightIn: number,
    baseImage: HTMLImageElement | null,
    includeOverlayInRender: boolean
  ) => Promise<void>;
  loadGlbOrGltfModel: (file: File) => Promise<LoadedGlbModelInfo | null>;
  loadCustomAttachmentGlb: (file: File) => Promise<string | null>;
  startPlaceAttachment: (config: AttachmentPlacementConfig) => void;
  cancelPlaceAttachment: () => void;
  snapBackImageModel: (size: number, unit: 'in' | 'mm') => boolean;
  dupSelectedAttachment: (offsetX: number) => void;
  delSelectedAttachment: () => void;
  rotateSelectedAttachment: (axis: 'x' | 'y' | 'z') => void;
  resetSelectedAttachment: (faceDir: 'front' | 'normal') => void;
  setSelectedAttachmentMirror: (axis: 'x' | 'y' | 'z', mirrored: boolean) => void;
  updatePlacementConfig: (config: AttachmentPlacementConfig) => void;
  resetCamera: () => void;
  setViewportBackground: (bg: 'studio' | 'black' | 'white' | 'gray' | 'chroma') => void;
  clearAttachments: () => void;
  resetModelScene: () => void;
  hasMesh: () => boolean;
}

interface Props {
  signName: string;
  brightness?: number;
  colorPlanes: ColorPlane[];
  hasBaseArtwork?: boolean;
  onSnapshotTaken?: (dataUrl: string) => void;
  onPlacementStateChange?: (isPlacing: boolean) => void;
  onSelectedAttachmentChange?: (selected: SelectedAttachmentState | null) => void;
  className?: string;
}

const simplexNoise2D = createNoise2D();
const simplex = {
  noise2D: (x: number, y: number) => simplexNoise2D(x, y),
};

function parseHexToRgb(hexStr: string): { r: number; g: number; b: number } {
  const clean = (hexStr || '#808080').replace('#', '').trim();
  const full = clean.length === 3
    ? `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`
    : clean.padEnd(6, '0');
  return {
    r: parseInt(full.substring(0, 2), 16) || 0,
    g: parseInt(full.substring(2, 4), 16) || 0,
    b: parseInt(full.substring(4, 6), 16) || 0,
  };
}

function sRgbChannelToLinear(c: number): number {
  const v = c / 255.0;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function hexToLinearRgb(hexStr: string): { r: number; g: number; b: number } {
  const { r, g, b } = parseHexToRgb(hexStr);
  return {
    r: sRgbChannelToLinear(r),
    g: sRgbChannelToLinear(g),
    b: sRgbChannelToLinear(b),
  };
}

function calculateSQFT(
  baseImage: HTMLImageElement | null,
  wIn: number,
  hIn: number,
  colorPlanes: ColorPlane[]
): { boxed: string; actual: string } {
  const boxedSQFT = (wIn * hIn) / 144;
  if (!baseImage || typeof document === 'undefined') {
    return { boxed: boxedSQFT.toFixed(2), actual: boxedSQFT.toFixed(2) };
  }

  const cvs = document.createElement('canvas');
  const ctx = cvs.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { boxed: boxedSQFT.toFixed(2), actual: boxedSQFT.toFixed(2) };

  const w = 300;
  const h = Math.max(1, Math.floor(300 * (baseImage.height / Math.max(1, baseImage.width))));
  cvs.width = w;
  cvs.height = h;
  ctx.drawImage(baseImage, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h).data;
  const totalPixels = w * h;
  const matchPalette = colorPlanes.map(p => parseHexToRgb(p.originalHex || p.hex));

  let activePixels = 0;
  for (let i = 0; i < imgData.length; i += 4) {
    const cleaned = sanitizePixel(imgData[i], imgData[i + 1], imgData[i + 2], imgData[i + 3]);
    if (!cleaned) continue;

    if (colorPlanes.length > 0) {
      let bestIndex = -1;
      let minDist = 999999;
      for (let j = 0; j < colorPlanes.length; j++) {
        if (colorPlanes[j].isPrintedDec) continue;
        const pc = matchPalette[j];
        const d = (cleaned.r - pc.r) ** 2 + (cleaned.g - pc.g) ** 2 + (cleaned.b - pc.b) ** 2;
        if (d < minDist) {
          minDist = d;
          bestIndex = j;
        }
      }
      if (bestIndex !== -1 && !colorPlanes[bestIndex].render) {
        continue;
      }
    }
    activePixels++;
  }

  const actualSQFT = boxedSQFT * (activePixels / Math.max(1, totalPixels));
  return { boxed: boxedSQFT.toFixed(2), actual: actualSQFT.toFixed(2) };
}

function createEdgeBevelBumpAndDiffuseMaps(
  width: number,
  height: number,
  planeIndices: Int8Array,
  isOutside: Uint8Array,
  colorPlanes: ColorPlane[],
  textureType: 'none' | 'wood' | 'pebble',
  signW: number,
  signH: number,
  planeDepths: number[],
  lowestDepth: number
): { bumpTex: THREE.CanvasTexture; diffuseTex: THREE.CanvasTexture; normTex: THREE.CanvasTexture } {
  const cvs = document.createElement('canvas');
  cvs.width = width;
  cvs.height = height;
  const ctx = cvs.getContext('2d')!;
  const bumpData = ctx.createImageData(width, height);
  const dst = bumpData.data;

  const diffCvs = document.createElement('canvas');
  diffCvs.width = width;
  diffCvs.height = height;
  const diffCtx = diffCvs.getContext('2d')!;
  const diffData = diffCtx.createImageData(width, height);
  const diffDst = diffData.data;

  const distMap = new Float32Array(width * height);
  const profileMap = new Uint8Array(width * height);

  const step = width >= 2048 ? 3 : width >= 1024 ? 2 : 1;
  const searchR = 8;

  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const idx = y * width + x;
      const plane = planeIndices[idx];
      if (plane === -1 || isOutside[idx] === 1) continue;

      const prof = colorPlanes[plane]?.profile || 'flat';
      if (prof === 'flat') continue;

      let minDist = 12;
      let isEdge = false;

      for (let dy = -searchR; dy <= searchR; dy += step) {
        for (let dx = -searchR; dx <= searchR; dx += step) {
          const nx = x + dx;
          const ny = y + dy;
          if (
            nx < 0 ||
            nx >= width ||
            ny < 0 ||
            ny >= height ||
            isOutside[ny * width + nx] === 1 ||
            planeIndices[ny * width + nx] !== plane
          ) {
            const d = Math.sqrt(dx * dx + dy * dy);
            if (d < minDist) minDist = d;
            isEdge = true;
          }
        }
      }

      if (isEdge && minDist < 8) {
        const val = minDist / 8.0;
        const pType = prof === 'prismatic' ? 2 : 1;
        for (let sy = 0; sy < step && y + sy < height; sy++) {
          for (let sx = 0; sx < step && x + sx < width; sx++) {
            const sIdx = (y + sy) * width + (x + sx);
            distMap[sIdx] = val;
            profileMap[sIdx] = pType;
          }
        }
      }
    }
  }

  for (let i = 0; i < distMap.length; i++) {
    const p = i * 4;
    const x = i % width;
    const y = Math.floor(i / width);
    const normX = x / width;
    const normY = y / height;

    const pIdx = planeIndices[i];
    const isLowestRecessed =
      pIdx !== -1 && isOutside[i] === 0 && Math.abs(planeDepths[pIdx] - lowestDepth) < 0.001;

    let bgNoise = 128;
    if (isLowestRecessed) {
      if (textureType === 'pebble') {
        const inchX = normX * signW;
        const inchY = normY * signH;
        const n =
          simplex.noise2D(inchX * 16.0, inchY * 16.0) +
          simplex.noise2D(inchX * 32.0, inchY * 32.0) * 0.5;
        bgNoise = Math.floor(Math.max(0, Math.min(255, 128 + n * 140)));
      } else if (textureType === 'wood') {
        const inchX = normX * signW;
        const inchY = normY * signH;
        const sizeScale = Math.max(0.75, Math.min(1.65, 36.0 / Math.max(1, signW)));
        const mainGrain = simplex.noise2D(inchX * 0.08 * sizeScale, inchY * 1.85 * sizeScale);
        const deepGroove = simplex.noise2D(inchX * 0.03 * sizeScale, inchY * 3.7 * sizeScale) * 0.65;
        const fineMicro = simplex.noise2D(inchX * 0.15 * sizeScale, inchY * 8.5 * sizeScale) * 0.35;
        const depthMod = simplex.noise2D(inchX * 0.04 * sizeScale, inchY * 0.3 * sizeScale) * 0.4 + 0.6;
        const grainCombined = (mainGrain + deepGroove + fineMicro) * depthMod;
        bgNoise = Math.floor(Math.max(0, Math.min(255, 128 + grainCombined * 165)));
      }
    }

    if (profileMap[i] === 0) {
      dst[p] = bgNoise;
      dst[p + 1] = bgNoise;
      dst[p + 2] = bgNoise;
      dst[p + 3] = 255;
    } else if (profileMap[i] === 2) {
      const val = Math.floor(distMap[i] * 255);
      dst[p] = val;
      dst[p + 1] = val;
      dst[p + 2] = val;
      dst[p + 3] = 255;
    } else {
      const val = Math.floor(Math.sin((distMap[i] * Math.PI) / 2) * 255);
      dst[p] = val;
      dst[p + 1] = val;
      dst[p + 2] = val;
      dst[p + 3] = 255;
    }

    if (isLowestRecessed && textureType === 'wood') {
      const grainFactor = (bgNoise - 128) / 128.0;
      const shade = Math.floor(Math.max(130, Math.min(255, 195 + grainFactor * 55)));
      diffDst[p] = shade;
      diffDst[p + 1] = shade;
      diffDst[p + 2] = shade;
      diffDst[p + 3] = 255;
    } else if (isLowestRecessed && textureType === 'pebble') {
      const pebFactor = (bgNoise - 128) / 128.0;
      const shade = Math.floor(Math.max(140, Math.min(255, 205 + pebFactor * 48)));
      diffDst[p] = shade;
      diffDst[p + 1] = shade;
      diffDst[p + 2] = shade;
      diffDst[p + 3] = 255;
    } else {
      diffDst[p] = 255;
      diffDst[p + 1] = 255;
      diffDst[p + 2] = 255;
      diffDst[p + 3] = 255;
    }
  }

  dst[0] = 128;
  dst[1] = 128;
  dst[2] = 128;
  dst[3] = 255;

  diffDst[0] = 255;
  diffDst[1] = 255;
  diffDst[2] = 255;
  diffDst[3] = 255;

  ctx.putImageData(bumpData, 0, 0);
  diffCtx.putImageData(diffData, 0, 0);

  const bumpTex = new THREE.CanvasTexture(cvs);
  bumpTex.wrapS = THREE.ClampToEdgeWrapping;
  bumpTex.wrapT = THREE.ClampToEdgeWrapping;
  bumpTex.minFilter = THREE.LinearMipmapLinearFilter;
  bumpTex.magFilter = THREE.LinearFilter;
  bumpTex.generateMipmaps = true;
  bumpTex.needsUpdate = true;

  const diffuseTex = new THREE.CanvasTexture(diffCvs);
  diffuseTex.colorSpace = THREE.SRGBColorSpace;
  diffuseTex.wrapS = THREE.ClampToEdgeWrapping;
  diffuseTex.wrapT = THREE.ClampToEdgeWrapping;
  diffuseTex.minFilter = THREE.LinearMipmapLinearFilter;
  diffuseTex.magFilter = THREE.LinearFilter;
  diffuseTex.generateMipmaps = true;
  diffuseTex.needsUpdate = true;

  const normCvs = document.createElement('canvas');
  normCvs.width = width;
  normCvs.height = height;
  const normCtx = normCvs.getContext('2d')!;
  const normImgData = normCtx.createImageData(width, height);
  const ndst = normImgData.data;

  const str = textureType === 'wood' ? 3.5 : textureType === 'pebble' ? 2.0 : 1.2;

  for (let ny = 0; ny < height; ny++) {
    for (let nx = 0; nx < width; nx++) {
      const nIdx = (ny * width + nx) * 4;
      const left = dst[(ny * width + Math.max(0, nx - 1)) * 4] / 255.0;
      const right = dst[(ny * width + Math.min(width - 1, nx + 1)) * 4] / 255.0;
      const top = dst[(Math.max(0, ny - 1) * width + nx) * 4] / 255.0;
      const bot = dst[(Math.min(height - 1, ny + 1) * width + nx) * 4] / 255.0;

      const dx = (right - left) * str;
      const dy = (bot - top) * str;
      const len = Math.sqrt(dx * dx + dy * dy + 1.0);

      ndst[nIdx] = Math.floor(((-dx / len) * 0.5 + 0.5) * 255);
      ndst[nIdx + 1] = Math.floor(((dy / len) * 0.5 + 0.5) * 255);
      ndst[nIdx + 2] = Math.floor(((1.0 / len) * 0.5 + 0.5) * 255);
      ndst[nIdx + 3] = 255;
    }
  }

  ndst[0] = 128;
  ndst[1] = 128;
  ndst[2] = 255;
  ndst[3] = 255;

  normCtx.putImageData(normImgData, 0, 0);

  const normTex = new THREE.CanvasTexture(normCvs);
  normTex.wrapS = THREE.ClampToEdgeWrapping;
  normTex.wrapT = THREE.ClampToEdgeWrapping;
  normTex.minFilter = THREE.LinearMipmapLinearFilter;
  normTex.magFilter = THREE.LinearFilter;
  normTex.generateMipmaps = true;
  normTex.needsUpdate = true;

  return { bumpTex, diffuseTex, normTex };
}

function getClosestQuarterPoint(val: number, min: number, totalDim: number): number {
  const q1 = min + totalDim * 0.25;
  const q2 = min + totalDim * 0.5;
  const q3 = min + totalDim * 0.75;
  const pts = [q1, q2, q3];
  const dists = pts.map(q => Math.abs(val - q));
  return pts[dists.indexOf(Math.min(...dists))];
}

function generateFrontProjection(mesh: THREE.Object3D): string | null {
  if (!mesh || typeof document === 'undefined') return null;
  mesh.updateMatrixWorld(true);
  const bbox = new THREE.Box3().setFromObject(mesh);
  const size = new THREE.Vector3();
  bbox.getSize(size);
  const center = new THREE.Vector3();
  bbox.getCenter(center);

  const w = 2048;
  let h = 2048;
  const camW = size.x || 1;
  const camH = size.y || 1;
  if (camW > 0 && camH > 0) {
    h = Math.max(100, Math.round(w * (camH / camW)));
  }

  const offRenderer = new THREE.WebGLRenderer({
    antialias: false,
    alpha: true,
    preserveDrawingBuffer: true,
  });
  offRenderer.setSize(w, h);
  offRenderer.outputColorSpace = THREE.SRGBColorSpace;

  const offScene = new THREE.Scene();
  const cloneMesh = mesh.clone(true);
  cloneMesh.position.set(0, 0, 0);

  cloneMesh.traverse((child: any) => {
    if (child.isMesh) {
      if (child.name === 'RACEWAY' || child.name === 'POLE' || child.name === 'RW_FLATTENED') {
        child.visible = false;
        return;
      }
      const hasVertCols = !!(child.geometry && child.geometry.attributes && child.geometry.attributes.color);
      let c: THREE.Color | number = 0xffffff;
      if (!hasVertCols && child.material) {
        const m = Array.isArray(child.material) ? child.material[0] : child.material;
        if (m?.color) c = m.color.clone();
      }
      child.material = new THREE.MeshBasicMaterial({
        vertexColors: hasVertCols,
        color: hasVertCols ? 0xffffff : c,
        side: THREE.FrontSide,
      });
    }
  });
  offScene.add(cloneMesh);

  const offCam = new THREE.OrthographicCamera(-camW / 2, camW / 2, camH / 2, -camH / 2, -1000, 1000);
  offCam.position.set(center.x, center.y, center.z + size.z + 10);
  offCam.lookAt(center.x, center.y, center.z);
  offCam.up.set(0, 1, 0);
  offCam.updateProjectionMatrix();

  offRenderer.render(offScene, offCam);
  const dataUrl = offRenderer.domElement.toDataURL('image/png');
  offRenderer.dispose();
  return dataUrl;
}

export const ThreeViewport = forwardRef<ThreeViewportRef, Props>(({
  signName,
  brightness = 1.0,
  colorPlanes,
  hasBaseArtwork = false,
  onSnapshotTaken,
  onPlacementStateChange,
  onSelectedAttachmentChange,
  className,
}, ref) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);

  const currentSignMeshRef = useRef<THREE.Object3D | null>(null);
  const overlayMeshRef = useRef<THREE.Mesh | null>(null);
  const maxMeshZRef = useRef<number>(2.0);
  const attachmentsGroupRef = useRef<THREE.Group>(new THREE.Group());
  const createdTexturesRef = useRef<THREE.Texture[]>([]);

  // Interactive attachment state refs
  const isPlacingRef = useRef<boolean>(false);
  const ghostAttachmentRef = useRef<any>(null);
  const activePoleRef = useRef<any>(null);
  const poleHelperRef = useRef<THREE.BoxHelper | null>(null);
  const loadedGlbSceneRef = useRef<THREE.Group | null>(null);
  const loadedGlbCleanSceneRef = useRef<THREE.Group | null>(null);
  const placementConfigRef = useRef<AttachmentPlacementConfig>({
    shape: 'round',
    size: 1,
    length: 1,
    color: '#ff0000',
    snapToBack: false,
    faceDir: 'front',
    glbUnit: 'in',
    glbBackImage: false,
  });

  const lightsRef = useRef<{
    ambient: THREE.AmbientLight;
    hemi: THREE.HemisphereLight;
    dir1: THREE.DirectionalLight;
    dir2: THREE.DirectionalLight;
    rim: THREE.DirectionalLight;
  } | null>(null);

  const [bgChoice, setBgChoice] = useState<'studio' | 'black' | 'white' | 'gray' | 'chroma'>('studio');
  const [isFlyAround, setIsFlyAround] = useState(false);
  const [isRippleVfx, setIsRippleVfx] = useState(false);
  const [showRippleMenu, setShowRippleMenu] = useState(false);
  const [rippleAmp, setRippleAmp] = useState(0.8);
  const [rippleFreq, setRippleFreq] = useState(0.18);
  const [rippleSpeed, setRippleSpeed] = useState(4.0);
  const [recordingStatus, setRecordingStatus] = useState<string | null>(null);
  const [includeKeyOnCopy, setIncludeKeyOnCopy] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState<'iso' | 'current' | null>(null);
  const [meshReady, setMeshReady] = useState(false);

  // Live animation refs so animate loop always sees current values without stale closures
  const isFlyAroundRef = useRef(false);
  const isRipplingRef = useRef(false);
  const flyTargetRef = useRef(new THREE.Vector3());
  const flyDistanceRef = useRef(50);

  // Pending video save state (matches EZModel 2-step or save picker)
  const pendingVideoRef = useRef<{ blob: Blob; fileName: string } | null>(null);
  const [pendingVideoReady, setPendingVideoReady] = useState(false);

  const rippleUniformsRef = useRef({
    uRippleTime: { value: 0 },
    uRippleEnabled: { value: 0 },
    uRippleAmp: { value: 0.8 },
    uRippleFreq: { value: 0.18 },
    uRippleSpeed: { value: 4.0 },
  });

  const animFrameIdRef = useRef<number>(0);
  const rippleStartTimeRef = useRef<number>(0);
  const flyAroundStartTimeRef = useRef<number>(0);

  const bgStyles: Record<string, { css: string; hex: number; fill: string }> = {
    studio: { css: 'radial-gradient(circle at 55% 45%, #2a221b 0%, #120e0c 100%)', hex: 0x181412, fill: '#1a1512' },
    black: { css: '#000000', hex: 0x000000, fill: '#000000' },
    white: { css: '#ffffff', hex: 0xffffff, fill: '#ffffff' },
    gray: { css: '#808080', hex: 0x808080, fill: '#808080' },
    chroma: { css: '#00ff00', hex: 0x00ff00, fill: '#00ff00' },
  };

  const applyRippleShader = (mat: THREE.Material) => {
    (mat as any).onBeforeCompile = (shader: any) => {
      shader.uniforms.uRippleTime = rippleUniformsRef.current.uRippleTime;
      shader.uniforms.uRippleEnabled = rippleUniformsRef.current.uRippleEnabled;
      shader.uniforms.uRippleAmp = rippleUniformsRef.current.uRippleAmp;
      shader.uniforms.uRippleFreq = rippleUniformsRef.current.uRippleFreq;
      shader.uniforms.uRippleSpeed = rippleUniformsRef.current.uRippleSpeed;
      shader.vertexShader = `
        uniform float uRippleTime;
        uniform float uRippleEnabled;
        uniform float uRippleAmp;
        uniform float uRippleFreq;
        uniform float uRippleSpeed;
      ` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        if (uRippleEnabled > 0.5) {
          float flagProgression = max(0.0, transformed.x + 30.0) / 60.0;
          float wavePrimary = sin((transformed.x * uRippleFreq) - (uRippleTime * uRippleSpeed)) * uRippleAmp;
          float waveSecondary = cos((transformed.y * uRippleFreq * 0.85) - (uRippleTime * uRippleSpeed * 0.7)) * (uRippleAmp * 0.35);
          transformed.z += (wavePrimary + waveSecondary) * max(0.15, flagProgression);
          transformed.y += cos((transformed.x * uRippleFreq * 1.2) - (uRippleTime * uRippleSpeed)) * (uRippleAmp * 0.12);
        }
        `
      );
    };
    mat.needsUpdate = true;
  };

  const notifySelectedAttachment = (obj: any | null) => {
    if (!onSelectedAttachmentChange) return;
    if (!obj) {
      onSelectedAttachmentChange(null);
      return;
    }
    onSelectedAttachmentChange({
      name: obj.name || 'POLE',
      isGLB: Boolean(obj.isGLB),
      mirrorX: obj.scale.x < 0,
      mirrorY: obj.scale.y < 0,
      mirrorZ: obj.scale.z < 0,
    });
  };

  const deselectPole = () => {
    const scene = sceneRef.current;
    if (poleHelperRef.current && scene) {
      scene.remove(poleHelperRef.current);
      poleHelperRef.current.geometry.dispose();
      (poleHelperRef.current.material as THREE.Material).dispose();
      poleHelperRef.current = null;
    }
    activePoleRef.current = null;
    notifySelectedAttachment(null);
  };

  const selectPole = (mesh: any) => {
    const scene = sceneRef.current;
    if (!scene) return;
    deselectPole();
    activePoleRef.current = mesh;
    const helper = new THREE.BoxHelper(mesh, 0xffeb3b);
    scene.add(helper);
    poleHelperRef.current = helper;
    notifySelectedAttachment(mesh);
  };

  const orientAttachment = (object: THREE.Object3D, worldNormal: THREE.Vector3, faceDirMode: 'front' | 'normal') => {
    const frontVec = new THREE.Vector3(0, 0, 1);
    let upVec = frontVec.clone();

    if (faceDirMode === 'normal') {
      upVec = Math.abs(worldNormal.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    } else if (Math.abs(worldNormal.dot(frontVec)) > 0.95) {
      upVec = new THREE.Vector3(0, 1, 0);
    }

    const zAxis = worldNormal.clone().normalize();
    const xAxis = new THREE.Vector3().crossVectors(upVec, zAxis).normalize();
    if (xAxis.lengthSq() < 0.001) xAxis.set(1, 0, 0);
    const yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis).normalize();

    const rotMatrix = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
    object.rotation.setFromRotationMatrix(rotMatrix);

    if (object.userData?.extraRot) {
      if (object.userData.extraRot.x) object.rotateX(object.userData.extraRot.x);
      if (object.userData.extraRot.y) object.rotateY(object.userData.extraRot.y);
      if (object.userData.extraRot.z) object.rotateZ(object.userData.extraRot.z);
    }
  };

  const buildGhostAttachment = (config: AttachmentPlacementConfig) => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (ghostAttachmentRef.current) {
      scene.remove(ghostAttachmentRef.current);
      if (ghostAttachmentRef.current.geometry) ghostAttachmentRef.current.geometry.dispose();
      if (ghostAttachmentRef.current.material) ghostAttachmentRef.current.material.dispose();
      ghostAttachmentRef.current = null;
    }

    const size = Math.max(0.1, config.size || 1.0);
    if (config.shape === 'glb' && loadedGlbSceneRef.current) {
      const ghost: any = loadedGlbSceneRef.current.clone();
      const unitMult = config.glbUnit === 'mm' ? 1 / 25.4 : 1.0;
      const finalScale = size * unitMult;
      ghost.scale.set(finalScale, finalScale, finalScale);
      ghost.visible = false;
      ghost.isGLB = true;
      scene.add(ghost);
      ghostAttachmentRef.current = ghost;
      return;
    }

    const inputDepth = Math.max(0.1, config.length || 1.0);
    const codeDepth = -inputDepth;
    const lin = hexToLinearRgb(config.color || '#ff0000');

    let geo: THREE.BufferGeometry;
    if (config.shape === 'square') {
      geo = new THREE.BoxGeometry(size, size, 1);
    } else {
      geo = new THREE.CylinderGeometry(size / 2, size / 2, 1, 32);
      geo.rotateX(Math.PI / 2);
    }
    const offset = codeDepth < 0 ? 0.5 : -0.5;
    geo.translate(0, 0, offset);

    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(lin.r, lin.g, lin.b),
      transparent: true,
      opacity: 0.6,
      roughness: 0.7,
    });
    const ghost: any = new THREE.Mesh(geo, mat);
    ghost.scale.z = Math.abs(codeDepth);
    ghost.visible = false;
    ghost.isGLB = false;
    scene.add(ghost);
    ghostAttachmentRef.current = ghost;
  };

  const initFlyAround = () => {
    const mesh = currentSignMeshRef.current;
    const controls = controlsRef.current;
    const camera = cameraRef.current;
    if (!camera || !controls) return;

    if (mesh) {
      mesh.updateMatrixWorld(true);
      const bbox = new THREE.Box3().setFromObject(mesh);
      bbox.getCenter(flyTargetRef.current);
    } else {
      flyTargetRef.current.copy(controls.target);
    }
    flyDistanceRef.current = Math.max(10, camera.position.distanceTo(flyTargetRef.current));
  };

  const getFlyCameraPosition = (timeSec: number, totalCycleSec = 15.0) => {
    const omega = ((timeSec % totalCycleSec) / totalCycleSec) * Math.PI * 2;
    const yaw = Math.sin(omega) * (Math.PI / 3);
    const pitch = Math.sin(2 * omega) * (Math.PI / 18);

    const dist = flyDistanceRef.current;
    const x = dist * Math.sin(yaw) * Math.cos(pitch);
    const y = dist * Math.sin(pitch);
    const z = dist * Math.cos(yaw) * Math.cos(pitch);
    return flyTargetRef.current.clone().add(new THREE.Vector3(x, y, z));
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(bgStyles[bgChoice].hex);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 1000);
    camera.position.set(24, -58, 48);
    camera.up.set(0, 0, 1);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    rendererRef.current = renderer;

    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, 1);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controlsRef.current = controls;

    const ambientLight = new THREE.AmbientLight(0xfff5ea, 0.22 * brightness);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0xffecd2, 0x1a1410, 0.35 * brightness);
    scene.add(hemiLight);

    const dirLight1 = new THREE.DirectionalLight(0xfff0dd, 1.1 * brightness);
    dirLight1.position.set(-25, 35, 45);
    dirLight1.castShadow = true;
    dirLight1.shadow.mapSize.set(2048, 2048);
    dirLight1.shadow.bias = -0.0001;
    scene.add(dirLight1);

    const dirLight2 = new THREE.DirectionalLight(0xffdfa0, 1.8 * brightness);
    dirLight2.position.set(35, 40, 20);
    scene.add(dirLight2);

    const rimLight = new THREE.DirectionalLight(0x90b0d0, 0.25 * brightness);
    rimLight.position.set(-30, -30, 25);
    scene.add(rimLight);

    lightsRef.current = {
      ambient: ambientLight,
      hemi: hemiLight,
      dir1: dirLight1,
      dir2: dirLight2,
      rim: rimLight,
    };

    scene.add(attachmentsGroupRef.current);

    const raycaster = new THREE.Raycaster();
    const mouseVec = new THREE.Vector2();

    const handlePointerMove = (e: PointerEvent) => {
      const mainMesh = currentSignMeshRef.current;
      const ghost = ghostAttachmentRef.current;
      if (!isPlacingRef.current || !mainMesh || !ghost) return;

      const rect = renderer.domElement.getBoundingClientRect();
      if (e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom) {
        mouseVec.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        mouseVec.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(mouseVec, camera);
        const intersects = raycaster.intersectObject(mainMesh, true);

        if (intersects.length > 0) {
          const extrusionDir = new THREE.Vector3(0, 0, 1);
          const normalMatrix = new THREE.Matrix3().getNormalMatrix(mainMesh.matrixWorld);
          let validHit: THREE.Intersection | null = null;
          let worldNormal: THREE.Vector3 | null = null;

          for (const hit of intersects) {
            const localNormal = hit.face ? hit.face.normal : new THREE.Vector3(0, 0, 1);
            const wn = localNormal.clone().applyMatrix3(normalMatrix).normalize();
            if (Math.abs(wn.dot(extrusionDir)) < 0.5) {
              validHit = hit;
              worldNormal = wn;
              worldNormal.z = 0;
              worldNormal.normalize();
              break;
            }
          }

          if (validHit && worldNormal) {
            const bbox = new THREE.Box3().setFromObject(mainMesh);
            const center = bbox.getCenter(new THREE.Vector3());
            const size = bbox.getSize(new THREE.Vector3());
            const toPoint = validHit.point.clone().sub(center);
            toPoint.z = 0;
            if (worldNormal.dot(toPoint) < 0) worldNormal.negate();

            ghost.visible = true;
            controls.enabled = false;

            const snapPoint = validHit.point.clone();
            const cfg = placementConfigRef.current;
            const halfSize = (cfg.size || 1.0) / 2;
            snapPoint.z = cfg.snapToBack ? bbox.min.z - halfSize : center.z;

            if (Math.abs(worldNormal.x) > Math.abs(worldNormal.y)) {
              snapPoint.y = getClosestQuarterPoint(snapPoint.y, bbox.min.y, size.y);
            } else {
              snapPoint.x = getClosestQuarterPoint(snapPoint.x, bbox.min.x, size.x);
            }
            snapPoint.add(worldNormal.clone().multiplyScalar(0.02));

            ghost.position.copy(snapPoint);
            if (!ghost.userData) ghost.userData = {};
            ghost.userData.worldNormal = worldNormal.clone();
            orientAttachment(ghost, worldNormal, cfg.faceDir);
            return;
          }
        }
      }

      ghost.visible = false;
      controls.enabled = true;
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;

      if (isPlacingRef.current) {
        const ghost = ghostAttachmentRef.current;
        if (ghost && ghost.visible) {
          const newPole: any = ghost.clone();
          if (!ghost.isGLB && ghost.material) {
            newPole.material = ghost.material.clone();
            newPole.material.opacity = 1.0;
            newPole.material.transparent = false;
          }
          newPole.name = ghost.isGLB ? 'GLB_ATTACH' : 'POLE';
          newPole.isGLB = ghost.isGLB;
          newPole.userData = {
            worldNormal: ghost.userData?.worldNormal ? ghost.userData.worldNormal.clone() : new THREE.Vector3(0, 0, 1),
            extraRot: { x: 0, y: 0, z: 0 },
          };
          attachmentsGroupRef.current.add(newPole);
          selectPole(newPole);
        }

        isPlacingRef.current = false;
        controls.enabled = true;
        if (ghost) ghost.visible = false;
        if (onPlacementStateChange) onPlacementStateChange(false);
        return;
      }

      const rect = renderer.domElement.getBoundingClientRect();
      mouseVec.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouseVec.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouseVec, camera);
      const intersects = raycaster.intersectObject(attachmentsGroupRef.current, true);

      if (intersects.length > 0) {
        let target: THREE.Object3D = intersects[0].object;
        while (target.parent && target.parent !== attachmentsGroupRef.current) {
          target = target.parent;
        }
        selectPole(target);
      } else {
        deselectPole();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if (e.key === 'Escape') {
        deselectPole();
        if (isPlacingRef.current) {
          isPlacingRef.current = false;
          if (ghostAttachmentRef.current) ghostAttachmentRef.current.visible = false;
          controls.enabled = true;
          if (onPlacementStateChange) onPlacementStateChange(false);
        }
      } else if (activePoleRef.current && !isPlacingRef.current) {
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
          e.preventDefault();
          const step = 0.1;
          if (e.key === 'ArrowLeft') activePoleRef.current.position.x -= step;
          if (e.key === 'ArrowRight') activePoleRef.current.position.x += step;
          if (e.key === 'ArrowUp') activePoleRef.current.position.y += step;
          if (e.key === 'ArrowDown') activePoleRef.current.position.y -= step;
          if (poleHelperRef.current) poleHelperRef.current.update();
        }
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);

    const animate = () => {
      animFrameIdRef.current = requestAnimationFrame(animate);
      const now = performance.now();

      if (isRipplingRef.current) {
        rippleUniformsRef.current.uRippleTime.value = (now - rippleStartTimeRef.current) / 1000;
      }

      if (isFlyAroundRef.current) {
        const elapsedSec = (now - flyAroundStartTimeRef.current) / 1000;
        const newPos = getFlyCameraPosition(elapsedSec, 15.0);
        camera.position.copy(newPos);
        camera.lookAt(flyTargetRef.current);
      } else {
        controls.update();
      }

      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container || !renderer || !camera) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    const resizeObserver = new ResizeObserver(() => handleResize());
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      cancelAnimationFrame(animFrameIdRef.current);
      if (renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
      createdTexturesRef.current.forEach(t => t.dispose());
      createdTexturesRef.current = [];
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    if (sceneRef.current) {
      sceneRef.current.background = new THREE.Color(bgStyles[bgChoice].hex);
    }
  }, [bgChoice]);

  useEffect(() => {
    if (!lightsRef.current) return;
    const b = Math.max(0.1, brightness);
    lightsRef.current.ambient.intensity = 0.22 * b;
    lightsRef.current.hemi.intensity = 0.35 * b;
    lightsRef.current.dir1.intensity = 1.1 * b;
    lightsRef.current.dir2.intensity = 1.8 * b;
    lightsRef.current.rim.intensity = 0.25 * b;
  }, [brightness]);

  const downloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  useImperativeHandle(ref, () => ({
    setViewportBackground(bg) {
      setBgChoice(bg);
    },
    hasMesh() {
      return Boolean(currentSignMeshRef.current);
    },
    resetCamera() {
      if (cameraRef.current && controlsRef.current) {
        cameraRef.current.position.set(24, -58, 48);
        cameraRef.current.up.set(0, 0, 1);
        controlsRef.current.target.set(0, 0, 1);
        controlsRef.current.update();
      }
    },
    clearAttachments() {
      deselectPole();
      const grp = attachmentsGroupRef.current;
      while (grp.children.length > 0) {
        const obj = grp.children[0] as any;
        grp.remove(obj);
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material && !obj.isGLB) obj.material.dispose();
      }
      isPlacingRef.current = false;
      if (ghostAttachmentRef.current) ghostAttachmentRef.current.visible = false;
      if (controlsRef.current) controlsRef.current.enabled = true;
      if (onPlacementStateChange) onPlacementStateChange(false);
    },
    resetModelScene() {
      const scene = sceneRef.current;
      deselectPole();

      if (currentSignMeshRef.current && scene) {
        scene.remove(currentSignMeshRef.current);
        currentSignMeshRef.current.traverse((c: any) => {
          if (c.geometry) c.geometry.dispose();
          if (c.material) {
            if (Array.isArray(c.material)) {
              c.material.forEach((m: any) => m?.dispose?.());
            } else {
              c.material.dispose?.();
            }
          }
        });
        currentSignMeshRef.current = null;
      }

      if (overlayMeshRef.current && scene) {
        scene.remove(overlayMeshRef.current);
        overlayMeshRef.current.geometry.dispose();
        const mat = overlayMeshRef.current.material as any;
        if (mat?.map) mat.map.dispose();
        if (mat) mat.dispose();
        overlayMeshRef.current = null;
      }

      createdTexturesRef.current.forEach(t => t?.dispose?.());
      createdTexturesRef.current = [];

      const grp = attachmentsGroupRef.current;
      while (grp.children.length > 0) {
        const obj = grp.children[0] as any;
        grp.remove(obj);
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material && !obj.isGLB) obj.material.dispose();
      }

      loadedGlbSceneRef.current = null;
      loadedGlbCleanSceneRef.current = null;
      isPlacingRef.current = false;
      if (ghostAttachmentRef.current) ghostAttachmentRef.current.visible = false;
      if (onPlacementStateChange) onPlacementStateChange(false);
      if (onSelectedAttachmentChange) onSelectedAttachmentChange(null);

      isFlyAroundRef.current = false;
      setIsFlyAround(false);
      isRipplingRef.current = false;
      setIsRippleVfx(false);
      rippleUniformsRef.current.uRippleEnabled.value = 0.0;
      setShowRippleMenu(false);

      maxMeshZRef.current = 2.0;
      setMeshReady(false);

      if (cameraRef.current && controlsRef.current) {
        cameraRef.current.position.set(24, -58, 48);
        cameraRef.current.up.set(0, 0, 1);
        controlsRef.current.enabled = true;
        controlsRef.current.target.set(0, 0, 1);
        controlsRef.current.update();
      }
    },
    async loadCustomAttachmentGlb(file) {
      return new Promise((resolve) => {
        const loader = new GLTFLoader();
        const url = URL.createObjectURL(file);
        loader.load(
          url,
          (gltf) => {
            URL.revokeObjectURL(url);
            const rawScene = gltf.scene;
            rawScene.updateMatrixWorld(true);

            const flatAttachGroup = new THREE.Group();
            const flatCleanGroup = new THREE.Group();

            rawScene.traverse((node: any) => {
              if (node.isMesh) {
                let mat = node.material;
                if (Array.isArray(mat)) mat = mat[0];
                const clonedMat1 = mat
                  ? mat.clone()
                  : new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 0.45, metalness: 0.08, side: THREE.DoubleSide });
                const clonedMat2 = mat
                  ? mat.clone()
                  : new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 0.45, metalness: 0.08, side: THREE.DoubleSide });

                const cleanGeo = node.geometry.clone();
                cleanGeo.applyMatrix4(node.matrixWorld);
                flatCleanGroup.add(new THREE.Mesh(cleanGeo, clonedMat1));

                const attachGeo = cleanGeo.clone();
                attachGeo.rotateX((270 * Math.PI) / 180);
                attachGeo.rotateZ((270 * Math.PI) / 180);
                const attachMesh = new THREE.Mesh(attachGeo, clonedMat2);
                attachMesh.name = 'POLE_Geometry';
                flatAttachGroup.add(attachMesh);
              }
            });

            if (flatCleanGroup.children.length === 0) {
              alert('No mesh geometry found in file.');
              resolve(null);
              return;
            }

            const cBox = new THREE.Box3().setFromObject(flatCleanGroup);
            const cCenter = cBox.getCenter(new THREE.Vector3());
            const cMatrix = new THREE.Matrix4().makeTranslation(-cCenter.x, -cCenter.y, -cBox.min.z);
            flatCleanGroup.children.forEach((m: any) => m.geometry.applyMatrix4(cMatrix));
            const cleanWrap = new THREE.Group();
            cleanWrap.add(flatCleanGroup);
            loadedGlbCleanSceneRef.current = cleanWrap;

            const aBox = new THREE.Box3().setFromObject(flatAttachGroup);
            const aCenter = aBox.getCenter(new THREE.Vector3());
            const aMatrix = new THREE.Matrix4().makeTranslation(-aCenter.x, -aCenter.y, -aBox.min.z);
            flatAttachGroup.children.forEach((m: any) => m.geometry.applyMatrix4(aMatrix));
            const attachWrap = new THREE.Group();
            attachWrap.add(flatAttachGroup);
            loadedGlbSceneRef.current = attachWrap;

            resolve(file.name);
          },
          undefined,
          () => {
            URL.revokeObjectURL(url);
            alert('Error loading custom 3D file.');
            resolve(null);
          }
        );
      });
    },
    snapBackImageModel(size, unit) {
      const mainMesh = currentSignMeshRef.current;
      if (!mainMesh) {
        alert('Please extrude or open the main sign model first.');
        return false;
      }
      if (!loadedGlbCleanSceneRef.current) {
        alert('Please select a Custom 3D File (.glb) first.');
        return false;
      }
      deselectPole();
      const existingBack = attachmentsGroupRef.current.getObjectByName('BACK_SIGN');
      if (existingBack) attachmentsGroupRef.current.remove(existingBack);

      const newBack: any = loadedGlbCleanSceneRef.current.clone(true);
      newBack.name = 'BACK_SIGN';
      newBack.isGLB = true;

      const unitMult = unit === 'mm' ? 1 / 25.4 : 1.0;
      const finalScale = Math.max(0.1, size || 1.0) * unitMult;
      newBack.scale.set(finalScale, finalScale, finalScale);
      newBack.rotation.set(0, Math.PI, 0);

      mainMesh.updateMatrixWorld(true);
      const mainBox = new THREE.Box3().setFromObject(mainMesh);
      const mainCenter = mainBox.getCenter(new THREE.Vector3());
      let backZ = 0;
      if (mainBox.min.z > 0.05 || mainBox.max.z < -0.05) {
        backZ = mainBox.min.z;
      }
      newBack.position.set(mainCenter.x, mainCenter.y, backZ);
      newBack.userData = {
        isBackImage: true,
        worldNormal: new THREE.Vector3(0, 0, -1),
      };
      attachmentsGroupRef.current.add(newBack);
      return true;
    },
    startPlaceAttachment(config) {
      if (!currentSignMeshRef.current) {
        alert('Please extrude the main sign model first before adding surface attachments.');
        return;
      }
      if (config.shape === 'glb' && !loadedGlbSceneRef.current) {
        alert('Please select a Custom 3D File (.glb) to import first.');
        return;
      }
      if (config.shape === 'glb' && config.glbBackImage) {
        return;
      }

      placementConfigRef.current = config;
      deselectPole();
      isPlacingRef.current = true;
      if (controlsRef.current) controlsRef.current.enabled = false;
      buildGhostAttachment(config);
      if (onPlacementStateChange) onPlacementStateChange(true);
    },
    cancelPlaceAttachment() {
      isPlacingRef.current = false;
      if (ghostAttachmentRef.current) ghostAttachmentRef.current.visible = false;
      if (controlsRef.current) controlsRef.current.enabled = true;
      if (onPlacementStateChange) onPlacementStateChange(false);
    },
    updatePlacementConfig(config) {
      placementConfigRef.current = config;
      if (isPlacingRef.current) {
        buildGhostAttachment(config);
      }
    },
    dupSelectedAttachment(offsetX) {
      const active = activePoleRef.current;
      if (!active) return;
      const clone: any = active.clone();
      if (!active.isGLB && active.material) {
        clone.material = active.material.clone();
      }
      clone.position.x += offsetX || 0;
      clone.isGLB = active.isGLB;
      clone.userData = {
        worldNormal: active.userData?.worldNormal ? active.userData.worldNormal.clone() : new THREE.Vector3(0, 0, 1),
        extraRot: active.userData?.extraRot ? { ...active.userData.extraRot } : { x: 0, y: 0, z: 0 },
      };
      attachmentsGroupRef.current.add(clone);
      selectPole(clone);
    },
    delSelectedAttachment() {
      const active = activePoleRef.current;
      if (!active) return;
      attachmentsGroupRef.current.remove(active);
      if (active.geometry) active.geometry.dispose();
      if (active.material && !active.isGLB) active.material.dispose();
      deselectPole();
    },
    rotateSelectedAttachment(axis) {
      const active = activePoleRef.current;
      if (!active) return;
      if (!active.userData) active.userData = {};
      if (!active.userData.extraRot) active.userData.extraRot = { x: 0, y: 0, z: 0 };
      const rad = Math.PI / 2;
      if (axis === 'x') {
        active.rotateX(rad);
        active.userData.extraRot.x = (active.userData.extraRot.x + rad) % (Math.PI * 2);
      } else if (axis === 'y') {
        active.rotateY(rad);
        active.userData.extraRot.y = (active.userData.extraRot.y + rad) % (Math.PI * 2);
      } else {
        active.rotateZ(rad);
        active.userData.extraRot.z = (active.userData.extraRot.z + rad) % (Math.PI * 2);
      }
      if (poleHelperRef.current) poleHelperRef.current.update();
    },
    resetSelectedAttachment(faceDir) {
      const active = activePoleRef.current;
      if (!active) return;
      if (!active.userData) active.userData = {};
      active.userData.extraRot = { x: 0, y: 0, z: 0 };
      const wn = active.userData.worldNormal || new THREE.Vector3(0, 0, 1);
      orientAttachment(active, wn, faceDir);
      if (poleHelperRef.current) poleHelperRef.current.update();
    },
    setSelectedAttachmentMirror(axis, mirrored) {
      const active = activePoleRef.current;
      if (!active) return;
      const sign = mirrored ? -1 : 1;
      active.scale[axis] = Math.abs(active.scale[axis]) * sign;
      if (poleHelperRef.current) poleHelperRef.current.update();
      notifySelectedAttachment(active);
    },
    loadGlbOrGltfModel(file) {
      return new Promise((resolve) => {
        const loader = new GLTFLoader();
        const reader = new FileReader();
        reader.onload = (ev) => {
          const buffer = ev.target?.result;
          if (!buffer) {
            alert('This file was not created by this app.');
            resolve(null);
            return;
          }
          loader.parse(
            buffer as ArrayBuffer,
            '',
            (gltf) => {
              const scene = sceneRef.current;
              if (!scene) {
                resolve(null);
                return;
              }
              const loadedGroup = gltf.scene;
              const baseName = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;

              let meta: any = null;
              let signNode: THREE.Object3D | null = null;
              loadedGroup.traverse((node: any) => {
                if (node.userData) {
                  if (node.userData.colors && node.userData.colors.length > 0) {
                    meta = node.userData;
                  } else if (!meta && (node.userData.version || node.userData.boxedSqft)) {
                    meta = node.userData;
                  }
                  if (node.name === baseName || node.name === `${baseName}-m` || node.name === 'SIGN') {
                    signNode = node;
                  }
                }
              });

              if (!signNode) {
                signNode =
                  loadedGroup.getObjectByName(baseName) ||
                  loadedGroup.getObjectByName(`${baseName}-m`) ||
                  loadedGroup.getObjectByName('SIGN') ||
                  loadedGroup;
              }
              if (!meta || (!meta.colors && !meta.version)) {
                if (signNode?.userData && (signNode.userData.colors || signNode.userData.version)) {
                  meta = signNode.userData;
                } else if (loadedGroup.userData && (loadedGroup.userData.colors || loadedGroup.userData.version)) {
                  meta = loadedGroup.userData;
                }
              }

              if (!meta || (!meta.colors && !meta.version && !meta.planes)) {
                alert('This file was not created by this app.');
                resolve(null);
                return;
              }

              if (currentSignMeshRef.current) {
                scene.remove(currentSignMeshRef.current);
                currentSignMeshRef.current.traverse((c: any) => {
                  if (c.geometry) c.geometry.dispose();
                  if (c.material) c.material.dispose();
                });
              }

              currentSignMeshRef.current = signNode;
              currentSignMeshRef.current.name = `${baseName}-m`;
              scene.add(currentSignMeshRef.current);
              setMeshReady(true);

              const bbox = new THREE.Box3().setFromObject(currentSignMeshRef.current);
              const size = bbox.getSize(new THREE.Vector3());

              let returnColor: string | undefined;
              let returnMode: 'match' | 'custom' | undefined;
              let returnName: string | undefined;

              const rawColors: any[] = meta.colors || meta.planes || [];
              const planesList: ColorPlane[] = [];
              const seenHexes = new Set<string>();

              rawColors.forEach((col: any) => {
                const dStr = String(col.depth ?? col.val ?? '').toLowerCase();
                const nStr = String(col.name ?? col.colorName ?? '').toLowerCase();
                if (dStr === 'sides' || nStr.includes('return') || nStr.includes('sides')) {
                  if (col.hex || col.overrideHex) {
                    returnColor = col.hex || col.overrideHex;
                    returnMode = 'custom';
                  }
                  if (col.name || col.colorName) {
                    returnName = col.name || col.colorName;
                  }
                } else {
                  const hex = String(col.hex || col.overrideHex || '#808080').toLowerCase();
                  if (!seenHexes.has(hex)) {
                    seenHexes.add(hex);
                    const parsedDepth = parseFloat(String(col.depth).replace(/"/g, ''));
                    planesList.push({
                      name: String(col.name || col.colorName || 'COLOR').toUpperCase(),
                      hex,
                      originalHex: hex,
                      depth: isNaN(parsedDepth) ? 0 : parsedDepth,
                      render: col.render !== false,
                      keyVisible: true,
                      outerPerim: Boolean(col.outerPerim),
                      profile: (col.edgeProfile || col.profile || 'flat') as any,
                    });
                  }
                }
              });

              const racewayNode =
                loadedGroup.getObjectByName('RACEWAY') ||
                currentSignMeshRef.current.getObjectByName('RACEWAY');
              let supportBars: SupportBarRect[] | undefined;
              let racewayDepth: number | undefined;
              let racewayHeight: number | undefined;
              let racewayColor: string | undefined;
              if (racewayNode?.userData) {
                if (racewayNode.userData.rects) supportBars = racewayNode.userData.rects;
                if (racewayNode.userData.hex) racewayColor = racewayNode.userData.hex;
                const dNode = racewayNode.getObjectByName('RWDEPTH');
                if (dNode?.userData?.value) racewayDepth = parseFloat(dNode.userData.value) || 1.0;
                const hNode = racewayNode.getObjectByName('RWHEIGHT');
                if (hNode?.userData?.value) racewayHeight = parseFloat(hNode.userData.value) || 2.0;
              }

              const projUrl = generateFrontProjection(currentSignMeshRef.current);
              if (projUrl) {
                const projImg = new Image();
                projImg.onload = () => {
                  resolve({
                    signName: baseName,
                    dimensions: {
                      w: parseFloat(size.x.toFixed(2)),
                      h: parseFloat(size.y.toFixed(2)),
                      d: parseFloat(size.z.toFixed(2)),
                    },
                    planes: planesList,
                    returnColor,
                    returnMode,
                    returnName,
                    supportBars,
                    racewayDepth,
                    racewayHeight,
                    racewayColor,
                    projectedImage: projImg,
                  });
                };
                projImg.src = projUrl;
              } else {
                resolve({
                  signName: baseName,
                  dimensions: {
                    w: parseFloat(size.x.toFixed(2)),
                    h: parseFloat(size.y.toFixed(2)),
                    d: parseFloat(size.z.toFixed(2)),
                  },
                  planes: planesList,
                  returnColor,
                  returnMode,
                  returnName,
                  supportBars,
                  racewayDepth,
                  racewayHeight,
                  racewayColor,
                });
              }
            },
            () => {
              alert('This file was not created by this app.');
              resolve(null);
            }
          );
        };
        reader.readAsArrayBuffer(file);
      });
    },
    takeSnapshot(transparentBg = false) {
      const renderer = rendererRef.current;
      const scene = sceneRef.current;
      const camera = cameraRef.current;
      if (!renderer || !scene || !camera) return '';

      const prevBg = scene.background;
      if (transparentBg) scene.background = null;
      renderer.render(scene, camera);

      const canvas = renderer.domElement;
      const width = canvas.width;
      const height = canvas.height;
      const gl = renderer.getContext();
      const pixels = new Uint8Array(width * height * 4);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);

      let minX = width;
      let maxX = 0;
      let minY = height;
      let maxY = 0;
      let found = false;

      if (transparentBg) {
        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const idx = ((height - 1 - y) * width + x) * 4;
            if (pixels[idx + 3] > 5) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
              found = true;
            }
          }
        }
      }

      let dataUrl = '';
      if (found && minX <= maxX && minY <= maxY) {
        const pad = 16;
        minX = Math.max(0, minX - pad);
        maxX = Math.min(width - 1, maxX + pad);
        minY = Math.max(0, minY - pad);
        maxY = Math.min(height - 1, maxY + pad);
        const cropW = maxX - minX + 1;
        const cropH = maxY - minY + 1;
        const cropCanvas = document.createElement('canvas');
        cropCanvas.width = cropW;
        cropCanvas.height = cropH;
        const cropCtx = cropCanvas.getContext('2d');
        if (cropCtx) {
          cropCtx.drawImage(canvas, minX, minY, cropW, cropH, 0, 0, cropW, cropH);
          dataUrl = cropCanvas.toDataURL('image/png');
        } else {
          dataUrl = canvas.toDataURL('image/png');
        }
      } else {
        dataUrl = canvas.toDataURL('image/png');
      }

      scene.background = prevBg;
      renderer.render(scene, camera);

      if (onSnapshotTaken) onSnapshotTaken(dataUrl);
      return dataUrl;
    },
    updateOverlayTexture(overlayImage, widthIn, heightIn, depthIn, maxPlaneDepth, overlayRes = 2048) {
      const scene = sceneRef.current;
      if (!scene) return;

      if (overlayMeshRef.current) {
        scene.remove(overlayMeshRef.current);
        overlayMeshRef.current.geometry.dispose();
        const mat = overlayMeshRef.current.material as any;
        if (mat?.map) mat.map.dispose();
        if (mat) mat.dispose();
        overlayMeshRef.current = null;
      }

      if (!overlayImage || !currentSignMeshRef.current) return;

      const nativeW = overlayImage.naturalWidth || overlayImage.width || 2048;
      const nativeH = overlayImage.naturalHeight || overlayImage.height || 1024;
      const getPOT = (val: number) => Math.pow(2, Math.ceil(Math.log2(Math.max(2, val))));
      const capRes = Math.min(4096, Math.max(256, overlayRes || 2048));
      const imgW = Math.min(capRes, getPOT(nativeW));
      const imgH = Math.min(capRes, getPOT(nativeH));

      const ovCvs = document.createElement('canvas');
      ovCvs.width = imgW;
      ovCvs.height = imgH;
      const ovCtx = ovCvs.getContext('2d', { willReadFrequently: true });
      if (!ovCtx) return;

      ovCtx.imageSmoothingEnabled = false;
      ovCtx.drawImage(overlayImage, 0, 0, imgW, imgH);

      const ovData = ovCtx.getImageData(0, 0, imgW, imgH);
      const data = ovData.data;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        if (g >= 250 && r <= 10 && b <= 10) {
          data[i + 3] = 0;
        }
      }
      ovCtx.putImageData(ovData, 0, 0);

      const tex = new THREE.CanvasTexture(ovCvs);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = true;
      tex.anisotropy = rendererRef.current?.capabilities ? rendererRef.current.capabilities.getMaxAnisotropy() : 16;
      tex.needsUpdate = true;

      const topZ = (maxPlaneDepth !== undefined ? maxPlaneDepth : (maxMeshZRef.current || depthIn)) + 0.05;
      const planeGeom = new THREE.PlaneGeometry(widthIn, heightIn, 64, 64);
      planeGeom.translate(0, 0, topZ);

      const planeMat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        side: THREE.DoubleSide,
        alphaTest: 0.05,
      });
      applyRippleShader(planeMat);

      const mesh = new THREE.Mesh(planeGeom, planeMat);
      mesh.name = 'SIGN_OVERLAY';
      scene.add(mesh);
      overlayMeshRef.current = mesh;
    },
    buildMeshFromImage(
      image,
      widthIn,
      heightIn,
      depthIn,
      planes,
      returnColorHex,
      returnMode,
      stepWallColor,
      textureType,
      invert,
      meshQuality,
      supportBars,
      racewayDepth,
      racewayHeight,
      racewayColorMode,
      racewayColorHex,
      outerPerimIdx,
      outerEdgeProfile = 'none',
      outerEdgeSize = 0.25
    ) {
      const scene = sceneRef.current;
      if (!scene) return;

      deselectPole();

      if (currentSignMeshRef.current) {
        scene.remove(currentSignMeshRef.current);
        currentSignMeshRef.current.traverse((c: any) => {
          if (c.geometry) c.geometry.dispose();
          if (c.material) c.material.dispose();
        });
        currentSignMeshRef.current = null;
      }

      const wVal = widthIn > 0 ? widthIn : 100;
      const hVal = heightIn > 0 ? heightIn : 20;
      const maxThickness = depthIn > 0 ? depthIn : 2.0;

      const initialOffsets = planes.map(p => p.depth || 0);
      let processedOffsets = [...initialOffsets];
      if (invert && initialOffsets.length > 0) {
        const minOffset = Math.min(...initialOffsets);
        processedOffsets = initialOffsets.map(o => minOffset - o);
      }

      const planeDepths = processedOffsets.map(o => {
        const absZ = maxThickness + o;
        return absZ < 0 ? 0 : absZ;
      });
      maxMeshZRef.current = planeDepths.length > 0 ? Math.max(maxThickness, ...planeDepths) : maxThickness;

      const imgW = meshQuality || 512;
      const imgH = Math.max(1, Math.floor(imgW * (hVal / wVal)));
      const canvas = document.createElement('canvas');
      canvas.width = imgW;
      canvas.height = imgH;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, 0, 0, imgW, imgH);

      const dataSharp = ctx.getImageData(0, 0, imgW, imgH).data;
      const len = imgW * imgH;
      const pixelPlanes = new Int8Array(len);
      const isWhiteDetail = new Uint8Array(len);

      const matchPalette = planes.map(p => parseHexToRgb(p.originalHex || p.hex));
      const activeLinearColors = planes.map(p => hexToLinearRgb(p.hex));

      let whiteIndex = -1;
      let maxWhiteSum = -1;
      for (let j = 0; j < matchPalette.length; j++) {
        if (planes[j].isPrintedDec) continue;
        const d = matchPalette[j].r + matchPalette[j].g + matchPalette[j].b;
        if (d > maxWhiteSum) {
          maxWhiteSum = d;
          whiteIndex = j;
        }
      }

      let hasWhiteInPalette = false;
      for (let j = 0; j < matchPalette.length; j++) {
        if (planes[j].isPrintedDec) continue;
        if (matchPalette[j].r > 200 && matchPalette[j].g > 200 && matchPalette[j].b > 200) {
          hasWhiteInPalette = true;
          break;
        }
      }

      let surfacePlaneIdx = 0;
      let minSurfaceDiff = 999999;
      for (let j = 0; j < planes.length; j++) {
        if (planes[j].isPrintedDec) continue;
        const off = initialOffsets[j] !== undefined ? initialOffsets[j] : 0;
        if (Math.abs(off) < minSurfaceDiff) {
          minSurfaceDiff = Math.abs(off);
          surfacePlaneIdx = j;
        }
      }

      // Assign pixels to planes using immutable originalHex (or hex fallback)
      for (let i = 0; i < len; i++) {
        const p = i * 4;
        const cleaned = sanitizePixel(dataSharp[p], dataSharp[p + 1], dataSharp[p + 2], dataSharp[p + 3]);
        if (!cleaned) {
          pixelPlanes[i] = -1;
          continue;
        }

        if (!hasWhiteInPalette && cleaned.r > 200 && cleaned.g > 200 && cleaned.b > 200) {
          pixelPlanes[i] = planes[surfacePlaneIdx]?.render ? surfacePlaneIdx : -1;
          if (pixelPlanes[i] !== -1) isWhiteDetail[i] = 1;
          continue;
        }

        let bestIndex = -1;
        let minDist = 999999;
        for (let j = 0; j < planes.length; j++) {
          if (planes[j].isPrintedDec) continue;
          const pc = matchPalette[j];
          const d = (cleaned.r - pc.r) ** 2 + (cleaned.g - pc.g) ** 2 + (cleaned.b - pc.b) ** 2;
          if (d < minDist) {
            minDist = d;
            bestIndex = j;
          }
        }

        if (bestIndex !== -1 && planes[bestIndex]?.render) {
          pixelPlanes[i] = bestIndex;
        } else {
          pixelPlanes[i] = -1;
        }
      }

      // Outer Perimeter (O.P.) Flood Fill matching EZModel lines 3436–3527
      const isOutside = new Uint8Array(len);
      const queue = new Int32Array(len + 10);
      let head = 0;
      let tail = 0;

      if (outerPerimIdx !== -1 && outerPerimIdx >= 0 && outerPerimIdx < planes.length) {
        const perimColor = matchPalette[outerPerimIdx];
        const isBarrierPixel = (idx: number): boolean => {
          if (pixelPlanes[idx] === outerPerimIdx) return true;
          if (perimColor) {
            const p = idx * 4;
            const r = dataSharp[p];
            const g = dataSharp[p + 1];
            const b = dataSharp[p + 2];
            const a = dataSharp[p + 3];
            if (a >= 10 && !isGreenScreen(r, g, b, a)) {
              const dist = (r - perimColor.r) ** 2 + (g - perimColor.g) ** 2 + (b - perimColor.b) ** 2;
              if (dist < 15000) return true;
            }
          }
          return false;
        };

        for (let x = 0; x < imgW; x++) {
          const topIdx = x;
          if (isOutside[topIdx] === 0 && !isBarrierPixel(topIdx)) {
            isOutside[topIdx] = 1;
            pixelPlanes[topIdx] = -1;
            queue[tail++] = topIdx;
          }
          const botIdx = (imgH - 1) * imgW + x;
          if (isOutside[botIdx] === 0 && !isBarrierPixel(botIdx)) {
            isOutside[botIdx] = 1;
            pixelPlanes[botIdx] = -1;
            queue[tail++] = botIdx;
          }
        }
        for (let y = 0; y < imgH; y++) {
          const leftIdx = y * imgW;
          if (isOutside[leftIdx] === 0 && !isBarrierPixel(leftIdx)) {
            isOutside[leftIdx] = 1;
            pixelPlanes[leftIdx] = -1;
            queue[tail++] = leftIdx;
          }
          const rightIdx = y * imgW + (imgW - 1);
          if (isOutside[rightIdx] === 0 && !isBarrierPixel(rightIdx)) {
            isOutside[rightIdx] = 1;
            pixelPlanes[rightIdx] = -1;
            queue[tail++] = rightIdx;
          }
        }

        while (head < tail) {
          const curr = queue[head++];
          const cx = curr % imgW;
          const cy = Math.floor(curr / imgW);
          const neighbors = [
            cx > 0 ? curr - 1 : -1,
            cx < imgW - 1 ? curr + 1 : -1,
            cy > 0 ? curr - imgW : -1,
            cy < imgH - 1 ? curr + imgW : -1,
          ];
          for (const nIdx of neighbors) {
            if (nIdx !== -1 && isOutside[nIdx] === 0 && !isBarrierPixel(nIdx)) {
              isOutside[nIdx] = 1;
              pixelPlanes[nIdx] = -1;
              queue[tail++] = nIdx;
            }
          }
        }
      } else {
        for (let x = 0; x < imgW; x++) {
          if (isOutside[x] === 0 && pixelPlanes[x] === -1) {
            isOutside[x] = 1;
            queue[tail++] = x;
          }
          const bot = (imgH - 1) * imgW + x;
          if (isOutside[bot] === 0 && pixelPlanes[bot] === -1) {
            isOutside[bot] = 1;
            queue[tail++] = bot;
          }
        }
        for (let y = 0; y < imgH; y++) {
          const leftCol = y * imgW;
          if (isOutside[leftCol] === 0 && pixelPlanes[leftCol] === -1) {
            isOutside[leftCol] = 1;
            queue[tail++] = leftCol;
          }
          const rightCol = y * imgW + (imgW - 1);
          if (isOutside[rightCol] === 0 && pixelPlanes[rightCol] === -1) {
            isOutside[rightCol] = 1;
            queue[tail++] = rightCol;
          }
        }

        while (head < tail) {
          const curr = queue[head++];
          const cx = curr % imgW;
          const cy = Math.floor(curr / imgW);
          const neighbors = [
            cx > 0 ? curr - 1 : -1,
            cx < imgW - 1 ? curr + 1 : -1,
            cy > 0 ? curr - imgW : -1,
            cy < imgH - 1 ? curr + imgW : -1,
          ];
          for (const nIdx of neighbors) {
            if (nIdx !== -1 && isOutside[nIdx] === 0 && pixelPlanes[nIdx] === -1) {
              isOutside[nIdx] = 1;
              queue[tail++] = nIdx;
            }
          }
        }
      }

      const lowestDepth = planeDepths.length > 0 ? Math.min(...planeDepths) : 0;
      const pxInches = wVal / imgW;

      // Outer Perimeter Leading Edge Tool calculations
      const clampedEdgeSize = Math.max(0, Math.min(0.5, isNaN(outerEdgeSize) ? 0 : outerEdgeSize));
      const outerEdgeMaxPx = clampedEdgeSize > 0.001 ? Math.round(clampedEdgeSize / pxInches) : 0;

      const isOuterBorder = new Uint8Array(len);
      if (outerEdgeProfile !== 'none' && clampedEdgeSize > 0.001) {
        for (let y = 0; y < imgH; y++) {
          for (let x = 0; x < imgW; x++) {
            const idx = y * imgW + x;
            if (isOutside[idx] === 1 || pixelPlanes[idx] === -1) continue;
            const neighbors = [
              x > 0 ? idx - 1 : -1,
              x < imgW - 1 ? idx + 1 : -1,
              y > 0 ? idx - imgW : -1,
              y < imgH - 1 ? idx + imgW : -1,
            ];
            for (const nIdx of neighbors) {
              if (nIdx === -1 || isOutside[nIdx] === 1 || pixelPlanes[nIdx] === -1) {
                isOuterBorder[idx] = 1;
                break;
              }
            }
          }
        }
      }

      const isPlaneBoundary = new Uint8Array(len);
      const boundaryTargetZ = new Float32Array(len);
      const boundaryType = new Int8Array(len);

      for (let y = 0; y < imgH; y++) {
        for (let x = 0; x < imgW; x++) {
          const idx = y * imgW + x;
          const p = pixelPlanes[idx];
          if (p === -1 || isOutside[idx] === 1) continue;

          const zCurr = planeDepths[p];
          let minNeighZ = zCurr;
          let maxNeighZ = zCurr;
          const neighbors = [
            x > 0 ? idx - 1 : -1,
            x < imgW - 1 ? idx + 1 : -1,
            y > 0 ? idx - imgW : -1,
            y < imgH - 1 ? idx + imgW : -1,
          ];
          for (const nIdx of neighbors) {
            const zN =
              nIdx === -1 || isOutside[nIdx] === 1 || pixelPlanes[nIdx] === -1
                ? 0
                : planeDepths[pixelPlanes[nIdx]];
            if (zN < minNeighZ) minNeighZ = zN;
            if (zN > maxNeighZ) maxNeighZ = zN;
          }

          if (minNeighZ < zCurr - 0.001) {
            isPlaneBoundary[idx] = 1;
            boundaryTargetZ[idx] = minNeighZ;
            boundaryType[idx] = 1;
          } else if (maxNeighZ > zCurr + 0.001) {
            isPlaneBoundary[idx] = 1;
            boundaryTargetZ[idx] = maxNeighZ;
            boundaryType[idx] = -1;
          }
        }
      }

      // Compute true per-pixel Z height for round / prismatic plane profiles and outer perimeter leading edge
      const ZPixel = new Float32Array(len);
      const calcStep = imgW >= 2048 ? 3 : imgW >= 1024 ? 2 : 1;
      const searchR = Math.min(18, Math.round(imgW * 0.018));

      for (let y = 0; y < imgH; y++) {
        for (let x = 0; x < imgW; x++) {
          const idx = y * imgW + x;
          const p = pixelPlanes[idx];
          if (p === -1 || isOutside[idx] === 1) {
            ZPixel[idx] = 0;
            continue;
          }

          const zTop = planeDepths[p];
          let computedZ = zTop;
          const edgeProfile = planes[p]?.profile || 'flat';

          if (edgeProfile !== 'flat') {
            let minDistPxSq = 400;
            let targetNeighZ = zTop;
            let bType = 1;

            const yMin = Math.max(0, y - searchR);
            const yMax = Math.min(imgH - 1, y + searchR);
            const xMin = Math.max(0, x - searchR);
            const xMax = Math.min(imgW - 1, x + searchR);

            for (let ny = yMin; ny <= yMax; ny += calcStep) {
              const dy = ny - y;
              const dySq = dy * dy;
              if (dySq >= minDistPxSq) continue;
              for (let nx = xMin; nx <= xMax; nx += calcStep) {
                const nIdx = ny * imgW + nx;
                if (isPlaneBoundary[nIdx] === 1 && pixelPlanes[nIdx] === p) {
                  const dx = nx - x;
                  const distSq = dx * dx + dySq;
                  if (distSq < minDistPxSq) {
                    minDistPxSq = distSq;
                    targetNeighZ = boundaryTargetZ[nIdx];
                    bType = boundaryType[nIdx];
                  }
                }
              }
            }

            const deltaZ = Math.abs(zTop - targetNeighZ);
            const R = 0.9 * deltaZ;

            if (minDistPxSq < 400 && R > 0.001) {
              const dInches = Math.sqrt(minDistPxSq) * pxInches;
              if (dInches >= R) {
                computedZ = zTop;
              } else if (bType === 1) {
                if (edgeProfile === 'round') {
                  const h = Math.sqrt(Math.max(0, R * R - (R - dInches) * (R - dInches)));
                  computedZ = zTop - R + h;
                } else if (edgeProfile === 'prismatic') {
                  computedZ = zTop - R + dInches;
                }
              } else {
                if (edgeProfile === 'round') {
                  const h = Math.sqrt(Math.max(0, R * R - (R - dInches) * (R - dInches)));
                  computedZ = zTop + R - h;
                } else if (edgeProfile === 'prismatic') {
                  computedZ = zTop + R - dInches;
                }
              }
            }
          }

          if (outerEdgeProfile !== 'none' && clampedEdgeSize > 0.001 && outerEdgeMaxPx > 0) {
            const searchEdgeR = Math.min(outerEdgeMaxPx + 2, 28);
            let minOuterDistSq = searchEdgeR * searchEdgeR + 1;

            const yMinE = Math.max(0, y - searchEdgeR);
            const yMaxE = Math.min(imgH - 1, y + searchEdgeR);
            const xMinE = Math.max(0, x - searchEdgeR);
            const xMaxE = Math.min(imgW - 1, x + searchEdgeR);

            for (let ey = yMinE; ey <= yMaxE; ey++) {
              const edy = ey - y;
              const edySq = edy * edy;
              if (edySq >= minOuterDistSq) continue;
              for (let ex = xMinE; ex <= xMaxE; ex++) {
                const eIdx = ey * imgW + ex;
                if (isOuterBorder[eIdx] === 1) {
                  const edx = ex - x;
                  const distSq = edx * edx + edySq;
                  if (distSq < minOuterDistSq) minOuterDistSq = distSq;
                }
              }
            }

            const distInches = Math.sqrt(minOuterDistSq) * pxInches;
            if (distInches < clampedEdgeSize) {
              let outerZ = zTop;
              if (outerEdgeProfile === 'chamfer') {
                outerZ = zTop - (clampedEdgeSize - distInches);
              } else if (outerEdgeProfile === 'roundover') {
                const r = clampedEdgeSize;
                const h = Math.sqrt(Math.max(0, r * r - (r - distInches) * (r - distInches)));
                outerZ = zTop - r + h;
              }
              computedZ = Math.min(computedZ, outerZ);
            }
          }

          ZPixel[idx] = Math.max(0, computedZ);
        }
      }

      const getCornerZ = (cx: number, cy: number, p: number): number => {
        let sumZ = 0;
        let count = 0;
        const neighbors = [
          [cx - 1, cy - 1],
          [cx, cy - 1],
          [cx - 1, cy],
          [cx, cy],
        ];
        for (const [px, py] of neighbors) {
          if (px >= 0 && px < imgW && py >= 0 && py < imgH) {
            const nIdx = py * imgW + px;
            if (pixelPlanes[nIdx] === p && isOutside[nIdx] === 0) {
              sumZ += ZPixel[nIdx];
              count++;
            }
          }
        }
        if (count > 0) return sumZ / count;
        return planeDepths[p];
      };

      const vertsList: number[] = [];
      const colsList: number[] = [];
      const normsList: number[] = [];
      const uvsList: number[] = [];

      const addQuad = (
        p1: { x: number; y: number; z: number },
        p2: { x: number; y: number; z: number },
        p3: { x: number; y: number; z: number },
        p4: { x: number; y: number; z: number },
        colorObj: { r: number; g: number; b: number },
        nx: number,
        ny: number,
        nz: number,
        isTextured = false
      ) => {
        const pts = [p1, p2, p3, p3, p4, p1];
        for (const pt of pts) {
          vertsList.push(pt.x, pt.y, pt.z);
          colsList.push(colorObj.r, colorObj.g, colorObj.b);
          normsList.push(nx, ny, nz);
          if (isTextured) {
            uvsList.push((pt.x + wVal / 2) / wVal, (pt.y + hVal / 2) / hVal);
          } else {
            uvsList.push(0, 0);
          }
        }
      };

      const pushSolidBox3D = (
        x0: number,
        x1: number,
        y0: number,
        y1: number,
        zTop: number,
        zBot: number,
        r: number,
        g: number,
        b: number
      ) => {
        const colObj = { r, g, b };
        const TLF = { x: x0, y: y1, z: zTop };
        const TRF = { x: x1, y: y1, z: zTop };
        const BRF = { x: x1, y: y0, z: zTop };
        const BLF = { x: x0, y: y0, z: zTop };
        const TLB = { x: x0, y: y1, z: zBot };
        const TRB = { x: x1, y: y1, z: zBot };
        const BRB = { x: x1, y: y0, z: zBot };
        const BLB = { x: x0, y: y0, z: zBot };
        addQuad(TLF, BLF, BRF, TRF, colObj, 0, 0, 1);
        addQuad(TRB, BRB, BLB, TLB, colObj, 0, 0, -1);
        addQuad(TLB, TLF, TRF, TRB, colObj, 0, 1, 0);
        addQuad(BLF, BLB, BRB, BRF, colObj, 0, -1, 0);
        addQuad(TLB, BLB, BLF, TLF, colObj, -1, 0, 0);
        addQuad(TRF, BRF, BRB, TRB, colObj, 1, 0, 0);
      };

      const maxMergeStep = Math.max(4, Math.floor(imgW / 64));

      // PASS 1: Adaptive Horizontal Quad Merging for Front & Back Faces
      for (let y = 0; y < imgH; y++) {
        let x = 0;
        while (x < imgW) {
          const idx = y * imgW + x;
          if (isOutside[idx] === 1 || pixelPlanes[idx] === -1) {
            x++;
            continue;
          }
          const p = pixelPlanes[idx];
          const baseCol = activeLinearColors[p];
          if (!baseCol) {
            x++;
            continue;
          }

          const cF = isWhiteDetail[idx] === 1 ? { r: 1.0, g: 1.0, b: 1.0 } : baseCol;
          const bgCond = !invert
            ? Math.abs(planeDepths[p] - lowestDepth) < 0.001
            : planeDepths[p] < maxThickness;

          const zBL_start = getCornerZ(x, y + 1, p);
          const zTL_start = getCornerZ(x, y, p);

          let xEnd = x;
          while (xEnd + 1 < imgW) {
            if (xEnd - x >= maxMergeStep) break;
            const nextX = xEnd + 1;
            const nextIdx = y * imgW + nextX;
            if (isOutside[nextIdx] === 1 || pixelPlanes[nextIdx] !== p) break;
            if (isWhiteDetail[nextIdx] !== isWhiteDetail[idx]) break;

            const zBL_next = getCornerZ(nextX, y + 1, p);
            const zTL_next = getCornerZ(nextX, y, p);
            if (Math.abs(zBL_next - zBL_start) > 0.0001 || Math.abs(zTL_next - zTL_start) > 0.0001) {
              break;
            }
            xEnd++;
          }

          const zBR_end = getCornerZ(xEnd + 1, y + 1, p);
          const zTR_end = getCornerZ(xEnd + 1, y, p);

          const vx0 = (x / imgW) * wVal - wVal / 2;
          const vx1 = ((xEnd + 1) / imgW) * wVal - wVal / 2;
          const vy0 = ((imgH - (y + 1)) / imgH) * hVal - hVal / 2;
          const vy1 = ((imgH - y) / imgH) * hVal - hVal / 2;

          addQuad(
            { x: vx0, y: vy1, z: zTL_start },
            { x: vx1, y: vy1, z: zTR_end },
            { x: vx1, y: vy0, z: zBR_end },
            { x: vx0, y: vy0, z: zBL_start },
            cF,
            0,
            0,
            1,
            bgCond
          );
          addQuad(
            { x: vx0, y: vy0, z: 0 },
            { x: vx1, y: vy0, z: 0 },
            { x: vx1, y: vy1, z: 0 },
            { x: vx0, y: vy1, z: 0 },
            cF,
            0,
            0,
            -1,
            false
          );

          x = xEnd + 1;
        }
      }

      // PASS 2: Vertical Return Walls at Plane Boundaries
      const cRet = hexToLinearRgb(returnColorHex);

      for (let y = 0; y < imgH; y++) {
        for (let x = 0; x < imgW; x++) {
          const idx = y * imgW + x;
          if (isOutside[idx] === 1 || pixelPlanes[idx] === -1) continue;

          const p = pixelPlanes[idx];
          const cF = activeLinearColors[p];
          if (!cF) continue;

          const directions = [
            { nx: x - 1, ny: y, nxr: -1, nyr: 0, c1: [x, y + 1], c2: [x, y] },
            { nx: x + 1, ny: y, nxr: 1, nyr: 0, c1: [x + 1, y], c2: [x + 1, y + 1] },
            { nx: x, ny: y + 1, nxr: 0, nyr: -1, c1: [x, y + 1], c2: [x + 1, y + 1] },
            { nx: x, ny: y - 1, nxr: 0, nyr: 1, c1: [x + 1, y], c2: [x, y] },
          ];

          for (const dir of directions) {
            let nPlane = -1;
            let neighborZ = 0;

            if (
              dir.nx >= 0 &&
              dir.nx < imgW &&
              dir.ny >= 0 &&
              dir.ny < imgH &&
              isOutside[dir.ny * imgW + dir.nx] === 0
            ) {
              nPlane = pixelPlanes[dir.ny * imgW + dir.nx];
              if (nPlane !== -1) {
                neighborZ = planeDepths[nPlane];
              }
            }

            if (nPlane !== p && neighborZ < planeDepths[p]) {
              const edgeProfile = planes[p]?.profile || 'flat';
              const effectiveStepWallMode =
                edgeProfile !== 'flat'
                  ? stepWallColor === 'surface'
                    ? 'neighbor'
                    : 'surface'
                  : stepWallColor;

              let cWall = cF;
              if (nPlane === -1) {
                cWall = returnMode === 'custom' ? cRet : cF;
              } else if (effectiveStepWallMode === 'surface') {
                cWall = cF;
              } else if (activeLinearColors[nPlane]) {
                cWall = activeLinearColors[nPlane];
              } else if (!invert && whiteIndex !== -1 && activeLinearColors[whiteIndex]) {
                cWall = activeLinearColors[whiteIndex];
              }

              const zTop1 = getCornerZ(dir.c1[0], dir.c1[1], p);
              const zTop2 = getCornerZ(dir.c2[0], dir.c2[1], p);

              const p1 = {
                x: (dir.c1[0] / imgW) * wVal - wVal / 2,
                y: ((imgH - dir.c1[1]) / imgH) * hVal - hVal / 2,
                z: zTop1,
              };
              const p2 = {
                x: (dir.c2[0] / imgW) * wVal - wVal / 2,
                y: ((imgH - dir.c2[1]) / imgH) * hVal - hVal / 2,
                z: zTop2,
              };
              const p3 = { x: p2.x, y: p2.y, z: neighborZ };
              const p4 = { x: p1.x, y: p1.y, z: neighborZ };

              addQuad(p1, p2, p3, p4, cWall, dir.nxr, dir.nyr, 0);
            }
          }
        }
      }

      // Solid 3D Raceway Support Bars
      if (supportBars.length > 0) {
        const barDepth = Math.max(0.1, racewayDepth || 1.0);
        const rwLin = racewayColorMode === 'custom' ? hexToLinearRgb(racewayColorHex) : { r: 0.0, g: 1.0, b: 0.0 };
        for (const rect of supportBars) {
          if (rect.w > 0 && rect.h > 0) {
            const bX0 = rect.x * wVal - wVal / 2;
            const bX1 = (rect.x + rect.w) * wVal - wVal / 2;
            const bY1 = (1.0 - rect.y) * hVal - hVal / 2;
            const bY0 = (1.0 - (rect.y + rect.h)) * hVal - hVal / 2;
            pushSolidBox3D(bX0, bX1, bY0, bY1, 0, -barDepth, rwLin.r, rwLin.g, rwLin.b);
          }
        }
      }

      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertsList), 3));
      geom.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colsList), 3));
      geom.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(normsList), 3));
      geom.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvsList), 2));

      const numVerts = vertsList.length / 3;
      const indices = new Uint32Array(numVerts);
      for (let i = 0; i < numVerts; i++) indices[i] = i;
      geom.setIndex(new THREE.BufferAttribute(indices, 1));

      geom.computeVertexNormals();
      geom.computeBoundingSphere();
      geom.computeBoundingBox();

      createdTexturesRef.current.forEach(t => t.dispose());
      createdTexturesRef.current = [];

      const maxAniso = rendererRef.current ? rendererRef.current.capabilities.getMaxAnisotropy() : 16;
      const hasProfiles = planes.some(p => p.profile && p.profile !== 'flat');

      const textureMaps =
        textureType !== 'none' || hasProfiles
          ? createEdgeBevelBumpAndDiffuseMaps(
              imgW,
              imgH,
              pixelPlanes,
              isOutside,
              planes,
              textureType,
              wVal,
              hVal,
              planeDepths,
              lowestDepth
            )
          : null;

      if (textureMaps) {
        textureMaps.bumpTex.anisotropy = maxAniso;
        textureMaps.diffuseTex.anisotropy = maxAniso;
        textureMaps.normTex.anisotropy = maxAniso;
        createdTexturesRef.current.push(textureMaps.bumpTex, textureMaps.diffuseTex, textureMaps.normTex);
      }

      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.45,
        metalness: 0.08,
        flatShading: false,
        side: THREE.DoubleSide,
        map: textureMaps && textureType !== 'none' ? textureMaps.diffuseTex : null,
        bumpMap: textureMaps ? textureMaps.bumpTex : null,
        bumpScale: textureType === 'wood' ? 1.45 : textureType === 'pebble' ? 0.85 : 0.4,
        normalMap: textureMaps ? textureMaps.normTex : null,
        normalScale: textureType === 'wood' ? new THREE.Vector2(3.0, 3.0) : new THREE.Vector2(2.0, 2.0),
      });
      mat.needsUpdate = true;
      applyRippleShader(mat);

      const signMesh = new THREE.Mesh(geom, mat);
      signMesh.name = `${signName || 'SIGN'}-m`;

      const colorMetadata: any[] = planes
        .filter(p => p.render && p.keyVisible)
        .map(p => ({
          name: p.name,
          hex: p.hex,
          depth: String(p.depth),
        }));
      colorMetadata.push({
        name: 'Return/Sides',
        hex: returnColorHex,
        depth: 'sides',
      });

      if (supportBars.length > 0) {
        const racewayNode = new THREE.Object3D();
        racewayNode.name = 'RACEWAY';
        racewayNode.userData = {
          colorMode: racewayColorMode,
          hex: racewayColorMode === 'custom' ? racewayColorHex : '#00ff00',
          rects: supportBars,
        };
        const depthNode = new THREE.Object3D();
        depthNode.name = 'RWDEPTH';
        depthNode.userData = { value: `${racewayDepth}"` };
        racewayNode.add(depthNode);

        const heightNode = new THREE.Object3D();
        heightNode.name = 'RWHEIGHT';
        heightNode.userData = { value: `${racewayHeight}"` };
        racewayNode.add(heightNode);

        signMesh.add(racewayNode);
      }

      const sqftData = calculateSQFT(image, wVal, hVal, planes);
      signMesh.userData = {
        colors: colorMetadata,
        boxedSqft: sqftData.boxed,
        actualSqft: sqftData.actual,
      };

      scene.add(signMesh);
      currentSignMeshRef.current = signMesh;
      setMeshReady(true);
    },
    async exportGLTF(
      modelName,
      includeTextures,
      planes,
      returnColorHex,
      returnName,
      supportBars,
      racewayDepth,
      racewayHeight,
      racewayColorMode,
      racewayColorHex,
      widthIn,
      heightIn,
      baseImage,
      includeOverlayInRender
    ) {
      const mesh = currentSignMeshRef.current;
      if (!mesh) {
        alert('Please generate a 3D sign mesh model first before exporting.');
        return;
      }

      deselectPole();

      const exporter = new GLTFExporter();
      const exportGroup = new THREE.Group();

      const mainClone: any = mesh.clone(true);
      mainClone.name = `${modelName || 'SIGN'}-m`;

      const stripMaps = (mat: any) => {
        const m = mat.clone();
        if (!includeTextures) {
          m.bumpMap = null;
          m.normalMap = null;
          m.map = null;
        }
        return m;
      };
      mainClone.traverse((node: any) => {
        if (node.isMesh && node.material) {
          node.material = Array.isArray(node.material)
            ? node.material.map(stripMaps)
            : stripMaps(node.material);
        }
      });

      const colorMetadata: any[] = [];
      planes.forEach(p => {
        if (p.render && p.keyVisible) {
          const depthVal = p.depth || 0;
          const depthString = depthVal === 0 ? 'surface' : `${depthVal.toFixed(2)}"`;
          colorMetadata.push({
            name: p.name,
            hex: p.hex,
            depth: depthString,
          });
        }
      });
      colorMetadata.push({
        name: (returnName || 'RETURN/SIDES').toUpperCase(),
        hex: returnColorHex || '#000000',
        depth: 'sides',
      });

      if (supportBars.length > 0) {
        const racewayNode = new THREE.Object3D();
        racewayNode.name = 'RACEWAY';
        racewayNode.userData = {
          colorMode: racewayColorMode,
          hex: racewayColorMode === 'custom' ? racewayColorHex : '#00ff00',
          rects: supportBars,
        };
        const depthNode = new THREE.Object3D();
        depthNode.name = 'RWDEPTH';
        depthNode.userData = { value: `${racewayDepth}"` };
        racewayNode.add(depthNode);

        const heightNode = new THREE.Object3D();
        heightNode.name = 'RWHEIGHT';
        heightNode.userData = { value: `${racewayHeight}"` };
        racewayNode.add(heightNode);

        exportGroup.add(racewayNode);
      }

      const sqftData = calculateSQFT(baseImage, widthIn, heightIn, planes);
      const exportMeta = {
        colors: colorMetadata,
        boxedSqft: sqftData.boxed,
        actualSqft: sqftData.actual,
        version: 'Beta V2.0',
      };
      exportGroup.userData = exportMeta;
      mainClone.userData = exportMeta;

      exportGroup.add(mainClone);

      if (overlayMeshRef.current && includeOverlayInRender) {
        exportGroup.add(overlayMeshRef.current.clone(true));
      }

      if (attachmentsGroupRef.current.children.length > 0) {
        const attachClone = attachmentsGroupRef.current.clone(true);
        attachClone.children.forEach(c => {
          c.name = 'POLE';
        });
        exportGroup.add(attachClone);
      }

      exporter.parse(
        exportGroup,
        async (gltf: any) => {
          const finalBlob =
            gltf instanceof ArrayBuffer
              ? new Blob([gltf], { type: 'application/octet-stream' })
              : new Blob([JSON.stringify(gltf, null, 2)], { type: 'application/json' });

          const baseSave = (modelName || 'sign_3d_model').trim();
          const fileName = baseSave.toLowerCase().endsWith('.gltf') ? baseSave : `${baseSave}.gltf`;

          let savedPicker = false;
          if (typeof window !== 'undefined' && window.self === window.top && 'showSaveFilePicker' in window) {
            try {
              const handle = await (window as any).showSaveFilePicker({
                suggestedName: fileName,
                types: [{ description: 'GLTF 3D Model File', accept: { 'application/json': ['.gltf'] } }],
              });
              const writable = await handle.createWritable();
              await writable.write(finalBlob);
              await writable.close();
              savedPicker = true;
            } catch (err: any) {
              if (err?.name === 'AbortError') return;
            }
          }

          if (!savedPicker) {
            downloadBlob(finalBlob, fileName);
          }
        },
        (error: any) => {
          console.error('GLTF Export Error:', error);
          alert('Error exporting GLTF 3D model.');
        },
        { binary: false, forceIndices: true }
      );
    },
  }));

  const toggleFlyAround = () => {
    setIsFlyAround(prev => {
      const next = !prev;
      isFlyAroundRef.current = next;
      const controls = controlsRef.current;
      const camera = cameraRef.current;
      if (next) {
        deselectPole();
        initFlyAround();
        flyAroundStartTimeRef.current = performance.now();
        if (controls) controls.enabled = false;
        if (camera) camera.up.set(0, 1, 0);
      } else {
        if (controls) controls.enabled = true;
        if (camera) camera.up.set(0, 0, 1);
      }
      return next;
    });
  };

  const toggleRipple = () => {
    setIsRippleVfx(prev => {
      const next = !prev;
      isRipplingRef.current = next;
      rippleUniformsRef.current.uRippleEnabled.value = next ? 1 : 0;
      if (next) {
        rippleStartTimeRef.current = performance.now();
      }
      return next;
    });
  };

  const executeCopyToClipboard = (isCurrentView: boolean) => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    const container = mountRef.current;
    const mainMesh = currentSignMeshRef.current;
    if (!renderer || !scene || !camera || !controls || !container || !mainMesh) return;

    deselectPole();

    const renderGroup = new THREE.Group();
    renderGroup.add(mainMesh.clone());
    if (overlayMeshRef.current) renderGroup.add(overlayMeshRef.current.clone());
    renderGroup.add(attachmentsGroupRef.current.clone());

    const bbox = new THREE.Box3().setFromObject(renderGroup);
    const center = bbox.getCenter(new THREE.Vector3());
    const size = bbox.getSize(new THREE.Vector3());

    const originalTarget = controls.target.clone();
    const originalPosition = camera.position.clone();

    const origPixelRatio = renderer.getPixelRatio();
    const exportPixelRatio = window.devicePixelRatio || 1;
    renderer.setPixelRatio(exportPixelRatio);
    renderer.setSize(container.clientWidth, container.clientHeight, false);

    if (!isCurrentView) {
      controls.target.copy(center);
      const isoDirection = new THREE.Vector3(24, -58, 48).normalize();
      const maxDim = Math.max(size.x, size.y, size.z);
      const fov = camera.fov * (Math.PI / 180);
      let cameraDistance = maxDim / (2 * Math.tan(fov / 2));
      cameraDistance *= 1.05;
      camera.position.copy(center).addScaledVector(isoDirection, cameraDistance);
      camera.updateProjectionMatrix();
      controls.update();
    }

    renderer.render(scene, camera);
    const threeCanvas = renderer.domElement;
    const rawW = threeCanvas.width;
    const rawH = threeCanvas.height;
    const gl = renderer.getContext();
    const pixels = new Uint8Array(rawW * rawH * 4);
    gl.readPixels(0, 0, rawW, rawH, gl.RGBA, gl.UNSIGNED_BYTE, pixels);

    let minX = rawW;
    let maxX = 0;
    let minY = rawH;
    let maxY = 0;
    let foundGeometry = false;
    for (let y = 0; y < rawH; y++) {
      for (let x = 0; x < rawW; x++) {
        const idx = ((rawH - 1 - y) * rawW + x) * 4;
        if (pixels[idx + 3] > 5) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          foundGeometry = true;
        }
      }
    }

    const margin = 8;
    if (!foundGeometry) {
      minX = 0;
      maxX = rawW;
      minY = 0;
      maxY = rawH;
    } else {
      minX = Math.max(0, minX - 2);
      maxX = Math.min(rawW, maxX + 2);
      minY = Math.max(0, minY - 2);
      maxY = Math.min(rawH, maxY + 2);
    }
    const croppedObjectW = Math.max(1, maxX - minX);
    const croppedObjectH = Math.max(1, maxY - minY);

    const activeKeyEntries = includeKeyOnCopy
      ? colorPlanes
          .filter(p => p.render && p.keyVisible)
          .map(p => ({
            name: (p.name || 'COLOR').toUpperCase(),
            val: p.depth || 0,
            hex: p.hex,
            isPrintedDec: Boolean(p.isPrintedDec),
          }))
          .sort((a, b) => (a.val === 0 ? -1 : b.val === 0 ? 1 : a.val - b.val))
      : [];

    let boxW = 0;
    let boxH = 0;
    let outputW = croppedObjectW + margin * 2;
    let outputH = croppedObjectH + margin * 2;

    if (activeKeyEntries.length > 0 && includeKeyOnCopy) {
      boxH = Math.round(outputH * 0.2);
      const keyPaddingEst = Math.round(boxH * 0.12);
      const usableHEst = boxH - keyPaddingEst * 2;
      const itemHEst = usableHEst / activeKeyEntries.length;
      const swatchSizeEst = Math.max(12, Math.round(itemHEst * 0.55));
      const fontSizeEst = Math.max(10, Math.round(itemHEst * 0.5));

      const tempCvs = document.createElement('canvas');
      const tempCtx = tempCvs.getContext('2d')!;
      tempCtx.font = `bold ${fontSizeEst}px "Segoe UI", Roboto, sans-serif`;

      let maxTextW = 0;
      activeKeyEntries.forEach(entry => {
        const printDepth = entry.val === 0 ? 'SURFACE' : `${entry.val.toFixed(2)}"`;
        let displayName = entry.name;
        if (displayName.length > 20) displayName = `${displayName.substring(0, 19)}..`;
        const textW = tempCtx.measureText(`${displayName}=${printDepth}`).width;
        if (textW > maxTextW) maxTextW = textW;
      });

      boxW = Math.round(swatchSizeEst + maxTextW + fontSizeEst * 1.8);
      outputW = Math.max(croppedObjectW + margin * 2, boxW + margin * 2);
      outputH = Math.max(croppedObjectH + margin * 2, boxH + margin * 2);
      boxH = Math.round(outputH * 0.2);
    }

    const compositeCanvas = document.createElement('canvas');
    compositeCanvas.width = outputW;
    compositeCanvas.height = outputH;
    const compositeCtx = compositeCanvas.getContext('2d')!;
    compositeCtx.imageSmoothingEnabled = true;
    compositeCtx.imageSmoothingQuality = 'high';

    compositeCtx.fillStyle = bgStyles[bgChoice].fill;
    compositeCtx.fillRect(0, 0, outputW, outputH);

    const imgDrawX = margin;
    const imgDrawY = Math.floor((outputH - croppedObjectH) / 2);
    compositeCtx.drawImage(
      threeCanvas,
      minX,
      minY,
      croppedObjectW,
      croppedObjectH,
      imgDrawX,
      imgDrawY,
      croppedObjectW,
      croppedObjectH
    );

    if (activeKeyEntries.length > 0 && includeKeyOnCopy) {
      const keyPadding = Math.round(boxH * 0.12);
      const usableH = boxH - keyPadding * 2;
      const itemH = usableH / activeKeyEntries.length;
      const swatchSize = Math.max(12, Math.round(itemH * 0.55));
      const fontSize = Math.max(10, Math.round(itemH * 0.5));

      const boxX = imgDrawX + croppedObjectW - boxW - Math.round(boxH * 0.15);
      const boxY = imgDrawY + Math.round(boxH * 0.15);

      compositeCtx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      compositeCtx.strokeStyle = 'rgba(72, 101, 129, 0.7)';
      compositeCtx.lineWidth = Math.max(2, Math.round(boxH * 0.02));
      compositeCtx.beginPath();
      compositeCtx.roundRect(boxX, boxY, boxW, boxH, Math.round(boxH * 0.1));
      compositeCtx.fill();
      compositeCtx.stroke();

      const diaPatternUrl = generatePrintedDecPatternDataUrl();
      activeKeyEntries.forEach((entry, index) => {
        const currentY = boxY + keyPadding + index * itemH + itemH / 2;
        const swatchX = boxX + Math.round(fontSize * 0.6);
        const swatchY = currentY - swatchSize / 2;

        if (entry.isPrintedDec && diaPatternUrl) {
          const diaImg = new Image();
          diaImg.src = diaPatternUrl;
          compositeCtx.drawImage(diaImg, swatchX, swatchY, swatchSize, swatchSize);
        } else {
          compositeCtx.fillStyle = entry.hex;
          compositeCtx.strokeStyle = '#999999';
          compositeCtx.lineWidth = Math.max(1, Math.round(swatchSize * 0.08));
          compositeCtx.beginPath();
          compositeCtx.roundRect(swatchX, swatchY, swatchSize, swatchSize, Math.round(swatchSize * 0.15));
          compositeCtx.fill();
          compositeCtx.stroke();
        }

        const printDepth = entry.val === 0 ? 'SURFACE' : `${entry.val.toFixed(2)}"`;
        compositeCtx.fillStyle = '#243b53';
        compositeCtx.font = `bold ${fontSize}px "Segoe UI", Roboto, sans-serif`;
        compositeCtx.textAlign = 'left';
        compositeCtx.textBaseline = 'middle';

        let displayName = entry.name;
        if (displayName.length > 20) displayName = `${displayName.substring(0, 19)}..`;
        compositeCtx.fillText(`${displayName}=${printDepth}`, swatchX + swatchSize + Math.round(fontSize * 0.4), currentY);
      });
    }

    compositeCanvas.toBlob(blob => {
      if (blob) {
        const markSuccess = () => {
          setCopyFeedback(isCurrentView ? 'current' : 'iso');
          setTimeout(() => setCopyFeedback(null), 1500);
        };
        if (navigator.clipboard && typeof ClipboardItem !== 'undefined' && navigator.clipboard.write) {
          const item = new ClipboardItem({ 'image/png': blob });
          navigator.clipboard.write([item]).then(markSuccess).catch(() => {
            downloadBlob(blob, `${signName || 'sign'}_view.png`);
            markSuccess();
          });
        } else {
          downloadBlob(blob, `${signName || 'sign'}_view.png`);
          markSuccess();
        }
      }

      renderer.setPixelRatio(origPixelRatio);
      renderer.setSize(container.clientWidth, container.clientHeight, false);
      camera.position.copy(originalPosition);
      controls.target.copy(originalTarget);
      camera.updateProjectionMatrix();
      controls.update();
      renderer.render(scene, camera);
    }, 'image/png');
  };

  const recordVideoAnimation = async () => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!renderer || !scene || !camera || !controls) return;

    if (pendingVideoReady && pendingVideoRef.current) {
      const { blob, fileName } = pendingVideoRef.current;
      let savedSuccessfully = false;
      const isMp4 = fileName.endsWith('.mp4');
      if ('showSaveFilePicker' in window) {
        try {
          const handle = await (window as any).showSaveFilePicker({
            suggestedName: fileName,
            types: [
              {
                description: isMp4 ? 'MP4 Video File' : 'WebM Video File',
                accept: isMp4 ? { 'video/mp4': ['.mp4'] } : { 'video/webm': ['.webm'] },
              },
            ],
          });
          const writable = await handle.createWritable();
          await writable.write(blob);
          await writable.close();
          savedSuccessfully = true;
        } catch (err: any) {
          if (err?.name === 'AbortError') savedSuccessfully = true;
        }
      }
      if (!savedSuccessfully) {
        downloadBlob(blob, fileName);
      }
      pendingVideoRef.current = null;
      setPendingVideoReady(false);
      return;
    }

    deselectPole();
    const origFlying = isFlyAroundRef.current;
    const origRippling = isRipplingRef.current;
    isFlyAroundRef.current = false;
    controls.enabled = false;
    if (origFlying) {
      initFlyAround();
      camera.up.set(0, 1, 0);
    }

    const durationSec = 15.0;
    const fps = 30;

    let selectedMime = 'video/mp4';
    let fileExt = 'mp4';
    if (!MediaRecorder.isTypeSupported('video/mp4')) {
      if (MediaRecorder.isTypeSupported('video/mp4;codecs=avc1')) {
        selectedMime = 'video/mp4;codecs=avc1';
      } else if (MediaRecorder.isTypeSupported('video/webm;codecs=vp9')) {
        selectedMime = 'video/webm;codecs=vp9';
        fileExt = 'webm';
      } else {
        selectedMime = 'video/webm';
        fileExt = 'webm';
      }
    }

    try {
      const stream = renderer.domElement.captureStream(fps);
      let mediaRecorder: MediaRecorder;
      try {
        mediaRecorder = new MediaRecorder(stream, { mimeType: selectedMime, videoBitsPerSecond: 4000000 });
      } catch {
        mediaRecorder = new MediaRecorder(stream);
      }

      const chunks: Blob[] = [];
      mediaRecorder.ondataavailable = e => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      setRecordingStatus('Recording 0%...');
      const startTime = performance.now();
      mediaRecorder.start(100);

      const timer = setInterval(() => {
        const now = performance.now();
        const elapsedSec = (now - startTime) / 1000;
        const pct = Math.min(100, Math.round((elapsedSec / durationSec) * 100));
        setRecordingStatus(`Recording ${pct}%...`);

        if (origRippling) {
          rippleUniformsRef.current.uRippleTime.value = (now - rippleStartTimeRef.current) / 1000;
        }
        if (origFlying) {
          const camPos = getFlyCameraPosition(elapsedSec, durationSec);
          camera.position.copy(camPos);
          camera.lookAt(flyTargetRef.current);
        }
        renderer.render(scene, camera);

        if (elapsedSec >= durationSec) {
          clearInterval(timer);
          setRecordingStatus('Processing Video...');
          mediaRecorder.stop();
        }
      }, 1000 / fps);

      mediaRecorder.onstop = () => {
        const videoBlob = new Blob(chunks, { type: selectedMime });
        pendingVideoRef.current = {
          blob: videoBlob,
          fileName: `${(signName || 'sign_model').trim()}_animation.${fileExt}`,
        };
        setRecordingStatus(null);
        setPendingVideoReady(true);

        if (origFlying) {
          isFlyAroundRef.current = true;
          flyAroundStartTimeRef.current = performance.now();
          setIsFlyAround(true);
        } else {
          controls.enabled = true;
          camera.up.set(0, 0, 1);
        }
      };
    } catch (err) {
      console.error(err);
      setRecordingStatus(null);
      controls.enabled = true;
      alert('Unable to record canvas video in this browser.');
    }
  };

  return (
    <div
      className={`relative w-full h-full min-h-[480px] overflow-hidden select-none ${className || ''}`}
      style={{ background: bgStyles[bgChoice].css }}
    >
      {/* 3D Viewport Controls Dock (Top Right) */}
      <div className="absolute top-3 right-3 z-20 flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-900/85 backdrop-blur-md rounded-lg border border-slate-700/60 shadow-lg text-xs font-medium text-white max-w-[95%]">
        <select
          value={bgChoice}
          onChange={e => setBgChoice(e.target.value as any)}
          className="bg-slate-800 text-slate-200 border border-slate-700 rounded px-2 py-1 text-xs outline-none cursor-pointer hover:bg-slate-700 transition"
          title="Select Viewport Background"
        >
          <option value="studio">Studio Gradient</option>
          <option value="black">Black</option>
          <option value="white">White</option>
          <option value="gray">Med Gray</option>
          <option value="chroma">Chroma Green</option>
        </select>

        <button
          type="button"
          onClick={toggleFlyAround}
          className={`px-2.5 py-1 rounded transition text-xs font-semibold cursor-pointer ${
            isFlyAround ? 'bg-red-600 hover:bg-red-700' : 'bg-purple-600 hover:bg-purple-700'
          }`}
        >
          {isFlyAround ? '⏹️ Stop Fly Around' : '✈️ Fly Around'}
        </button>

        <div className="relative inline-flex items-center">
          <button
            type="button"
            onClick={toggleRipple}
            className={`px-2 py-1 rounded-l transition text-xs font-semibold cursor-pointer ${
              isRippleVfx ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {isRippleVfx ? '🌊 Stop Ripple' : '🌊 Ripple VFX'}
          </button>
          <button
            type="button"
            onClick={() => setShowRippleMenu(v => !v)}
            className="px-1.5 py-1 bg-blue-700 hover:bg-blue-800 rounded-r border-l border-blue-500/50 text-xs cursor-pointer"
            title="Ripple VFX Settings"
          >
            ⚙️
          </button>

          {showRippleMenu && (
            <div className="absolute top-full right-0 mt-2 w-52 p-3 bg-slate-900/95 border border-slate-700 rounded-lg shadow-xl flex flex-col gap-2.5 text-xs z-50">
              <div className="font-bold text-blue-400 border-b border-slate-700 pb-1">Wave Settings</div>
              <div>
                <div className="flex justify-between text-slate-300 mb-1">
                  <span>Wave Height (Amp):</span>
                  <span className="font-mono text-blue-300">{rippleAmp.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min="0.1"
                  max="3.0"
                  step="0.05"
                  value={rippleAmp}
                  onChange={e => {
                    const v = parseFloat(e.target.value);
                    setRippleAmp(v);
                    rippleUniformsRef.current.uRippleAmp.value = v;
                  }}
                  className="w-full accent-blue-500 cursor-pointer"
                />
              </div>
              <div>
                <div className="flex justify-between text-slate-300 mb-1">
                  <span>Frequency (Count):</span>
                  <span className="font-mono text-blue-300">{rippleFreq.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min="0.02"
                  max="0.6"
                  step="0.01"
                  value={rippleFreq}
                  onChange={e => {
                    const v = parseFloat(e.target.value);
                    setRippleFreq(v);
                    rippleUniformsRef.current.uRippleFreq.value = v;
                  }}
                  className="w-full accent-blue-500 cursor-pointer"
                />
              </div>
              <div>
                <div className="flex justify-between text-slate-300 mb-1">
                  <span>Wind Speed:</span>
                  <span className="font-mono text-blue-300">{rippleSpeed.toFixed(1)}x</span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="12.0"
                  step="0.5"
                  value={rippleSpeed}
                  onChange={e => {
                    const v = parseFloat(e.target.value);
                    setRippleSpeed(v);
                    rippleUniformsRef.current.uRippleSpeed.value = v;
                  }}
                  className="w-full accent-blue-500 cursor-pointer"
                />
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={recordVideoAnimation}
          disabled={!!recordingStatus}
          className={`px-2.5 py-1 disabled:opacity-60 rounded transition text-xs font-semibold cursor-pointer ${
            pendingVideoReady ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-cyan-600 hover:bg-cyan-700'
          }`}
        >
          {recordingStatus || (pendingVideoReady ? '💾 Choose Location & Save Video' : '🎥 Save MP4 Video')}
        </button>

        {(hasBaseArtwork || meshReady) && (
          <>
            <button
              type="button"
              onClick={() => setIncludeKeyOnCopy(v => !v)}
              className={`px-2.5 py-1 rounded transition text-xs font-semibold cursor-pointer ${
                includeKeyOnCopy ? 'bg-slate-600 hover:bg-slate-500' : 'bg-rose-700 hover:bg-rose-600'
              }`}
              title="Toggle Color Key Overlay when copying view"
            >
              {includeKeyOnCopy ? 'CB Key: INCLUDE' : 'CB Key: OMIT'}
            </button>
            <button
              type="button"
              onClick={() => executeCopyToClipboard(false)}
              className={`px-2.5 py-1 rounded transition text-xs font-semibold cursor-pointer ${
                copyFeedback === 'iso' ? 'bg-emerald-600' : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              {copyFeedback === 'iso' ? 'COPIED!' : 'Copy ISO View'}
            </button>
            <button
              type="button"
              onClick={() => executeCopyToClipboard(true)}
              className={`px-2.5 py-1 rounded transition text-xs font-semibold cursor-pointer ${
                copyFeedback === 'current' ? 'bg-emerald-600' : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              {copyFeedback === 'current' ? 'COPIED!' : 'Copy Current View'}
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => {
            const renderer = rendererRef.current;
            const scene = sceneRef.current;
            const camera = cameraRef.current;
            if (renderer && scene && camera) {
              renderer.render(scene, camera);
              const dataUrl = renderer.domElement.toDataURL('image/png');
              if (onSnapshotTaken) onSnapshotTaken(dataUrl);
            }
          }}
          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 rounded transition text-xs font-semibold cursor-pointer"
          title="Take snapshot and send to Formal Quote Preview"
        >
          📸 Snapshot to Quote
        </button>
      </div>

      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      <div className="absolute bottom-2 left-3 z-10 text-[11px] text-slate-400 bg-slate-900/60 backdrop-blur-sm px-2.5 py-1 rounded-md border border-slate-800/80 pointer-events-none">
        Left Click: Orbit · Right Click: Pan · Scroll: Zoom · Click Attachment: Select/Edit
      </div>
    </div>
  );
});

ThreeViewport.displayName = 'ThreeViewport';
