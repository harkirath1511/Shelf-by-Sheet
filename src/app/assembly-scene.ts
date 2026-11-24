import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { BookshelfDimensions, Part } from '../engine';
import { plywoodMaterials } from './plywood-material';

export interface AssemblyState {
  dimensions: BookshelfDimensions;
  parts: readonly Part[];
  exploded: boolean;
  selected: string | null;
}
type Projection = { x: number; y: number };
export type Ruler = { start: Projection; end: Projection; n: Projection };
type Board = { mesh: THREE.Mesh; position: THREE.Vector3; size: THREE.Vector3 };

export function createAssemblyScene(
  host: HTMLElement,
  selectPart: (id: string | null) => void,
  projectLabels: (rulers: Ruler[], labels: Map<string, Projection>) => void,
) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  host.prepend(canvas);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .01, 30);
  camera.position.set(2.1, 1.45, 3.8);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.minPolarAngle = Math.PI * .20;
  controls.maxPolarAngle = Math.PI * .49;
  controls.rotateSpeed = .76;
  controls.update();
  controls.saveState();

  scene.add(new THREE.HemisphereLight(0xfff4e7, 0xb4a89a, 1.75));
  const key = new THREE.DirectionalLight(0xfff3df, 2.15);
  key.position.set(-1.8, 4.6, 2.4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -1.7, right: 1.7, top: 1.7, bottom: -1.7, near: .1, far: 12 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.radius = 5;
  key.shadow.blurSamples = 7;
  key.shadow.normalBias = .001;
  key.shadow.bias = -.00015;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffeed9, .7);
  rim.position.set(2, 2, -3);
  scene.add(rim);

  const softbox = new THREE.PointLight(0xfff2df, 2.5);
  softbox.position.set(1.35, .85, 1.25);
  scene.add(softbox);

  const floorGeo = new THREE.PlaneGeometry(12, 12);
  const floorMaterial = new THREE.ShadowMaterial({ color: 0x050606, opacity: .28 });
  const floor = new THREE.Mesh(floorGeo, floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const gridMaterial = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `varying vec2 vPt; void main(){vPt=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader: `varying vec2 vPt; void main(){vec2 p=vPt*9.; vec2 line=abs(fract(p-.5)-.5)/max(fwidth(p),vec2(.001)); float a=1.-min(min(line.x,line.y),1.); gl_FragColor=vec4(vec3(.70,.73,.70),a*.14*(1.-smoothstep(.4,1.85,length(vPt))));}`,
  });
  const grid = new THREE.Mesh(floorGeo, gridMaterial);
  grid.rotation.x = floor.rotation.x;
  scene.add(grid);

  let disposed = false;
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const outline = new THREE.EdgesGeometry(geometry);
  const outlineInk = new THREE.LineBasicMaterial({ color: 0xe3ff87 });
  const material = plywoodMaterials(renderer.capabilities.getMaxAnisotropy(), wake);
  const boards = new Map<string, Board>();
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let state: AssemblyState;
  let frame = 0;
  let lastTime = 0;
  let width = 1;
  let height = 1;
  let fit = 1;
  let world = new THREE.Vector3();
  const targetWorld = new THREE.Vector3();
  let separated = 0;
  const project = (x: number, y: number, z: number): Projection => {
    const p = new THREE.Vector3(x, y, z).project(camera);
    return { x: (p.x + 1) * width / 2, y: (1 - p.y) * height / 2 };
  };
  function rulers() {
    const { x: w, y: h, z: d } = world;
    const sx = camera.position.x >= 0 ? 1 : -1;
    const sz = camera.position.z >= 0 ? 1 : -1;
    // Offset the three projected edges away from the silhouette, in screen pixels.
    const edge = (a: Projection, b: Projection, outward: Projection): Ruler => {
      const dx = b.x - a.x, dy = b.y - a.y;
      const length = Math.hypot(dx, dy) || 1;
      const sign = (-dy * outward.x + dx * outward.y) < 0 ? -1 : 1;
      return { start: a, end: b, n: { x: -dy / length * sign, y: dx / length * sign } };
    };
    const left = -sx * w / 2, right = -left, front = sz * d / 2;
    const lx = project(left, -h / 2, front), rx = project(right, -h / 2, front);
    return [
      edge(lx, project(left, h / 2, front), { x: lx.x - width / 2, y: 0 }),
      edge(lx, rx, { x: 0, y: 1 }),
      edge(rx, project(right, -h / 2, -front), { x: 0, y: 1 }),
    ];
  }
  function wake() { if (!disposed && !frame) frame = requestAnimationFrame(render); }
  function render(time: number) {
    frame = 0;
    if (!state) return;
    const dt = Math.min((time - (lastTime || time - 16)) / 1000, .064);
    lastTime = time;
    const alpha = motion.matches ? 1 : 1 - Math.exp(-dt * 17);
    const to = Number(state.exploded);
    separated += (to - separated) * alpha;
    if (Math.abs(to - separated) < .001) separated = to;
    world.lerp(targetWorld, alpha);
    let moving = separated !== to || world.distanceToSquared(targetWorld) > 1e-9;
    const points = new Map<string, Projection>();
    for (const board of boards.values()) {
      board.mesh.position.lerp(board.position, alpha);
      board.mesh.scale.lerp(board.size, alpha);
      if (board.mesh.position.distanceToSquared(board.position) + board.mesh.scale.distanceToSquared(board.size) > 1e-9) moving = true;
      else { board.mesh.position.copy(board.position); board.mesh.scale.copy(board.size); }
    }
    const spread = Math.max(world.x, world.y, world.z) * separated;
    const wide = world.x + spread * .42;
    const tall = world.y + spread * .25;
    const radius = Math.hypot(wide, world.z);
    const pitch = Math.PI / 2 - controls.getPolarAngle();
    const viewH = tall * Math.cos(pitch) + radius * Math.sin(pitch);
    const targetFit = Math.max(viewH / Math.max(.45, 1 - 124 / height), radius / Math.max(.4, (width - 112) / height));
    fit += (targetFit - fit) * alpha;
    if (Math.abs(targetFit - fit) > .0001) moving = true;
    else fit = targetFit;
    const aspect = width / height;
    camera.top = fit / 2; camera.bottom = -camera.top;
    camera.right = fit * aspect / 2; camera.left = -camera.right;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    floor.position.y = -tall / 2 - .003;
    grid.position.y = floor.position.y + .0003;
    renderer.render(scene, camera);
    for (const [id, { mesh }] of boards) {
      const { x, y } = mesh.position;
      points.set(id, project(x, y, mesh.scale.z * .38 * Math.sign(camera.position.z)));
    }
    projectLabels(rulers(), points);
    if (moving) wake();
    else lastTime = 0;
  }
  function set(next: AssemblyState) {
    const first = !state;
    state = next;
    const { widthMm: w, heightMm: h, depthMm: d, thicknessMm: t, interiorShelves: count } = next.dimensions;
    const unit = 1 / Math.max(w, h, d);
    targetWorld.set(w * unit, h * unit, d * unit);
    if (first) world = targetWorld.clone();
    const ids = new Set(next.parts.map(part => part.id));
    for (const [id, board] of boards) {
      if (!ids.has(id)) { scene.remove(board.mesh); boards.delete(id); }
    }
    for (const part of next.parts) {
      const side = part.id.startsWith('side-');
      const sign = part.id === 'side-left' ? -1 : 1;
      let board = boards.get(part.id);
      const fresh = !board;
      if (!board) {
        const mesh = new THREE.Mesh(geometry, material.normal);
        mesh.add(new THREE.LineSegments(outline, outlineInk));
        mesh.name = part.id;
        mesh.castShadow = mesh.receiveShadow = true;
        scene.add(mesh);
        board = { mesh, position: new THREE.Vector3(), size: new THREE.Vector3() };
        boards.set(part.id, board);
      }
      const level = part.id === 'top' ? 1 : part.id === 'bottom' ? -1 : side ? 0 : 1 - 2 * Number(part.id.slice(6)) / (count + 1);
      board.position.set(side ? sign * ((w - t) * unit / 2 + (next.exploded ? .21 : 0)) : 0,
        level * ((h - t) * unit / 2 + (next.exploded ? .125 : 0)), 0);
      board.size.set(part.widthMm * unit, t * unit, part.heightMm * unit);
      board.mesh.rotation.z = side ? Math.PI / 2 : 0;
      board.mesh.children[0].visible = part.id === next.selected;
      board.mesh.material = part.id === next.selected ? material.selected : material.normal;
      if (fresh) { board.mesh.position.copy(board.position); board.mesh.scale.copy(board.size); }
    }
    wake();
  }
  function resize() {
    width = Math.max(1, host.clientWidth); height = Math.max(1, host.clientHeight);
    renderer.setSize(width, height, false); wake();
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);
  resize();
  controls.addEventListener('change', wake);
  motion.addEventListener('change', wake);
  const ray = new THREE.Raycaster();
  let press: { x: number; y: number; id: number } | null = null;
  let dragged = false;
  function down(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0) { dragged = true; return; }
    press = { x: event.clientX, y: event.clientY, id: event.pointerId }; dragged = false;
  }
  function move(event: PointerEvent) {
    if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 5) dragged = true;
  }
  function up(event: PointerEvent) {
    if (press?.id !== event.pointerId) return;
    move(event);
    press = null;
    if (dragged) return;
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((event.clientX - rect.left) / width * 2 - 1, 1 - (event.clientY - rect.top) / height * 2), camera);
    const hit = ray.intersectObjects([...boards.values()].map(b => b.mesh), false)[0];
    selectPart(hit?.object.name ?? null);
  }
  function cancel() { press = null; }
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', cancel);
  return {
    set, reset: () => controls.reset(),
    orbit(angle: number) { camera.position.applyAxisAngle(new THREE.Vector3(0, 1, 0), angle); controls.update(); },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      motion.removeEventListener('change', wake);
      controls.removeEventListener('change', wake);
      controls.dispose();
      canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', cancel);
      geometry.dispose(); outline.dispose(); outlineInk.dispose(); material.dispose(); floorGeo.dispose(); floorMaterial.dispose(); gridMaterial.dispose();
      key.shadow.dispose(); renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
    },
  };
}
