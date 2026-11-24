import * as THREE from 'three';

// Board-local UVs align the plywood face grain with the long dimension.
// The four narrow faces show the veneer cross-section instead.
export function plywoodMaterials(anisotropy: number, invalidate: () => void) {
  const face = new THREE.TextureLoader().load('/materials/plywood.webp', invalidate);
  const layerCanvas = document.createElement('canvas');
  layerCanvas.width = 8;
  layerCanvas.height = 128;
  const ctx = layerCanvas.getContext('2d')!;
  ctx.fillStyle = '#e1b784';
  ctx.fillRect(0, 0, 8, 128);
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = i % 2 ? '#986c46' : '#b68c5e';
    ctx.fillRect(0, i * 18, 8, 8);
    ctx.fillStyle = '#957449';
    ctx.fillRect(0, i * 18, 8, 1.5);
  }
  const edge = new THREE.CanvasTexture(layerCanvas);
  for (const texture of [face, edge]) {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(8, anisotropy);
  }
  const veneer = new THREE.MeshStandardMaterial({ map: face, roughness: .7 });
  const ply = new THREE.MeshStandardMaterial({ map: edge, roughness: .83 });
  const chosen = veneer.clone();
  const rim = ply.clone();
  for (const material of [chosen, rim]) {
    material.color.set('#d3ff6a');
    material.emissive.set('#668c20');
    material.emissiveIntensity = .44;
  }
  const sides = (wood: THREE.Material, end: THREE.Material) => [end, end, wood, wood, end, end];
  return {
    normal: sides(veneer, ply), selected: sides(chosen, rim),
    dispose() { for (const item of [face, edge, veneer, ply, chosen, rim]) item.dispose(); },
  };
}
