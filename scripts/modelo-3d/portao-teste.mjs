/**
 * Portão de correr de TESTE para o visualizador 3D, enquanto não chega o GLB do
 * TopSolid. Segue as regras combinadas com o Bruno: peças separadas, a folha que
 * corre chama-se «folha», as partes que levam a cor do cliente usam o material
 * «acabamento». Não é um produto: carrega-se pelo backoffice (Modelo 3D).
 *
 *   node scripts/modelo-3d/portao-teste.mjs [saída.glb]
 */
import { writeFile } from "node:fs/promises";
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";

// O exportador usa o FileReader do browser para o binário.
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((buffer) => {
      this.result = buffer;
      this.onloadend?.();
    });
  }
  readAsDataURL(blob) {
    blob.arrayBuffer().then((buffer) => {
      this.result = `data:${blob.type};base64,${Buffer.from(buffer).toString("base64")}`;
      this.onloadend?.();
    });
  }
};

const out = process.argv[2] ?? "portao-teste.glb";
const finish = new THREE.MeshStandardMaterial({
  name: "acabamento",
  color: 0x383e42,
  metalness: 0.3,
  roughness: 0.5,
});
const rail = new THREE.MeshStandardMaterial({
  name: "calha",
  color: 0x6b6b6b,
  metalness: 0.9,
  roughness: 0.3,
});
const wheels = new THREE.MeshStandardMaterial({
  name: "rodas",
  color: 0x222222,
  metalness: 0.5,
  roughness: 0.6,
});

const box = (name, w, h, d, x, y, z, material) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.name = name;
  mesh.position.set(x, y, z);
  return mesh;
};

// Medidas de referência: 4 m × 1,6 m (as medidas reais só contam para o preço).
const W = 4,
  H = 1.6,
  T = 0.06,
  gap = 0.12;
const scene = new THREE.Scene();
const gate = new THREE.Group();
gate.name = "portao";

const leaf = new THREE.Group();
leaf.name = "folha";
leaf.add(box("quadro_baixo", W, T, T, 0, T / 2 + 0.06, 0, finish));
leaf.add(box("quadro_cima", W, T, T, 0, H - T / 2, 0, finish));
leaf.add(box("quadro_esq", T, H, T, -W / 2 + T / 2, H / 2 + 0.03, 0, finish));
leaf.add(box("quadro_dir", T, H, T, W / 2 - T / 2, H / 2 + 0.03, 0, finish));
const bars = Math.floor((W - 2 * T) / gap);
for (let i = 1; i < bars; i++) {
  leaf.add(
    box(`barra_${i}`, 0.025, H - 2 * T, 0.025, -W / 2 + T + i * gap, H / 2 + 0.03, 0, finish),
  );
}
for (const x of [-W / 2 + 0.4, W / 2 - 0.4]) {
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 24), wheels);
  wheel.name = "roda";
  wheel.rotation.x = Math.PI / 2;
  wheel.position.set(x, 0.05, 0);
  leaf.add(wheel);
}
gate.add(leaf);
gate.add(box("calha", W * 1.9, 0.02, 0.08, W * 0.45, 0.01, 0, rail));
gate.add(box("pilar", 0.2, H + 0.2, 0.2, -W / 2 - 0.15, (H + 0.2) / 2, 0, rail));
scene.add(gate);

const glb = await new GLTFExporter().parseAsync(scene, { binary: true });
await writeFile(out, Buffer.from(glb));
console.log(`${out}: ${(glb.byteLength / 1024).toFixed(0)} KB`);
