import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/admin/empty-state";
import { PageBody } from "@/components/admin/page-body";
import { PageHeader } from "@/components/admin/page-header";
import { Panel } from "@/components/admin/section";
import { StepList } from "@/components/admin/step-list";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/server/auth/session";
import { listLeafCategories } from "@/server/catalog/products";
import { ProductForm } from "../forms";
import { type StepNumber, WIZARD_STEPS } from "../[id]/wizard";

export const metadata: Metadata = { title: "Novo produto · Habinox" };

/**
 * Os 6 passos do assistente, a cinzento: o Bruno vê o caminho todo antes de
 * começar. O 1 é este formulário; os outros abrem depois de criar.
 */
const STEP_DETAIL: Record<StepNumber, string> = {
  1: "Nome, categoria e se leva largura e altura (agora); imagem e descrição a seguir.",
  2: "Os artigos do Odoo que leva sempre: quanto (por m², largura, altura…) e a margem.",
  3: "As horas de oficina por secção, com a margem.",
  4: "Cores e outras escolhas da biblioteca, já com o preço de cada valor.",
  5: "Só os limites: mínimo, máximo e passo da largura e da altura.",
  6: "Margens por decidir, avisos, «Ver como o cliente» e publicar. Só então aparece na loja.",
};

export default async function NewProductPage() {
  await requireAdmin("/admin/produtos/novo");
  const categories = await listLeafCategories();

  return (
    <PageBody width="narrow">
      <PageHeader
        crumbs={[{ href: "/admin/produtos", label: "Produtos" }]}
        title="Novo produto"
        description="Um assistente de 6 passos leva-o do nome à publicação. O produto só aparece na loja quando o publicar."
      />
      {categories.length === 0 ? (
        <EmptyState
          title="Primeiro, uma categoria"
          action={
            <Button asChild>
              <Link href="/admin/categorias/nova">Criar categoria</Link>
            </Button>
          }
        >
          Cada produto vive numa categoria da loja (ex.: Portões › Portões de correr).
        </EmptyState>
      ) : (
        <div className="grid gap-10">
          <Panel>
            <ProductForm
              id={null}
              initial={{ name: "", slug: "", categoryId: "", description: "" }}
              categories={categories}
            />
          </Panel>
          <section aria-labelledby="depois-de-criar" className="grid gap-3">
            <div>
              <h2 id="depois-de-criar" className="text-ink text-[15px]/[22px] font-semibold">
                Os 6 passos
              </h2>
              <p className="text-steel text-[13px]">
                Está no passo 1. Os outros abrem depois de criar, por ordem; pode sempre voltar
                atrás.
              </p>
            </div>
            <StepList
              label="Passos do assistente de produto"
              steps={WIZARD_STEPS.map((step) => ({
                title: `${step.n}. ${step.title}`,
                detail: STEP_DETAIL[step.n],
                status: step.n === 1 ? ("current" as const) : ("todo" as const),
              }))}
            />
          </section>
        </div>
      )}
    </PageBody>
  );
}
