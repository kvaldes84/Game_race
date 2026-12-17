// ground-materials.js  -  put next to index.html
// Optional-map PBR material builder for three.js WebGPU (three/webgpu + three/tsl).
// Missing maps are skipped silently, so nothing breaks if a file is absent.
import * as THREE from 'three/webgpu';
import { texture, uv, mix, smoothstep, normalMap, positionGeometry, normalLocal } from 'three/tsl';

const loader = new THREE.TextureLoader();

async function tryLoad(url, { srgb = false, repeat = 1, renderer = null } = {}) {
  if (!url) return null;
  try {
    const t = await loader.loadAsync(url);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = renderer?.getMaxAnisotropy?.() ?? 8;
    return t;
  } catch (e) {
    console.warn('Optional map not loaded:', url);
    return null;
  }
}

/**
 * files: { color, normal, roughness, ao, displacement }  (all optional, paths as strings)
 * opts : { repeat: 40, displacementScale: 0.05, quality: 'high' | 'low' }
 */
export async function buildSurfaceMaterial(files, opts = {}) {
  const { repeat = 1, displacementScale = 0.05, quality = 'high' } = opts;
  const low = quality === 'low';
  const [color, normal, rough, ao, disp] = await Promise.all([
    tryLoad(files.color, { srgb: true }),
    tryLoad(files.normal),
    tryLoad(files.roughness),
    tryLoad(files.ao),
    low ? null : tryLoad(files.displacement),
  ]);
  const m = new THREE.MeshStandardNodeMaterial();
  m.map = color;
  m.normalMap = normal;
  m.roughnessMap = rough;
  m.roughness = rough ? 1 : 0.9;
  m.metalness = 0;
  if (ao) m.aoMap = ao;
  if (disp) { m.displacementMap = disp; m.displacementScale = displacementScale; m.displacementBias = -displacementScale * 0.5; }
  for (const t of [color, normal, rough, ao, disp]) if (t) t.repeat.set(repeat, repeat);
  return m;
}

/**
 * Blend two surfaces (e.g. asphalt + grass) using a greyscale mask:
 * white = grass, black = asphalt. Mask is stretched ONCE over the whole mesh (uv 0..1),
 * while the detail textures tile.
 */
export async function buildBlendedGroundMaterial(asphaltFiles, grassFiles, maskUrl, opts = {}) {
  const {
    asphaltRepeat = 40,
    grassRepeat = 60,
    maskSharpness = [0.4, 0.6],
    displacementScale = 0.12,
    quality = 'high',
  } = opts;
  const low = quality === 'low';
  const [aC, aN, aR, aD, gC, gN, gR, gD, mask] = await Promise.all([
    tryLoad(asphaltFiles.color, { srgb: true }), tryLoad(asphaltFiles.normal), tryLoad(asphaltFiles.roughness),
    low ? null : tryLoad(asphaltFiles.displacement),
    tryLoad(grassFiles.color, { srgb: true }), tryLoad(grassFiles.normal), tryLoad(grassFiles.roughness),
    low ? null : tryLoad(grassFiles.displacement),
    tryLoad(maskUrl),
  ]);
  if (!mask || !aC || !gC) {
    console.warn('Blend inputs missing; falling back to asphalt only.');
    return buildSurfaceMaterial(asphaltFiles, { repeat: asphaltRepeat, quality: opts.quality });
  }
  const baseUV = uv();
  const aUV = baseUV.mul(asphaltRepeat), gUV = baseUV.mul(grassRepeat);
  const w = smoothstep(maskSharpness[0], maskSharpness[1], texture(mask, baseUV).r); // 0 asphalt, 1 grass
  const m = new THREE.MeshStandardNodeMaterial();
  m.colorNode = mix(texture(aC, aUV), texture(gC, gUV), w);
  if (aR && gR) m.roughnessNode = mix(texture(aR, aUV).g, texture(gR, gUV).g, w);
  else m.roughness = 0.9;
  if (aN && gN) m.normalNode = normalMap(mix(texture(aN, aUV), texture(gN, gUV), w));
  if (aD && gD) {
    const blendedHeight = mix(texture(aD, aUV).r, texture(gD, gUV).r, w);
    m.positionNode = positionGeometry.add(
      normalLocal.mul(blendedHeight.sub(0.5).mul(displacementScale))
    );
  }
  m.metalness = 0;
  return m;
}
