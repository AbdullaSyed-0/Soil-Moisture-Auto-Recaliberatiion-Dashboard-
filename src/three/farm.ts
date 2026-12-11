import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { NODES } from '../data/nodes';
import { seededRandom } from './random';

/** Distance between crop rows. Rows run left to right. */
export const ROW = 0.95;

export interface PlotOptions {
  width: number;
  depth: number;
  /** How far down the block of soil goes. */
  thickness: number;
  /** Places to leave without plants: x, z and radius. */
  clearings: [number, number, number][];
  crops: boolean;
}

/** The whole plot, seen from above. */
export const FARM_PLOT: PlotOptions = { width: 13.4, depth: 9.2, thickness: 2.4, crops: true, clearings: NODES.map(({ spot }) => [...spot, 0.62]) };

/** A slice of soil seen from the front. */
export const SECTION_PLOT: PlotOptions = { width: 15.2, depth: 2.85, thickness: 3.3, crops: true, clearings: [] };
/** In the slice, the probes stand side by side just proud of the cut face. */
export const SECTION_SPOTS = NODES.map((_, i): [number, number] => [(i - (NODES.length - 1) / 2) * 2.5, SECTION_PLOT.depth / 2 + 0.2]);

/** Height of the ploughed surface. Plants sit on the ridges. */
export function plotHeight(x: number, z: number): number {
  return Math.cos((z / ROW) * Math.PI * 2) * 0.1 + Math.sin(x * 0.7 + z * 0.4) * 0.05 + Math.sin(x * 2.3 - z * 3.1) * 0.02;
}

