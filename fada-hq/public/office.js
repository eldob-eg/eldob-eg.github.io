// فضة HQ — the office in 3D. Every employee is a person at a desk in their department.
// Working → seated, typing, screen on. Free → walks to the kitchen, the ping-pong table or the sofa. Off → not in today.
import * as THREE from '/vendor/three.min.js';
const { OrbitControls, CSS2DRenderer, CSS2DObject } = THREE;

const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const css = (cls, html) => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; return d; };

/* ═════════ floor plan (meters; x → right, z → towards the camera) ═════════ */
const W = 24, D = 16; // half sizes of the building
const ROOMS = [
  { id: 'mkt', name: 'استوديو التسويق', x0: -24, x1: -4, z0: -16, z1: -6, floor: '#2a2a2e', accent: '#c8142a', door: { x: -14, z: -6 } },
  { id: 'meet', name: 'غرفة الاجتماعات', x0: -4, x1: 8, z0: -16, z1: -6, floor: '#d9c7ae', door: { x: 2, z: -6 } },
  { id: 'fin', name: 'المالية', x0: 8, x1: 24, z0: -16, z1: -6, floor: '#e8e2d6', accent: '#b7791f', door: { x: 16, z: -6 } },
  { id: 'sales', name: 'المبيعات', x0: -24, x1: -12, z0: -6, z1: 5, floor: '#e6e9e2', accent: '#2b8a52', door: { x: -12, z: 0 } },
  { id: 'admin', name: 'الإدارة', x0: -24, x1: -12, z0: 5, z1: 16, floor: '#ebe6dd', accent: '#151517', door: { x: -12, z: 10 } },
  { id: 'ops', name: 'العمليات', x0: 12, x1: 24, z0: -6, z1: 5, floor: '#e4e7ec', accent: '#2f5f9e', door: { x: 12, z: 0 } },
  { id: 'break', name: 'المطبخ والاستراحة', x0: 12, x1: 24, z0: 5, z1: 16, floor: '#d8cbb8', door: { x: 12, z: 10 } },
  { id: 'hall', name: 'الاستقبال', x0: -12, x1: 12, z0: -6, z1: 16, floor: '#f1ede6', hall: true },
];
const roomOf = (x, z) => ROOMS.find(r => !r.hall && x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) || ROOMS.find(r => r.hall);

// desks: position of the chair (where the person sits) and which way they face (radians, 0 = facing -z)
const DESKS = {
  chief: { x: 0, z: 7.0, rot: Math.PI, reception: true },
  marketing: { x: -20, z: -12.6, rot: 0 }, social: { x: -16, z: -12.6, rot: 0 }, designer: { x: -12, z: -12.6, rot: 0 },
  video: { x: -20, z: -8.4, rot: Math.PI }, reputation: { x: -16, z: -8.4, rot: Math.PI }, ads: { x: -12, z: -8.4, rot: Math.PI },
  accountant: { x: 13, z: -12.6, rot: 0 }, pricer: { x: 19, z: -12.6, rot: 0 },
  customer_service: { x: -20.5, z: -2.2, rot: 0 }, sales: { x: -16, z: -2.2, rot: 0 },
  reviewer: { x: -20.5, z: 8.6, rot: 0 }, hr: { x: -16, z: 8.6, rot: 0 },
  orders: { x: 15, z: -2.6, rot: 0 }, catalog: { x: 19.5, z: -2.6, rot: 0 }, inventory: { x: 17, z: 2.2, rot: Math.PI },
};
const SPARE = [{ x: -8, z: -1, rot: 0 }, { x: -4, z: -1, rot: 0 }, { x: -8, z: 3, rot: Math.PI }, { x: -4, z: 3, rot: Math.PI }, { x: 4, z: -1, rot: 0 }, { x: 8, z: -1, rot: 0 }];
// where free employees like to go
const SPOTS = [
  { x: 15.2, z: 12.6, face: 0, what: 'بيلعب بينج بونج' }, { x: 20.8, z: 12.6, face: Math.PI, what: 'بيلعب بينج بونج' },
  { x: 14.2, z: 7.4, face: Math.PI, what: 'بيعمل قهوة' }, { x: 16.4, z: 7.4, face: Math.PI, what: 'بيعمل قهوة' }, { x: 21, z: 7.6, face: Math.PI, what: 'بياكل حاجة' },
  { x: -6.5, z: 13.2, face: Math.PI / 2, what: 'قاعد على الكنبة' }, { x: -6.5, z: 11.4, face: Math.PI / 2, what: 'قاعد على الكنبة' },
  { x: 7, z: 12.8, face: -Math.PI / 2, what: 'بيقرا' }, { x: 0, z: -10, face: 0, what: 'في غرفة الاجتماعات' }, { x: 4, z: -10, face: 0, what: 'في غرفة الاجتماعات' },
];

