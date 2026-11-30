import { expect, type Page, test } from "@playwright/test";
import {
  addAreaMaterialLine,
  addLabourLine,
  adminEmail,
  adminPassword,
  createCategory,
  createProduct,
  createSector,
  setLimits,
  signInAdmin,
  syncErp,
} from "./helpers";

/**
 * Catálogo pela ordem de trabalho do Bruno: a opção «Cor» na biblioteca já com o
 * preço de cada valor (RAL 9016: até 15 m² 80 €, acima 120 €, 50 € sem medidas,
 * margem 35 %; RAL 7016 sem custo extra); um portão com largura e altura (chapa
 * do Odoo fake por m², 18,50 €/m² com 35 %; mão de obra por escalões de m², 2 h
 * até 15 m² e 4 h acima, a 23,50 €/h com 35 %; a Cor; os limites) e uma caixa de
 * correio sem medidas (só mão de obra, 2 h uma vez). Em «Ver como o cliente»,
 * mudar as medidas muda o escalão da cor e da mão de obra; na caixa, a cor usa o
 * valor fixo. Corre com a BD do CI: os artigos vêm de «Sincronizar agora».
 */
test.describe.configure({ mode: "serial" });

const id = Date.now().toString(36);
const colourName = `Cor e2e ${id}`;
const sector = `Serralharia cat e2e ${id}`;
const category = `Catálogo e2e ${id}`;

async function attachColour(page: Page) {
  await page.getByRole("button", { name: "Opção da biblioteca" }).click();
  await page.keyboard.type(colourName);
  await page.getByRole("option", { name: new RegExp(colourName) }).click();
  await page.getByRole("button", { name: "Juntar ao produto" }).click();
  await expect(page.getByRole("article", { name: `Opção ${colourName}` })).toBeVisible();
}

test("opção, portão com medidas e «Ver como o cliente» a mudar de escalão", async ({ page }) => {
  test.skip(!adminEmail || !adminPassword, "SEED_ADMIN_EMAIL/SEED_ADMIN_PASSWORD não definidos");
  test.setTimeout(180_000);
  await signInAdmin(page);
  await syncErp(page);
  await createSector(page, sector);
  await createCategory(page, category);

  // 1. A opção na biblioteca, com o preço de cada valor.
  await page.goto("/admin/opcoes/nova");
  await page.getByLabel("Nome que o cliente vê").fill(colourName);
  await page.getByRole("radio", { name: /Escolha/ }).check();
  await page.getByRole("button", { name: "Criar opção" }).click();
  await expect(page).toHaveURL(/\/admin\/opcoes\/[0-9a-f-]{36}$/);
  await page.getByLabel("Margem (%)").fill("35");
  await page.getByRole("button", { name: "Guardar alterações" }).click();
  await expect(page.getByText("Guardado.").first()).toBeVisible();
  await page.getByLabel("Novo valor").fill("RAL 9016");
  await page.getByRole("button", { name: "Acrescentar", exact: true }).click();
  await page
    .getByRole("group", { name: "Preço" })
    .getByRole("radio", { name: /Preço próprio/ })
    .check();
  const tiers = page.getByRole("group", { name: "Escalões de RAL 9016" });
  await tiers.getByLabel("Até quantos m², escalão 1").fill("15");
  await tiers.getByLabel("Custo em €, escalão 1").fill("80");
  await tiers.getByLabel("Custo em € acima do último escalão").fill("120");
  await page.getByLabel("Produto sem medidas").fill("50");
  await page.getByLabel("Produto sem medidas").press("Tab");
  await page.getByRole("button", { name: "Guardar valor" }).click();
  await expect(page.getByText("«RAL 9016» guardado.", { exact: true })).toBeVisible();
  await page.getByLabel("Novo valor").fill("RAL 7016");
  await page.getByRole("button", { name: "Acrescentar", exact: true }).click();
  await expect(page.getByText("«RAL 7016» acrescentado.", { exact: true })).toBeVisible();

  // 2. O portão: passo 1 com largura e altura; passo 2, a chapa por m².
  const productUrl = await createProduct(page, `Portão catálogo e2e ${id}`, category);
  await page.goto(`${productUrl}?passo=2`);
  await expect(page).toHaveURL(/passo=2$/);
  await addAreaMaterialLine(page, { label: "Chapa", article: "Chapa ferro 2 mm", factor: "1" });

  // Passo 3: mão de obra por escalões de m² (2 h até 15 m², 4 h acima).
  await page.goto(`${productUrl}?passo=3`);
  await expect(page).toHaveURL(/passo=3$/);
  const addLabour = page.getByRole("button", { name: "Acrescentar mão de obra" });
  if (await addLabour.isVisible()) await addLabour.click();
  await page.getByLabel("Nome da nova linha da base").fill("Fabrico");
  await page.getByLabel("Como conta, para nova linha da base").selectOption("tiers:area");
  const labourTiers = page.getByRole("group", { name: "Escalões de nova linha da base" });
  await labourTiers.getByLabel("Até quantos m², escalão 1").fill("15");
  await labourTiers.getByLabel(/Quantidade.*escalão 1$/).fill("2");
  await labourTiers.getByLabel(/acima do último escalão/).fill("4");
  await labourTiers.getByLabel(/acima do último escalão/).press("Tab");
  await page.getByLabel("Margem de nova linha da base, em percentagem").fill("35");
  await page.getByLabel("Margem de nova linha da base, em percentagem").press("Tab");
  await page.getByRole("button", { name: /Mão de obra de nova linha da base/ }).click();
  await page.keyboard.type(sector);
  await page.getByRole("option", { name: new RegExp(`Mão de obra: ${sector}`) }).click();
  await expect(page.getByLabel("Como conta, para Base: Fabrico")).toHaveValue("tiers:area");

  // Passo 4: juntar a Cor; o preço de cada valor no tamanho de exemplo (4 × 2,5 m).
  await page.getByRole("link", { name: /Seguinte: Cores e opções/ }).click();
  await expect(page).toHaveURL(/passo=4$/);
  await attachColour(page);
  const card = page.getByRole("article", { name: `Opção ${colourName}` });
  await expect(card).toContainText("margem 35 %");
  await expect(card.getByText(/custo 80,00\s€ → preço 108,00\s€/)).toBeVisible();
  await expect(card.getByRole("checkbox", { name: "RAL 7016" })).toBeChecked();

  // Passo 5: só os limites.
  await page.getByRole("link", { name: /Seguinte: Medidas/ }).click();
  await expect(page).toHaveURL(/passo=5$/);
  await expect(page.getByLabel("Nome da medida Largura")).toHaveCount(0);
  await setLimits(page, "Largura", "1000", "8000");
  await setLimits(page, "Altura", "1000", "5000");
  // Uma medida extra não pode chamar-se «Largura» (o cliente veria duas).
  await page.getByLabel("Nome da nova medida").fill("Largura");
  await page.getByRole("button", { name: "Acrescentar medida" }).click();
  await expect(page.getByText(/são as medidas do sistema/).first()).toBeVisible();

  // Passo 1: passar a «Não» com limites escritos pede confirmação; «Não» mantém tudo.
  await page.goto(`${productUrl}?passo=1`);
  // O rádio só muda depois de confirmar: clicar, não «check».
  await page.getByRole("radio", { name: /^Não,/ }).click();
  await expect(page.getByText(/Perdem-se os limites escritos/)).toContainText(
    "largura 1000–8000 mm",
  );
  await page.getByRole("button", { name: "Não", exact: true }).click();
  await expect(page.getByRole("radio", { name: /^Sim,/ })).toBeChecked();

  // Passo 6: «Ver como o cliente» com 4000 × 2500 (10 m², 1.º escalão) e 6000 × 5000 (30 m²).
  await page.goto(`${productUrl}?passo=6`);
  await expect(page).toHaveURL(/passo=6$/);
  await expect(page.getByText("Combinações impossíveis (avançado)")).toBeVisible();
  const previewHref = await page
    .getByRole("link", { name: /Ver como o cliente/ })
    .first()
    .getAttribute("href");
  await page.goto(previewHref!);
  const net = page.getByText(/sem IVA/).first();
  await page.getByLabel("Largura").fill("4000");
  await page.getByLabel("Altura").fill("2500");
  // Chapa 10 m² × 18,50 € × 1,35 = 249,75 €; mão de obra 2 h × 23,50 € × 1,35 =
  // 63,45 €; RAL 9016 até 15 m²: 80 € × 1,35 = 108,00 €. Total 421,20 €.
  await expect(net).toContainText("421,20");
  await page.getByLabel("Largura").fill("6000");
  await page.getByLabel("Altura").fill("5000");
  // Chapa 30 m²: 749,25 €; mão de obra 4 h: 126,90 €; RAL 9016 acima de 15 m²:
  // 120 € × 1,35 = 162,00 €. Total 1038,15 €.
  await expect(net).toContainText(/1\s?\.?038,15/);
});

