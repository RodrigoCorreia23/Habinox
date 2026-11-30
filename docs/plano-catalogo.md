# Catálogo refeito: opções com preço próprio e produto pela ordem de trabalho

> Plano aprovado pelo Rodrigo a 2026-11-30. Substitui a parte «assistente» de docs/plano-escaloes-assistente.md (o motor de escalões e a vista do comprador mantêm-se).

## Contexto

O Rodrigo acha o catálogo do backoffice confuso, mesmo com o assistente de 6 passos da sessão anterior. Esse assistente está em stage, sem commit.

**Fica como está:**

- Encomendas, clientes, custos (materiais do ERP e mão de obra), configuração e categorias.

**Muda (opções, regras e produtos), seguindo a ordem real de trabalho:**

1. **Artigos no ERP:** sem alterações.
2. **Opções na biblioteca já com os valores e o preço de cada valor.**
   - Exemplo: a opção «Cor do portão» tem RAL 9016, RAL 7016…
   - Cada cor tem **escalões de m² em €**, que são **custo; a margem vai por cima**. Exemplo: até 10 m² → 80 €, até 20 m² → 140 €, acima → 200 €.
   - Num produto, os m² vêm da **largura × altura do produto**.
   - Um produto pode ser marcado como **«não leva medidas»**. Nesse caso a cor usa um **valor fixo para produtos sem medidas**, definido na própria opção.
3. **Criar o produto por esta ordem:**
   1. Produto
   2. **Materiais**, depois **mão de obra**, cada um com a **quantidade calculada pelos m², pela largura ou pela altura** (linear ou escalões).
   3. **Cores e opções** da biblioteca, que trazem o preço já feito.
   4. **Medidas**: só os limites que o cliente pode escrever, sem regras. A largura (L) e a altura (H) são variáveis do sistema, que existem desde o passo 1. O Bruno não as cria, por isso as contas do m² são sempre as mesmas.
   5. Rever e publicar.

**O que se aproveita do trabalho em stage:**

- O motor de escalões (`escaloes(...)`, `TierSpec`, `TierTable`).
- O «Ver como o cliente».
- As validações, como `checkPricingModel` e `wizard.ts`.
- A navegação por passos.
- O catálogo novo é construído por cima destas peças.

A BD local está vazia (só tem o admin), por isso não há dados a migrar.

## Modelo de dados (1 migração Drizzle)

- **`product_versions.has_measures boolean not null default true`**: «leva largura e altura». Fica na versão porque muda o preço e entra no snapshot.
- **`option_values.cost jsonb null`**: o preço do valor.
  - Forma: `{ bands: {upTo: m², cost: €}[] 1..20 crescentes, above: €, flat: € | null }`.
  - Os números são strings decimais, como no `TierSpec`.
  - `null` quer dizer «sem custo extra» (ex.: a cor de série).
- **`option_definitions.margin numeric(5,4) null`**: a margem da opção, aplicada a todos os valores com custo.
  - É uma margem por opção para o Bruno escrever menos.
  - Se vazia e algum valor tiver custo, bloqueia a publicação.
- `option_values.materialId` (componente do ERP ×1, com a margem do material) **mantém-se** para opções como «Motor», com o mesmo comportamento de hoje.

Schema: `src/db/schema/catalog.ts`. Zod novo: `optionValueCostSchema` em `src/lib/pricing/option-cost.ts`.

## Motor de preços (puro, `src/lib/pricing`)

- **Novo `src/lib/pricing/option-cost.ts`:**
  - `optionCostExpression(cost, hasMeasures)`:
    - com medidas → `escaloes(L * H; up1; c1; …; above)`, reaproveitando o gerador do `builder.ts`;
    - sem medidas → `flat`.
  - Devolve `null` se não houver valor aplicável. Nesse caso o `checkPricingModel` bloqueia.
  - Também `optionCostSchema` e `describeOptionCost` («até 10 m² 80 €…»).
