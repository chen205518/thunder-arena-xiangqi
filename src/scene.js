import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PIECE_NAMES, RED } from './rules.js';

const STEP = 1.05;
const BOARD_Y = 0.27;
const gridPosition = (row, col) => new THREE.Vector3((col - 4) * STEP, BOARD_Y + 0.015, (row - 4.5) * STEP);
const mat = (color, roughness = 0.65, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const WOOD = mat(0x9c6236, 0.38);
const DARK_WOOD = mat(0x604026, 0.48);
const GOLD = mat(0xd8aa62, 0.35, 0.35);

function mesh(geometry, material, parent, position = [0, 0, 0], scale = [1, 1, 1]) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(...position);
  object.scale.set(...scale);
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

function sphere(parent, material, position, scale = [1, 1, 1], detail = 16) {
  return mesh(new THREE.SphereGeometry(0.5, detail, Math.max(8, detail * 0.75)), material, parent, position, scale);
}

function box(parent, material, position, size, radius = 0) {
  return mesh(radius ? new RoundedBoxGeometry(...size, 3, radius) : new THREE.BoxGeometry(...size), material, parent, position);
}

function branch(parent, from, to, radius, material) {
  const start = new THREE.Vector3(...from);
  const end = new THREE.Vector3(...to);
  const object = mesh(new THREE.CylinderGeometry(radius * 0.7, radius, start.distanceTo(end), 8), material, parent);
  object.position.copy(start).add(end).multiplyScalar(0.5);
  object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.sub(start).normalize());
  return object;
}

function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function woodTexture() {
  return canvasTexture(768, 768, (ctx, width, height) => {
    const gradient = ctx.createLinearGradient(0, 0, width, 0);
    gradient.addColorStop(0, '#8f542f');
    gradient.addColorStop(0.45, '#bd8350');
    gradient.addColorStop(1, '#89502e');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    for (let i = 0; i < 220; i++) {
      const x = Math.random() * width;
      ctx.strokeStyle = `rgba(74,38,19,${Math.random() * 0.13})`;
      ctx.lineWidth = Math.random() * 2 + 0.3;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      for (let y = 0; y <= height; y += 24) ctx.lineTo(x + Math.sin(y * 0.024 + i) * 8, y);
      ctx.stroke();
    }
  });
}

function boardTexture() {
  return canvasTexture(1200, 1320, (ctx, width, height) => {
    const paper = ctx.createRadialGradient(570, 580, 50, 600, 650, 800);
    paper.addColorStop(0, '#f4e8c9');
    paper.addColorStop(0.7, '#e9d6ad');
    paper.addColorStop(1, '#d8ba86');
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, width, height);
    for (let i = 0; i < 2400; i++) {
      ctx.fillStyle = `rgba(103,71,35,${Math.random() * 0.035})`;
      ctx.fillRect(Math.random() * width, Math.random() * height, Math.random() * 3 + 0.3, 0.6);
    }
    const xy = (row, col) => [112 + col * 122, 104 + row * 123.5];
    const river = ctx.createLinearGradient(0, 570, 0, 740);
    river.addColorStop(0, 'rgba(141,177,151,.08)');
    river.addColorStop(0.5, 'rgba(127,171,153,.38)');
    river.addColorStop(1, 'rgba(141,177,151,.08)');
    ctx.fillStyle = river;
    ctx.fillRect(85, 574, 1030, 165);
    ctx.strokeStyle = 'rgba(89,132,116,.16)';
    ctx.lineWidth = 2;
    for (let y = 610; y < 720; y += 25) {
      ctx.beginPath();
      for (let x = 90; x <= 1110; x += 12) ctx.lineTo(x, y + Math.sin(x * 0.024 + y) * 3);
      ctx.stroke();
    }
    ctx.strokeStyle = '#84603a';
    ctx.lineWidth = 3;
    for (let row = 0; row < 10; row++) {
      const [x1, y] = xy(row, 0), [x2] = xy(row, 8);
      ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke();
    }
    for (let col = 0; col < 9; col++) {
      const [x, y1] = xy(0, col), [, y2] = xy(9, col);
      if (col === 0 || col === 8) {
        ctx.beginPath(); ctx.moveTo(x, y1); ctx.lineTo(x, y2); ctx.stroke();
      } else {
        const [, r1] = xy(4, col), [, r2] = xy(5, col);
        ctx.beginPath(); ctx.moveTo(x, y1); ctx.lineTo(x, r1); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x, r2); ctx.lineTo(x, y2); ctx.stroke();
      }
    }
    for (const top of [0, 7]) {
      const [x1, y1] = xy(top, 3), [x2, y2] = xy(top + 2, 5);
      const [x3, y3] = xy(top, 5), [x4, y4] = xy(top + 2, 3);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.moveTo(x3, y3); ctx.lineTo(x4, y4); ctx.stroke();
    }
    const marks = [[2, 1], [2, 7], [7, 1], [7, 7], ...[0, 2, 4, 6, 8].flatMap(col => [[3, col], [6, col]])];
    ctx.lineWidth = 2;
    for (const [row, col] of marks) {
      const [x, y] = xy(row, col);
      for (const side of [-1, 1]) {
        if ((col === 0 && side < 0) || (col === 8 && side > 0)) continue;
        for (const vertical of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(x + side * 9, y + vertical * 22);
          ctx.lineTo(x + side * 9, y + vertical * 9);
          ctx.lineTo(x + side * 22, y + vertical * 9);
          ctx.stroke();
        }
      }
    }
    ctx.fillStyle = '#765a38';
    ctx.font = '54px "STKaiti", "KaiTi", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('楚 河', 340, 655);
    ctx.fillText('漢 界', 860, 655);
    ctx.font = '19px "STKaiti", "KaiTi", serif';
    ctx.fillStyle = 'rgba(109,83,47,.5)';
    ctx.fillText('枫 涟 · 莲 境', 600, 655);
    ctx.strokeStyle = 'rgba(122,82,42,.5)';
    ctx.lineWidth = 3;
    ctx.strokeRect(70, 60, 1060, 1200);
  });
}