export function paint(width: number, height: number, draw: (pen: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext('2d');
  if (pen) draw(pen);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function speckle(pen: CanvasRenderingContext2D, random: () => number, count: number, tones: string[], size: number, box: [number, number, number, number]) {
  const [left, top, width, height] = box;
  for (let i = 0; i < count; i++) {
    pen.globalAlpha = 0.2 + random() * 0.5;
    pen.fillStyle = tones[Math.floor(random() * tones.length)];
    pen.beginPath();
    pen.ellipse(left + random() * width, top + random() * height, 0.8 + random() * size, 0.8 + random() * size * 0.6, random() * 3, 0, Math.PI * 2);
    pen.fill();
  }
  pen.globalAlpha = 1;
}

const SOIL_TONES = ['#2a170c', '#5b3a22', '#79502f', '#341e11', '#8d6440'];

function topsoilTexture() {
  const random = seededRandom(71);
  return paint(1024, 1024, (pen) => {
    pen.fillStyle = '#4a2c19';
    pen.fillRect(0, 0, 1024, 1024);
    speckle(pen, random, 24000, SOIL_TONES, 3.4, [0, 0, 1024, 1024]);
  });
}

/** The cut face of the soil: dark topsoil, red-brown rootzone, pale stony subsoil. */
function layersTexture() {
  const random = seededRandom(29);
  return paint(2048, 512, (pen) => {
    const layers: [number, string, string[]][] = [
      [0, '#3a2213', ['#241309', '#573720', '#6d492c']],
      [130, '#78431f', ['#5a2f14', '#945a2f', '#a8693a']],
      [330, '#6b5038', ['#4d3826', '#8b6d4f', '#a68a69']],
    ];
    layers.forEach(([top, base, tones], i) => {
      pen.fillStyle = base;
      pen.beginPath();
      pen.moveTo(0, 512);
      for (let x = 0; x <= 2048; x += 16) pen.lineTo(x, top === 0 ? 0 : top + Math.sin(x * 0.011 + i) * 14 + Math.sin(x * 0.037) * 6);
      pen.lineTo(2048, 512);
      pen.fill();
      speckle(pen, random, 9000, tones, 3.6, [0, top + (i ? 16 : 0), 2048, (layers[i + 1]?.[0] ?? 512) - top]);
    });
    for (let i = 0; i < 70; i++) {
      pen.fillStyle = ['#b49a7c', '#8f7459', '#c9b296'][i % 3];
      pen.beginPath();
      pen.ellipse(random() * 2048, 350 + random() * 150, 5 + random() * 13, 4 + random() * 8, random() * 3, 0, Math.PI * 2);
      pen.fill();
    }
  });
}

function createSoil({ width, depth, thickness }: PlotOptions) {
  const group = new THREE.Group();
  const map = topsoilTexture();
  const surface = new THREE.PlaneGeometry(width, depth, Math.round(width * 9), Math.round(depth * 14)).rotateX(-Math.PI / 2);
  const corner = surface.getAttribute('position');
  for (let i = 0; i < corner.count; i++) corner.setY(i, plotHeight(corner.getX(i), corner.getZ(i)));
  surface.computeVertexNormals();
  const top = new THREE.Mesh(surface, new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 3, roughness: 1 }));

  // The four cut sides follow the ploughed surface along their top edge.
  const [w, d] = [width / 2, depth / 2];
  const layers = layersTexture();
  const faces: [THREE.Vector2, THREE.Vector2][] = [
    [new THREE.Vector2(-w, d), new THREE.Vector2(w, d)],
    [new THREE.Vector2(w, d), new THREE.Vector2(w, -d)],
    [new THREE.Vector2(w, -d), new THREE.Vector2(-w, -d)],
    [new THREE.Vector2(-w, -d), new THREE.Vector2(-w, d)],
  ];
  const sides = faces.map(([from, to]) => {
    const length = from.distanceTo(to);
    const side = new THREE.PlaneGeometry(length, 1, Math.round(length * 14), 1);
    const place = side.getAttribute('position');
    const uv = side.getAttribute('uv');
    const point = new THREE.Vector2();
    for (let i = 0; i < place.count; i++) {
      const along = uv.getX(i);
      point.lerpVectors(from, to, along);
      place.setXYZ(i, point.x, uv.getY(i) > 0.5 ? plotHeight(point.x, point.y) : -thickness, point.y);
      uv.setX(i, (along * length) / 14);
    }
    side.computeVertexNormals();
    return side;
  });
  layers.wrapS = THREE.RepeatWrapping;
  const cut = new THREE.Mesh(mergeGeometries(sides), new THREE.MeshStandardMaterial({ map: layers, bumpMap: layers, bumpScale: 4, roughness: 1 }));
  const base = new THREE.Mesh(new THREE.PlaneGeometry(width, depth).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 1 }));
  base.position.y = -thickness;
  top.receiveShadow = cut.receiveShadow = top.castShadow = true;
  group.add(top, cut, base);
  return group;
}

