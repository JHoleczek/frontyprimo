// Hero 3D: „wiatrak” z 8 frontów odtworzony ze sceny Blendera (Array z obrotem przez Empty).
// Każda łopatka to inny rodzaj frontu (fronts.js), ustawiony w miejscu frontu z Blendera;
// animacje: rozkładanie przy starcie, obrót przy scrollu, lekkie pochylenie za kursorem.
// Do czasu pierwszej klatki widać hero.jpg.
import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { FRONT_TYPES } from './fronts.js?v=20261230zt';

const layer = document.querySelector('[data-hero-3d]');
const MOOD = {
  light: { floor: 0.07, base: 0.05, spot: 640, area: 9, point: 6, fill: 0.6 },
  dark: { floor: 0.025, base: 0.012, spot: 600, area: 8, point: 5, fill: 0.4 },
};
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Dane wyeksportowane z Blendera (układ Z-up, macierze wierszami).
const COUNT = 8;
const CUBE_WORLD = [
  [0.99926, 0.00763, -0.03761, 0], [-0.0155, 0.9768, -0.21361, 0], [0.03511, 0.21404, 0.97619, 0], [0, 0, 0, 1],
];
const ARRAY_OFFSET = [
  [0.89626, -0.44027, -0.05372, 0.04854], [0.37418, 0.68554, 0.62452, -0.07558], [-0.23813, -0.57983, 0.77916, 0.06392], [0, 0, 0, 1],
];
const CAMERA_WORLD = [
  [-0.37705, 0.39288, -0.83874, -6.14006], [-0.92619, -0.15996, 0.34144, 3.72877], [-0.00002, 0.90557, 0.42419, 3.52747], [0, 0, 0, 1],
];
const AREA_WORLD = [
  [-0.06417, -4.40659, 1.95758, 3.7827], [0.71869, 1.92715, 4.36164, 9.70901], [4.76798, -0.34979, -0.6311, -1.40111], [0, 0, 0, 1],
];
// Front z Blendera (osie główne siatki, układ Y-up glTF): środek, osie i rozpiętości.
// Lico frontu leży po stronie +grubości.
const FRONT_CENTER = [-0.07179, 0.90882, 0.29687];
const FRONT_AXIS_W = [-0.80295, -0.15011, 0.57684];
const FRONT_AXIS_H = [0.22309, 0.82174, 0.52438];
const FRONT_AXIS_T = [-0.55272, 0.54974, -0.62633];
const FRONT_BACK = -0.04849; // tył frontu wzdłuż osi grubości, względem środka
const FRONT_DIMS = { W: 0.65904, H: 0.95155, T: 0.06501 };
const CAMERA_FOV_X = 39.598; // stopnie, obiektyw 50 mm, sensor 36 mm
const PLANE_Z = -2.41869;
const WHEEL_SIZE = 0.456; // średnica wiatraka jako część wysokości kadru przy zoomie 1

const UNFOLD_MS = 1800;
const SCROLL_SPIN = 0.0011; // rad na piksel przewinięcia
const IDLE_SPIN = 0.035; // rad na sekundę
const TILT_MAX = 0.06; // rad

const toMatrix = (rows) => new THREE.Matrix4().set(...rows.flat());

// Przenosi front z układu fronts.js (X szer., Y wys., Z grub. od tyłu) na miejsce frontu z Blendera.
function frontFrameMatrix() {
  const w = new THREE.Vector3(...FRONT_AXIS_W);
  const h = new THREE.Vector3(...FRONT_AXIS_H);
  const t = new THREE.Vector3(...FRONT_AXIS_T);
  if (new THREE.Vector3().crossVectors(w, h).dot(t) < 0) w.negate(); // bez lustrzanego odbicia
  const origin = new THREE.Vector3(...FRONT_CENTER).addScaledVector(t, FRONT_BACK);
  return new THREE.Matrix4().makeBasis(w, h, t).setPosition(origin);
}

// Rozkład przesunięcia Array na ruch śrubowy (obrót wokół osi + przesuw wzdłuż niej),
// żeby dało się liczyć ułamkowe położenia kopii przy rozkładaniu wiatraka.
function screwFrom(matrix) {
  const q = new THREE.Quaternion().setFromRotationMatrix(matrix);
  const angle = 2 * Math.acos(Math.min(1, q.w));
  const s = Math.sin(angle / 2);
  const axis = new THREE.Vector3(q.x / s, q.y / s, q.z / s).normalize();
  const t = new THREE.Vector3().setFromMatrixPosition(matrix);
  const slide = axis.dot(t);
  const tPerp = t.clone().addScaledVector(axis, -slide);
  const pivot = tPerp.clone()
    .add(new THREE.Vector3().crossVectors(axis, tPerp).multiplyScalar(1 / Math.tan(angle / 2)))
    .multiplyScalar(0.5);
  return { axis, angle, slide, pivot };
}

