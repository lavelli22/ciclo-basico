'use strict';
// Ciclo Básico: quiz com revisão espaçada. Tudo fica só neste aparelho (localStorage).
const KEY = 'ciclo-basico:v1', GAPS = [1, 1, 3, 7, 15, 30], AGAIN_AFTER = 8;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const dayKey = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const plusDays = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return dayKey(d); };
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pct = (a, b) => (b ? Math.round(100 * a / b) : 0);
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);

const empty = () => ({ v: 1, cards: {}, log: {}, size: 10, session: null });
const int = (x, max = 1e6) => (Number.isInteger(x) && x >= 0 && x <= max ? x : 0);
const isDay = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x);
// Aceita só o que o app entende, para um backup estragado não travar nada.
function clean(raw) {
  const s = empty(); if (!raw || raw.v !== 1) return null;
  for (const [id, c] of Object.entries(raw.cards || {})) if (QUESTIONS[id] && c && isDay(c.due)) s.cards[id] = { box: int(c.box, 5), due: c.due, n: int(c.n), ok: int(c.ok), last: c.last ? 1 : 0 };
  for (const [d, x] of Object.entries(raw.log || {})) if (isDay(d) && Array.isArray(x)) s.log[d] = [int(x[0]), int(x[1])];
  if ([10, 20, 50].includes(raw.size)) s.size = raw.size;
  const z = raw.session;
  if (z && Array.isArray(z.queue) && z.queue.length && z.queue.every(e => e && QUESTIONS[e.id]) && z.pos >= 0 && z.pos < z.queue.length && Array.isArray(z.order) && z.order.length === 4) s.session = { title: String(z.title).slice(0, 60), queue: z.queue.map(e => ({ id: +e.id, r: e.r ? 1 : 0 })), pos: int(z.pos), order: z.order.map(x => int(x, 3)), pick: z.pick === null ? null : int(z.pick, 3), ok: int(z.ok), total: int(z.total), missed: (z.missed || []).filter(i => QUESTIONS[i]) };
  return s;
}
let state; try { state = clean(JSON.parse(localStorage.getItem(KEY))) || empty(); } catch (e) { state = empty(); }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { toast('Não consegui salvar. Verifique o espaço do aparelho.'); } };
let tab = 'study', inQuiz = false, result = null, query = '', filter = '';

let toastTimer; function toast(text) { $('toast').textContent = text; $('toast').classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), 2600); }
const ALL = QUESTIONS.map((_, i) => i), bySubject = SUBJECTS.map((_, s) => ALL.filter(i => QUESTIONS[i].s === s));
const seen = ids => ids.filter(i => state.cards[i]);
const due = () => ALL.filter(i => state.cards[i] && state.cards[i].due <= dayKey());
const missed = () => ALL.filter(i => state.cards[i] && !state.cards[i].last);
const tally = ids => ids.reduce((t, i) => { const c = state.cards[i]; return c ? [t[0] + c.ok, t[1] + c.n] : t; }, [0, 0]);
function streak() { let n = 0, k = state.log[dayKey()] ? 0 : -1; while (state.log[plusDays(k)]) { n++; k--; } return n; }

