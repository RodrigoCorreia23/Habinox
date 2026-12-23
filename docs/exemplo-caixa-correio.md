# Exemplo completo: categoria, subcategoria e caixa de correio

O percurso para fazer com o Bruno na apresentação da fase 1: ele cria uma família nova
na loja, do zero, e vê-a aparecer com o preço a mudar. Foi ensaiado na demonstração a
2026-12-23, e os preços na loja bateram certo em todos os casos da tabela do fim. No fim
do ensaio, a demonstração voltou ao estado de antes.

> **Os valores são de exemplo.** O custo da chapa (42 €/m²), as quantidades e as horas
> foram inventados. Num produto real, os custos vêm do Odoo e as quantidades e as horas
> saem dos orçamentos do Bruno.

O produto: uma **caixa de correio de parede em chapa de inox 304**, com a largura e a
altura à escolha do cliente, 120 mm de fundo e acabamento escovado ou polido espelho.

## Antes de começar

- **Duas fotografias**, de preferência de uma obra dele:
  - para a **categoria**: deitada, com pelo menos **2400 × 1000 px**;
  - para o **produto**: com pelo menos **960 × 1200 px**.

  Só se aceitam **JPEG, PNG ou WebP, até 10 MB**. Muitas vezes o iPhone grava em HEIC,
  que não entra: tenha as fotografias já convertidas e guardadas no computador. Abaixo
  desses tamanhos, o backoffice recusa a imagem.

- **O modelo 3D de teste da caixa**, `caixa-correio-teste.glb`, que se gera com
  `node scripts/modelo-3d/caixa-correio-teste.mjs caixa-correio-teste.glb` (há uma cópia
  na pasta «Habinox apresentação» do Ambiente de Trabalho). É um modelo simples feito por
  nós, não do TopSolid: se o Bruno trouxer o GLB de uma caixa de correio dele, use esse.
- **Entrar no backoffice** como admin (`/admin`).
- **Nada a preparar nos custos:** a chapa de inox (`CHI15`, 42 €/m²) já tem margem de
  25 %, a secção Serralharia já existe (23,50 €/h) e a opção Acabamento já está na
  biblioteca, com margem de 30 %.

---

## 1. Categoria (Catálogo › Categorias)

1. Carregue em **Nova categoria**.
2. **Nome:** «Caixas de correio». **Descrição:** «Caixas de correio em inox, por
   medida.». Deixe **Dentro de** em «Nenhuma: é uma categoria principal».
3. Carregue em **Criar categoria**. Abre a página da categoria.
4. Em **Imagem**, escolha a fotografia larga. Pode clicar no ponto que nunca deve ser
   cortado: as duas vistas por baixo mostram o mosaico e o topo.
5. **Carregue em Guardar imagem.** Sem este clique, a imagem não fica guardada. Aparece
   «Imagem guardada.».

## 2. Subcategoria

1. Volte a **Catálogo › Categorias**. Na linha de «Caixas de correio», carregue em
   **+ Subcategoria**.
2. **Nome:** «De parede». O **Dentro de** já vem com «Caixas de correio».
3. Carregue em **Criar categoria**.

> **Uma categoria sem produtos não aparece na loja.** Só aparece quando tiver pelo menos
> um produto publicado (é o passo 6 do produto). Por isso não se vai à loja antes de
> publicar.

## 3. O produto (Catálogo › Produtos › Novo produto)

**Nome:** «Caixa de correio de parede». **Categoria:** «Caixas de correio › De parede».
**Leva largura e altura?** → **Sim, o cliente escreve a largura e a altura**. Carregue em
**Criar e continuar**.

> Por baixo de «Não, é de tamanho único», o ecrã dá como exemplo «caixas de correio». Aqui
> escolhemos **Sim** de propósito: é uma caixa por medida, para se ver o preço a mudar com
> as medidas, e o «Polido espelho» só tem preço por m².

### Passo 1, Produto

- **Descrição:** «Caixa de correio em chapa de inox 304, com 120 mm de fundo. Feita à
  medida.». Carregue em **Guardar alterações**. Aparece «Guardado. A loja já mostra a
  alteração.».
