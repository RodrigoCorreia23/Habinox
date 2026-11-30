import { expect, type Page } from "@playwright/test";

/**
 * Passos comuns dos e2e do backoffice. Cada teste cria o que precisa (secção,
 * categoria, produto) com nomes únicos, por isso corre também com a BD vazia do
 * CI (só o seed) e não depende da ordem dos testes.
 */
export const adminEmail = process.env.SEED_ADMIN_EMAIL;
export const adminPassword = process.env.SEED_ADMIN_PASSWORD;

/**
 * Entra pelo formulário da página onde já se está (o login sobre a cena) e espera
 * chegar a `landing`. Repete se não chegar: em produção (CI) o Better Auth só
 * aceita 3 logins por 10 s do mesmo IP e os testes correm em paralelo; no dev
 * server, o primeiro login pode demorar enquanto a página compila.
 */
export async function signIn(page: Page, email: string, password: string, landing: RegExp) {
  await expect(async () => {
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL(landing, { timeout: 15_000 });
  }).toPass({ intervals: [1_000, 5_000, 11_000], timeout: 60_000 });
}

export async function signInAdmin(page: Page) {
  await page.goto("/admin");
  await signIn(page, adminEmail!, adminPassword!, /\/admin$/);
}

/** Secção de mão de obra a 23,50 €/h com 35 % de margem. */
export async function createSector(page: Page, name: string) {
  await page.goto("/admin/mao-de-obra");
  // Com secções há o botão «Nova secção» no cabeçalho; sem nenhuma (BD do CI só com
  // o seed), o formulário do estado vazio. Espera por um dos dois antes de escolher.
  const newButton = page.getByRole("button", { name: "Nova secção" }).first();
  const emptyName = page.getByLabel("Nome da secção", { exact: true });
  await expect(newButton.or(emptyName).first()).toBeVisible();
  if (await newButton.isVisible()) {
    const tableForm = page.getByLabel("Nome da secção nova");
    // Clicar antes da hidratação não abre a linha: repete até aparecer.
    await expect(async () => {
      await newButton.click();
      await expect(tableForm).toBeVisible({ timeout: 1_000 });
    }).toPass();
    await tableForm.fill(name);
    await page.getByLabel("Custo por hora da secção nova, em euros").fill("23,50");
    await page.getByLabel("Margem da secção nova, em percentagem").fill("35");
  } else {
    await emptyName.fill(name);
    // Os rótulos incluem a unidade («Custo por hora €/h»): procura pelo nome do campo.
    const emptyForm = page.locator("form").filter({ has: emptyName });
    await emptyForm.locator('input[name="rate"]').fill("23,50");
    await emptyForm.locator('input[name="margin"]').fill("35");
  }
  await page.getByRole("button", { name: "Criar secção" }).click();
  await expect(page.locator(`input[value="${name}"]`)).toBeVisible();
}

export async function createCategory(page: Page, name: string) {
  await page.goto("/admin/categorias/nova");
  // Escrito antes da hidratação, o nome pode perder-se (dev server sob carga): repete.
  await expect(async () => {
    if (!/\/nova$/.test(page.url())) return;
    await page.getByLabel("Nome", { exact: true }).fill(name, { timeout: 5_000 });
    await page.getByRole("button", { name: "Criar categoria" }).click();
    await expect(page).not.toHaveURL(/\/nova$/, { timeout: 10_000 });
  }).toPass({ timeout: 60_000 });
}

/**
 * Cria o produto no assistente e devolve o endereço do editor (sem `?passo=`).
 * Por omissão leva largura e altura (cria as medidas do sistema L e H).
 */
export async function createProduct(
  page: Page,
  name: string,
  category: string,
  { hasMeasures = true }: { hasMeasures?: boolean } = {},
) {
  await page.goto("/admin/produtos/novo");
  await expect(page.getByRole("list", { name: "Passos do assistente de produto" })).toBeVisible();
  await page.getByLabel("Nome", { exact: true }).fill(name);
  await page.getByLabel("Categoria").selectOption({ label: category });
  await page.getByRole("radio", { name: hasMeasures ? /^Sim,/ : /^Não,/ }).check();
  await page.getByRole("button", { name: "Criar e continuar" }).click();
  await expect(page).toHaveURL(/\/admin\/produtos\/[0-9a-f-]{36}\?passo=1$/);
  return page.url().split("?")[0]!;
}

