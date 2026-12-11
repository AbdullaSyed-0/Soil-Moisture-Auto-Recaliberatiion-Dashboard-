/** Shared by every animated material, so the whole scene runs on one clock. */
export function createUniforms() {
  return { uTime: { value: 0 } };
}

export type Uniforms = ReturnType<typeof createUniforms>;
