import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { createRain } from './rain';
import { createUniforms } from './uniforms';

const LENS = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uSplit: { value: 0 },
    uGlitch: { value: 0 },
    /** Looks the page can blend in: heat camera, black and white, and fade to the page colour. */
    uThermal: { value: 0 },
    uMono: { value: 0 },
    uDim: { value: 0 },
    uVignette: { value: 0.25 },
  },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uSplit;
    uniform float uGlitch;
    uniform float uThermal;
    uniform float uMono;
    uniform float uDim;
    uniform float uVignette;
    varying vec2 vUv;
    vec3 heat(float t) {
      vec3 c = mix(vec3(0.07, 0.04, 0.24), vec3(0.42, 0.06, 0.52), smoothstep(0.0, 0.22, t));
      c = mix(c, vec3(0.90, 0.16, 0.34), smoothstep(0.16, 0.42, t));
      c = mix(c, vec3(1.0, 0.55, 0.06), smoothstep(0.36, 0.62, t));
      return mix(c, vec3(1.0, 0.96, 0.45), smoothstep(0.58, 0.92, t));
    }
    float rand(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 uv = vUv;
      vec2 fromCentre = uv - 0.5;
      float slice = step(0.965, rand(vec2(floor(uv.y * 46.0), floor(uTime * 11.0))));
      uv.x += slice * uGlitch * 0.022 * (rand(vec2(floor(uTime * 11.0), 3.0)) - 0.5);
      float edge = dot(fromCentre, fromCentre);
      vec2 shift = fromCentre * edge * (uSplit * 0.07) + vec2(slice * uGlitch * 0.004, 0.0);
      vec3 color = vec3(
        texture2D(tDiffuse, uv + shift).r,
        texture2D(tDiffuse, uv).g,
        texture2D(tDiffuse, uv - shift).b
      );
      float light = dot(color, vec3(0.30, 0.56, 0.14));
      color = mix(color, heat(clamp(light * 1.45, 0.0, 1.0)), uThermal);
      color = mix(color, vec3(light * 0.62), uMono);
      color *= 1.0 - smoothstep(0.16, 0.62, edge) * uVignette;
      color = mix(color, vec3(0.106, 0.086, 0.074), uDim);
      color += (rand(uv * 900.0 + fract(uTime)) - 0.5) * 0.018;
      gl_FragColor = vec4(color, 1.0);
    }
  `,
};

/** The dark room behind the plot, with one warm light that can move around the frame. */
function createBackdrop() {
  const uniforms = { uGlow: { value: new THREE.Vector3(0, 0, 1) }, uAspect: { value: 1.6 } };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform vec3 uGlow;
        uniform float uAspect;
        varying vec2 vUv;
        void main() {
          float d = length((vUv - uGlow.xy) * vec2(uAspect, 1.0));
          float light = exp(-d * d * 2.6) * uGlow.z;
          gl_FragColor = vec4(vec3(0.0175, 0.0128, 0.0102) + vec3(0.21, 0.066, 0.021) * light, 1.0);
        }
      `,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}

/**
 * What every 3D scene shares: lighting, backdrop, rain, glow and lens effects, resizing, and a
 * render loop that only runs while the canvas is on screen.
 */
export function createStudio(canvas: HTMLCanvasElement, reducedMotion: boolean) {
  const host = canvas.parentElement ?? canvas;
  const pixelRatio = Math.min(window.devicePixelRatio, 1.5);

  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
  renderer.setPixelRatio(pixelRatio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.5;
  pmrem.dispose();
  const key = new THREE.DirectionalLight(0xffe6c8, 2.2);
  key.position.set(-13, 18, 9);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 4;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.04;
  Object.assign(key.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 60 });
  // Fills the shadow side with a warm bounce.
  const bounce = new THREE.DirectionalLight(0xff9a52, 0.5);
  bounce.position.set(10, 2, 8);

  const uniforms = createUniforms();
  const backdrop = createBackdrop();
  const rain = createRain(uniforms);
  scene.add(backdrop.mesh, key, bounce, rain.lines);

  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 160);
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 }));
  composer.setPixelRatio(pixelRatio);
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.2, 0.6, 0.7);
  const lens = new ShaderPass(LENS);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  composer.addPass(lens);

  const studio = {
    host,
    scene,
    camera,
    uniforms,
    rain,
    lens,
    renderer,
    key,
    backdrop: backdrop.uniforms,
    bloom,
    /** True on tall, narrow screens. */
    portrait: false,
    /** Called before each render. */
    onFrame: (_time: number, _delta: number) => {},
    /** Called after the canvas changes size. */
    onResize: () => {},
    dispose() {
      renderer.setAnimationLoop(null);
      resizes.disconnect();
      visibility.disconnect();
      disposeObject(scene);
      environment.dispose();
      bloom.dispose();
      lens.dispose();
      composer.dispose();
      renderer.dispose();
    },
  };

  const resizes = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    composer.setSize(width, height);
    studio.portrait = width < height;
    camera.aspect = width / height;
    backdrop.uniforms.uAspect.value = camera.aspect;
    camera.fov = studio.portrait ? 52 : camera.aspect < 1.45 ? 40 : 34;
    camera.updateProjectionMatrix();
    studio.onResize();
  });
  resizes.observe(host);

  // Lower the resolution if this machine can't keep up, rather than dropping frames.
  let quality = pixelRatio;
  let slow = 0;
  const adapt = (delta: number) => {
    slow = delta > 1 / 48 ? slow + 1 : Math.max(slow - 1, 0);
    if (slow < 40 || quality <= 1) return;
    slow = 0;
    quality = Math.max(1, quality - 0.25);
    renderer.setPixelRatio(quality);
    composer.setPixelRatio(quality);
  };

  let time = 0;
  let last = performance.now();
  const frame = (now: number) => {
    const elapsed = (now - last) / 1000;
    const delta = Math.min(elapsed, 0.05);
    last = now;
    time += delta;
    uniforms.uTime.value = reducedMotion ? 0 : time;
    lens.uniforms.uTime.value = uniforms.uTime.value;
    studio.onFrame(time, delta);
    composer.render(delta);
    adapt(delta);
  };
  const visibility = new IntersectionObserver(([entry]) => {
    last = performance.now();
    renderer.setAnimationLoop(entry.isIntersecting ? frame : null);
  });
  visibility.observe(host);

  return studio;
}

/** Frees the GPU memory of an object and everything inside it. */
export function disposeObject(root: THREE.Object3D) {
  root.traverse((object) => {
    const item = object as Partial<THREE.Mesh>;
    item.geometry?.dispose();
    for (const material of [item.material].flat()) {
      if (!material) continue;
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose();
      material.dispose();
    }
    if (object instanceof THREE.InstancedMesh) object.dispose();
  });
}
