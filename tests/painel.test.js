'use strict';
/* Testes no navegador, somente com números fictícios. Uso: node tests/painel.test.js */
const { chromium } = require('playwright');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const URL_ = 'file://' + path.resolve(__dirname, '../index.html');
const K = 'suan-painel-chamados-v1';
const file = (name, text, enc) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(text, enc) });

const tests = {
  async 'dados da versão anterior continuam'(p, h) {
    await h.seed([{ id: '1', col: 'p3' }, { id: '2', col: 'p2', novo: 'movido' }, { id: '3', col: 'sumiu' }], { [K + '-desfazer']: [{ at: 1, label: 'antigo', data: [{ id: '9', col: 'p1' }] }] });
    assert.deepEqual(await h.state(), ['1:p3', '2:p2', '3:chamados']);
    assert.equal(await p.textContent('[data-id="2"] .tag'), 'MOVIDO');
    await p.keyboard.press('Control+z');
    assert.deepEqual(await h.state(), ['9:p1']);
  },
  async 'adicionar destaca só os novos'(p, h) {
    await h.seed([{ id: '10', col: 'p3' }, { id: '11', col: 'chamados' }]);
    await p.click('#add'); await p.click('#addSave'); assert.match(await p.textContent('#addError'), /pelo menos/);
    await p.fill('#addInput', 'x1'); await p.click('#addSave'); assert.match(await p.textContent('#addError'), /inválidos: X1/);
    await p.fill('#addInput', '10, 11\ns20;21 21'); await p.keyboard.press('Control+Enter');
    assert.match(await p.textContent('#toastText'), /2 adicionado.*2 já/);
    assert.deepEqual(await h.green(), ['21', 'S20']);
    await p.click('#showNew'); assert.equal(await p.locator('.ticket').count(), 2);
    await p.click('[data-id="21"] .tag'); assert.deepEqual(await h.green(), ['S20']);
    await p.click('#allSeen'); assert.equal(await p.locator('.ticket').count(), 4);
    await p.click('#toastUndo'); assert.deepEqual(await h.green(), ['S20']);
    await p.fill('#search', 's2'); assert.equal(await p.locator('.ticket').count(), 1);
  },
  async 'mover por menu e arrastando'(p, h) {
    await h.seed([{ id: '1', col: 'p3' }, { id: '2', col: 'p3' }, { id: '3', col: 'p2' }]);
    await h.menu('1', 'Pendentes 2'); assert.equal(await p.textContent('[data-id="1"] .tag'), 'MOVIDO');
    await p.dragAndDrop('[data-id="2"]', '.lane[data-col="p1"]'); // coluna vazia, estreita
    assert.deepEqual(await h.state(), ['1:p2', '2:p1', '3:p2']);
    await p.click('#allSeen');
    await p.dragAndDrop('[data-id="1"]', '[data-id="3"]');
    assert.deepEqual(await p.$$eval('.lane[data-col=p2] .ticket', x => x.map(e => e.dataset.id)), ['1', '3']);
    assert.deepEqual(await h.green(), []);
    for (let i = 0; i < 4; i++) await p.keyboard.press('Control+z');
    assert.deepEqual(await h.state(), ['1:p3', '2:p3', '3:p2']);
    await h.menu('1', 'Remover do painel'); assert.equal((await h.state()).length, 2);
    await p.click('#toastUndo'); assert.equal((await h.state()).length, 3);
    await p.reload(); assert.equal((await h.state()).length, 3);
  },
  async 'lista em CSV'(p, h) {
    await h.seed([{ id: '1', col: 'p1' }, { id: '2', col: 'p3' }]);
    const send = async (...f) => { await p.setInputFiles('#csvFile', f); await p.waitForSelector('#importDialog[open]'); };
    await send(file('a.csv', 'Refer\xeancia;Nome\r\n1;"FULANO;\nDE TAL"\r\n', 'latin1'), file('b.csv', '\uFEFFReferência,Nome\nS5,BELTRANO\n'));
    assert(!await p.isVisible('#importWarn')); await p.click('#importMerge');
    assert.deepEqual(await h.state(), ['1:p1', '2:p3', 'S5:chamados']); assert.deepEqual(await h.green(), ['S5']);
    await send(file('c.csv', 'Referência\n' + Array.from({ length: 50 }, (_, i) => i + 1).join('\n')));
    assert(await p.isVisible('#importWarn')); assert.match(await p.textContent('#importReplace'), /remove 1/); await p.click('#importReplace');
    const s = await h.state(); assert.equal(s.length, 50); assert(s.includes('1:p1') && s.includes('2:p3'));
    await p.setInputFiles('#csvFile', file('d.csv', 'a,b\n1,2')); await p.waitForFunction(() => document.querySelector('#toastText').textContent.includes('Referência'));
    assert(!(await p.evaluate(() => JSON.stringify(localStorage))).includes('FULANO'));
  },
  async 'colunas e backup'(p, h) {
    await h.seed([{ id: '1', col: 'chamados' }, { id: '2', col: 'p3' }, { id: '3', col: 'p3' }, { id: '4', col: 'resolvidos' }]);
    const orig = await h.cols(), row = id => `.col-row[data-col="${id}"]`, del = id => p.click(row(id) + ' [title="Apagar coluna"]');
    await p.click('.lane[data-col=p2] .lane-edit');
    assert.equal(await p.evaluate(() => document.activeElement.value), 'Pendentes 2');
    await p.keyboard.press('Control+a'); await p.keyboard.type('Aguardando');
    await p.click('#colAdd'); await p.click('#colSave'); assert.match(await p.textContent('#colError'), /nome/);
    await p.fill('.col-row:last-child input[type=text]', 'aguardando'); await p.click('#colSave'); assert.match(await p.textContent('#colError'), /Já existe/);
    await p.fill('.col-row:last-child input[type=text]', '<b>Urgente</b>'); await p.click('.col-row:last-child [title="Mover para antes"]');
    await del('p3'); await p.selectOption(row('p3') + ' select', 'p1'); await p.click('#colSave');
    assert.deepEqual(await h.cols(), ['Chamados', 'Aguardando', 'Pendentes 1', 'Resolvidos', 'Finalização sem contato', '<b>Urgente</b>', '3º Nível']);
    assert.deepEqual(await h.state(), ['1:chamados', '2:p1', '3:p1', '4:resolvidos']);
    await p.click('#teams'); const msg = await p.inputValue('#teamsText'); assert(msg.includes('AGUARDANDO (0)') && msg.includes('Resolvidos: 1') && msg.includes('• 2  |  3')); await p.click('#teamsDialog [data-close]');
    const [dl] = await Promise.all([p.waitForEvent('download'), h.more('Exportar backup')]);
    const backup = JSON.parse(fs.readFileSync(await dl.path())); assert.equal(backup.columns.length, 7);
    await h.more('Editar colunas'); await del('chamados'); await del('resolvidos'); await p.click('#colSave');
    await p.click('#add'); await p.fill('#addInput', '99'); await p.click('#addSave'); assert((await h.state()).includes('99:p2'));
    const imp = async (o, b) => { await p.setInputFiles('#backupFile', file('b.json', JSON.stringify(o))); await p.waitForSelector('#importDialog[open]'); await p.click(b); };
    await imp(backup, '#importMerge'); assert.equal((await h.cols()).length, 7); assert.equal((await h.state()).length, 5);
    await imp(backup, '#importReplace'); assert.deepEqual(await h.cols(), backup.columns.map(c => c.name)); assert.equal((await h.state()).length, 4);
    await imp({ tickets: [{ id: '2', col: 'p3' }] }, '#importReplace'); assert((await h.cols()).includes('Pendentes 3')); // backup antigo
    await p.setInputFiles('#backupFile', file('x.json', '{')); await p.waitForFunction(() => document.querySelector('#toastText').textContent.includes('não é um backup'));
    for (let i = 0; i < 6; i++) await p.keyboard.press('Control+z');
    assert.deepEqual(await h.cols(), orig); assert.deepEqual(await h.state(), ['1:chamados', '2:p3', '3:p3', '4:resolvidos']);
  },
  async 'duas abas não se sobrescrevem'(p, h) {
    await h.seed([{ id: '1', col: 'p3' }, { id: '2', col: 'p3' }]);
    const q = await p.context().newPage(); await q.goto(URL_);
    await h.menu('1', 'Resolvidos'); await q.waitForSelector('.lane[data-col=resolvidos] [data-id="1"]');
    await q.close();
  },
  async 'quadro cabe na tela'(p, h) {
    await h.seed([...Array.from({ length: 37 }, (_, i) => ({ id: 'S' + (500000 + i), col: 'p3', ...(i < 5 ? { novo: 'movido' } : {}) })), ...Array.from({ length: 8 }, (_, i) => ({ id: '' + (213000 + i), col: 'p2', ...(i < 2 ? { novo: 'movido' } : {}) })), ...Array.from({ length: 5 }, (_, i) => ({ id: '' + (212000 + i), col: 'semContato' }))]);
    for (const [w, ht] of [[1920, 950], [1366, 650], [1024, 700], [390, 780]]) {
      await p.setViewportSize({ width: w, height: ht });
      const o = await p.evaluate(() => ({ y: document.documentElement.scrollHeight - innerHeight, x: document.documentElement.scrollWidth - innerWidth, cut: [...document.querySelectorAll('.ticket')].filter(e => e.scrollWidth > e.clientWidth + 1).length, hid: [...document.querySelectorAll('.cards')].map(c => c.scrollHeight - c.clientHeight) }));
      assert(o.y <= 0 && o.x <= 0 && !o.cut, w + ': ' + JSON.stringify(o));
      if (w >= 1366) assert(o.hid.every(x => x <= 0), 'rolagem em ' + w + ': ' + o.hid);
      if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/tela-' + w + '.png' });
    }
  },
};