const screw = (() => {
  const toPivot = new THREE.Matrix4();
  const rot = new THREE.Matrix4();
  const back = new THREE.Matrix4();
  return (out, s, phi, slide) => {
    toPivot.makeTranslation(s.pivot.x + s.axis.x * slide, s.pivot.y + s.axis.y * slide, s.pivot.z + s.axis.z * slide);
    rot.makeRotationAxis(s.axis, phi);
    back.makeTranslation(-s.pivot.x, -s.pivot.y, -s.pivot.z);
    return out.copy(toPivot).multiply(rot).multiply(back);
  };
})();

const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);

async function init() {
  const canvas = document.createElement('canvas');
  canvas.className = 'hero__canvas';
  canvas.setAttribute('aria-hidden', 'true');

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch {
    layer.classList.add('is-3d-off');
    return; // brak WebGL: zostaje zdjęcie hero
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  RectAreaLightUniformsLib.init();

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x3a3a3a); // widoczne tylko za krawędzią podłogi

  // Wszystko poniżej jest w układzie Blendera (Z w górę).
  const blender = new THREE.Group();
  blender.rotation.x = -Math.PI / 2;
  scene.add(blender);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.matrixAutoUpdate = false;
  camera.matrix.copy(toMatrix(CAMERA_WORLD));
  blender.add(camera);

  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(42, 42),
    new THREE.MeshStandardMaterial({ color: new THREE.Color(0.8, 0.8, 0.8), roughness: 0.9 }),
  );
  plane.position.z = PLANE_Z;
  plane.receiveShadow = true;
  blender.add(plane);

  // Natężenia dobrane na oko do renderu Eevee (jednostki Blendera i three.js się nie pokrywają).
  const spot = new THREE.SpotLight(0xffffff, 700, 0, 0.5, 1, 2);
  spot.position.set(-3.042, -4.288, 4.256);
  spot.target.position.set(-3.042 + 0.399 * 5, -4.288 + 0.707 * 5, 4.256 - 0.584 * 5);
  spot.castShadow = true;
  spot.shadow.mapSize.set(1024, 1024);
  spot.shadow.radius = 30;
  spot.shadow.blurSamples = 16;
  spot.shadow.bias = -0.0004;
  blender.add(spot, spot.target);

  // Światło powierzchniowe świeci wzdłuż swojej osi -Z, tak samo jak w Blenderze;
  // skala z macierzy przechodzi w rozmiar prostokąta.
  const areaScale = new THREE.Vector3();
  const area = new THREE.RectAreaLight(0xffffff, 14, 1, 1);
  toMatrix(AREA_WORLD).decompose(area.position, area.quaternion, areaScale);
  area.width = areaScale.x;
  area.height = areaScale.y;
  blender.add(area);

  const point = new THREE.PointLight(0xffffff, 10, 0, 2);
  point.position.set(-1.744, 3.772, 1.324);
  blender.add(point);

  const fill = new THREE.HemisphereLight(0xffffff, 0x555555, 1);
  blender.add(fill);

  // Kontrast: ciemne tło i mało światła rozproszonego, żeby frezy miały wyraźne cienie. Tryb ciemny ma tło bliskie tłu strony.
  function applyTheme() {
    const m = MOOD[document.documentElement.dataset.theme] || MOOD.light;
    plane.material.color.setScalar(m.floor); // mało odbija, więc plama reflektora jest ledwo widoczna
    plane.material.emissive.setScalar(m.base); // równa szarość tła
    scene.background.setScalar(m.base);
    spot.intensity = m.spot;
    area.intensity = m.area;
    point.intensity = m.point;
    fill.intensity = m.fill;
  }
  applyTheme();

  const lacquer = new THREE.MeshStandardMaterial({ color: 0xe9e6e0, roughness: 0.45 });
  const frontFrame = frontFrameMatrix();

  const cubeWorld = toMatrix(CUBE_WORLD);
  const s = screwFrom(toMatrix(ARRAY_OFFSET));

  const wheel = new THREE.Group();
  wheel.matrixAutoUpdate = false;
  blender.add(wheel);

  const copies = [];
  for (let i = 0; i < COUNT; i++) {
    const holder = new THREE.Group();
    holder.matrixAutoUpdate = false;
    // Każda łopatka to inny rodzaj frontu, ustawiony tam, gdzie leżał front z Blendera.
    const type = FRONT_TYPES[i % FRONT_TYPES.length];
    const mesh = new THREE.Mesh(type.build(FRONT_DIMS), lacquer);
    mesh.name = type.name;
    mesh.castShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(frontFrame);
    // Pozycja frontu była liczona w układzie Y-up (glTF); w układzie Blendera wraca do Z-up.
    const yUp = new THREE.Group();
    yUp.rotation.x = Math.PI / 2;
    yUp.add(mesh);
    holder.add(yUp);
    wheel.add(holder);
    copies.push(holder);
  }

  // Stan animacji.
  const start = performance.now();
  let unfold = reduceMotion ? 1 : 0;
  let spin = 0;
  let idle = 0;
  let tiltX = 0, tiltY = 0, tiltTargetX = 0, tiltTargetY = 0;
  let last = start;

  const spinM = new THREE.Matrix4();
  const tiltM = new THREE.Matrix4();
  const tmpA = new THREE.Matrix4();
  const tmpB = new THREE.Matrix4();
  const tiltEuler = new THREE.Euler();

  function layout() {
    const w = layer.clientWidth;
    const h = layer.clientHeight;
    renderer.setSize(w, h, false);
    const aspect = w / h;
    camera.aspect = aspect;
    // Blender „Auto”: kąt widzenia dotyczy dłuższego boku kadru.
    const fovX = THREE.MathUtils.degToRad(CAMERA_FOV_X);
    camera.fov = aspect >= 1
      ? THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(fovX / 2) / aspect))
      : CAMERA_FOV_X;
    camera.clearViewOffset();
    // Telefon: duży wiatrak za tytułem, wychodzi poza prawą i górną krawędź; tekst odcina ciemny gradient z CSS.
    const narrow = window.matchMedia('(max-width: 860px)').matches;
    let posX = 0.5, posY = 0.28;
    camera.zoom = aspect < 1.2 ? 0.6 : 1;
    if (narrow) {
      const heroH = layer.closest('.hero').clientHeight;
      camera.zoom = Math.min(w * 1.3, heroH * 1.15) / (WHEEL_SIZE * h);
      posX = 0.7;
      posY = (heroH * 0.36 - layer.offsetTop) / h;
    }
    camera.updateProjectionMatrix();
    // Mniejszy komputer: wiatrak trochę w prawo, żeby nie wchodził na tytuł.
    if (!narrow && aspect >= 1.2 && w < 1500) camera.setViewOffset(w, h, -Math.min(80, (1500 - w) * 0.35), 0, w, h);
    // Na wąskich ekranach przesuwamy kadr tak, żeby wiatrak stał na środku, nad tekstem.
    if (narrow || aspect < 1.2) {
      scene.updateMatrixWorld(true);
      const center = s.pivot.clone().applyMatrix4(cubeWorld).applyMatrix4(blender.matrixWorld);
      center.project(camera);
      const px = (center.x + 1) / 2 * w;
      const py = (1 - center.y) / 2 * h;
      camera.setViewOffset(w, h, px - w * posX, py - h * posY, w, h);
    }
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    if (!reduceMotion) {
      unfold = easeOutCubic(Math.min(1, (now - start) / UNFOLD_MS));
      idle += IDLE_SPIN * dt;
      spin = window.scrollY * SCROLL_SPIN + idle;
      tiltX += (tiltTargetX - tiltX) * 0.06;
      tiltY += (tiltTargetY - tiltY) * 0.06;
    }

    // Wiatrak: pochylenie i obrót wokół osi Array, potem rozłożenie kopii.
    tiltEuler.set(tiltX, tiltY, 0);
    tiltM.makeRotationFromEuler(tiltEuler);
    tmpA.makeTranslation(s.pivot.x, s.pivot.y, s.pivot.z);
    tmpB.makeTranslation(-s.pivot.x, -s.pivot.y, -s.pivot.z);
    screw(spinM, s, spin, 0);
    wheel.matrix.copy(cubeWorld).multiply(tmpA).multiply(tiltM).multiply(tmpB).multiply(spinM);
    wheel.matrixWorldNeedsUpdate = true;

    copies.forEach((holder, i) => {
      screw(holder.matrix, s, i * s.angle * unfold, i * s.slide * unfold);
      holder.matrixWorldNeedsUpdate = true;
    });

    renderer.render(scene, camera);
  }

  let running = false;
  let raf = 0;
  function loop(now) {
    frame(now);
    raf = requestAnimationFrame(loop);
  }
  function setRunning(on) {
    if (on === running) return;
    running = on;
    if (on) { last = performance.now(); raf = requestAnimationFrame(loop); } else cancelAnimationFrame(raf);
  }

  layout();
  layer.appendChild(canvas);
  frame(performance.now());
  layer.classList.add('is-3d-ready');

  new MutationObserver(() => { applyTheme(); if (!running) frame(performance.now()); }).observe(document.documentElement, { attributeFilter: ['data-theme'] });
  window.addEventListener('resize', () => { layout(); if (!running) frame(performance.now()); });

  if (!reduceMotion) {
    window.addEventListener('pointermove', (e) => {
      tiltTargetY = ((e.clientX / window.innerWidth) - 0.5) * 2 * TILT_MAX;
      tiltTargetX = ((e.clientY / window.innerHeight) - 0.5) * 2 * TILT_MAX;
    }, { passive: true });
    new IntersectionObserver(([entry]) => setRunning(entry.isIntersecting)).observe(layer.closest('.hero'));
  } else {
    window.addEventListener('scroll', () => frame(performance.now()), { passive: true });
  }
}

if (layer) init().catch((err) => { layer.classList.add('is-3d-off'); console.warn('Hero 3D: zostaje zdjęcie.', err); });
