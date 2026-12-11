import * as THREE from 'three';
import type { Uniforms } from './uniforms';

/** Arcs between probes, with a packet of light running along each one. */
export function createArc(from: THREE.Vector3, to: THREE.Vector3, uniforms: Uniforms, offset: number) {
  const middle = from.clone().add(to).multiplyScalar(0.5).add(new THREE.Vector3(0, 1.9, 0));
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: uniforms.uTime, uPower: { value: 0 }, uOffset: { value: offset } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uPower;
      uniform float uOffset;
      varying vec2 vUv;
      void main() {
        float head = fract(uTime * 0.32 + uOffset);
        float behind = fract(head - vUv.x);
        float packet = exp(-behind * 11.0);
        float dash = step(0.45, fract(vUv.x * 46.0));
        vec3 color = vec3(1.0, 0.42, 0.14) * dash * 0.4 + vec3(1.0, 0.88, 0.68) * packet * 3.0;
        gl_FragColor = vec4(color, (dash * 0.3 + packet) * uPower);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, middle, to), 90, 0.014, 6), material);
  mesh.frustumCulled = false;
  return mesh;
}
