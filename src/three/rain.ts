import * as THREE from 'three';
import { seededRandom } from './random';
import type { Uniforms } from './uniforms';

export interface Rain {
  lines: THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial>;
  update(delta: number, goal: number): void;
}

/** Half the width of the shower. */
const SPREAD = 7.5;

/** Falling streaks that fade in and out with the weather. */
export function createRain(uniforms: Uniforms): Rain {
  const count = 900;
  const random = seededRandom(5);
  const positions = new Float32Array(count * 6);
  const ends = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const drop = [(random() * 2 - 1) * SPREAD, random(), (random() * 2 - 1) * SPREAD];
    positions.set(drop, i * 6);
    positions.set(drop, i * 6 + 3);
    ends[i * 2 + 1] = 1;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aEnd', new THREE.BufferAttribute(ends, 1));

  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: uniforms.uTime, uAmount: { value: 0 } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute float aEnd;
      uniform float uTime;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.y = mix(12.0, 0.2, fract(position.y + uTime * 0.9)) + aEnd * 0.7;
        vAlpha = 1.0 - aEnd;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uAmount;
      varying float vAlpha;
      void main() {
        gl_FragColor = vec4(vec3(0.30, 0.62, 0.78), vAlpha * 0.6 * uAmount);
        #include <colorspace_fragment>
      }
    `,
  });
  const lines = new THREE.LineSegments(geometry, material);
  lines.frustumCulled = false;
  lines.visible = false;

  return {
    lines,
    update(delta, goal) {
      const amount = material.uniforms.uAmount;
      amount.value = THREE.MathUtils.damp(amount.value, goal, 3, delta);
      lines.visible = amount.value > 0.01;
    },
  };
}