/* ═════════ materials ═════════ */
const matCache = new Map();
const mat = (color, o = {}) => {
  const k = color + JSON.stringify(o);
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0.02, ...o }));
  return matCache.get(k);
};
const box = (w, hgt, d, color, o) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, d), typeof color === 'string' ? mat(color, o) : color); m.castShadow = m.receiveShadow = true; return m; };
const at = (obj, x, y, z, ry = 0) => { obj.position.set(x, y, z); obj.rotation.y = ry; return obj; };

/* ═════════ scene ═════════ */
export function mountOffice(container, { onPick, onApproval }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  container.appendChild(renderer.domElement);
  const labels = new CSS2DRenderer();
  labels.domElement.className = 'office-labels';
  container.appendChild(labels.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#cfdcc0');
  scene.fog = new THREE.Fog('#cfdcc0', 90, 170);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 400);
  const HOME = { pos: new THREE.Vector3(22, 34, 38), target: new THREE.Vector3(0, 0, 0) };
  const PORTRAIT = { pos: new THREE.Vector3(46, 54, 4), target: new THREE.Vector3(0, 0, 0) };
  const view = () => (container.clientWidth / Math.max(1, container.clientHeight) < 0.8 ? PORTRAIT : HOME);
  camera.position.copy(view().pos);

  scene.add(new THREE.HemisphereLight('#ffffff', '#8a9a72', 1.1));
  const sun = new THREE.DirectionalLight('#fff3e0', 2.2);
  sun.position.set(-30, 50, 25);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 30, bottom: -30, near: 1, far: 140 });
  sun.shadow.bias = -0.0004;
  scene.add(sun);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(view().target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 14; controls.maxDistance = 120;
  controls.minPolarAngle = 0.25; controls.maxPolarAngle = 1.15;
  controls.screenSpacePanning = false;
  controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };

  buildWorld(scene);

  /* people */
  const people = new Map(); // id → person
  const deskObjs = new Map();
  let spareIdx = 0;
  const pickables = [];

  function ensurePerson(a) {
    if (people.has(a.id)) return people.get(a.id);
    const spot = DESKS[a.id] || SPARE[spareIdx++ % SPARE.length];
    const desk = buildDesk(scene, spot, a);
    deskObjs.set(a.id, desk);
    const p = buildPerson(a.persona);
    p.group.userData.agent = a.id;
    p.group.traverse(o => { if (o.isMesh) { o.userData.agent = a.id; pickables.push(o); } });
    if (desk) desk.traverse(o => { if (o.isMesh) { o.userData.agent = a.id; pickables.push(o); } });
    scene.add(p.group);
    // name tag over the head
    const tag = css('o-tag', '');
    tag.addEventListener('click', e => { e.stopPropagation(); onPick(a.id); });
    const tagObj = new CSS2DObject(tag); tagObj.position.set(0, 2.25, 0); p.group.add(tagObj);
    // approval cards over the desk
    const cards = css('o-cards', '');
    const cardsObj = new CSS2DObject(cards);
    const seat = { x: spot.x, z: spot.z };
    cardsObj.position.set(seat.x - Math.sin(spot.rot) * 1.1, 3.2, seat.z - Math.cos(spot.rot) * 1.1);
    scene.add(cardsObj);
    const person = { a, p, spot, seat, tag, cards, state: 'init', pos: new THREE.Vector3(seat.x, 0, seat.z), path: [], wait: 0, doing: '', screen: desk?.userData.screen, t: Math.random() * 10 };
    p.group.position.copy(person.pos);
    people.set(a.id, person);
    return person;
  }

  /* walking: room door → hall → room door */
  function routeTo(from, to) {
    const rf = roomOf(from.x, from.z), rt = roomOf(to.x, to.z), pts = [];
    if (rf.id !== rt.id) {
      if (!rf.hall) { pts.push(inside(rf.door, rf), hallSide(rf.door)); }
      if (!rt.hall) { pts.push(hallSide(rt.door), inside(rt.door, rt)); }
    }
    pts.push(new THREE.Vector3(to.x, 0, to.z));
    return pts;
  }
  const hallSide = d => new THREE.Vector3(d.x + (d.x === -12 ? 1.2 : d.x === 12 ? -1.2 : 0), 0, d.z + (d.z === -6 ? 1.2 : 0));
  const inside = (d, r) => new THREE.Vector3(d.x + (d.x === r.x1 ? -1.2 : d.x === r.x0 ? 1.2 : 0), 0, d.z + (d.z === r.z1 ? -1.2 : 0));

  const taken = new Set();
  function freeSpot(except) {
    const free = SPOTS.map((s, i) => i).filter(i => !taken.has(i) || i === except);
    return free[Math.floor(Math.random() * free.length)] ?? 0;
  }

  function setState(person, a) {
    person.a = a;
    const want = a.state;
    // name tag
    const dot = { working: 'busy', queued: 'on', idle: 'on', off: '' }[want];
    person.tag.innerHTML = `<span class="dot ${dot}"></span><b>${h(a.persona.name)}</b><small>${h(a.role)}</small>`;
    person.tag.classList.toggle('off', want === 'off');
    // approval cards
    person.cards.innerHTML = a.approvals.length ? `<button class="o-card" data-ap="${a.approvals[0].id}"><span class="n">${a.approvals.length}</span><b>${h(a.approvals[0].title)}</b><small>${a.approvals[0].status === 'review' ? 'عند المراجع' : 'مستنية موافقتك'}</small></button>` : '';
    const btn = person.cards.querySelector('[data-ap]');
    if (btn) btn.onclick = e => { e.stopPropagation(); onApproval(Number(btn.dataset.ap)); };
    // screen
    if (person.screen) {
      person.screen.material.emissiveIntensity = want === 'off' ? 0 : want === 'working' ? 1.4 : 0.55;
      person.screen.material.color.set(want === 'off' ? '#1a1a1c' : '#111');
    }
    if (want === person.state) return;
    person.state = want;
    person.p.group.visible = want !== 'off';
    if (want === 'off') { releaseSpot(person); person.path = []; person.pos.set(person.seat.x, 0, person.seat.z); return; }
    if (want === 'working' || want === 'queued') { releaseSpot(person); goSit(person); }
    else wander(person, true);
  }
  function releaseSpot(person) { if (person.spotIdx != null) { taken.delete(person.spotIdx); person.spotIdx = null; } }
  function goSit(person) {
    person.path = routeTo(person.pos, person.seat);
    person.after = () => { person.sitting = true; person.face = person.spot.rot; person.doing = ''; };
    person.sitting = false;
  }
  function wander(person, first) {
    releaseSpot(person);
    const i = first && Math.random() < 0.3 ? -1 : freeSpot();
    if (i === -1) { goSit(person); person.after = () => { person.sitting = true; person.face = person.spot.rot; person.doing = 'قاعد على مكتبه'; person.wait = 8 + Math.random() * 10; }; return; }
    taken.add(i); person.spotIdx = i;
    const s = SPOTS[i];
    person.sitting = false;
    person.path = routeTo(person.pos, s);
    person.after = () => { person.face = s.face; person.doing = s.what; person.wait = 10 + Math.random() * 18; person.lounging = /الكنبة/.test(s.what); };
  }

  /* click to pick */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let down = null;
  renderer.domElement.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(pickables.filter(o => o.visible !== false), false)[0];
    if (hit) onPick(hit.object.userData.agent);
  });

  /* loop */
  let last = performance.now();
  let raf = 0, alive = true, focus = null;
  const tmp = new THREE.Vector3();
  function frame() {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
    for (const person of people.values()) step(person, dt);
    if (focus) { const k = 1 - Math.exp(-dt * 4); controls.target.lerp(focus.target, k); camera.position.lerp(focus.cam, k); if (controls.target.distanceTo(focus.target) < 0.05) focus = null; }
    controls.update();
    renderer.render(scene, camera);
    labels.render(scene, camera);
  }
  function step(person, dt) {
    if (person.state === 'off') return;
    person.t += dt;
    const g = person.p.group;
    if (person.path.length) {
      const target = person.path[0];
      tmp.copy(target).sub(person.pos); tmp.y = 0;
      const dist = tmp.length();
      const speed = 2.1;
      if (dist < 0.08) { person.path.shift(); if (!person.path.length) person.after?.(); }
      else {
        tmp.normalize();
        person.pos.addScaledVector(tmp, Math.min(dist, speed * dt));
        const ang = Math.atan2(-tmp.x, -tmp.z);
        g.rotation.y = lerpAngle(g.rotation.y, ang, 0.2);
      }
      pose(person.p, 'walk', person.t);
    } else {
      if (person.face != null) g.rotation.y = lerpAngle(g.rotation.y, person.face, 0.15);
      if (person.sitting) pose(person.p, person.state === 'working' ? 'type' : 'sit', person.t);
      else pose(person.p, person.lounging ? 'sit' : 'stand', person.t);
      if (person.state === 'idle') {
        person.wait -= dt;
        if (person.wait <= 0) { person.lounging = false; wander(person, false); }
      }
    }
    g.position.set(person.pos.x, 0, person.pos.z);
    if (person.screen && person.state === 'working') person.screen.material.emissiveIntensity = 1.2 + Math.sin(person.t * 7) * 0.15;
  }

  function resize() {
    const w = container.clientWidth, hgt = container.clientHeight;
    renderer.setSize(w, hgt); labels.setSize(w, hgt);
    camera.aspect = w / hgt;
    // fit the building on narrow phones
    camera.fov = w / hgt < 0.8 ? 40 : 34;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize); ro.observe(container); resize();
  frame();

  return {
    update(data) {
      for (const a of data.agents) setState(ensurePerson(a), a);
    },
    where(id) { const p = people.get(id); return p ? (p.state === 'off' ? 'مش موجود النهارده' : p.state === 'working' ? 'على مكتبه بيشتغل' : p.state === 'queued' ? 'على مكتبه، عنده شغل مستني' : p.doing || 'ماشي في المكتب') : ''; },
    focus(id) {
      const p = people.get(id);
      if (!p) return;
      const target = new THREE.Vector3(p.pos.x, 0, p.pos.z);
      const off = camera.position.clone().sub(controls.target);
      off.setLength(Math.min(off.length(), 30));
      // on phones the panel covers the bottom: look a little lower so the person sits in the top half
      if (container.clientWidth < 700) target.add(new THREE.Vector3(off.x, 0, off.z).setLength(6));
      focus = { target, cam: target.clone().add(off) };
    },
    home() { camera.position.copy(view().pos); controls.target.copy(view().target); focus = null; },
    destroy() { alive = false; cancelAnimationFrame(raf); ro.disconnect(); controls.dispose(); renderer.dispose(); container.innerHTML = ''; },
  };
}

