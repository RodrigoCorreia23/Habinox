import { expect, test } from "@playwright/test";
import { adminEmail, adminPassword, createCategory, createProduct, signInAdmin } from "./helpers";

/**
 * Assistente de produto: um produto novo abre no passo 1; pedir à mão um passo
 * à frente do possível volta ao primeiro por completar, com o aviso.
 */
test("passo pedido à frente do possível volta ao primeiro por completar", async ({ page }) => {
  test.skip(!adminEmail || !adminPassword, "SEED_ADMIN_EMAIL/SEED_ADMIN_PASSWORD não definidos");
  test.setTimeout(90_000);
  const id = Date.now().toString(36);
  await signInAdmin(page);
  await createCategory(page, `Assistente e2e ${id}`);
  const productUrl = await createProduct(
    page,
    `Produto assistente e2e ${id}`,
    `Assistente e2e ${id}`,
  );

  // Passo 1: «Leva largura e altura?» ficou «Sim» (o sistema criou L e H).
  await expect(page.getByRole("radio", { name: /^Sim,/ })).toBeChecked();

  // ?passo=4 à mão: sem linhas de custo as opções estão fechadas e volta-se à mão
  // de obra (o passo 3), com o aviso; o passo 4 aparece fechado na lista.
  await page.goto(`${productUrl}?passo=4`);
  await expect(page).toHaveURL(/passo=3&bloqueado=4$/);
  await expect(
    page.getByText("Para chegar a Cores e opções, complete primeiro: Mão de obra"),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: /3\. Mão de obra/ })).toBeVisible();

  // Sem linhas nem limites na largura e na altura, o 6 fica fechado.
  await page.goto(`${productUrl}?passo=6`);
  await expect(page).toHaveURL(/passo=3&bloqueado=6$/);
  await expect(
    page.getByText("Para chegar a Rever e publicar, complete primeiro: Mão de obra, Medidas"),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /Seguinte: Cores e opções/ })).toBeDisabled();

  // Sem ?passo=, um produto acabado de criar retoma nos materiais.
  await page.goto(productUrl);
  await expect(page.getByRole("heading", { name: /2\. Materiais/ })).toBeVisible();

  // Passo 1: o que se escreveu e não se guardou não se perde ao carregar em «Seguinte».
  await page.goto(`${productUrl}?passo=1`);
  await page.getByLabel("Descrição").fill("Texto por guardar");
  page.once("dialog", (dialog) => void dialog.dismiss());
  await page.getByRole("link", { name: /Seguinte: Materiais/ }).click();
  await expect(page).toHaveURL(/passo=1$/);
  await expect(page.getByLabel("Descrição")).toHaveValue("Texto por guardar");

  // Passo inválido: passo 1, sem erro.
  await page.goto(`${productUrl}?passo=abc`);
  await expect(page.getByRole("heading", { name: /1\. Produto/ })).toBeVisible();

  // «Ver como o cliente» abre noutro separador a pré-visualização da versão de trabalho.
  const preview = page.getByRole("link", { name: /Ver como o cliente/ }).first();
  await expect(preview).toHaveAttribute("href", /^\/pt\/pre-visualizar\/[0-9a-f-]{36}$/);
  await expect(preview).toHaveAttribute("target", "_blank");
});