(async () => {
  const browser = await chromium.launch();
  const results = await Promise.all(Object.entries(tests).map(async ([name, run]) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 800 } }), p = await ctx.newPage(), errors = [];
    p.setDefaultTimeout(8000);
    p.on('pageerror', e => errors.push(e.message)); p.on('dialog', d => d.accept());
    const h = {
      async seed(tickets, extra = {}) { await p.goto(URL_); await p.evaluate(([k, t, x]) => { localStorage.clear(); localStorage[k] = JSON.stringify(t); for (const i in x) localStorage[i] = JSON.stringify(x[i]); }, [K, tickets, extra]); await p.reload(); },
      state: () => p.$$eval('.ticket', x => x.map(e => e.dataset.id + ':' + e.closest('.lane').dataset.col).sort()),
      green: () => p.$$eval('.ticket.novo', x => x.map(e => e.dataset.id).sort()),
      cols: () => p.$$eval('.lane h2', x => x.map(e => e.textContent)),
      async menu(id, text) { await p.click(`[data-id="${id}"] .ticket-more`); await p.click(`#menu button:text-is("${text}")`); },
      async more(text) { await p.click('#more'); await p.click(`#menu button:text-is("${text}")`); },
    };
    try { await run(p, h); assert.deepEqual(errors, []); console.log('ok   ' + name); return true; }
    catch (e) { console.log('ERRO ' + name + '\n' + e.stack); return false; }
  }));
  await browser.close();
  process.exit(results.every(Boolean) ? 0 : 1);
})();
