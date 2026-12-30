// Hero 3D: „wiatrak” z 8 frontów odtworzony ze sceny Blendera (Array z obrotem przez Empty).
// Każda łopatka to inny rodzaj frontu (fronts.js), ustawiony w miejscu frontu z Blendera;
// animacje: rozkładanie przy starcie, obrót przy scrollu, lekkie pochylenie za kursorem.
// Do czasu pierwszej klatki widać hero.jpg.
import * as THREE from 'three';
import { FRONT_TYPES } from './fronts.js?v=20261230zv';

const layer = document.querySelector('[data-hero-3d]');
// Kolory tła (sRGB): brzeg kadru, poświata za wiatrakiem, chłodniejsze światło z góry po lewej.
const MOOD = {
  light: { edge: 0x1a1a1b, glow: 0x857769, cool: 0x34373b, env: 0.6, key: 250, front: 42, rim: 45, exposure: 1.32 },
  dark: { edge: 0x080808, glow: 0x4c4239, cool: 0x17191b, env: 0.48, key: 235, front: 34, rim: 45, exposure: 1.25 },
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
// Front z Blendera (osie główne siatki, układ Y-up glTF): środek, osie i rozpiętości.
// Lico frontu leży po stronie +grubości.
const FRONT_CENTER = [-0.07179, 0.90882, 0.29687];
const FRONT_AXIS_W = [-0.80295, -0.15011, 0.57684];
const FRONT_AXIS_H = [0.22309, 0.82174, 0.52438];
const FRONT_AXIS_T = [-0.55272, 0.54974, -0.62633];
const FRONT_BACK = -0.04849; // tył frontu wzdłuż osi grubości, względem środka
const FRONT_DIMS = { W: 0.65904, H: 0.95155, T: 0.06501 };
const CAMERA_FOV_X = 39.598; // stopnie, obiektyw 50 mm, sensor 36 mm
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

// Kierunki względem kamery (układ Blendera): światła ustawia się „z lewej, z góry, od widza”.
const CAM = { right: new THREE.Vector3(-0.377, -0.926, 0), up: new THREE.Vector3(0.393, -0.16, 0.906), view: new THREE.Vector3(-0.839, 0.341, 0.424) };
const fromCamera = (x, y, z) => new THREE.Vector3().addScaledVector(CAM.right, x).addScaledVector(CAM.up, y).addScaledVector(CAM.view, z);

// Studio fotograficzne do odbić: ciemne pomieszczenie z trzema softboxami.
function studioEnvironment(renderer) {
  const room = new THREE.Scene();
  const group = new THREE.Group();
  group.rotation.x = -Math.PI / 2;
  room.add(group);
  room.add(new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.MeshBasicMaterial({ color: 0x2b2c2e, side: THREE.BackSide })));
  const softbox = (pos, w, h, power, tint) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.copy(pos);
    m.up.set(0, 0, 1);
    group.add(m);
    room.updateMatrixWorld(true);
    m.lookAt(0, 0, 0);
  };
  softbox(fromCamera(-9, 7, 5), 7, 9, 9, 0xfff1e2);
  softbox(fromCamera(10, 3, 2), 3, 12, 6, 0xeef3fa);
  softbox(fromCamera(1, 12, -2), 14, 4, 5, 0xffffff);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const map = pmrem.fromScene(room, 0.02).texture;
  pmrem.dispose();
  return map;
}

// Drobna nierówność lakieru („skórka”), żeby odbicia nie były idealnie gładkie.
function lacquerGrain() {
  const n = 256;
  const data = new Uint8Array(n * n * 4);
  const rnd = new Float32Array(n * n).map(() => Math.random());
  const at = (x, y) => rnd[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let v = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) v += at(x + a, y + b);
    const k = (y * n + x) * 4;
    data[k] = data[k + 1] = data[k + 2] = (v / 9) * 255;
    data[k + 3] = 255;
  }
  const t = new THREE.DataTexture(data, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 3);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

