
// Freeing the GPU memory of things taken off the field for good. Most models (vehicles, planes,
// gliders, dogs, set pieces) build their own geometry and materials, so when one is removed they
// go too; anything shared between models is marked with keepShared() and left alone.
const shared = new WeakSet();

/** Mark geometries, materials or textures that several models use: disposeTree leaves them. */
export function keepShared(...things) { for (const t of things) if (t) shared.add(t); return things[0]; }

function freeMaterial(m) {
  if (!m || shared.has(m)) return;
  for (const v of Object.values(m)) if (v && v.isTexture && !shared.has(v)) v.dispose();
  m.dispose();
}

/** Take `root` out of the scene and free the geometry, materials and textures under it. */
export function disposeTree(root) {
  if (!root) return;
  root.removeFromParent();
  root.traverse((o) => {
    if (o.geometry && !shared.has(o.geometry)) o.geometry.dispose();
    if (Array.isArray(o.material)) o.material.forEach(freeMaterial); else freeMaterial(o.material);
  });
}

/** For tests: what the renderer holds on the GPU. */
export const gpuCounts = (renderer) => ({ ...renderer.info.memory, programs: renderer.info.programs?.length ?? 0 });
