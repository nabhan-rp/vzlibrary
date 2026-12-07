'use client';

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  FLIPBOOK_CANVAS_H,
  FLIPBOOK_CANVAS_W,
  renderFlipbookPageToCanvas,
} from '@/lib/flipbookCanvas';
import {
  computePageCurlVertex,
  FLIPBOOK_BINDING_THEMES,
  getSpreadPair,
  type FlipbookBindingTheme,
  type FlipbookPage,
  type FlipbookTransitionPreset,
} from '@/lib/flipbookPages';
import type { LibraryItem } from '@/lib/types';

export interface Flipbook3DViewportProps {
  item: LibraryItem;
  pages: FlipbookPage[];
  spreadIndex: number;
  rtl: boolean;
  zoomedIn: boolean;
  binding: FlipbookBindingTheme;
  transitionPreset: FlipbookTransitionPreset;
  onFlipNext: () => void;
  onFlipPrev: () => void;
  onReady?: () => void;
}

const PAGE_W = 2.12;
const PAGE_H = 2.84;
const BOOK_BASE_Y = 0.24;
const SEG_X = 24;
const SEG_Y = 8;

function createWoodDeskTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#261D17';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 3) {
      const wave = Math.sin(y * 0.045) * 14 + Math.cos(y * 0.13) * 6;
      const tone = 34 + Math.round(wave * 0.55);
      ctx.fillStyle = `rgb(${tone + 10}, ${tone}, ${Math.max(16, tone - 7)})`;
      ctx.fillRect(0, y, 512, 3);
    }
    ctx.strokeStyle = 'rgba(12, 8, 6, 0.25)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(0, i * 128 + 1);
      ctx.lineTo(512, i * 128 + 1);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 16, 128, 128, 122);
    grad.addColorStop(0, 'rgba(6, 8, 12, 0.58)');
    grad.addColorStop(0.6, 'rgba(6, 8, 12, 0.26)');
    grad.addColorStop(1, 'rgba(6, 8, 12, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPaperEdgeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#EFE9DC';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = 'rgba(120, 108, 92, 0.28)';
    for (let y = 0; y < 128; y += 4) {
      ctx.fillRect(0, y, 128, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createPagePlaneGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const cols = SEG_X + 1;
  const rows = SEG_Y + 1;
  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const indices: number[] = [];

  for (let r = 0; r < rows; r += 1) {
    const vNorm = r / SEG_Y; // 0 bottom -> 1 top
    for (let c = 0; c < cols; c += 1) {
      const uNorm = c / SEG_X; // 0 spine -> 1 outer edge
      const idx = r * cols + c;
      positions[idx * 3] = uNorm * PAGE_W;
      positions[idx * 3 + 1] = 0;
      positions[idx * 3 + 2] = -(vNorm - 0.5) * PAGE_H;

      uvs[idx * 2] = uNorm;
      uvs[idx * 2 + 1] = vNorm;
    }
  }

  for (let r = 0; r < SEG_Y; r += 1) {
    for (let c = 0; c < SEG_X; c += 1) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      indices.push(a, b, e);
      indices.push(a, e, d);
    }
  }

  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function updateTurningGeometry(
  geo: THREE.BufferGeometry,
  progress: number,
  direction: 1 | -1,
  preset: FlipbookTransitionPreset,
  isBackFace: boolean,
): void {
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  const cols = SEG_X + 1;
  const rows = SEG_Y + 1;

  for (let r = 0; r < rows; r += 1) {
    const v = r / SEG_Y - 0.5;
    for (let c = 0; c < cols; c += 1) {
      const u = c / SEG_X;
      const pt = computePageCurlVertex(u, v, PAGE_W, PAGE_H, progress, direction, preset);
      const idx = r * cols + c;
      // Offset back face infinitesimally downward along Y so front & back textures never Z-fight
      const offset = isBackFace ? -0.0025 : 0.0025;
      posAttr.setXYZ(idx, pt.x, pt.y + offset, pt.z);
    }
  }
  posAttr.needsUpdate = true;
  geo.computeVertexNormals();
}

export function Flipbook3DViewport({
  item,
  pages,
  spreadIndex,
  rtl,
  zoomedIn,
  binding,
  transitionPreset,
  onFlipNext,
  onFlipPrev,
  onReady,
}: Flipbook3DViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  // Latest callbacks & mutable state synced to the Three.js loop without re-creating WebGL context
  const callbacksRef = useRef({ onFlipNext, onFlipPrev, onReady });
  const propsRef = useRef({ item, pages, spreadIndex, rtl, zoomedIn, binding, transitionPreset });
  const sceneApiRef = useRef<{
    syncSpread: (targetSpread: number, animate: boolean) => void;
    syncBinding: (nextBinding: FlipbookBindingTheme) => void;
    syncCameraZoom: (zoom: boolean) => void;
    redrawAllVisible: () => void;
  } | null>(null);

  useEffect(() => {
    callbacksRef.current = { onFlipNext, onFlipPrev, onReady };
  }, [onFlipNext, onFlipPrev, onReady]);

  useEffect(() => {
    const prev = propsRef.current;
    const spreadChanged = prev.spreadIndex !== spreadIndex || prev.rtl !== rtl;
    const bindingChanged = prev.binding !== binding;
    const zoomChanged = prev.zoomedIn !== zoomedIn;
    propsRef.current = { item, pages, spreadIndex, rtl, zoomedIn, binding, transitionPreset };

    if (sceneApiRef.current) {
      if (bindingChanged) {
        sceneApiRef.current.syncBinding(binding);
      }
      if (spreadChanged) {
        sceneApiRef.current.syncSpread(spreadIndex, prev.rtl === rtl);
      }
      if (zoomChanged) {
        sceneApiRef.current.syncCameraZoom(zoomedIn);
      }
    }
  }, [item, pages, spreadIndex, rtl, zoomedIn, binding, transitionPreset]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let rafId = 0;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    const loadedImages = new Map<string, HTMLImageElement>();

    // Detect Software WebGL (SwiftShader/llvmpipe) to keep software rendering crisp and responsive
    let isSoftwareGl = false;
    try {
      const probeCanvas = document.createElement('canvas');
      const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
      if (probeGl) {
        const dbg = probeGl.getExtension('WEBGL_debug_renderer_info');
        const rendererStr = dbg
          ? String(probeGl.getParameter(dbg.UNMASKED_RENDERER_WEBGL))
          : String(probeGl.getParameter(probeGl.RENDERER));
        isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
      }
    } catch {
      isSoftwareGl = false;
    }

    const width = Math.max(320, container.clientWidth || 800);
    const height = Math.max(240, container.clientHeight || 520);

    // 1. Renderer Setup
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('aria-label', `Tampilan Flipbook 3D ${propsRef.current.item.title}`);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // 2. Scene, Fog & Environment
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#14171F');
    scene.fog = new THREE.FogExp2(0x14171f, 0.036);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.65;

    // 3. Camera & OrbitControls
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 80);
    const deskCamPos = new THREE.Vector3(0, 5.75, 5.65);
    const zoomCamPos = new THREE.Vector3(0, 4.15, 2.75);
    const defaultTarget = new THREE.Vector3(0, 0.25, 0.08);

    camera.position.copy(propsRef.current.zoomedIn ? zoomCamPos : deskCamPos);
    camera.lookAt(defaultTarget);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(defaultTarget);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 3.4;
    controls.maxDistance = 12.2;
    controls.maxPolarAngle = Math.PI * 0.44;
    controls.minPolarAngle = 0.22;
    controls.enablePan = false;

    let cameraTransitionTarget: THREE.Vector3 | null = null;
    const onControlsStart = () => {
      cameraTransitionTarget = null;
    };
    controls.addEventListener('start', onControlsStart);

    // 4. Three-Point Archival Studio Lighting
    const hemiLight = new THREE.HemisphereLight(0xdce8ff, 0x3b2c20, 0.52);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.15);
    keyLight.position.set(-4.5, 8.2, 4.4);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 22;
    keyLight.shadow.camera.left = -6;
    keyLight.shadow.camera.right = 6;
    keyLight.shadow.camera.top = 6;
    keyLight.shadow.camera.bottom = -6;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x9ec5ff, 0.48);
    rimLight.position.set(5.4, 4.8, -5.2);
    scene.add(rimLight);

    const lampGlowLight = new THREE.PointLight(0xffcb82, 1.6, 10, 1.8);
    lampGlowLight.position.set(-3.15, 2.3, -1.35);
    scene.add(lampGlowLight);

    // 5. Grounded Wooden Library Desk (y = 0)
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const woodTex = createWoodDeskTexture(maxAniso);
    const deskGeo = new THREE.BoxGeometry(22, 0.4, 14);
    const deskMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.78,
      metalness: 0.04,
    });
    const deskMesh = new THREE.Mesh(deskGeo, deskMat);
    deskMesh.position.set(0, -0.2, 0);
    deskMesh.receiveShadow = !isSoftwareGl;
    scene.add(deskMesh);

    // Soft contact shadow directly under the hardcover book
    const shadowTex = createContactShadowTexture();
    const shadowPlaneGeo = new THREE.PlaneGeometry(6.2, 4.4);
    const shadowPlaneMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    });
    const contactShadow = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(0, 0.012, 0);
    scene.add(contactShadow);

    // 6. Composite Studio Props (All Grounded at y = 0)
    const initialBinding = FLIPBOOK_BINDING_THEMES[propsRef.current.binding];
    const brassMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(initialBinding.brassHex),
      metalness: 0.85,
      roughness: 0.26,
    });

    // 6a. Brass Architect Desk Lamp (Left Rear, 6 parts, grounded at y = 0)
    const lampGroup = new THREE.Group();
    lampGroup.position.set(-4.15, 0, -1.9);
    lampGroup.rotation.y = 0.48;

    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.64, 0.14, 24), brassMat);
    lampBase.position.y = 0.07;
    lampBase.castShadow = !isSoftwareGl;
    lampBase.receiveShadow = !isSoftwareGl;
    lampGroup.add(lampBase);

    const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 1.55, 14), brassMat);
    lampStem.position.set(0, 0.82, -0.14);
    lampStem.rotation.x = -0.18;
    lampStem.castShadow = !isSoftwareGl;
    lampGroup.add(lampStem);

    const lampJoint = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 14), brassMat);
    lampJoint.position.set(0, 1.56, -0.28);
    lampGroup.add(lampJoint);

    const lampArm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 1.38, 12), brassMat);
    lampArm.position.set(0, 2.02, 0.24);
    lampArm.rotation.x = 0.82;
    lampArm.castShadow = !isSoftwareGl;
    lampGroup.add(lampArm);

    const shadeMat = new THREE.MeshStandardMaterial({
      color: '#1A3B2E',
      metalness: 0.35,
      roughness: 0.32,
      side: THREE.DoubleSide,
    });
    const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.52, 0.56, 24, 1, true), shadeMat);
    lampShade.position.set(0, 2.34, 0.72);
    lampShade.rotation.x = 0.24;
    lampShade.castShadow = !isSoftwareGl;
    lampGroup.add(lampShade);

    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#FFF5DD',
      emissive: new THREE.Color('#FFB84D'),
      emissiveIntensity: 1.8,
      roughness: 0.2,
    });
    const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), bulbMat);
    lampBulb.position.set(0, 2.18, 0.75);
    lampGroup.add(lampBulb);
    scene.add(lampGroup);

    // 6b. Glass Inkwell & Lacquered Fountain Pen (Right Rear, 5 parts, grounded at y = 0)
    const inkwellGroup = new THREE.Group();
    inkwellGroup.position.set(3.85, 0, -1.55);

    const inkGlassMat = new THREE.MeshStandardMaterial({
      color: '#1C2838',
      metalness: 0.25,
      roughness: 0.12,
    });
    const inkBody = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.48, 0.58), inkGlassMat);
    inkBody.position.y = 0.24;
    inkBody.rotation.y = 0.25;
    inkBody.castShadow = !isSoftwareGl;
    inkwellGroup.add(inkBody);

    const inkNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.14, 16), inkGlassMat);
    inkNeck.position.y = 0.54;
    inkwellGroup.add(inkNeck);

    const inkCap = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.12, 16), brassMat);
    inkCap.position.y = 0.65;
    inkwellGroup.add(inkCap);

    const penRestMat = new THREE.MeshStandardMaterial({
      color: '#3B261C',
      roughness: 0.65,
      metalness: 0.05,
    });
    const penRest = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.24), penRestMat);
    penRest.position.set(-0.35, 0.04, 0.72);
    penRest.rotation.y = -0.35;
    inkwellGroup.add(penRest);

    const penBarrelMat = new THREE.MeshStandardMaterial({
      color: '#181B22',
      roughness: 0.24,
      metalness: 0.4,
    });
    const penBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.032, 1.55, 12), penBarrelMat);
    penBarrel.position.set(-0.35, 0.12, 0.72);
    penBarrel.rotation.z = Math.PI / 2;
    penBarrel.rotation.y = -0.35;
    inkwellGroup.add(penBarrel);

    const penNib = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.22, 10), brassMat);
    penNib.position.set(0.42, 0.12, 0.99);
    penNib.rotation.z = -Math.PI / 2;
    penNib.rotation.y = -0.35;
    inkwellGroup.add(penNib);
    scene.add(inkwellGroup);

    // 7. Composite Open Hardcover Book (bookGroup, grounded at y = 0)
    const bookGroup = new THREE.Group();
    scene.add(bookGroup);

    const coverMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(initialBinding.coverHex),
      roughness: 0.76,
      metalness: 0.06,
    });
    const spineMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(initialBinding.spineHex),
      roughness: 0.7,
      metalness: 0.08,
    });
    const paperEdgeTex = createPaperEdgeTexture();
    const paperBlockMat = new THREE.MeshStandardMaterial({
      map: paperEdgeTex,
      color: new THREE.Color(initialBinding.paperHex),
      roughness: 0.9,
      metalness: 0.0,
    });

    const boardW = PAGE_W + 0.18;
    const boardH = PAGE_H + 0.2;
    const boardThickness = 0.08;

    // Left & Right Hardcover Boards
    const leftBoard = new THREE.Mesh(new THREE.BoxGeometry(boardW, boardThickness, boardH), coverMat);
    leftBoard.position.set(-boardW / 2 - 0.06, boardThickness / 2, 0);
    leftBoard.castShadow = !isSoftwareGl;
    leftBoard.receiveShadow = !isSoftwareGl;
    bookGroup.add(leftBoard);

    const rightBoard = new THREE.Mesh(new THREE.BoxGeometry(boardW, boardThickness, boardH), coverMat);
    rightBoard.position.set(boardW / 2 + 0.06, boardThickness / 2, 0);
    rightBoard.castShadow = !isSoftwareGl;
    rightBoard.receiveShadow = !isSoftwareGl;
    bookGroup.add(rightBoard);

    // Central Archival Spine
    const spineMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, boardH, 16, 1, false, 0, Math.PI),
      spineMat,
    );
    spineMesh.rotation.x = Math.PI / 2;
    spineMesh.rotation.z = Math.PI;
    spineMesh.position.set(0, 0.11, 0);
    bookGroup.add(spineMesh);

    // 4 Brass Corner Clasps
    const claspGeo = new THREE.BoxGeometry(0.18, 0.095, 0.18);
    const claspCoords: Array<[number, number]> = [
      [-boardW - 0.02, -boardH / 2 + 0.05],
      [-boardW - 0.02, boardH / 2 - 0.05],
      [boardW + 0.02, -boardH / 2 + 0.05],
      [boardW + 0.02, boardH / 2 - 0.05],
    ];
    claspCoords.forEach(([cx, cz]) => {
      const clasp = new THREE.Mesh(claspGeo, brassMat);
      clasp.position.set(cx, 0.05, cz);
      bookGroup.add(clasp);
    });

    // Silk Bookmark Ribbon peeking out bottom of spine
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: '#B91C1C',
      roughness: 0.65,
      metalness: 0.05,
    });
    const ribbonMesh = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.012, 0.42), ribbonMat);
    ribbonMesh.position.set(0.06, 0.025, boardH / 2 + 0.12);
    ribbonMesh.rotation.y = 0.14;
    bookGroup.add(ribbonMesh);

    // Left & Right Paper Stacks
    const stackH = BOOK_BASE_Y - boardThickness;
    const leftStack = new THREE.Mesh(new THREE.BoxGeometry(PAGE_W, stackH, PAGE_H), paperBlockMat);
    leftStack.position.set(-PAGE_W / 2 - 0.02, boardThickness + stackH / 2, 0);
    leftStack.castShadow = !isSoftwareGl;
    leftStack.receiveShadow = !isSoftwareGl;
    bookGroup.add(leftStack);

    const rightStack = new THREE.Mesh(new THREE.BoxGeometry(PAGE_W, stackH, PAGE_H), paperBlockMat);
    rightStack.position.set(PAGE_W / 2 + 0.02, boardThickness + stackH / 2, 0);
    rightStack.castShadow = !isSoftwareGl;
    rightStack.receiveShadow = !isSoftwareGl;
    bookGroup.add(rightStack);

    // 8. Canvas Textures for Static Left/Right Pages + Turning Sheet Front/Back
    const makePageCanvas = () => {
      const c = document.createElement('canvas');
      c.width = FLIPBOOK_CANVAS_W;
      c.height = FLIPBOOK_CANVAS_H;
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(8, maxAniso);
      return { canvas: c, tex };
    };

    const leftSlot = makePageCanvas();
    const rightSlot = makePageCanvas();
    const turnFrontSlot = makePageCanvas();
    const turnBackSlot = makePageCanvas();

    const leftPageMat = new THREE.MeshStandardMaterial({
      map: leftSlot.tex,
      roughness: 0.86,
      metalness: 0.0,
    });
    const rightPageMat = new THREE.MeshStandardMaterial({
      map: rightSlot.tex,
      roughness: 0.86,
      metalness: 0.0,
    });

    const pageSurfaceGeo = new THREE.PlaneGeometry(PAGE_W, PAGE_H);
    const leftPageMesh = new THREE.Mesh(pageSurfaceGeo, leftPageMat);
    leftPageMesh.rotation.x = -Math.PI / 2;
    leftPageMesh.position.set(-PAGE_W / 2 - 0.02, BOOK_BASE_Y + 0.004, 0);
    leftPageMesh.receiveShadow = !isSoftwareGl;
    leftPageMesh.name = 'left-page';
    leftPageMesh.layers.enable(1);
    bookGroup.add(leftPageMesh);

    const rightPageMesh = new THREE.Mesh(pageSurfaceGeo, rightPageMat);
    rightPageMesh.rotation.x = -Math.PI / 2;
    rightPageMesh.position.set(PAGE_W / 2 + 0.02, BOOK_BASE_Y + 0.004, 0);
    rightPageMesh.receiveShadow = !isSoftwareGl;
    rightPageMesh.name = 'right-page';
    rightPageMesh.layers.enable(1);
    bookGroup.add(rightPageMesh);

    // Animated Spine-Pivoted Turning Sheet (Front + Back Separate Faces)
    const turnFrontGeo = createPagePlaneGeometry();
    const turnBackGeo = createPagePlaneGeometry();
    // Mirror UVs horizontally on back face so text reads correctly once flipped over
    const backUvs = turnBackGeo.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < backUvs.count; i += 1) {
      backUvs.setX(i, 1 - backUvs.getX(i));
    }
    backUvs.needsUpdate = true;

    const turnFrontMat = new THREE.MeshStandardMaterial({
      map: turnFrontSlot.tex,
      roughness: 0.84,
      metalness: 0.0,
      side: THREE.FrontSide,
    });
    const turnBackMat = new THREE.MeshStandardMaterial({
      map: turnBackSlot.tex,
      roughness: 0.84,
      metalness: 0.0,
      side: THREE.BackSide,
    });

    const turnGroup = new THREE.Group();
    turnGroup.position.set(0, BOOK_BASE_Y + 0.009, 0);
    turnGroup.visible = false;

    const turnFrontMesh = new THREE.Mesh(turnFrontGeo, turnFrontMat);
    const turnBackMesh = new THREE.Mesh(turnBackGeo, turnBackMat);
    turnGroup.add(turnFrontMesh);
    turnGroup.add(turnBackMesh);
    bookGroup.add(turnGroup);

    // State tracking for spread display & turn animation
    let displayedSpread = propsRef.current.spreadIndex;
    let animActive = false;
    let animProgress = 0;
    let animDirection: 1 | -1 = 1; // 1 = right-to-left physical curl, -1 = left-to-right physical curl
    let animTargetSpread = displayedSpread;

    const drawSlot = (
      slot: { canvas: HTMLCanvasElement; tex: THREE.CanvasTexture },
      page: FlipbookPage | null,
      side: 'left' | 'right',
    ) => {
      renderFlipbookPageToCanvas(
        slot.canvas,
        page,
        propsRef.current.item,
        propsRef.current.binding,
        side,
        loadedImages,
      );
      slot.tex.needsUpdate = true;
    };

    const renderStaticSpread = (spreadIdx: number) => {
      const pair = getSpreadPair(propsRef.current.pages, spreadIdx, propsRef.current.rtl);
      drawSlot(leftSlot, pair.leftPage, 'left');
      drawSlot(rightSlot, pair.rightPage, 'right');
      displayedSpread = pair.spreadIndex;
    };

    const startTurnAnimation = (targetSpread: number) => {
      const { pages: curPages, rtl: curRtl } = propsRef.current;
      const fromPair = getSpreadPair(curPages, displayedSpread, curRtl);
      const toPair = getSpreadPair(curPages, targetSpread, curRtl);

      if (toPair.spreadIndex === fromPair.spreadIndex) {
        renderStaticSpread(toPair.spreadIndex);
        return;
      }

      const advancing = toPair.spreadIndex > fromPair.spreadIndex;
      // In LTR advancing flips right -> left (direction = 1).
      // In RTL advancing flips left -> right (direction = -1) just like physical manga!
      animDirection = curRtl ? (advancing ? -1 : 1) : advancing ? 1 : -1;
      animTargetSpread = toPair.spreadIndex;
      animProgress = 0;
      animActive = true;

      if (animDirection === 1) {
        // Right page curls over to become the new Left page
        drawSlot(leftSlot, fromPair.leftPage, 'left');
        drawSlot(rightSlot, toPair.rightPage, 'right');
        drawSlot(turnFrontSlot, fromPair.rightPage, 'right');
        drawSlot(turnBackSlot, toPair.leftPage, 'left');
      } else {
        // Left page curls over to become the new Right page
        drawSlot(leftSlot, toPair.leftPage, 'left');
        drawSlot(rightSlot, fromPair.rightPage, 'right');
        drawSlot(turnFrontSlot, toPair.rightPage, 'right');
        drawSlot(turnBackSlot, fromPair.leftPage, 'left');
      }

      updateTurningGeometry(
        turnFrontGeo,
        0,
        animDirection,
        propsRef.current.transitionPreset,
        false,
      );
      updateTurningGeometry(
        turnBackGeo,
        0,
        animDirection,
        propsRef.current.transitionPreset,
        true,
      );
      turnGroup.visible = true;
    };

    // Preload cover & panel artwork asynchronously so textures refresh automatically when loaded
    const imageUrls = new Set<string>();
    for (const p of propsRef.current.pages) {
      if (p.imageUrl) imageUrls.add(p.imageUrl);
    }
    imageUrls.forEach((url) => {
      const img = new window.Image();
      if (!url.startsWith('/')) {
        img.crossOrigin = 'anonymous';
      }
      img.referrerPolicy = 'no-referrer';
      img.onload = () => {
        if (disposed) return;
        loadedImages.set(url, img);
        if (!animActive) {
          renderStaticSpread(displayedSpread);
        }
      };
      img.src = url;
      if (img.complete && img.naturalWidth > 0) {
        loadedImages.set(url, img);
      }
    });

    // Initial spread draw
    renderStaticSpread(propsRef.current.spreadIndex);

    // Expose live update API to React effects
    sceneApiRef.current = {
      syncSpread: (nextSpread: number, animate: boolean) => {
        if (animate) {
          startTurnAnimation(nextSpread);
        } else {
          animActive = false;
          turnGroup.visible = false;
          renderStaticSpread(nextSpread);
        }
      },
      syncBinding: (nextBindingKey: FlipbookBindingTheme) => {
        const cfg = FLIPBOOK_BINDING_THEMES[nextBindingKey];
        coverMat.color.set(cfg.coverHex);
        spineMat.color.set(cfg.spineHex);
        paperBlockMat.color.set(cfg.paperHex);
        brassMat.color.set(cfg.brassHex);
        if (!animActive) {
          renderStaticSpread(displayedSpread);
        }
      },
      syncCameraZoom: (zoom: boolean) => {
        cameraTransitionTarget = (zoom ? zoomCamPos : deskCamPos).clone();
      },
      redrawAllVisible: () => {
        if (!animActive) renderStaticSpread(displayedSpread);
      },
    };

    // 9. Raycast Click-to-Flip on Left / Right Pages (Layer 1)
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      const moveDist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (moveDist > 7) return; // User was orbiting camera, not clicking a page

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects([leftPageMesh, rightPageMesh], false);
      if (hits.length === 0) return;

      const hitName = hits[0].object.name;
      const isRtl = propsRef.current.rtl;
      if (hitName === 'right-page') {
        if (isRtl) callbacksRef.current.onFlipPrev();
        else callbacksRef.current.onFlipNext();
      } else if (hitName === 'left-page') {
        if (isRtl) callbacksRef.current.onFlipNext();
        else callbacksRef.current.onFlipPrev();
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // 10. ResizeObserver for fluid responsive layout
    const resizeObserver = new ResizeObserver((entries) => {
      if (disposed) return;
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(300, Math.round(entry.contentRect.width));
      const h = Math.max(220, Math.round(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // 11. Render Loop with Mandatory Software-WebGL `afterDraw` Fence Sync Pacing
    const gl2 = renderer.getContext() as WebGL2RenderingContext;
    const afterDraw = (fn: () => void) => {
      if (!isSoftwareGl || typeof gl2.fenceSync !== 'function') {
        rafId = requestAnimationFrame(fn);
        return;
      }
      const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        timerId = setTimeout(fn, 80);
        return;
      }
      gl2.flush();
      const poll = () => {
        if (disposed) {
          gl2.deleteSync(sync);
          return;
        }
        const status = gl2.clientWaitSync(sync, 0, 0);
        if (status === gl2.TIMEOUT_EXPIRED) {
          timerId = setTimeout(poll, 16);
        } else {
          gl2.deleteSync(sync);
          timerId = setTimeout(fn, 80);
        }
      };
      timerId = setTimeout(poll, 16);
    };

    let lastTime = performance.now();
    let readySignaled = false;

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      // Subtle living lamp warmth breathing
      lampGlowLight.intensity = 1.55 + Math.sin(now * 0.0018) * 0.08;

      // Smooth scripted zoom camera damping (stops automatically on arrival or user orbit)
      if (cameraTransitionTarget) {
        const lerpAlpha = isSoftwareGl ? 0.35 : Math.min(1, dt * 6.5);
        camera.position.lerp(cameraTransitionTarget, lerpAlpha);
        if (camera.position.distanceTo(cameraTransitionTarget) < 0.03) {
          camera.position.copy(cameraTransitionTarget);
          cameraTransitionTarget = null;
        }
      }

      // Page-curl animation step
      if (animActive) {
        const speed = propsRef.current.transitionPreset === 'slide-snap' ? 3.2 : 2.15;
        animProgress += isSoftwareGl ? 0.22 : dt * speed;
        if (animProgress >= 1) {
          animActive = false;
          turnGroup.visible = false;
          renderStaticSpread(animTargetSpread);
        } else {
          updateTurningGeometry(
            turnFrontGeo,
            animProgress,
            animDirection,
            propsRef.current.transitionPreset,
            false,
          );
          updateTurningGeometry(
            turnBackGeo,
            animProgress,
            animDirection,
            propsRef.current.transitionPreset,
            true,
          );
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (!readySignaled) {
        readySignaled = true;
        callbacksRef.current.onReady?.();
      }

      afterDraw(tick);
    };

    tick();

    // 12. Full Disposal on Unmount
    return () => {
      disposed = true;
      sceneApiRef.current = null;
      cancelAnimationFrame(rafId);
      if (timerId !== null) clearTimeout(timerId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlsStart);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            if (!m) return;
            if ('map' in m && m.map instanceof THREE.Texture) m.map.dispose();
            m.dispose();
          });
        }
      });

      woodTex.dispose();
      shadowTex.dispose();
      paperEdgeTex.dispose();
      leftSlot.tex.dispose();
      rightSlot.tex.dispose();
      turnFrontSlot.tex.dispose();
      turnBackSlot.tex.dispose();
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={mountRef} data-testid="flipbook-3d-viewport" className="h-full w-full cursor-grab active:cursor-grabbing" />;
}
