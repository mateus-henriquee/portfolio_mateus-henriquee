// ==========================================
// METAS: cards com datas, checklist, links, progresso e previsão
//   semanas = horas restantes / horas por semana
//   meses   = semanas / 4,345
//   prevista = hoje + semanas
// ==========================================
const Metas = (() => {
    const S = Store.s;
    const { fmtH, fmtData, hojeISO, safeUrl } = UI;
    const abertos = new Set(); // cards com a checklist expandida
    const VISIVEIS = 8;
    const num = (n, d = 1) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: d, minimumFractionDigits: 0 });

    const itensDe = (metaId) => S.itens.filter(i => i.meta_id === metaId).sort((a, b) => a.ordem - b.ordem);

    // item ligado a curso: desconta as horas já estudadas no curso
    const restanteItem = (i) => i.concluido ? 0 : Math.max(0, Number(i.horas || 0) - (i.curso_id ? Store.horasCurso(i.curso_id) : 0));

    function calc(m) {
        const itens = itensDe(m.id);
        const total = itens.reduce((t, i) => t + Number(i.horas || 0), 0);
        const restantes = itens.reduce((t, i) => t + restanteItem(i), 0);
        const feitos = itens.filter(i => i.concluido).length;
        const hs = Number(m.horas_semanais || 0);
        const semanas = hs > 0 ? restantes / hs : null;
        const meses = semanas != null ? semanas / 4.345 : null;
        let prevista = null;
        // conta a partir de hoje, ou do início da meta se ela ainda não começou
        const base = m.data_inicio && m.data_inicio > hojeISO() ? m.data_inicio : hojeISO();
        if (semanas != null) { const d = new Date(base + 'T12:00:00'); d.setDate(d.getDate() + Math.ceil(semanas * 7)); prevista = d.toISOString().slice(0, 10); }
        const hoje = hojeISO();
        const completa = itens.length > 0 && feitos === itens.length;
        let estado = 'ok', aviso = '';
        if (completa) { estado = 'done'; aviso = 'Meta concluída'; }
        else if (m.data_alvo && m.data_alvo < hoje) { estado = 'late'; aviso = `Prazo vencido há ${UI.diasEntre(m.data_alvo, hoje) - 1} dias`; }
        else if (m.data_alvo && prevista && prevista > m.data_alvo) { estado = 'late'; aviso = `Atrasada: previsão ${UI.diasEntre(m.data_alvo, prevista) - 1} dias depois da data alvo`; }
        else if (!hs) { estado = 'none'; aviso = 'Informe as horas por semana para ver a previsão'; }
        else if (m.data_alvo) { aviso = `No prazo: ${UI.diasEntre(prevista, m.data_alvo) - 1} dias de folga`; }
        else aviso = 'Sem data alvo';
        const pct = total > 0 ? ((total - restantes) / total) * 100 : (itens.length ? (feitos / itens.length) * 100 : 0);
        return { itens, total, restantes, feitos, hs, semanas, meses, prevista, estado, aviso, pct, base };
    }

    function itemHTML(i, idx) {
        const c = i.curso_id ? Store.curso(i.curso_id) : null;
        const estudadas = c ? Store.horasCurso(c.id) : 0;
        const link = safeUrl(i.link);
        return `<li class="chk ${i.concluido ? 'feito' : ''} ${idx >= VISIVEIS ? 'more' : ''}" data-item="${i.id}">
            <label class="chk-box"><input type="checkbox" ${i.concluido ? 'checked' : ''} aria-label="Concluir: ${esc(i.texto)}"><span></span></label>
            <div class="chk-txt">
                ${link ? `<a href="${esc(link)}" target="_blank" rel="noopener">${esc(i.texto)} <i class="fa-solid fa-arrow-up-right-from-square"></i></a>` : `<span>${esc(i.texto)}</span>`}
                <small class="mono dim">${Number(i.horas) ? `${c && !i.concluido ? `${fmtH(estudadas)} / ` : ''}${fmtH(Number(i.horas))}` : ''}${i.concluido && i.concluido_em ? ` · feito em ${fmtData(i.concluido_em)}` : ''}${c ? ' · <i class="fa-solid fa-graduation-cap"></i> curso' : ''}</small>
            </div>
        </li>`;
    }

    function cardHTML(m) {
        const k = calc(m);
        const aberto = abertos.has(m.id);
        const ICON = { ok: 'fa-circle-check', late: 'fa-triangle-exclamation', done: 'fa-trophy', none: 'fa-circle-info' };
        return `<article class="card meta st-${k.estado} ${aberto ? 'open' : ''}" data-meta="${m.id}">
            <header class="meta-head">
                <div><h2>${esc(m.titulo)}</h2>
                <p class="mono dim">${fmtData(m.data_inicio)} → ${m.data_alvo ? fmtData(m.data_alvo) : 'sem data alvo'}${k.hs ? ` · ${num(k.hs)} h/semana` : ''}</p></div>
                <div class="meta-acts"><button class="icon-btn" data-edit aria-label="Editar meta"><i class="fa-solid fa-pen"></i></button><button class="icon-btn danger" data-del aria-label="Excluir meta"><i class="fa-solid fa-trash"></i></button></div>
            </header>
            <div class="alerta a-${k.estado}"><i class="fa-solid ${ICON[k.estado]}"></i> ${esc(k.aviso)}</div>
            <div class="meta-prog"><div class="bar"><i style="width:${k.pct}%"></i></div><b class="mono">${Math.round(k.pct)}%</b></div>
            <dl class="meta-nums mono">
                <div><dt>Itens</dt><dd>${k.feitos}/${k.itens.length}</dd></div>
                <div><dt>Restam</dt><dd>${fmtH(k.restantes)}</dd></div>
                <div><dt>Semanas</dt><dd>${k.semanas != null ? num(k.semanas) : '—'}</dd></div>
                <div><dt>Meses</dt><dd>${k.meses != null ? num(k.meses) : '—'}</dd></div>
                <div><dt>Previsão</dt><dd class="${k.estado === 'late' ? 'err' : ''}">${k.estado === 'done' ? 'concluída' : (k.prevista ? fmtData(k.prevista) : '—')}</dd></div>
            </dl>
            ${k.semanas != null && k.estado !== 'done' ? `<p class="formula mono">${fmtH(k.restantes)} ÷ ${num(k.hs)} h/sem = ${num(k.semanas)} semanas · ÷ 4,345 = ${num(k.meses)} meses · ${k.base > hojeISO() ? 'início' : 'hoje'} + ${Math.ceil(k.semanas * 7)} dias = ${fmtData(k.prevista)}</p>` : ''}
            ${k.itens.length ? `<ul class="checklist">${k.itens.map(itemHTML).join('')}</ul>
                ${k.itens.length > VISIVEIS ? `<button class="btn sm ghost" data-mais>${aberto ? 'Mostrar menos' : `Mostrar todos (${k.itens.length})`}</button>` : ''}`
                : '<p class="hint">Sem itens. Edite a meta para adicionar a checklist.</p>'}
        </article>`;
    }

    async function render() {
        await Store.load();
        const head = `<div class="view-head head-row"><div><span class="eyebrow">04 — Planejamento</span><h1>Metas</h1><p>Informe as horas por semana e veja quando termina.</p></div>
            <button class="btn primary" data-nova><i class="fa-solid fa-plus"></i> Nova meta</button></div>`;
        if (!S.metas.length) return head + `<div class="empty"><i class="fa-solid fa-bullseye"></i><h3>Nenhuma meta ainda</h3><p>Crie uma meta com checklist, horas e data alvo.</p></div>`;
        const ordem = { late: 0, ok: 1, none: 2, done: 3 };
        const lista = S.metas.map(m => [m, calc(m).estado]).sort((a, b) => ordem[a[1]] - ordem[b[1]]).map(x => x[0]);
        return head + `<div class="metas">${lista.map(cardHTML).join('')}</div>`;
    }

    // ---------- criar / editar ----------
    const cursoSel = (sel) => `<select name="i_curso" aria-label="Curso ligado"><option value="">— sem curso —</option>${S.certs.filter(c => !c.externo).map(ce =>
        `<optgroup label="${esc(ce.nome)}">${UI.opcoes(Store.cursosDe(ce.id).map(c => ({ v: c.id, t: c.nome })), sel)}</optgroup>`).join('')}</select>`;
    const linhaItem = (i = {}) => `<div class="item-row" ${i.id ? `data-id="${i.id}"` : ''}>
        <span class="grip mono">${i.concluido ? '✓' : '•'}</span>
        <input name="i_texto" value="${esc(i.texto || '')}" placeholder="O que fazer" aria-label="Item">
        <input name="i_link" type="url" value="${esc(i.link || '')}" placeholder="Link (opcional)" aria-label="Link">
        ${cursoSel(i.curso_id)}
        <input name="i_horas" type="number" min="0" step="0.5" value="${i.horas ?? ''}" placeholder="h" aria-label="Horas">
        <button type="button" class="icon-btn danger" data-rm aria-label="Remover item"><i class="fa-solid fa-xmark"></i></button></div>`;

    async function editar(id) {
        const m = id ? S.metas.find(x => x.id === id) : null;
        const itens = m ? itensDe(m.id) : [];
        const ok = await UI.modal({
            titulo: m ? 'Editar meta' : 'Nova meta', ok: m ? 'Salvar' : 'Criar meta', largura: 900,
            html: `${UI.campo('titulo', 'Título', { valor: m?.titulo || '', obrig: true })}
                <div class="row3">${UI.campo('data_inicio', 'Início', { tipo: 'date', valor: m?.data_inicio || hojeISO() })}
                ${UI.campo('data_alvo', 'Data alvo', { tipo: 'date', valor: m?.data_alvo || '' })}
                ${UI.campo('horas_semanais', 'Horas por semana', { tipo: 'number', valor: m?.horas_semanais ?? '', extra: 'min="0.5" max="80" step="0.5"' })}</div>
                <div class="sub-h">Checklist</div>
                <p class="hint">Ligue um item a um curso para descontar as horas já estudadas. Ele é marcado sozinho quando o curso é concluído.</p>
                <div data-itens>${itens.map(linhaItem).join('')}</div>
                <div class="btns"><button type="button" class="btn sm" data-add><i class="fa-solid fa-plus"></i> Adicionar item</button><span class="mono dim" data-soma></span></div>`,
            aoAbrir: (form) => {
                const box = form.querySelector('[data-itens]');
                const soma = () => { const t = [...box.querySelectorAll('[name=i_horas]')].reduce((a, i) => a + (parseFloat(i.value) || 0), 0); form.querySelector('[data-soma]').textContent = t ? `Total: ${fmtH(t)}` : ''; };
                form.querySelector('[data-add]').addEventListener('click', () => { box.insertAdjacentHTML('beforeend', linhaItem()); box.lastElementChild.querySelector('input').focus(); });
                box.addEventListener('click', (e) => { if (e.target.closest('[data-rm]')) { e.target.closest('.item-row').remove(); soma(); } });
                box.addEventListener('change', (e) => {
                    if (e.target.name === 'i_curso' && e.target.value) {   // preenche texto/link/horas a partir do curso
                        const r = e.target.closest('.item-row'), c = Store.curso(e.target.value);
                        if (!r.querySelector('[name=i_texto]').value) r.querySelector('[name=i_texto]').value = c.nome;
                        if (!r.querySelector('[name=i_link]').value && c.link) r.querySelector('[name=i_link]').value = c.link;
                        if (!r.querySelector('[name=i_horas]').value) r.querySelector('[name=i_horas]').value = c.horas_previstas;
                    }
                    soma();
                });
                box.addEventListener('input', soma);
                if (!itens.length) form.querySelector('[data-add]').click();
                soma();
            },
            aoEnviar: async (form) => {
                const titulo = form.titulo.value.trim(), ini = form.data_inicio.value, alvo = form.data_alvo.value || null;
                const hs = form.horas_semanais.value ? parseFloat(form.horas_semanais.value) : null;
                if (!titulo) throw new Error('Dê um título à meta.');
                if (!ini) throw new Error('Informe a data de início.');
                if (alvo && alvo < ini) throw new Error('A data alvo precisa ser depois do início.');
                if (hs != null && !(hs > 0)) throw new Error('Horas por semana precisa ser maior que zero.');
                const linhas = [...form.querySelectorAll('.item-row')].map((r, n) => ({
                    id: r.dataset.id || null, texto: r.querySelector('[name=i_texto]').value.trim(), link: r.querySelector('[name=i_link]').value.trim() || null,
                    curso_id: r.querySelector('[name=i_curso]').value || null, horas: parseFloat(r.querySelector('[name=i_horas]').value) || 0, ordem: n + 1
                })).filter(r => r.texto);
                if (linhas.some(r => r.link && !safeUrl(r.link))) throw new Error('Os links precisam começar com http(s)://');
                if (linhas.some(r => r.horas < 0)) throw new Error('Horas não podem ser negativas.');
                const dados = { titulo, data_inicio: ini, data_alvo: alvo, horas_semanais: hs };
                let metaId = m?.id;
                if (m) UI.ok(await db.from('metas').update(dados).eq('id', m.id));
                else metaId = UI.ok(await db.from('metas').insert(dados).select().single()).id;
                // itens: atualiza os que ficaram, cria os novos, apaga os removidos
                const ficam = new Set(linhas.filter(r => r.id).map(r => r.id));
                for (const i of itens) if (!ficam.has(i.id)) UI.ok(await db.from('itens_meta').delete().eq('id', i.id));
                for (const r of linhas) {
                    const { id: rid, ...rest } = r;
                    if (rid) UI.ok(await db.from('itens_meta').update(rest).eq('id', rid));
                }
                const novos = linhas.filter(r => !r.id).map(({ id: _, ...rest }) => {
                    const c = rest.curso_id && Store.curso(rest.curso_id);
                    return { ...rest, meta_id: metaId, ...(c && c.status === 'concluido' ? { concluido: true, concluido_em: new Date().toISOString() } : {}) };
                });
                if (novos.length) UI.ok(await db.from('itens_meta').insert(novos));
            }
        });
        if (ok) UI.toast(m ? 'Meta atualizada.' : 'Meta criada.');
        return !!ok;
    }

    async function excluir(id) {
        const m = S.metas.find(x => x.id === id);
        if (!await UI.confirmar(`Excluir a meta "${m.titulo}" e toda a checklist? Não dá para desfazer.`, 'Excluir meta')) return false;
        UI.ok(await db.from('metas').delete().eq('id', id));
        abertos.delete(id);
        UI.toast('Meta excluída.');
        return true;
    }

    function bind(view, rerender) {
        view.addEventListener('change', async (e) => {
            const cb = e.target.closest('.chk-box input');
            if (!cb) return;
            const li = cb.closest('[data-item]');
            cb.disabled = true;
            try {
                UI.ok(await db.from('itens_meta').update({ concluido: cb.checked, concluido_em: cb.checked ? new Date().toISOString() : null }).eq('id', li.dataset.item));
                await rerender();
            } catch (err) { cb.checked = !cb.checked; cb.disabled = false; UI.toast(err.message, 'err'); }
        });
        view.addEventListener('click', async (e) => {
            if (e.target.closest('[data-nova]')) { if (await editar(null)) rerender(); return; }
            const card = e.target.closest('[data-meta]');
            if (!card) return;
            const id = card.dataset.meta;
            if (e.target.closest('[data-mais]')) { abertos.has(id) ? abertos.delete(id) : abertos.add(id); card.classList.toggle('open'); e.target.closest('[data-mais]').textContent = card.classList.contains('open') ? 'Mostrar menos' : `Mostrar todos (${itensDe(id).length})`; return; }
            try {
                if (e.target.closest('[data-edit]')) { if (await editar(id)) rerender(); }
                if (e.target.closest('[data-del]')) { if (await excluir(id)) rerender(); }
            } catch (err) { UI.toast(err.message, 'err'); }
        });
    }

    return { render, bind, calc };
})();