// Tło: poświata za wiatrakiem, chłodne światło z rogu i ziarno, które usuwa schodki w gradiencie.
function backdrop() {
  const material = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: { edge: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, cool: { value: new THREE.Color() }, center: { value: new THREE.Vector2(0.7, 0.5) }, aspect: { value: 1.6 }, time: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: `
      varying vec2 vUv;
      uniform vec3 edge, glow, cool;
      uniform vec2 center;
      uniform float aspect, time;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec2 q = vec2(aspect, 1.0);
        vec2 p = (vUv - center) * q;
        p += 0.03 * vec2(sin(time * 0.21), cos(time * 0.17));
        float halo = exp(-dot(p, p) * 3.2);
        float sweep = exp(-pow((vUv.y - 0.12 - 0.10 * vUv.x) * 3.4, 2.0)) * smoothstep(0.1, 0.95, vUv.x);
        vec2 l = (vUv - vec2(0.05, 1.0)) * q;
        float corner = exp(-dot(l, l) * 1.5);
        vec3 c = edge + (glow - edge) * (0.85 * halo + 0.25 * sweep) + cool * corner * 0.55;
        c += (hash(gl_FragCoord.xy) - 0.5) / 90.0;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}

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
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.environment = studioEnvironment(renderer);
  const back = backdrop();
  scene.add(back);

  // Wszystko poniżej jest w układzie Blendera (Z w górę).
  const blender = new THREE.Group();
  blender.rotation.x = -Math.PI / 2;
  scene.add(blender);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.matrixAutoUpdate = false;
  camera.matrix.copy(toMatrix(CAMERA_WORLD));
  blender.add(camera);

  // Główne światło z boku i z góry: ślizga się po licu, więc frezy i ryfle rzucają cień.
  const key = new THREE.SpotLight(0xfff0e0, 1, 0, 0.3, 0.6, 2);
  key.position.copy(fromCamera(-5, 4.4, 3.4));
  key.castShadow = true;
  const mapSize = window.matchMedia('(max-width: 860px)').matches ? 1024 : 2048;
  key.shadow.mapSize.set(mapSize, mapSize);
  key.shadow.camera.near = 3;
  key.shadow.camera.far = 14;
  key.shadow.radius = 5;
  key.shadow.bias = -0.0002;
  key.shadow.normalBias = 0.004;
  // Chłodne światło z tyłu po prawej: jasna krawędź oddziela fronty od tła.
  const rim = new THREE.SpotLight(0xe6edf7, 1, 0, 0.5, 1, 2);
  rim.position.copy(fromCamera(4.5, 1.5, -2.5));
  // Szerokie światło od przodu z prawej: rozjaśnia łopatki odwrócone od głównego światła.
  const front = new THREE.SpotLight(0xfff8f0, 1, 0, 0.5, 1, 2);
  front.position.copy(fromCamera(5, 0.5, 5));
  blender.add(key, key.target, rim, rim.target, front, front.target);

  // Lakier satynowy: matowa baza i cienka, gładsza warstwa na wierzchu.
  const grain = lacquerGrain();
  const lacquer = new THREE.MeshPhysicalMaterial({
    color: 0xe4e0d9, roughness: 0.52, clearcoat: 0.9, clearcoatRoughness: 0.16,
    bumpMap: grain, bumpScale: 0.12, clearcoatNormalScale: new THREE.Vector2(0.2, 0.2),
  });

  function applyTheme() {
    const m = MOOD[document.documentElement.dataset.theme] || MOOD.light;
    // Tło pisze kolory sRGB wprost na ekran, bez zarządzania kolorem.
    for (const k of ['edge', 'glow', 'cool']) back.material.uniforms[k].value.setHex(m[k], THREE.LinearSRGBColorSpace);
    scene.environmentIntensity = m.env;
    key.intensity = m.key;
    rim.intensity = m.rim;
    front.intensity = m.front;
    renderer.toneMappingExposure = m.exposure;
  }
  applyTheme();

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
    mesh.receiveShadow = true;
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
    camera.zoom = 1;
    if (narrow) {
      const heroH = layer.closest('.hero').clientHeight;
      camera.zoom = Math.min(w * 1.3, heroH * 1.15) / (WHEEL_SIZE * h);
      posX = 0.7;
      posY = (heroH * 0.36 - layer.offsetTop) / h;
    } else if (aspect < 1.35) {
      // Wysokie okno komputera albo tablet: wiatrak po prawej, obok tytułu, a przy małej szerokości nad nim.
      const size = w >= 1150 ? w * 0.43 : w * 0.5;
      camera.zoom = size / (WHEEL_SIZE * h);
      posX = 0.77;
      posY = w >= 1150 ? 0.5 : 0.27;
    }
    camera.updateProjectionMatrix();
    // Mniejszy komputer: wiatrak trochę w prawo, żeby nie wchodził na tytuł.
    if (!narrow && aspect >= 1.35 && w < 1500) camera.setViewOffset(w, h, -Math.min(66, (1500 - w) * 0.3), 0, w, h);
    scene.updateMatrixWorld(true);
    const center = s.pivot.clone().applyMatrix4(cubeWorld).applyMatrix4(blender.matrixWorld);
    key.target.position.copy(s.pivot).applyMatrix4(cubeWorld);
    rim.target.position.copy(key.target.position);
    front.target.position.copy(key.target.position);
    // Na wąskich ekranach przesuwamy kadr tak, żeby wiatrak stał na środku, nad tekstem.
    if (narrow || aspect < 1.35) {
      const c = center.clone().project(camera);
      const px = (c.x + 1) / 2 * w;
      const py = (1 - c.y) / 2 * h;
      camera.setViewOffset(w, h, px - w * posX, py - h * posY, w, h);
    }
    center.project(camera);
    back.material.uniforms.center.value.set((center.x + 1) / 2, (center.y + 1) / 2);
    back.material.uniforms.aspect.value = aspect;
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    if (!reduceMotion) {
      unfold = easeOutCubic(Math.min(1, (now - start) / UNFOLD_MS));
      idle += IDLE_SPIN * dt;
      back.material.uniforms.time.value += dt;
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
