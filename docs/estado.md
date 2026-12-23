# Estado do projeto — passagem de contexto

> Documento vivo, **importado pelo `CLAUDE.md` em todas as sessões: tem de ficar abaixo de ~60 mil caracteres** (o limite de leitura é 150 mil).
> **Registar cada alteração nova logo que é feita, no mesmo commit:** aqui, em «Retomar aqui», um resumo de 2 a 4 linhas
> (o que mudou, onde está no código, o que falta); o detalhe (como foi feito, ensaios, desvios, armadilhas pequenas) vai para
> **[`docs/historico.md`](historico.md)**, que não é importado e se lê quando for preciso (`grep` pelo nome da peça).
> Quando «Retomar aqui» passar de ~15 entradas, as mais antigas saem daqui (o detalhe já está no histórico).
> O `CLAUDE.md` tem o contexto de negócio, as decisões e as regras; este ficheiro tem
> **o que já está feito, como está feito e o que falta**. Última atualização: 2026-12-22.

---

## 1. Resumo rápido (ler isto primeiro)

> Atualizado a **2026-12-22**. A fase 1 está quase toda feita: backoffice completo (assistente de produto de 6 passos,
> opções com preço, escalões, «Ver como o cliente», fotografias, modelo 3D com peças), loja de ponta a ponta até à
> encomenda, SEO, 3D e uma **demonstração na Vercel** para o Bruno (contas do Rodrigo, temporária). Falta sobretudo o que
> depende do Bruno: Odoo real, contas em nome da Habinox, fotografias, GLB finais e textos legais.
> Detalhe de cada peça em [`docs/historico.md`](historico.md); o resto em `git log`.

### Retomar aqui (última sessão: 2026-12-23)

Resumos; o detalhe de cada entrada está em `docs/historico.md` (secção «Registo das sessões», pelo mesmo título).

