# Painel de Chamados

Quadro para acompanhar chamados, com colunas editáveis. É um site estático: não tem servidor nem instalação.

Site: https://suaneden.github.io/painel-de-chamados/

## Privacidade

Os chamados ficam somente no navegador, no endereço em que o painel foi aberto. Não há sincronização entre computadores: exporte backups regularmente.

Nunca publique backups (`backup-chamados-*.json`) nem listas em CSV neste repositório. O CSV contém nomes e telefones; o painel lê apenas a coluna `Referência`.

## Como usar

- **Adicionar:** cole um ou vários números. Os repetidos são ignorados.
- **Atualizar lista:** compara o painel com a exportação do sistema e mostra o que entra e o que sai. **Substituir tudo** remove o que não está na lista; **Manter os outros** só acrescenta. Se a exportação tiver várias páginas, selecione os arquivos juntos.
- **Mover:** arraste o cartão ou use o menu ⋮. Clique no número para copiá-lo.
- **Verdes:** chamados que acabaram de entrar (NOVO) ou de mudar de coluna (MOVIDO). Clique na etiqueta para marcar como visto.
- **Colunas:** o lápis ✎ da coluna, ou o menu ⋯, permite criar, renomear, colorir, ordenar e apagar. Colunas vazias ficam estreitas, mas continuam recebendo cartões.
- **Desfazer:** `Ctrl+Z` ou o menu ⋯ voltam até 50 alterações.
- **Backup:** exportar e importar ficam no menu ⋯ e incluem as colunas.

Chamados novos entram na coluna original **Chamados**, mesmo renomeada; se ela for apagada, entram na primeira.

## Código

| Arquivo | Responsabilidade |
| --- | --- |
| `index.html` | Estrutura da página e das janelas |
| `css/style.css` | Aparência |
| `logo.svg` | Logo do topo e ícone da aba |
| `js/state.js` | Chamados, colunas, gravação e desfazer |
| `js/files.js` | CSV, backup e mensagem para Teams |
| `js/board.js` | Quadro, cartões, arrastar e menus |
| `js/app.js` | Liga botões e janelas aos dados |

Ao alterar CSS ou JS, aumente o `?v=` em `index.html` para o navegador buscar a versão nova.

Testes, com o Playwright instalado: `node tests/painel.test.js`
