'use strict';
/* Entrada e saída: lista em CSV, backup em JSON e mensagem para o Teams. */
const Files = (() => {
  function parseCsv(text) {
    text = text.replace(/^\uFEFF/, '');
    const head = text.split(/\r?\n/, 1)[0];
    const sep = [',', ';', '\t'].sort((a, b) => head.split(b).length - head.split(a).length)[0];
    const rows = [];
    let row = [], cell = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c !== '"') cell += c;
        else if (text[i + 1] === '"') { cell += '"'; i++; }
        else quoted = false;
      } else if (c === '"') quoted = true;
      else if (c === sep) { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (c !== '\r') cell += c;
    }
    row.push(cell); rows.push(row);
    return rows.filter(r => r.some(x => x.trim()));
  }

  /* Usa somente a coluna Referência: nomes e telefones são ignorados. */
  async function csvIds(file) {
    if (file.size > 5e6) throw Error(file.name + ' é muito grande');
    const buffer = await file.arrayBuffer();
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(buffer); } catch { text = new TextDecoder('windows-1252').decode(buffer); }
    const [head = [], ...rows] = parseCsv(text);
    const at = head.findIndex(h => h.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase() === 'referencia');
    if (at < 0) throw Error('não achei a coluna "Referência" em ' + file.name);
    const ids = rows.map(r => (r[at] || '').trim().toUpperCase());
    const bad = ids.find(id => !State.ID.test(id));
    if (bad !== undefined) throw Error('número inválido em ' + file.name + ': ' + (bad || '(vazio)'));
    if (!ids.length) throw Error(file.name + ' não tem chamados');
    return ids;
  }

  /* Plano de importação: o que fica, o que entra e o que sai. */
  function plan(items, extra) {
    const now = new Map(State.tickets.map(t => [t.id, t]));
    items = items.map(t => {
      const known = now.get(t.id);
      const novo = known ? known.novo : State.tickets.length ? true : t.novo === 'movido' ? 'movido' : t.novo === true;
      return novo ? { id: t.id, col: t.col, novo } : { id: t.id, col: t.col };
    });
    const ids = new Set(items.map(t => t.id));
    return { items, fresh: items.filter(t => !now.has(t.id)), gone: State.tickets.filter(t => !ids.has(t.id)), replaceCols: State.cols, mergeCols: State.cols, warning: '', ...extra };
  }

  async function planFromCsv(files) {
    const lists = await Promise.all(files.map(csvIds));
    const ids = new Set(lists.flat()), have = new Set(State.tickets.map(t => t.id));
    const items = [...[...ids].filter(id => !have.has(id)).map(id => ({ id, col: State.entry().id, novo: true })), ...State.tickets.filter(t => ids.has(t.id))];
    return plan(items, {
      label: 'atualizar pela lista',
      info: (files.length > 1 ? files.length + ' arquivos com ' : 'A lista tem ') + ids.size + ' chamados. Os que já estão no painel continuam na mesma coluna; os novos entram em ' + State.entry().name + '.',
      warning: lists.every(l => l.length % 50 === 0) ? 'A lista tem um número redondo de linhas (' + lists.map(l => l.length).join(', ') + ') e pode ter sido cortada por página. Se houver mais páginas, exporte todas e selecione os arquivos juntos.' : '',
    });
  }

  async function planFromBackup(file) {
    if (file.size > 2e6) throw Error('arquivo muito grande');
    const invalid = () => Error('este arquivo não é um backup válido do painel');
    let backup;
    try { backup = JSON.parse(await file.text()); } catch { throw invalid(); }
    const items = backup?.tickets, own = State.validCols(backup?.columns);
    if (!Array.isArray(items) || (backup.columns && !own)) throw invalid();
    const missing = list => list.filter(c => !State.cols.some(x => x.id === c.id));
    /* Backups antigos não têm colunas: vale o que está no painel mais as originais. */
    const known = own || [...State.cols, ...missing(State.DEFAULT_COLS)];
    if (!items.every(t => t && typeof t.id === 'string' && State.ID.test(t.id) && known.some(c => c.id === t.col)) || new Set(items.map(t => t.id)).size !== items.length) throw invalid();
    const merged = [...State.cols, ...missing(known).filter(c => own || items.some(t => t.col === c.id))];
    return plan(items, {
      label: 'importar backup',
      info: 'O backup tem ' + items.length + ' chamados. Cada um fica na coluna gravada no backup.',
      warning: items.length ? '' : 'Este backup está vazio: substituir vai limpar o painel.',
      replaceCols: own || merged,
      mergeCols: merged,
    });
  }

  function apply(p, replace) {
    State.change(p.label, { cols: replace ? p.replaceCols : p.mergeCols, tickets: replace ? p.items : [...p.items, ...p.gone] });
  }

  function downloadBackup() {
    const now = new Date().toISOString();
    const content = { app: 'Painel de Chamados Suan', version: 1, exportedAt: now, columns: State.cols, tickets: State.tickets };
    const url = URL.createObjectURL(new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'backup-chamados-' + now.slice(0, 10) + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const ICONS = { chamados: '📥', p3: '🟠', p2: '🟡', p1: '🟣', resolvidos: '✅', semContato: '📞', nivel3: '🔵' };
  function teamsMessage() {
    const date = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Fortaleza', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date());
    const inCol = id => State.tickets.filter(t => t.col === id).map(t => t.id);
    const done = State.cols.find(c => c.id === 'resolvidos');
    const lines = ['ATUALIZAÇÃO DE CHAMADOS | ' + date, '', 'Olá, equipe!', '', 'Segue a posição atual dos atendimentos sob meu acompanhamento.',
      'Total: ' + State.tickets.length + ' chamados' + (done ? ' | ' + done.name + ': ' + inCol(done.id).length : ''), ''];
    for (const col of State.cols) {
      const ids = inCol(col.id);
      lines.push((ICONS[col.id] || '🔹') + ' ' + col.name.toUpperCase() + ' (' + ids.length + ')');
      if (!ids.length) lines.push('Nenhum chamado nesta etapa.');
      for (let i = 0; i < ids.length; i += 6) lines.push('• ' + ids.slice(i, i + 6).join('  |  '));
      lines.push('');
    }
    return [...lines, 'Obrigado!'].join('\n');
  }

  return { planFromCsv, planFromBackup, apply, downloadBackup, teamsMessage };
})();