- **2026-12-23, aspeto da vista do produto e do 3D** (pedido do Rodrigo: «muito feio»): as pílulas «Fotografias / Desenho / 3D» passaram a separadores em mono com traço âmbar (`configurator.tsx`); no 3D, os controlos passaram a botões redondos com ícone no canto inferior direito (rodar sozinho, aproximar, afastar, repor vista, ecrã inteiro), dica que desaparece ao primeiro toque e linha âmbar a carregar (`model-viewer.tsx`). Textos nas 7 línguas.
- **2026-12-23, guião da caixa de correio para a apresentação da fase 1:** `docs/exemplo-caixa-correio.md`, o percurso categoria → subcategoria → produto → publicar → loja, para fazer com o Bruno. Ensaiado na demonstração, com os preços certos (desde 88,74 €); a demonstração ficou como estava. Na demonstração, os emails só chegam ao Rodrigo (Resend sem domínio), mas o backoffice diz «cliente avisado» na mesma: **por corrigir**.
- **2026-12-22, página «A minha conta» refeita** (pedido do Rodrigo: «está mal feita»): saudação com o primeiro nome sobre a escada iluminada da página inicial (pedido do Rodrigo: «muito preta»), encomendas com miniatura, nome do produto e a linha de fabrico dos emails, conta vazia com as famílias da loja e a privacidade recolhida numa linha no fim. O contacto comercial **continua opcional** (decidido com o Rodrigo: o RGPD não deixa torná-lo obrigatório; termos e privacidade já são obrigatórios no registo). Depois: «Os seus orçamentos» (o carrinho da conta), coluna «Precisa de ajuda?» grelha das famílias sem lugares vazios (`sections.tsx`), famílias numa secção própria «Veja outros produtos» e fotografia do produto em cada linha do carrinho. «Sair» passou para o cabeçalho (loja e página inicial, `src/components/shop/sign-out-button.tsx`) e saiu do topo da conta. `src/app/[locale]/(loja)/conta/page.tsx`; etapas partilhadas com os emails em `CUSTOMER_STAGES` (`src/lib/orders/state.ts`).
- **2026-12-17, «Preço desde»** (`eae2a79`): cartão da loja, lista do backoffice e JSON-LD (`AggregateOffer`) mostram o preço com IVA da versão publicada com as medidas no mínimo e o que vem escolhido. Regra pura em `startingInput` (`src/lib/pricing/from-price.ts`), cálculo ao ler em `fromPriceCents` (`src/server/store/catalog.ts`). **Mostrar ao Bruno** se prefere outra regra.
- **2026-12-17, envios grandes direto para o R2** (`3275687`, `d2220f4`): o browser pede endereço assinado a `POST /admin/envios` e envia com `PUT` para `envios/`; o servidor confirma e trata como antes (`takeStagedFile`). `.glb` servidos por redirecionamento assinado. Corrigido o 411 do `put` do R2 na Vercel. **Precisa no bucket da Habinox:** regra CORS (`PUT`/`GET`/`HEAD`, `content-type`) e ciclo de vida a apagar `envios/` com mais de 1 dia (já feitas no `habinox-demo`).
- **2026-12-17, cor do 3D por peça («Leva a cor»)** (`95f4667`): o GLB do TopSolid não leva acabamentos; a cor passou a ir por peça, escolhida na tabela «Peças do modelo» (`products.model_paint`, migração `0016`). Visualizador pinta por nó do glTF (`paintedNodes`).
- **2026-12-17, peças do modelo 3D no passo 1** (`3e5352d`): lista de perfis, chapas e peças lida dos limites do glTF (`src/lib/glb-parts.ts`), guardada em `products.model_info` (migração `0015`). Armadilha: depois de uma migração, reiniciar o `pnpm dev`.
- **2026-12-17, ideia guardada (não feita): agente que monta o produto a partir do modelo 3D.** Fora da fase 1, 45–55 h, a combinar com o Bruno. Plano, riscos, modelos do Bruno (`Montagem.1/2/3`) e regras do portão de batente no histórico. Falta pedir ao Bruno rodas mais simples no `Montagem.3`.
- **2026-12-17, passagem para o produto sem espera e servidor em Frankfurt:** `vercel.json` com `"regions": ["fra1"]` (BD na Neon em Frankfurt); a fotografia levanta-se logo no clique (`product-card.tsx`, `product-lift`/`product-veil`) e é pré-carregada ao apontar o cartão.
- **2026-12-16, animações da loja:** página inicial ↔ categoria ↔ subcategoria (`categoria-capa`), categoria → produto (`produto-foto`, 2,2 s), voo para o carrinho e carrinho do topo clicável (`fly-to-cart.ts`). Armadilha: as animações `enter`/`exit` da `ViewTransition` não disparam aqui; só nomes partilhados animam.
- **2026-12-16, demonstração na Vercel:** https://habinox-demo.vercel.app, nas contas do Rodrigo (Vercel Hobby, Neon, R2 `habinox-demo`, Resend sem domínio), `ERP_ADAPTER=fake`, `NEXT_PUBLIC_APP_ENV=staging`. Deploy com `npx vercel deploy --prod`; variáveis em `.env.demo`. **Trocar** a password da Neon, o token do R2 e a chave do Resend (passaram pela conversa). Como desligar: no histórico.
- **2026-12-16, ensaio manual da hotte:** produto montado só pelo backoffice, 6 casos de preço certos; passo a passo para o Bruno em `docs/exemplo-hotte.md`. O ERP de teste ganhou `CHI15`, `MEX800`, `LEDK`.
- **2026-12-16, várias fotografias por produto:** galeria na loja (`photo-gallery.tsx`) e no passo 1 (`product-photos-field.tsx`), tabela `product_images` (migração `0014`); sem versões, mudam logo.
- **2026-12-16, ficha do material** (`/admin/materiais/[id]`): custo, margem editável, «Usado em» e histórico de custos (`src/lib/cost-history.ts`).
- **2026-12-16, visualizador 3D:** pílulas «Desenho/3D», three só ao clicar (`model-viewer.tsx`), envio do GLB no passo 1 (`/admin/modelos`, Draco recusado, até 40 MB). `/admin/modelos` e `/admin/imagens` fora do matcher do `proxy.ts` (cortava o corpo aos 10 MB). Falta: GLB final do Bruno; «abrir o portão» por decidir.
- **2026-12-16, SEO básico:** `sitemap.ts`, `robots.ts` (fora de produção não indexa nada), canónico e `hreflang`, Open Graph, JSON-LD. Regras em `src/lib/seo.ts`.
- **2026-12-16, arquivar produtos** (`7b9cb62`) **e fim das regras da biblioteca** (`39fe75a`, migração `0013`): as combinações impossíveis ficam no passo 6 do produto.
- **2026-12-16, logótipo «HABINOX®» em Fraunces** (`wordmark.tsx`) e favicon. Armadilha: o `.ico` tem de levar PNG RGBA (com RGB o Next dá 500).
- **2026-12-15, Mac novo e guia do backoffice** (`cd1acd0`, `/admin/guia`, conteúdo em `src/app/admin/guia/content.tsx`): **se um botão mudar de nome, atualizar o guia**.
- **Antes (2026-11-26 a 2026-11-30):** catálogo refeito pela ordem de trabalho, escalões, assistente e «Ver como o cliente»; detalhe no histórico.

### Onde estamos

- **Fase 1 em curso e bem avançada.** A reunião de 30/10 com o Bruno fechou as decisões (`docs/reuniao-2026-10-30.md`) e a fase 1 arrancou a 2026-11-04. O fluxo completo já funciona localmente, **de ponta a ponta**:
  **backoffice** (materiais do ERP → margens → mão de obra → opções e regras → categorias → produto com fórmula → validar → publicar) → **loja** (página inicial com a cena, categorias, configurador com preço ao vivo) → **carrinho** (orçamento guardado 30 dias) → **entrar** → **finalizar pedido** → **encomenda** (emails, estado, histórico) → **backoffice de encomendas** e **"As minhas encomendas"**.
