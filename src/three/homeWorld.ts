import * as THREE from 'three';
import { FAULTY_NODE, NODES } from '../data/nodes';
import { Device } from './device';
import { createLand, createPlot, FARM_PLOT, plotHeight, SECTION_PLOT, SECTION_SPOTS } from './farm';
import { createStudio } from './studio';

interface Shot {
  target: [number, number, number];
  /** Camera distance, angle from straight above, angle around the plot, and tilt of the frame. */
  distance: number;
  polar: number;
  around: number;
  roll: number;
  /** Moves the subject sideways, as a fraction of the screen width. */
  shift: number;
  /** How far the picture fades into the page colour. */
  dim: number;
  /** Where the warm light sits on screen (0-1, from bottom left) and how strong it is. */
  glow: [number, number, number];
}

/** One per `data-shot` section on the Home page, in the same order. */
const SHOTS: Shot[] = [
  /* hero      */ { target: [0, 0, 0], distance: 33, polar: 0.002, around: 0, roll: 0, shift: -0.04, dim: 0, glow: [0, 0, 0] },
  /* intro     */ { target: [0, -0.6, 0], distance: 30, polar: 0.95, around: 0.7, roll: -0.3, shift: 0, dim: 0, glow: [0, 0, 0.5] },
  /* consensus */ { target: [0, 0.3, 0], distance: 29, polar: 1.15, around: 0.1, roll: 0, shift: 0, dim: 0, glow: [0, 0, 0.9] },
  /* drifting  */ { target: [1.2, 0.6, 0.6], distance: 19, polar: 1.2, around: -0.6, roll: 0.1, shift: 0, dim: 0, glow: [0, 0, 0.9] },
  /* thermal   */ { target: [2.3, 0.2, 1.9], distance: 11, polar: 1.2, around: -0.3, roll: 0, shift: 0.14, dim: 0, glow: [0.66, 0.5, 0.2] },
  /* rings     */ { target: [0, 0, 0], distance: 30, polar: 1.1, around: 0.3, roll: 0, shift: 0, dim: 0.82, glow: [0, 0, 1] },
  /* locked    */ { target: [2.3, 0.9, 1.9], distance: 8.2, polar: 1.3, around: 0.12, roll: 0, shift: 0, dim: 0, glow: [0, 0, 0] },
  /* below     */ { target: [0, -0.9, 0], distance: 17, polar: 1.5, around: 0.14, roll: 0, shift: 0, dim: 0.2, glow: [0.5, 0.2, 0.35] },
  /* steps     */ { target: [0, -0.4, 0], distance: 27, polar: 1.1, around: 1.2, roll: 0.08, shift: 0, dim: 0, glow: [0.5, 1, 0.7] },
  /* payload   */ { target: [0, -0.6, 0], distance: 27, polar: 1.15, around: 2.6, roll: 0, shift: -0.3, dim: 0.3, glow: [0.5, 1, 0.25] },
  /* footer    */ { target: [0, -0.4, 0], distance: 25, polar: 1.15, around: 3.3, roll: 0, shift: -0.24, dim: 0, glow: [0.2, 0.3, 0.5] },
];
const LAST = SHOTS.length - 1;
const HERO = 0;
const DRIFTING = 3;
const THERMAL = 4;
const LOCKED = 6;
const BELOW = 7;
const STEPS = 8;
const FAULTY = NODES.findIndex(({ id }) => id === FAULTY_NODE);

export interface HomeWorld {
  /** `shot` runs 0 to the last shot. `hold` is the progress through the current section, 0-1. */
  setProgress(shot: number, hold: number): void;
  dispose(): void;
}

