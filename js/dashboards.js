// ==========================================
// DASHBOARDS: carrossel que anda sozinho para o lado e para ao passar o mouse
//
// COMO ADICIONAR UM DASHBOARD: copie um bloco da lista e preencha.
//   img      -> print do painel (ex.: 'img/dashboards/vendas.jpg'). Vazio = prévia desenhada automaticamente.
//   powerbi  -> link "Publicar na Web" do Power BI (app.powerbi.com/view?r=...). Abre dentro do site.
//   repo     -> link do projeto no GitHub (opcional).
// ==========================================
const DASHBOARDS = [
    {
        title: 'DataMind · Internações do SUS',
        desc: 'Painel de pressão hospitalar com 4,5 milhões de internações reais. ETL mensal na Oracle Cloud.',
        tools: ['Python', 'Oracle 23ai', 'FastAPI'],
        badge: 'Challenge FIAP × Oracle',
        img: '',
        powerbi: '',
        repo: 'https://github.com/mateus-henriquee/ORACLExDATASUS_challenge-FIAP-2026'
    },
    {
        title: 'Dashboard Inteligente de Chamados',
        desc: 'Indicadores de chamados dos setores da FIAP para priorizar o atendimento. 1º lugar no Hackathon.',
        tools: ['Power BI', 'TypeScript'],
        badge: '1º lugar · Hackathon 2026',
        img: '',
        powerbi: '',
        repo: 'https://github.com/Fiap-Hackops/Projeto-Hackops-fiap-2026'
    },
    {
        title: 'BlueMind · Bem-estar emocional',
        desc: 'Métricas de engajamento e evolução emocional dos usuários da startup. 2º lugar entre todas as salas.',
        tools: ['Power BI', 'JavaScript'],
        badge: '2º lugar · Startups FIAP',
        img: '',
        powerbi: '',
        repo: 'https://github.com/Guilherme-Rigobello/bluemind'
    }
];