- **Sem deploy a sério:** produção e staging esperam pelas contas Vercel/Neon/Resend/R2 em nome da Habinox. Há só a **demonstração temporária** nas contas do Rodrigo (https://habinox-demo.vercel.app, ver «Retomar aqui»).
- **Ver a funcionar num PC novo:** seguir a secção 5, depois `pnpm db:demo` (carrega um portão de correr de demonstração) e abrir http://localhost:3000/pt. Entrar no backoffice (`/admin`) com o `SEED_ADMIN_EMAIL`/`SEED_ADMIN_PASSWORD` do `.env.local`. `pnpm db:demo:clean` apaga a demonstração.
- **Cliente:** marca **HABINOX®** (não "Abinox"), Bruno Miguel Freitas, Lda, Núcleo Industrial de Antas, 4740-016 Antas, **Esposende**. Domínio `habinox.pt`, email `geral@habinox.pt`.
- **Repositório:** `github.com/RodrigoCorreia23/Habinox`, ramo `main`, CI verde (formatação, lint, tipos, migrações `0000`–`0013`, 360 testes unitários, build, 6 e2e).

### Decisões que mudaram desde o plano original (já no `CLAUDE.md`)

- **ERP = Odoo** (Odoo Online, API JSON-2, só no plano Custom), em vez do PHC GO. O Bruno regista os artigos; não há dados de teste. Lista de campos para ele: `docs/odoo-artigos.md`.
- **Sem produtos-piloto:** o Bruno cria tudo de raiz no backoffice.
- **Margem sobre o custo, por item:** `preço = custo × (1 + margem)`; cada material, componente e sector tem a sua; `null` = por decidir e bloqueia a publicação. Componentes (motores…) são artigos do ERP.
- **Línguas:** BD com texto por língua (`jsonb`, `src/lib/localized.ts`); lançamento só em PT; 7 línguas no fim (PT, EN, DE, FR, IT, ES, NL), traduzidas pelo Rodrigo.
- **Página inicial na fase 1, sem acréscimo**, igual ao artefacto/protótipo (`docs/site-inicial/`).

### Fase 1 — ponto de situação

| Área                                                                                                                                                                                 | Estado                                                    | Onde                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- | ---------------------------------------------------- |
| Dinheiro, IVA, percentagens                                                                                                                                                          | ✅                                                        | `src/lib/money/`, `src/lib/percent.ts`               |
| Motor de preços (expressões sem `eval`, variáveis, linhas, margem por item, consumíveis)                                                                                             | ✅                                                        | `src/lib/pricing/`                                   |
| Opções e regras (`restrict`/`hide`/`require`/`forbid`, ordem)                                                                                                                        | ✅                                                        | `src/lib/options/`                                   |
| Schema e migrações (catálogo, ERP, orçamentos, carrinho, encomendas, consentimentos)                                                                                                 | ✅                                                        | `src/db/schema/`, migrações `0000`–`0005`            |
| Sincronização do ERP (cópia local, histórico, desaparecidos)                                                                                                                         | 🟡 só com o adaptador **fake**                            | `src/server/sync/odoo/`                              |
| Backoffice: materiais e margens, mão de obra, opções e regras da biblioteca, categorias, produtos (opções, regras, fórmula, preço de exemplo, validar/publicar, versões), encomendas | ✅                                                        | `src/app/admin/`                                     |
| Página inicial (cena da casa: loja ↔ apresentação ↔ entrar, como o artefacto)                                                                                                        | ✅                                                        | `src/app/[locale]/(inicio)/`                         |
| Loja: categoria, configurador com preço ao vivo (custos nunca saem do servidor)                                                                                                      | ✅                                                        | `src/app/[locale]/(loja)/loja/`, `src/server/store/` |
| Carrinho (cookie, orçamentos 30 dias, junta-se à conta ao entrar)                                                                                                                    | ✅                                                        | `src/server/store/cart*.ts`                          |
| Finalizar pedido, encomendas, máquina de estados, emails, "As minhas encomendas"                                                                                                     | ✅                                                        | `src/server/orders/`, `src/lib/orders/`              |
| Termos, privacidade, cookies                                                                                                                                                         | 🟡 rascunho para jurista; faltam NIPC, matrícula, capital | `src/content/legal/`                                 |
| Imagens de categorias e fotografias dos produtos (galeria; envio, mínimo, ponto de foco); R2                                                                                         | 🟡 feito com armazenamento local; falta o R2              | `src/server/catalog/images.ts`                       |
| Visualizador 3D (GLB do TopSolid)                                                                                                                                                    | 🟡 feito com um portão de teste; falta o GLB real         | `src/components/shop/model-viewer.tsx`               |
| Adaptador Odoo real                                                                                                                                                                  | ⬜ à espera do plano Custom e dos artigos                 | —                                                    |
| Deploy (staging/produção), cron diário do ERP                                                                                                                                        | ⬜ à espera das contas                                    | —                                                    |
| Limite de pedidos nas ações públicas (orçamento, carrinho, encomenda)                                                                                                                | ✅                                                        | `src/server/rate-limit/`                             |
| Jobs do cron: limpar carrinhos e limites, expirar encomendas, `vercel.json`                                                                                                          | ✅ expiração desligada até o Bruno dar o prazo            | `src/server/jobs/`, `vercel.json`                    |
| Registo e passwords no visual escuro, consentimentos no registo, 404                                                                                                                 | ✅                                                        | `src/components/auth/`                               |
| Emails em HTML                                                                                                                                                                       | ✅ falta testar em clientes reais (Resend)                | `src/server/email/`                                  |
| Traduções (7 línguas), seletor, emails por língua, traduções do catálogo                                                                                                             | ✅ produção só PT até aprovação                           | `messages/`, `/admin/traducoes`                      |
| Tradução automática do catálogo com o Claude                                                                                                                                         | ✅ falta a `ANTHROPIC_API_KEY` da Habinox                 | `src/server/translation/`                            |
| Redesenho do backoffice ("Ficha de fabrico")                                                                                                                                         | ✅                                                        | `src/components/admin/`                              |
| Custos e margens por produto; cores importadas do Odoo                                                                                                                               | ✅                                                        | `src/server/catalog/cost-overrides.ts`               |
| SEO básico (sitemap, robots, canónico e `hreflang`, Open Graph, JSON-LD com «Preço desde»)                                                                                           | ✅                                                        | `src/lib/seo.ts`, `src/app/sitemap.ts`               |
| Construtor de produto (divisões, base, margem por linha, copiar divisão)                                                                                                             | ✅ falta mostrar ao Bruno                                 | `src/app/admin/produtos/[id]/builder.tsx`            |

### Próximos passos sugeridos (por ordem)

0. **Mostrar ao Bruno o construtor, os escalões, o assistente e «Ver como o cliente»** (perguntas da secção 9 de `docs/plano-escaloes-assistente.md`) e ajustar ao que ele disser. Antes disso, fazer os commits por etapa (secção 7 do plano).
1. **Visualizador GLB** quando chegarem os ficheiros do TopSolid.
2. **Deploy** quando houver contas; depois o **adaptador Odoo real**.
3. Fase 1B (pagamentos) só depois de fechar a fase 1.

### À espera do Bruno

- Odoo: **plano Custom** (sem ele não há API) e os artigos registados conforme `docs/odoo-artigos.md`.
- **Contas** em nome da Habinox: Vercel, Neon, Resend, Cloudflare R2, Anthropic (API, para a tradução automática e mais tarde o assistente). DNS do `habinox.pt`.
- **Fotografias** das obras (tamanhos em `src/lib/images.ts` e no histórico, «Imagens») — ele arranja-as.
- **GLB** de teste exportados do TopSolid.
- **NIPC, conservatória/matrícula e capital social** (páginas legais); revisão dos textos legais por jurista.
- **Números** de clientes e toneladas da página inicial (retirados por serem provisórios).
- **Cores no Odoo:** em que família estão, e se o preço do artigo da cor é a lacagem completa por m² ou só o acréscimo.
- **Lacagem, os dois lados (2026-12-16):** perguntar «O preço da lacagem que vai pôr no sistema é por m² de portão (largura × altura), já com os dois lados? E muda entre portão de barras e de chapa?». O motor conta o m² como `L × H` (um lado); se o preço não incluir os dois lados, ou variar com o enchimento, dobra-se o valor, separa-se por tipo ou usa-se uma linha `2 × L × H` no Avançado. No 3D a cor já aparece nos dois lados.
- **Pendentes da reunião:** preço fixo por intervalo de medida; regra de transporte; prazo para expirar encomendas não pagas (o job já existe, desligado: `settings.order_expiry_days`); diferença aceitável face a orçamentos reais antes de validar um produto.

### Regras de trabalho neste repositório

- Ler o `CLAUDE.md` (negócio, decisões, regras de código) e este ficheiro. Comunicar com o Rodrigo em **português de Portugal**.
- **Cada alteração nova fica registada logo que é feita** (pedido do Rodrigo a 2026-12-16), **no mesmo commit** da alteração, nunca para «o fim da sessão»: aqui, em «Retomar aqui», um resumo de 2 a 4 linhas (o que mudou, onde está no código, o commit, o que falta) e, se for o caso, na tabela da fase 1, nas armadilhas e no `DESIGN.md`; o detalhe vai para o topo de «Registo das sessões» em `docs/historico.md`. **Este ficheiro tem de ficar abaixo de ~60 mil caracteres** (é importado em todas as sessões; acima de 150 mil deixa de ser lido inteiro).
- **Commits e push só quando o Rodrigo pedir.** Mensagens em português, um commit por passo lógico, autor **Rodrigo Correia** (`git -c user.name="Rodrigo Correia" commit …`; o git desta máquina pode estar com outro nome). **Nunca** acrescentar atribuição ao Claude (nem `Co-Authored-By`, nem "Generated with").
- Antes de cada commit: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test` (e `pnpm test:e2e` se mexer em páginas). Ensaiar no browser (Playwright) o que se muda na interface.
- Dados de ensaio criados para testar: **apagá-los** no fim (`pnpm db:demo:clean`), salvo se o Rodrigo os quiser ver.
- Os Excel dos orçamentos do Bruno **não entram no git** (nomes de clientes, custos internos).

### Armadilhas conhecidas (já resolvidas, não repetir)

- **e2e deixam dados na BD local** (tudo com `e2e` no nome: categorias, produtos, opções, secções e o cliente `cliente-e2e-…@abinox.test`). Apagá-los no fim, pela ordem das chaves estrangeiras (linhas e opções da versão → versões → opções do produto → produtos → categorias → secções → sessões, contas e consentimentos do cliente → cliente). **Não usar o `db:demo:clean`**: apaga também o catálogo real.
- **Drizzle:** numa consulta sem join, as colunas dentro de subconsultas `sql` ficam sem o nome da tabela; usar consultas agrupadas à parte.
- **React 19:** `<form action>` limpa os campos depois de cada envio, mesmo com erro; no backoffice usar `submitKeepingValues` (`src/components/admin/`).
- **Preço no checkout:** a encomenda é recusada se o total não for o que o cliente viu no botão (um orçamento pode expirar entretanto).
- **drizzle-kit generate** pergunta (sem terminal interativo) quando se renomeia uma coluna: fazer em duas migrações (remover, depois acrescentar).
- **Next dev:** depois de mover rotas, apagar `.next/dev/types` se o typecheck se queixar de ficheiros que já não existem.
- **Better Auth, `signIn.email` com `callbackURL`:** a resposta traz `redirect: true` e o cliente faz `window.location.href = callbackURL` sozinho, por cima de qualquer `router.push` a seguir. Não há `disableRedirect` no login por email. O `callbackURL` faz falta (é o destino do email de verificação), por isso decidir o destino no servidor, na página de chegada (ex.: `/conta` → `/admin` para admins).
- **Passo das medidas** conta a partir do mínimo (`min + k × step`), não de 0. A validação da versão bloqueia máximos inatingíveis (`lastReachable` em `src/lib/options/step.ts`).
- **Avisos (toasts) do backoffice nos e2e:** o Radix copia cada aviso para uma região escondida para os leitores de ecrã («Avisos Modelo 3D guardado.»), por isso `getByText("…")` pode encontrar dois elementos e falhar, só às vezes. Procurar avisos com `{ exact: true }` (2026-12-17: falhou na CI no `model.spec.ts`).
- **e2e do catálogo instável localmente:** «opção, portão com medidas…» falhou duas vezes na corrida completa a 2026-12-17 (não encontra a secção acabada de criar, `createSector`) e passa sempre sozinho ou na corrida seguinte; na CI passa. Por investigar se voltar.
- **CI e o Docker Hub:** a imagem do Postgres da CI chegou a falhar três vezes ao descarregar (`authentication required`, do lado do GitHub/Docker Hub); passou a vir do espelho público da AWS (`public.ecr.aws/docker/library/postgres:17-alpine`), a mesma imagem oficial.
- **e2e contra o dev server:** localmente o Playwright reaproveita o `pnpm dev`, que compila cada página no primeiro pedido; com vários workers o `signIn` esgotava o tempo (5 falhas). Por isso `playwright.config.ts` corre em série fora da CI (`workers: 1`; `--workers=N` sobrepõe). Na CI (`pnpm start`) fica o número por omissão.
- **Rate limit do Better Auth nos e2e:** em produção (`pnpm start`, como no CI) só aceita 3 pedidos de login (e 3 de registo) por 10 s do mesmo IP; com os testes em paralelo, entrar com `signIn` de `tests/e2e/helpers.ts`, que repete.
- **Troca de nomes em massa nos documentos** (ex.: PHC → Odoo): rever as frases que já falavam dos dois («Odoo, não PHC GO» ficou «Odoo, não Odoo»).

---

## 2. O que está feito (por commit)

Passou para [`docs/historico.md`](historico.md) (secção «O que está feito, por commit»), com a fase 0 e a verificação inicial.

---

## 3. Stack e versões instaladas

| Área              | Escolha                                                                | Versão                                      |
| ----------------- | ---------------------------------------------------------------------- | ------------------------------------------- |
| Framework         | Next.js (App Router, Turbopack)                                        | 16.3.8                                      |
| UI                | React / Tailwind / shadcn/ui (Radix, preset Nova)                      | 19.2 / 4.3 / shadcn 4.21                    |
| i18n              | next-intl                                                              | 4.14                                        |
| BD                | PostgreSQL (local Docker; prod Neon) + Drizzle ORM + driver `postgres` | PG 17 / drizzle-orm 0.45 / drizzle-kit 0.31 |
| Auth              | Better Auth (adaptador Drizzle)                                        | 1.7.7                                       |
| Validação         | Zod                                                                    | 4.6                                         |
| Email             | Resend                                                                 | 6.32                                        |
| Erros             | Sentry (`@sentry/nextjs`)                                              | 11.4                                        |
| Testes            | Vitest / Playwright                                                    | 5.0 / 1.63                                  |
| Scripts TS        | tsx                                                                    | 4.23                                        |
| Runtime / pacotes | Node / pnpm                                                            | 24 / 12.9                                   |

Infra planeada (ainda não criada): **Vercel** (app + Cron), **Neon** (Postgres, branch por preview), **Cloudflare R2** (GLB, imagens, ficheiros técnicos), **Resend**, **Sentry**.

---

## 4. Como está feito — estrutura e convenções

```
src/
  app/
    [locale]/layout.tsx           root layout da loja (html/body, NextIntlClientProvider, header)
    [locale]/(inicio)/            página inicial (cena; login em #entrar)
    [locale]/(loja)/              loja, carrinho, checkout, conta, registo, recuperar-password, nova-password, 404 ([...rest])
    admin/layout.tsx              root layout do backoffice (só PT); chama requireAdmin()
    admin/page.tsx                painel placeholder; chama requireAdmin()
    api/auth/[...all]/route.ts    handler do Better Auth
    api/cron/[job]/route.ts       jobs agendados (Bearer CRON_SECRET)
  components/ui/                  shadcn (button, input, label, card, alert)
  components/auth/                AuthCard (escada + formulário), Field, FormMessage, SubmitButton, useAuthErrorMessage
  db/client.ts                    ligação Drizzle (singleton em dev, prepare:false)
  db/schema/                      auth.ts (gerado + ajustado), settings.ts, index.ts
  db/migrations/                  SQL versionado (drizzle-kit)
  env.ts                          validação Zod de TODAS as env vars do servidor
  i18n/                           routing.ts, request.ts, navigation.ts
  lib/                            log, safe-redirect, auth-client, sentry-options, fonts (Archivo + Plex), utils
  server/auth/                    auth.ts (config Better Auth), session.ts, roles.ts
  server/email/                   send.ts (Resend ou log em dev), templates.ts
  server/jobs/                    registry.ts, cron-auth.ts
  proxy.ts                        (ex-middleware no Next 16) next-intl + verificação otimista de sessão
  instrumentation*.ts, sentry.*.config.ts
DESIGN.md                         identidade visual (fonte da verdade; importado pelo CLAUDE.md)
docs/estado.md, docs/fase-0.md, docs/revisao-wireframes.md
docs/wireframes/                  14 ecrãs .dc.html + canvas.json + README
docs/design/                      mockup de referência da home (fora do Prettier)
docs/mockup/                      mockup v1 (recusado): 8 ecrãs .dc.html (claro/escuro, desktop/telemóvel) + img/ + README (fora do Prettier)
docs/mockup-v2/                   mockup v2 (aprovado): 5 ecrãs .dc.html (loja, categoria, configurador, 3D, telemóvel) + img/ + README (fora do Prettier)
public/brand/                     logótipo em SVG (completo, sem slogan, símbolo, branco)
messages/pt.json                  textos da loja (namespaces Metadata, Nav, Home, Account, Auth)
scripts/seed.ts                   cria/promove admin (idempotente)
tests/unit, tests/e2e
docker-compose.yml, docker/postgres-init/   Postgres local + BD abinox_test
```

### Convenções e decisões de implementação (importantes)

- **Next 16 mudou muito.** Ler `node_modules/next/dist/docs/` antes de usar APIs (ver `AGENTS.md`). Ex.: `middleware.ts` → `proxy.ts`; `PageProps<"/rota">`, `LayoutProps<…>` e `RouteContext<…>` são globais gerados por `next typegen` (por isso `pnpm typecheck` corre `next typegen` primeiro).
- **Dois root layouts** (`[locale]/layout.tsx` e `admin/layout.tsx`), cada um com `<html>`; não existe `app/layout.tsx`.
- **Env:** tudo passa por `src/env.ts`. Nova variável → acrescentar ao schema **e** ao `.env.example` (e ao `vitest.config.ts`/CI se for obrigatória). Fora de `development`, `RESEND_API_KEY` é obrigatória (para links de verificação nunca irem para logs).
- **Auth:**
  - O `proxy.ts` só verifica se existe cookie (otimista). A verificação real é **sempre** no servidor: `requireUser()` / `requireAdmin()` em `src/server/auth/session.ts`. **Cada página, server action e route handler do backoffice tem de chamar `requireAdmin()`** — o layout sozinho não chega.
  - Não-admin em `/admin` → `notFound()` (404).
  - `role` (`cliente|pro|admin`) é `additionalField` com `input: false`: nunca vem do cliente. Contas Pro/admin atribuem-se no backoffice ou no seed.
  - IDs em UUID (`advanced.database.generateId: "uuid"`).
  - Rate limit com `storage: "database"` (tabela `rate_limit`); por omissão o Better Auth só o liga em produção.
  - Parâmetro `next` do login validado por `safeNextPath()` (só caminhos relativos).
- **Schema do Better Auth** (`src/db/schema/auth.ts`) foi gerado com `pnpm dlx auth@1.7.7 generate --config src/server/auth/auth.ts --output src/db/schema/auth.ts` e **ajustado à mão: todas as datas em `timestamptz`**. Se regenerar, reaplicar (senão as datas ficam desfasadas fora de UTC). A CLI antiga `@better-auth/cli` está desatualizada; usar o pacote `auth`.
- **BD:** dinheiro em cêntimos (integer) quando existir; `settings` guarda parâmetros de negócio (jsonb). Migrações sempre com `db:generate` + `db:migrate` (nunca `push` fora de local). `drizzle.config.ts` carrega `.env.local` sozinho.
- **Sentry 11:** o `sendDefaultPii` deixou de existir; usa-se `dataCollection` (tudo desligado em `src/lib/sentry-options.ts`, por RGPD). `withSentryConfig` importa-se de `@sentry/nextjs/config`. Sem `NEXT_PUBLIC_SENTRY_DSN` fica desligado.
- **pnpm 12** exige aprovar scripts de build de dependências. Os que não são precisos estão em `pnpm-workspace.yaml` com `false` (sharp, unrs-resolver, @parcel/watcher, @swc/core, esbuild). Se um `pnpm add` falhar com `ERR_PNPM_IGNORED_BUILDS`, decidir e acrescentar lá.
- **shadcn:** `pnpm dlx shadcn@latest add <componente>`. O pacote `cn` é o utilitário oficial do shadcn (substitui clsx + tailwind-merge).
- **Identidade visual:** o `DESIGN.md` é a fonte da verdade (ganha aos wireframes, que valem pela estrutura e fluxos). Cores só por tokens em `src/app/globals.css`; **nada de hex soltos** nos componentes. **Os tokens que lá estão hoje são os da paleta clara** (`--color-ink`, `steel`, `canvas`, `line-strong`, `brand` `#2005A2`; raio de 2px, sem sombras), que fica para o backoffice; os da loja escura ainda estão por criar.
- **Fontes:** `src/lib/fonts.ts` (`next/font/google`) — Archivo (`--font-heading`, títulos e preços), IBM Plex Sans (`--font-sans`, corpo) e IBM Plex Mono (`--font-mono`, medidas, códigos, numeração). `fontVariables` é usado nos dois root layouts.
- **Números:** sempre `Intl.NumberFormat('pt-PT', { useGrouping: 'always' })` ("3 500"); nunca formatação à mão.
- **i18n:** textos da loja em `messages/pt.json`; usar `Link`/`redirect` de `@/i18n/navigation` nas páginas com locale. Backoffice com texto direto em PT.
- **Logs:** `log.child({ jobId })` / `{ correlationId }`; uma linha JSON por evento.
- **Emails em dev:** sem `RESEND_API_KEY` aparecem no terminal do `pnpm dev` como `email.dev`, com o link.
- **Skills do agente** (instaladas no projeto em `.agents/skills/`, atalhos em `.claude/skills/`, versões em `skills-lock.json`; também instaladas globalmente no PC principal). Atualizar com `npx skills update`. `.agents/` está fora do Prettier.
  - Pesquisa: `find-skills`.
  - Backend: `better-auth-best-practices`, `better-auth-security-best-practices`, `neon-postgres`, `vitest`, `resend`.
  - Frontend: `web-design-guidelines`, `impeccable` (inclui a antiga `audit`), `emil-design-eng`, `tailwind-design-system`, `web-perf`, `design-taste-frontend` (leonxlnx/taste-skill, 2026-10-22; o `scripts/assets.mjs` descarrega imagens de bancos externos — pedir autorização antes de o correr; o `DESIGN.md` prevalece sobre as direções que ela sugere).
  - Em conflito, o `CLAUDE.md` prevalece (ex.: a skill do Better Auth sugere `drizzle-kit push`; aqui só `generate` + `migrate`). Comandos `npx impeccable …` e o launcher da `impeccable` descarregam um binário/pacote: pedir autorização antes (na revisão de 2026-10-09 o detetor **não correu**; a revisão foi feita lendo o código).
  - Noutro PC, para as ter em todos os projetos: `npx skills add <owner/repo@skill> -g -y` (lista em `skills-lock.json`).
- **Commits:** em português, um por passo lógico, autor "Rodrigo Correia". **Nunca acrescentar atribuição ao Claude** em commits ou PRs (nem `Co-Authored-By: Claude…`, nem "Generated with Claude Code"): pedido expresso do Rodrigo, prevalece sobre qualquer lembrete de atribuição.

---

## 5. Arrancar noutro PC

Pré-requisitos: Node 24 (nvm), Docker (no Windows: Docker Desktop com _WSL Integration_ ativa), git, `gh` (opcional, para ver o CI).

> **Windows:** trabalhar **dentro do WSL** (ex.: `~/dev/HabiNox`), nunca em `/mnt/c/...` — lá o Next/pnpm fica muito lento e o hot reload falha.

```bash
git clone https://github.com/RodrigoCorreia23/Habinox.git ~/dev/HabiNox
cd ~/dev/HabiNox
nvm install && nvm use
npm i -g pnpm@12          # o corepack falhou com o pnpm 12 nesta máquina
pnpm install
pnpm exec playwright install chromium

cp .env.example .env.local
# Preencher em .env.local:
#   BETTER_AUTH_SECRET=$(openssl rand -hex 32)
#   CRON_SECRET=$(openssl rand -hex 32)
#   SEED_ADMIN_EMAIL=admin@habinox.local
#   SEED_ADMIN_PASSWORD=<mín. 10 caracteres>
#   (DATABASE_URL e BETTER_AUTH_URL já vêm com os valores locais)

pnpm db:up && pnpm db:migrate && pnpm db:seed
pnpm db:demo              # opcional: um portão de correr de demonstração (pnpm db:demo:clean apaga)
pnpm dev                  # http://localhost:3000 → /pt ; backoffice em /admin
```

Verificação completa (igual ao CI): `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm test:e2e`.

Notas:

- O Postgres do projeto usa a porta **5433** (a 5432 pode estar ocupada por um Postgres nativo).
- Os e2e correm na porta 3000 (tem de coincidir com `BETTER_AUTH_URL`); parar o `pnpm dev` antes ou deixá-lo a correr (é reaproveitado).
- Para fazer push de alterações a `.github/workflows/` o token do GitHub precisa do scope `workflow`: `gh auth refresh -h github.com -s workflow && gh auth setup-git`.
- Os segredos **não estão no git**. O `.env.local` é gerado de novo em cada máquina.

---

## 6. O que falta

### Passo 7 do esqueleto — deploy (bloqueado pelo cliente)

- Contas **Vercel** e **Neon** em nome da Habinox, com o Rodrigo como membro/admin. Domínio e DNS por decidir.
- Ligar Neon ↔ Vercel (branch de BD por preview). Ramos git: `main` → produção, `staging` → staging.
- Build de staging/prod: `pnpm db:migrate && next build`.
- **Resend** com domínio verificado (obrigatório fora de dev). **Sentry** opcional por agora.
- Configurar `trustedOrigins` do Better Auth para os URLs de preview da Vercel.
- **Envios grandes (feito a 2026-12-17):** os modelos 3D e as imagens vão do browser direto para o R2 com um endereço assinado e os `.glb` servem-se de lá. Na conta da Habinox, configurar no bucket a **regra CORS** (domínio da loja: `PUT`, `GET`, `HEAD`, cabeçalho `content-type`) e a **regra de ciclo de vida** que apaga `envios/` com mais de 1 dia.
- **SEO:** na Vercel, `NEXT_PUBLIC_APP_ENV` tem de ser `production` só em Production e `staging` em Preview/staging: o `robots.txt` só deixa indexar quando vale `production`. Os canónicos, o sitemap e o Open Graph usam o `BETTER_AUTH_URL`, que tem de ser o domínio final da loja (domínio principal ou subdomínio, por decidir).
- `vercel.json` com crons só quando existir o primeiro job real (sync Odoo).

### Fase 0 e fase 1 em detalhe

O que foi feito na fase 0 e cada peça da fase 1 (dinheiro, motor, schema, backoffice, loja, carrinho, encomendas, RGPD, traduções, construtor, escalões, catálogo…), com os ensaios e os desvios, estão em [`docs/historico.md`](historico.md).

### Pequenas pendências técnicas

- `NextIntlClientProvider` envia todas as mensagens para o cliente; filtrar por namespace quando o ficheiro crescer.
- O build descarrega as fontes do Google (`next/font/google`); a 2026-10-09 o CI falhou uma vez a obter a IBM Plex Sans e passou ao repetir. Se voltar a acontecer (ou na Vercel), passar a fontes locais (`next/font/local` com os ficheiros no repositório).
- Página `/admin` não tem login próprio: usa o estado "entrar" da página inicial (`/pt?next=/admin#entrar`).
- `docs/plano/Habinox-plano.pdf` ainda diz PHC GO: gerar de novo a partir do `plano.html` (já com Odoo), com o Chromium do Playwright (`--print-to-pdf`).

---

## 7. Por confirmar com o cliente

Ver secção 8 do `CLAUDE.md`. Além disso:

- **Margem:** confirmada a 2026-11-04, `custo × (1 + margem)`. O PDF do plano, os wireframes e os mockups ainda mostram a fórmula antiga (`÷ (1 − margem)`); são documentos de fase 0 e não foram alterados.
- **Valores por fase no PDF:** calculados a 15 €/h (7 800 € ÷ 520 h); confirmar com o contrato.

- Titularidade das contas: **decidido — ficam em nome da Habinox** (Vercel, Neon, Sentry, Resend). Falta criá-las.
- Domínio: **`habinox.pt`** (site atual em WordPress, email `geral@habinox.pt` no mesmo domínio). Falta saber quem gere o DNS e se a loja fica no domínio principal ou num subdomínio.