const lerpAngle = (a, b, t) => { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; };

/* ═════════ people ═════════ */
function buildPerson(look) {
  const group = new THREE.Group();
  const skin = mat(look.skin), shirt = mat(look.shirt), pants = mat(look.g === 'f' && !look.hijab ? '#2d3340' : '#2a2a30'), shoes = mat('#1b1b1e');
  const body = new THREE.Group(); group.add(body);
  const hips = new THREE.Group(); hips.position.y = 0.92; body.add(hips);
  const mk = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; return o; };
  // legs (pivot at hip)
  const legs = [-0.12, 0.12].map(x => {
    const pivot = new THREE.Group(); pivot.position.set(x, 0, 0); hips.add(pivot);
    const leg = mk(new THREE.CapsuleGeometry(0.085, 0.62, 4, 8), pants); leg.position.y = -0.4; pivot.add(leg);
    const shoe = mk(new THREE.BoxGeometry(0.15, 0.09, 0.26), shoes); shoe.position.set(0, -0.84, -0.05); pivot.add(shoe);
    return pivot;
  });
  // long skirt / abaya for some
  if (look.g === 'f' && look.hijab) { const skirt = mk(new THREE.CylinderGeometry(0.2, 0.3, 0.75, 14), mat(look.shirt === '#f1efea' ? '#58606a' : '#3b3f48')); skirt.position.y = -0.32; hips.add(skirt); legs.forEach(l => l.children[0].visible = false); }
  const torso = mk(new THREE.CapsuleGeometry(0.21, 0.42, 4, 10), shirt); torso.position.y = 0.36; torso.scale.set(1, 1, 0.72); hips.add(torso);
  const arms = [-0.29, 0.29].map(x => {
    const pivot = new THREE.Group(); pivot.position.set(x, 0.62, 0); hips.add(pivot);
    const arm = mk(new THREE.CapsuleGeometry(0.065, 0.5, 4, 8), shirt); arm.position.y = -0.28; pivot.add(arm);
    const hand = mk(new THREE.SphereGeometry(0.07, 10, 8), skin); hand.position.y = -0.58; pivot.add(hand);
    return pivot;
  });
  const neck = mk(new THREE.CylinderGeometry(0.07, 0.08, 0.12, 10), skin); neck.position.y = 0.74; hips.add(neck);
  const head = new THREE.Group(); head.position.y = 0.95; hips.add(head);
  const skull = mk(new THREE.SphereGeometry(0.19, 20, 16), skin); skull.scale.set(1, 1.1, 1.02); head.add(skull);
  // face hint: eyes
  for (const x of [-0.065, 0.065]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), mat('#1a1410')); e.position.set(x, 0.02, -0.18); head.add(e); }
  if (look.hijab) {
    const hj = mk(new THREE.SphereGeometry(0.225, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.62), mat(look.hijab)); hj.position.y = 0.02; hj.rotation.x = -0.35; head.add(hj);
    const wrap = mk(new THREE.CylinderGeometry(0.2, 0.3, 0.32, 16, 1, true), mat(look.hijab, { side: THREE.DoubleSide })); wrap.position.y = -0.2; head.add(wrap);
  } else if (look.g === 'f') {
    const top = mk(new THREE.SphereGeometry(0.205, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), mat(look.hair)); top.position.y = 0.03; top.rotation.x = -0.2; head.add(top);
    const back = mk(new THREE.BoxGeometry(0.36, 0.42, 0.12), mat(look.hair)); back.position.set(0, -0.12, 0.13); head.add(back);
  } else {
    const top = mk(new THREE.SphereGeometry(0.2, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.42), mat(look.hair)); top.position.y = 0.05; top.rotation.x = -0.15; head.add(top);
  }
  return { group, body, hips, legs, arms, head, torso };
}

