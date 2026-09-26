import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

import {
  computePlanetPositions,
  houseCuspsToCartesian,
  ZODIAC_SIGNS,
} from "./celestial-coordinates.js";
import { makeTextSprite } from "./labels.js";
import { createStarfield } from "./starfield.js";

/**
 * Imperative vanilla-Three.js port of
 * `frontend/components/chart/CelestialAstrolabeScene.tsx` (TASK-031a) — a
 * from-scratch rebuild since the web version is built with
 * `@react-three/fiber`/drei, which has no WebView-loadable runtime. Every
 * geometry/material/light/control mirrors the web component's values
 * exactly; only the click/hover interaction (fiber's built-in pointer
 * events on JSX `<mesh>`) had no direct equivalent and is replaced here
 * with a manual `THREE.Raycaster`.
 */

function disposeObject3D(object) {
  object.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      materials.forEach((m) => {
        if (m.map) m.map.dispose();
        m.dispose();
      });
    }
  });
}

function buildOrbitRing(radius, color = "#64748b") {
  const points = [];
  const segments = 120;
  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    points.push(new THREE.Vector3(radius * Math.cos(theta), 0, radius * Math.sin(theta)));
  }
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const material = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.38 });
  return new THREE.Line(geometry, material);
}

function buildZodiacOuterSphere(radius = 32) {
  const group = new THREE.Group();

  const circlePoints = [];
  const segments = 144;
  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    circlePoints.push(new THREE.Vector3(radius * Math.cos(theta), 0, radius * Math.sin(theta)));
  }
  const circleGeom = new THREE.BufferGeometry().setFromPoints(circlePoints);
  const circleLine = new THREE.Line(
    circleGeom,
    new THREE.LineBasicMaterial({ color: "#e2e8f0", transparent: true, opacity: 0.55 }),
  );
  group.add(circleLine);

  for (const sign of ZODIAC_SIGNS) {
    const midDeg = sign.startDeg + 15;
    const theta = (midDeg * Math.PI) / 180;
    const x = radius * Math.cos(theta);
    const z = radius * Math.sin(theta);
    const sprite = makeTextSprite(`${sign.symbol} ${sign.sanskrit}`, { fontSize: 30, color: sign.color });
    sprite.position.set(x, 0.4, z);
    group.add(sprite);
  }

  return group;
}

function buildHouseRays(cusps, radius = 32) {
  const group = new THREE.Group();
  for (const { house, point } of houseCuspsToCartesian(cusps, radius)) {
    const geom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(point[0], point[1], point[2]),
    ]);
    const line = new THREE.Line(geom, new THREE.LineBasicMaterial({ color: "#f59e0b", transparent: true, opacity: 0.38 }));
    group.add(line);

    const label = makeTextSprite(`H${house}`, { fontSize: 24, color: "#fbbf24" });
    label.position.set(point[0] * 1.07, 0.2, point[2] * 1.07);
    group.add(label);
  }
  return group;
}

function buildCenterObserver() {
  const group = new THREE.Group();

  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(1.5, 28, 28),
    new THREE.MeshStandardMaterial({ color: "#38bdf8", emissive: "#0284c7", emissiveIntensity: 0.85, roughness: 0.25 }),
  );
  group.add(sphere);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.8, 2.1, 32),
    new THREE.MeshBasicMaterial({ color: "#38bdf8", transparent: true, opacity: 0.35, side: THREE.DoubleSide }),
  );
  ring.rotation.x = Math.PI / 2;
  group.add(ring);

  const label = makeTextSprite("Observer (Birth Point)", { fontSize: 22, color: "#7dd3fc" });
  label.position.set(0, 2.4, 0);
  group.add(label);

  return group;
}

