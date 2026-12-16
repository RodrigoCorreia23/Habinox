# Exemplo completo: montar uma hotte de parede no backoffice

Um produto montado do princípio ao fim, com valores, para servir de modelo aos
outros. Foi ensaiado a 2026-12-16 e os preços na loja bateram certo em todos os
casos da tabela do fim.

> **Os valores são de exemplo.** Os custos (chapa a 42 €/m², motor a 165 €…), as
> quantidades e as horas foram inventados para o ensaio. Num produto real, os
> custos vêm do Odoo e as quantidades e as horas saem dos seus orçamentos.

O produto: uma **hotte de parede em inox 304**, por medida (largura e altura), com
motor de extração, iluminação LED e acabamento escovado ou polido, todos à escolha
do cliente.

---

## 0. Custos (Custos › Materiais e custos)

1. Carregue em **Sincronizar agora** para trazer os artigos e os custos do Odoo.
2. Escreva a margem de cada artigo que a hotte usa:

| Artigo                      | Custo (Odoo) | Margem |
| --------------------------- | -----------: | -----: |
| Chapa inox 304 1,5 mm       |   42,00 €/m² |   25 % |
| Tubo inox 304 40×40×2       |    12,40 €/m |   25 % |
| Motor de extração 800 m³/h  |     165,00 € |   30 % |
| Kit LED 24 V (fita + fonte) |      38,00 € |   40 % |

A mão de obra usa a secção **Serralharia** (23,50 €/h), em Custos › Mão de obra.

## 1. Categoria (Catálogo › Categorias)

Crie a categoria **Chaminés**.

## 2. Opções (Catálogo › Opções › Nova opção)

Cada opção é uma escolha que o cliente faz. Escreva os nomes como o cliente os
deve ler (com maiúscula: «Motor de extração», «Sem LED»).

| Opção                                     | Valores        | Preço de cada valor                                  |
| ----------------------------------------- | -------------- | ---------------------------------------------------- |
| **Motor de extração** (escolha)           | Sem motor      | Sem custo extra                                      |
|                                           | Motor 800 m³/h | Artigo do ERP: _Motor de extração 800 m³/h_          |
| **Iluminação** (escolha)                  | Sem LED        | Sem custo extra                                      |
|                                           | Com LED        | Artigo do ERP: _Kit LED 24 V_                        |
| **Acabamento** (escolha), **Margem 30 %** | Escovado       | Sem custo extra                                      |
|                                           | Polido espelho | Preço próprio: até 1 m² custa 35 €; acima custa 60 € |

- **Artigo do ERP:** o valor soma uma unidade do artigo, com a margem do próprio
  artigo (por isso o motor e o LED precisam de margem em Materiais e custos).
- **Preço próprio:** o custo em euros por escalões de m², com a margem da opção
  (os 30 % do Acabamento). Sem margem, os produtos que a usam não se publicam.

## 3. O produto (Catálogo › Produtos › Novo produto)

Nome **Hotte de parede inox**, categoria **Chaminés**, e carregue em **Criar produto**.

### Passo 1, Produto

- Uma descrição curta e as **Fotografias** (**Acrescentar fotografias**; a
  principal aparece na grelha da loja).
- **Leva largura e altura?** → **Sim**.

### Passo 2, Materiais (Acrescentar material)

| Material              | Quanto leva                      | Fixo  | Margem |
| --------------------- | -------------------------------- | ----- | -----: |
| Chapa inox 304 1,5 mm | **2** × **por m²**               | 0,3   |   25 % |
| Tubo inox 304 40×40×2 | **2** × **por metro de largura** | vazio |   25 % |

**O que é cada campo:** quantidade = fixo + número × base.

- **Base** (por m², por metro de largura…): a medida que faz a quantidade crescer.
  O m² é a largura × a altura da hotte.
- **Número antes de «×»**: quanto material por cada unidade da base. Aqui, 2 m² de
  chapa por cada m² de frente (a frente, os lados, o topo e as dobras).
- **Fixo (depois de «+»)**: o que leva **sempre**, seja qual for o tamanho (aqui,
  0,3 m² de recortes e da peça da saída do tubo). **Não é um mínimo:** soma-se a
  qualquer tamanho. Se não houver nada fixo, fica vazio.

