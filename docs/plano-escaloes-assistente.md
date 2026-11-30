> **Substituído em parte (2026-11-30):** a parte do **assistente de produto** (ordem dos passos, escolhas próprias do produto, custo por valor dentro do produto) foi substituída por `docs/plano-catalogo.md`. O motor de escalões e a vista do comprador («Ver como o cliente») continuam a valer.

# Plano — escalões de quantidade, assistente de produto e vista do comprador

> Plano aprovado e implementado a 2026-11-26 (etapas E1–E12, em stage, sem commit). Os desvios e os
> cortes feitos estão em `docs/estado.md` (sessão de 2026-11-26, 2.ª parte). Substitui a versão anterior deste
> ficheiro (escalões com valor fixo em € e aviso de revisão), que ficou sem efeito: o Rodrigo esclareceu
> que o que faz falta são **horas (ou quantidades) por escalões de tamanho**.

---

## 1. Resumo

- **Escalões de quantidade.** No construtor, uma linha de custo passa a poder contar **por escalões**:
  o Bruno escolhe a base (m², largura, altura ou perímetro) e escreve, para cada escalão, a quantidade
  (horas, metros, unidades). Ex.: «Serralharia: até 15 m² → 2 h; até 30 m² → 5 h; acima → 8 h».
- A quantidade **multiplica pelo custo de sempre** (taxa do sector ou custo do artigo do Odoo), com a
  margem da linha por cima. Quando a taxa ou o custo mudam, o preço acompanha sozinho, por isso **não é
  preciso aviso de revisão** nem «Depende de».
- Por baixo é **uma função nova do motor de preços**, `escaloes(...)`, que o construtor gera tal como
  hoje gera `0,45 + 0,15 * (L * H)`. Sem migração, sem coluna nova, sem mudança no snapshot.
- **Assistente de 6 passos** com ordem obrigatória (Produto → Medidas → Escolhas → Materiais → Mão de
  obra → Rever e publicar). O motor, as versões e a validação ficam iguais; a vista «Avançado» também.
- **«Ver como o cliente»**: a página real da loja com o rascunho, só para admin, sem carrinho.
- Total: **48–76 h** em 13 etapas (escalões 13–20 h; assistente 21–35 h; vista do comprador 6–9 h;
  resto e reserva). Ver secção 8 antes de aprovar.

### Decidido (não reabrir)

1. Escalões dão **quantidade**, não €. A margem é a da linha (como hoje no construtor); IVA no fim.
2. Base dos escalões: **m², largura, altura ou perímetro** (as mesmas do construtor). Os escalões
   escrevem-se nessa unidade (m² ou m).
3. Cada escalão diz só o **«até»** (inclusivo); o último é sempre **«acima»**, sem fim. Assim não há
   buracos, sobreposições, nem medidas sem escalão.
4. Escalões servem para **qualquer linha do construtor**: base do produto, custo de uma escolha,
   materiais ou mão de obra.
5. Assistente em 6 passos e vista do comprador como descrito nas secções 3 e 4. A biblioteca de opções
   e regras fica como está.

### Porque não os escalões em € (versão anterior)

Um valor fixo em € não acompanha os custos do Odoo, e obrigava a «Depende de», custos de referência,
um aviso de revisão e uma migração (cerca de 35–50 h só nessa parte). Com escalões de quantidade o
custo continua a vir da taxa/artigo, e a relação que o Bruno descreveu («um portão de 10,2 m² leva 2 h,
um de 30 m² leva 5 h») escreve-se diretamente.

---

## 2. Como o Bruno vai usar os escalões

Exemplo: **«Portão de correr lacado»**, com Largura e Altura. Sector «Serralharia» a 23,50 €/h.

No construtor (e, depois, no passo 5 do assistente), numa linha de mão de obra:

```
 Linha "Fabrico"     Mão de obra: [Serralharia · 23,50 €/h ▾]        margem [35] %
 Como conta: ( ) uma vez  ( ) por m²  ( ) por metro …  (●) por escalões de [ m² ▾ ]

      tamanho             horas
      até    [ 15  ] m²   →  [ 2   ] h      [×]
      até    [ 30  ] m²   →  [ 5   ] h      [×]
      acima de 30 m²      →  [ 8   ] h
      [+ escalão]

  Resumo: 2 h até 15 m²; 5 h até 30 m²; 8 h acima
```