function pose(p, kind, t) {
  const [lL, lR] = p.legs, [aL, aR] = p.arms;
  if (kind === 'walk') {
    const s = Math.sin(t * 9);
    lL.rotation.x = s * 0.55; lR.rotation.x = -s * 0.55;
    aL.rotation.x = -s * 0.45; aR.rotation.x = s * 0.45;
    p.hips.position.y = 0.92 + Math.abs(Math.cos(t * 9)) * 0.04; p.hips.position.z = 0;
    p.head.rotation.x = 0;
  } else if (kind === 'sit' || kind === 'type') {
    lL.rotation.x = lR.rotation.x = Math.PI / 2;
    p.hips.position.y = 0.52; p.hips.position.z = 0.28;
    const k = kind === 'type' ? Math.sin(t * 14) * 0.08 : 0;
    aL.rotation.x = kind === 'type' ? 1.05 + k : 0.35; aR.rotation.x = kind === 'type' ? 1.05 - k : 0.35;
    p.head.rotation.x = kind === 'type' ? 0.12 + Math.sin(t * 1.3) * 0.03 : Math.sin(t * 0.8) * 0.05;
  } else {
    lL.rotation.x = lR.rotation.x = 0;
    p.hips.position.y = 0.92 + Math.sin(t * 1.6) * 0.008; p.hips.position.z = 0;
    aL.rotation.x = Math.sin(t * 1.2) * 0.05; aR.rotation.x = -0.2 + Math.sin(t * 2.4) * 0.2;
    p.head.rotation.x = 0; p.head.rotation.y = Math.sin(t * 0.6) * 0.3;
  }
}