- **Novo tipo de linha `"option"` em `LineKind`** (`calculate.ts:53`).
- **`loadPricingModel`** (`src/server/catalog/formula.ts`) **gera linhas sintéticas**, que não são gravadas em `formula_lines`.
  - Há uma linha por cada valor com `cost` de cada opção de escolha da versão.
  - Cada linha leva:
    - `label` «Cor do portão: RAL 9016»
    - `conditions = [{option, op:"in", values:[valor]}]`
    - `quantityExpr` dada por `optionCostExpression`
    - item sintético `{code:null, unitCost:"1"}`
    - margem da opção
  - O snapshot (`PricedLine`) guarda a quantidade (= € de custo) e a margem, por isso a auditoria fica completa.
- **`checkPricingModel`** (`src/server/catalog/version-check.ts`), novos bloqueios:
  - Com medidas, a versão tem de ter as dimensões `L` e `H`.
  - Uma opção usada com valores com custo e sem margem bloqueia.
  - Um produto sem medidas com um valor sem `flat` bloqueia: «A cor RAL 9016 não tem valor para produtos sem medidas».
  - Aviso «escalão nunca se aplica»: reaproveitar `tierRange` com os limites de L e H.
- O admin de encomendas (`src/app/admin/encomendas/[id]/page.tsx`) passa a mostrar o tipo «Opção».

## Backoffice: Opções (`src/app/admin/opcoes`)

- **Na página da opção:**
  - Campo **Margem (%)** na opção.
  - Em cada valor, um bloco **«Preço»** com três escolhas:
    - Sem custo extra
    - **Por m² (escalões)**: `TierTable` em € + «acima» + **«Produto sem medidas: €»**
    - Artigo do ERP (o `materialId` de hoje)
  - Uma pré-visualização: «Portão de 10,2 m² → custo 80 € → preço 108 € (35 %)».
- Reaproveita `TierTable` e `BlurInput` de `src/app/admin/produtos/[id]/builder.tsx`, que passam para `src/components/admin/tier-table.tsx`.
- Actions: `saveValueAction` (`opcoes/actions.ts:167`) passa a aceitar `cost`. O `updateOption` passa a aceitar `margin`. O serviço fica em `src/server/catalog/options.ts`.
- **«Regras» sai do menu** (`nav.tsx`). As combinações impossíveis passam a viver só dentro do produto, no passo Rever, numa secção recolhida «Combinações impossíveis (avançado)». A página `/admin/opcoes/regras` e as regras de biblioteca ficam no código, sem entrada no menu, e marcadas em `docs/estado.md` como a retirar.

## Backoffice: Produto (assistente reordenado)

Passos em `src/app/admin/produtos/[id]/wizard.ts` (`WIZARD_STEPS`, `gateStep`, `problemStep`, `resumeStep`):

| #   | Passo            | O que tem                                                                                                                                                                                                                                                                                        | Reaproveita                                                                              |
| --- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| 1   | Produto          | Nome, categoria, descrição, imagem e **«Leva largura e altura?» (sim/não)**. «Sim» cria as dimensões Largura (L) e Altura (H) com limites por preencher; «não» remove-as.                                                                                                                        | `ProductForm`, `ImageField`                                                              |
| 2   | Materiais        | Linhas «leva sempre»: artigo do ERP, **como conta** (uma vez / m² / largura / altura / perímetro; linear ou escalões) e margem. Sem medidas, só «uma vez».                                                                                                                                       | `BaseSection` + `CostFields` (source material)                                           |
| 3   | Mão de obra      | O mesmo, com secções (horas, linear ou escalões)                                                                                                                                                                                                                                                 | `BaseSection` (source labour)                                                            |
| 4   | Cores / opções   | Escolher opções da **biblioteca** (escolha/sim-não), que valores oferece, qual vem escolhido e a ordem. As regras de preço já vêm da opção (escalões de m²). Cada valor mostra o preço para um tamanho de exemplo. **Não se criam escolhas próprias no produto**, porque tudo vem da biblioteca. | `addOptionToVersion` (`src/server/catalog/products.ts:541`), lista de valores permitidos |
| 5   | Medidas          | **Só limites, sem regras.** Largura e Altura fixas: o sistema cria-as, o Bruno não as cria, não as apaga nem lhes muda o nome; só escreve mín/máx/passo. Com «não leva medidas» o passo mostra só isso e passa.                                                                                  | `MeasuresStep` (sem adicionar nem remover L/H)                                           |
| 6   | Rever e publicar | Margens em falta, problemas com «Corrigir → passo N», preço de exemplo, «Ver como o cliente», combinações impossíveis (recolhido) e publicar                                                                                                                                                     | `wizard-view.tsx`, `rules-section.tsx`, `PublishDialog`                                  |