/** Passo 5: limites (mm) de uma medida do sistema (Largura ou Altura), de 10 em 10, sem cortar o valor. */
export async function setLimits(page: Page, measure: string, min: string, max: string) {
  for (const [label, value] of [
    ["Mínimo", min],
    ["Máximo", max],
  ] as const) {
    const input = page.getByLabel(`${label} da ${measure}, em mm`);
    await input.fill(value);
    await input.press("Tab");
    await expect(input).toHaveValue(value);
    // O valor cabe na caixa (num portátil de 1280 px, «8000» já apareceu cortado em «800»).
    expect(await input.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
}

/**
 * Passo 3: linha de mão de obra «leva sempre» na secção `sector`: `hours`
 * horas, uma vez, com 35 % de margem.
 */
export async function addLabourLine(
  page: Page,
  { label, sector, hours }: { label: string; sector: string; hours: string },
) {
  const addBase = page.getByRole("button", { name: "Acrescentar mão de obra" });
  if (await addBase.isVisible()) await addBase.click();
  await page.getByLabel("Nome da nova linha da base").fill(label);
  await page.getByLabel("Como conta, para nova linha da base").selectOption("one");
  await page.getByLabel("Quantos, para nova linha da base").fill(hours);
  await page.getByLabel("Quantos, para nova linha da base").press("Tab");
  await page.getByLabel("Margem de nova linha da base, em percentagem").fill("35");
  await page.getByLabel("Margem de nova linha da base, em percentagem").press("Tab");
  await page.getByRole("button", { name: /Mão de obra de nova linha da base/ }).click();
  await page.keyboard.type(sector);
  await page.getByRole("option", { name: new RegExp(`Mão de obra: ${sector}`) }).click();
  await expect(page.getByLabel(`Como conta, para Base: ${label}`)).toHaveValue("one");
}

/**
 * «Sincronizar agora» nos materiais: com o Odoo fake traz os 10 artigos de ensaio
 * (ex.: «Chapa ferro 2 mm», 18,50 €/m²). Idempotente: correr outra vez não duplica.
 */
export async function syncErp(page: Page) {
  await page.goto("/admin/materiais");
  const button = page.getByRole("button", { name: /Sincronizar agora/ });
  // Clicar antes da hidratação não faz nada: repete até aparecer o resumo.
  await expect(async () => {
    await button.click({ timeout: 5_000 });
    await expect(page.getByText(/^Sincronizado/).first()).toBeVisible({ timeout: 10_000 });
  }).toPass({ timeout: 60_000 });
}

/**
 * Passo 2: linha de material «leva sempre» com o artigo `article`, `factor` × m²
 * (linear), com 35 % de margem.
 */
export async function addAreaMaterialLine(
  page: Page,
  { label, article, factor }: { label: string; article: string; factor: string },
) {
  const addBase = page.getByRole("button", { name: "Acrescentar material" });
  if (await addBase.isVisible()) await addBase.click();
  await page.getByLabel("Nome da nova linha da base").fill(label);
  await page.getByLabel("Como conta, para nova linha da base").selectOption("area");
  await page.getByLabel("Quantos, para nova linha da base").fill(factor);
  await page.getByLabel("Quantos, para nova linha da base").press("Tab");
  await page.getByLabel("Margem de nova linha da base, em percentagem").fill("35");
  await page.getByLabel("Margem de nova linha da base, em percentagem").press("Tab");
  await page.getByRole("button", { name: /Artigo de nova linha da base/ }).click();
  await page.keyboard.type(article);
  await page
    .getByRole("option", { name: new RegExp(article) })
    .first()
    .click();
  await expect(page.getByLabel(`Como conta, para Base: ${label}`)).toHaveValue("area");
}