export function createHomeWorld(canvas: HTMLCanvasElement, { reducedMotion }: { reducedMotion: boolean }): HomeWorld {
  const studio = createStudio(canvas, reducedMotion);
  const { backdrop, bloom, camera, host, lens, rain, renderer, scene, uniforms } = studio;

  const farm = createPlot(FARM_PLOT, uniforms.uTime);
  const section = createPlot(SECTION_PLOT, uniforms.uTime);
  const land = createLand(FARM_PLOT);
  const probes = NODES.map(() => new Device(0, 0, 0, 0, 1.15));
  scene.add(farm.group, section.group, land.mesh, ...probes.map((probe) => probe.group));
  /** Moves the probes between the whole plot and the cut-open slice. */
  const placeProbes = (inSection: boolean) => {
    probes.forEach(({ group }, i) => {
      const [x, z] = inSection ? SECTION_SPOTS[i] : NODES[i].spot;
      group.position.set(x, plotHeight(x, inSection ? SECTION_PLOT.depth / 2 : z) - 0.05, z);
      group.rotation.y = inSection ? 0 : -x * 0.1;
    });
    section.group.visible = inSection;
    farm.group.visible = !inSection;
  };
  placeProbes(false);

  let goal = 0;
  let now = 0;
  let holdGoal = 0;
  let hold = 0;
  const pointer = new THREE.Vector2();
  const drift = new THREE.Vector2();
  const onPointer = (event: PointerEvent) => {
    pointer.set((event.clientX / window.innerWidth) * 2 - 1, 1 - (event.clientY / window.innerHeight) * 2);
  };
  window.addEventListener('pointermove', onPointer, { passive: true });

  const target = new THREE.Vector3();
  const other = new THREE.Vector3();
  const offset = new THREE.Vector3();
  studio.onFrame = (_time, delta) => {
    const before = now;
    now = reducedMotion ? goal : THREE.MathUtils.damp(now, goal, 4.5, delta);
    hold = reducedMotion ? holdGoal : THREE.MathUtils.damp(hold, holdGoal, 4.5, delta);
    const index = Math.min(Math.floor(now), LAST - 1);
    const t = THREE.MathUtils.smootherstep(now - index, 0, 1);
    const a = SHOTS[index];
    const b = SHOTS[index + 1];
    const mix = (pick: (shot: Shot) => number) => THREE.MathUtils.lerp(pick(a), pick(b), t);
    const near = (shot: number) => THREE.MathUtils.clamp(1 - Math.abs(now - shot), 0, 1);
    const inHero = near(HERO);

    // Camera: orbit between shots, plus a little movement with the pointer.
    if (!reducedMotion) drift.lerp(pointer, 1 - Math.exp(-delta * 2.5));
    const polar = THREE.MathUtils.clamp(mix((shot) => shot.polar) - drift.y * 0.035 * (1 - inHero), 0.002, 1.56);
    const turning = near(STEPS) * hold * 2.2 + near(2) * hold * 0.9 + near(1) * (hold - 0.5) * 0.5;
    const around = mix((shot) => shot.around) + turning + drift.x * 0.06 * (1 - inHero);
    // Tall screens need the camera further back to keep the plot in frame.
    const distance = mix((shot) => shot.distance) * (studio.portrait ? THREE.MathUtils.lerp(1.42, 1.12, inHero) : 1) * (1 - inHero * hold * 0.12);
    target.fromArray(a.target).lerp(other.fromArray(b.target), t);
    // On tall screens the heat view's text sits on top, so the probe moves below it.
    if (studio.portrait) target.y += near(THERMAL) * 2.4;
    camera.position.copy(target).add(offset.setFromSphericalCoords(distance, polar, around));
    camera.up.set(0, 1, 0);
    camera.lookAt(target);
    camera.rotateZ(mix((shot) => shot.roll));
    camera.position.x += drift.x * 0.5 * inHero;
    camera.position.z -= drift.y * 0.4 * inHero;
    const { clientWidth: width, clientHeight: height } = host;
    const shift = mix((shot) => shot.shift) * (studio.portrait ? 0.4 : 1);
    camera.setViewOffset(width, height, -shift * width, 0, width, height);
    camera.updateMatrixWorld();

    // The neighbouring fields belong to the bird's-eye view.
    const below = Math.abs(now - BELOW) < 0.5;
    if (below !== section.group.visible) placeProbes(below);
    const landLight = 1 - THREE.MathUtils.smoothstep(now, 0.12, 0.62);
    land.mesh.visible = landLight > 0.005;
    land.setLight(landLight * 0.75);

    backdrop.uGlow.value.set(mix((shot) => shot.glow[0]), mix((shot) => shot.glow[1]), mix((shot) => shot.glow[2]));

    // Dip to the page colour while the plot is swapped for the cut-open slice.
    const dip = Math.max(0, 1 - Math.abs(Math.abs(now - BELOW) - 0.5) * 5);
    lens.uniforms.uDim.value = Math.max(mix((shot) => shot.dim), dip, inHero * hold * 0.35, studio.portrait ? near(STEPS) * 0.6 : 0);
    lens.uniforms.uThermal.value = THREE.MathUtils.smoothstep(near(THERMAL), 0.35, 0.75);
    lens.uniforms.uMono.value = THREE.MathUtils.smoothstep(near(LOCKED), 0.2, 0.6);
    lens.uniforms.uVignette.value = THREE.MathUtils.lerp(0.25, 0.75, inHero);
    // The bird's-eye view is kept darker, so the cream text stands out.
    renderer.toneMappingExposure = THREE.MathUtils.lerp(1.25, 0.72, inHero);
    bloom.strength = THREE.MathUtils.lerp(0.2, 0.08, inHero);

    rain.update(delta, near(LOCKED) > 0.6 && !reducedMotion ? 1 : 0);

    probes[FAULTY].setStatus(near(DRIFTING) > 0.5 || near(THERMAL) > 0.5 ? 'drifting' : 'calibrated');
    probes.forEach((probe, i) => {
      probe.fieldGoal = Math.max(near(BELOW) * 0.8, i === FAULTY ? near(THERMAL) : 0);
      probe.update(uniforms.uTime.value, delta);
    });

    const speed = Math.min(Math.abs(now - before) / Math.max(delta, 0.001), 2);
    lens.uniforms.uSplit.value = THREE.MathUtils.damp(lens.uniforms.uSplit.value, speed * 0.5, 5, delta);
  };

  return {
    setProgress(shot, inSection) {
      goal = THREE.MathUtils.clamp(shot, 0, LAST);
      holdGoal = inSection;
    },
    dispose() {
      window.removeEventListener('pointermove', onPointer);
      studio.dispose();
    },
  };
}