function buildPlanetMesh(data) {
  const { planet, styling, position } = data;
  const group = new THREE.Group();
  group.position.set(position[0], position[1], position[2]);

  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(styling.size, 32, 32),
    new THREE.MeshStandardMaterial({
      color: styling.color,
      emissive: styling.emissive,
      emissiveIntensity: 0.75,
      roughness: 0.2,
      metalness: 0.6,
    }),
  );
  mesh.userData.planetName = planet.name;
  group.add(mesh);

  if (planet.name === "Saturn") {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(styling.size * 1.35, styling.size * 2.1, 48),
      new THREE.MeshStandardMaterial({
        color: "#c7d2fe",
        emissive: "#4338ca",
        emissiveIntensity: 0.5,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.8,
      }),
    );
    ring.rotation.set(Math.PI / 3, 0.2, 0);
    group.add(ring);
  }

  if (planet.name === "Sun") {
    const corona = new THREE.Mesh(
      new THREE.SphereGeometry(styling.size, 24, 24),
      new THREE.MeshBasicMaterial({ color: "#fbbf24", transparent: true, opacity: 0.22, side: THREE.BackSide }),
    );
    corona.scale.setScalar(1.25);
    group.add(corona);
  }

  const selectedHalo = new THREE.Mesh(
    new THREE.RingGeometry(styling.size * 1.15, styling.size * 1.32, 36),
    new THREE.MeshBasicMaterial({ color: "#ffffff", side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
  );
  selectedHalo.rotation.x = Math.PI / 2;
  selectedHalo.visible = false;
  group.add(selectedHalo);

  const hoverHalo = new THREE.Mesh(
    new THREE.RingGeometry(styling.size * 1.1, styling.size * 1.22, 32),
    new THREE.MeshBasicMaterial({ color: styling.color, side: THREE.DoubleSide, transparent: true, opacity: 0.6 }),
  );
  hoverHalo.rotation.x = Math.PI / 2;
  hoverHalo.scale.setScalar(1.22 / 1.35);
  hoverHalo.visible = false;
  group.add(hoverHalo);

  const nameLabel = makeTextSprite(`${styling.symbol} ${planet.name}`, { fontSize: 26, color: styling.color });
  nameLabel.position.set(0, styling.size + 1.6, 0);
  group.add(nameLabel);

  const degreeLabel = makeTextSprite(
    `${(planet.sign_name ?? "").slice(0, 3)} ${(planet.degree_in_sign ?? 0).toFixed(1)}°`,
    { fontSize: 18, color: "#cbd5e1" },
  );
  degreeLabel.position.set(0, styling.size + 1.6 - 0.85, 0);
  group.add(degreeLabel);

  return { group, mesh, selectedHalo, hoverHalo, nameLabel, styling, planet };
}

export function createCelestialScene({ canvas, onSelectPlanet, onHoverPlanet }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(46, canvas.clientWidth / canvas.clientHeight || 1, 0.1, 500);
  camera.position.set(0, 26, 36);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.maxDistance = 75;
  controls.minDistance = 8;
  controls.maxPolarAngle = Math.PI / 2 + 0.3;
  controls.minPolarAngle = 0.1;

  scene.add(new THREE.AmbientLight(0xffffff, 0.7));
  const sunLight = new THREE.PointLight(0xfef08a, 2.2, 100);
  sunLight.position.set(0, 0, 0);
  scene.add(sunLight);
  const dirLight1 = new THREE.DirectionalLight(0xffffff, 1.0);
  dirLight1.position.set(15, 30, 20);
  scene.add(dirLight1);
  const dirLight2 = new THREE.DirectionalLight(0x818cf8, 0.5);
  dirLight2.position.set(-15, -20, -20);
  scene.add(dirLight2);

  const starfield = createStarfield({ radius: 120, depth: 60, count: 3500 });
  scene.add(starfield);

  scene.add(buildCenterObserver());
  scene.add(buildZodiacOuterSphere(32));

  let orbitsGroup = new THREE.Group();
  let houseRaysGroup = new THREE.Group();
  let planetsGroup = new THREE.Group();
  scene.add(orbitsGroup, houseRaysGroup, planetsGroup);

  let planetEntries = [];
  let selectedName = null;
  let hoveredName = null;

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();

  function rebuildOrbits(radii, show) {
    disposeObject3D(orbitsGroup);
    scene.remove(orbitsGroup);
    orbitsGroup = new THREE.Group();
    if (show) {
      for (const radius of radii) {
        orbitsGroup.add(buildOrbitRing(radius));
      }
    }
    scene.add(orbitsGroup);
  }

  function rebuildHouseRays(cusps, show) {
    disposeObject3D(houseRaysGroup);
    scene.remove(houseRaysGroup);
    houseRaysGroup = new THREE.Group();
    if (show && cusps && cusps.length) {
      houseRaysGroup.add(buildHouseRays(cusps, 32));
    }
    scene.add(houseRaysGroup);
  }

  function rebuildPlanets(planets) {
    disposeObject3D(planetsGroup);
    scene.remove(planetsGroup);
    planetsGroup = new THREE.Group();
    const positions = computePlanetPositions(planets);
    planetEntries = positions.map((data) => buildPlanetMesh(data));
    for (const entry of planetEntries) {
      planetsGroup.add(entry.group);
    }
    scene.add(planetsGroup);
    applySelectionVisuals();
  }

  function applySelectionVisuals() {
    for (const entry of planetEntries) {
      const isSelected = entry.planet.name === selectedName;
      const isHovered = entry.planet.name === hoveredName;
      const scale = isSelected ? 1.35 : isHovered ? 1.2 : 1.0;
      entry.mesh.scale.setScalar(scale);
      entry.mesh.material.emissiveIntensity = isSelected ? 1.4 : isHovered ? 1.1 : 0.75;
      entry.selectedHalo.visible = isSelected;
      entry.selectedHalo.scale.setScalar(scale * 1.35);
      entry.hoverHalo.visible = isHovered && !isSelected;
    }
  }

  let chartOptions = { showHouseRays: true, showOrbits: true };

  function setChartData(chart, options = {}) {
    chartOptions = { ...chartOptions, ...options };
    const planets = chart?.planets ?? [];
    rebuildPlanets(planets);

    const uniqueRadii = Array.from(new Set(planetEntries.map((e) => e.styling.orbitRadius)));
    rebuildOrbits(uniqueRadii, chartOptions.showOrbits);
    rebuildHouseRays(chart?.house_cusps?.cusps, chartOptions.showHouseRays);
  }

  function setOptions(options = {}) {
    chartOptions = { ...chartOptions, ...options };
    const uniqueRadii = Array.from(new Set(planetEntries.map((e) => e.styling.orbitRadius)));
    rebuildOrbits(uniqueRadii, chartOptions.showOrbits);
  }

  function setSelectedPlanet(name) {
    selectedName = name ?? null;
    applySelectionVisuals();
  }

  function pickPlanetAt(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    const meshes = planetEntries.map((e) => e.mesh);
    const hits = raycaster.intersectObjects(meshes, false);
    if (hits.length === 0) return null;
    return hits[0].object.userData.planetName ?? null;
  }

  function handlePointerMove(clientX, clientY) {
    const name = pickPlanetAt(clientX, clientY);
    if (name !== hoveredName) {
      hoveredName = name;
      applySelectionVisuals();
      if (onHoverPlanet) onHoverPlanet(name);
    }
  }

  function handleClick(clientX, clientY) {
    const name = pickPlanetAt(clientX, clientY);
    if (name) {
      setSelectedPlanet(name);
      if (onSelectPlanet) onSelectPlanet(name);
    }
  }

  function resize(width, height) {
    camera.aspect = width / (height || 1);
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }

  function setBackground(hexColor) {
    if (hexColor) {
      renderer.setClearColor(new THREE.Color(hexColor), 1);
    } else {
      renderer.setClearAlpha(0);
    }
  }

  let disposed = false;
  let lastTime = performance.now();
  function animate() {
    if (disposed) return;
    requestAnimationFrame(animate);
    const now = performance.now();
    const delta = Math.min((now - lastTime) / 1000, 0.1);
    lastTime = now;

    for (const entry of planetEntries) {
      entry.mesh.rotation.y += delta * 0.5;
    }

    controls.update();
    renderer.render(scene, camera);
  }
  requestAnimationFrame(animate);

  function dispose() {
    disposed = true;
    disposeObject3D(scene);
    controls.dispose();
    renderer.dispose();
  }

  return {
    setChartData,
    setOptions,
    setSelectedPlanet,
    setBackground,
    handlePointerMove,
    handleClick,
    resize,
    dispose,
  };
}
