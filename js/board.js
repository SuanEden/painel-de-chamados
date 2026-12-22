'use strict';
/* Desenho do quadro, cartões, arrastar e soltar, e menu suspenso. */
const $ = id => document.getElementById(id);
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (tag === 'button') node.type = 'button';
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const Menu = (() => {
  let anchor = null;
  const box = $('menu');
  function close(refocus) {
    if (box.hidden) return;
    box.hidden = true;
    if (refocus && anchor?.isConnected) anchor.focus();
    anchor = null;
  }
  /* items: {text, color?, danger?, run} | {label} | null (separador) */
  function open(from, items) {
    if (anchor === from) return close(true);
    anchor = from;
    box.replaceChildren(...items.map(item => {
      if (!item) return el('hr');
      if (item.label) return el('div', 'label', item.label);
      const b = el('button', item.danger ? 'danger' : '');
      b.setAttribute('role', 'menuitem');
      if (item.color) { const dot = el('span', 'swatch'); dot.style.background = item.color; b.append(dot); }
      b.append(item.text);
      b.addEventListener('click', () => { close(true); item.run(); });
      return b;
    }));
    box.hidden = false;
    const a = from.getBoundingClientRect(), m = box.getBoundingClientRect();
    const below = a.bottom + 4;
    box.style.left = Math.max(8, Math.min(a.right - m.width, innerWidth - m.width - 8)) + 'px';
    box.style.top = Math.max(8, below + m.height > innerHeight - 8 ? Math.min(a.top - m.height - 4, innerHeight - m.height - 8) : below) + 'px';
    box.querySelector('button').focus();
  }
  box.addEventListener('keydown', e => {
    const list = [...box.querySelectorAll('button')], at = list.indexOf(document.activeElement);
    const go = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: list.length - 1 }[e.key];
    if (go !== undefined) { e.preventDefault(); list.at(go % list.length).focus(); }
    if (e.key === 'Escape') { e.stopPropagation(); close(true); }
    if (e.key === 'Tab') close(true);
  });
  document.addEventListener('pointerdown', e => { if (!box.contains(e.target) && !anchor?.contains(e.target)) close(); });
  addEventListener('resize', () => close());
  return { open, close };
})();

const Board = (() => {
  let actions = {};
  let dragging = null;
  let onlyNew = false;

  const clearMarks = () => document.querySelectorAll('.over, .before').forEach(x => x.classList.remove('over', 'before'));

  function card(ticket) {
    const node = el('div', 'ticket' + (ticket.novo ? ' novo' : ''));
    node.draggable = true;
    node.dataset.id = ticket.id;
    const id = el('button', 'ticket-id', ticket.id);
    id.title = 'Copiar número';
    id.setAttribute('aria-label', 'Copiar número ' + ticket.id);
    id.addEventListener('click', () => actions.copy(ticket.id));
    node.append(id);
    if (ticket.novo) {
      const tag = el('button', 'tag', ticket.novo === 'movido' ? 'MOVIDO' : 'NOVO');
      tag.title = 'Marcar como visto';
      tag.setAttribute('aria-label', tag.textContent + ': marcar ' + ticket.id + ' como visto');
      tag.addEventListener('click', () => State.toggleSeen(ticket.id));
      node.append(tag);
    }
    const more = el('button', 'ticket-more', '⋮');
    more.title = 'Mover e outras opções';
    more.setAttribute('aria-label', 'Opções do chamado ' + ticket.id);
    more.setAttribute('aria-haspopup', 'menu');
    more.addEventListener('click', () => Menu.open(more, [
      { label: 'Mover para' },
      ...State.cols.filter(c => c.id !== ticket.col).map(c => ({ text: c.name, color: c.color, run: () => actions.move(ticket.id, c.id) })),
      null,
      { text: ticket.novo ? 'Marcar como visto' : 'Destacar em verde', run: () => State.toggleSeen(ticket.id) },
      { text: 'Remover do painel', danger: true, run: () => actions.remove(ticket.id) },
    ]));
    node.append(more);

    node.addEventListener('dragstart', e => {
      dragging = ticket.id;
      node.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', ticket.id);
    });
    node.addEventListener('dragend', () => { dragging = null; node.classList.remove('dragging'); clearMarks(); });
    return node;
  }

  function lane(col, filter) {
    const all = State.tickets.filter(t => t.col === col.id);
    const shown = all.filter(t => t.id.includes(filter) && (!onlyNew || t.novo));
    const node = el('section', 'lane' + (all.length ? '' : ' empty'));
    node.dataset.col = col.id;
    node.setAttribute('aria-label', col.name + ', ' + all.length + ' chamados');
    node.style.setProperty('--color', col.color);
    /* Quanto mais cartões, mais larga: até quatro vezes uma coluna comum. */
    node.style.setProperty('--grow', Math.min(4, Math.max(1, Math.ceil(all.length / 10))));

    const head = el('div', 'lane-head');
    const edit = el('button', 'lane-edit', '✎');
    edit.title = 'Editar coluna';
    edit.setAttribute('aria-label', 'Editar coluna ' + col.name);
    edit.addEventListener('click', () => actions.editCols(col.id));
    const title = el('h2', '', col.name);
    title.title = col.name;
    head.append(title, el('span', 'count', shown.length === all.length ? all.length : shown.length + ' de ' + all.length), edit);
    node.append(head);
    if (all.length) {
      const cards = el('div', 'cards');
      cards.append(...shown.map(card));
      if (!shown.length) cards.append(el('div', 'no-match', 'Nada aqui com este filtro.'));
      node.append(cards);
    }

    node.addEventListener('dragover', e => {
      if (!dragging) return;
      e.preventDefault();
      clearMarks();
      node.classList.add('over');
      const over = e.target.closest('.ticket');
      if (over && over.dataset.id !== dragging) over.classList.add('before');
    });
    node.addEventListener('dragleave', e => { if (!node.contains(e.relatedTarget)) clearMarks(); });
    node.addEventListener('drop', e => {
      if (!dragging) return;
      e.preventDefault();
      const id = dragging, before = e.target.closest('.ticket')?.dataset.id;
      dragging = null;
      clearMarks();
      actions.move(id, col.id, before);
    });
    return node;
  }

  function render() {
    const board = $('board'), total = State.tickets.length, news = State.tickets.filter(t => t.novo).length;
    if (!news) onlyNew = false;
    const scroll = new Map([...board.querySelectorAll('.lane')].map(l => [l.dataset.col, l.querySelector('.cards')?.scrollTop || 0]));
    const left = board.scrollLeft, focused = document.activeElement?.closest?.('.ticket')?.dataset.id;
    board.replaceChildren(...State.cols.map(c => lane(c, $('search').value.trim().toUpperCase())));
    for (const l of board.children) { const cards = l.querySelector('.cards'); if (cards) cards.scrollTop = scroll.get(l.dataset.col) || 0; }
    board.scrollLeft = left;
    if (focused) board.querySelector('.ticket[data-id="' + CSS.escape(focused) + '"] .ticket-more')?.focus({ preventScroll: true });
    board.hidden = !total;
    $('welcome').hidden = !!total;
    $('summary').textContent = total + (total === 1 ? ' chamado' : ' chamados') + ', salvos só neste navegador';
    $('newCount').textContent = news;
    $('showNew').disabled = !news;
    $('allSeen').hidden = !news;
    $('showAll').setAttribute('aria-pressed', !onlyNew);
    $('showNew').setAttribute('aria-pressed', onlyNew);
  }

  return { render, setup(a) { actions = a; }, showOnlyNew(v) { onlyNew = v; render(); } };
})();
