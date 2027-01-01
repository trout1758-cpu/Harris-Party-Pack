// Forgotten Island — reads a .glb file: still meshes with their materials and pictures inside, which is all
// the treasures need (no animation, no skins, no compression). Baked shade (occlusionTexture) is left
// out: in these files it is nearly black, and would keep the sky's light off them.
import * as THREE from '../../../settlers/js/vendor/three.module.min.js';

const ARRAY = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const PARTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const NAMES = { POSITION: 'position', NORMAL: 'normal', TEXCOORD_0: 'uv' };

export async function loadModel(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const file = await res.arrayBuffer(), view = new DataView(file), long = view.getUint32(12, true), body = 20 + long + 8;
  const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, long)));
  const bytes = (i) => { const v = doc.bufferViews[i]; return new Uint8Array(file, body + (v.byteOffset || 0), v.byteLength); };

  // numbers, packed close together whatever gaps the file leaves
  function numbers(i) {
    const a = doc.accessors[i], v = doc.bufferViews[a.bufferView], Type = ARRAY[a.componentType], n = PARTS[a.type];
    const from = body + (v.byteOffset || 0) + (a.byteOffset || 0), step = v.byteStride || n * Type.BYTES_PER_ELEMENT;
    const out = new Uint8Array(a.count * n * Type.BYTES_PER_ELEMENT), row = n * Type.BYTES_PER_ELEMENT, src = new Uint8Array(file);
    for (let k = 0; k < a.count; k++) out.set(src.subarray(from + k * step, from + k * step + row), k * row);
    return new THREE.BufferAttribute(new Type(out.buffer), n, !!a.normalized);
  }

  const pictures = await Promise.all((doc.images || []).map((im) => createImageBitmap(new Blob([bytes(im.bufferView)], { type: im.mimeType }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })));
  const textures = new Map();
  function texture(ref, color) {
    if (!ref) return null;
    const t = doc.textures[ref.index], src = t.extensions && t.extensions.EXT_texture_webp ? t.extensions.EXT_texture_webp.source : t.source, key = `${src}${color}`;
    if (!textures.has(key)) {
      const x = new THREE.Texture(pictures[src]);
      x.flipY = false; x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = 4;
      if (color) x.colorSpace = THREE.SRGBColorSpace;
      x.needsUpdate = true;
      textures.set(key, x);
    }
    return textures.get(key);
  }
  const materials = (doc.materials || []).map((m) => {
    const p = m.pbrMetallicRoughness || {}, coat = m.extensions && m.extensions.KHR_materials_clearcoat, rough = texture(p.metallicRoughnessTexture), one = (v) => (v === undefined ? 1 : v);
    const o = new THREE[coat ? 'MeshPhysicalMaterial' : 'MeshStandardMaterial']({ map: texture(p.baseColorTexture, true), roughness: one(p.roughnessFactor), metalness: one(p.metallicFactor), roughnessMap: rough, metalnessMap: rough,
      normalMap: texture(m.normalTexture), emissiveMap: texture(m.emissiveTexture, true), side: m.doubleSided ? THREE.DoubleSide : THREE.FrontSide });
    if (p.baseColorFactor) o.color.fromArray(p.baseColorFactor);
    if (m.emissiveFactor) o.emissive.fromArray(m.emissiveFactor);
    if (coat) { o.clearcoat = coat.clearcoatFactor || 0; o.clearcoatRoughness = coat.clearcoatRoughnessFactor || 0; }
    return o;
  });

  const all = new THREE.Group(), nodes = doc.nodes.map((d) => {
    const g = new THREE.Group();
    if (d.translation) g.position.fromArray(d.translation);
    if (d.rotation) g.quaternion.fromArray(d.rotation);
    if (d.scale) g.scale.fromArray(d.scale);
    if (d.mesh !== undefined) for (const p of doc.meshes[d.mesh].primitives) {
      const geo = new THREE.BufferGeometry();
      for (const [k, i] of Object.entries(p.attributes)) if (NAMES[k]) geo.setAttribute(NAMES[k], numbers(i));
      if (p.indices !== undefined) geo.setIndex(numbers(p.indices));
      const mesh = new THREE.Mesh(geo, materials[p.material]);
      mesh.castShadow = mesh.receiveShadow = true;
      g.add(mesh);
    }
    return g;
  });
  doc.nodes.forEach((d, i) => (d.children || []).forEach((c) => nodes[i].add(nodes[c])));
  for (const i of doc.scenes[doc.scene || 0].nodes) all.add(nodes[i]);
  return all;
}