/* ═════════ furniture ═════════ */
function buildDesk(scene, s, a) {
  const g = new THREE.Group();
  if (s.reception) return buildReceptionSeat(scene, s);
  const top = box(1.7, 0.07, 0.85, '#f4f2ee'); top.position.y = 0.76; g.add(top);
  for (const [x, z] of [[-0.78, -0.36], [0.78, -0.36], [-0.78, 0.36], [0.78, 0.36]]) { const l = box(0.05, 0.74, 0.05, '#2a2a2e'); l.position.set(x, 0.37, z); g.add(l); }
  // privacy panel in the department colour
  const accent = ROOMS.find(r => r.name === a.dept || (a.dept === 'الإدارة' && r.id === 'admin'))?.accent || '#151517';
  const panel = box(1.7, 0.42, 0.04, accent); panel.position.set(0, 0.99, -0.44); g.add(panel);
  // monitor with a screen that lights up
  const stand = box(0.06, 0.28, 0.06, '#1d1d20'); stand.position.set(0, 0.92, -0.25); g.add(stand);
  const mon = box(0.78, 0.46, 0.04, '#141416'); mon.position.set(0, 1.25, -0.27); g.add(mon);
  const screenMat = new THREE.MeshStandardMaterial({ color: '#111', emissive: new THREE.Color(accent === '#151517' ? '#8fb3ff' : accent).lerp(new THREE.Color('#ffffff'), 0.35), emissiveIntensity: 0.5, roughness: 0.4 });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.4), screenMat); screen.position.set(0, 1.25, -0.248); g.add(screen);
  g.userData.screen = screen;
  const kb = box(0.5, 0.02, 0.16, '#d9d6cf'); kb.position.set(0, 0.8, 0.02); g.add(kb);
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 10), mat('#c8142a')); mug.position.set(0.6, 0.85, -0.05); g.add(mug);
  // chair (behind the desk, where the person sits)
  const chair = new THREE.Group();
  const seat = box(0.5, 0.08, 0.5, '#26262b'); seat.position.y = 0.48; chair.add(seat);
  const back = box(0.5, 0.6, 0.07, '#26262b'); back.position.set(0, 0.82, 0.24); chair.add(back);
  const post = box(0.05, 0.42, 0.05, '#555'); post.position.y = 0.23; chair.add(post);
  chair.position.set(0, 0, 1.18); g.add(chair);
  // the desk stands in front of where the person sits
  g.position.set(0, 0, -0.9);
  const holder = new THREE.Group();
  holder.add(g);
  at(holder, s.x, 0, s.z, s.rot);
  holder.userData.screen = screen;
  scene.add(holder);
  return holder;
}