test("caixa de correio sem medidas: a cor usa o valor fixo", async ({ page }) => {
  test.skip(!adminEmail || !adminPassword, "SEED_ADMIN_EMAIL/SEED_ADMIN_PASSWORD não definidos");
  test.setTimeout(120_000);
  await signInAdmin(page);
  const productUrl = await createProduct(page, `Caixa de correio e2e ${id}`, category, {
    hasMeasures: false,
  });
  await expect(page.getByRole("radio", { name: /^Não,/ })).toBeChecked();

  // Sem medidas, as linhas só contam «uma vez».
  await page.goto(`${productUrl}?passo=3`);
  await expect(
    page.getByLabel("Como conta, para nova linha da base").locator("option"),
  ).toHaveCount(1);
  await addLabourLine(page, { label: "Fabrico", sector, hours: "2" });
  // Já há preço (só linhas «uma vez»): o painel do exemplo aparece sem opções.
  await expect(page.getByText("Preço de exemplo").first()).toBeVisible();

  // Sem opções, o passo 4 deixa avançar; o 5 é que pede uma opção ou uma medida.
  await page.goto(`${productUrl}?passo=5`);
  await expect(page).toHaveURL(/passo=5$/);
  await expect(page.getByText(/uma opção \(passo 4\) ou uma medida/).first()).toBeVisible();

  await page.goto(`${productUrl}?passo=4`);
  await attachColour(page);
  await expect(
    page
      .getByRole("article", { name: `Opção ${colourName}` })
      .getByText(/custo 50,00\s€ → preço 67,50\s€/),
  ).toBeVisible();

  // Passo 5: nada a escrever.
  await page.goto(`${productUrl}?passo=5`);
  await expect(page.getByText(/não leva largura e altura/)).toBeVisible();

  await page.goto(`${productUrl}?passo=6`);
  await expect(page).toHaveURL(/passo=6$/);
  const previewHref = await page
    .getByRole("link", { name: /Ver como o cliente/ })
    .first()
    .getAttribute("href");
  await page.goto(previewHref!);
  // 63,45 € + 67,50 € (50 € + 35 %)
  await expect(page.getByText(/sem IVA/).first()).toContainText("130,95");
});