// Inéditas primeiro; depois as que vencem antes.
function choose(ids) {
  const fresh = shuffle(ids.filter(i => !state.cards[i])), old = shuffle(seen(ids)).sort((a, b) => (state.cards[a].due < state.cards[b].due ? -1 : state.cards[a].due > state.cards[b].due ? 1 : 0));
  return shuffle([...fresh, ...old].slice(0, state.size));
}
function start(title, ids) {
  if (!ids.length) return;
  state.session = { title, queue: ids.map(id => ({ id, r: 0 })), pos: 0, order: shuffle([0, 1, 2, 3]), pick: null, ok: 0, total: ids.length, missed: [] };
  inQuiz = true; result = null; save(); draw(true);
}
function answer(i) {
  const z = state.session; if (!z || z.pick !== null) return;
  const { id, r } = z.queue[z.pos], right = i === 0; z.pick = i;
  if (!r) {   // só a primeira tentativa conta no placar
    const old = state.cards[id] || { box: 0, n: 0, ok: 0 }, box = right ? Math.min(5, old.n ? old.box + 1 : 2) : 0;
    state.cards[id] = { box, due: plusDays(GAPS[box]), n: old.n + 1, ok: old.ok + (right ? 1 : 0), last: right ? 1 : 0 };
    const day = state.log[dayKey()] || [0, 0]; state.log[dayKey()] = [day[0] + 1, day[1] + (right ? 1 : 0)];
    if (right) z.ok++; else z.missed.push(id);
  }
  if (!right) z.queue.splice(Math.min(z.queue.length, z.pos + 1 + AGAIN_AFTER), 0, { id, r: 1 });   // a errada volta na mesma rodada
  save(); draw(); $('why').scrollIntoView({ block: 'nearest' }); $('next').focus({ preventScroll: true });
}
function next() {
  const z = state.session; if (z.pos + 1 >= z.queue.length) { result = { title: z.title, ok: z.ok, total: z.total, missed: z.missed }; state.session = null; inQuiz = false; }
  else { z.pos++; z.pick = null; z.order = shuffle([0, 1, 2, 3]); }
  save(); draw(true);
}