/** the chief sits behind the reception counter: a chair and the counter's screen */
function buildReceptionSeat(scene, s) {
  const holder = new THREE.Group();
  const chair = new THREE.Group();
  const seat = box(0.55, 0.08, 0.55, '#151517'); seat.position.y = 0.62; chair.add(seat);
  const back = box(0.55, 0.55, 0.07, '#151517'); back.position.set(0, 0.95, 0.26); chair.add(back);
  const post = box(0.06, 0.58, 0.06, '#777'); post.position.y = 0.3; chair.add(post);
  chair.position.set(0, 0, 0.28); holder.add(chair);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.36), new THREE.MeshStandardMaterial({ color: '#111', emissive: '#cfe0ff', emissiveIntensity: 0.5 }));
  screen.position.set(0.8, 1.4, -0.85); screen.rotation.y = Math.PI; holder.add(screen);
  at(holder, s.x, 0, s.z, s.rot);
  holder.userData.screen = screen;
  scene.add(holder);
  return holder;
}

function buildWorld(scene) {
  // grass and paths
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(320, 320), mat('#a9c48a'));
  grass.rotation.x = -Math.PI / 2; grass.position.y = -0.02; grass.receiveShadow = true; scene.add(grass);
  const path = new THREE.Mesh(new THREE.PlaneGeometry(8, 30), mat('#e2dccf')); path.rotation.x = -Math.PI / 2; path.position.set(0, -0.01, D + 15); path.receiveShadow = true; scene.add(path);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(320, 9), mat('#4a4a4f')); road.rotation.x = -Math.PI / 2; road.position.set(0, -0.015, D + 32); scene.add(road);
  for (let x = -150; x < 150; x += 8) { const l = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 0.25), mat('#f1efea')); l.rotation.x = -Math.PI / 2; l.position.set(x, 0, D + 32); scene.add(l); }

  // floors and labels
  for (const r of ROOMS) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(r.x1 - r.x0, 0.12, r.z1 - r.z0), mat(r.floor, { roughness: 0.9 }));
    f.position.set((r.x0 + r.x1) / 2, 0.0, (r.z0 + r.z1) / 2); f.position.y = -0.06; f.receiveShadow = true; scene.add(f);
    if (!r.hall) {
      const sign = document.createElement('div'); sign.className = 'o-room'; sign.innerHTML = `${r.accent ? `<i style="background:${r.accent}"></i>` : ''}${r.name}`;
      const o = new CSS2DObject(sign); o.position.set((r.x0 + r.x1) / 2, 2.6, r.z0 + 0.4); scene.add(o);
      if (r.accent) { const band = box(r.x1 - r.x0 - 0.4, 0.5, 0.06, r.accent); band.position.set((r.x0 + r.x1) / 2, 1.9, r.z0 + 0.2); scene.add(band); }
    }
  }
  // walls: outside + room walls with door gaps
  const WALL = 2.2, T = 0.22, wallMat = mat('#f7f5f1'), glass = mat('#bcd4dc', { transparent: true, opacity: 0.35, roughness: 0.1 });
  const wall = (x0, z0, x1, z1, gaps = [], m = wallMat, hgt = WALL) => {
    const horiz = z0 === z1, len = horiz ? x1 - x0 : z1 - z0;
    let cur = 0;
    const segs = [];
    for (const g of [...gaps].sort((a, b) => a - b)) { segs.push([cur, g - 1.1 - (horiz ? x0 : z0)]); cur = g + 1.1 - (horiz ? x0 : z0); }
    segs.push([cur, len]);
    for (const [a, b] of segs) {
      if (b - a < 0.05) continue;
      const w = box(horiz ? b - a : T, hgt, horiz ? T : b - a, m);
      w.position.set(horiz ? x0 + (a + b) / 2 : x0, hgt / 2, horiz ? z0 : z0 + (a + b) / 2);
      scene.add(w);
    }
  };
  wall(-W, -D, W, -D); wall(-W, -D, -W, D); wall(W, -D, W, D);
  wall(-W, D, W, D, [0], glass, 1.4); // glass front with the entrance
  wall(-W, -6, -4, -6, [-14]); wall(-4, -6, 8, -6, [2], glass, 1.4); wall(8, -6, W, -6, [16]);
  wall(-4, -D, -4, -6); wall(8, -D, 8, -6);
  wall(-12, -6, -12, D, [0, 10]); wall(12, -6, 12, D, [0, 10]);
  wall(-W, 5, -12, 5); wall(12, 5, W, 5);

  // reception: desk, logo wall, sofas, plants
  const rec = new THREE.Group();
  const counter = box(5.6, 1.05, 1.1, '#f9f8f5'); counter.position.set(0, 0.52, 0); rec.add(counter);
  const counterTop = box(5.8, 0.06, 1.3, '#151517'); counterTop.position.set(0, 1.08, 0); rec.add(counterTop);
  const mon = box(0.7, 0.42, 0.04, '#141416'); mon.position.set(-0.8, 1.4, -0.12); rec.add(mon);
  at(rec, 0, 0, 8.1, 0); scene.add(rec);
  const logoWall = box(7, 3.2, 0.25, '#151517'); logoWall.position.set(0, 1.6, 5.4); scene.add(logoWall);
  new THREE.TextureLoader().load('/icons/logo.png', tex => {
    tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.8), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
    m.position.set(0, 1.75, 5.54); scene.add(m);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.3), mat('#f6f5f2')); plate.position.set(0, 1.75, 5.535); scene.add(plate);
  });
  const heart = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), new THREE.MeshStandardMaterial({ color: '#d0142c', emissive: '#d0142c', emissiveIntensity: 0.6 })); heart.position.set(1.3, 0.8, 5.56); scene.add(heart);
  sofa(scene, -7.6, 12.3, Math.PI / 2); coffeeTable(scene, -5.4, 12.3);
  for (const [x, z] of [[-10.5, 14.5], [10.5, 14.5], [-10.5, -4.5], [10.5, -4.5], [-23, -15], [23, 15], [-5, -15], [7, -15]]) plant(scene, x, z);

  // meeting room table
  const mt = box(7, 0.08, 2.4, '#efece6'); mt.position.set(2, 0.76, -11); scene.add(mt);
  for (const x of [-0.6, 1.2, 3, 4.8]) for (const z of [-12.8, -9.2]) { const c = box(0.5, 0.9, 0.5, '#b5652f'); c.position.set(x, 0.45, z); scene.add(c); }
  const tv = box(4, 2.2, 0.08, '#141416'); tv.position.set(2, 1.6, -15.7); scene.add(tv);
  const tvS = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 2), new THREE.MeshStandardMaterial({ color: '#111', emissive: '#f3e9e9', emissiveIntensity: 0.35 })); tvS.position.set(2, 1.6, -15.65); scene.add(tvS);

  // ops: shelves with boxes
  for (const z of [-5, -3.5, -2]) { const sh = box(0.6, 1.6, 1.2, '#cfc8bb'); sh.position.set(23.3, 0.8, z + 3); scene.add(sh); for (let i = 0; i < 3; i++) { const b = box(0.4, 0.3, 0.35, i % 2 ? '#151517' : '#f4f2ee'); b.position.set(23.3, 0.4 + i * 0.5, z + 3 - 0.3 + i * 0.25); scene.add(b); } }
  const pack = box(2.6, 0.9, 1.1, '#e6dfd2'); pack.position.set(20, 0.45, 3.4); scene.add(pack);

  // break room: kitchen, ping-pong, stools
  const kitchen = box(8, 0.95, 0.9, '#f1efea'); kitchen.position.set(17.5, 0.48, 6); scene.add(kitchen);
  const ktop = box(8.2, 0.06, 1, '#2a2a2e'); ktop.position.set(17.5, 0.98, 6); scene.add(ktop);
  const fridge = box(1, 2.1, 0.9, '#d9d6cf'); fridge.position.set(23.2, 1.05, 6); scene.add(fridge);
  const coffee = box(0.4, 0.5, 0.4, '#151517'); coffee.position.set(15, 1.25, 5.9); scene.add(coffee);
  const tt = box(5, 0.08, 2.8, '#4c8fb8'); tt.position.set(18, 0.76, 12.6); scene.add(tt);
  const net = box(0.04, 0.18, 2.9, '#f6f5f2'); net.position.set(18, 0.88, 12.6); scene.add(net);
  for (const x of [16, 20]) for (const z of [11.6, 13.6]) { const l = box(0.08, 0.72, 0.08, '#333'); l.position.set(x, 0.36, z); scene.add(l); }
  const line = box(5, 0.005, 0.04, '#ffffff'); line.position.set(18, 0.805, 12.6); scene.add(line);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), mat('#ff8c2a')); ball.position.set(17.2, 1.1, 12.5); scene.add(ball);
  ball.onBeforeRender = () => { const t = performance.now() / 1000; ball.position.x = 18 + Math.sin(t * 2.2) * 2.2; ball.position.y = 0.95 + Math.abs(Math.sin(t * 4.4)) * 0.35; };

  // trees outside
  for (const [x, z] of [[-30, -10], [-30, 4], [-32, 18], [30, -12], [31, 2], [30, 19], [-14, 22], [14, 22], [-22, 25], [22, 26], [-6, -24], [10, -23], [-20, -22], [24, -21]]) palm(scene, x, z);
}