| Portão (L × A) | Área     | Escalão     | Horas | Custo (× 23,50 €) |
| -------------- | -------- | ----------- | ----- | ----------------- |
| 4000 × 2550 mm | 10,2 m²  | até 15 m²   | 2 h   | 47,00 €           |
| 5000 × 3000 mm | 15,0 m²  | até 15 m²   | 2 h   | 47,00 €           |
| 5000 × 3010 mm | 15,05 m² | até 30 m²   | 5 h   | 117,50 €          |
| 6000 × 5000 mm | 30,0 m²  | até 30 m²   | 5 h   | 117,50 €          |
| 8000 × 4000 mm | 32,0 m²  | acima de 30 | 8 h   | 188,00 €          |

A margem de 35 % aplica-se por cima, como em qualquer linha. Se a taxa da Serralharia passar a
25,00 €/h, todos os valores acompanham sem o Bruno mexer nos escalões.

O mesmo serve para materiais. Ex.: «Rodízios» (artigo do Odoo): por escalões de largura, até 4 m → 2 un.;
até 6 m → 3 un.; acima → 4 un.

Erros mostrados ao vivo, por baixo da tabela:

- «Os escalões têm de subir: 30 m² aparece depois de 40 m²»
- «Escreva um número em cada escalão»
- Aviso (não bloqueia): «Com as medidas permitidas a área vai de 2 a 20 m²: o escalão "acima de 30 m²"
  nunca se aplica»

---

## 3. Como o Bruno vai usar o assistente

Os 6 passos aparecem por cima do editor; só se avança com o passo completo; voltar atrás é livre.

```
 Portão de correr lacado · versão 1 (rascunho)                  [Ver como o cliente ↗]
 ───────────────────────────────────────────────────────────────────────────────────
  ✓1 Produto  ✓2 Medidas  ✓3 Escolhas  (4) Materiais  🔒5 Mão de obra  🔒6 Rever
 ───────────────────────────────────────────────────────────────────────────────────
```

| Passo                 | O Bruno faz                                                                      | Completo quando                                                          |
| --------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| 1 Produto             | nome, categoria, imagem, descrição                                               | nome e categoria (imagem e descrição são avisos, como hoje)              |
| 2 Medidas             | medidas (mín., máx., passo, papel Largura/Altura) e números                      | todas válidas; zero medidas aceita (nota «preço não depende do tamanho») |
| 3 Escolhas do cliente | divisões de escolha e sim/não, com os valores                                    | cada escolha com ≥ 1 valor; zero escolhas aceita                         |
| 4 Materiais           | o que leva sempre e o que leva cada escolha; como conta (incl. escalões)         | sem erros de linha (margens por decidir passam para o 6)                 |
| 5 Mão de obra         | horas por sector, sempre ou por escolha; como conta (incl. escalões)             | idem; o produto tem ≥ 1 linha de custo entre 4 e 5                       |
| 6 Rever e publicar    | margens por decidir, regras (combinações impossíveis), avisos, exemplo, publicar | zero bloqueios do `checkVersion`                                         |

Exemplo do passo 2 com um erro que bloqueia (usa a validação do passo feita a 2026-11-26):

```
  Altura   papel [Altura ▾]  mín [1000]  máx [2505]  passo [10] mm
           ✖ O máximo 2505 nunca é aceite (o último valor aceite é 2500).
                         Falta: corrigir Altura   [ Seguinte: Escolhas → ] (desativado)
```

Abrir `?passo=5` à mão com o passo 2 incompleto volta ao passo 2 com «Para chegar a Mão de obra,
complete primeiro: Medidas».

Passo 6:

```
  Margens por decidir (1)                                            ✖ bloqueia
   Fabrico (Serralharia)           margem [   ] %            [Corrigir → passo 5]
  Combinações impossíveis (regras)
   Se Motorização = Motorizado e Largura > 7000 → «Motor só até 7 m»   [editar]
  Convém ver antes de publicar                                     ⚠ não bloqueia
   Falta a imagem do produto                                [Corrigir → passo 1]
  Exemplo  5000 × 2000, Lacado
   Fabrico   10 m² → 2 h × 23,50 €  +35 %
   …
  [Ver como o cliente ↗]                               [ Publicar versão 1 ]
```

Um produto **já publicado** abre com todos os passos acessíveis, só de leitura, e o botão «Fazer
alterações» (novo rascunho), como hoje.

### Vista do comprador

```
 ┌──────────────────────────────────────────────────────────────────────────────┐
 │ PRÉ-VISUALIZAÇÃO · versão 1 (rascunho) · só a equipa vê   [Voltar ao backoffice] │
 └──────────────────────────────────────────────────────────────────────────────┘
  Loja / Portões de correr
  PORTÃO DE CORRER LACADO
  Largura [5000] mm   Altura [2000] mm   Cor (●Preto)(Cinza)
                                                     1 234,56 € c/ IVA
  [ Pré-visualização: não se adiciona ao carrinho ]  (desativado)
```

- Abre noutro separador em `/pt/pre-visualizar/{versionId}`, com o layout escuro real e o preço ao
  vivo do rascunho. Atualiza ao voltar ao separador.
- Nos passos 1–3 a faixa diz «Ainda sem preço: faltam materiais ou mão de obra».
- Sem sessão → login e regresso; com sessão sem ser admin → 404.

---

## 4. Desenho técnico

### 4.1 Motor: função `escaloes` (`src/lib/pricing/expression.ts`, puro)

Nova função no parser (a lista `FUNCTIONS`, `expression.ts:10`), ao lado de `min`, `max`, `ceil`:

```
escaloes(x; até1; q1; até2; q2; …; qAcima)
```

- Número de argumentos **ímpar e ≥ 3** (validado no parse, com mensagem em PT).
- Avaliação: percorre os pares por ordem e devolve o primeiro `qN` com `x ≤ atéN` (inclusivo); se
  nenhum, devolve `qAcima`. Nunca falha por falta de escalão.
- Comparação com tolerância de float igual à de `snapToInteger` (`expression.ts:218`, `1e-9`):
  `x ≤ até + 1e-9`. Ex.: uma área que dê 14,999999999999998 ou 15,000000000000002 conta como 15.
- No Avançado, os argumentos podem ser expressões; a ordem dos «até» é verificada no construtor (Zod),
  não no parser. A semântica é «o primeiro que serve», documentada no comentário.

O resto do motor (`calculate.ts`) **não muda**: a linha continua a ser quantidade × custo unitário ×
(1 + margem). O snapshot (`PricedLine.quantity`) guarda a quantidade já resolvida (ex.: `"5.00000000"`)
e a versão da fórmula fica referida como hoje, por isso a auditoria mostra que escalão se aplicou.

### 4.2 Construtor (`src/lib/pricing/builder.ts`, puro)

```ts
export type LinearSpec = { mode?: undefined; basis: Basis; factor: string; fixed: string };
export type TierBasis = Exclude<Basis, "one">; // area | width | height | perimeter
export type TierSpec = {
  mode: "tiers";
  basis: TierBasis;
  bands: { upTo: string; quantity: string }[]; // 1..20, decimais com ponto, «até» a subir
  above: string; // quantidade acima do último «até»
};
export type BuilderSpec = LinearSpec | TierSpec;
```

- As linhas existentes não têm `mode`, por isso são lineares sem migração de dados.
- `builderExpression(spec)`: para escalões gera `escaloes(L * H; 15; 2; 30; 5; 8)` a partir de
  `BASIS_EXPR` (`builder.ts:20`) e passa pelo `parseExpression` como hoje.
- `describeQuantity(spec, unit)`: «2 h até 15 m²; 5 h até 30 m²; 8 h acima».
- `tierSpecSchema` (Zod): `basis` em `TierBasis`; 1 a 20 escalões; `upTo` > 0 e estritamente a subir;
  quantidades ≥ 0; números com `parseBuilderNumber` (vírgula ou ponto, até 4 casas).
