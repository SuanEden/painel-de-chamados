'use strict';
/* Liga os botões e as janelas aos dados. */
(() => {
  /* Avisos */
  let toastTimer;
  function toast(text, canUndo) {
    $('toastText').textContent = text;
    $('toastUndo').hidden = !canUndo;
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('toast').hidden = true, canUndo ? 7000 : 3500);
  }
  function undo() {
    const last = State.history().at(-1);
    if (!last) return toast('Não há nada para desfazer.');
    /* Registros de versões antigas não guardavam cada movimento. */
    if (!last.step && !confirm('Voltar o painel para como estava em ' + new Date(last.at).toLocaleString('pt-BR') + ', antes de: ' + last.label + '?\n\nO que você mudou depois disso será perdido.')) return;
    State.undo();
    toast('Desfeito: ' + last.label + '.');
  }
  $('toastUndo').addEventListener('click', undo);

  async function copy(text, message) {
    try {
      if (navigator.clipboard && isSecureContext) await navigator.clipboard.writeText(text);
      else {
        const area = el('textarea');
        area.value = text;
        area.style.cssText = 'position:fixed;opacity:0';
        (document.querySelector('dialog[open]') || document.body).append(area);
        area.select();
        const ok = document.execCommand('copy');
        area.remove();
        if (!ok) throw Error();
      }
      toast(message);
      return true;
    } catch { toast('Não foi possível copiar. Selecione o texto e use Ctrl+C.'); return false; }
  }

  /* Janelas */
  document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));
  document.querySelectorAll('[data-click]').forEach(b => b.addEventListener('click', () => $(b.dataset.click).click()));

  /* Adicionar */
  $('add').addEventListener('click', () => { $('addError').textContent = ''; $('addDialog').showModal(); $('addInput').focus(); });
  function saveAdd() {
    const ids = State.parseIds($('addInput').value), bad = ids.filter(id => !State.ID.test(id));
    if (!ids.length) { $('addError').textContent = 'Cole pelo menos um número.'; return; }
    if (bad.length) { $('addError').textContent = 'Números inválidos: ' + bad.slice(0, 8).join(', ') + '. Use por exemplo 202462 ou S542485.'; return; }
    const r = State.add(ids);
    $('addInput').value = '';
    $('addDialog').close();
    toast(r.added + ' adicionado(s) em ' + State.entry().name + (r.repeated ? ', ' + r.repeated + ' já estava(m) no painel.' : '.'), r.added > 0);
  }
  $('addSave').addEventListener('click', saveAdd);
  $('addInput').addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') saveAdd(); });

  /* Teams */
  $('teams').addEventListener('click', () => { $('teamsText').value = Files.teamsMessage(); $('teamsDialog').showModal(); });
  $('teamsCopy').addEventListener('click', async () => { if (await copy($('teamsText').value, 'Mensagem copiada.')) $('teamsDialog').close(); else $('teamsText').select(); });

  /* Importação */
  let pending = null;
  function review(p) {
    pending = p;
    const cols = [...p.mergeCols, ...State.cols.filter(c => !p.mergeCols.some(m => m.id === c.id))];
    const group = (title, list) => list.length ? title + '\n' + cols.map(c => {
      const ids = list.filter(t => t.col === c.id).map(t => t.id);
      return ids.length ? c.name + ': ' + ids.join(', ') : '';
    }).filter(Boolean).join('\n') : '';
    $('importInfo').textContent = p.info;
    $('impKeep').textContent = p.items.length - p.fresh.length;
    $('impNew').textContent = p.fresh.length;
    $('impGone').textContent = p.gone.length;
    $('importWarn').hidden = !p.warning;
    $('importWarn').textContent = p.warning;
    $('importList').textContent = [group('Saem se você substituir', p.gone), group('Entram no painel', p.fresh)].filter(Boolean).join('\n\n') || 'Nenhum chamado entra nem sai.';
    $('importReplace').textContent = p.gone.length ? 'Substituir tudo (remove ' + p.gone.length + ')' : 'Aplicar';
    $('importMerge').hidden = !p.gone.length;
    $('importDialog').showModal();
  }
  function applyImport(replace) {
    if (!pending) return;
    const p = pending;
    pending = null;
    $('importDialog').close();
    Files.apply(p, replace);
    toast('Painel com ' + State.tickets.length + ' chamados: ' + p.fresh.length + ' novo(s)' + (replace ? ', ' + p.gone.length + ' removido(s).' : '.'), true);
  }
  $('importReplace').addEventListener('click', () => applyImport(true));
  $('importMerge').addEventListener('click', () => applyImport(false));
  const picker = (button, input, read) => {
    $(button).addEventListener('click', () => $(input).click());
    $(input).addEventListener('change', async () => {
      const files = [...$(input).files];
      $(input).value = '';
      if (!files.length) return;
      try { review(await read(files)); } catch (err) { toast('Não foi possível importar: ' + err.message + '.'); }
    });
  };
  picker('csv', 'csvFile', files => Files.planFromCsv(files));
  picker('importBackup', 'backupFile', files => Files.planFromBackup(files[0]));

  /* Colunas: edita um rascunho e só aplica ao salvar */
  const PALETTE = ['#829cf7', '#5ed2a3', '#f4ae56', '#f08cbd', '#6ebeea', '#bd9bfa', '#e5c45f', '#f07f7f'];
  let draft = [];
  function drawCols(focusId) {
    const live = draft.filter(c => !c.gone);
    const button = (text, label, run, off) => {
      const b = el('button', '', text);
      b.title = label;
      b.setAttribute('aria-label', label);
      b.disabled = !!off;
      b.addEventListener('click', run);
      return b;
    };
    $('colList').replaceChildren(...draft.map(c => {
      const row = el('div', 'col-row' + (c.gone ? ' gone' : ''));
      row.dataset.col = c.id;
      const n = State.tickets.filter(t => t.col === c.id).length;
      if (c.gone) {
        row.append(el('span', '', '“' + c.name + '” será apagada.' + (n ? ' Mover ' + n + ' chamado(s) para:' : ' Ela está vazia.')));
        if (n) {
          const target = el('select');
          target.setAttribute('aria-label', 'Destino dos chamados de ' + c.name);
          for (const o of live) { const op = el('option', '', o.name || '(sem nome)'); op.value = o.id; target.append(op); }
          if (!live.some(o => o.id === c.to)) c.to = live[0].id;
          target.value = c.to;
          target.addEventListener('change', () => c.to = target.value);
          row.append(target);
        }
        row.append(button('Manter', 'Não apagar ' + c.name, () => { c.gone = false; drawCols(); }));
        return row;
      }
      const color = el('input');
      color.type = 'color';
      color.value = c.color;
      color.setAttribute('aria-label', 'Cor de ' + (c.name || 'nova coluna'));
      color.addEventListener('input', () => c.color = color.value);
      const name = el('input');
      name.type = 'text';
      name.maxLength = 40;
      name.value = c.name;
      name.placeholder = 'Nome da coluna';
      name.setAttribute('aria-label', 'Nome da coluna');
      name.addEventListener('input', () => c.name = name.value);
      const at = live.indexOf(c);
      const swap = step => () => {
        const i = draft.indexOf(c), j = draft.indexOf(live[at + step]);
        [draft[i], draft[j]] = [draft[j], draft[i]];
        drawCols();
      };
      row.append(color, name, button('↑', 'Mover para antes', swap(-1), at === 0), button('↓', 'Mover para depois', swap(1), at === live.length - 1),
        button('✕', 'Apagar coluna', () => { if (c.fresh) draft = draft.filter(x => x !== c); else c.gone = true; drawCols(); }, live.length === 1));
      return row;
    }));
    $('colError').textContent = '';
    if (focusId) {
      const input = $('colList').querySelector('[data-col="' + CSS.escape(focusId) + '"] input[type=text]');
      input?.focus();
      input?.scrollIntoView({ block: 'nearest' });
    }
  }
  function editCols(focusId) {
    draft = State.cols.map(c => ({ ...c }));
    $('colsDialog').showModal();
    drawCols(focusId);
  }
  $('colAdd').addEventListener('click', () => {
    const id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    draft.push({ id, name: '', color: PALETTE[draft.length % PALETTE.length], fresh: true });
    drawCols(id);
  });
  $('colSave').addEventListener('click', () => {
    const live = draft.filter(c => !c.gone).map(c => ({ id: c.id, name: c.name.trim(), color: c.color }));
    const names = live.map(c => c.name.toLowerCase());
    if (names.includes('')) { $('colError').textContent = 'Dê um nome para todas as colunas.'; return; }
    const twice = live.find((c, i) => names.indexOf(names[i]) !== i);
    if (twice) { $('colError').textContent = 'Já existe outra coluna chamada “' + twice.name + '”.'; return; }
    $('colsDialog').close();
    State.setCols(live, new Map(draft.filter(c => c.gone).map(c => [c.id, c.to])));
    toast('Colunas salvas.', true);
  });

  /* Topo */
  $('search').addEventListener('input', Board.render);
  $('showAll').addEventListener('click', () => Board.showOnlyNew(false));
  $('showNew').addEventListener('click', () => Board.showOnlyNew(true));
  $('allSeen').addEventListener('click', () => { State.markAllSeen(); toast('Todos marcados como vistos.', true); });
  $('more').addEventListener('click', () => {
    const last = State.history().at(-1);
    Menu.open($('more'), [
      ...(last ? [{ text: 'Desfazer: ' + last.label, run: undo }, null] : []),
      { text: 'Editar colunas', run: () => editCols() },
      null,
      { text: 'Exportar backup', run: () => { Files.downloadBackup(); toast('Backup exportado.'); } },
      { text: 'Importar backup', run: () => $('importBackup').click() },
    ]);
  });
  document.addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]') || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
  });

  /* Início */
  Board.setup({
    copy: id => copy(id, 'Chamado ' + id + ' copiado.'),
    move: (id, col, before) => { const from = State.tickets.find(t => t.id === id)?.col; if (State.move(id, col, before) && from !== col) toast(id + ' movido para ' + State.cols.find(c => c.id === col).name + '.', true); },
    remove: id => { State.remove(id); toast('Chamado ' + id + ' removido.', true); },
    editCols,
  });
  State.listen(() => { $('toast').hidden = true; Board.render(); }, () => alert('Não foi possível salvar no navegador. Exporte um backup agora para não perder as mudanças.'));
  State.load();
  /* Outra aba alterou o painel: acompanha, para uma não apagar o trabalho da outra. */
  addEventListener('storage', e => { if (e.key === null || e.key.startsWith(State.KEY)) { State.load(); Board.render(); } });
  Board.render();
})();
