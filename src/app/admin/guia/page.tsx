import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Notice } from "@/components/admin/notice";
import { PageBody } from "@/components/admin/page-body";
import { PageHeader } from "@/components/admin/page-header";
import { Panel, Section } from "@/components/admin/section";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/server/auth/session";
import { GUIDE_CHAPTERS } from "./content";

export const metadata: Metadata = { title: "Guia · Habinox" };

/** Guia passo a passo do backoffice: índice à esquerda, capítulos à direita. */
export default async function GuidePage() {
  await requireAdmin("/admin/guia");

  return (
    <PageBody>
      <PageHeader
        title="Guia do backoffice"
        description="Como montar a loja e tratar as encomendas, passo a passo. Os capítulos seguem a ordem do trabalho: comece pelo primeiro."
      />

      <div className="flex flex-col gap-10 lg:flex-row lg:items-start">
        <nav aria-label="Capítulos do guia" className="shrink-0 lg:sticky lg:top-8 lg:w-56">
          <p className="text-steel mb-2 text-xs font-medium">Capítulos</p>
          <ol className="grid gap-px">
            {GUIDE_CHAPTERS.map((chapter) => (
              <li key={chapter.id}>
                <a
                  href={`#${chapter.id}`}
                  className="text-ink-soft hover:bg-surface-alt hover:text-ink focus-visible:ring-amber-ink block rounded-[2px] px-2 py-1.5 text-sm outline-none focus-visible:ring-2"
                >
                  {chapter.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="min-w-0 flex-1 space-y-12 lg:max-w-3xl">
          {GUIDE_CHAPTERS.map((chapter) => (
            <Section key={chapter.id} id={chapter.id} title={chapter.title}>
              <Panel>
                <p className="text-ink-soft max-w-[68ch] text-sm/6">{chapter.intro}</p>

                <ol className="mt-5 grid gap-4">
                  {chapter.steps.map((step, index) => (
                    <li key={index} className="flex items-start gap-3">
                      <span
                        aria-hidden
                        className="border-line-strong text-ink-soft flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-medium tabular-nums"
                      >
                        {index + 1}
                      </span>
                      <div className="min-w-0 flex-1 pt-0.5">
                        <p className="text-ink text-sm/6">{step.text}</p>
                        {step.detail && (
                          <div className="text-steel mt-1 text-[13px]/5">{step.detail}</div>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>

                {chapter.tip && (
                  <Notice tone={chapter.tip.tone} className="mt-5">
                    {chapter.tip.text}
                  </Notice>
                )}

                {chapter.link && (
                  <div className="mt-5">
                    <Button asChild variant="outline" size="sm">
                      <Link href={chapter.link.href}>
                        {chapter.link.label}
                        <ArrowRight aria-hidden className="size-4" strokeWidth={1.75} />
                      </Link>
                    </Button>
                  </div>
                )}
              </Panel>
            </Section>
          ))}
        </div>
      </div>
    </PageBody>
  );
}