const bar = (a, b) => `<span class="bar" aria-hidden="true"><i style="width:${pct(a, b)}%"></i></span>`;
function quizView() {
  const z = state.session, e = z.queue[z.pos], q = QUESTIONS[e.id], done = z.pick !== null, right = z.pick === 0;
  return `<div class="top"><button class="mini" data-act="leave">Sair</button><span>${z.pos + 1} de ${z.queue.length}</span></div><div class="track"><i style="width:${pct(z.pos + (done ? 1 : 0), z.queue.length)}%"></i></div>
  <section class="slide"><header>${esc(SUBJECTS[q.s])}${e.r ? ' · de novo' : ''}</header><p>${esc(q.q)}</p></section>
  ${z.order.map(i => { const c = !done ? '' : i === 0 ? ' good' : i === z.pick ? ' bad' : ' off'; return `<button class="opt${c}" data-act="pick" data-i="${i}"${done ? ' disabled' : ''}>${done ? `<b>${i === 0 ? '✓' : i === z.pick ? '✕' : ''}</b>` : ''}<span>${esc(q.a[i])}</span></button>`; }).join('')}
  ${done ? `<section id="why" class="card why ${right ? 'ok' : 'no'}" aria-live="polite"><h2>${right ? 'Certo' : 'Errou. A certa é: ' + esc(q.a[0])}</h2><p>${esc(q.why)}</p><p class="ref">Para estudar: ${esc(q.ref)}</p><button id="next" class="btn" data-act="next">${z.pos + 1 >= z.queue.length ? 'Ver resultado' : 'Próxima'}</button></section>` : ''}`;
}
function resultView() {
  const r = result; return `<h1>${r.ok} de ${r.total}</h1><p class="hint">${esc(r.title)} · ${pct(r.ok, r.total)}% de acerto na primeira tentativa</p>
  ${r.missed.length ? `<h2>Para rever</h2><section class="card">${r.missed.map(entry).join('')}</section>` : '<section class="card">Nenhum erro nesta rodada.</section>'}
  ${r.missed.length ? '<button class="btn" data-act="redo">Refazer as que errei</button>' : ''}<button class="btn quiet" data-act="home">Voltar ao início</button>`;
}
const entry = i => { const q = QUESTIONS[i]; return `<details><summary>${esc(q.q)}</summary><p><b>${esc(q.a[0])}</b></p><p>${esc(q.why)}</p><p class="ref">${esc(SUBJECTS[q.s])} · ${esc(q.ref)}</p></details>`; };
function studyView() {
  const d = due().length, m = missed().length, z = state.session;
  return `<h1>Ciclo Básico</h1><p class="hint">${QUESTIONS.length} perguntas em ${SUBJECTS.length} matérias</p>
  ${z ? `<section class="card"><b>Rodada em andamento</b><p class="hint">${esc(z.title)} · pergunta ${z.pos + 1} de ${z.queue.length}</p><button class="btn" data-act="resume">Continuar</button></section>` : ''}
  <section class="card hero"><strong>${d ? plural(d, 'pergunta para revisar', 'perguntas para revisar') : 'Todas as matérias'}</strong><p>${d ? 'Chegou a hora de rever o que você já respondeu.' : 'Uma mistura, começando pelas que você ainda não viu.'}</p><button class="btn" data-act="${d ? 'due' : 'mix'}">${d ? 'Revisar agora' : 'Começar'}</button></section>
  <div class="seg" role="group" aria-label="Perguntas por rodada">${[10, 20, 50].map(n => `<button data-act="size" data-i="${n}" aria-pressed="${state.size === n}">${n} perguntas</button>`).join('')}</div>
  ${d ? '<button class="btn quiet" data-act="mix">Misturar todas as matérias</button>' : ''}${m ? `<button class="btn quiet" data-act="missed">Rever as que errei (${m})</button>` : ''}
  <h2>Escolher a matéria</h2>${AREAS.map(([name, subs], k) => `<section class="card"><div class="area"><h3>${esc(name)}</h3><button class="mini" data-act="area" data-i="${k}" aria-label="Estudar toda a área ${esc(name)}">Tudo</button></div>${subs.map(s => { const ids = bySubject[s], n = seen(ids).length; return `<button class="row" data-act="subject" data-i="${s}"><span>${esc(SUBJECTS[s])}<small>${n} de ${ids.length} vistas</small></span>${bar(n, ids.length)}</button>`; }).join('')}</section>`).join('')}`;
}
const found = () => { const w = plain(query).split(/\s+/).filter(Boolean); return ALL.filter(i => { const q = QUESTIONS[i]; if (filter !== '' && q.s !== +filter) return false; const text = plain(q.q + ' ' + q.a[0] + ' ' + q.why + ' ' + SUBJECTS[q.s]); return w.every(x => text.includes(x)); }); };
const listView = () => { const f = found(); return `<p class="hint">${plural(f.length, 'pergunta', 'perguntas')}. Toque para ver a resposta.</p>${f.length ? `<section class="card">${f.map(entry).join('')}</section>` : '<section class="card">Nada encontrado. Tente outra palavra.</section>'}`; };
const searchView = () => `<h1>Consultar</h1><p class="hint">Leia as perguntas com a resposta e a explicação.</p><input id="q" type="search" placeholder="Buscar, por exemplo: aldosterona" aria-label="Buscar" value="${esc(query)}"><select id="f" aria-label="Matéria"><option value="">Todas as matérias</option>${SUBJECTS.map((s, i) => `<option value="${i}"${filter === String(i) ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select><div id="list">${listView()}</div>`;
function progressView() {
  const [ok, n] = tally(ALL), days = Array.from({ length: 14 }, (_, k) => plusDays(k - 13)), top = Math.max(1, ...days.map(d => (state.log[d] || [0])[0]));
  const rows = SUBJECTS.map((name, s) => [name, ...tally(bySubject[s]), s]).filter(r => r[2]), weak = rows.filter(r => r[2] >= 3 && r[1] / r[2] < 0.7).sort((a, b) => a[1] / a[2] - b[1] / b[2]).slice(0, 3);
  const line = r => `<button class="row" data-act="subject" data-i="${r[3]}"><span>${esc(r[0])}<small>acertos: ${r[1]} de ${r[2]}</small></span>${bar(r[1], r[2])}<span style="flex:none;width:44px;text-align:right">${pct(r[1], r[2])}%</span></button>`;
  return `<h1>Progresso</h1><p class="hint">Conta só a primeira tentativa de cada pergunta na rodada.</p>
  <div class="stats"><div><b>${seen(ALL).length}</b>vistas de ${ALL.length}</div><div><b>${n ? pct(ok, n) + '%' : '–'}</b>de acerto</div><div><b>${streak()}</b>${streak() === 1 ? 'dia seguido' : 'dias seguidos'}</div></div>
  <h2>Últimos 14 dias</h2><section class="card"><div class="days" role="img" aria-label="Respostas por dia: ${days.map(d => (state.log[d] || [0])[0]).join(', ')}">${days.map(d => { const v = (state.log[d] || [0])[0]; return `<div><i class="${v ? '' : 'z'}" style="height:${v ? Math.max(8, 74 * v / top) : 4}px"></i>${+d.slice(8)}</div>`; }).join('')}</div></section>
  ${weak.length ? `<h2>Vale reforçar</h2><section class="card">${weak.map(line).join('')}</section>` : ''}
  <h2>Acertos por matéria</h2><section class="card">${rows.length ? rows.map(line).join('') : 'Responda a primeira rodada para ver aqui.'}</section>
  <h2>Backup</h2><section class="card"><p class="hint">Seu progresso fica só neste aparelho. Guarde uma cópia de vez em quando.</p><button class="btn quiet" data-act="export">Salvar backup</button><button class="btn quiet" data-act="import">Restaurar backup</button><button class="btn danger" data-act="reset">Apagar meu progresso</button><input id="file" type="file" accept=".json,application/json" hidden></section>
  <p class="hint">Material de estudo. As explicações são resumos: confirme no livro indicado e na diretriz vigente.</p>`;
}
const TABS = [['study', 'Estudar', 'M4 5a2 2 0 0 1 2-2h12v15H6a2 2 0 0 0-2 2zM4 20a2 2 0 0 0 2 1h12v-3'], ['search', 'Consultar', 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5'], ['progress', 'Progresso', 'M5 20V11M12 20V4M19 20v-6']];
function draw(toTop) {
  const quiz = inQuiz && state.session;
  $('main').innerHTML = quiz ? quizView() : result ? resultView() : tab === 'study' ? studyView() : tab === 'search' ? searchView() : progressView();
  $('tabs').hidden = !!quiz; $('tabs').style.display = quiz ? 'none' : '';
  $('tabs').innerHTML = TABS.map(([id, name, d]) => `<button data-act="tab" data-i="${id}"${id === tab ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>${name}</button>`).join('');
  if (toTop) scrollTo(0, 0);
}
async function exportData() {
  const name = 'ciclo-basico-' + dayKey() + '.json', file = new File([JSON.stringify(state)], name, { type: 'application/json' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch (e) { if (e.name !== 'AbortError') toast('Não consegui compartilhar.'); } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const ACTS = {
  tab: i => { tab = i; result = null; draw(true); }, home: () => { result = null; tab = 'study'; draw(true); },
  size: i => { state.size = +i; save(); draw(); }, pick: i => answer(+i), next, leave: () => { inQuiz = false; tab = 'study'; draw(true); }, resume: () => { inQuiz = true; result = null; draw(true); },
  mix: () => start('Todas as matérias', choose(ALL)), due: () => start('Revisão', shuffle(due()).slice(0, state.size)), missed: () => start('As que errei', shuffle(missed()).slice(0, state.size)), redo: () => start('As que errei', shuffle(result.missed)),
  area: i => start(AREAS[i][0], choose(AREAS[i][1].flatMap(s => bySubject[s]))), subject: i => start(SUBJECTS[i], choose(bySubject[i])),
  export: exportData, import: () => $('file').click(),
  reset: () => { if (confirm('Apagar todo o progresso deste aparelho? Não dá para desfazer.')) { state = empty(); save(); draw(true); toast('Progresso apagado.'); } },
};
const STARTS = ['mix', 'due', 'missed', 'redo', 'area', 'subject'];
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b) return; const act = b.dataset.act;
  if (STARTS.includes(act) && state.session && !confirm('Há uma rodada em andamento. Começar outra no lugar dela?')) return;
  ACTS[act](b.dataset.i); });
document.addEventListener('input', e => { if (e.target.id === 'q') { query = e.target.value; $('list').innerHTML = listView(); } if (e.target.id === 'f') { filter = e.target.value; $('list').innerHTML = listView(); } });
document.addEventListener('change', async e => { if (e.target.id !== 'file' || !e.target.files[0]) return; const f = e.target.files[0]; e.target.value = '';
  let s = null; try { s = clean(JSON.parse(await f.text())); } catch (x) { /* tratado abaixo */ }
  if (!s) return toast('Este arquivo não é um backup do Ciclo Básico.');
  if (confirm('Substituir o progresso deste aparelho pelo do backup?')) { state = s; save(); draw(true); toast('Backup restaurado.'); } });
draw();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
