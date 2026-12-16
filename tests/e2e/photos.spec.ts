import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { adminEmail, adminPassword, createCategory, createProduct, signInAdmin } from "./helpers";

/** Uma fotografia lisa com o tamanho mínimo do produto (960 × 1200). */
function photo(color: string) {
  return sharp({ create: { width: 960, height: 1200, channels: 3, background: color } })
    .png()
    .toBuffer();
}

/**
 * Fotografias do produto: o passo 1 acrescenta várias, recusa as pequenas e muda
 * a ordem (a primeira é a principal, a do cartão); a loja abre nas fotografias,
 * com as miniaturas e os separadores «Fotografias» e «Desenho».
 * Cria tudo o que precisa, por isso corre com a BD vazia do CI.
 */
test("fotografias do produto", async ({ page }) => {
  test.skip(!adminEmail || !adminPassword, "SEED_ADMIN_EMAIL/SEED_ADMIN_PASSWORD não definidos");
  test.setTimeout(120_000);
  const id = Date.now().toString(36);
  const category = `Fotografias e2e ${id}`;

  await signInAdmin(page);
  await createCategory(page, category);
  const productUrl = await createProduct(page, `Portão fotos e2e ${id}`, category);
  const previewPath =
    (await page
      .getByRole("link", { name: /Ver como o cliente/ })
      .first()
      .getAttribute("href")) ?? "";

  await page.goto(`${productUrl}?passo=1`);
  const input = page.locator('input[type="file"][multiple]');

  // Pequena demais: recusada no browser, nada é enviado.
  const small = await sharp({
    create: { width: 400, height: 400, channels: 3, background: "#888888" },
  })
    .png()
    .toBuffer();
  await input.setInputFiles({ name: "pequena.png", mimeType: "image/png", buffer: small });
  await expect(page.getByText(/pequena\.png: A imagem tem 400 × 400 px/)).toBeVisible();

  // Duas de uma vez.
  await input.setInputFiles([
    { name: "vermelha.png", mimeType: "image/png", buffer: await photo("#aa2222") },
    { name: "azul.png", mimeType: "image/png", buffer: await photo("#2222aa") },
  ]);
  await expect(page.getByText("2 fotografias acrescentadas.", { exact: true })).toBeVisible();
  const photos = page.getByRole("list", { name: "Fotografias, pela ordem da loja" });
  await expect(photos.getByRole("listitem")).toHaveCount(2);
  const firstSrc = await photos.locator("img").first().getAttribute("src");
  const secondSrc = await photos.locator("img").nth(1).getAttribute("src");

  // A segunda passa a principal: a ordem troca e a principal do produto também.
  await photos.getByRole("button", { name: "Passar a principal" }).click();
  await expect(page.getByText("Passou a fotografia principal.", { exact: true })).toBeVisible();
  await expect(photos.locator("img").first()).toHaveAttribute("src", secondSrc!);
  await expect(photos.locator("img").nth(1)).toHaveAttribute("src", firstSrc!);

  // Na loja (pré-visualização): abre nas fotografias, com miniaturas e o desenho ao lado.
  await page.goto(previewPath);
  const views = page.getByRole("group", { name: "Vista" });
  await expect(views.getByRole("button", { name: "Fotografias" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const thumbs = page.getByRole("group", { name: "Fotografias do produto" });
  await expect(thumbs.getByRole("button")).toHaveCount(2);
  await expect(page.getByRole("img", { name: /fotografia 1$/ })).toBeVisible();
  await thumbs.getByRole("button", { name: "Fotografia 2 de 2" }).click();
  await expect(page.getByRole("img", { name: /fotografia 2$/ })).toBeVisible();
  await views.getByRole("button", { name: "Desenho" }).click();
  await expect(page.getByRole("img", { name: /Desenho com as medidas/ })).toBeVisible();

  // Remover a principal: a outra passa a principal.
  await page.goto(`${productUrl}?passo=1`);
  await photos.getByRole("button", { name: "Remover a fotografia 1" }).click();
  await page.getByRole("button", { name: "Remover", exact: true }).click();
  await expect(page.getByText("Fotografia removida.", { exact: true })).toBeVisible();
  await expect(photos.getByRole("listitem")).toHaveCount(1);
  await expect(photos.locator("img").first()).toHaveAttribute("src", firstSrc!);
});