| Hotte                | Parte que cresce (2 × m²) | Fixo |   Chapa |
| -------------------- | ------------------------: | ---: | ------: |
| 600 × 600 (0,36 m²)  |                      0,72 |  0,3 | 1,02 m² |
| 900 × 800 (0,72 m²)  |                      1,44 |  0,3 | 1,74 m² |
| 1500 × 1200 (1,8 m²) |                      3,60 |  0,3 | 3,90 m² |

O tubo: 2 × a largura (dois reforços a todo o comprimento da frente); com 900 mm,
1,8 m de tubo.

### Passo 3, Mão de obra (Acrescentar mão de obra)

**Serralharia**, **por escalões de m²**, margem **20 %**:

| Até    | Horas |
| ------ | ----: |
| 0,6 m² |   6 h |
| 1,2 m² |   8 h |
| acima  |  10 h |

O «até» inclui o próprio valor: 0,6 m² exatos ainda são 6 h.

### Passo 4, Cores e opções

Junte as três opções (**Juntar opção da biblioteca**). Em cada uma, o primeiro valor
fica como **vem escolhido**: Sem motor, Sem LED, Escovado. Assim a loja abre no
preço mais baixo e o cliente acrescenta o que quiser.

### Passo 5, Medidas

| Medida  | Mínimo |  Máximo | Passo |
| ------- | -----: | ------: | ----: |
| Largura | 600 mm | 1500 mm | 10 mm |
| Altura  | 600 mm | 1200 mm | 10 mm |

### Passo 6, Rever e publicar

**Combinações impossíveis**, **Acrescentar regra**:

- **1. Quando…** Se **Motor de extração** **é** **Sem motor**
- **2. Então…** **limita os valores de…** **Iluminação**, e deixe marcado só **Sem LED**
- **Mensagem para o cliente:** «O LED vem montado no motor.»

A regra lê-se: «Se Motor de extração for Sem motor, então Iluminação só pode ser Sem
LED». Sem motor, o cliente nem consegue escolher o LED; se o tinha escolhido e tirar
o motor, a loja volta a «Sem LED» e mostra a mensagem. (Uma regra só mexe em opções
que aparecem **depois** das que a disparam: aqui o motor vem antes da iluminação.)

Carregue em **Ver como o cliente** para experimentar e, se estiver tudo certo, em
**Publicar na loja**.

---

## Conferir os preços (na loja, com IVA)

| #   | Medidas     | Motor     | Iluminação | Acabamento     |      Preço |
| --- | ----------- | --------- | ---------- | -------------- | ---------: |
| 1   | 900 × 800   | Sem motor | Sem LED    | Escovado       |   424,17 € |
| 2   | 900 × 800   | Motor 800 | Com LED    | Polido espelho |   809,40 € |
| 3   | 1500 × 1200 | Sem motor | Sem LED    | Escovado       |   655,90 € |
| 4   | 1500 × 1200 | Motor 800 | Com LED    | Polido espelho | 1 081,11 € |
| 5   | 750 × 800   | Sem motor | Sem LED    | Escovado       |   333,58 € |
| 6   | 760 × 800   | Sem motor | Sem LED    | Escovado       |   404,36 € |

E a regra: no caso 2, mude o motor para «Sem motor»: a iluminação volta a «Sem LED»,
aparece «O LED vem montado no motor.» e o preço passa a 480,13 €.

### Como se chega ao caso 2 (900 × 800 = 0,72 m²)

| Linha       | Conta                                    |        Preço |
| ----------- | ---------------------------------------- | -----------: |
| Chapa       | (0,3 + 2 × 0,72) = 1,74 m² × 42 € × 1,25 |      91,35 € |
| Tubo        | 1,8 m × 12,40 € × 1,25                   |      27,90 € |
| Serralharia | 8 h × 23,50 € × 1,20                     |     225,60 € |
| Motor       | 165 € × 1,30                             |     214,50 € |
| LED         | 38 € × 1,40                              |      53,20 € |
| Polido      | 35 € × 1,30                              |      45,50 € |
| **Sem IVA** |                                          | **658,05 €** |
| **Com IVA** | + 23 %                                   | **809,40 €** |

A margem soma-se ao custo: 25 % sobre 73,08 € de chapa dá 91,35 €. No backoffice,
o **Preço de exemplo** de cada passo mostra esta mesma decomposição em «Como se
chega a este preço».
