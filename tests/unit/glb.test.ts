import { describe, expect, it } from "vitest";
import { glbWarnings, inspectGlb } from "@/lib/glb";

/** GLB mínimo: cabeçalho + bloco JSON (alinhado a 4 bytes com espaços). */
function glb(json: unknown, { version = 2, magic = "glTF", truncate = 0 } = {}) {
  let text = JSON.stringify(json);
  while (text.length % 4 !== 0) text += " ";
  const body = new TextEncoder().encode(text);
  const bytes = new Uint8Array(20 + body.length);
  const view = new DataView(bytes.buffer);
  bytes.set(new TextEncoder().encode(magic), 0);
  view.setUint32(4, version, true);
  view.setUint32(8, bytes.length, true);
  view.setUint32(12, body.length, true);
  view.setUint32(16, 0x4e4f534a, true);
  bytes.set(body, 20);
  return truncate ? bytes.subarray(0, bytes.length - truncate) : bytes;
}

const gate = {
  asset: { version: "2.0" },
  nodes: [{ name: "quadro" }, { name: "folha" }, {}],
  materials: [{ name: "acabamento" }, { name: "rodas" }],
};

describe("inspectGlb", () => {
  it("lê os nomes das peças e dos materiais", () => {
    const result = inspectGlb(glb(gate));
    expect(result).toMatchObject({
      ok: true,
      info: { nodes: ["quadro", "folha"], materials: ["acabamento", "rodas"] },
    });
  });

  it("recusa o que não é GLB, outra versão ou ficheiro cortado", () => {
    expect(inspectGlb(new TextEncoder().encode("isto não é um GLB nenhum"))).toMatchObject({
      ok: false,
      message: "O ficheiro não é um GLB.",
    });
    expect(inspectGlb(glb(gate, { magic: "xxxx" })).ok).toBe(false);
    expect(inspectGlb(glb(gate, { version: 1 }))).toMatchObject({ ok: false, message: /versão 1/ });
    expect(inspectGlb(glb(gate, { truncate: 4 }))).toMatchObject({
      ok: false,
      message: /incompleto/,
    });
  });

  it("recusa compressões que a loja não lê (Draco) e aceita Meshopt", () => {
    expect(
      inspectGlb(glb({ ...gate, extensionsRequired: ["KHR_draco_mesh_compression"] })),
    ).toMatchObject({ ok: false, message: /KHR_draco_mesh_compression/ });
    expect(inspectGlb(glb({ ...gate, extensionsRequired: ["EXT_meshopt_compression"] })).ok).toBe(
      true,
    );
  });
});

describe("glbWarnings", () => {
  it("sem avisos quando tem o acabamento e a folha", () => {
    const result = inspectGlb(glb(gate));
    expect(result.ok && glbWarnings(result.info)).toEqual([]);
  });

  it("avisa (sem recusar) quando faltam os nomes combinados", () => {
    const result = inspectGlb(glb({ nodes: [{ name: "Part1" }], materials: [{ name: "Steel" }] }));
    expect(result.ok).toBe(true);
    const warnings = result.ok ? glbWarnings(result.info) : [];
    expect(warnings).toHaveLength(2);
    expect(warnings[0]).toContain("acabamento");
  });

  it("aceita as folhas do portão de batente", () => {
    const result = inspectGlb(
      glb({
        nodes: [{ name: "folha_esquerda" }, { name: "folha_direita" }],
        materials: [{ name: "acabamento" }],
      }),
    );
    expect(result.ok && glbWarnings(result.info)).toEqual([]);
  });
});
