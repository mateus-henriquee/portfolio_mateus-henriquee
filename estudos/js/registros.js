// ==========================================
// REGISTROS: tabela de sessões, avaliações e projetos
// criar, editar, excluir, filtrar e exportar (JSON e CSV)
// ==========================================
const Registros = (() => {
    const S = Store.s;
    const st = { aba: 'sessoes', cert: '', curso: '', de: '', ate: '' };
    const TIPOS = [{ v: 'curso', t: 'curso' }, { v: 'SQL', t: 'SQL' }, { v: 'projeto', t: 'projeto' }];
    const nomeCurso = (id) => Store.curso(id)?.nome || '';
    const certDoCurso = (id) => Store.cert(Store.curso(id)?.certificacao_id);

    // definição de cada aba: de onde vem, como filtra, colunas e exportação
    const ABAS = {
        sessoes: {
            titulo: 'Sessões', tabela: 'sessoes', lista: () => S.sessoes, data: (x) => x.inicio,
            cert: (x) => certDoCurso(x.curso_id)?.id, curso: (x) => x.curso_id,
            cols: ['Início', 'Fim', 'Duração', 'Curso', 'Tipo'],
            linha: (x) => [UI.fmtDataHora(x.inicio), x.fim ? UI.fmtDataHora(x.fim) : '<span class="live-dot">rodando</span>', `<span class="mono">${UI.fmtH(UI.horas(Store.durMs(x)))}</span>`, esc(nomeCurso(x.curso_id)), esc(x.tipo) + (x.manual ? ' <span class="chip">manual</span>' : '')],
            exportar: (x) => ({ id: x.id, inicio: x.inicio, fim: x.fim, horas: +UI.horas(Store.durMs(x)).toFixed(4), tipo: x.tipo, manual: x.manual, curso: nomeCurso(x.curso_id), certificacao: certDoCurso(x.curso_id)?.nome || '', curso_id: x.curso_id }),
            form: (x) => `${selCurso(x?.curso_id, true)}
                <div class="row2">${UI.campo('inicio', 'Início', { tipo: 'datetime-local', valor: UI.toLocalInput(x?.inicio), obrig: true })}${UI.campo('fim', 'Fim', { tipo: 'datetime-local', valor: UI.toLocalInput(x?.fim || (x ? '' : new Date().toISOString())) })}</div>
                <div class="field"><label for="f-tipo">Tipo</label><select id="f-tipo" name="tipo">${UI.opcoes(TIPOS, x?.tipo || 'curso')}</select></div>`,
            ler: (f, x) => {
                const inicio = UI.fromLocalInput(f.inicio.value), fim = UI.fromLocalInput(f.fim.value);
                if (!f.curso.value) throw new Error('Escolha o curso.');
                if (!inicio) throw new Error('Informe o início.');
                if (!fim && (!x || x.fim)) throw new Error('Informe o fim. Sessões abertas só pelo botão Iniciar.');
                if (fim && fim < inicio) throw new Error('O fim precisa ser depois do início.');
                return { curso_id: f.curso.value, inicio, fim, tipo: f.tipo.value, ...(x ? {} : { manual: true }) };
            }
        },
        avaliacoes: {
            titulo: 'Avaliações', tabela: 'avaliacoes', lista: () => S.avals, data: (x) => x.criado_em,
            cert: (x) => x.certificacao_id || certDoCurso(x.curso_id)?.id, curso: (x) => x.curso_id,
            cols: ['Data', 'Avaliado', 'Dificuldade', 'Qualidade', 'Comentário'],
            linha: (x) => [UI.fmtData(x.criado_em), x.curso_id ? esc(nomeCurso(x.curso_id)) : `<b>${esc(Store.cert(x.certificacao_id)?.nome || '')}</b> <span class="chip">certificação</span>`, estrelas(x.dificuldade), estrelas(x.qualidade), `<span class="clip">${esc(x.comentario || '')}</span>`],
            exportar: (x) => ({ id: x.id, criado_em: x.criado_em, tipo: x.curso_id ? 'curso' : 'certificacao', curso: nomeCurso(x.curso_id), certificacao: (x.certificacao_id ? Store.cert(x.certificacao_id) : certDoCurso(x.curso_id))?.nome || '', dificuldade: x.dificuldade, qualidade: x.qualidade, comentario: x.comentario || '' }),
            form: (x) => `<div class="field"><label for="f-alvo">Avaliar</label><select id="f-alvo" name="alvo" required>${alvos(x)}</select></div>
                <div class="row2">${UI.nota('dificuldade', 'Dificuldade', x?.dificuldade)}${UI.nota('qualidade', 'Qualidade', x?.qualidade)}</div>
                ${UI.campo('comentario', 'Comentário', { tipo: 'textarea', valor: x?.comentario || '' })}`,
            ler: (f) => {
                const [tipo, id] = f.alvo.value.split(':');
                if (!id) throw new Error('Escolha o que avaliar.');
                if (!f.dificuldade.value || !f.qualidade.value) throw new Error('Dê as duas notas.');
                return { curso_id: tipo === 'cu' ? id : null, certificacao_id: tipo === 'ce' ? id : null, dificuldade: +f.dificuldade.value, qualidade: +f.qualidade.value, comentario: f.comentario.value.trim() || null };
            }
        },
        projetos: {
            titulo: 'Projetos', tabela: 'projetos', lista: () => S.projetos, data: (x) => x.criado_em,
            cert: (x) => certDoCurso(x.curso_id)?.id, curso: (x) => x.curso_id,
            cols: ['Data', 'Projeto', 'Curso', 'Descrição'],
            linha: (x) => [UI.fmtData(x.criado_em), UI.safeUrl(x.link) ? `<a class="link" href="${esc(x.link)}" target="_blank" rel="noopener">${esc(x.nome)} <i class="fa-solid fa-arrow-up-right-from-square"></i></a>` : esc(x.nome), esc(nomeCurso(x.curso_id) || '—'), `<span class="clip">${esc(x.descricao || '')}</span>`],
            exportar: (x) => ({ id: x.id, criado_em: x.criado_em, nome: x.nome, link: x.link || '', descricao: x.descricao || '', curso: nomeCurso(x.curso_id), certificacao: certDoCurso(x.curso_id)?.nome || '' }),
            form: (x) => `${UI.campo('nome', 'Nome', { valor: x?.nome || '', obrig: true })}${UI.campo('link', 'Link', { tipo: 'url', valor: x?.link || '' })}
                ${UI.campo('descricao', 'Descrição', { tipo: 'textarea', valor: x?.descricao || '' })}${selCurso(x?.curso_id, false)}`,
            ler: (f) => {
                const link = f.link.value.trim();
                if (!f.nome.value.trim()) throw new Error('Dê um nome ao projeto.');
                if (link && !UI.safeUrl(link)) throw new Error('O link precisa começar com http(s)://');
                return { nome: f.nome.value.trim(), link: link || null, descricao: f.descricao.value.trim() || null, curso_id: f.curso.value || null };
            }
        }
    };

    const estrelas = (n) => `<span class="dots" aria-label="${n} de 5">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;
    const selCurso = (sel, obrig) => `<div class="field"><label for="f-curso">Curso${obrig ? '' : ' (opcional)'}</label><select id="f-curso" name="curso" ${obrig ? 'required' : ''}>
        ${obrig ? '<option value="">Escolha…</option>' : '<option value="">— nenhum —</option>'}
        ${S.certs.map(ce => `<optgroup label="${esc(ce.nome)}">${UI.opcoes(Store.cursosDe(ce.id).map(c => ({ v: c.id, t: c.nome })), sel)}</optgroup>`).join('')}</select></div>`;
    const alvos = (x) => '<option value="">Escolha…</option>' + S.certs.map(ce =>
        `<optgroup label="${esc(ce.nome)}"><option value="ce:${ce.id}" ${x?.certificacao_id === ce.id ? 'selected' : ''}>★ Certificação inteira</option>${Store.cursosDe(ce.id).map(c => `<option value="cu:${c.id}" ${x?.curso_id === c.id ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}</optgroup>`).join('');

    function filtrados() {
        const a = ABAS[st.aba];
        const de = st.de ? new Date(st.de + 'T00:00:00') : null, ate = st.ate ? new Date(st.ate + 'T23:59:59') : null;
        return a.lista().filter(x => {
            if (st.cert && a.cert(x) !== st.cert) return false;
            if (st.curso && a.curso(x) !== st.curso) return false;
            const d = new Date(a.data(x));
            if (de && d < de) return false;
            if (ate && d > ate) return false;
            return true;
        });
    }

    function tabelaHTML() {
        const a = ABAS[st.aba], l = filtrados();
        const total = st.aba === 'sessoes' ? ` · <b>${UI.fmtH(l.reduce((t, x) => t + UI.horas(Store.durMs(x)), 0))}</b>` : '';
        if (!a.lista().length) return `<div class="empty"><i class="fa-solid fa-table-list"></i><h3>Sem ${a.titulo.toLowerCase()} ainda</h3><p>Eles aparecem aqui conforme você estuda, ou use “Novo”.</p></div>`;
        return `<p class="mono dim count">${l.length} registro${l.length === 1 ? '' : 's'}${total}</p>
            <div class="tbl-wrap card flush"><table class="tbl"><thead><tr>${a.cols.map(c => `<th>${c}</th>`).join('')}<th></th></tr></thead>
            <tbody>${l.length ? l.map(x => `<tr data-id="${x.id}">${a.linha(x).map(c => `<td>${c}</td>`).join('')}<td class="acts"><button class="icon-btn" data-ed aria-label="Editar"><i class="fa-solid fa-pen"></i></button><button class="icon-btn danger" data-del aria-label="Excluir"><i class="fa-solid fa-trash"></i></button></td></tr>`).join('')
                : `<tr><td colspan="${a.cols.length + 1}" class="dim center">Nada com esses filtros.</td></tr>`}</tbody></table></div>`;
    }

    const cursoOpts = () => UI.opcoes((st.cert ? Store.cursosDe(st.cert) : S.cursos).map(c => ({ v: c.id, t: c.nome })), st.curso, 'Todos');

    async function render() {
        await Store.load();
        return `<div class="view-head head-row"><div><span class="eyebrow">05 — Histórico</span><h1>Registros</h1><p>Sessões, avaliações e projetos.</p></div>
                <div class="btns"><button class="btn" data-exp="json"><i class="fa-solid fa-file-code"></i> JSON</button><button class="btn" data-exp="csv"><i class="fa-solid fa-file-csv"></i> CSV</button><button class="btn primary" data-novo><i class="fa-solid fa-plus"></i> Novo</button></div></div>
            <div class="tabs" role="tablist">${Object.entries(ABAS).map(([k, a]) => `<button role="tab" aria-selected="${st.aba === k}" class="tab ${st.aba === k ? 'active' : ''}" data-aba="${k}">${a.titulo} <b class="mono">${a.lista().length}</b></button>`).join('')}</div>
            <div class="filters">
                <div class="field"><label for="r-cert">Certificação</label><select id="r-cert" data-f="cert">${UI.opcoes(S.certs.map(c => ({ v: c.id, t: c.nome })), st.cert, 'Todas')}</select></div>
                <div class="field"><label for="r-curso">Curso</label><select id="r-curso" data-f="curso">${cursoOpts()}</select></div>
                <div class="field"><label for="r-de">De</label><input id="r-de" type="date" data-f="de" value="${st.de}"></div>
                <div class="field"><label for="r-ate">Até</label><input id="r-ate" type="date" data-f="ate" value="${st.ate}"></div>
                <button class="btn sm" data-limpar>Limpar</button>
            </div>
            <div data-tabela>${tabelaHTML()}</div>`;
    }

    async function editar(id) {
        const a = ABAS[st.aba];
        const x = id ? a.lista().find(r => r.id === id) : null;
        const ok = await UI.modal({
            titulo: `${x ? 'Editar' : 'Novo'}: ${a.titulo.toLowerCase().replace(/s$/, '').replace(/õe$/, 'ão')}`, html: a.form(x),
            aoEnviar: async (f) => {
                const dados = a.ler(f, x);
                UI.ok(x ? await db.from(a.tabela).update(dados).eq('id', x.id) : await db.from(a.tabela).insert(dados));
            }
        });
        if (ok) UI.toast(x ? 'Registro atualizado.' : 'Registro criado.');
        return !!ok;
    }

    async function excluir(id) {
        if (!await UI.confirmar('Excluir este registro? Não dá para desfazer.', 'Excluir')) return false;
        UI.ok(await db.from(ABAS[st.aba].tabela).delete().eq('id', id));
        UI.toast('Registro excluído.');
        return true;
    }

    function exportar(fmt) {
        const a = ABAS[st.aba], rows = filtrados().map(a.exportar);
        if (!rows.length) { UI.toast('Nada para exportar com esses filtros.', 'err'); return; }
        let txt, mime;
        if (fmt === 'json') { txt = JSON.stringify(rows, null, 2); mime = 'application/json'; }
        else {
            const cols = Object.keys(rows[0]);
            const cel = (v) => { const s = String(v ?? ''); return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
            // ; separa colunas (Excel pt-BR) e o BOM garante os acentos
            txt = '﻿' + [cols.join(';'), ...rows.map(r => cols.map(c => cel(r[c])).join(';'))].join('\r\n');
            mime = 'text/csv;charset=utf-8';
        }
        const url = URL.createObjectURL(new Blob([txt], { type: mime }));
        const el = Object.assign(document.createElement('a'), { href: url, download: `${st.aba}_${UI.hojeISO()}.${fmt}` });
        document.body.appendChild(el); el.click(); el.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function bind(view, rerender) {
        const tabela = () => { view.querySelector('[data-tabela]').innerHTML = tabelaHTML(); };
        view.addEventListener('click', async (e) => {
            const t = e.target.closest('[data-aba]');
            if (t) { st.aba = t.dataset.aba; rerender(); return; }
            const ex = e.target.closest('[data-exp]');
            if (ex) { exportar(ex.dataset.exp); return; }
            if (e.target.closest('[data-limpar]')) { Object.assign(st, { cert: '', curso: '', de: '', ate: '' }); rerender(); return; }
            try {
                if (e.target.closest('[data-novo]')) { if (await editar(null)) rerender(); return; }
                const tr = e.target.closest('tr[data-id]');
                if (!tr) return;
                if (e.target.closest('[data-ed]')) { if (await editar(tr.dataset.id)) rerender(); }
                if (e.target.closest('[data-del]')) { if (await excluir(tr.dataset.id)) rerender(); }
            } catch (err) { UI.toast(err.message, 'err'); }
        });
        view.addEventListener('change', (e) => {
            const k = e.target.dataset.f;
            if (!k) return;
            st[k] = e.target.value;
            if (k === 'cert') { st.curso = ''; view.querySelector('[data-f=curso]').innerHTML = cursoOpts(); }
            tabela();
        });
    }

    return { render, bind };
})();