/** One young crop plant: a whorl of arching leaves. */
function plantGeometry(): THREE.BufferGeometry {
  const random = seededRandom(3);
  const position: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  const dark = new THREE.Color(0x24461c);
  const light = new THREE.Color(0x7da646);
  const tone = new THREE.Color();
  const ROWS = 6;
  for (let leaf = 0; leaf < 8; leaf++) {
    const angle = leaf * 2.4 + random() * 0.4;
    const reach = 0.28 + random() * 0.2;
    const rise = 0.4 + random() * 0.35;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const start = position.length / 3;
    for (let row = 0; row <= ROWS; row++) {
      const t = row / ROWS;
      const out = t * reach;
      const y = rise * Math.sin(t * 2.1) * 0.9;
      const half = 0.052 * Math.sin(Math.min(t * 1.25 + 0.16, 1) * Math.PI) + 0.004;
      for (const side of [-1, 0, 1]) {
        position.push(cos * out - sin * half * side, y + Math.abs(side) * 0.018, sin * out + cos * half * side);
        tone.lerpColors(dark, light, t * 0.75 + (side === 0 ? 0.2 : 0));
        color.push(tone.r, tone.g, tone.b);
      }
      if (row < ROWS) {
        const a = start + row * 3;
        index.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function createCrops({ width, depth, clearings }: PlotOptions, time: { value: number }) {
  const random = seededRandom(44);
  const spots: [number, number][] = [];
  const rows = Math.floor((depth / 2 - 0.3) / ROW);
  for (let row = -rows; row <= rows; row++) {
    for (let x = -width / 2 + 0.35; x < width / 2 - 0.25; x += 0.4) {
      const at: [number, number] = [x + (random() - 0.5) * 0.12, row * ROW + (random() - 0.5) * 0.08];
      if (clearings.every(([cx, cz, r]) => Math.hypot(at[0] - cx, at[1] - cz) > r)) spots.push(at);
    }
  }
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.65 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.vertexShader = `uniform float uTime;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      // A light breeze that crosses the field.
      transformed.x += sin(uTime * 1.1 + instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.5) * position.y * position.y * 0.12;`,
    );
  };
  const crops = new THREE.InstancedMesh(plantGeometry(), material, spots.length);
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const tint = new THREE.Color();
  spots.forEach(([x, z], i) => {
    const size = 0.85 + random() * 0.45;
    matrix.compose(new THREE.Vector3(x, plotHeight(x, z) - 0.02, z), turn.setFromAxisAngle(up, random() * 6.3), new THREE.Vector3(size, size, size));
    crops.setMatrixAt(i, matrix);
    crops.setColorAt(i, tint.setHSL(0.24 + random() * 0.05, 0.3, 0.72 + random() * 0.2));
  });
  crops.castShadow = crops.receiveShadow = true;
  crops.frustumCulled = false;
  return crops;
}

/** Thin drip-irrigation pipes, one beside each row. */
function createPipes({ width, depth }: PlotOptions) {
  const rows = Math.floor((depth / 2 - 0.3) / ROW);
  const pipes = Array.from({ length: rows * 2 + 1 }, (_, i) => {
    const z = (i - rows) * ROW + 0.2;
    const points = Array.from({ length: 24 }, (_, n) => {
      const x = (n / 23 - 0.5) * (width - 0.3);
      return new THREE.Vector3(x, plotHeight(x, z) + 0.03, z);
    });
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 60, 0.026, 6);
  });
  const mesh = new THREE.Mesh(mergeGeometries(pipes), new THREE.MeshStandardMaterial({ color: 0x16130f, roughness: 0.5 }));
  mesh.castShadow = true;
  return mesh;
}

/** A block of farmland, cut out so its soil layers show. */
export function createPlot(options: PlotOptions, time: { value: number }) {
  const group = new THREE.Group();
  const soil = createSoil(options);
  group.add(soil);
  if (options.crops) group.add(createCrops(options, time), createPipes(options));
  return {
    group,
    /** Wet soil is darker. 0 = dry, 1 = soaked. */
    setWet(amount: number) {
      for (const part of soil.children) ((part as THREE.Mesh).material as THREE.MeshStandardMaterial).color.setScalar(1 - amount * 0.45);
    },
  };
}

const LAND = { width: 60, depth: 38, scale: 50 };

/** The neighbouring fields, seen from above, with a survey grid over them. */
function landTexture(plot: PlotOptions) {
  const random = seededRandom(90);
  const { width, depth, scale } = LAND;
  return paint(width * scale, depth * scale, (pen) => {
    pen.scale(scale, scale);
    pen.translate(width / 2, depth / 2);
    pen.fillStyle = '#8a6238';
    pen.fillRect(-width / 2, -depth / 2, width, depth);
    // Tracks between the fields.
    for (let i = 0; i < 9000; i++) {
      pen.fillStyle = random() > 0.5 ? 'rgba(60, 36, 16, 0.22)' : 'rgba(214, 170, 116, 0.16)';
      pen.fillRect((random() - 0.5) * width, (random() - 0.5) * depth, 0.05 + random() * 0.3, 0.03 + random() * 0.07);
    }
    const left = plot.width / 2 + 1.1;
    const near = plot.depth / 2 + 1.1;
    const fields: { box: [number, number, number, number]; soil: string; crop: string[] | null; across: boolean }[] = [
      { box: [-30, -19, 30 - left, 19 - near + 5], soil: '#5a3a20', crop: null, across: true },
      { box: [-30, 6.2 - near + 1, 30 - left, 25], soil: '#56371f', crop: ['#7e8c3c', '#98a34c', '#69772f'], across: false },
      { box: [-left + 0.9, -19, left * 2 - 1.8, 19 - near], soil: '#46301b', crop: ['#31562b', '#42703a', '#27451f'], across: true },
      { box: [-left + 0.9, near, left * 2 - 1.8, 19 - near], soil: '#4b321d', crop: ['#31562b', '#4a7a3c', '#274a22'], across: true },
      { box: [left, -19, 30 - left, 14], soil: '#3f2c19', crop: ['#2b5230', '#386a3d', '#234527'], across: false },
      { box: [left, -3.9, 30 - left, 23], soil: '#3f2c19', crop: ['#2d5a38', '#3c7247', '#24482c'], across: true },
    ];
    for (const { box: [x, z, w, h], soil, crop, across } of fields) {
      pen.save();
      pen.beginPath();
      pen.roundRect(x, z, w, h, 0.35);
      pen.clip();
      pen.fillStyle = soil;
      pen.fillRect(x, z, w, h);
      const [length, span] = across ? [w, h] : [h, w];
      for (let row = 0.4; row < span; row += crop ? 0.82 : 0.55) {
        pen.fillStyle = 'rgba(20, 10, 4, 0.34)';
        if (across) pen.fillRect(x, z + row + 0.2, w, 0.2);
        else pen.fillRect(x + row + 0.2, z, 0.2, h);
        if (!crop) continue;
        for (let at = 0.1; at < length; at += 0.22) {
          const px = across ? x + at : x + row + (random() - 0.5) * 0.14;
          const pz = across ? z + row + (random() - 0.5) * 0.14 : z + at;
          const size = 0.17 + random() * 0.16;
          pen.fillStyle = 'rgba(10, 16, 6, 0.4)';
          pen.beginPath();
          pen.ellipse(px - 0.08, pz + 0.1, size, size * 0.8, 0, 0, 7);
          pen.fill();
          pen.fillStyle = crop[Math.floor(random() * crop.length)];
          for (let leaf = 0; leaf < 5; leaf++) {
            const angle = random() * 6.3;
            pen.beginPath();
            pen.ellipse(px + Math.cos(angle) * size * 0.5, pz + Math.sin(angle) * size * 0.5, size * 0.62, size * 0.2, angle, 0, 7);
            pen.fill();
          }
        }
      }
      pen.restore();
    }
    // Survey grid, two units to a square, numbered along the near and left edges.
    pen.strokeStyle = pen.fillStyle = '#ffedd7';
    pen.font = '600 0.42px "Hanken Grotesk", sans-serif';
    pen.textAlign = 'center';
    for (let i = -30; i <= 30; i += 2) {
      pen.globalAlpha = i % 10 === 0 ? 0.34 : 0.15;
      pen.lineWidth = i % 10 === 0 ? 0.05 : 0.03;
      pen.beginPath();
      pen.moveTo(i, -19);
      pen.lineTo(i, 19);
      pen.moveTo(-30, i);
      pen.lineTo(30, i);
      pen.stroke();
      pen.globalAlpha = 0.75;
      if (i > -10) pen.fillText(String((i + 10) * 5), i, 8.55);
    }
  });
}

/** Everything around the plot. It fades out when the camera leaves the bird's-eye view. */
export function createLand(plot: PlotOptions) {
  const material = new THREE.MeshStandardMaterial({ map: landTexture(plot), roughness: 1 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(LAND.width, LAND.depth).rotateX(-Math.PI / 2), material);
  mesh.position.y = -0.22;
  mesh.receiveShadow = true;
  return {
    mesh,
    /** 1 = lit, 0 = dark. */
    setLight(amount: number) {
      material.color.setScalar(amount);
      material.envMapIntensity = amount;
    },
  };
}
