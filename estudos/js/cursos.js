// ==========================================
// CURSOS: cards por certificação, cronômetro (Iniciar/Pausar/Concluir),
// correção de sessões, horas manuais e conclusão com avaliação e certificado
// ==========================================
const Cursos = (() => {
    const { fmtH, fmtData, STATUS, safeUrl, hojeISO } = UI;
    const S = Store.s;

    // ---------- ações do cronômetro ----------
    async function fecharAberta() {
        const ab = Store.aberta();
        if (!ab) return null;
        UI.ok(await db.from('sessoes').update({ fim: new Date().toISOString() }).eq('id', ab.id));
        const c = Store.curso(ab.curso_id);
        if (c && c.status === 'em_andamento') UI.ok(await db.from('cursos').update({ status: 'pausado' }).eq('id', c.id));
        return ab;
    }

    async function iniciar(cursoId) {
        const ab = Store.aberta();
        if (ab && ab.curso_id === cursoId) return;
        if (ab) {
            const outro = Store.curso(ab.curso_id);
            if (!await UI.confirmar(`"${outro ? outro.nome : 'Outra sessão'}" está rodando. Pausar e iniciar este curso?`, 'Pausar e iniciar', false)) return;
            await fecharAberta();
        }
        const c = Store.curso(cursoId);
        UI.ok(await db.from('sessoes').insert({ curso_id: cursoId, tipo: 'curso' }));
        UI.ok(await db.from('cursos').update({ status: 'em_andamento', inicio: c.inicio || hojeISO() }).eq('id', cursoId));
        const ce = Store.cert(c.certificacao_id);
        if (ce && ce.status !== 'em_andamento') UI.ok(await db.from('certificacoes').update({ status: 'em_andamento' }).eq('id', ce.id));
    }

    async function pausar() { await fecharAberta(); }

    // ---------- ajustar cronômetro: corrige o início da sessão aberta ou encerra num horário passado ----------
    async function ajustar() {
        const ab = Store.aberta();
        if (!ab) { UI.toast('Nenhum cronômetro rodando.', 'err'); return false; }
        const c = Store.curso(ab.curso_id);
        // a sessão não pode começar antes do fim da sessão anterior (evita horas contadas duas vezes)
        const anterior = S.sessoes.filter(x => x.fim && x.id !== ab.id && x.fim <= ab.inicio).map(x => x.fim).sort().pop() || null;
        const ATALHOS = [15, 30, 45, 60, 90, 120];
        const ok = await UI.modal({
            titulo: 'Ajustar cronômetro', ok: 'Salvar ajuste', largura: 560,
            html: `<p class="hint"><b>${esc(c ? c.nome : 'Sessão')}</b><br>Rodando desde ${UI.fmtDataHora(ab.inicio)} · contado agora: <b class="mono" data-agora></b></p>
                <fieldset class="modo" role="radiogroup" aria-label="O que aconteceu?">
                    <label><input type="radio" name="modo" value="inicio" checked><span><b>Ainda estou estudando</b><small>Corrigir o horário em que comecei</small></span></label>
                    <label><input type="radio" name="modo" value="fim"><span><b>Esqueci de parar</b><small>Informar quando parei de estudar</small></span></label>
                </fieldset>
                ${UI.campo('a_ini', 'Comecei às', { tipo: 'datetime-local', valor: UI.toLocalInput(ab.inicio), obrig: true })}
                <div class="atalhos" data-at><span class="mono dim">Comecei há:</span>${ATALHOS.map(m => `<button type="button" class="chip-btn" data-min="${m}">${m < 60 ? m + ' min' : (m / 60).toString().replace('.', ',') + ' h'}</button>`).join('')}</div>
                <div data-fim-box hidden>${UI.campo('a_fim', 'Parei às', { tipo: 'datetime-local', valor: UI.toLocalInput(new Date().toISOString()) })}</div>
                <div class="ajuste-prev"><span class="mono dim">Esta sessão vai contar</span><b class="mono" data-prev>—</b></div>
                ${anterior ? `<p class="hint mono">A sessão anterior terminou em ${UI.fmtDataHora(anterior)}.</p>` : ''}`,
            aoAbrir: (form) => {
                const agora = form.querySelector('[data-agora]'), prev = form.querySelector('[data-prev]'), fimBox = form.querySelector('[data-fim-box]');
                const modo = () => form.querySelector('[name=modo]:checked').value;
                const calc = () => {
                    agora.textContent = UI.fmtClock(Date.now() - new Date(ab.inicio));
                    const ini = form.a_ini.value ? new Date(form.a_ini.value) : null;
                    const fim = modo() === 'fim' && form.a_fim.value ? new Date(form.a_fim.value) : new Date();
                    prev.textContent = ini && fim > ini ? UI.fmtClock(fim - ini) + (modo() === 'inicio' ? ' e seguindo' : ' e encerrar') : '—';
                };
                form.addEventListener('change', (e) => { if (e.target.name === 'modo') fimBox.hidden = modo() !== 'fim'; calc(); });
                form.addEventListener('input', calc);
                form.querySelector('[data-at]').addEventListener('click', (e) => {
                    const b = e.target.closest('[data-min]');
                    if (!b) return;
                    // em "esqueci de parar", o atalho conta a partir do horário em que parei
                    const base = modo() === 'fim' && form.a_fim.value ? new Date(form.a_fim.value) : new Date();
                    form.a_ini.value = UI.toLocalInput(new Date(base - b.dataset.min * 60000).toISOString());
                    calc();
                });
                calc();
                const t = setInterval(() => { if (!form.isConnected) return clearInterval(t); calc(); }, 1000);
            },
            aoEnviar: async (form) => {
                const agora = new Date();
                const ini = form.a_ini.value ? new Date(form.a_ini.value) : null;
                const encerrar = form.querySelector('[name=modo]:checked').value === 'fim';
                const fim = encerrar ? (form.a_fim.value ? new Date(form.a_fim.value) : null) : null;
                if (!ini || isNaN(ini)) throw new Error('Informe quando você começou.');
                if (ini > agora) throw new Error('O início não pode estar no futuro.');
                if (anterior && ini < new Date(anterior)) throw new Error(`O início não pode ser antes do fim da sessão anterior (${UI.fmtDataHora(anterior)}).`);
                if (encerrar) {
                    if (!fim || isNaN(fim)) throw new Error('Informe quando você parou.');
                    if (fim > agora) throw new Error('O horário em que parou não pode estar no futuro.');
                    if (fim <= ini) throw new Error('O fim precisa ser depois do início.');
                    if (fim - ini > 16 * 3600000) throw new Error('Mais de 16 horas seguidas? Confira as datas.');
                }
                UI.ok(await db.from('sessoes').update({ inicio: ini.toISOString(), ...(encerrar ? { fim: fim.toISOString() } : {}) }).eq('id', ab.id));
                if (encerrar && c && c.status === 'em_andamento') UI.ok(await db.from('cursos').update({ status: 'pausado' }).eq('id', c.id));
                // se o ajuste começa antes da data de início do curso, recua a data de início
                if (c && c.inicio && UI.toLocalInput(ini.toISOString()).slice(0, 10) < c.inicio) UI.ok(await db.from('cursos').update({ inicio: UI.toLocalInput(ini.toISOString()).slice(0, 10) }).eq('id', c.id));
                UI.toast(encerrar ? `Sessão encerrada: ${UI.fmtH(UI.horas(fim - ini))}.` : 'Cronômetro ajustado.');
            }
        });
        if (ok) await Store.load();
        return !!ok;
    }

    // ---------- concluir curso ----------
    async function concluir(cursoId) {
        const c = Store.curso(cursoId), ce = Store.cert(c.certificacao_id);
        const ok = await UI.modal({
            titulo: `Concluir: ${c.nome}`, ok: 'Concluir curso', largura: 620,
            html: `<p class="hint">${esc(ce.nome)} · ${fmtH(Store.horasCurso(c.id))} estudadas de ${fmtH(c.horas_previstas)} previstas</p>
                <div class="row2">${UI.nota('dificuldade', 'Dificuldade (1 fácil · 5 difícil)')}${UI.nota('qualidade', 'Qualidade (1 ruim · 5 ótima)')}</div>
                ${UI.campo('comentario', 'Comentário', { tipo: 'textarea' })}
                <div class="sub-h">Projetos feitos no curso</div>
                <div data-projetos></div>
                <button type="button" class="btn sm" data-add-proj><i class="fa-solid fa-plus"></i> Adicionar projeto</button>
                <div class="sub-h">Certificado do curso</div>
                ${camposCertificado()}`,
            aoAbrir: (form) => {
                const box = form.querySelector('[data-projetos]');
                const add = () => {
                    const d = document.createElement('div');
                    d.className = 'proj-row';
                    d.innerHTML = `<input name="p_nome" placeholder="Nome do projeto" aria-label="Nome do projeto"><input name="p_link" type="url" placeholder="https://github.com/..." aria-label="Link"><input name="p_desc" placeholder="Descrição curta" aria-label="Descrição"><button type="button" class="icon-btn" aria-label="Remover projeto"><i class="fa-solid fa-trash"></i></button>`;
                    d.querySelector('button').addEventListener('click', () => d.remove());
                    box.appendChild(d);
                    d.querySelector('input').focus();
                };
                form.querySelector('[data-add-proj]').addEventListener('click', add);
                ligarDrop(form);
            },
            aoEnviar: async (form) => {
                const dif = form.dificuldade.value, qual = form.qualidade.value;
                if (!dif || !qual) throw new Error('Dê uma nota de dificuldade e de qualidade.');
                const projs = [...form.querySelectorAll('.proj-row')].map(r => ({
                    curso_id: c.id, nome: r.querySelector('[name=p_nome]').value.trim(),
                    link: r.querySelector('[name=p_link]').value.trim() || null, descricao: r.querySelector('[name=p_desc]').value.trim() || null
                })).filter(p => p.nome);
                if (projs.some(p => p.link && !safeUrl(p.link))) throw new Error('Link de projeto precisa começar com http(s)://');
                await salvarCertificado(form, { curso_id: c.id, titulo: c.nome });
                const ab = Store.aberta();
                if (ab && ab.curso_id === c.id) UI.ok(await db.from('sessoes').update({ fim: new Date().toISOString() }).eq('id', ab.id));
                UI.ok(await db.from('avaliacoes').insert({ curso_id: c.id, dificuldade: +dif, qualidade: +qual, comentario: form.comentario.value.trim() || null }));
                if (projs.length) UI.ok(await db.from('projetos').insert(projs));
                const primeira = S.sessoes.filter(x => x.curso_id === c.id).map(x => x.inicio).sort()[0];
                UI.ok(await db.from('cursos').update({ status: 'concluido', fim: hojeISO(), inicio: c.inicio || (primeira ? primeira.slice(0, 10) : hojeISO()) }).eq('id', c.id));
                UI.ok(await db.from('itens_meta').update({ concluido: true, concluido_em: new Date().toISOString() }).eq('curso_id', c.id).eq('concluido', false));
            }
        });
        if (!ok) return false;
        UI.toast('Curso concluído.');
        await Store.load();
        const resto = Store.cursosDe(ce.id).filter(x => x.status !== 'concluido');
        if (!resto.length && ce.status !== 'concluido') await concluirCert(ce.id);
        return true;
    }

    // ---------- concluir certificação: feedback final + certificado ----------
    async function concluirCert(certId) {
        const ce = Store.cert(certId);
        const ok = await UI.modal({
            titulo: `Certificação concluída: ${ce.nome}`, ok: 'Salvar feedback final', largura: 620,
            html: `<p class="hint">Todos os cursos concluídos · ${fmtH(Store.horasCert(ce.id))} de ${fmtH(Store.previstoCert(ce.id))} previstas</p>
                <div class="row2">${UI.nota('dificuldade', 'Dificuldade geral')}${UI.nota('qualidade', 'Qualidade geral')}</div>
                ${UI.campo('feedback', 'Feedback final', { tipo: 'textarea', valor: ce.feedback_final || '' })}
                <div class="sub-h">Certificado da certificação</div>
                ${camposCertificado(ce.link_certificado || '')}`,
            aoAbrir: ligarDrop,
            aoEnviar: async (form) => {
                const dif = form.dificuldade.value, qual = form.qualidade.value;
                if (!dif || !qual) throw new Error('Dê uma nota de dificuldade e de qualidade.');
                const link = form.link_credencial.value.trim();
                await salvarCertificado(form, { certificacao_id: ce.id, titulo: ce.nome });
                UI.ok(await db.from('avaliacoes').insert({ certificacao_id: ce.id, dificuldade: +dif, qualidade: +qual, comentario: form.feedback.value.trim() || null }));
                UI.ok(await db.from('certificacoes').update({ status: 'concluido', feedback_final: form.feedback.value.trim() || null, link_certificado: link || null }).eq('id', ce.id));
            }
        });
        if (ok) { UI.toast('Certificação concluída. Parabéns!'); await Store.load(); }
        return !!ok;
    }

    async function reabrir(cursoId) {
        if (!await UI.confirmar('Reabrir este curso? A avaliação e os projetos continuam salvos.', 'Reabrir', false)) return false;
        const c = Store.curso(cursoId);
        UI.ok(await db.from('cursos').update({ status: 'pausado', fim: null }).eq('id', cursoId));
        const ce = Store.cert(c.certificacao_id);
        if (ce.status === 'concluido') UI.ok(await db.from('certificacoes').update({ status: 'em_andamento' }).eq('id', ce.id));
        return true;
    }

    // ---------- sessões do curso: corrigir, excluir, lançar horas manuais ----------
    function linhasSessoes(cursoId) {
        const lista = S.sessoes.filter(x => x.curso_id === cursoId);
        if (!lista.length) return '<p class="hint">Nenhuma sessão ainda.</p>';
        return `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Início</th><th>Fim</th><th>Duração</th><th>Tipo</th><th></th></tr></thead><tbody>${lista.map(x => `
            <tr data-id="${x.id}"><td><input type="datetime-local" name="ini" value="${UI.toLocalInput(x.inicio)}" aria-label="Início"></td>
            <td>${x.fim ? `<input type="datetime-local" name="fim" value="${UI.toLocalInput(x.fim)}" aria-label="Fim">` : '<span class="live-dot">rodando</span>'}</td>
            <td class="mono">${fmtH(UI.horas(Store.durMs(x)))}</td>
            <td><select name="tipo" aria-label="Tipo">${UI.opcoes([{ v: 'curso', t: 'curso' }, { v: 'SQL', t: 'SQL' }, { v: 'projeto', t: 'projeto' }], x.tipo)}</select>${x.manual ? ' <span class="chip">manual</span>' : ''}</td>
            <td class="acts"><button type="button" class="icon-btn" data-save title="Salvar" aria-label="Salvar"><i class="fa-solid fa-check"></i></button><button type="button" class="icon-btn danger" data-del title="Excluir" aria-label="Excluir"><i class="fa-solid fa-trash"></i></button></td></tr>`).join('')}
            </tbody></table></div>`;
    }

    async function sessoes(cursoId) {
        const c = Store.curso(cursoId);
        let mudou = false;
        await UI.modal({
            titulo: `Sessões: ${c.nome}`, largura: 820, semRodape: true,
            html: `<div data-lista>${linhasSessoes(cursoId)}</div>
                <div class="sub-h">Lançar horas manualmente</div>
                <div class="manual">
                    ${UI.campo('m_data', 'Data', { tipo: 'date', valor: hojeISO() })}
                    ${UI.campo('m_hora', 'Começou às', { tipo: 'time', valor: '19:00' })}
                    ${UI.campo('m_dur', 'Duração (horas)', { tipo: 'number', valor: '1', extra: 'min="0.25" max="16" step="0.25"' })}
                    <div class="field"><label for="f-m_tipo">Tipo</label><select id="f-m_tipo" name="m_tipo">${UI.opcoes([{ v: 'curso', t: 'curso' }, { v: 'SQL', t: 'SQL' }, { v: 'projeto', t: 'projeto' }], 'curso')}</select></div>
                    <button type="button" class="btn primary" data-manual>Lançar</button>
                </div>
                <p class="form-msg" data-err></p>`,
            aoAbrir: (form) => {
                const err = form.querySelector('[data-err]');
                const refresh = async () => { mudou = true; await Store.load(); form.querySelector('[data-lista]').innerHTML = linhasSessoes(cursoId); };
                const run = async (fn) => { err.textContent = ''; try { await fn(); } catch (e) { err.textContent = e.message; } };
                form.querySelector('[data-lista]').addEventListener('click', (e) => {
                    const tr = e.target.closest('tr[data-id]');
                    if (!tr) return;
                    const id = tr.dataset.id;
                    if (e.target.closest('[data-save]')) run(async () => {
                        const ini = UI.fromLocalInput(tr.querySelector('[name=ini]').value);
                        const fimInp = tr.querySelector('[name=fim]');
                        const patch = { inicio: ini, tipo: tr.querySelector('[name=tipo]').value };
                        if (!ini) throw new Error('Informe o início.');
                        if (fimInp) { patch.fim = UI.fromLocalInput(fimInp.value); if (!patch.fim || patch.fim < ini) throw new Error('O fim precisa ser depois do início.'); }
                        UI.ok(await db.from('sessoes').update(patch).eq('id', id));
                        await refresh(); UI.toast('Sessão corrigida.');
                    });
                    if (e.target.closest('[data-del]')) run(async () => {
                        if (!await UI.confirmar('Excluir esta sessão? Não dá para desfazer.', 'Excluir')) return;
                        UI.ok(await db.from('sessoes').delete().eq('id', id));
                        await refresh(); UI.toast('Sessão excluída.');
                    });
                });
                form.querySelector('[data-manual]').addEventListener('click', () => run(async () => {
                    const d = form.m_data.value, h = form.m_hora.value, dur = parseFloat(form.m_dur.value);
                    if (!d || !h || !(dur > 0)) throw new Error('Preencha data, hora e duração.');
                    const ini = new Date(`${d}T${h}`);
                    const fim = new Date(ini.getTime() + dur * 3600000);
                    if (fim > new Date()) throw new Error('A sessão manual não pode terminar no futuro.');
                    UI.ok(await db.from('sessoes').insert({ curso_id: cursoId, inicio: ini.toISOString(), fim: fim.toISOString(), tipo: form.m_tipo.value, manual: true }));
                    if (c.status === 'nao_iniciado') UI.ok(await db.from('cursos').update({ status: 'pausado', inicio: c.inicio || d }).eq('id', cursoId));
                    await refresh(); UI.toast(`${UI.fmtH(dur)} lançadas.`);
                }));
            }
        });
        return mudou;
    }

    // ---------- tela ----------
    function cursoHTML(c) {
        const h = Store.horasCurso(c.id), prev = Number(c.horas_previstas || 0);
        const ab = Store.aberta(), rodando = ab && ab.curso_id === c.id;
        const pct = prev ? Math.min(100, (h / prev) * 100) : 0;
        const dias = c.inicio && c.fim ? ` · ${UI.diasEntre(c.inicio, c.fim)} dias` : '';
        const botoes = c.status === 'concluido'
            ? `<button class="btn sm" data-act="reabrir">Reabrir</button>`
            : (rodando ? `<button class="btn sm warn" data-act="pausar"><i class="fa-solid fa-pause"></i> Pausar</button><button class="btn sm" data-act="ajustar" title="Ajustar cronômetro"><i class="fa-solid fa-clock"></i> Ajustar</button>`
                : `<button class="btn sm primary" data-act="iniciar"><i class="fa-solid fa-play"></i> ${c.status === 'nao_iniciado' ? 'Iniciar' : 'Retomar'}</button>`)
              + `<button class="btn sm" data-act="concluir"><i class="fa-solid fa-check"></i> Concluir</button>`;
        return `<li class="curso ${rodando ? 'rodando' : ''} st-${c.status}" data-curso="${c.id}">
            <span class="ord mono">${String(c.ordem).padStart(2, '0')}</span>
            <div class="curso-info">
                <div class="curso-top"><span class="st">${STATUS[c.status]}</span>${safeUrl(c.link) ? `<a class="curso-nome" href="${esc(c.link)}" target="_blank" rel="noopener">${esc(c.nome)} <i class="fa-solid fa-arrow-up-right-from-square"></i></a>` : `<span class="curso-nome">${esc(c.nome)}</span>`}</div>
                <div class="curso-meta mono">${rodando ? `<b class="live" data-live="${ab.inicio}">${UI.fmtClock(Store.durMs(ab))}</b> · ` : ''}${fmtH(h)} / ${prev ? fmtH(prev) : '—'}${c.inicio ? ` · ${fmtData(c.inicio)}${c.fim ? ' → ' + fmtData(c.fim) : ''}` : ''}${dias}</div>
                ${prev ? `<div class="bar sm"><i style="width:${pct}%"></i></div>` : ''}
            </div>
            <div class="curso-acts">${botoes}<button class="icon-btn" data-act="sessoes" title="Sessões e horas manuais" aria-label="Sessões e horas manuais"><i class="fa-solid fa-clock-rotate-left"></i></button></div>
        </li>`;
    }

    function certHTML(ce) {
        const cursos = Store.cursosDe(ce.id);
        const feitos = cursos.filter(c => c.status === 'concluido').length;
        const h = Store.horasCert(ce.id), prev = Store.previstoCert(ce.id);
        const pct = cursos.length ? (feitos / cursos.length) * 100 : 0;
        const nCert = S.certificados.filter(x => x.certificacao_id === ce.id || cursos.some(c => c.id === x.curso_id)).length;
        const podeConcluir = cursos.length && feitos === cursos.length && ce.status !== 'concluido';
        return `<article class="card cert ${ce.status === 'concluido' ? 'done' : ''}" data-cert="${ce.id}">
            <header class="cert-head">
                <span class="logo">${ce.logo ? `<img src="${esc(ce.logo)}" alt="${esc(ce.emissor)}">` : ''}</span>
                <div class="cert-tit"><small class="mono">${esc(ce.emissor)}${ce.externo ? ' · fora do plano' : ''}</small>
                    <h2>${safeUrl(ce.link) ? `<a href="${esc(ce.link)}" target="_blank" rel="noopener">${esc(ce.nome)} <i class="fa-solid fa-arrow-up-right-from-square"></i></a>` : esc(ce.nome)}</h2>
                    ${ce.inicio_previsto ? `<span class="mono dim">${fmtData(ce.inicio_previsto)} → ${fmtData(ce.fim_previsto)}</span>` : ''}</div>
                <span class="st st-${ce.status}">${STATUS[ce.status]}</span>
            </header>
            <div class="cert-nums mono"><span><b>${feitos}/${cursos.length}</b> cursos</span><span><b>${fmtH(h)}</b>${prev ? ` / ${fmtH(prev)}` : ''}</span><span><b>${Math.round(pct)}%</b></span>${nCert ? `<a href="#/certificados?cert=${ce.id}" class="link"><i class="fa-solid fa-award"></i> ${nCert} certificado${nCert > 1 ? 's' : ''}</a>` : ''}</div>
            <div class="bar"><i style="width:${pct}%"></i></div>
            ${ce.feedback_final ? `<p class="feedback">“${esc(ce.feedback_final)}”</p>` : ''}
            ${podeConcluir ? `<button class="btn primary sm" data-act="concluir-cert"><i class="fa-solid fa-award"></i> Concluir certificação</button>` : ''}
            <details ${ce.status === 'concluido' && !ce.externo ? '' : 'open'}><summary>Cursos</summary><ol class="cursos">${cursos.map(cursoHTML).join('')}</ol></details>
        </article>`;
    }

    async function render() {
        await Store.load();
        const lista = S.certs;
        if (!lista.length) return `${head()}<div class="empty"><i class="fa-solid fa-graduation-cap"></i><h3>Nenhuma certificação</h3><p>O plano ainda não foi carregado.</p></div>`;
        const plano = lista.filter(c => !c.externo);
        const h = plano.reduce((t, c) => t + Store.horasCert(c.id), 0), prev = plano.reduce((t, c) => t + Store.previstoCert(c.id), 0);
        return `${head()}<div class="plan-sum card mono"><span>Plano: <b>${fmtH(h)}</b> de <b>${fmtH(prev)}</b></span><div class="bar"><i style="width:${prev ? Math.min(100, h / prev * 100) : 0}%"></i></div></div>
            <div class="certs">${lista.map(certHTML).join('')}</div>`;
    }
    const head = () => `<div class="view-head"><span class="eyebrow">02 — Estudo</span><h1>Cursos</h1><p>Cada sessão conta só entre Iniciar e Pausar. Uma por vez.</p></div>`;

    // cliques dentro da tela (delegação)
    function bind(view, rerender) {
        view.addEventListener('click', async (e) => {
            const b = e.target.closest('[data-act]');
            if (!b || b.disabled) return;
            const li = b.closest('[data-curso]'), art = b.closest('[data-cert]');
            const id = li && li.dataset.curso;
            b.disabled = true;
            try {
                let mudou = true;
                switch (b.dataset.act) {
                    case 'iniciar': await iniciar(id); break;
                    case 'pausar': await pausar(); UI.toast('Sessão pausada.'); break;
                    case 'ajustar': mudou = await ajustar(); break;
                    case 'concluir': mudou = await concluir(id); break;
                    case 'reabrir': mudou = await reabrir(id); break;
                    case 'sessoes': mudou = await sessoes(id); break;
                    case 'concluir-cert': mudou = await concluirCert(art.dataset.cert); break;
                }
                if (mudou) await rerender();
            } catch (err) { UI.toast(err.message, 'err'); }
            finally { b.disabled = false; }
        });
    }

    return { render, bind, pausar, iniciar, ajustar };
})();
