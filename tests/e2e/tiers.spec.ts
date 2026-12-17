import { expect, test } from "@playwright/test";
import {
  adminEmail,
  adminPassword,
  createCategory,
  createProduct,
  createSector,
  setLimits,
  signInAdmin,
} from "./helpers";

/**
 * Escalões de mão de obra, de ponta a ponta: o Bruno cria um portão (que leva
 * largura e altura), uma linha «Fabrico» por escalões de m² (2 h até 15 m²; 5 h até
 * 30 m²; 8 h acima) a 23,50 €/h com 35 %, os limites das medidas, publica, e na loja os portões de
 * 4000 × 2550 e 6000 × 5000 dão os preços do teste unitário (63,45 € e
 * 158,63 € sem IVA). Cria tudo o que precisa (secção, categoria, produto), por
 * isso corre também com a BD vazia do CI.
 */
test("linha de mão de obra por escalões de m²: o preço muda ao atravessar o escalão", async ({
  page,
}) => {
  test.skip(!adminEmail || !adminPassword, "SEED_ADMIN_EMAIL/SEED_ADMIN_PASSWORD não definidos");
  test.setTimeout(120_000);
  const id = Date.now().toString(36);
  const sector = `Serralharia e2e ${id}`;
  const category = `Portões e2e ${id}`;
  const product = `Portão escalões e2e ${id}`;

  await signInAdmin(page);
  await createSector(page, sector);
  await createCategory(page, category);
  const productUrl = await createProduct(page, product, category);

  // Assistente pela ordem nova: sem materiais, a mão de obra (passo 3) já abre.
  await page.goto(`${productUrl}?passo=3`);
  await expect(page).toHaveURL(/passo=3$/);
  // Linha «Fabrico»: só com o teclado e os rótulos, como um leitor de ecrã a veria.
  const addBase = page.getByRole("button", { name: "Acrescentar mão de obra" });
  if (await addBase.isVisible()) await addBase.click();
  await page.getByLabel("Nome da nova linha da base").fill("Fabrico");
  await page.getByLabel("Como conta, para nova linha da base").selectOption("tiers:area");
  const tiers = page.getByRole("group", { name: "Escalões de nova linha da base" });
  await tiers.getByLabel("Até quantos m², escalão 1").fill("15");
  await tiers.getByLabel(/Quantidade.*escalão 1$/).fill("2");
  await page.getByRole("button", { name: "Acrescentar escalão" }).click();
  // Escrito a descer: erro ao vivo, nada se grava.
  await expect(tiers.getByLabel("Até quantos m², escalão 2")).toBeFocused();
  await page.keyboard.type("10");
  await page.keyboard.press("Tab");
  await expect(
    page.getByText("Os escalões têm de subir: 10 m² aparece depois de 15 m²"),
  ).toBeVisible();
  await tiers.getByLabel("Até quantos m², escalão 2").fill("30");
  await tiers.getByLabel(/Quantidade.*escalão 2$/).fill("5");
  await tiers.getByLabel(/acima do último escalão/).fill("8");
  await tiers.getByLabel(/acima do último escalão/).press("Tab");
  await expect(page.getByText(/Os escalões têm de subir/)).toHaveCount(0);
  await page.getByLabel("Margem de nova linha da base, em percentagem").fill("35");
  await page.getByLabel("Margem de nova linha da base, em percentagem").press("Tab");
  await page.getByRole("button", { name: /Mão de obra de nova linha da base/ }).click();
  await page.keyboard.type(sector);
  await page.getByRole("option", { name: new RegExp(`Mão de obra: ${sector}`) }).click();

  const saved = page.getByRole("group", { name: "Escalões de Base: Fabrico" });
  await expect(saved).toBeVisible();
  await expect(page.getByText("2 h até 15 m²; 5 h até 30 m²; 8 h acima")).toBeVisible();
  await expect(page.getByLabel("Como conta, para Base: Fabrico")).toHaveValue("tiers:area");

  // Passo 5: só os limites da largura e da altura (criadas pelo sistema no passo 1).
  await page.goto(`${productUrl}?passo=5`);
  await expect(page).toHaveURL(/passo=5$/);
  await setLimits(page, "Largura", "2000", "8000");
  await setLimits(page, "Altura", "1000", "5000");

  // Passo 6: publicar (sem imagem é só aviso).
  await page.getByRole("link", { name: /Seguinte: Rever e publicar/ }).click();
  await expect(page).toHaveURL(/passo=6$/);
  await page.getByRole("button", { name: "Publicar na loja" }).first().click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Publicar na loja" }).click();
  await expect(page.getByText(/Na loja desde/).first()).toBeVisible();

  const storeHref = await page
    .getByRole("link", { name: /Ver na loja/ })
    .first()
    .getAttribute("href");
  expect(storeHref).toBeTruthy();
  await page.goto(storeHref!);

  const net = page.getByText(/sem IVA/).first();
  const quote = async (width: string, height: string) => {
    await page.getByLabel("Largura").fill(width);
    await page.getByLabel("Altura").fill(height);
  };
  // 10,2 m² → 2 h × 23,50 € × 1,35 = 63,45 €
  await quote("4000", "2550");
  await expect(net).toContainText("63,45");
  // 30 m² → 5 h × 23,50 € × 1,35 = 158,625 → 158,63 €
  await quote("6000", "5000");
  await expect(net).toContainText("158,63");

  // «Preço desde» no cartão da categoria: medidas no mínimo (2 × 1 m = 2 m²) →
  // 63,45 € + IVA de 23 % (14,59 €) = 78,04 €.
  await page.goto(storeHref!.replace(/\/[^/]+$/, ""));
  await expect(page.getByText(/^desde 78,04\s€$/)).toBeVisible();
});