function fallbackPiece(piece) {
  const group = new THREE.Group();
  const side = new THREE.MeshStandardMaterial({ color: 0xd8ae71, roughness: 0.3 });
  const top = new THREE.MeshStandardMaterial({ color: 0xead2a2, roughness: 0.32 });
  const points = [
    new THREE.Vector2(0.36, 0), new THREE.Vector2(0.43, 0.025),
    new THREE.Vector2(0.447, 0.07), new THREE.Vector2(0.447, 0.2),
    new THREE.Vector2(0.425, 0.25), new THREE.Vector2(0.375, 0.277),
    new THREE.Vector2(0.335, 0.281),
  ];
  const body = mesh(new THREE.LatheGeometry(points, 64), side, group);
  body.material = [side, top];
  const diskTexture = canvasTexture(256, 256, (ctx, size) => {
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = piece.color === RED ? '#9e2930' : '#28221d';
    ctx.font = '700 158px "STKaiti", "KaiTi", serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(PIECE_NAMES[piece.type][piece.color], 128, 137);
  });
  const disk = mesh(new THREE.CircleGeometry(0.33, 48), new THREE.MeshStandardMaterial({ map: diskTexture, transparent: true, roughness: 0.35, polygonOffset: true, polygonOffsetFactor: -1 }), group, [0, 0.284, 0]);
  disk.rotation.x = -Math.PI / 2;
  return group;
}

