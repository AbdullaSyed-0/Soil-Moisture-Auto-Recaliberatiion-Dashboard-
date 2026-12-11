import * as THREE from 'three';
import gsap from 'gsap';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { NODES } from '../data/nodes';
import { DURATION, EASE } from '../lib/motion';
import { Device } from './device';
import { createStudio, disposeObject } from './studio';
import { createArc } from './arc';
import { createPlot, FARM_PLOT, plotHeight, SECTION_PLOT, SECTION_SPOTS, type PlotOptions } from './farm';
import type { FieldWorld, FieldWorldOptions, ProbeState } from './types';

interface View {
  plot: PlotOptions;
  /** Where each probe stands: x and z. */
  layout: [number, number][];
  position: [number, number, number];
  target: [number, number, number];
  /** How far the view can be turned, in radians either side. */
  turn: number;
  /** Half the width that must stay in frame, divided by the camera distance. */
  span: number;
  /** How strongly the sensing bubble shows on a probe nobody has picked. */
  bubble: number;
}

const VIEWS: Record<'farm' | 'section', View> = {
  /** The whole plot from a raised corner. */
  farm: {
    plot: FARM_PLOT,
    layout: NODES.map(({ spot }) => spot),
    position: [5.2, 13.4, 17.6],
    target: [0.4, -1, 0.2],
    turn: 1.2,
    span: 0.47,
    bubble: 0,
  },
  /** A slice of soil from the front, with every probe's blade showing in the cut face. */
  section: {
    plot: SECTION_PLOT,
    layout: SECTION_SPOTS,
    position: [0, 2.1, 15],
    target: [0, -0.75, 0],
    turn: 0.45,
    span: 0.6,
    bubble: 0.6,
  },
};