- `tierRange(basis, bounds)`: intervalo possível da base a partir dos mín./máx. das medidas (ex.: área =
  mínL × mínA … máxL × máxA), para o aviso «este escalão nunca se aplica».
- `BASIS_NEEDS` (`builder.ts:29`) continua a valer: escalões por m² precisam de Largura e Altura.

### 4.3 Servidor e actions

- `src/server/catalog/builder.ts`: `CostInput.spec` passa a `BuilderSpec`; `checkCost` (`:634`) usa
  `spec.basis` nos dois modos, por isso só muda o tipo. A gravação (`:689`, `:715`) já usa
  `builderExpression`. A cópia de divisões e o `createDraftFrom` copiam `builder` e `quantity_expr` como
  hoje.
- `src/app/admin/produtos/builder-actions.ts` (`:186-197`): o payload aceita `mode: "tiers"` com
  `bands` e `above`, validado com `tierSpecSchema`; mensagens em PT («Escreva os escalões a subir»).
- `src/server/catalog/rules.ts` (`checkVersion`): para cada linha com escalões, aviso (não bloqueio)
  quando um escalão nunca se aplica com as medidas permitidas (`tierRange`). Os bloqueios que já existem
  continuam (medida em falta → `BASIS_NEEDS`; expressão inválida → `validateFormula`).

### 4.4 UI do construtor (`src/app/admin/produtos/[id]/builder.tsx`)

- No seletor «Como conta» (`:200-238`) entra «por escalões de [m² | largura | altura | perímetro]».
- Tabela de escalões: «até» + quantidade por linha, «acima de X» fixo no fim, `[+ escalão]`, `[×]`.
  Erros do `tierSpecSchema` ao vivo; aviso de escalão que nunca se aplica.
- Mudar de linear para escalões (ou ao contrário) mantém o artigo/sector e a margem; só troca a
  quantidade. Ao passar a escalões, propõe um escalão inicial com a quantidade atual.
- O preço de exemplo (`sample-price.tsx`) já recalcula com a fórmula nova; nada a fazer.
- Vista Avançado: a linha mostra `escaloes(...)` e pode ser editada como fórmula (deixa de ter
  `builder`, como qualquer edição avançada hoje).

### 4.5 Assistente (`/admin/produtos/[id]?passo=1..6`)

- Puro `src/app/admin/produtos/[id]/wizard.ts`: `WIZARD_STEPS`, `stepParam`
  (`z.coerce.number().int().min(1).max(6).catch(1)`), `wizardProgress(input) → { steps, reachable }`,
  `problemStep(problem)`. O progresso não se guarda: recalcula-se em cada pedido.
- **Invariante:** um passo só bloqueia com o que o `checkVersion` bloqueia (teste de paridade).
- Mapeamento: medida/número → 2; escolha/sim-não → 3; linha material/componente/externo → 4; mão de
  obra → 5; regras, margens por decidir, imagem, descrição → 6.
- `page.tsx` (1600+ linhas) **não é refeito**: fica como vista `?vista=avancado`. O assistente é um ramo
  novo (`wizard-view.tsx`) que reutiliza as secções do construtor (`MeasuresStep`, `ChoicesStep`,
  `CostsStep({ source })`, exportadas de `builder.tsx`), o bloco de regras e o de publicar.
- `section-nav.tsx` ganha `current`, `hrefOf` e `locked`; rodapé com «Anterior» / «Seguinte»
  (desativado com «Falta: …»).
- Passo 6: margens por decidir tiradas do **modelo de preço** (como o `checkVersion`), não de
  `formula_lines.margin === null`; cada problema com «Corrigir → passo N».
- `novo/page.tsx` mostra os 6 passos; `createProductAction` redireciona para `?passo=1`.

### 4.6 Vista do comprador

- `src/server/store/catalog.ts`: extrair `buildConfigurator(versionId, locale)` e
  `priceVersion(versionId, input, locale)` do código de `getStoreProduct`/`priceConfiguration`.
  **`priceConfiguration(productId, …)` mantém a assinatura**: carrinho e encomenda continuam presos à
  versão publicada; nenhum caminho com `versionId` chega lá.
