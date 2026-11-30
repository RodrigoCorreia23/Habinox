import { expect, test } from "@playwright/test";
import postgres from "postgres";
import {
  addLabourLine,
  adminEmail,
  adminPassword,
  createCategory,
  createProduct,
  createSector,
  signIn,
  signInAdmin,
} from "./helpers";

/**
 * «Ver como o cliente»: a página real da loja com o rascunho, só para a equipa.
 * O primeiro teste cria um produto em rascunho com uma linha de mão de obra
 * (2 h × 23,50 € com 35 % = 63,45 € sem IVA) e guarda o endereço da
 * pré-visualização para os outros dois (sem sessão → login; cliente → 404).
 * Cria tudo o que precisa, incluindo o cliente, por isso corre com a BD vazia do CI.
 */
test.describe.configure({ mode: "serial" });

let previewPath = "";

test("o admin vê a faixa e o preço do rascunho, sem poder pôr no carrinho", async ({ page }) => {
  test.skip(!adminEmail || !adminPassword, "SEED_ADMIN_EMAIL/SEED_ADMIN_PASSWORD não definidos");
  test.setTimeout(120_000);
  const id = Date.now().toString(36);
  const sector = `Serralharia pré e2e ${id}`;
  const category = `Pré-visualização e2e ${id}`;

  await signInAdmin(page);
  await createSector(page, sector);
  await createCategory(page, category);
  const productUrl = await createProduct(page, `Portão pré-visualização e2e ${id}`, category);

  // No passo 3, a linha «Fabrico»: 2 h, uma vez, na secção criada, com 35 %.
  await page.goto(`${productUrl}?passo=3`);
  await expect(page).toHaveURL(/passo=3$/);
  await addLabourLine(page, { label: "Fabrico", sector, hours: "2" });

  const link = page.getByRole("link", { name: /Ver como o cliente/ }).first();
  await expect(link).toHaveAttribute("target", "_blank");
  previewPath = (await link.getAttribute("href")) ?? "";
  expect(previewPath).toMatch(/^\/pt\/pre-visualizar\/[0-9a-f-]{36}$/);

  await page.goto(previewPath);
  await expect(page.getByRole("note")).toContainText(
    "Pré-visualização · versão 1 (rascunho) · só a equipa vê",
  );
  await expect(page.getByRole("link", { name: "Voltar ao backoffice" })).toHaveAttribute(
    "href",
    productUrl.replace(/^https?:\/\/[^/]+/, ""),
  );
  // Preço ao vivo do rascunho (a linha conta uma vez: não depende do tamanho).
  await page.getByLabel("Largura").fill("3000");
  await page.getByLabel("Altura").fill("2000");
  await expect(page.getByText(/sem IVA/).first()).toContainText("63,45");

  // O carrinho fica de fora: botão desativado e o contador não muda.
  const cart = page.getByRole("link", { name: /^Carrinho,/ });
  const cartLabel = await cart.getAttribute("aria-label");
  const addToCart = page.getByRole("button", {
    name: "Pré-visualização: não se adiciona ao carrinho",
  });
  await expect(addToCart).toBeDisabled();
  await page.reload();
  await expect(page.getByRole("link", { name: /^Carrinho,/ })).toHaveAttribute(
    "aria-label",
    cartLabel!,
  );
});

test("sem sessão, a pré-visualização leva ao login", async ({ page }) => {
  test.skip(!previewPath, "sem pré-visualização criada pelo teste anterior");
  await page.goto(previewPath);
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === "/pt" &&
      url.searchParams.get("next") === previewPath &&
      url.hash === "#entrar",
  );
  await expect(page.getByRole("heading", { name: /Entrar/ })).toBeVisible();
});

test("um cliente com sessão recebe 404", async ({ page }) => {
  test.skip(!previewPath, "sem pré-visualização criada pelo teste anterior");
  test.skip(!process.env.DATABASE_URL, "DATABASE_URL não definido");
  const email = `cliente-e2e-${Date.now().toString(36)}@abinox.test`;
  const password = "cliente-e2e-password-123";

  // Registo pelo site, como um cliente; o email confirma-se na BD (o link do
  // email de verificação só fica no log).
  await page.goto("/pt/registo");
  await page.getByLabel("Nome").fill("Cliente e2e");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("checkbox", { name: /Li e aceito/ }).check();
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page.getByText(/Conta criada/)).toBeVisible();

  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  try {
    const verified = await sql`
      update "user" set email_verified = true where email = ${email} and role = 'cliente'
      returning id`;
    expect(verified).toHaveLength(1);
  } finally {
    await sql.end();
  }

  // Sem sessão vai ao login; depois de entrar volta à pré-visualização, que lhe dá 404.
  await page.goto(previewPath);
  await expect(page).toHaveURL(/#entrar$/);
  await signIn(page, email, password, new RegExp(`${previewPath}$`));
  await expect(page.getByRole("heading", { name: /Esta página\s*não existe/ })).toBeVisible();
  await expect(page.getByRole("note")).toHaveCount(0);
});
