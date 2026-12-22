'use strict';
/* Dados do painel: colunas, chamados, gravação no navegador e desfazer.
   As chaves e o formato são os mesmos das versões anteriores. */
const State = (() => {
  const KEY = 'suan-painel-chamados-v1';
  const COLS_KEY = KEY + '-colunas';
  const UNDO_KEY = KEY + '-desfazer';
  const UNDO_LIMIT = 50;
  const DEFAULT_COLS = [
    { id: 'chamados', name: 'Chamados', color: '#829cf7' },
    { id: 'p3', name: 'Pendentes 3', color: '#f4ae56' },
    { id: 'p2', name: 'Pendentes 2', color: '#e5c45f' },
    { id: 'p1', name: 'Pendentes 1', color: '#bd9bfa' },
    { id: 'resolvidos', name: 'Resolvidos', color: '#5ed2a3' },
    { id: 'semContato', name: 'Finalização sem contato', color: '#6ebeea' },
    { id: 'nivel3', name: '3º Nível', color: '#f08cbd' },
  ];
  const ID = /^(S\d+|\d+)$/;

  let cols = [];
  let tickets = [];
  let onChange = () => {};
  let onSaveError = () => {};

  const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };

  function validCols(list) {
    if (!Array.isArray(list) || !list.length) return null;
    const ok = list.every(c => c && typeof c.id === 'string' && c.id && typeof c.name === 'string' && c.name.trim() && /^#[0-9a-f]{6}$/i.test(c.color));
    if (!ok || new Set(list.map(c => c.id)).size !== list.length) return null;
    return list.map(c => ({ id: c.id, name: c.name.trim().slice(0, 40), color: c.color }));
  }

  /* Coluna de entrada: "chamados" enquanto existir, senão a primeira. */
  const entry = () => cols.find(c => c.id === 'chamados') || cols[0];
  /* Chamado em coluna inexistente vai para a de entrada; nunca é descartado. */
  const settle = list => list.map(t => cols.some(c => c.id === t.col) ? t : { ...t, col: entry().id });

  function load() {
    cols = validCols(read(COLS_KEY)) || DEFAULT_COLS.map(c => ({ ...c }));
    const saved = read(KEY);
    tickets = settle(Array.isArray(saved) ? saved.filter(t => t && typeof t.id === 'string') : []);
  }

  function save() {
    try {
      localStorage.setItem(COLS_KEY, JSON.stringify(cols));
      localStorage.setItem(KEY, JSON.stringify(tickets));
    } catch { onSaveError(); }
  }

  const history = () => { const h = read(UNDO_KEY); return Array.isArray(h) ? h : []; };
  function saveHistory(list) {
    for (let keep = UNDO_LIMIT; keep >= 1; keep = Math.floor(keep / 2)) {
      try { localStorage.setItem(UNDO_KEY, JSON.stringify(list.slice(-keep))); return; } catch { /* sem espaço: guarda menos */ }
    }
  }

  /* Toda alteração passa por aqui, para que Desfazer volte um passo de cada vez. */
  function change(label, next) {
    saveHistory([...history(), { at: Date.now(), label, data: tickets, cols, step: true }]);
    if (next.cols) cols = next.cols;
    tickets = settle(next.tickets || tickets);
    save();
    onChange();
  }

  function undo() {
    const list = history(), last = list.pop();
    if (!last) return null;
    cols = validCols(last.cols) || cols;
    tickets = settle(last.data);
    save();
    try { localStorage.setItem(UNDO_KEY, JSON.stringify(list)); } catch { /* nada a fazer */ }
    onChange();
    return last;
  }

  const parseIds = text => [...new Set(text.toUpperCase().split(/[\s,;|]+/).filter(Boolean))];

  function add(ids) {
    const fresh = ids.filter(id => !tickets.some(t => t.id === id));
    if (fresh.length) change('adicionar ' + fresh.length + ' chamado(s)', { tickets: [...fresh.map(id => ({ id, col: entry().id, novo: true })), ...tickets] });
    return { added: fresh.length, repeated: ids.length - fresh.length };
  }

  /* before: chamado que fica logo depois; sem ele, vai para o fim da coluna. */
  function move(id, col, before) {
    const item = tickets.find(t => t.id === id);
    if (!item || before === id || (!before && item.col === col && tickets.filter(t => t.col === col).at(-1) === item)) return false;
    const moved = item.col === col ? item : { ...item, col, novo: 'movido' };
    const rest = tickets.filter(t => t !== item);
    const at = before ? rest.findIndex(t => t.id === before && t.col === col) : -1;
    rest.splice(at < 0 ? rest.length : at, 0, moved);
    change('mover ' + id, { tickets: rest });
    return true;
  }

  const plain = ({ id, col }) => ({ id, col });
  const toggleSeen = id => change('trocar a cor de ' + id, { tickets: tickets.map(t => t.id !== id ? t : t.novo ? plain(t) : { ...t, novo: true }) });
  const markAllSeen = () => change('marcar todos como vistos', { tickets: tickets.map(plain) });
  const remove = id => change('remover ' + id, { tickets: tickets.filter(t => t.id !== id) });

  /* moves: coluna apagada -> coluna que recebe os chamados dela. */
  const setCols = (next, moves) => change('editar colunas', { cols: next, tickets: tickets.map(t => moves.has(t.col) ? { ...t, col: moves.get(t.col) } : t) });

  return {
    ID, DEFAULT_COLS, KEY, validCols, parseIds, entry, load, change, undo, history, add, move, toggleSeen, markAllSeen, remove, setCols,
    get cols() { return cols; },
    get tickets() { return tickets; },
    listen(changed, failed) { onChange = changed; onSaveError = failed; },
  };
})();