- **As regras vivem em cada custo, não nas medidas.** L e H existem desde o passo 1 (variáveis do sistema). Por isso os materiais (passos 2 e 3) e as cores (passo 4) podem usar m², largura, altura e perímetro antes de os limites estarem escritos. Até lá, a pré-visualização usa um tamanho de exemplo (4 × 2,5 m). O m² é sempre `L * H`, gerado pelo sistema e nunca escrito à mão.
- **Bloqueio por ordem:** os passos 4 a 6 ficam bloqueados enquanto não houver pelo menos uma linha de material ou de mão de obra. O passo 6 fica bloqueado enquanto L e H não tiverem mín e máx (com medidas). O aviso «escalão nunca se aplica» aparece no passo 6, quando os limites já existem. Mantém-se a invariante: o assistente nunca bloqueia o que o `checkVersion` deixaria passar (teste de paridade em `tests/unit/wizard.test.ts`).
- **Sai da UI** do produto:
  - `ChoicesStep`
  - o custo por valor dentro do produto (`setValueCost`, divisões de escolha próprias)
  - a vista `?vista=construtor`
- O motor continua a aceitar estas linhas e `?vista=avancado` fica para fórmulas livres.
- `actions.ts`: `createProductAction` passa a aceitar `hasMeasures` e a criar L e H. Novas actions: `setHasMeasuresAction`, `attachLibraryOptionAction` e `setOfferedValuesAction` (reaproveitando `updateVersionOption`).
- `createDraftFrom` (`products.ts:403`) copia `has_measures`.

## Ordem de trabalho (cada etapa com CI verde e `git add`, sem commit)

| Etapa | O que faz                                                                                                                                                         | Horas  |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| C1    | Migração, `option-cost.ts` + testes, linha sintética no `loadPricingModel`, bloqueios no `checkPricingModel` + testes                                             | 6–9 h  |
| C2    | Página da opção: margem e bloco Preço com escalões e valor sem medidas; menu sem «Regras»                                                                         | 6–9 h  |
| C3    | `wizard.ts` reordenado, passo 1 com «leva medidas» (cria L/H), passos 2 e 3 a partir de `BaseSection` com tamanho de exemplo, passo 5 só com limites de L/H fixas | 8–12 h |
| C4    | Passo 4 (anexar opções da biblioteca e valores oferecidos, com preço de exemplo), passo 6 com combinações recolhidas                                              | 6–9 h  |
| C5    | e2e, limpeza do código morto da UI, `docs/estado.md`, `docs/modelo-opcoes.md`, `CLAUDE.md` (decisão n.º 21), cabeçalho do plano antigo como «substituído»         | 4–6 h  |

Total: **30–45 h**. Implementação com ultracode, como da última vez: implementar → 2 revisores (dinheiro/correção e usabilidade para o Bruno) → corrigir com CI.

## Verificação

- **Unitários:**
  - `optionCostExpression`: com e sem medidas, fronteira «até» inclusiva, `flat` em falta → null.
  - Linha sintética: 4000×2550 = 10,2 m² com a cor «até 15 m² 80 €» e margem 35 % dá 108,00 €.
  - Bloqueios novos do `checkPricingModel`.
  - Paridade do `wizard.ts`.
- **e2e** (`tests/e2e/catalogo.spec.ts`, com os helpers de `tests/e2e/helpers.ts`):
  1. Criar a opção «Cor» com 2 valores (um com escalões e valor sem medidas, outro sem custo).
  2. Criar um produto com medidas: material por m², mão de obra por escalões, L/H, anexar Cor.
  3. «Ver como o cliente», mudar as medidas e confirmar que o preço da cor muda de escalão.
  4. Criar um produto sem medidas e confirmar que a cor usa o valor fixo.
- **CI completa:** `pnpm format:check`, `lint`, `typecheck`, `test`, `build`, `test:e2e`.
- **Manual:** criar no localhost o portão de correr real, com o Rodrigo a fazer de Bruno.
