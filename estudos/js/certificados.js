// ==========================================
// CERTIFICADOS: galeria com prévia, filtro por certificação e curso,
// visualizar, baixar e abrir a credencial
// ==========================================
const Certificados = (() => {
    const S = Store.s;
    let filtro = { cert: '', curso: '', q: '' };
    let visiveis = [];

    const certDe = (x) => x.certificacao_id ? Store.cert(x.certificacao_id) : Store.cert(Store.curso(x.curso_id)?.certificacao_id);
    const rotulo = (x) => x.curso_id ? `Curso · ${Store.curso(x.curso_id)?.nome || ''}` : 'Certificação completa';

    function aplicar() {
        const q = filtro.q.toLowerCase();
        visiveis = S.certificados.filter(x => {
            const ce = certDe(x);
            if (filtro.cert && ce?.id !== filtro.cert) return false;
            if (filtro.curso && x.curso_id !== filtro.curso) return false;
            if (q && !`${x.titulo} ${ce?.nome || ''} ${x.arquivo_nome || ''}`.toLowerCase().includes(q)) return false;
            return true;
        }).sort((a, b) => (b.emitido_em || '').localeCompare(a.emitido_em || ''));
        return visiveis;
    }

    function cardHTML(x) {
        const ce = certDe(x);
        const pdf = x.arquivo_tipo === 'application/pdf';
        const shot = x.arquivo_path
            ? (pdf ? `<canvas data-pdf="${esc(x.arquivo_path)}" aria-label="Prévia do PDF"></canvas><span class="tag">PDF</span>` : `<img data-img="${esc(x.arquivo_path)}" alt="Certificado ${esc(x.titulo)}">`)
            : `<div class="no-file"><i class="fa-solid fa-link"></i><span>Só credencial</span></div>`;
        return `<article class="cfc" data-id="${x.id}">
            <button type="button" class="cfc-shot" data-ver ${x.arquivo_path ? '' : 'disabled'} aria-label="Ver ${esc(x.titulo)}">${shot}</button>
            <div class="cfc-body">
                <small class="mono">${ce?.logo ? `<img src="${esc(ce.logo)}" alt="">` : ''}${esc(ce?.nome || '')}</small>
                <h3>${esc(x.titulo)}</h3>
                ${x.publico === false ? '<span class="oculto"><i class="fa-solid fa-eye-slash"></i> Fora do portfólio</span>' : ''}
                <p class="mono dim">${esc(rotulo(x).startsWith('Curso') ? 'Curso' : 'Certificação completa')} · ${UI.fmtData(x.emitido_em)}</p>
                <div class="cfc-acts">
                    ${x.arquivo_path ? `<button type="button" class="btn sm" data-ver><i class="fa-solid fa-eye"></i> Ver</button><button type="button" class="btn sm" data-baixar><i class="fa-solid fa-download"></i> Baixar</button>` : ''}
                    ${UI.safeUrl(x.link_credencial) ? `<a class="btn sm" href="${esc(x.link_credencial)}" target="_blank" rel="noopener"><i class="fa-solid fa-shield-halved"></i> Credencial</a>` : ''}
                    <button type="button" class="icon-btn" data-editar aria-label="Editar"><i class="fa-solid fa-pen"></i></button>
                    <button type="button" class="icon-btn danger" data-excluir aria-label="Excluir"><i class="fa-solid fa-trash"></i></button>
                </div>
            </div>
        </article>`;
    }

    function pastasHTML() {
        const conta = (id) => S.certificados.filter(x => certDe(x)?.id === id).length;
        const pasta = (id, nome, logo, n) => `<button type="button" class="folder ${filtro.cert === id ? 'active' : ''}" data-pasta="${id}">
            <span class="logo sm">${logo ? `<img src="${esc(logo)}" alt="">` : '<i class="fa-solid fa-layer-group"></i>'}</span><span class="f-nome">${esc(nome)}</span><b class="mono">${n}</b></button>`;
        return pasta('', 'Todos', '', S.certificados.length) + S.certs.map(ce => pasta(ce.id, ce.nome, ce.logo, conta(ce.id))).join('');
    }

    function gradeHTML() {
        const l = aplicar();
        if (!S.certificados.length) return `<div class="empty"><i class="fa-solid fa-award"></i><h3>Nenhum certificado ainda</h3><p>Anexe ao concluir um curso ou uma certificação, ou use “Adicionar certificado”.</p></div>`;
        if (!l.length) return `<div class="empty"><i class="fa-solid fa-filter"></i><h3>Nada com esse filtro</h3><p>Troque a certificação, o curso ou a busca.</p></div>`;
        return `<div class="cf-grid">${l.map(cardHTML).join('')}</div>`;
    }

    function cursoOpts() {
        const cursos = filtro.cert ? Store.cursosDe(filtro.cert) : S.cursos;
        return UI.opcoes(cursos.map(c => ({ v: c.id, t: c.nome })), filtro.curso, 'Todos os cursos');
    }

    async function render() {
        await Store.load();
        const p = new URLSearchParams(location.hash.split('?')[1] || '');
        filtro.cert = p.get('cert') || filtro.cert || '';
        if (filtro.cert && !Store.cert(filtro.cert)) filtro.cert = '';
        if (filtro.curso && (!Store.curso(filtro.curso) || (filtro.cert && Store.curso(filtro.curso).certificacao_id !== filtro.cert))) filtro.curso = '';
        return `<div class="view-head head-row"><div><span class="eyebrow">03 — Conquistas</span><h1>Certificados</h1><p>Veja por certificação ou todos juntos.</p></div>
                <button class="btn primary" data-novo><i class="fa-solid fa-plus"></i> Adicionar certificado</button></div>
            <div class="folders" data-pastas>${pastasHTML()}</div>
            <div class="filters">
                <div class="field"><label for="f-curso">Curso</label><select id="f-curso" data-fcurso>${cursoOpts()}</select></div>
                <div class="field grow"><label for="f-busca">Buscar</label><input id="f-busca" type="search" data-busca placeholder="Nome do certificado" value="${esc(filtro.q)}"></div>
            </div>
            <div data-grade>${gradeHTML()}</div>`;
    }

    // prévia: imagens e PDFs com URL assinada (1 h)
    async function previas(view) {
        const imgs = [...view.querySelectorAll('img[data-img]')], pdfs = [...view.querySelectorAll('canvas[data-pdf]')];
        const paths = [...imgs.map(i => i.dataset.img), ...pdfs.map(c => c.dataset.pdf)];
        if (!paths.length) return;
        let mapa = {};
        try { mapa = await Arquivos.urls(paths); } catch (e) { UI.toast(e.message, 'err'); return; }
        imgs.forEach(i => { i.src = mapa[i.dataset.img] || ''; i.loading = 'lazy'; });
        for (const c of pdfs) {
            Arquivos.miniaturaPdf(mapa[c.dataset.pdf], c).catch(() => c.replaceWith(Object.assign(document.createElement('div'), { className: 'no-file', innerHTML: '<i class="fa-solid fa-file-pdf"></i><span>PDF</span>' })));
        }
    }

    // ---------- visualizador ----------
    async function ver(id) {
        let i = visiveis.findIndex(x => x.id === id);
        if (i < 0) return;
        const comArquivo = visiveis.filter(x => x.arquivo_path);
        i = comArquivo.findIndex(x => x.id === id);
        await UI.modal({
            titulo: 'Certificado', largura: 1000, semRodape: true,
            html: `<div class="viewer"><div class="v-stage" data-stage></div>
                <div class="v-bar"><button type="button" class="icon-btn" data-prev aria-label="Anterior"><i class="fa-solid fa-chevron-left"></i></button>
                <div class="v-info"><b data-vt></b><small class="mono dim" data-vs></small></div>
                <button type="button" class="icon-btn" data-next aria-label="Próximo"><i class="fa-solid fa-chevron-right"></i></button></div>
                <div class="v-acts" data-va></div></div>`,
            aoAbrir: (form) => {
                const show = async () => {
                    const x = comArquivo[i];
                    form.querySelector('[data-vt]').textContent = x.titulo;
                    form.querySelector('[data-vs]').textContent = `${certDe(x)?.nome || ''} · ${UI.fmtData(x.emitido_em)} · ${i + 1}/${comArquivo.length}`;
                    const stage = form.querySelector('[data-stage]');
                    stage.innerHTML = '<div class="loading">carregando…</div>';
                    const url = (await Arquivos.urls([x.arquivo_path]))[x.arquivo_path];
                    if (x.arquivo_tipo === 'application/pdf') {
                        // pdf.js desenha todas as páginas: funciona igual no celular e no desktop
                        stage.innerHTML = '<div class="v-pages" data-pages></div>';
                        Arquivos.renderPdf(url, stage.querySelector('[data-pages]'))
                            .catch(() => { stage.innerHTML = `<iframe src="${esc(url)}" title="${esc(x.titulo)}"></iframe>`; });
                    } else stage.innerHTML = `<img src="${esc(url)}" alt="${esc(x.titulo)}">`;
                    form.querySelector('[data-va]').innerHTML = `<button type="button" class="btn sm" data-vbaixar><i class="fa-solid fa-download"></i> Baixar</button>
                        ${UI.safeUrl(x.link_credencial) ? `<a class="btn sm" href="${esc(x.link_credencial)}" target="_blank" rel="noopener"><i class="fa-solid fa-shield-halved"></i> Credencial</a>` : ''}
                        <a class="btn sm" href="${esc(url)}" target="_blank" rel="noopener"><i class="fa-solid fa-up-right-from-square"></i> Abrir em nova aba</a>`;
                    form.querySelector('[data-vbaixar]').onclick = () => Arquivos.baixar(x.arquivo_path, x.arquivo_nome).catch(e => UI.toast(e.message, 'err'));
                    form.querySelector('[data-prev]').disabled = comArquivo.length < 2;
                    form.querySelector('[data-next]').disabled = comArquivo.length < 2;
                };
                const mv = (d) => { i = (i + d + comArquivo.length) % comArquivo.length; show(); };
                form.querySelector('[data-prev]').onclick = () => mv(-1);
                form.querySelector('[data-next]').onclick = () => mv(1);
                form.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') mv(-1); if (e.key === 'ArrowRight') mv(1); });
                show();
            }
        });
    }

    // ---------- adicionar / editar ----------
    async function editar(id) {
        const x = id ? S.certificados.find(c => c.id === id) : null;
        const ce0 = x ? certDe(x) : Store.cert(filtro.cert);
        const ok = await UI.modal({
            titulo: x ? 'Editar certificado' : 'Adicionar certificado', largura: 600,
            html: `<div class="field"><label for="f-ce">Certificação</label><select id="f-ce" name="ce" required>${UI.opcoes(S.certs.map(c => ({ v: c.id, t: c.nome })), ce0?.id, 'Escolha…')}</select></div>
                <div class="field"><label for="f-cu">Curso (vazio = certificado da certificação inteira)</label><select id="f-cu" name="cu"></select></div>
                ${UI.campo('titulo', 'Título', { valor: x?.titulo || '', obrig: true })}
                ${UI.campo('emitido_em', 'Emitido em', { tipo: 'date', valor: x?.emitido_em || UI.hojeISO() })}
                ${x?.arquivo_path ? `<p class="hint">Arquivo atual: ${esc(x.arquivo_nome || 'certificado')}. Envie outro só se quiser trocar.</p>` : ''}
                ${camposCertificado(x?.link_credencial || '')}
                <label class="chk-line"><input type="checkbox" name="publico" ${x?.publico === false ? '' : 'checked'}><span><b>Mostrar no portfólio</b><small>Aparece no carrossel de certificados da página inicial.</small></span></label>`,
            aoAbrir: (form) => {
                const fill = () => {
                    const cs = form.ce.value ? Store.cursosDe(form.ce.value) : [];
                    form.cu.innerHTML = UI.opcoes(cs.map(c => ({ v: c.id, t: c.nome })), x?.curso_id || filtro.curso, '— certificação inteira —');
                };
                const autoTitulo = () => { if (!x && !form.titulo.dataset.mexeu) form.titulo.value = (form.cu.value ? Store.curso(form.cu.value).nome : Store.cert(form.ce.value)?.nome) || ''; };
                form.ce.addEventListener('change', () => { fill(); autoTitulo(); });
                form.cu.addEventListener('change', autoTitulo);
                form.titulo.addEventListener('input', () => { form.titulo.dataset.mexeu = 1; });
                fill(); autoTitulo(); ligarDrop(form);
            },
            aoEnviar: async (form) => {
                const titulo = form.titulo.value.trim();
                if (!form.ce.value) throw new Error('Escolha a certificação.');
                if (!titulo) throw new Error('Dê um título.');
                const vinc = form.cu.value ? { curso_id: form.cu.value, certificacao_id: null } : { certificacao_id: form.ce.value, curso_id: null };
                const link = form.link_credencial.value.trim();
                if (link && !UI.safeUrl(link)) throw new Error('O link precisa começar com http(s)://');
                const file = form.arquivo.files[0];
                if (!x) {
                    if (!file && !link) throw new Error('Anexe um arquivo ou informe o link da credencial.');
                    await salvarCertificado(form, { ...vinc, titulo, emitido_em: form.emitido_em.value || null, publico: form.publico.checked });
                    return;
                }
                if (!file && !link && !x.arquivo_path) throw new Error('Anexe um arquivo ou informe o link da credencial.');
                const arq = file ? await Arquivos.enviar(file) : {};
                UI.ok(await db.from('certificados').update({ ...vinc, titulo, publico: form.publico.checked, emitido_em: form.emitido_em.value || UI.hojeISO(), link_credencial: link || null, ...arq }).eq('id', x.id));
                if (file && x.arquivo_path) await Arquivos.remover(x.arquivo_path).catch(() => {});
            }
        });
        if (ok) UI.toast(x ? 'Certificado atualizado.' : 'Certificado adicionado.');
        return !!ok;
    }

    async function excluir(id) {
        const x = S.certificados.find(c => c.id === id);
        if (!await UI.confirmar(`Excluir "${x.titulo}"? O arquivo também será apagado.`, 'Excluir')) return false;
        UI.ok(await db.from('certificados').delete().eq('id', id));
        await Arquivos.remover(x.arquivo_path).catch(() => {});
        UI.toast('Certificado excluído.');
        return true;
    }

    function bind(view, rerender) {
        const grade = () => { view.querySelector('[data-grade]').innerHTML = gradeHTML(); previas(view); };
        previas(view);
        view.addEventListener('click', async (e) => {
            const pasta = e.target.closest('[data-pasta]');
            if (pasta) {
                filtro.cert = pasta.dataset.pasta; filtro.curso = '';
                history.replaceState(null, '', '#/certificados' + (filtro.cert ? `?cert=${filtro.cert}` : ''));
                view.querySelectorAll('[data-pasta]').forEach(p => p.classList.toggle('active', p === pasta));
                view.querySelector('[data-fcurso]').innerHTML = cursoOpts();
                grade(); return;
            }
            if (e.target.closest('[data-novo]')) { if (await editar(null)) rerender(); return; }
            const card = e.target.closest('[data-id]');
            if (!card) return;
            const id = card.dataset.id, x = S.certificados.find(c => c.id === id);
            try {
                if (e.target.closest('[data-ver]')) await ver(id);
                else if (e.target.closest('[data-baixar]')) await Arquivos.baixar(x.arquivo_path, x.arquivo_nome);
                else if (e.target.closest('[data-editar]')) { if (await editar(id)) rerender(); }
                else if (e.target.closest('[data-excluir]')) { if (await excluir(id)) rerender(); }
            } catch (err) { UI.toast(err.message, 'err'); }
        });
        view.addEventListener('change', (e) => { if (e.target.matches('[data-fcurso]')) { filtro.curso = e.target.value; grade(); } });
        let t = 0;
        view.addEventListener('input', (e) => { if (e.target.matches('[data-busca]')) { clearTimeout(t); t = setTimeout(() => { filtro.q = e.target.value.trim(); grade(); }, 200); } });
    }

    return { render, bind };
})();