- `src/app/[locale]/(loja)/pre-visualizar/[versao]/page.tsx`: `force-dynamic`, `noindex`,
  `requireAdmin`, `versao` validado com Zod (uuid), faixa de pré-visualização.
- `pre-visualizar/actions.ts`: `previewQuoteAction` verifica `role === 'admin'` **em cada chamada** (os
  ids de server actions são públicos) e devolve só os totais, nunca a decomposição de custos.
- `src/components/shop/configurator.tsx`: props opcionais `quote` e `canAddToCart` (por omissão, o
  comportamento de hoje). O markup do produto passa para `product-view.tsx`, partilhado com a página
  pública, para não divergirem.
- Botão «Ver como o cliente» no cabeçalho do editor, em todos os passos.

---

## 5. Validação e casos-limite

| Caso                                                         | Comportamento                                                         |
| ------------------------------------------------------------ | --------------------------------------------------------------------- |
| Área exatamente no «até» (15 m²)                             | conta no escalão «até 15»                                             |
| Área 15,05 m²                                                | escalão seguinte                                                      |
| Erro de float (14,999999999999998 ou 15,000000000000002)     | conta como 15 (tolerância 1e-9)                                       |
| Acima do último «até»                                        | quantidade «acima»; nunca falha                                       |
| «até» fora de ordem ou repetido                              | o construtor recusa ao gravar, com mensagem                           |
| Escalão que nunca se aplica com as medidas permitidas        | aviso na validação; deixa publicar                                    |
| Escalões por m² sem Largura ou Altura marcadas               | bloqueio (já existe, `BASIS_NEEDS`)                                   |
| Medida apagada depois de criar os escalões                   | expressão inválida → bloqueio ao publicar (já existe)                 |
| Quantidade 0 num escalão                                     | válido (ex.: «até 2 m² não leva reforço»)                             |
| Escalões numa escolha (só para «Motorizado»)                 | funciona: é a mesma linha de custo por valor                          |
| Taxa do sector ou custo do Odoo muda                         | o preço acompanha; orçamentos válidos (30 dias) mantêm o preço antigo |
| Orçamento antigo feito antes dos escalões                    | snapshot igual ao de hoje; nada muda                                  |
| Linha com escalões aberta no Avançado                        | mostra `escaloes(...)`; editar passa a fórmula livre                  |
| Assistente: passo pedido à frente do possível                | redireciona para o primeiro passo incompleto, com aviso               |
| `passo` inválido (`abc`, 0, 9)                               | passo 1 ou o primeiro incompleto, sem erro 500                        |
| Pré-visualização sem sessão / sem ser admin                  | login / 404                                                           |
| `addToCartAction` chamada à mão a partir da pré-visualização | usa a versão publicada, ou `not_found`                                |

---

## 6. Testes

**Vitest**

- `tests/unit/expression.test.ts` (acrescentar): `escaloes(10,2; 15; 2; 30; 5; 8)` → 2; com 15 → 2;
  com 15,05 → 5; com 30 → 5; com 32 → 8; com 14.999999999999998 → 2; com 15.000000000000002 → 2;
  `escaloes(5; 3)` → erro de número de argumentos; `escaloes(L * H; 15; 2; 8)` com L = 4 e H = 2,55 → 2;
  `variablesOf` devolve L e H.
- `tests/unit/pricing-builder.test.ts` (acrescentar): `builderExpression` de
  `{ mode: "tiers", basis: "area", bands: [{ upTo: "15", quantity: "2" }, { upTo: "30", quantity: "5" }], above: "8" }`
  → `"escaloes(L * H; 15; 2; 30; 5; 8)"`; vírgulas decimais; `describeQuantity` → «2 h até 15 m²; 5 h
  até 30 m²; 8 h acima»; `tierSpecSchema` recusa «até» a descer, repetidos, negativos, 0 escalões e 21
  escalões; `LinearSpec` sem `mode` continua igual (regressão); `tierRange` para área com L 2000–6000 e
  A 1000–5000 → 2–30 m².