export function createFieldWorld(canvas: HTMLCanvasElement, options: FieldWorldOptions): FieldWorld {
  const { reducedMotion } = options;
  const view = VIEWS[options.view];
  const homePosition = new THREE.Vector3(...view.position);
  const homeTarget = new THREE.Vector3(...view.target);
  const studio = createStudio(canvas, reducedMotion);
  const { camera, host, rain, scene, uniforms } = studio;
  camera.position.copy(homePosition);
  studio.backdrop.uGlow.value.set(0.5, 0.35, 0.42);
  const plot = createPlot(view.plot, uniforms.uTime);
  scene.add(plot.group);
  let wet = 0;

  const layer = new THREE.Group();
  scene.add(layer);
  let states: ProbeState[] = [];
  let devices: Device[] = [];
  let arcs: ReturnType<typeof createArc>[] = [];
  let focusedId: string | null = null;
  let hoveredId: string | null = null;
  let raining = false;

  const rebuild = () => {
    disposeObject(layer);
    layer.clear();
    devices = states.map((_, i) => {
      const [x, z] = view.layout[i];
      // In the section the probes stand just proud of the cut face.
      return new Device(x, plotHeight(x, Math.min(z, view.plot.depth / 2)), z, options.view === 'section' ? 0 : -x * 0.1, 1.15);
    });
    // Link neighbours: in a ring around the plot, or along the row in the section.
    const pairs = options.view === 'farm' && devices.length > 2 ? devices.length : devices.length - 1;
    arcs = Array.from({ length: Math.max(pairs, 0) }, (_, i) =>
      createArc(devices[i].anchor, devices[(i + 1) % devices.length].anchor, uniforms, i * 0.37),
    );
    layer.add(...devices.map((device) => device.group), ...arcs);
  };

  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(homeTarget);
  controls.enableDamping = true;
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.minPolarAngle = options.view === 'section' ? 1.1 : 0.45;
  controls.maxPolarAngle = 1.5;
  controls.minAzimuthAngle = -view.turn;
  controls.maxAzimuthAngle = view.turn;
  controls.rotateSpeed = 0.6;
  // Let phones scroll the page vertically over the canvas.
  canvas.style.touchAction = 'pan-y';
  canvas.style.cursor = 'grab';

  const stopFlight = () => gsap.killTweensOf([camera.position, controls.target]);
  controls.addEventListener('start', stopFlight);
  const flyTo = (position: THREE.Vector3, target: THREE.Vector3, duration: number = DURATION.camera) => {
    stopFlight();
    if (reducedMotion) {
      camera.position.copy(position);
      controls.target.copy(target);
      return;
    }
    const tween = { duration, ease: EASE.inOut };
    gsap.to(camera.position, { x: position.x, y: position.y, z: position.z, ...tween });
    gsap.to(controls.target, { x: target.x, y: target.y, z: target.z, ...tween });
  };
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const pressed = new THREE.Vector2();
  const pick = (event: PointerEvent): string | null => {
    const rect = canvas.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((event.clientY - rect.top) / rect.height) * 2);
    raycaster.setFromCamera(pointer, camera);
    const index = devices.findIndex((device) => raycaster.intersectObject(device.body).length > 0);
    return states[index]?.id ?? null;
  };
  const onMove = (event: PointerEvent) => {
    if (event.buttons !== 0) return;
    hoveredId = pick(event);
    canvas.style.cursor = hoveredId ? 'pointer' : 'grab';
  };
  const onDown = (event: PointerEvent) => {
    pressed.set(event.clientX, event.clientY);
  };
  const onUp = (event: PointerEvent) => {
    // A drag turns the view. Only a still press counts as a click.
    if (pressed.distanceTo(new THREE.Vector2(event.clientX, event.clientY)) > 6) return;
    const id = pick(event);
    if (id) options.onSelect?.(id);
  };
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);

  // Narrow screens see less width, so start further back.
  studio.onResize = () => {
    const seen = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
    const pull = Math.max(1, view.span / seen);
    homePosition.set(...view.position).sub(homeTarget).multiplyScalar(pull).add(homeTarget);
    if (focusedId === null) camera.position.copy(homePosition);
  };

  const projected = new THREE.Vector3();
  studio.onFrame = (_time, delta) => {
    controls.update();
    rain.update(delta, raining && !reducedMotion ? 1 : 0);
    wet = THREE.MathUtils.damp(wet, raining ? 1 : 0, 1.6, delta);
    plot.setWet(wet);
    devices.forEach((device, i) => {
      const { id, status } = states[i];
      const picked = id === focusedId || id === hoveredId;
      device.fieldGoal = status === 'offline' ? 0 : picked ? 0.9 : view.bubble;
      device.update(uniforms.uTime.value, delta);
    });
    arcs.forEach((arc, i) => {
      const linked = [states[i], states[(i + 1) % states.length]].every((state) => state.status !== 'offline');
      const power = arc.material.uniforms.uPower;
      power.value = THREE.MathUtils.damp(power.value, linked ? 0.35 : 0, 3, delta);
    });

    options.onFrame?.(
      devices.map((device, i) => {
        projected.copy(device.top).project(camera);
        return {
          id: states[i].id,
          x: (projected.x * 0.5 + 0.5) * host.clientWidth,
          y: (-projected.y * 0.5 + 0.5) * host.clientHeight,
          visible: projected.z < 1 && Math.abs(projected.x) < 1.05 && Math.abs(projected.y) < 1.05,
        };
      }),
    );
  };

  return {
    setProbes(next) {
      const visible = next.slice(0, view.layout.length);
      const same = visible.length === states.length && visible.every((state, i) => state.id === states[i].id);
      states = visible;
      if (!same) rebuild();
      states.forEach((state, i) => {
        devices[i].setStatus(state.status);
        // Wetter soil, bigger bubble.
        devices[i].fieldSize = 0.7 + THREE.MathUtils.clamp(state.vwc ?? 0.2, 0.05, 0.45) * 1.1;
      });
    },
    setRain(next) {
      raining = next;
    },
    focusProbe(id) {
      focusedId = id;
      const device = devices[states.findIndex((state) => state.id === id)];
      if (!device) {
        flyTo(homePosition, homeTarget);
        return;
      }
      // Aim beside the probe on wide screens, so the readings panel doesn't cover it.
      const target = device.top.clone().setY(device.top.y - 1.4);
      if (!studio.portrait) target.x += 1.1;
      flyTo(target.clone().add(new THREE.Vector3(0.6, options.view === 'section' ? 0.8 : 5.2, 8.4)), target);
    },
    dispose() {
      stopFlight();
      controls.dispose();
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp);
      studio.dispose();
    },
  };
}