- **Fotografias:** carregue em **Acrescentar fotografias** (ou arraste a fotografia para
  lá). A primeira é a **Principal**, a que aparece na grelha da loja.
- **Modelo 3D:** carregue em **Enviar modelo 3D** e escolha o `caixa-correio-teste.glb`.
  Aparece «Modelo 3D guardado.», um aviso amarelo «Convém ver o ficheiro» (não há peça
  «folha»: só conta para abrir portões, não impede nada) e a tabela **Peças do modelo**,
  lida do ficheiro: as costas, os lados, o topo, o fundo e a porta como chapas, a aba como
  perfil, a fechadura e a placa como peças pequenas.
- **Tire todos os vistos de «Leva a cor».** De início vêm marcados nos perfis e nas
  chapas, e o 3D pinta essas peças com a cor escolhida. Esta caixa é de inox e não é
  pintada (o próprio ecrã diz «Tire o visto às que não são pintadas, como as de inox»).
  Muda logo na loja.
- Carregue em **Seguinte: Materiais**.

> O fundo (120 mm) não é uma medida que o cliente escreve: está na descrição e já entra
> na quantidade de chapa do passo 2. É a resposta se o Bruno perguntar pela profundidade.

> **O Preço de exemplo, à direita, assusta nos passos 2 a 4.** Enquanto não houver
> limites nas medidas (passo 5), usa um tamanho de 4 × 2,5 m: na mão de obra chega a
> mostrar 1 301,19 € por uma caixa de correio. Escreva 350 × 400 nesses dois campos, que
> não gravam nada. Depois do passo 5, o exemplo já abre em 350 × 400.

### Passo 2, Materiais (Acrescentar material)

| Nome  | Artigo do Odoo                | Quantos | Como conta | Fixo (+) | Margem |
| ----- | ----------------------------- | ------: | ---------- | -------: | -----: |
| Chapa | Chapa inox 304 1,5 mm (CHI15) |       2 | por m²     |     0,15 |   25 % |

Preencha por esta ordem, porque é **escolher o artigo** que cria a linha: o nome →
**como conta** (por m²) → **quantos** (2) → o **fixo** (0,15, a caixa com «+») → a
**margem** (25) → por fim o **artigo** (escreva «Chapa inox» e escolha CHI15).

A quantidade é **fixo + quantos × base**: 0,15 m² + 2 m² por cada m² de frente.

- **2 × por m²:** a frente e as costas (duas vezes a largura × a altura).
- **0,15 fixo:** os lados, o topo, o fundo e a portinhola, que quase não mudam com o
  tamanho. **Não é um mínimo:** soma-se a qualquer tamanho.

Por baixo da linha aparece «0,15 m² + 2 m² por m²». Carregue em **Seguinte: Mão de
obra**.

### Passo 3, Mão de obra (Acrescentar mão de obra)

**Nome:** «Serralharia». **Mão de obra: Serralharia** (23,50 €/h), **por escalões de m²**,
margem **20 %**:

| Até     | Horas |
| ------- | ----: |
| 0,12 m² |   2 h |
| 0,2 m²  | 2,5 h |
| acima   |   3 h |

Também aqui pela ordem ensaiada: o nome → **por escalões de m²** → os escalões (use
**Acrescentar escalão** para o segundo) → a **margem** (20) → por fim a **secção**
(«Mão de obra: Serralharia»). O ecrã lembra: «Escolha a secção para criar a linha;
depois a margem». O «até» inclui o próprio valor: 0,12 m²
exatos ainda são 2 h. Por baixo aparece «2 h até 0,12 m²; 2,5 h até 0,2 m²; 3 h acima».

> A margem escreve-se em cada linha. Os 50 % da secção, em Custos › Mão de obra, são o
> valor geral; aqui a linha leva 20 %.

### Passo 4, Cores e opções

Em **Opção da biblioteca**, escolha **Acabamento** e carregue em **Juntar ao produto**.
Fica com «Escovado» (sem custo extra) como **Vem escolhido**, e «Polido espelho» (35 €
de custo até 1 m², com os 30 % da opção).

É uma opção que já existia, montada para a hotte. **Na loja aparece como uma lista**, não
em botões.

