// ==========================================
// ESTUDANDO AGORA: dados ao vivo do Painel de Estudos (/estudos/)
//
// Lê a função pública vitrine_estudos() do Supabase, que devolve só números
// agregados, trilhas, metas e os certificados marcados como "Mostrar no portfólio".
// Nada de sessões individuais, avaliações ou comentários.
// A URL e a chave "publishable" são públicas por desenho (o banco é protegido por RLS).
// ==========================================
(() => {
    const SUPABASE_URL = 'https://rdjqwmizkbvzjlnwjsxu.supabase.co';
    const SUPABASE_KEY = 'sb_publishable_xCRBcGwOEhIqGpYNogHFDQ_XkuUl79G';
    const SDK = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js';
    const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
    const PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    const LOGO_BASE = 'estudos/';            // os logos moram no painel
    const ATUALIZA_MS = 120000;              // relê os dados a cada 2 min enquanto a página está aberta

    const sec = document.getElementById('estudando');
    if (!sec) return;
    const $ = (id) => document.getElementById(id);
    const el = { live: $('st-live'), now: $('st-now'), stats: $('st-stats'), tracks: $('st-tracks'), goals: $('st-goals'),
        certs: $('st-cert-track'), certVp: $('st-cert-viewport'), certWrap: $('st-cert-wrap'), prev: $('st-cert-prev'), next: $('st-cert-next'),
        stamp: $('st-stamp'), viewer: $('st-viewer') };
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // ---------- utilidades ----------
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const safeUrl = (u) => /^https?:\/\//i.test(u || '') ? u : '';
    const logo = (l) => l ? (/^https?:/i.test(l) ? l : LOGO_BASE + l) : '';
    const num = (n, d = 0) => Number(n || 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
    const horas = (h) => { h = Number(h || 0); return h >= 10 ? num(h) + ' h' : num(h, h % 1 ? 1 : 0) + ' h'; };
    const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
    const data = (iso, comDia = true) => { if (!iso) return ''; const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return comDia ? `${d} ${MES[m - 1]} ${y}` : `${MES[m - 1]} ${y}`; };
    const hojeISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
    const somaDias = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
    const diasEntre = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
    function haQuanto(iso) {
        const min = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000));
        if (min < 1) return 'agora';
        if (min < 60) return `há ${min} min`;
        const h = Math.floor(min / 60);
        if (h < 24) return `há ${h} h`;
        const d = Math.floor(h / 24);
        return d === 1 ? 'ontem' : `há ${d} dias`;
    }
    const duracao = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = s % 60; return (h ? h + 'h ' : '') + String(m).padStart(h ? 2 : 1, '0') + 'min ' + String(ss).padStart(2, '0') + 's'; };
    const STATUS = { em_andamento: 'Em andamento', nao_iniciado: 'Na fila', concluido: 'Concluída', pausado: 'Pausada' };
    const loadScript = (src) => new Promise((ok, err) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = err; document.head.appendChild(s); });

    // ---------- Supabase (carregado só quando a seção chega perto da tela) ----------
    let db = null;
    async function cliente() {
        if (db) return db;
        if (!window.supabase) await loadScript(SDK);
        db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'sb-vitrine' } });
        return db;
    }
    let pdfjs = null;
    async function pdf() {
        if (pdfjs) return pdfjs;
        if (!window.pdfjsLib) await loadScript(PDFJS);
        pdfjs = window.pdfjsLib;
        pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
        return pdfjs;
    }

    // ---------- ao vivo ----------
    let V = null, liveTimer = null, animou = false;
    function renderLive() {
        clearInterval(liveTimer);
        const a = V.ao_vivo;
        if (a) {
            const tick = () => {
                el.live.innerHTML = `<span class="st-pulse" aria-hidden="true"></span><span><b>Estudando agora<em>${duracao(Date.now() - new Date(a.inicio))}</em></b><small>${esc(a.curso || '')}</small></span>`;
            };
            tick(); liveTimer = setInterval(tick, 1000);
            el.live.className = 'st-live on';
        } else {
            const u = V.numeros?.ultima;
            el.live.className = 'st-live';
            el.live.innerHTML = u ? `<span class="st-dot" aria-hidden="true"></span><span><b>Última sessão de estudo</b><small>${haQuanto(u)}</small></span>` : '';
        }
    }

    // ---------- curso atual ----------
    function renderNow() {
        const c = V.curso_atual;
        if (!c) { el.now.innerHTML = `<p class="st-empty">Nenhum curso em andamento no momento.</p>`; return; }
        const total = Number(c.total_cursos || 0), feitos = Number(c.concluidos || 0), pos = Number(c.posicao || 0);
        const prev = Number(c.horas_previstas || 0), h = Number(c.horas || 0);
        const pctCurso = prev ? Math.min(100, (h / prev) * 100) : 0;
        const trilha = (V.trilhas || []).find(t => t.nome === c.certificacao);
        const segs = (trilha?.cursos || []).map((x, i) => `<i class="seg ${x.status === 'concluido' ? 'done' : (i + 1 === pos ? 'cur' : '')}" title="${esc(x.nome)}"></i>`).join('');
        const live = V.ao_vivo && V.ao_vivo.curso === c.nome;
        const link = safeUrl(c.link) || safeUrl(c.link_certificacao);
        el.now.innerHTML = `
            <div class="st-now-top">
                <span class="st-brand">${c.logo ? `<img src="${esc(logo(c.logo))}" alt="" width="22" height="22">` : ''}${esc(c.emissor || '')}</span>
                <span class="st-pill ${live ? 'live' : ''}">${live ? '<i class="fa-solid fa-circle"></i> Ao vivo' : esc(STATUS[c.status] || 'Em andamento')}</span>
            </div>
            <span class="st-label">Curso atual</span>
            <h3 class="st-course">${esc(c.nome)}</h3>
            <p class="st-of">${esc(c.certificacao || '')}${total ? ` · curso <b>${pos}</b> de ${total}` : ''}</p>
            <div class="st-prog">
                <div class="st-prog-row"><span>Neste curso</span><b>${horas(h)}${prev ? ` <em>de ~${horas(prev)}</em>` : ''}</b></div>
                <div class="st-bar"><i data-w="${pctCurso.toFixed(1)}"></i></div>
            </div>
            ${total ? `<div class="st-prog">
                <div class="st-prog-row"><span>Trilha ${esc(c.certificacao || '')}</span><b>${feitos} de ${total} cursos</b></div>
                <div class="st-segs" style="--n:${total}">${segs}</div>
            </div>` : ''}
            <div class="st-now-foot">
                ${trilha?.fim_previsto ? `<span class="st-eta"><i class="fa-regular fa-calendar-check"></i> Conclusão prevista: <b>${data(trilha.fim_previsto, false)}</b></span>` : '<span></span>'}
                ${link ? `<a class="btn st-btn" href="${esc(link)}" target="_blank" rel="noopener">Ver na Coursera <i class="fa-solid fa-arrow-up-right-from-square"></i></a>` : ''}
            </div>`;
    }

    // ---------- números ----------
    function renderStats() {
        const n = V.numeros || {};
        const tiles = [
            { ic: 'fa-regular fa-clock', v: Number(n.horas || 0), d: 1, suf: ' h', t: 'Horas estudadas', s: n.desde ? `desde ${data(n.desde)}` : '' },
            { ic: 'fa-solid fa-stopwatch', v: Number(n.sessoes || 0), t: 'Sessões cronometradas', s: `${num(n.dias)} ${Number(n.dias) === 1 ? 'dia' : 'dias'} de estudo` },
            { ic: 'fa-solid fa-graduation-cap', v: Number(n.cursos_concluidos || 0), t: 'Cursos concluídos', s: 'no plano de certificações' },
            { ic: 'fa-solid fa-award', v: Number(n.certificados || 0), t: 'Certificados', s: n.sequencia > 1 ? `sequência de ${n.sequencia} dias` : 'verificáveis' }
        ];
        el.stats.innerHTML = tiles.map(x => `<div class="st-stat">
            <i class="${x.ic}" aria-hidden="true"></i>
            <strong data-count="${x.v}" data-dec="${x.d || 0}" data-suf="${x.suf || ''}">${animou || reduce ? num(x.v, x.d || 0) + (x.suf || '') : '0' + (x.suf || '')}</strong>
            <span>${esc(x.t)}</span><small>${esc(x.s)}</small></div>`).join('');
    }

    // ---------- trilhas ----------
    function ring(pct) {
        const R = 30, C = 2 * Math.PI * R;
        return `<svg class="st-ring" viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="${R}" class="bg"/><circle cx="36" cy="36" r="${R}" class="fg" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${C.toFixed(1)}" data-off="${(C * (1 - pct / 100)).toFixed(1)}"/></svg><b class="st-ring-n">${Math.round(pct)}%</b>`;
    }
    function renderTracks() {
        const ts = V.trilhas || [];
        el.tracks.innerHTML = ts.map((t, i) => {
            const cs = t.cursos || [];
            const feitos = cs.filter(c => c.status === 'concluido').length;
            const pct = cs.length ? (feitos / cs.length) * 100 : 0;
            const link = safeUrl(t.link);
            const st = t.status || 'nao_iniciado';
            return `<article class="st-track st-${st}" data-tilt style="--d:${i}">
                <div class="st-track-head">
                    <span class="st-brand">${t.logo ? `<img src="${esc(logo(t.logo))}" alt="" width="20" height="20">` : ''}${esc(t.emissor || '')}</span>
                    <span class="st-pill sm ${st}">${st === 'concluido' ? '<i class="fa-solid fa-check"></i> ' : ''}${esc(STATUS[st] || st)}</span>
                </div>
                <div class="st-track-body">
                    <div class="st-ring-wrap">${ring(pct)}</div>
                    <div>
                        <h4>${esc(t.nome)}</h4>
                        <p>${feitos} de ${cs.length} ${cs.length === 1 ? 'curso' : 'cursos'}${Number(t.horas_previstas) ? ` · ~${horas(t.horas_previstas)}` : ''}</p>
                        ${t.fim_previsto && st !== 'concluido' ? `<p class="dim"><i class="fa-regular fa-calendar"></i> previsão ${data(t.fim_previsto, false)}</p>` : ''}
                    </div>
                </div>
                <ol class="st-steps" aria-label="Cursos da trilha">${cs.map(c => `<li class="${c.status}" title="${esc(c.nome)} · ${esc(STATUS[c.status] || '')}"><span class="sr">${esc(c.nome)}: ${esc(STATUS[c.status] || '')}</span></li>`).join('')}</ol>
                ${link ? `<a class="st-link" href="${esc(link)}" target="_blank" rel="noopener">Ver programa <i class="fa-solid fa-arrow-right"></i></a>` : ''}
            </article>`;
        }).join('');
    }

    // ---------- metas ----------
    function estadoMeta(m) {
        const total = Number(m.total || 0), rest = Number(m.restantes || 0), hs = Number(m.horas_semanais || 0);
        const pct = total > 0 ? ((total - rest) / total) * 100 : (m.itens ? (m.feitos / m.itens) * 100 : 0);
        const hoje = hojeISO();
        const base = m.data_inicio && m.data_inicio > hoje ? m.data_inicio : hoje;
        const prevista = hs > 0 ? somaDias(base, Math.ceil((rest / hs) * 7)) : null;
        let estado = 'ok', txt = 'No prazo';
        if (m.itens && m.feitos === m.itens) { estado = 'done'; txt = 'Concluída'; }
        else if (m.data_inicio && m.data_inicio > hoje) { estado = 'soon'; txt = `Começa em ${data(m.data_inicio)}`; }
        else if (m.data_alvo && prevista && prevista > m.data_alvo) { estado = 'late'; txt = 'Acelerando o ritmo'; }
        else if (m.data_alvo && prevista) { const f = diasEntre(prevista, m.data_alvo); txt = f > 0 ? `No prazo · ${f} ${f === 1 ? 'dia' : 'dias'} de folga` : 'No prazo'; }
        return { pct, prevista, estado, txt, total, rest, hs };
    }
    function renderGoals() {
        const ms = V.metas || [];
        el.goals.innerHTML = ms.map(m => {
            const k = estadoMeta(m);
            const feito = Math.max(0, k.total - k.rest);
            return `<article class="st-goal st-${k.estado}">
                <div class="st-goal-head"><i class="fa-solid fa-bullseye" aria-hidden="true"></i><h4>${esc(m.titulo)}</h4><span class="st-pill sm ${k.estado}">${esc(k.txt)}</span></div>
                <div class="st-goal-num"><strong>${Math.round(k.pct)}%</strong><span>${k.total ? `${horas(feito)} de ${horas(k.total)}` : `${m.feitos} de ${m.itens} etapas`}</span></div>
                <div class="st-bar big"><i data-w="${k.pct.toFixed(1)}"></i></div>
                <dl class="st-goal-meta">
                    ${m.data_alvo ? `<div><dt>Data alvo</dt><dd>${data(m.data_alvo)}</dd></div>` : ''}
                    ${k.hs ? `<div><dt>Ritmo</dt><dd>${num(k.hs)} h/semana</dd></div>` : ''}
                    ${k.prevista && k.estado !== 'done' ? `<div><dt>Previsão</dt><dd>${data(k.prevista)}</dd></div>` : ''}
                    <div><dt>Etapas</dt><dd>${m.feitos}/${m.itens}</dd></div>
                </dl>
                ${(m.proximos || []).length && k.estado !== 'done' ? `<div class="st-next"><span>Próximos passos</span><ul>${m.proximos.slice(0, 3).map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}
            </article>`;
        }).join('');
    }

    // ---------- certificados ----------
    let urls = new Map();
    async function assinar(paths) {
        const faltam = paths.filter(p => p && !urls.has(p));
        if (!faltam.length) return;
        const c = await cliente();
        const { data: r, error } = await c.storage.from('certificados').createSignedUrls(faltam, 3600);
        if (error) throw error;
        (r || []).forEach(x => { if (x.signedUrl) urls.set(x.path, x.signedUrl); });
    }
    function renderCerts() {
        const cs = V.certificados || [];
        el.certWrap.hidden = !cs.length;
        if (!cs.length) return;
        el.certs.innerHTML = cs.map((x, i) => {
            const pdfFile = x.arquivo_tipo === 'application/pdf';
            const cred = safeUrl(x.link_credencial);
            return `<article class="st-cert" style="--d:${i}">
                <button type="button" class="st-cert-shot" data-ver="${i}" ${x.arquivo_path ? '' : 'disabled'} aria-label="Ver certificado ${esc(x.titulo)}">
                    ${x.arquivo_path ? (pdfFile ? `<canvas data-pdf="${esc(x.arquivo_path)}"></canvas>` : `<img data-img="${esc(x.arquivo_path)}" alt="">`) : `<span class="st-cert-ph"><i class="fa-solid fa-award"></i></span>`}
                    <span class="st-cert-load" aria-hidden="true"></span>
                    <span class="st-cert-zoom" aria-hidden="true"><i class="fa-solid fa-magnifying-glass-plus"></i></span>
                </button>
                <div class="st-cert-body">
                    <span class="st-brand">${x.logo ? `<img src="${esc(logo(x.logo))}" alt="" width="18" height="18">` : ''}${esc(x.emissor || '')}</span>
                    <h4>${esc(x.titulo)}</h4>
                    <p>${esc(x.certificacao && !x.externo && x.certificacao !== x.titulo ? x.certificacao : (x.externo ? 'Curso concluído' : x.tipo))}${x.emitido_em ? ` · ${data(x.emitido_em)}` : ''}</p>
                    <div class="st-cert-acts">
                        ${x.arquivo_path ? `<button type="button" class="dash-btn" data-ver="${i}"><i class="fa-solid fa-eye"></i> Ver</button>` : ''}
                        ${cred ? `<a class="dash-btn primary" href="${esc(cred)}" target="_blank" rel="noopener"><i class="fa-solid fa-shield-halved"></i> Verificar</a>` : ''}
                    </div>
                </div>
            </article>`;
        }).join('');
        carregarPrevias();
        carrossel();
    }
    async function carregarPrevias() {
        const cs = V.certificados || [];
        try { await assinar(cs.map(x => x.arquivo_path)); } catch { return; }
        el.certs.querySelectorAll('img[data-img]').forEach(img => {
            const u = urls.get(img.dataset.img);
            if (u) { img.onload = () => img.closest('.st-cert-shot').classList.add('ok'); img.src = u; }
        });
        const canvases = [...el.certs.querySelectorAll('canvas[data-pdf]')];
        if (!canvases.length) return;
        let lib; try { lib = await pdf(); } catch { return; }
        for (const cv of canvases) {
            const u = urls.get(cv.dataset.pdf);
            if (!u) continue;
            try {
                const doc = await lib.getDocument(u).promise;
                const page = await doc.getPage(1);
                const v1 = page.getViewport({ scale: 1 });
                const w = cv.parentElement.clientWidth || 360;
                const scale = (w * Math.min(2, window.devicePixelRatio || 1)) / v1.width;
                const vp = page.getViewport({ scale });
                cv.width = vp.width; cv.height = vp.height;
                await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
                cv.closest('.st-cert-shot').classList.add('ok');
            } catch { /* fica o fundo com o ícone */ }
        }
    }

    // carrossel: anda sozinho, pausa com mouse/foco/toque, setas e arrastar
    let autoTimer = null, paused = false;
    function carrossel() {
        const vp = el.certVp;
        const passo = () => { const c = el.certs.querySelector('.st-cert'); return c ? c.getBoundingClientRect().width + 22 : 300; };
        const ir = (dir) => {
            const max = vp.scrollWidth - vp.clientWidth;
            if (max <= 4) return;
            let alvo = vp.scrollLeft + dir * passo();
            if (dir > 0 && vp.scrollLeft >= max - 4) alvo = 0;
            if (dir < 0 && vp.scrollLeft <= 4) alvo = max;
            vp.scrollTo({ left: alvo, behavior: reduce ? 'auto' : 'smooth' });
        };
        const atualizaSetas = () => {
            const max = vp.scrollWidth - vp.clientWidth;
            const sobra = max > 4;
            el.prev.hidden = el.next.hidden = !sobra;
            vp.classList.toggle('st-fit', !sobra);
        };
        el.prev.onclick = () => { ir(-1); reinicia(); };
        el.next.onclick = () => { ir(1); reinicia(); };
        const pausar = (v) => { paused = v; vp.classList.toggle('is-paused', v); };
        vp.onmouseenter = () => pausar(true); vp.onmouseleave = () => pausar(false);
        vp.onfocusin = () => pausar(true); vp.onfocusout = () => pausar(false);
        vp.ontouchstart = () => { pausar(true); reinicia(); };
        vp.onkeydown = (e) => { if (e.key === 'ArrowRight') { ir(1); e.preventDefault(); } if (e.key === 'ArrowLeft') { ir(-1); e.preventDefault(); } };
        function reinicia() {
            clearInterval(autoTimer);
            if (reduce) return;
            autoTimer = setInterval(() => { if (!paused && visivel && !document.hidden) ir(1); }, 4200);
        }
        atualizaSetas();
        window.addEventListener('resize', atualizaSetas);
        reinicia();
    }

    // visualizador: todas as páginas do PDF (ou a imagem) em tela cheia
    let lastFocus = null;
    async function ver(i) {
        const x = (V.certificados || [])[i];
        if (!x?.arquivo_path) return;
        lastFocus = document.activeElement;
        const box = el.viewer;
        box.querySelector('[data-title]').textContent = x.titulo;
        const sub = [x.emissor, x.emitido_em ? data(x.emitido_em) : ''].filter(Boolean).join(' · ');
        box.querySelector('[data-sub]').textContent = sub;
        const pages = box.querySelector('[data-pages]');
        pages.innerHTML = '<div class="st-viewer-wait"><span class="st-cert-load"></span></div>';
        const cred = safeUrl(x.link_credencial);
        const credA = box.querySelector('[data-cred]');
        credA.hidden = !cred; if (cred) credA.href = cred;
        box.hidden = false;
        requestAnimationFrame(() => box.classList.add('open'));
        document.body.classList.add('lb-lock');
        box.querySelector('[data-close]').focus();
        try {
            await assinar([x.arquivo_path]);
            const u = urls.get(x.arquivo_path);
            const open = box.querySelector('[data-open]'); open.href = u;
            if (x.arquivo_tipo !== 'application/pdf') { pages.innerHTML = `<img src="${esc(u)}" alt="Certificado ${esc(x.titulo)}">`; return; }
            const lib = await pdf();
            const doc = await lib.getDocument(u).promise;
            pages.innerHTML = '';
            const w = Math.min(1000, pages.clientWidth || window.innerWidth - 40);
            for (let p = 1; p <= doc.numPages; p++) {
                const page = await doc.getPage(p);
                const v1 = page.getViewport({ scale: 1 });
                const vp = page.getViewport({ scale: (w * Math.min(2, window.devicePixelRatio || 1)) / v1.width });
                const cv = document.createElement('canvas');
                cv.width = vp.width; cv.height = vp.height;
                cv.setAttribute('aria-label', `Página ${p} de ${doc.numPages}`);
                pages.appendChild(cv);
                await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
            }
        } catch {
            pages.innerHTML = '<p class="st-empty">Não foi possível abrir o certificado agora.</p>';
        }
    }
    function fechar() {
        const box = el.viewer;
        box.classList.remove('open');
        document.body.classList.remove('lb-lock');
        setTimeout(() => { box.hidden = true; box.querySelector('[data-pages]').innerHTML = ''; }, 280);
        if (lastFocus) lastFocus.focus();
    }
    el.viewer.addEventListener('click', (e) => { if (e.target === el.viewer || e.target.closest('[data-close]')) fechar(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !el.viewer.hidden) fechar(); });
    el.certs.addEventListener('click', (e) => { const b = e.target.closest('[data-ver]'); if (b) ver(Number(b.dataset.ver)); });

    // ---------- animações de entrada (barras, anéis e contadores) ----------
    function animar() {
        const run = () => {
            sec.querySelectorAll('.st-bar i[data-w]').forEach(b => { b.style.width = b.dataset.w + '%'; });
            sec.querySelectorAll('.st-ring .fg[data-off]').forEach(c => { c.style.strokeDashoffset = c.dataset.off; });
            sec.querySelectorAll('[data-count]').forEach(n => {
                const alvo = Number(n.dataset.count), dec = Number(n.dataset.dec), suf = n.dataset.suf;
                if (reduce) { n.textContent = num(alvo, dec) + suf; return; }
                n._feito = true;
                const t0 = performance.now(), dur = 1200;
                const step = (t) => { const k = Math.min(1, (t - t0) / dur); const e = 1 - Math.pow(1 - k, 3); n.textContent = num(alvo * e, dec) + suf; if (k < 1) requestAnimationFrame(step); };
                requestAnimationFrame(step);
            });
            sec.classList.add('st-in');
            animou = true;
        };
        if (!('IntersectionObserver' in window)) return run();
        const io = new IntersectionObserver((es) => { if (es.some(e => e.isIntersecting)) { io.disconnect(); run(); } }, { threshold: 0.15 });
        io.observe(el.now);
    }

    // ---------- carregar ----------
    let visivel = false, carregado = false;
    async function carregar(primeira) {
        try {
            const c = await cliente();
            const { data: v, error } = await c.rpc('vitrine_estudos');
            if (error || !v) throw error || new Error('vazio');
            V = v;
            sec.classList.remove('st-loading', 'st-error');
            renderLive(); renderNow(); renderStats(); renderTracks(); renderGoals();
            if (primeira) renderCerts();
            el.stamp.textContent = `Atualizado ${haQuanto(V.gerado_em)} · direto do meu painel de estudos`;
            if (primeira) animar(); else sec.querySelectorAll('.st-bar i[data-w]').forEach(b => { b.style.width = b.dataset.w + '%'; }), sec.querySelectorAll('.st-ring .fg[data-off]').forEach(c => { c.style.strokeDashoffset = c.dataset.off; });
            carregado = true;
        } catch {
            if (!carregado) { sec.classList.remove('st-loading'); sec.classList.add('st-error'); }
        }
    }
    const ioLoad = new IntersectionObserver((es) => {
        visivel = es.some(e => e.isIntersecting);
        if (visivel && !carregado && !sec._pedindo) { sec._pedindo = true; carregar(true); }
    }, { rootMargin: '900px 0px' });
    ioLoad.observe(sec);
    setInterval(() => { if (carregado && !document.hidden) carregar(false); }, ATUALIZA_MS);
    setInterval(() => { if (V) el.stamp.textContent = `Atualizado ${haQuanto(V.gerado_em)} · direto do meu painel de estudos`; }, 30000);
})();
