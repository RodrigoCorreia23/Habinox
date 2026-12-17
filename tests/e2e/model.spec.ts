import { expect, test } from "@playwright/test";
import { adminEmail, adminPassword, createCategory, createProduct, signInAdmin } from "./helpers";

/** GLB mínimo (só o bloco JSON): chega para a validação do envio. */
function glb(json: unknown): Buffer {
  let text = JSON.stringify(json);
  while (text.length % 4 !== 0) text += " ";
  const body = Buffer.from(text);
  const header = Buffer.alloc(20);
  header.write("glTF", 0, "ascii");
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(20 + body.length, 8);
  header.writeUInt32LE(body.length, 12);
  header.writeUInt32LE(0x4e4f534a, 16);
  return Buffer.concat([header, body]);
}

/**
 * Modelo 3D: o envio no passo 1 aceita um GLB, avisa quando faltam as peças
 * combinadas e recusa o que não é GLB; a pré-visualização da loja passa a ter
 * o botão «3D» (só se o browser tiver WebGL; o desenho em si não se testa).
 * Cria tudo o que precisa, por isso corre com a BD vazia do CI.
 */
test("enviar o modelo 3D de um produto", async ({ page }) => {
  test.skip(!adminEmail || !adminPassword, "SEED_ADMIN_EMAIL/SEED_ADMIN_PASSWORD não definidos");
  test.setTimeout(120_000);
  const id = Date.now().toString(36);
  const category = `Modelos e2e ${id}`;

  await signInAdmin(page);
  await createCategory(page, category);
  const productUrl = await createProduct(page, `Portão 3D e2e ${id}`, category);
  const previewPath =
    (await page
      .getByRole("link", { name: /Ver como o cliente/ })
      .first()
      .getAttribute("href")) ?? "";

  await page.goto(`${productUrl}?passo=1`);
  const upload = async (name: string, buffer: Buffer) => {
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: /(Enviar|Trocar) modelo 3D/ }).click();
    await (await chooser).setFiles({ name, mimeType: "model/gltf-binary", buffer });
  };

  // Não é GLB: recusado, nada fica guardado.
  await upload("foto.glb", Buffer.from("isto não é um modelo"));
  await expect(page.getByText("O ficheiro não é um GLB.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Enviar modelo 3D" })).toBeVisible();

  // GLB com outros nomes: guardado, com avisos.
  await upload("topsolid.glb", glb({ nodes: [{ name: "Part1" }], materials: [{ name: "Steel" }] }));
  await expect(page.getByText("Modelo 3D guardado.", { exact: true })).toBeVisible();
  await expect(page.getByText(/material chamado «acabamento»/)).toBeVisible();

  // GLB como combinado: sem avisos, e a lista de peças lida do ficheiro (um montante
  // de tubo 50 com 2 m; as medidas vêm dos limites do accessor, sem geometria).
  await upload(
    "portao.glb",
    glb({
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [
        { name: "folha", children: [1] },
        { name: "Tubo Quadrado - 50 × 1.5 <7>", mesh: 0 },
      ],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
      accessors: [{ min: [-0.025, 0, -0.025], max: [0.025, 2, 0.025] }],
      materials: [{ name: "acabamento" }],
    }),
  );
  await expect(page.getByRole("button", { name: "Trocar modelo 3D" })).toBeVisible();
  await expect(page.getByText(/material chamado «acabamento»/)).toHaveCount(0);
  const parts = page.getByRole("table", { name: "Peças do modelo 3D" });
  await expect(parts).toContainText("Tubo Quadrado - 50 × 1.5");
  await expect(parts).toContainText("2 m");
  // O ficheiro tem «acabamento»: as peças começam sem cor; marcar fica gravado.
  const paint = page.getByRole("checkbox", {
    name: "Tubo Quadrado - 50 × 1.5 (perfil) leva a cor",
  });
  await expect(paint).not.toBeChecked();
  await paint.check();
  await expect(paint).toBeChecked();
  await expect(paint).not.toHaveAttribute("aria-busy", "true");
  await page.reload();
  await expect(
    page.getByRole("checkbox", { name: "Tubo Quadrado - 50 × 1.5 (perfil) leva a cor" }),
  ).toBeChecked();

  // Na pré-visualização da loja, o botão «3D» ao lado do desenho.
  await page.goto(previewPath);
  const webgl = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  });
  const button = page.getByRole("button", { name: "3D", exact: true });
  if (webgl) await expect(button).toBeVisible();
  else await expect(button).toHaveCount(0);
  // O desenho cotado continua a ser a vista de abertura.
  await expect(page.getByRole("img", { name: /Desenho com as medidas/ })).toBeVisible();
});