### Passo 5, Medidas

| Medida  | Mínimo | Máximo | Passo |
| ------- | -----: | -----: | ----: |
| Largura | 250 mm | 450 mm | 10 mm |
| Altura  | 300 mm | 500 mm | 10 mm |

### Passo 6, Rever e publicar

- **Margens por decidir: 0.** Todas as linhas têm margem.
- **Convém ver antes de publicar: 1.** «Acabamento: Polido espelho»: com estas medidas, a
  área vai de 0,075 a 0,225 m², por isso o escalão «acima de 1 m²» nunca se aplica. **Não
  impede publicar.** É um bom exemplo do backoffice a avisar de algo que não faz sentido.
- O **Preço de exemplo** (350 × 400 mm, Escovado) dá **114,49 €** com IVA (93,08 € sem
  IVA, margem bruta de 17,5 %).
- Carregue em **Ver como o cliente** para experimentar. Depois, em **Publicar na loja**,
  e confirme no diálogo.

## 4. Na loja

- Na **página inicial** aparece a família **Caixas de correio**, com a fotografia da
  categoria.
- Em **Caixas de correio** está a subcategoria **De parede**, com o cartão «Caixa de
  correio de parede · desde 88,74 €». O «desde» usa as medidas no mínimo e o que vem
  escolhido.
- No **produto**, escreva as medidas e veja o preço mudar. Mude o Acabamento para Polido
  espelho. Carregue em **3D** por cima da fotografia: a caixa roda com o rato, com a
  ranhura e a fechadura. As medidas mudam o preço, não o tamanho do 3D (isso é a fase 8).
- **Depois, o portão de correr** (Portões › Portões de correr): no **3D** está o
  `Montagem.3`, o desenho do próprio Bruno no TopSolid, que muda de cor com a cor
  escolhida. No backoffice, no passo 1 desse produto, estão as **Peças do modelo** com a
  coluna «Leva a cor» marcada nas peças pintadas. É o melhor exemplo do 3D, porque usa um
  ficheiro dele tal como saiu do TopSolid.

---

## Conferir os preços (na loja)

| #   | Medidas   | m²    | Horas | Acabamento     |  Sem IVA |  Com IVA |
| --- | --------- | ----- | ----: | -------------- | -------: | -------: |
| 1   | 250 × 300 | 0,075 |   2 h | Escovado       |  72,15 € |  88,74 € |
| 2   | 300 × 400 | 0,12  |   2 h | Escovado       |  76,88 € |  94,56 € |
| 3   | 310 × 400 | 0,124 | 2,5 h | Escovado       |  91,40 € | 112,42 € |
| 4   | 450 × 500 | 0,225 |   3 h | Escovado       | 116,10 € | 142,80 € |
| 5   | 300 × 400 | 0,12  |   2 h | Polido espelho | 122,38 € | 150,53 € |

O caso 1 é o «desde» do cartão. Entre os casos 2 e 3, a caixa cresce 10 mm e passa ao
escalão seguinte (0,124 m² já é mais do que 0,12): mais meia hora de serralharia.

### Como se chega ao caso 2 (300 × 400 = 0,12 m²)

| Linha       | Conta                                     |       Preço |
| ----------- | ----------------------------------------- | ----------: |
| Chapa       | (0,15 + 2 × 0,12) = 0,39 m² × 42 € × 1,25 |     20,48 € |
| Serralharia | 2 h × 23,50 € × 1,20                      |     56,40 € |
| **Sem IVA** |                                           | **76,88 €** |
| **Com IVA** | + 23 %                                    | **94,56 €** |

No caso 5 soma-se o Polido espelho: 35 € × 1,30 = 45,50 €, o que dá 122,38 € sem IVA e
150,53 € com IVA. Cada linha arredonda-se ao cêntimo (a chapa dá 20,475 €, que fica
20,48 €) e o IVA conta-se sobre o total já arredondado.

## Depois da apresentação

O que se cria com o Bruno fica na demonstração. Para a deixar como estava, arquive o
produto e as categorias (Zona de perigo e menu da linha) ou peça ao Rodrigo para os
apagar.