function sofa(scene, x, z, ry) {
  const g = new THREE.Group();
  const seat = box(3, 0.45, 1, '#d8cfc2'); seat.position.y = 0.3; g.add(seat);
  const back = box(3, 0.6, 0.25, '#cfc5b6'); back.position.set(0, 0.7, 0.4); g.add(back);
  for (const sx of [-1.4, 1.4]) { const arm = box(0.25, 0.6, 1, '#cfc5b6'); arm.position.set(sx, 0.45, 0); g.add(arm); }
  at(g, x, 0, z, ry); scene.add(g);
}
function coffeeTable(scene, x, z) { const t = box(1.2, 0.4, 1.8, '#2a2a2e'); t.position.set(x, 0.2, z); scene.add(t); }
function plant(scene, x, z) {
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.5, 12), mat('#f1efea')); pot.position.set(x, 0.25, z); pot.castShadow = true; scene.add(pot);
  const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 0), mat('#4f7a3a')); leaves.position.set(x, 0.95, z); leaves.castShadow = true; scene.add(leaves);
}
function palm(scene, x, z) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 5, 8), mat('#8b6b4a')); trunk.position.y = 2.5; trunk.castShadow = true; g.add(trunk);
  for (let i = 0; i < 7; i++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.5, 3.2, 4), mat(i % 2 ? '#3f6b2e' : '#4d7f37'));
    leaf.position.y = 5; leaf.rotation.z = Math.PI / 2.6; leaf.rotation.y = (i / 7) * Math.PI * 2;
    const pivot = new THREE.Group(); pivot.rotation.y = (i / 7) * Math.PI * 2; leaf.rotation.set(0, 0, Math.PI / 2.4); leaf.position.set(1.4, 5, 0); pivot.add(leaf); leaf.castShadow = true; g.add(pivot);
  }
  at(g, x, 0, z, Math.random() * 3); scene.add(g);
}
