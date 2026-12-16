import { expect, test } from "@playwright/test";

// A BD da CI começa vazia: só se verifica o que existe sempre (inicial e páginas legais).
test("sitemap, robots e canónico", async ({ page, request }) => {
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.ok()).toBe(true);
  const xml = await sitemap.text();
  expect(xml).toMatch(/<loc>[^<]*\/pt<\/loc>/);
  expect(xml).toContain("/pt/termos</loc>");
  expect(xml).not.toContain("/admin");

  // A CI corre como development: fora de produção nada se indexa.
  const robots = await request.get("/robots.txt");
  expect(robots.ok()).toBe(true);
  expect(await robots.text()).toMatch(/Disallow: \/\s*$/m);

  await page.goto("/pt/termos");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/pt\/termos$/);

  await page.goto("/pt");
  const ld = await page.locator('script[type="application/ld+json"]').first().textContent();
  expect(JSON.parse(ld ?? "{}")["@type"]).toBe("LocalBusiness");
});