- `tests/unit/pricing.test.ts` (acrescentar): portão 4000 × 2550, linha de mão de obra
  `escaloes(L * H; 15; 2; 30; 5; 8)` a 23,50 €/h, margem 0,35 → `quantity "2.00000000"`,
  `costCents 4700`; com 6000 × 5000 → `costCents 11750`; snapshot com a forma de hoje.
- `tests/unit/wizard.test.ts`: só nome + categoria → `reachable 4`; Altura 1000–2505/10 → `reachable 2`;
  escolha sem valores → `reachable 3`; zero linhas de custo → `reachable 5`; margem por decidir →
  `reachable 6`; imagem em falta não bloqueia; paridade com o `checkVersion` em 10 casos; `stepParam`:
  «3» → 3, «abc»/«0»/«9» → 1.
- `tests/unit/preview-action.test.ts`: sem sessão → `null`; cliente → `null`; id inválido → `null`;
  admin → só totais, sem `pricing`.

**Playwright**

- `tests/e2e/tiers.spec.ts`: cria o portão com Largura/Altura e a linha «Fabrico» por escalões de m²;
  publica; na loja, 4000 × 2550 e 6000 × 5000 dão preços diferentes e iguais aos do teste unitário.
- `tests/e2e/preview.spec.ts`: admin vê a faixa e um preço; botão do carrinho desativado e contador
  igual; sem sessão → login; cliente → 404.
- `tests/e2e/wizard.spec.ts`: produto novo, `?passo=4` volta ao passo 1 com «complete primeiro».

---

## 7. Plano de execução

Ordem: motor e testes antes de qualquer UI (regra do `CLAUDE.md`). Antes de cada commit:
`pnpm format:check && pnpm lint && pnpm typecheck && pnpm test` (e `pnpm test:e2e` quando se mexe em
páginas). Commits em português.

| #   | Etapa                                                      | Horas     | Commit                                                 |
| --- | ---------------------------------------------------------- | --------- | ------------------------------------------------------ |
| E0  | Mostrar ao Bruno (construtor + mockups) e fechar perguntas | 1,5–2     | `docs: respostas do Bruno sobre escalões e assistente` |
| E1  | Função `escaloes` no motor + testes                        | 2–3       | `feat: escalões nas expressões do motor de preços`     |
| E2  | `TierSpec`, `builderExpression`, Zod, `tierRange` + testes | 2–3       | `feat: escalões no modelo do construtor`               |
| E3  | Servidor, actions e aviso no `checkVersion`                | 2–3,5     | `feat: gravar e validar escalões`                      |
| E4  | UI dos escalões no construtor atual                        | 4–6       | `feat: editor de escalões no construtor`               |
| E5  | Verificação no browser + e2e dos escalões                  | 1,5–2,5   | `test: e2e dos escalões`                               |
|     | **Escalões (utilizáveis já no construtor atual)**          | **13–20** |                                                        |
| E6  | Esqueleto do assistente (`wizard.ts`, navegação, cadeados) | 7–11      | `feat: esqueleto do assistente de produto`             |
| E7  | Passos 1, 2 e 3                                            | 4–7       | `feat: passos produto, medidas e escolhas`             |
| E8  | Passos 4 e 5 (reutiliza o editor de escalões de E4)        | 6–10      | `feat: materiais e mão de obra no assistente`          |
| E9  | Passo 6 (margens do modelo, regras, avisos, publicar)      | 4–7       | `feat: rever e publicar no assistente`                 |
|     | **Assistente**                                             | **21–35** |                                                        |
| E10 | Vista do comprador                                         | 6–9       | `feat: ver como o cliente com o rascunho`              |
| E11 | E2E do assistente e da pré-visualização                    | 2–3       | `test: e2e do assistente e da pré-visualização`        |
| E12 | `docs/estado.md` e `CLAUDE.md` (decisão nova)              | 0,5–1     | `docs: estado com escalões e assistente`               |
|     | **Subtotal**                                               | **44–70** |                                                        |
|     | Reserva de integração                                      | 4–6       |                                                        |
|     | **Total**                                                  | **48–76** |                                                        |

Critérios de «feito» por etapa:

- **E1:** os casos da secção 6 passam; `lib/pricing` continua sem importar `@/server` nem `@/db`.
- **E2:** `builderExpression` gera a fórmula esperada; todos os testes antigos verdes sem mudar
  expectativas.
- **E3:** gravar escalões a descer é recusado com mensagem; o produto de teste publica; o aviso de
  escalão inútil aparece e não bloqueia.
- **E4:** a linha «Fabrico» cria-se só com o teclado; o preço de exemplo muda ao atravessar 15 m²;
  funciona a 390 px.
- **E5:** na loja os dois portões dão os preços do teste unitário.
- **E6–E9:** os critérios da secção 3; o Avançado continua igual; produto publicado abre só de leitura.
- **E10:** preço do rascunho ao vivo; carrinho desativado; login/404; a loja pública não muda.

**Os escalões (E1–E5) ficam utilizáveis logo**, no construtor atual, antes do assistente. Se as horas
apertarem, o assistente pode ficar para depois sem perder os escalões.

### Cortes possíveis (por ordem)

1. E2E do assistente (manter o da pré-visualização e o dos escalões): −1 a 1,5 h.
2. Aviso «escalão nunca se aplica» (`tierRange`): −1 a 1,5 h.
3. Edição de margens no passo 6 só com «Corrigir», sem campo no próprio passo: −1,5 a 2,5 h.

---

## 8. Riscos e o que fica de fora

**Antes de começar (decisão do Rodrigo):**

- **Saldo de horas da fase 1.** O `docs/estado.md` não regista as horas já gastas das 210 h. Os
  escalões (13–20 h) são um pedido do Bruno (ponto 5 da reunião de 30/10, que ficou pendente); o
  assistente e a vista do comprador são uma melhoria pedida pelo Rodrigo. Decidir se entram como
  acréscimo, troca de âmbito ou custo próprio.

| Risco                                           | Mitigação                                                                                      |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Limites do escalão mal interpretados (até = ≤?) | «até» inclusivo, escrito por extenso na UI («até 15 m²», «acima de 15 m²»); testes nos limites |
| Erros de float na área                          | tolerância 1e-9, igual à de `ceil`/`floor`; testes com os dois lados                           |
| UI do assistente derrapa                        | não refazer `page.tsx`; reutilizar as secções do construtor; escalões já feitos em E4          |
| Assistente e `checkVersion` divergem            | função pura comum e teste de paridade                                                          |
| Rascunho entra no carrinho                      | `priceConfiguration(productId)` sem `versionId`; teste e e2e                                   |
| `previewQuoteAction` chamada por POST direto    | verificação de papel em cada chamada; nunca devolve custos                                     |

**Fica de fora:**

- **Escalões em €** e o **aviso de revisão** da versão anterior: deixam de ser precisos.
- **Escalões a duas medidas** ao mesmo tempo (ex.: largura e altura em separado): usar m² ou perímetro;
  se faltar, o Avançado permite `escaloes(...)` com qualquer expressão.
- **Escalões por outras medidas** além de L e H (ex.: comprimento de uma escada) no construtor: só no
  Avançado. Se o Bruno precisar, acrescenta-se como base (+2–3 h).
- **Refazer o `page.tsx`**: não entrega nada ao Bruno e é o maior risco de regressão.

---

## 9. Perguntas para o Bruno

1. **Escalões.** «Um portão de 10,2 m² leva 2 h e um de 30 m² leva 5 h.» Quais são os escalões reais
   para um portão de correr (até quantos m² → quantas horas)? E para uma guarda e uma escada?
2. **Base.** Pensa nos escalões por **m²**, por **largura** ou por **perímetro**? Muda de produto para
   produto?
3. **Outras medidas.** Há produtos em que os escalões dependem de outra medida (ex.: n.º de degraus,
   comprimento de uma escada)?
4. **Materiais.** Além das horas, há materiais que vão por escalões (ex.: n.º de rodízios conforme a
   largura)?
5. **Imagem.** Pode avançar no assistente sem foto e só ser avisado antes de publicar (como hoje)?
6. **Produtos sem medidas ou sem mão de obra.** Há produtos de tamanho único ou só revenda (ex.: motor
   avulso)? O assistente aceita-os; é só para confirmar.
