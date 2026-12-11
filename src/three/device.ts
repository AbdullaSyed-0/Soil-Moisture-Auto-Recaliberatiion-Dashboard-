import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { ProbeStatus } from './types';

/** Same meanings as the CSS colours in site.css. */
export const STATUS_COLOR: Record<ProbeStatus, number> = {
  calibrated: 0x45ba82,
  drifting: 0xf5b838,
  review: 0xf05b5b,
  offline: 0x7d8b97,
};

/** Draws the sensor's circuit board: copper tracks, pads and a few components. */
function boardTexture(glow: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 1024;
  const pen = canvas.getContext('2d');
  if (pen) {
    pen.fillStyle = glow ? '#000' : '#0c1f18';
    pen.fillRect(0, 0, 256, 1024);
    pen.lineWidth = glow ? 4 : 7;
    pen.strokeStyle = glow ? '#fff' : '#b98548';
    // Interlocking fingers, the part that senses moisture.
    for (let i = 0; i < 17; i++) {
      const y = 320 + i * 36;
      pen.beginPath();
      pen.moveTo(i % 2 ? 44 : 78, y);
      pen.lineTo(i % 2 ? 178 : 212, y);
      pen.stroke();
    }
    for (const x of [44, 212]) {
      pen.beginPath();
      pen.moveTo(x, 130);
      pen.lineTo(x, 900);
      pen.stroke();
    }
    for (let i = 0; i < 6; i++) {
      const x = 68 + i * 24;
      pen.beginPath();
      pen.moveTo(x, 0);
      pen.lineTo(x, 70 + (i % 3) * 22);
      pen.lineTo(i < 3 ? 44 : 212, 160 + i * 14);
      pen.stroke();
    }
    if (!glow) {
      pen.fillStyle = '#16181a';
      pen.fillRect(86, 170, 84, 84);
      pen.fillStyle = '#c9ccd0';
      for (let i = 0; i < 7; i++) {
        pen.fillRect(76, 176 + i * 11, 10, 5);
        pen.fillRect(170, 176 + i * 11, 10, 5);
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = glow ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

const FIELD_VERTEX = /* glsl */ `
  varying vec3 vN;
  varying vec3 vView;
  varying vec3 vLocal;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix) * normal);
    vView = normalize(cameraPosition - world.xyz);
    vLocal = position;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

/** The bubble of soil a probe can feel. */
const FIELD_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uPower;
  varying vec3 vN;
  varying vec3 vView;
  varying vec3 vLocal;
  void main() {
    float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vView))), 2.6);
    float bands = smoothstep(0.82, 1.0, sin(vLocal.y * 19.0 - uTime * 2.2));
    gl_FragColor = vec4(uColor, (rim * 0.42 + bands * rim * 0.75) * uPower);
  }
`;

export class Device {
  readonly group = new THREE.Group();
  /** Where an on-screen callout should point. */
  readonly anchor = new THREE.Vector3();
  /** Just above the antenna, for labels. */
  readonly top = new THREE.Vector3();
  /** Invisible shape that catches clicks. */
  readonly body: THREE.Mesh;
  private readonly target = new THREE.Color();
  private readonly color = new THREE.Color();
  private readonly glowing: THREE.MeshStandardMaterial[] = [];
  private readonly field: THREE.ShaderMaterial;
  private readonly light: THREE.PointLight;
  private status: ProbeStatus | null = null;
  private power = 0;
  /** 0-1: how strongly the sensing bubble shows. */
  fieldGoal = 0;
  /** Size of the bubble, 1 = normal. */
  fieldSize = 1;
  private readonly bubble: THREE.Mesh;

  constructor(x: number, y: number, z: number, turn: number, scale = 1) {
    const graphite = new THREE.MeshPhysicalMaterial({ color: 0x1b2120, roughness: 0.42, metalness: 0.25, clearcoat: 0.7, clearcoatRoughness: 0.28 });
    const steel = new THREE.MeshStandardMaterial({ color: 0xaab4b0, roughness: 0.24, metalness: 1 });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x0c0f0e, roughness: 0.85 });
    const ringLight = new THREE.MeshStandardMaterial({ color: 0x050505, emissive: 0xffffff, emissiveIntensity: 2.4 });
    const board = new THREE.MeshStandardMaterial({
      map: boardTexture(false),
      emissiveMap: boardTexture(true),
      emissive: 0xffffff,
      emissiveIntensity: 0.5,
      roughness: 0.38,
      metalness: 0.35,
    });
    this.glowing.push(ringLight, board);

    const add = (geometry: THREE.BufferGeometry, material: THREE.Material, y: number) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.y = y;
      this.group.add(mesh);
      return mesh;
    };
    const profile = (points: [number, number][]) =>
      new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 64);

    // Housing: stepped body, light ring, domed lid with a machined cap.
    add(profile([[0, 0], [0.25, 0], [0.3, 0.03], [0.32, 0.08], [0.32, 0.5], [0.3, 0.53], [0.285, 0.535]]), graphite, 0.42);
    add(new THREE.CylinderGeometry(0.294, 0.294, 0.045, 64), ringLight, 0.975);
    add(profile([[0.285, 0], [0.315, 0.005], [0.32, 0.03], [0.31, 0.12], [0.26, 0.17], [0.16, 0.195], [0, 0.2]]), graphite, 1.0);
    add(new THREE.CylinderGeometry(0.1, 0.11, 0.03, 48), steel, 1.2);
    for (let i = 0; i < 5; i++) add(new THREE.TorusGeometry(0.321, 0.006, 8, 64), rubber, 0.56 + i * 0.05).rotation.x = Math.PI / 2;
    for (let i = 0; i < 4; i++) {
      const screw = add(new THREE.CylinderGeometry(0.018, 0.018, 0.02, 16), steel, 1.185);
      screw.position.x = Math.cos((i / 4) * Math.PI * 2 + 0.6) * 0.2;
      screw.position.z = Math.sin((i / 4) * Math.PI * 2 + 0.6) * 0.2;
    }
    const antenna = add(new THREE.CylinderGeometry(0.016, 0.022, 0.62, 16), rubber, 1.5);
    antenna.position.x = -0.17;
    const antennaTip = add(new THREE.SphereGeometry(0.026, 16, 12), ringLight, 1.82);
    antennaTip.position.x = -0.17;

    // Collar and stem into the ground, then the sensing blade.
    add(profile([[0.12, 0], [0.16, 0.03], [0.2, 0.2], [0.25, 0.24]]), rubber, 0.19);
    add(new THREE.CylinderGeometry(0.085, 0.085, 0.62, 32), steel, -0.08);
    add(new RoundedBoxGeometry(0.36, 0.2, 0.13, 4, 0.03), graphite, -0.4);
    const outline = new THREE.Shape();
    outline.moveTo(-0.15, 0);
    outline.lineTo(0.15, 0);
    outline.lineTo(0.15, -1.5);
    outline.lineTo(0, -1.76);
    outline.lineTo(-0.15, -1.5);
    const blade = new THREE.ExtrudeGeometry(outline, { depth: 0.026, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.006, bevelSegments: 2 });
    const uv = blade.getAttribute('uv');
    const corner = blade.getAttribute('position');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (corner.getX(i) + 0.15) / 0.3, 1 + corner.getY(i) / 1.76);
    add(blade, board, -0.46).position.z = -0.013;

    this.field = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: this.color }, uTime: { value: 0 }, uPower: { value: 0 } },
      vertexShader: FIELD_VERTEX,
      fragmentShader: FIELD_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.bubble = add(new THREE.SphereGeometry(1, 48, 32), this.field, -1.3);

    this.body = add(new THREE.CylinderGeometry(0.5, 0.5, 2, 8), new THREE.MeshBasicMaterial({ visible: false }), 1);

    this.light = new THREE.PointLight(0xffffff, 2.2, 4, 1.6);
    this.light.position.set(0.1, 1.25, 0.5);
    this.group.add(this.light);

    this.group.scale.setScalar(scale);
    this.group.position.set(x, y - 0.05, z);
    this.group.rotation.set(0.03, turn, -0.035);
    this.group.updateMatrixWorld(true);
    this.anchor.set(0.3, 0.95, 0).applyMatrix4(this.group.matrixWorld);
    this.top.set(0, 2, 0).applyMatrix4(this.group.matrixWorld);
    this.group.traverse((item) => {
      const mesh = item as THREE.Mesh;
      if (mesh.isMesh && mesh.material instanceof THREE.MeshStandardMaterial) mesh.castShadow = true;
    });
    this.setStatus('calibrated');
    this.color.copy(this.target);
  }

  setStatus(status: ProbeStatus) {
    if (status === this.status) return;
    this.status = status;
    this.target.setHex(STATUS_COLOR[status]);
  }

  update(time: number, delta: number) {
    this.color.lerp(this.target, 1 - Math.exp(-delta * 5));
    this.power = THREE.MathUtils.damp(this.power, this.fieldGoal, 3, delta);
    const size = THREE.MathUtils.damp(this.bubble.scale.x / 0.95, this.fieldSize, 3, delta);
    this.bubble.scale.set(0.95 * size, 1.25 * size, 0.95 * size);
    const worried = this.status === 'drifting' || this.status === 'review';
    const beat = worried ? 0.55 + 0.45 * Math.sin(time * 7) : 0.85 + 0.15 * Math.sin(time * 1.6);
    for (const material of this.glowing) material.emissive.copy(this.color);
    this.glowing[0].emissiveIntensity = 2.2 * beat + 0.6;
    this.glowing[1].emissiveIntensity = 0.35 + this.power * 0.9 * beat;
    this.light.color.copy(this.color);
    this.light.intensity = 1.2 + beat * 1.6;
    this.field.uniforms.uTime.value = time;
    this.field.uniforms.uPower.value = this.power * beat;
  }
}
