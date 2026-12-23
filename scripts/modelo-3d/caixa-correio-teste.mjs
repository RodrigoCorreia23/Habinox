/**
 * Caixa de correio de parede de TESTE para o visualizador 3D, enquanto não chega o
 * GLB do TopSolid (é o modelo do guião docs/exemplo-caixa-correio.md). Peças
 * separadas, como sai do TopSolid: corpo em chapa de inox, porta com a ranhura e a
 * aba, fechadura. Não é um produto: carrega-se pelo backoffice (Modelo 3D).
 *
 *   node scripts/modelo-3d/caixa-correio-teste.mjs [saída.glb]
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

const out = process.argv[2] ?? "caixa-correio-teste.glb";
const inox = new THREE.MeshStandardMaterial({
  name: "inox",
  color: 0xc8c8c6,
  metalness: 0.85,
  roughness: 0.35,
});
const dark = new THREE.MeshStandardMaterial({
  name: "fechadura",
  color: 0x2a2a2a,
  metalness: 0.6,
  roughness: 0.4,
});

const box = (name, w, h, d, x, y, z, material = inox) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.name = name;
  mesh.position.set(x, y, z);
  return mesh;
};

// Medidas de referência em metros: 300 × 400 mm, 120 mm de fundo, chapa de 1,5 mm
// (desenhada a 3 mm para se ver). As medidas reais só contam para o preço.
const W = 0.3,
  H = 0.4,
  D = 0.12,
  t = 0.003;
const slotY = H - 0.085; // centro da ranhura
const slotH = 0.025;

const scene = new THREE.Scene();
const mailbox = new THREE.Group();
mailbox.name = "caixa_correio";

// Corpo: costas, lados, topo (um pouco saliente, a pingadeira) e fundo.
mailbox.add(box("costas", W, H, t, 0, H / 2, -D / 2 + t / 2));
mailbox.add(box("lado_esq", t, H, D, -W / 2 + t / 2, H / 2, 0));
mailbox.add(box("lado_dir", t, H, D, W / 2 - t / 2, H / 2, 0));
mailbox.add(box("topo", W + 0.016, t, D + 0.016, 0, H + t / 2, 0.008));
mailbox.add(box("fundo", W, t, D, 0, t / 2, 0));

// Frente: faixa por cima da ranhura e a porta por baixo, com a ranhura entre elas.
const topStrip = H - (slotY + slotH / 2);
mailbox.add(box("frente_cima", W, topStrip, t, 0, H - topStrip / 2, D / 2 - t / 2));
const door = new THREE.Group();
door.name = "porta";
const doorH = slotY - slotH / 2;
door.add(box("porta_chapa", W, doorH, t, 0, doorH / 2, D / 2 - t / 2));
// Aba inclinada por dentro da ranhura, a tapar a chuva (escura: vê-se a abertura).
const flap = box("aba_ranhura", W - 0.04, 0.035, t, 0, slotY, D / 2 - 0.014, dark);
flap.rotation.x = -0.5;
door.add(flap);
// Interior escuro por trás da ranhura: sem ele, vê-se a parede de trás iluminada.
mailbox.add(box("interior", W - 2 * t, 0.06, t, 0, slotY, D / 2 - 0.03, dark));
// Fechadura: cilindro com o miolo.
const lock = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.012, 32), dark);
lock.name = "fechadura";
lock.rotation.x = Math.PI / 2;
lock.position.set(W / 2 - 0.04, doorH - 0.05, D / 2 + 0.004);
door.add(lock);
// Placa do número, saliente na porta.
door.add(box("placa_numero", 0.09, 0.03, 0.002, 0, doorH - 0.07, D / 2 + 0.001));
mailbox.add(door);

scene.add(mailbox);

const glb = await new GLTFExporter().parseAsync(scene, { binary: true });
await writeFile(out, Buffer.from(glb));
console.log(`${out}: ${(glb.byteLength / 1024).toFixed(0)} KB`);