(() => {
    const viewport = document.getElementById('dash-viewport');
    const track = document.getElementById('dash-track');
    if (!viewport || !track || !DASHBOARDS.length) return;

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    // ---------- prévia desenhada (quando ainda não há print) ----------
    function rnd(seed) { let x = seed * 9301 + 49297; return () => ((x = (x * 9301 + 49297) % 233280) / 233280); }
    function mockSvg(i) {
        const r = rnd(i + 3);
        const bars = Array.from({ length: 7 }, () => 20 + r() * 60);
        const line = Array.from({ length: 9 }, () => 18 + r() * 44);
        const pct = 0.45 + r() * 0.4;
        const C = 2 * Math.PI * 26;
        const lp = line.map((v, k) => `${180 + k * 16},${150 - v}`).join(' ');
        return `<svg viewBox="0 0 320 200" class="dash-mock" aria-hidden="true">
            <rect width="320" height="200" fill="#0b0a12"/>
            <rect x="0" y="0" width="320" height="22" fill="#12101c"/><circle cx="12" cy="11" r="3" fill="#a855f7"/><rect x="22" y="8" width="60" height="6" rx="3" fill="#2a2440"/>
            ${[0, 1, 2].map(k => `<rect x="${12 + k * 100}" y="32" width="92" height="34" rx="6" fill="#141120" stroke="#2a2440"/><rect x="${20 + k * 100}" y="40" width="30" height="5" rx="2" fill="#3a3358"/><rect x="${20 + k * 100}" y="50" width="${36 + r() * 30}" height="9" rx="3" fill="${k === 0 ? '#c4a1ff' : '#e9e6f5'}"/>`).join('')}
            <rect x="12" y="76" width="156" height="112" rx="6" fill="#141120" stroke="#2a2440"/>
            ${bars.map((h, k) => `<rect x="${24 + k * 20}" y="${178 - h}" width="12" height="${h}" rx="2" fill="${k === 4 ? '#c4a1ff' : '#a855f7'}" opacity="${k === 4 ? 1 : 0.55}"/>`).join('')}
            <rect x="176" y="76" width="132" height="112" rx="6" fill="#141120" stroke="#2a2440"/>
            <polyline points="${lp}" fill="none" stroke="#c4a1ff" stroke-width="2" stroke-linejoin="round"/>
            <polygon points="180,180 ${lp} 308,180" fill="#a855f7" opacity=".14"/>
            <circle cx="276" cy="106" r="26" fill="none" stroke="#2a2440" stroke-width="7" transform="translate(-20 0)"/>
            <circle cx="276" cy="106" r="26" fill="none" stroke="#3fb950" stroke-width="7" stroke-dasharray="${(C * pct).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 256 106) translate(-20 0)" opacity=".9"/>
        </svg>`;
    }

    function card(d, i, clone) {
        const hidden = clone ? ' aria-hidden="true" inert' : '';
        const preview = d.img
            ? `<img src="${esc(d.img)}" alt="${esc(d.title)}" loading="lazy">`
            : mockSvg(i) + '<span class="dash-soon">prévia ilustrativa</span>';
        const view = d.powerbi
            ? `<button type="button" class="dash-btn primary" data-embed="${i}"><i class="fa-solid fa-expand"></i> Visualizar</button>`
            : (d.img ? `<button type="button" class="dash-btn primary" data-zoom="${i}"><i class="fa-solid fa-expand"></i> Ampliar</button>` : '');
        const repo = d.repo ? `<a class="dash-btn" href="${esc(d.repo)}" target="_blank" rel="noopener"><i class="fa-brands fa-github"></i> Projeto</a>` : '';
        return `<article class="dash-card"${hidden}>
            <div class="dash-shot">${preview}${d.badge ? `<span class="dash-badge">${esc(d.badge)}</span>` : ''}</div>
            <div class="dash-body">
                <div class="dash-tools">${d.tools.map(t => `<span>${esc(t)}</span>`).join('')}</div>
                <h3>${esc(d.title)}</h3>
                <p>${esc(d.desc)}</p>
                <div class="dash-actions">${view}${repo}</div>
            </div>
        </article>`;
    }

    // um "conjunto" de cards; repetido até cobrir a tela duas vezes (loop sem emenda)
    const set = (clone) => DASHBOARDS.map((d, i) => card(d, i, clone)).join('');
    let setW = 0;
    function build() {
        track.innerHTML = set(false);
        const oneSet = track.scrollWidth;
        const reps = Math.max(2, Math.ceil((viewport.clientWidth * 2) / Math.max(1, oneSet)) + 1);
        track.innerHTML = set(false) + Array.from({ length: reps - 1 }, () => set(true)).join('');
        const cards = track.children;
        const n = DASHBOARDS.length;
        setW = cards[n] ? cards[n].offsetLeft - cards[0].offsetLeft : 0;
    }
    build();

    // ---------- movimento ----------
    const SPEED = 42;                  // px por segundo
    let pos = 0, paused = false, visible = true, last = 0, tween = null, programmatic = false;
    const hover = { mouse: false, focus: false, touch: false, modal: false };
    const isPaused = () => hover.mouse || hover.focus || hover.touch || hover.modal || !visible || document.hidden;

    function wrap() {
        if (!setW) return;
        if (pos >= setW) pos -= setW;
        if (pos < 0) pos += setW;
    }
    function apply() { programmatic = true; viewport.scrollLeft = pos; }

    function frame(now) {
        const dt = Math.min(64, last ? now - last : 16); last = now;
        if (tween) {
            const k = Math.min(1, (now - tween.t0) / 450);
            const e = 1 - Math.pow(1 - k, 3);
            pos = tween.from + (tween.to - tween.from) * e;
            if (k >= 1) { pos = tween.to; tween = null; }
            wrap(); apply();
        } else if (!reduce && !isPaused()) {
            pos += (SPEED * dt) / 1000;
            wrap(); apply();
        }
        paused = isPaused();
        viewport.classList.toggle('is-paused', paused && !reduce);
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);

    // arrastar no celular / rolar com trackpad: segue a posição do usuário
    viewport.addEventListener('scroll', () => {
        if (programmatic) { programmatic = false; return; }
        pos = viewport.scrollLeft;
        if (setW && pos >= setW * 1.5) { pos -= setW; apply(); }
    }, { passive: true });

    viewport.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') hover.mouse = true; });
    viewport.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hover.mouse = false; });
    viewport.addEventListener('touchstart', () => { hover.touch = true; }, { passive: true });
    viewport.addEventListener('touchend', () => { setTimeout(() => { hover.touch = false; }, 2500); }, { passive: true });
    viewport.addEventListener('focusin', () => { hover.focus = true; });
    viewport.addEventListener('focusout', () => { hover.focus = false; });

    if ('IntersectionObserver' in window) {
        new IntersectionObserver((en) => { visible = en[0].isIntersecting; }, { threshold: 0.05 }).observe(viewport);
    }

    // setas: anda um card
    const step = () => {
        const c = track.querySelector('.dash-card');
        const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
        return c ? c.offsetWidth + gap : 320;
    };
    const go = (dir) => {
        pos = viewport.scrollLeft;
        if (dir < 0 && pos < step()) { pos += setW; apply(); }
        tween = { from: pos, to: pos + dir * step(), t0: performance.now() };
    };
    const prev = document.getElementById('dash-prev');
    const next = document.getElementById('dash-next');
    if (prev) prev.addEventListener('click', () => go(-1));
    if (next) next.addEventListener('click', () => go(1));
    viewport.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
    });

    let rt = 0;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { build(); wrap(); apply(); }, 200); });

    // ---------- visualizar: Power BI dentro do site / print ampliado ----------
    const modal = document.getElementById('dash-modal');
    const frameEl = document.getElementById('dash-modal-frame');
    const titleEl = document.getElementById('dash-modal-title');
    const openEl = document.getElementById('dash-modal-open');
    const closeEl = document.getElementById('dash-modal-close');
    function openEmbed(d) {
        if (!modal) { window.open(d.powerbi, '_blank', 'noopener'); return; }
        titleEl.textContent = d.title;
        openEl.href = d.powerbi;
        frameEl.src = d.powerbi;
        modal.hidden = false;
        hover.modal = true;
        document.body.style.overflow = 'hidden';
        closeEl.focus();
    }
    function closeEmbed() {
        if (!modal || modal.hidden) return;
        modal.hidden = true;
        frameEl.src = 'about:blank';
        hover.modal = false;
        document.body.style.overflow = '';
    }
    if (modal) {
        closeEl.addEventListener('click', closeEmbed);
        modal.addEventListener('click', (e) => { if (e.target === modal) closeEmbed(); });
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeEmbed(); });
    }
    track.addEventListener('click', (e) => {
        const em = e.target.closest('[data-embed]');
        if (em) { openEmbed(DASHBOARDS[Number(em.dataset.embed)]); return; }
        const zm = e.target.closest('[data-zoom]');
        if (zm) {
            const d = DASHBOARDS[Number(zm.dataset.zoom)];
            if (typeof Lightbox !== 'undefined') { hover.modal = true; Lightbox.open(d.img, d.title, d.title); }
            else window.open(d.img, '_blank', 'noopener');
        }
    });
    document.addEventListener('lightbox:close', () => { hover.modal = false; });
})();
