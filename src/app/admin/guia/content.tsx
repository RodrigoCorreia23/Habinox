/**
 * Conteúdo do Guia do backoffice: um capítulo por área, pela ordem em que se
 * monta a loja. Os nomes dos botões e campos são os que aparecem nos ecrãs:
 * se um botão mudar de nome, mudar também aqui.
 */

export interface GuideStep {
  /** O que fazer, numa frase. */
  text: React.ReactNode;
  /** Pormenor ou exemplo, opcional. */
  detail?: React.ReactNode;
}

export interface GuideChapter {
  id: string;
  title: string;
  /** Para que serve, numa ou duas frases. */
  intro: React.ReactNode;
  steps: GuideStep[];
  /** Conselho ou aviso no fim do capítulo. */
  tip?: { tone: "info" | "warn"; text: React.ReactNode };
  /** Ligação para a página de que o capítulo fala. */
  link?: { href: string; label: string };
}

/** Nome de um botão, campo ou menu, tal como aparece no ecrã. */
function B({ children }: { children: React.ReactNode }) {
  return <strong className="text-ink font-semibold">{children}</strong>;
}

export const GUIDE_CHAPTERS: GuideChapter[] = [
  {
    id: "comecar",
    title: "Antes de começar",
    intro: (
      <>
        O backoffice é onde se monta a loja e se tratam as encomendas. O menu à esquerda está
        arrumado pela ordem do trabalho: <B>Vendas</B> (encomendas e clientes), <B>Catálogo</B>{" "}
        (categorias, opções e produtos), <B>Custos</B> (materiais e mão de obra) e{" "}
        <B>Configuração</B>.
      </>
    ),
    steps: [
      {
        text: (
          <>
            Para pôr o primeiro produto à venda, siga os capítulos deste guia pela ordem: primeiro
            os custos, depois as categorias, as opções e, por fim, o produto.
          </>
        ),
        detail: (
          <>
            O <B>Painel</B> mostra o mesmo percurso no bloco «Montar a loja», com o que já está
            feito.
          </>
        ),
      },
      {
        text: (
          <>
            Os custos dos materiais vêm do <B>ERP</B> (o Odoo). Aqui não se escrevem custos de
            materiais: escreve-se só a margem.
          </>
        ),
      },
      {
        text: (
          <>
            A <B>margem</B> é sempre uma percentagem que se soma ao custo: 4,00 € com 30 % dá 5,20
            €.
          </>
        ),
        detail: <>Uma margem vazia quer dizer «por decidir» e impede a publicação do produto.</>,
      },
      {
        text: (
          <>
            Os preços na loja aparecem sempre com IVA. O transporte e a instalação combinam-se à
            parte com o cliente.
          </>
        ),
      },
    ],
    tip: {
      tone: "info",
      text: (
        <>
          Quando há trabalho à espera (encomendas por tratar, materiais sem margem), aparece um
          quadrado âmbar com o número ao lado do item do menu.
        </>
      ),
    },
  },
  {
    id: "materiais",
    title: "1. Materiais e custos",
    intro: (
      <>
        Os artigos do ERP (chapas, tubos, motores, cores…) com o custo de cada um. É daqui que sai o
        custo de tudo o que o produto leva.
      </>
    ),
    steps: [
      {
        text: (
          <>
            Abra <B>Custos › Materiais e custos</B>.
          </>
        ),
      },
      {
        text: (
          <>
            Carregue em <B>Sincronizar agora</B> para trazer os artigos e os custos do ERP.
          </>
        ),
        detail: (
          <>
            A loja também sincroniza sozinha uma vez por dia. Se a sincronização falhar, a loja
            continua com os últimos custos e aparece um aviso no topo da página e no Painel.
          </>
        ),
      },
      {
        text: (
          <>
            Escreva a <B>margem</B> de cada artigo na coluna da margem.
          </>
        ),
        detail: <>Guarda-se ao sair do campo. A tecla Esc desfaz o que escreveu.</>,
      },
      {
        text: (
          <>
            Use o filtro para ver só os artigos que <B>precisam de atenção</B>: sem margem ou que
            desapareceram do ERP.
          </>
        ),
        detail: (
          <>
            Um artigo que desaparece do ERP nunca é apagado nem fica a zero: mantém o último custo e
            fica marcado para rever.
          </>
        ),
      },
      {
        text: (
          <>
            Carregue no <B>nome de um artigo</B> para abrir a ficha: o custo, a margem, os produtos
            que o usam e o <B>histórico de custos</B>.
          </>
        ),
        detail: (
          <>
            O histórico mostra cada custo que veio do ERP, com a subida ou descida face ao anterior.
          </>
        ),
      },
    ],
    link: { href: "/admin/materiais", label: "Abrir Materiais e custos" },
  },
  {
    id: "mao-de-obra",
    title: "2. Mão de obra",
    intro: (
      <>
        Quanto custa uma hora de trabalho de cada secção da oficina (serralharia, corte laser,
        pintura…). Os produtos usam estes valores quando contam horas.
      </>
    ),
    steps: [
      {
        text: (
          <>
            Abra <B>Custos › Mão de obra</B> e carregue em <B>Nova secção</B>.
          </>
        ),
      },
      {
        text: (
          <>
            Escreva o <B>Nome da secção</B>, o <B>Custo por hora</B> em euros e a <B>margem</B>.
          </>
        ),
        detail: <>Ex.: Serralharia, 23,50 €/h, 30 %.</>,
      },
      {
        text: <>Repita para cada secção da oficina.</>,
        detail: <>Uma secção sem margem aparece com «Falta margem» e conta no menu.</>,
      },
    ],
    link: { href: "/admin/mao-de-obra", label: "Abrir Mão de obra" },
  },
  {
    id: "categorias",
    title: "3. Categorias",
    intro: (
      <>
        Como a loja arruma os produtos: categorias (Portões) e, dentro delas, subcategorias (Portões
        de correr). Os produtos ficam sempre numa subcategoria ou numa categoria sem subcategorias.
      </>
    ),
    steps: [
      {
        text: (
          <>
            Abra <B>Catálogo › Categorias</B> e carregue em <B>Nova categoria</B>.
          </>
        ),
      },
      {
        text: (
          <>
            Escreva o nome. O <B>Endereço na loja</B> preenche-se sozinho a partir do nome.
          </>
        ),
      },
      {
        text: (
          <>
            Numa categoria principal, deixe a categoria de cima em «Nenhuma». Numa subcategoria,
            escolha a categoria a que pertence.
          </>
        ),
      },
      {
        text: <>Escreva a descrição, que aparece no topo da página da categoria, e guarde.</>,
      },
      {
        text: (
          <>
            Na página da categoria, envie a <B>imagem</B> (pelo menos 2400 × 1000 px) e clique na
            imagem para marcar o ponto que nunca deve ser cortado.
          </>
        ),
        detail: <>Por baixo vê como fica no mosaico da página inicial e na capa da categoria.</>,
      },
    ],
    tip: {
      tone: "info",
      text: (
        <>
          Arquivar uma categoria tira-a da loja sem a apagar; pode repô-la quando quiser. Só se
          arquiva quando já não tem subcategorias nem produtos ativos.
        </>
      ),
    },
    link: { href: "/admin/categorias", label: "Abrir Categorias" },
  },
  {
    id: "opcoes",
    title: "4. Opções (cores, motorização…)",
    intro: (
      <>
        As escolhas que se fazem ao cliente (cor, motorização, tipo de enchimento…), criadas uma vez
        e usadas em vários produtos. Cada valor traz já o seu preço. A largura e a altura não se
        criam aqui: são do próprio produto.
      </>
    ),
    steps: [
      {
        text: (
          <>
            Abra <B>Catálogo › Opções</B> e carregue em <B>Nova opção</B>.
          </>
        ),
      },
      {
        text: (
          <>
            Escreva o <B>Nome que o cliente vê</B> (ex.: Cor) e escolha o tipo: uma escolha entre
            vários valores, ou sim/não (ex.: Fechadura elétrica).
          </>
        ),
        detail: (
          <>
            Em <B>Como aparece na loja</B>, «Amostras de cor» mostra um quadrado com a cor de cada
            valor.
          </>
        ),
      },
      {
        text: (
          <>
            Na página da opção, acrescente os <B>Valores</B> (ex.: Branco, Cinzento antracite).
          </>
        ),
        detail: (
          <>
            Se as cores estão no ERP, <B>Importar do Odoo</B> traz os artigos de uma família e
            separa o nome do código RAL.
          </>
        ),
      },
      {
        text: (
          <>
            Em cada valor, escolha o <B>Preço</B>:
          </>
        ),
        detail: (
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <B>Sem custo extra</B>: ex.: a cor de série.
            </li>
            <li>
              <B>Preço próprio (por m² e/ou fixo)</B>: escalões de m² com o custo em euros (ex.: até
              10 m² custa 80 €, acima custa 120 €) e um valor fixo para produtos sem medidas.
            </li>
            <li>
              <B>Artigo do ERP</B>: soma 1 unidade de um artigo do Odoo, com a margem desse artigo
              (ex.: um motor).
            </li>
          </ul>
        ),
      },
      {
        text: (
          <>
            Escreva a <B>Margem (%)</B> da opção, que vai por cima dos valores com preço próprio.
          </>
        ),
        detail: (
          <>
            Ex.: 35 % sobre um custo de 80 € dá 108 €. A <B>Pré-visualização</B> mostra o preço num
            tamanho de exemplo que pode mudar.
          </>
        ),
      },
    ],
    tip: {
      tone: "warn",
      text: (
        <>
          Uma opção com valores de preço próprio e sem margem impede a publicação de todos os
          produtos que a usam.
        </>
      ),
    },
    link: { href: "/admin/opcoes", label: "Abrir Opções" },
  },
  {
    id: "produtos",
    title: "5. Produtos: o assistente de 6 passos",
    intro: (
      <>
        Cada produto monta-se num assistente que vai do nome à publicação. Cada campo guarda-se
        sozinho. Os passos fazem-se por ordem: um passo só abre quando o anterior está completo. O
        produto só aparece na loja quando o publicar.
      </>
    ),
    steps: [
      {
        text: (
          <>
            Abra <B>Catálogo › Produtos</B>, carregue em <B>Novo produto</B>, escreva o nome,
            escolha a categoria e carregue em <B>Criar produto</B>.
          </>
        ),
      },
      {
        text: (
          <>
            <B>Passo 1, Produto:</B> descrição, fotografias (pelo menos 960 × 1200 px) e{" "}
            <B>Leva largura e altura?</B>
          </>
        ),
        detail: (
          <>
            «Sim» para portões, guardas e tudo o que se faz por medida. O preço por m² conta a
            largura × a altura. «Não» para produtos de tamanho fixo (ex.: uma caixa de correio). Se
            tiver o ficheiro 3D do TopSolid (GLB), use <B>Enviar modelo 3D</B>: na loja aparece o
            botão «3D» ao lado do desenho. O tamanho do modelo não muda com as medidas. Por baixo
            aparecem as <B>Peças do modelo</B>: os perfis (tubos e barras, com o comprimento de cada
            um), as chapas (com a área e a espessura) e as peças, tal como estão no desenho e no
            tamanho em que foi feito. Use-a como lista para escrever os materiais no passo 2 e para
            conferir o preço de exemplo nesse tamanho. Na coluna <B>Leva a cor</B> marque as peças
            que levam a cor que o cliente escolhe no 3D: de início vêm marcados os perfis e as
            chapas; tire o visto às de inox ou galvanizadas e ponha-o nas pequenas que forem
            pintadas. Muda logo na loja. Ao trocar o modelo, as marcas voltam ao início. Em{" "}
            <B>Fotografias</B>, use <B>Acrescentar fotografias</B> (até 12): a <B>Principal</B>{" "}
            aparece na grelha da loja (clique nela para marcar o ponto que nunca é cortado) e todas
            aparecem na página do produto, pela ordem que escolher com as setas ou{" "}
            <B>Passar a principal</B>.
          </>
        ),
      },
      {
        text: (
          <>
            <B>Passo 2, Materiais:</B> carregue em <B>Acrescentar material</B> e escolha o artigo do
            ERP que o produto leva sempre.
          </>
        ),
        detail: (
          <>
            Diga <B>quanto leva</B>: uma vez, por m², por metro de largura, de altura ou de
            perímetro. Pode ser uma conta direta (ex.: 1,1 m² de chapa por cada m² de portão) ou{" "}
            <B>por escalões</B> (ex.: até 15 m² leva 2 unidades, acima leva 4). Escreva também a{" "}
            <B>margem</B> da linha.
          </>
        ),
      },
      {
        text: (
          <>
            <B>Passo 3, Mão de obra:</B> carregue em <B>Acrescentar mão de obra</B>, escolha a
            secção e diga quantas horas leva.
          </>
        ),
        detail: (
          <>
            As horas também podem ser por escalões de tamanho: ex.: 2 h até 15 m², 4 h acima.
            Escreva a margem da linha.
          </>
        ),
      },
      {
        text: (
          <>
            <B>Passo 4, Cores e opções:</B> junte as opções da biblioteca que o cliente escolhe
            (cor, motorização…).
          </>
        ),
        detail: (
          <>
            Em cada uma, marque os valores que este produto oferece e o que <B>Vem escolhido</B>. O
            preço de cada valor aparece logo, no tamanho de exemplo. Se o produto não tem escolhas,
            avance.
          </>
        ),
      },
      {
        text: (
          <>
            <B>Passo 5, Medidas:</B> escreva o mínimo, o máximo e o passo da largura e da altura, em
            mm.
          </>
        ),
        detail: (
          <>
            O passo diz de quanto em quanto o cliente pode escrever: com mínimo 500 e passo 10,
            aceita 500, 510, 520… O máximo tem de cair no passo (ex.: 6000 e não 6005).
          </>
        ),
      },
      {
        text: (
          <>
            <B>Passo 6, Rever e publicar:</B> resolva o que estiver na lista de problemas e das
            margens por decidir. Cada problema tem <B>Corrigir</B>, que leva ao passo certo.
          </>
        ),
        detail: (
          <>
            Aqui também ficam as combinações impossíveis (ex.: a cor Verde não existe em inox). Ao
            lado, em todos os passos, o <B>Preço de exemplo</B> mostra o preço com as escolhas que
            fizer e, em «Como se chega a este preço», o custo e a margem de cada linha.
          </>
        ),
      },
      {
        text: (
          <>
            Carregue em <B>Ver como o cliente</B> para experimentar o produto exatamente como fica
            na loja, com o preço ao vivo. Só a equipa vê esta página e não dá para comprar.
          </>
        ),
      },
      {
        text: (
          <>
            Quando estiver tudo certo, carregue em <B>Publicar na loja</B>. No cartão da loja
            aparece o «desde»: o preço com IVA com as medidas no mínimo e as opções que vêm
            escolhidas (o mesmo valor aparece na coluna <B>Preço desde</B> da lista de produtos).
            Acompanha logo os custos do ERP, as margens e o IVA.
          </>
        ),
      },
    ],
    tip: {
      tone: "info",
      text: (
        <>
          Para mudar um produto que já está na loja, carregue em <B>Fazer alterações</B>: cria uma
          cópia em preparação, e a loja continua com a versão antiga até publicar a nova. Quem já
          tinha o produto no carrinho mantém o preço que viu durante a validade do orçamento. Para
          tirar um produto da loja sem o apagar, use <B>Arquivar produto</B>, na Zona de perigo do
          passo 1; <B>Repor produto</B> devolve-o tal como estava.
        </>
      ),
    },
    link: { href: "/admin/produtos", label: "Abrir Produtos" },
  },
  {
    id: "encomendas",
    title: "6. Encomendas",
    intro: (
      <>
        As encomendas feitas na loja. Cada encomenda passa por estes estados: Aguarda pagamento →
        Paga → Produção → Pronta → Enviada → Entregue. O cliente recebe um email sempre que o estado
        muda.
      </>
    ),
    steps: [
      {
        text: (
          <>
            Abra <B>Vendas › Encomendas</B>. Por omissão vê as que estão por tratar. Use os
            separadores para filtrar por estado e a pesquisa para procurar pelo número, nome, email
            ou NIF.
          </>
        ),
        detail: <>O Painel também mostra as mais recentes, com o passo seguinte de cada uma.</>,
      },
      {
        text: (
          <>Abra uma encomenda para ver os artigos, as escolhas do cliente, as moradas e o NIF.</>
        ),
        detail: (
          <>
            Cada artigo mostra o custo e a margem de cada linha. O cliente nunca vê isto. O preço
            fica guardado tal como estava no dia da encomenda.
          </>
        ),
      },
      {
        text: (
          <>
            Avance o estado com o botão do passo seguinte: <B>Marcar como paga</B>,{" "}
            <B>Passar a produção</B>, <B>Marcar como pronta</B>, <B>Marcar como enviada</B>,{" "}
            <B>Marcar como entregue</B>.
          </>
        ),
        detail: (
          <>
            Pode escrever uma <B>Nota para o cliente</B>, que vai no email por baixo da mensagem.
          </>
        ),
      },
      {
        text: (
          <>
            Para cancelar, use <B>Cancelar encomenda</B> e escreva o motivo, que segue no email ao
            cliente.
          </>
        ),
        detail: <>Numa encomenda já paga, o reembolso faz-se à parte, fora do backoffice.</>,
      },
    ],
    tip: {
      tone: "info",
      text: (
        <>
          O <B>Histórico</B> de cada encomenda regista quem mudou o estado e quando.
        </>
      ),
    },
    link: { href: "/admin/encomendas", label: "Abrir Encomendas" },
  },
  {
    id: "clientes",
    title: "7. Clientes",
    intro: <>As pessoas com conta na loja, as suas encomendas e o que autorizaram (RGPD).</>,
    steps: [
      {
        text: (
          <>
            Abra <B>Vendas › Clientes</B> e procure por nome ou email.
          </>
        ),
      },
      {
        text: (
          <>
            Na ficha do cliente vê os contactos, as encomendas e os <B>Consentimentos</B> (por
            exemplo, se aceita receber contactos comerciais).
          </>
        ),
      },
      {
        text: (
          <>
            Se um cliente pedir para apagar os dados, use <B>Apagar conta</B> na{" "}
            <B>Zona de perigo</B> e escreva o email do cliente para confirmar.
          </>
        ),
        detail: (
          <>
            O nome e o email são apagados, mas as encomendas ficam com os dados de faturação
            (obrigação fiscal). Não é possível apagar enquanto houver encomendas em curso.
          </>
        ),
      },
    ],
    tip: {
      tone: "warn",
      text: <>Apagar uma conta não se desfaz.</>,
    },
    link: { href: "/admin/clientes", label: "Abrir Clientes" },
  },
  {
    id: "traducoes",
    title: "8. Traduções",
    intro: (
      <>
        Escreva tudo em português. Os nomes e as descrições do catálogo traduzem-se sozinhos para as
        outras línguas, logo a seguir a guardar.
      </>
    ),
    steps: [
      {
        text: (
          <>
            Abra <B>Configuração › Traduções</B> e escolha a <B>Língua</B>.
          </>
        ),
      },
      {
        text: <>Veja cada texto ao lado do português e corrija o que estiver mal traduzido.</>,
        detail: (
          <>
            Uma tradução corrigida por si nunca é substituída pela automática. Se mudar o português
            depois, aparece «O português mudou: rever».
          </>
        ),
      },
      {
        text: (
          <>
            Se faltar alguma tradução, carregue em <B>Traduzir o que falta</B>.
          </>
        ),
      },
    ],
    link: { href: "/admin/traducoes", label: "Abrir Traduções" },
  },
  {
    id: "parametros",
    title: "9. Parâmetros",
    intro: (
      <>
        Valores que mudam preços e prazos em toda a loja. Cada alteração fica registada com a data e
        com quem a fez.
      </>
    ),
    steps: [
      {
        text: (
          <>
            <B>Taxa de IVA</B>: entra nos preços da loja a partir do momento em que guardar.
          </>
        ),
      },
      {
        text: (
          <>
            <B>Validade dos orçamentos</B>: quanto tempo um produto no carrinho mantém o preço (30
            dias por omissão). Depois disso é recalculado com os custos do dia.
          </>
        ),
      },
      {
        text: (
          <>
            <B>Expirar automaticamente as encomendas por pagar</B>: vazio = desligado. Com um prazo,
            as que passam dele ficam «Expirada» e o cliente recebe um email.
          </>
        ),
      },
      {
        text: (
          <>
            <B>Email para avisos de encomenda nova</B>: recebe um email sempre que entra uma
            encomenda.
          </>
        ),
      },
    ],
    tip: {
      tone: "info",
      text: (
        <>
          Mudar o IVA ou a validade só afeta orçamentos novos. Os que já estão nos carrinhos e as
          encomendas guardam os valores do dia em que foram feitos.
        </>
      ),
    },
    link: { href: "/admin/parametros", label: "Abrir Parâmetros" },
  },
  {
    id: "duvidas",
    title: "Problemas frequentes",
    intro: <>O que fazer quando algo não corre como esperado.</>,
    steps: [
      {
        text: <>«O produto não se publica.»</>,
        detail: (
          <>
            Abra o passo 6 do produto. A lista diz o que falta, quase sempre uma margem por escrever
            ou um máximo que não cai no passo. Siga o <B>Corrigir</B> de cada linha.
          </>
        ),
      },
      {
        text: <>«Um custo do ERP está errado.»</>,
        detail: (
          <>
            Corrija-o no Odoo e carregue em <B>Sincronizar agora</B> em Materiais e custos. A loja
            atualiza os preços de todos os produtos que usam esse artigo.
          </>
        ),
      },
      {
        text: <>«Mudei um produto mas a loja mostra o antigo.»</>,
        detail: (
          <>
            As alterações ficam em preparação até carregar em <B>Publicar na loja</B>. Só o nome, a
            descrição e as fotografias mudam logo.
          </>
        ),
      },
      {
        text: <>«O preço na loja parece estranho.»</>,
        detail: (
          <>
            Abra o produto e, no <B>Preço de exemplo</B> ao lado, escolha as mesmas medidas e opções
            do cliente. «Como se chega a este preço» mostra o custo e a margem de cada linha.
          </>
        ),
      },
    ],
  },
];
