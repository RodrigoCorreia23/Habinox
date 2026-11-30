import { expect, test } from "@playwright/test";
import { adminEmail, adminPassword, signInAdmin } from "./helpers";

/**
 * Preço próprio dos valores de uma opção, como o Bruno o escreve na biblioteca:
 * «Cor do portão» com margem de 35 %, RAL 9016 por escalões de m² (até 10 m²
 * 80 €; até 20 m² 140 €; acima 200 €) e 50 € em produtos sem medidas, e RAL
 * 7016 sem custo extra. A pré-visualização do portão de 4 × 2,55 m (10,2 m²)
 * mostra o segundo escalão: custo 140 € → preço 189 €. Não precisa de artigos
 * do ERP, por isso corre com a BD vazia do CI.
 */
test("opção com preço por m²: escalões, valor sem medidas, margem e resumo na lista", async ({
  page,
}) => {
  test.skip(!adminEmail || !adminPassword, "SEED_ADMIN_EMAIL/SEED_ADMIN_PASSWORD não definidos");
  test.setTimeout(120_000);
  const name = `Cor do portão e2e ${Date.now().toString(36)}`;

  await signInAdmin(page);
  await page.goto("/admin/opcoes/nova");
  await page.getByLabel("Nome que o cliente vê").fill(name);
  await page.getByRole("radio", { name: /Escolha/ }).check();
  await page.getByRole("button", { name: "Criar opção" }).click();
  await expect(page).toHaveURL(/\/admin\/opcoes\/[0-9a-f-]{36}$/);

  // «Regras» já não está no menu.
  await expect(page.getByRole("link", { name: "Regras", exact: true })).toHaveCount(0);

  // Margem da opção.
  await page.getByLabel("Margem (%)").fill("35");
  await page.getByRole("button", { name: "Guardar alterações" }).click();
  await expect(page.getByText("Guardado.").first()).toBeVisible();

  // RAL 9016: preço por m².
  await page.getByLabel("Novo valor").fill("RAL 9016");
  await page.getByRole("button", { name: "Acrescentar", exact: true }).click();
  const price = page.getByRole("group", { name: "Preço" });
  await expect(price).toBeVisible();
  await price.getByRole("radio", { name: /Preço próprio/ }).check();
  const tiers = page.getByRole("group", { name: "Escalões de RAL 9016" });

  // Erro ao vivo: um «até» que não é número fica marcado e explicado.
  await tiers.getByLabel("Até quantos m², escalão 1").fill("dez");
  await tiers.getByLabel("Até quantos m², escalão 1").press("Tab");
  await expect(tiers.getByLabel("Até quantos m², escalão 1")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await expect(page.getByText("O valor só se guarda sem erros.")).toBeVisible();

  await tiers.getByLabel("Até quantos m², escalão 1").fill("10");
  await tiers.getByLabel("Custo em €, escalão 1").fill("80");
  await tiers.getByRole("button", { name: "Acrescentar escalão" }).click();
  // Um escalão acabado de acrescentar não aparece logo a vermelho.
  await expect(tiers.getByLabel("Até quantos m², escalão 2")).not.toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await expect(page.getByText(/Escreva até quantos m²/)).toBeHidden();
  await tiers.getByLabel("Até quantos m², escalão 2").fill("20");
  await tiers.getByLabel("Custo em €, escalão 2").fill("140");
  await tiers.getByLabel("Custo em € acima do último escalão").fill("200");
  await page.getByLabel("Produto sem medidas").fill("50");
  await page.getByLabel("Produto sem medidas").press("Tab");
  await expect(page.getByText("O valor só se guarda sem erros.")).toBeHidden();

  // Pré-visualização: 4 × 2,55 m = 10,2 m² cai no segundo escalão (140 € + 35 % = 189 €).
  const preview = page.getByText(/= 10,2 m²/);
  await expect(preview).toContainText(/custo 140,00\s€ → preço 189,00\s€ \(35 %\)/);
  await expect(page.getByTestId("preview-sem-medidas")).toContainText(/custo 50,00\s€/);
  await expect(page.getByTestId("preview-sem-medidas")).toContainText(/67,50\s€/);
  // Outro tamanho de exemplo: 3 × 2 m = 6 m² → primeiro escalão.
  await page.getByLabel("Largura de exemplo, em metros").fill("3");
  await page.getByLabel("Altura de exemplo, em metros").fill("2");
  await expect(page.getByText(/= 6 m²/)).toContainText(/custo 80,00\s€ → preço 108,00\s€/);

  await page.getByRole("button", { name: "Guardar valor" }).click();
  await expect(page.getByText("«RAL 9016» guardado.", { exact: true })).toBeVisible();
  await expect(
    page.getByText("até 10 m² 80 €; até 20 m² 140 €; acima 200 €; sem medidas 50 €"),
  ).toBeVisible();

  // RAL 7016: sem custo extra (o valor novo nasce assim).
  await page.getByLabel("Novo valor").fill("RAL 7016");
  await page.getByRole("button", { name: "Acrescentar", exact: true }).click();
  await expect(page.getByText("«RAL 7016» acrescentado.", { exact: true })).toBeVisible();
  await expect(page.getByRole("radio", { name: /Sem custo extra/ })).toBeChecked();

  // A lista mostra o preço de cada valor e a margem.
  await page.goto("/admin/opcoes");
  const row = page.getByRole("row").filter({ hasText: name });
  await expect(row).toContainText("RAL 9016 · até 10 m² 80 €; até 20 m² 140 €; acima 200 €");
  await expect(row).toContainText("RAL 7016 · sem custo extra");
  await expect(row).toContainText("margem 35 %");
});
