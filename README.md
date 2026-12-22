# Painel de Chamados

Painel Kanban estático com colunas editáveis, arrastar e soltar, inclusão em lote, cópia de chamados e resumo para Teams.

## Privacidade

Esta versão publicada **não contém números reais de chamados** no código. Os chamados ficam apenas no armazenamento local do navegador. Nunca publique arquivos `backup-chamados-*.json` no repositório.

## Como usar

Abra `index.html` ou ative GitHub Pages apontando para a raiz da branch main. Abra o painel no site publicado e importe seu backup JSON pelo botão **Importar backup**.

**Atenção:** o armazenamento local é específico do endereço do site e do navegador, não sincroniza automaticamente entre computadores. Faça backups regulares.

## Atualizar os chamados

- **Atualizar pela lista (CSV):** lê a exportação do sistema de chamados e usa somente a coluna `Referência`. Quem já está no painel continua na mesma coluna, e os novos entram em **Chamados**. Se a exportação vier em várias páginas, selecione todos os arquivos juntos.
- **Importar backup:** restaura um backup JSON.

Nos dois casos o painel mostra o que entra e o que sai, e você escolhe entre **Substituir tudo** (remove o que não está no arquivo) e **Manter os outros**. O botão **Desfazer** volta até 10 importações ou remoções.

Para tirar um único chamado, use o menu ▾ do cartão e escolha **Remover do painel**.

## Colunas

Em **⚙ Colunas** dá para criar, renomear, trocar a cor, mudar a ordem e apagar colunas. Ao apagar uma coluna com chamados, você escolhe para onde eles vão. As colunas também entram no backup, e **Desfazer** volta a edição.

Os chamados novos entram na coluna original **Chamados** (mesmo renomeada) ou, se ela for apagada, na primeira coluna.

## Novos e já vistos

Os chamados que entram agora ficam em **verde**, com a etiqueta **NOVO**. Os que mudam de coluna também ficam em verde, com a etiqueta **MOVIDO**. Os que já estavam na coluna não mudam de cor. A marca sai quando você clica na etiqueta ou usa **Marcar todos como vistos**. Clicar em **Já visto** destaca o cartão de novo. **Ver só os verdes** esconde os demais.

Nunca publique os arquivos CSV no repositório: eles contêm nomes e telefones.
