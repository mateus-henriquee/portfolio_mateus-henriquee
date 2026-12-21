// ==========================================
// UI: modal, confirmação, toast, formatos e dados em memória (Store)
// ==========================================
const UI = (() => {
    // ---------- formatos ----------
    const pad = (n) => String(n).padStart(2, '0');
    const horas = (ms) => Math.max(0, ms) / 3600000;
    // 12.5 -> "12h30"
    const fmtH = (h) => {
        const min = Math.round((h || 0) * 60);
        const hh = Math.floor(min / 60), mm = min % 60;
        return hh ? `${hh}h${mm ? pad(mm) : ''}` : `${mm}min`;
    };
    const fmtClock = (ms) => { const s = Math.floor(Math.max(0, ms) / 1000); return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`; };
    const fmtData = (d) => d ? new Date(String(d).length === 10 ? d + 'T12:00:00' : d).toLocaleDateString('pt-BR') : '—';
    const fmtDataHora = (d) => d ? new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
    const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
    const toLocalInput = (iso) => { if (!iso) return ''; const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
    const fromLocalInput = (v) => v ? new Date(v).toISOString() : null;
    const diasEntre = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000) + 1; // fim - início + 1
    const STATUS = { nao_iniciado: 'Não iniciado', em_andamento: 'Em andamento', pausado: 'Pausado', concluido: 'Concluído' };
    const safeUrl = (u) => /^https?:\/\//i.test(u || '') ? u : '';

    // ---------- toast ----------
    function toast(msg, tipo = 'ok') {
        let box = document.getElementById('toasts');
        if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.setAttribute('role', 'status'); document.body.appendChild(box); }
        const t = document.createElement('div');
        t.className = `toast ${tipo}`;
        t.textContent = msg;
        box.appendChild(t);
        setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, 3200);
    }

    // ---------- modal ----------
    // modal({ titulo, html, ok, largura, aoAbrir(el), aoEnviar(form) -> Promise (throw = mantém aberto) })
    function modal({ titulo, html, ok = 'Salvar', cancelar = 'Cancelar', largura = 560, aoAbrir, aoEnviar, semRodape }) {
        return new Promise((resolve) => {
            const last = document.activeElement;
            const wrap = document.createElement('div');
            wrap.className = 'modal';
            wrap.innerHTML = `<form class="modal-box" style="--w:${largura}px" novalidate role="dialog" aria-modal="true" aria-label="${esc(titulo)}">
                <header class="modal-head"><h2>${esc(titulo)}</h2><button type="button" class="icon-btn" data-x aria-label="Fechar"><i class="fa-solid fa-xmark"></i></button></header>
                <div class="modal-body">${html}</div>
                ${semRodape ? '' : `<footer class="modal-foot"><p class="form-msg" data-msg></p><button type="button" class="btn" data-x>${esc(cancelar)}</button><button type="submit" class="btn primary" data-ok>${esc(ok)}</button></footer>`}
            </form>`;
            document.body.appendChild(wrap);
            document.body.classList.add('modal-open');
            const form = wrap.querySelector('form');
            const close = (val) => {
                wrap.remove();
                if (!document.querySelector('.modal')) document.body.classList.remove('modal-open');
                if (last && last.focus) last.focus();
                document.removeEventListener('keydown', onKey);
                resolve(val);
            };
            const onKey = (e) => { if (e.key === 'Escape' && document.querySelector('.modal:last-of-type') === wrap) close(null); };
            document.addEventListener('keydown', onKey);
            wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) close(null); });
            wrap.querySelectorAll('[data-x]').forEach(b => b.addEventListener('click', () => close(null)));
            form.addEventListener('submit', async (e) => {
                e.preventDefault();
                if (!aoEnviar) return close(true);
                const btn = form.querySelector('[data-ok]'), msg = form.querySelector('[data-msg]');
                btn.disabled = true; msg.textContent = '';
                try { const r = await aoEnviar(form); close(r === undefined ? true : r); }
                catch (err) { msg.textContent = err.message || 'Não foi possível salvar.'; btn.disabled = false; }
            });
            form.addEventListener('input', () => { const m = form.querySelector('[data-msg]'); if (m) m.textContent = ''; });
            if (aoAbrir) aoAbrir(form, close);
            const first = form.querySelector('.modal-body input, .modal-body select, .modal-body textarea, .modal-body button');
            (first || form.querySelector('[data-x]')).focus();
        });
    }

    const confirmar = (texto, ok = 'Confirmar', perigo = true) => modal({
        titulo: 'Confirmar', ok, largura: 420,
        html: `<p class="confirm-txt">${esc(texto)}</p>`,
        aoAbrir: (f) => { if (perigo) f.querySelector('[data-ok]').classList.add('danger'); }
    }).then(Boolean);

    // campo de nota 1 a 5
    const nota = (nome, rotulo, valor) => `<fieldset class="rate"><legend>${esc(rotulo)}</legend><div>${[1, 2, 3, 4, 5].map(n =>
        `<label><input type="radio" name="${nome}" value="${n}" ${Number(valor) === n ? 'checked' : ''} required><span>${n}</span></label>`).join('')}</div></fieldset>`;

    const campo = (nome, rotulo, { tipo = 'text', valor = '', extra = '', obrig = false } = {}) => tipo === 'textarea'
        ? `<div class="field"><label for="f-${nome}">${esc(rotulo)}</label><textarea id="f-${nome}" name="${nome}" rows="3" ${extra}>${esc(valor)}</textarea></div>`
        : `<div class="field"><label for="f-${nome}">${esc(rotulo)}</label><input id="f-${nome}" name="${nome}" type="${tipo}" value="${esc(valor)}" ${obrig ? 'required' : ''} ${extra}></div>`;

    const opcoes = (lista, sel, vazio) => (vazio !== undefined ? `<option value="">${esc(vazio)}</option>` : '')
        + lista.map(o => `<option value="${esc(o.v)}" ${String(o.v) === String(sel ?? '') ? 'selected' : ''}>${esc(o.t)}</option>`).join('');

    const ok = ({ data, error }) => { if (error) throw new Error(traduz(error)); return data; };
    const traduz = (e) => {
        const m = (e.message || '').toLowerCase();
        if (m.includes('sessoes_uma_aberta') || m.includes('duplicate key')) return 'Já existe uma sessão aberta. Pause-a primeiro.';
        if (m.includes('fim') && m.includes('check')) return 'O fim precisa ser depois do início.';
        if (m.includes('jwt') || m.includes('expired')) return 'Sua sessão expirou. Entre de novo.';
        if (m.includes('fetch') || m.includes('network')) return 'Sem conexão com o servidor.';
        if (m.includes('mime') || m.includes('size')) return 'Arquivo inválido: use imagem ou PDF de até 10 MB.';
        return e.message || 'Erro inesperado.';
    };

    return { pad, horas, fmtH, fmtClock, fmtData, fmtDataHora, hojeISO, toLocalInput, fromLocalInput, diasEntre, STATUS, safeUrl, toast, modal, confirmar, nota, campo, opcoes, ok, traduz };
})();

// ==========================================
// STORE: carrega tudo de uma vez (é pouco dado) e calcula horas
// ==========================================
const Store = (() => {
    const s = { uid: null, certs: [], cursos: [], sessoes: [], avals: [], projetos: [], certificados: [], metas: [], itens: [] };
    const TAB = { certs: 'certificacoes', cursos: 'cursos', sessoes: 'sessoes', avals: 'avaliacoes', projetos: 'projetos', certificados: 'certificados', metas: 'metas', itens: 'itens_meta' };

    async function load() {
        const keys = Object.keys(TAB);
        const res = await Promise.all(keys.map(k => {
            let q = db.from(TAB[k]).select('*');
            if (k === 'certs' || k === 'cursos') q = q.order('ordem', { ascending: true });
            if (k === 'sessoes') q = q.order('inicio', { ascending: false });
            if (k === 'avals' || k === 'projetos' || k === 'certificados') q = q.order('criado_em', { ascending: false });
            if (k === 'metas') q = q.order('data_alvo', { ascending: true });
            if (k === 'itens') q = q.order('ordem', { ascending: true });
            return q;
        }));
        keys.forEach((k, i) => { s[k] = UI.ok(res[i]) || []; });
        return s;
    }

    const durMs = (se, agora = Date.now()) => (se.fim ? new Date(se.fim) : new Date(agora)) - new Date(se.inicio);
    const aberta = () => s.sessoes.find(x => !x.fim) || null;
    const curso = (id) => s.cursos.find(c => c.id === id);
    const cert = (id) => s.certs.find(c => c.id === id);
    const cursosDe = (certId) => s.cursos.filter(c => c.certificacao_id === certId).sort((a, b) => a.ordem - b.ordem);
    const horasCurso = (id) => UI.horas(s.sessoes.filter(x => x.curso_id === id).reduce((t, x) => t + durMs(x), 0));
    const horasCert = (certId) => cursosDe(certId).reduce((t, c) => t + horasCurso(c.id), 0);
    const previstoCert = (certId) => cursosDe(certId).reduce((t, c) => t + Number(c.horas_previstas || 0), 0);

    return { s, load, durMs, aberta, curso, cert, cursosDe, horasCurso, horasCert, previstoCert, TAB };
})();

// ==========================================
// ARQUIVOS: bucket privado "certificados" (<uid>/<id>.<ext>)
// ==========================================
const Arquivos = (() => {
    const BUCKET = 'certificados';
    const TIPOS = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'application/pdf': 'pdf' };
    const MAX = 10 * 1024 * 1024;
    const cache = new Map(); // path -> { url, exp }

    function validar(file) {
        if (!file) return;
        if (!TIPOS[file.type]) throw new Error('Formato não aceito. Use PNG, JPG, WEBP ou PDF.');
        if (file.size > MAX) throw new Error('Arquivo maior que 10 MB.');
    }
    async function enviar(file) {
        validar(file);
        const path = `${Store.s.uid}/${crypto.randomUUID()}.${TIPOS[file.type]}`;
        UI.ok(await db.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false }));
        return { arquivo_path: path, arquivo_tipo: file.type, arquivo_nome: file.name };
    }
    async function urls(paths) {
        const agora = Date.now();
        const falta = [...new Set(paths)].filter(p => p && !(cache.get(p)?.exp > agora + 60000));
        if (falta.length) {
            const data = UI.ok(await db.storage.from(BUCKET).createSignedUrls(falta, 3600));
            (data || []).forEach(d => { if (d.signedUrl) cache.set(d.path, { url: d.signedUrl, exp: agora + 3600000 }); });
        }
        return Object.fromEntries(paths.map(p => [p, cache.get(p)?.url || '']));
    }
    async function baixar(path, nome) {
        const data = UI.ok(await db.storage.from(BUCKET).createSignedUrl(path, 60, { download: nome || true }));
        const a = document.createElement('a');
        a.href = data.signedUrl; a.rel = 'noopener'; a.download = nome || '';
        document.body.appendChild(a); a.click(); a.remove();
    }
    async function remover(path) { if (path) { UI.ok(await db.storage.from(BUCKET).remove([path])); cache.delete(path); } }

    // miniatura da 1ª página do PDF (pdf.js carregado só quando precisa)
    let pdfjs = null;
    async function loadPdfjs() {
        if (pdfjs) return pdfjs;
        await new Promise((ok, err) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js'; s.onload = ok; s.onerror = err; document.head.appendChild(s); });
        pdfjs = window.pdfjsLib;
        pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        return pdfjs;
    }
    async function miniaturaPdf(url, canvas) {
        const lib = await loadPdfjs();
        const doc = await lib.getDocument(url).promise;
        const page = await doc.getPage(1);
        const v1 = page.getViewport({ scale: 1 });
        const scale = Math.min(2, (canvas.clientWidth * (window.devicePixelRatio || 1)) / v1.width);
        const vp = page.getViewport({ scale });
        canvas.width = vp.width; canvas.height = vp.height;
        await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
    }

    async function renderPdf(url, box) {
        const lib = await loadPdfjs();
        const doc = await lib.getDocument(url).promise;
        for (let n = 1; n <= Math.min(doc.numPages, 20); n++) {
            const page = await doc.getPage(n);
            const v1 = page.getViewport({ scale: 1 });
            const vp = page.getViewport({ scale: Math.min(3, (box.clientWidth * (window.devicePixelRatio || 1)) / v1.width) });
            const c = document.createElement('canvas');
            c.width = vp.width; c.height = vp.height;
            box.appendChild(c);
            await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
        }
    }

    return { enviar, urls, baixar, remover, validar, miniaturaPdf, renderPdf, ACCEPT: Object.keys(TIPOS).join(',') };
})();

// campos do certificado (arquivo + credencial), usados ao concluir curso/certificação e na aba Certificados
const camposCertificado = (link = '') => `
    <div class="field"><label for="f-arquivo">Certificado (imagem ou PDF, até 10 MB)</label>
        <label class="drop"><input id="f-arquivo" name="arquivo" type="file" accept="${Arquivos.ACCEPT}"><i class="fa-solid fa-cloud-arrow-up"></i><span data-drop>Escolher arquivo ou arrastar aqui</span></label></div>
    ${UI.campo('link_credencial', 'Link da credencial (opcional)', { tipo: 'url', valor: link, extra: 'placeholder="https://coursera.org/verify/..."' })}`;

function ligarDrop(form) {
    const inp = form.querySelector('input[type=file]');
    if (!inp) return;
    const lbl = form.querySelector('[data-drop]'), drop = inp.closest('.drop');
    const show = () => { const f = inp.files[0]; lbl.textContent = f ? `${f.name} · ${(f.size / 1048576).toFixed(1)} MB` : 'Escolher arquivo ou arrastar aqui'; drop.classList.toggle('has', !!f); };
    inp.addEventListener('change', show);
    ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, () => drop.classList.remove('over')));
    drop.addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer.files.length) { inp.files = e.dataTransfer.files; show(); } });
}

// grava um certificado (arquivo e/ou link) ligado a curso ou certificação
async function salvarCertificado(form, { certificacao_id = null, curso_id = null, titulo, emitido_em, publico = true }) {
    const file = form.arquivo?.files?.[0];
    const link = (form.link_credencial?.value || '').trim();
    if (link && !UI.safeUrl(link)) throw new Error('O link da credencial precisa começar com http(s)://');
    if (!file && !link) return null;
    if (file) Arquivos.validar(file);
    const arq = file ? await Arquivos.enviar(file) : {};
    try {
        return UI.ok(await db.from('certificados').insert({ certificacao_id, curso_id, titulo, publico, link_credencial: link || null, ...(emitido_em ? { emitido_em } : {}), ...arq }).select().single());
    } catch (e) { if (arq.arquivo_path) await Arquivos.remover(arq.arquivo_path).catch(() => {}); throw e; }
}