export class ArenaScene {
  constructor(container, onSquareClick) {
    this.container = container;
    this.onSquareClick = onSquareClick;
    this.pieceMeshes = new Map();
    this.animations = [];
    this.koi = [];
    this.mists = [];
    this.lotusFlowers = [];
    this.currentPieces = [];
    this.interactive = false;
    this.isHome = true;
    this.viewportRect = null;
    this.canvasWidth = 0;
    this.canvasHeight = 0;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xe5d6b9, 0.021);
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.autoClear = false;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));
    this.renderer.setClearColor(0xe9d9b9, 0);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    container.appendChild(this.renderer.domElement);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = false;
    this.controls.enableZoom = false;
    this.controls.enableRotate = false;
    this.dragView = { x: 0, y: 0 };
    this.dragViewTarget = { x: 0, y: 0 };
    this.cameraDragging = false;
    this.baseCameraPosition = new THREE.Vector3();
    this.baseCameraTarget = new THREE.Vector3();
    this.controls.minDistance = 12;
    this.controls.maxDistance = 34;
    this.controls.minPolarAngle = 0.45;
    this.controls.maxPolarAngle = 1.22;
    this.controls.rotateSpeed = 0.55;
    this.controls.zoomSpeed = 0.7;
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.boardPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -BOARD_Y);
    this.setupLights();
    this.setupPond();
    this.environmentReady = this.loadEnvironment();
    this.setupAtmosphere();
    this.markers = new THREE.Group();
    this.scene.add(this.markers);
    this.piecesGroup = new THREE.Group();
    this.scene.add(this.piecesGroup);
    this.selectionRing = mesh(new THREE.TorusGeometry(0.5, 0.025, 8, 48), new THREE.MeshBasicMaterial({ color: 0xd47745, transparent: true, opacity: 0.9 }), this.scene, [0, BOARD_Y + 0.025, 0]);
    this.selectionRing.rotation.x = Math.PI / 2;
    this.selectionRing.visible = false;
    this.bindPointer();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.setHome(true);
    this.clock = new THREE.Clock();
    this.pieceModelsReady = this.loadPieceModels();
    this.ready = Promise.allSettled([this.environmentReady, this.pieceModelsReady]);
    this.animate();
  }

  async loadEnvironment() {
    try {
      const draco = new DRACOLoader().setDecoderPath(`${import.meta.env.BASE_URL}draco/`);
      const gltf = await new GLTFLoader().setDRACOLoader(draco).loadAsync(`${import.meta.env.BASE_URL}models/lotus-realm.glb`);
      draco.dispose();
      this.environment = gltf.scene;
      this.environment.traverse(object => {
        if (object.isMesh) {
          object.castShadow = !object.material?.transparent;
          object.receiveShadow = true;
        }
      });
      this.scene.add(this.environment);
    } catch (error) {
      console.error('莲潭棋盘加载失败：', error);
      this.setupBoard();
      this.setupGarden();
    }
  }

  async loadPieceModels() {
    try {
      const draco = new DRACOLoader().setDecoderPath(`${import.meta.env.BASE_URL}draco/`);
      const gltf = await new GLTFLoader().setDRACOLoader(draco).loadAsync(`${import.meta.env.BASE_URL}models/boxwood-pieces.glb`);
      draco.dispose();
      this.pieceLibrary = gltf.scene;
      this.pieceLibrary.traverse(object => {
        if (object.isMesh) {
          object.castShadow = true;
          object.receiveShadow = true;
          if (object.material) object.material.envMapIntensity = 0.65;
        }
      });
      for (const object of this.pieceMeshes.values()) this.piecesGroup.remove(object);
      this.pieceMeshes.clear();
      this.syncPieces(this.currentPieces, false);
    } catch (error) {
      console.warn('使用内置木质棋子：', error);
    }
  }

  createPiece(piece) {
    const model = this.pieceLibrary?.getObjectByName(`${piece.color}_${piece.type}`);
    if (model) {
      const clone = model.clone(true);
      clone.traverse(object => {
        if (object.isMesh) { object.castShadow = true; object.receiveShadow = true; }
      });
      return clone;
    }
    return fallbackPiece(piece);
  }

  setupLights() {
    this.scene.add(new THREE.HemisphereLight(0xfff0d1, 0x758575, 2.1));
    const sun = new THREE.DirectionalLight(0xffd9a3, 3.4);
    sun.position.set(-7, 15, 9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -11; sun.shadow.camera.right = 11;
    sun.shadow.camera.top = 11; sun.shadow.camera.bottom = -11;
    sun.shadow.bias = -0.00035;
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight(0xf4c3ad, 1.3);
    fill.position.set(8, 7, -6);
    this.scene.add(fill);
    const waterGlow = new THREE.PointLight(0xffd69b, 18, 20, 2);
    waterGlow.position.set(0, 4, 0);
    this.scene.add(waterGlow);
  }

  setupPond() {
    const bottom = mesh(new THREE.CircleGeometry(100, 80), mat(0x91a58e, 0.95), this.scene, [0, -0.82, 0]);
    bottom.rotation.x = -Math.PI / 2;
    this.waterMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: { value: 0 }, uWarm: { value: new THREE.Color(0xd4ddca) }, uCool: { value: new THREE.Color(0xa8c3b5) } },
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        varying float vWave;
        void main() {
          vUv = uv;
          vec3 p = position;
          float wave = sin(p.x * 1.4 + uTime * .65) * .018 + cos(p.y * 1.8 - uTime * .5) * .014;
          p.z += wave;
          vWave = wave;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uWarm;
        uniform vec3 uCool;
        varying vec2 vUv;
        varying float vWave;
        void main() {
          float ripple = sin(vUv.x * 520.0 + sin(vUv.y * 170.0 + uTime) * 2.0 + uTime) * .5 + .5;
          float light = smoothstep(.9, 1.0, ripple) * .022 + vWave * .7;
          vec3 color = mix(uCool, uWarm, vUv.y * .32 + .38) + light;
          gl_FragColor = vec4(color, .84);
        }
      `,
    });
    const water = mesh(new THREE.PlaneGeometry(200, 200, 96, 96), this.waterMaterial, this.scene, [0, -0.48, 0]);
    water.rotation.x = -Math.PI / 2;
    water.castShadow = false;
    for (let i = 0; i < 9; i++) {
      const fish = new THREE.Group();
      const color = i % 3 === 0 ? 0xf0e0c1 : i % 2 ? 0xd47b52 : 0xe9a16d;
      sphere(fish, mat(color, 0.5), [0, 0, 0], [0.16, 0.07, 0.4], 12);
      const tail = mesh(new THREE.ConeGeometry(0.14, 0.25, 3), mat(color, 0.5), fish, [0, 0, -0.3]);
      tail.rotation.x = -Math.PI / 2;
      fish.position.y = -0.59;
      fish.userData = { radius: 6.2 + Math.random() * 3.2, speed: 0.06 + Math.random() * 0.05, offset: Math.random() * Math.PI * 2 };
      this.scene.add(fish);
      this.koi.push(fish);
    }
  }

  setupBoard() {
    const base = new THREE.Group();
    this.scene.add(base);
    const timber = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.38 });
    box(base, DARK_WOOD, [0, -0.13, 0], [10.75, 0.5, 11.65], 0.18);
    box(base, timber, [0, 0.04, 0], [10.68, 0.38, 11.58], 0.16);
    box(base, GOLD, [0, 0.225, 0], [10.3, 0.035, 11.2], 0.08);
    const surface = mesh(new THREE.PlaneGeometry(10.15, 11.15), new THREE.MeshStandardMaterial({ map: boardTexture(), roughness: 0.72 }), base, [0, 0.253, 0]);
    surface.rotation.x = -Math.PI / 2;
    for (const x of [-5.22, 5.22]) {
      for (const z of [-5.68, 5.68]) {
        const corner = new THREE.Group();
        corner.position.set(x, 0.19, z);
        base.add(corner);
        box(corner, DARK_WOOD, [0, 0, 0], [0.38, 0.24, 0.38], 0.07);
        const lotus = sphere(corner, GOLD, [0, 0.16, 0], [0.23, 0.09, 0.23], 12);
        lotus.rotation.y = Math.PI / 4;
      }
    }
    for (const x of [-4.5, -3, -1.5, 0, 1.5, 3, 4.5]) {
      box(base, DARK_WOOD, [x, -0.38, 5.67], [0.55, 0.32, 0.18], 0.03);
      box(base, DARK_WOOD, [x, -0.38, -5.67], [0.55, 0.32, 0.18], 0.03);
    }
  }

  rockCluster(x, z, scale = 1) {
    const group = new THREE.Group();
    group.position.set(x, -0.5, z);
    this.scene.add(group);
    const colors = [0x8e8870, 0xa99877, 0x747e70, 0xb09a72];
    for (let i = 0; i < 10; i++) {
      const rock = mesh(new THREE.IcosahedronGeometry(0.48 + Math.random() * 0.4, 1), mat(colors[i % colors.length], 0.95), group, [(Math.random() - 0.5) * 1.9, Math.random() * 0.55, (Math.random() - 0.5) * 1.6], [1, 0.75 + Math.random() * 0.85, 1]);
      rock.material.flatShading = true;
      rock.rotation.set(Math.random(), Math.random(), Math.random());
      rock.scale.multiplyScalar(scale);
    }
  }

  mapleTree(x, z, mirror = 1) {
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);
    this.scene.add(tree);
    const trunk = mat(0x574431, 0.9);
    branch(tree, [0, 0, 0], [0.15 * mirror, 2.4, 0], 0.2, trunk);
    const tips = [[-1.1, 3.1, 0.2], [1.15, 3.35, -0.2], [-0.5, 4.05, -0.25], [0.75, 2.7, 0.8], [-1.35, 2.45, -0.7]];
    const leafColors = [0xc97555, 0xdf9468, 0xb95e48, 0xe5ac7c, 0xce7d5d];
    const leafShape = new THREE.Shape();
    const points = [[0,.52],[.08,.2],[.27,.35],[.21,.1],[.43,.06],[.18,-.05],[.22,-.28],[0,-.16],[-.22,-.28],[-.18,-.05],[-.43,.06],[-.21,.1],[-.27,.35],[-.08,.2]];
    points.forEach(([px, py], index) => index ? leafShape.lineTo(px, py) : leafShape.moveTo(px, py));
    leafShape.closePath();
    const leafGeometry = new THREE.ShapeGeometry(leafShape);
    const dummy = new THREE.Object3D();
    tips.forEach((tip, index) => {
      const end = [tip[0] * mirror, tip[1], tip[2]];
      branch(tree, [0.12 * mirror, 1.4 + index * 0.15, 0], end, 0.075, trunk);
      for (let colorIndex = 0; colorIndex < leafColors.length; colorIndex++) {
        const leaves = new THREE.InstancedMesh(leafGeometry, new THREE.MeshStandardMaterial({ color: leafColors[colorIndex], roughness: 0.82, side: THREE.DoubleSide }), 12);
        for (let i = 0; i < 12; i++) {
          dummy.position.set(end[0] + (Math.random() - 0.5) * 1.55, end[1] + (Math.random() - 0.5) * 0.8, end[2] + (Math.random() - 0.5) * 1.4);
          dummy.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
          const scale = 0.24 + Math.random() * 0.24;
          dummy.scale.set(scale, scale, scale);
          dummy.updateMatrix();
          leaves.setMatrixAt(i, dummy.matrix);
        }
        leaves.castShadow = true;
        leaves.receiveShadow = true;
        tree.add(leaves);
      }
    });
  }

  lotusPad(x, z, radius, flower) {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.absarc(0, 0, radius, 0.14, Math.PI * 2 - 0.14, false);
    shape.lineTo(0, 0);
    const pad = mesh(new THREE.ShapeGeometry(shape, 24), mat(Math.random() > 0.5 ? 0x779465 : 0x93a96f, 0.8), this.scene, [x, -0.43 + Math.random() * 0.025, z]);
    pad.rotation.x = -Math.PI / 2;
    pad.rotation.z = Math.random() * Math.PI * 2;
    if (!flower) return;
    const bloom = new THREE.Group();
    bloom.position.set(x, -0.28, z);
    this.scene.add(bloom);
    const petalMat = mat(Math.random() > 0.4 ? 0xe9a6a0 : 0xf0cfad, 0.55);
    for (let i = 0; i < 9; i++) {
      const angle = i / 9 * Math.PI * 2;
      const petal = sphere(bloom, petalMat, [Math.cos(angle) * 0.13, 0.08, Math.sin(angle) * 0.13], [0.15, 0.27, 0.09], 10);
      petal.rotation.z = Math.cos(angle) * 0.55;
      petal.rotation.x = Math.sin(angle) * 0.55;
    }
    sphere(bloom, GOLD, [0, 0.13, 0], [0.18, 0.12, 0.18], 12);
    this.lotusFlowers.push(bloom);
  }

  woodenBridge() {
    const bridge = new THREE.Group();
    bridge.position.set(-6.3, -0.25, 0.4);
    bridge.rotation.y = -0.2;
    this.scene.add(bridge);
    for (let i = 0; i < 11; i++) {
      const z = (i - 5) * 0.32;
      const y = Math.cos((i - 5) / 5 * Math.PI / 2) * 0.52;
      const plank = box(bridge, WOOD, [0, y, z], [1.5, 0.12, 0.29], 0.025);
      plank.rotation.x = -Math.sin((i - 5) / 5 * Math.PI / 2) * 0.25;
      for (const x of [-0.72, 0.72]) box(bridge, DARK_WOOD, [x, y + 0.37, z], [0.07, 0.75, 0.07], 0.02);
    }
    for (const x of [-0.72, 0.72]) {
      branch(bridge, [x, 0.35, -1.65], [x, 1.05, 0], 0.055, DARK_WOOD);
      branch(bridge, [x, 1.05, 0], [x, 0.35, 1.65], 0.055, DARK_WOOD);
    }
  }

  setupGarden() {
    this.rockCluster(-6.1, -4.9, 1.25);
    this.rockCluster(6.15, 4.8, 1.3);
    this.rockCluster(-6.7, 5.5, 0.75);
    this.rockCluster(6.5, -5.3, 0.8);
    this.mapleTree(-6.1, -4.9, 1);
    this.mapleTree(6.15, 4.8, -1);
    this.woodenBridge();
    for (let i = 0; i < 42; i++) {
      let x, z;
      do { x = (Math.random() - 0.5) * 18; z = (Math.random() - 0.5) * 19; } while (Math.abs(x) < 5.65 && Math.abs(z) < 6.05);
      this.lotusPad(x, z, 0.22 + Math.random() * 0.38, i % 6 === 0);
    }
    const stoneMat = mat(0xa9a68b, 0.95);
    for (let i = 0; i < 8; i++) {
      const stone = mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.13, 9), stoneMat, this.scene, [-3.4 + i * 0.85, -0.39, -6.55 - Math.sin(i) * 0.3]);
      stone.rotation.y = Math.random();
    }
  }

  setupAtmosphere() {
    const mistTexture = canvasTexture(256, 128, (ctx, width, height) => {
      const gradient = ctx.createRadialGradient(width / 2, height / 2, 2, width / 2, height / 2, width / 2);
      gradient.addColorStop(0, 'rgba(255,250,229,.38)');
      gradient.addColorStop(0.45, 'rgba(255,250,229,.15)');
      gradient.addColorStop(1, 'rgba(255,250,229,0)');
      ctx.fillStyle = gradient; ctx.fillRect(0, 0, width, height);
    });
    for (let i = 0; i < 10; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTexture, transparent: true, opacity: 0.45, depthWrite: false }));
      sprite.position.set((Math.random() - 0.5) * 20, 0.2 + Math.random() * 1.5, (Math.random() - 0.5) * 18);
      sprite.scale.set(5 + Math.random() * 4, 1.5 + Math.random(), 1);
      sprite.userData.speed = 0.05 + Math.random() * 0.06;
      this.scene.add(sprite);
      this.mists.push(sprite);
    }
    const geometry = new THREE.BufferGeometry();
    const positions = [];
    for (let i = 0; i < 85; i++) positions.push((Math.random() - 0.5) * 24, Math.random() * 9, (Math.random() - 0.5) * 22);
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    this.petals = new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0xe9a18c, size: 0.075, transparent: true, opacity: 0.8 }));
    this.scene.add(this.petals);
  }

  setPointerFromEvent(event) {
    if (!this.viewportRect) return false;
    const canvas = this.renderer.domElement.getBoundingClientRect();
    const viewport = this.viewportRect;
    const x = event.clientX - canvas.left - viewport.x;
    const y = event.clientY - canvas.top - viewport.y;
    if (x < 0 || y < 0 || x > viewport.width || y > viewport.height) return false;
    this.pointer.set((x / viewport.width) * 2 - 1, -(y / viewport.height) * 2 + 1);
    return true;
  }

  bindPointer() {
    let down = null;
    this.renderer.domElement.addEventListener('pointerdown', event => {
      if (this.intro || !this.setPointerFromEvent(event)) {
        down = null;
        this.cameraDragging = false;
        return;
      }
      down = { x: event.clientX, y: event.clientY };
      this.cameraDragging = true;
      this.renderer.domElement.setPointerCapture(event.pointerId);
    });
    this.renderer.domElement.addEventListener('pointermove', event => {
      if (!down || !this.cameraDragging) return;
      this.dragViewTarget.x = THREE.MathUtils.clamp((event.clientX - down.x) * 0.0015, -0.07, 0.07);
      this.dragViewTarget.y = THREE.MathUtils.clamp((event.clientY - down.y) * 0.004, -0.35, 0.35);
    });
    const release = event => {
      if (!down) return;
      this.cameraDragging = false;
      this.dragViewTarget = { x: 0, y: 0 };
      const distance = Math.hypot(event.clientX - down.x, event.clientY - down.y);
      down = null;
      if (distance > 6 || !this.interactive || !this.setPointerFromEvent(event)) return;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const point = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.boardPlane, point)) {
        const col = Math.round(point.x / STEP + 4);
        const row = Math.round(point.z / STEP + 4.5);
        if (row >= 0 && row < 10 && col >= 0 && col < 9) this.onSquareClick(row, col);
      }
    };
    this.renderer.domElement.addEventListener('pointerup', release);
    this.renderer.domElement.addEventListener('pointercancel', () => {
      down = null;
      this.cameraDragging = false;
      this.dragViewTarget = { x: 0, y: 0 };
    });
  }

  updateCameraDrag() {
    const ease = this.cameraDragging ? 0.16 : 0.085;
    this.dragView.x += (this.dragViewTarget.x - this.dragView.x) * ease;
    this.dragView.y += (this.dragViewTarget.y - this.dragView.y) * ease;
    const offset = this.baseCameraPosition.clone().sub(this.baseCameraTarget);
    offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.dragView.x);
    offset.y += this.dragView.y;
    this.camera.position.copy(this.baseCameraTarget).add(offset);
    this.controls.target.copy(this.baseCameraTarget);
  }

  syncPieces(pieces, animate = true) {
    this.currentPieces = pieces.map(piece => ({ ...piece }));
    const ids = new Set(pieces.map(p => p.id));
    for (const [id, object] of this.pieceMeshes) {
      if (!ids.has(id)) {
        this.pieceMeshes.delete(id);
        if (animate) this.animations.push({ object, type: 'capture', start: performance.now(), duration: 350 });
        else this.piecesGroup.remove(object);
      }
    }
    for (const piece of pieces) {
      let object = this.pieceMeshes.get(piece.id);
      const target = gridPosition(piece.row, piece.col);
      if (!object) {
        object = this.createPiece(piece);
        object.position.copy(target);
        object.rotation.y = piece.color === RED ? 0 : Math.PI;
        this.piecesGroup.add(object);
        this.pieceMeshes.set(piece.id, object);
        if (animate) {
          object.scale.setScalar(0.01);
          this.animations.push({ object, type: 'spawn', start: performance.now(), duration: 350 });
        }
      } else if (object.position.distanceTo(target) > 0.01) {
        if (animate) this.animations.push({ object, type: 'move', start: performance.now(), duration: 480, from: object.position.clone(), to: target });
        else object.position.copy(target);
      }
    }
  }

  setSelected(piece, legalMoves = []) {
    this.selectionRing.visible = Boolean(piece);
    if (piece) {
      const p = gridPosition(piece.row, piece.col);
      this.selectionRing.position.set(p.x, BOARD_Y + 0.035, p.z);
    }
    this.markers.clear();
    for (const move of legalMoves) {
      const p = gridPosition(move.row, move.col);
      const capture = Boolean(move.capturedId);
      const marker = mesh(capture ? new THREE.TorusGeometry(0.48, 0.035, 8, 32) : new THREE.CylinderGeometry(0.095, 0.13, 0.035, 20), new THREE.MeshBasicMaterial({ color: capture ? 0xd86348 : 0x6d9d76, transparent: true, opacity: 0.88 }), this.markers, [p.x, BOARD_Y + 0.035, p.z]);
      if (capture) marker.rotation.x = Math.PI / 2;
    }
  }

  showLastMove(lastMove) {
    if (this.lastMoveGroup) this.scene.remove(this.lastMoveGroup);
    this.lastMoveGroup = new THREE.Group();
    this.scene.add(this.lastMoveGroup);
    if (!lastMove) return;
    for (const square of [lastMove.from, lastMove]) {
      const p = gridPosition(square.row, square.col);
      const marker = mesh(new THREE.RingGeometry(0.46, 0.5, 4), new THREE.MeshBasicMaterial({ color: 0xb77a43, transparent: true, opacity: 0.45, side: THREE.DoubleSide }), this.lastMoveGroup, [p.x, BOARD_Y + 0.015, p.z]);
      marker.rotation.x = -Math.PI / 2;
      marker.rotation.z = Math.PI / 4;
    }
  }

  getViewportRect(home = this.isHome) {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    const mobile = width <= 800;
    if (home) {
      return mobile
        ? { x: 0, y: height * 0.38, width, height: height * 0.68 }
        : { x: 0, y: 0, width, height };
    }
    if (mobile) {
      const panel = this.container.parentElement?.querySelector('.battle-panel');
      const panelHeight = panel?.clientHeight || 150;
      return { x: 0, y: 64, width, height: Math.max(1, height - 64 - panelHeight) };
    }
    const compactLandscape = height <= 520 && width >= 1000;
    const top = compactLandscape ? 52 : 64;
    const panelWidth = compactLandscape ? 210 : width <= 1050 ? 240 : 280;
    return { x: 0, y: top, width: Math.max(1, width - panelWidth), height: Math.max(1, height - top) };
  }

  applyViewport(rect) {
    this.viewportRect = { ...rect };
    this.camera.aspect = rect.width / rect.height;
    this.camera.updateProjectionMatrix();
    const bottom = this.container.clientHeight - rect.y - rect.height;
    this.renderer.setViewport(rect.x, bottom, rect.width, rect.height);
    this.renderer.setScissor(rect.x, bottom, rect.width, rect.height);
    this.renderer.setScissorTest(true);
  }

  startIntro(color = RED, onComplete = () => {}) {
    const mobile = this.container.clientWidth <= 800;
    this.isHome = false;
    this.intro = {
      start: performance.now(),
      duration: 1100,
      color,
      fromPosition: this.camera.position.clone(),
      fromTarget: this.controls.target.clone(),
      toPosition: new THREE.Vector3(0, mobile ? 21 : 15.5, color === RED ? (mobile ? 20 : 15.5) : (mobile ? -20 : -15.5)),
      toTarget: new THREE.Vector3(0, 0, 0.4),
      fromViewport: { ...(this.viewportRect || this.getViewportRect(true)) },
      toViewport: this.getViewportRect(false),
      onComplete,
    };
    this.interactive = false;
    this.dragView = { x: 0, y: 0 };
    this.dragViewTarget = { x: 0, y: 0 };
    this.cameraDragging = false;
  }

  updateIntro(now) {
    if (!this.intro) return false;
    const intro = this.intro;
    const progress = THREE.MathUtils.clamp((now - intro.start) / intro.duration, 0, 1);
    const ease = progress < 0.5 ? 4 * progress ** 3 : 1 - Math.pow(-2 * progress + 2, 3) / 2;
    this.camera.position.lerpVectors(intro.fromPosition, intro.toPosition, ease);
    this.controls.target.lerpVectors(intro.fromTarget, intro.toTarget, ease);
    const viewport = {};
    for (const key of ['x', 'y', 'width', 'height']) viewport[key] = THREE.MathUtils.lerp(intro.fromViewport[key], intro.toViewport[key], ease);
    this.applyViewport(viewport);
    if (progress === 1) {
      this.camera.position.copy(intro.toPosition);
      this.controls.target.copy(intro.toTarget);
      this.applyViewport(intro.toViewport);
      this.intro = null;
      this.controls.update();
      this.captureCameraBase();
      this.interactive = true;
      intro.onComplete();
    }
    return true;
  }

  setHome(value) {
    this.isHome = value;
    this.intro = null;
    this.interactive = !value;
    const mobile = this.container.clientWidth <= 800;
    if (value) {
      this.camera.position.set(mobile ? 0 : 10, mobile ? 24 : 14, mobile ? 26 : 18.5);
      this.controls.target.set(mobile ? 0 : -3.8, 0, mobile ? -0.8 : 0);
    } else {
      this.camera.position.set(0, mobile ? 21 : 15.5, mobile ? 20 : 15.5);
      this.controls.target.set(0, 0, 0.4);
    }
    this.applyViewport(this.getViewportRect(value));
    this.controls.update();
    this.captureCameraBase();
  }

  captureCameraBase() {
    this.baseCameraPosition.copy(this.camera.position);
    this.baseCameraTarget.copy(this.controls.target);
    this.dragView = { x: 0, y: 0 };
    this.dragViewTarget = { x: 0, y: 0 };
    this.cameraDragging = false;
  }
  resetView() {
    this.dragView = { x: 0, y: 0 };
    this.dragViewTarget = { x: 0, y: 0 };
    this.cameraDragging = false;
  }

  flip(color = RED) {
    const mobile = this.container.clientWidth <= 800;
    this.camera.position.set(0, mobile ? 21 : 15.5, color === RED ? (mobile ? 20 : 15.5) : (mobile ? -20 : -15.5));
    this.controls.target.set(0, 0, 0.4);
    this.controls.update();
    this.captureCameraBase();
  }

  resize() {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (!width || !height) return;
    if (width !== this.canvasWidth || height !== this.canvasHeight) {
      this.canvasWidth = width;
      this.canvasHeight = height;
      this.renderer.setSize(width, height, false);
    }
    if (this.intro) {
      const mobile = width <= 800;
      this.intro.fromViewport = { ...this.viewportRect };
      this.intro.toViewport = this.getViewportRect(false);
      this.intro.fromPosition.copy(this.camera.position);
      this.intro.fromTarget.copy(this.controls.target);
      this.intro.toPosition.set(0, mobile ? 21 : 15.5, this.intro.color === RED ? (mobile ? 20 : 15.5) : (mobile ? -20 : -15.5));
      this.intro.start = performance.now();
    } else {
      this.applyViewport(this.getViewportRect(this.isHome));
    }
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    const elapsed = this.clock.getElapsedTime();
    const now = performance.now();
    if (!this.updateIntro(now)) this.updateCameraDrag();
    this.controls.update();
    this.waterMaterial.uniforms.uTime.value = elapsed;
    this.petals.rotation.y = elapsed * 0.015;
    this.petals.position.y = Math.sin(elapsed * 0.15) * 0.5;
    this.selectionRing.material.opacity = 0.68 + Math.sin(elapsed * 5) * 0.22;
    this.selectionRing.scale.setScalar(1 + Math.sin(elapsed * 4) * 0.045);
    for (const fish of this.koi) {
      const data = fish.userData;
      const angle = elapsed * data.speed + data.offset;
      fish.position.x = Math.cos(angle) * data.radius;
      fish.position.z = Math.sin(angle) * data.radius;
      fish.rotation.y = -angle + Math.PI / 2;
    }
    for (const mist of this.mists) {
      mist.position.x += mist.userData.speed * 0.008;
      if (mist.position.x > 12) mist.position.x = -12;
    }
    this.lotusFlowers.forEach((flower, index) => { flower.position.y = -0.28 + Math.sin(elapsed * 1.2 + index) * 0.025; });
    this.animations = this.animations.filter(animation => {
      const t = Math.min((now - animation.start) / animation.duration, 1);
      const ease = 1 - Math.pow(1 - t, 3);
      if (animation.type === 'move') {
        animation.object.position.lerpVectors(animation.from, animation.to, ease);
        animation.object.position.y += Math.sin(t * Math.PI) * 0.85;
      } else if (animation.type === 'capture') {
        animation.object.scale.setScalar(1 - ease);
        animation.object.rotation.y += 0.12;
        animation.object.position.y += 0.012;
      } else if (animation.type === 'spawn') animation.object.scale.setScalar(ease);
      if (t >= 1) {
        if (animation.type === 'capture') this.piecesGroup.remove(animation.object);
        else animation.object.scale.setScalar(1);
        return false;
      }
      return true;
    });
    this.renderer.setScissorTest(false);
    this.renderer.clear();
    this.renderer.setScissorTest(true);
    this.renderer.render(this.scene, this.camera);
  }
}
