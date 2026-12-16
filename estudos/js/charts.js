// ==========================================
// CHARTS: linha (real x previsto) e barras, em SVG puro
// Roxo = real (dado). Cinza tracejado = previsto (referência).
// Tooltip com crosshair; mesma leitura por teclado (setas).
// ==========================================
const Charts = (() => {
    const NS = 'http://www.w3.org/2000/svg';
    const C = { real: '#A855F7', plan: '#8B8B98', grid: 'rgba(255,255,255,.07)', axis: 'rgba(255,255,255,.18)', text: '#8B8B98', surface: '#0c0c11' };

    const niceMax = (v) => {
        if (!(v > 0)) return 4;
        const p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p;
        return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
    };
    const el = (tag, attrs = {}, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
    const fmt = (v) => v == null ? '—' : UI.fmtH(v);

    // tooltip (texto via textContent: rótulos nunca viram HTML)
    function tip(box) {
        const t = document.createElement('div');
        t.className = 'ch-tip'; t.hidden = true;
        box.appendChild(t);
        return {
            show(x, y, titulo, linhas) {
                t.replaceChildren();
                const h = document.createElement('div'); h.className = 'ch-tip-h'; h.textContent = titulo; t.appendChild(h);
                linhas.forEach(l => {
                    const r = document.createElement('div'); r.className = 'ch-tip-r';
                    const k = document.createElement('i'); k.style.borderColor = l.cor; if (l.tracejado) k.className = 'dash';
                    const b = document.createElement('b'); b.textContent = fmt(l.valor);
                    const s = document.createElement('span'); s.textContent = l.nome;
                    r.append(k, b, s); t.appendChild(r);
                });
                t.hidden = false;
                const w = box.clientWidth, tw = t.offsetWidth;
                t.style.left = Math.max(4, Math.min(w - tw - 4, x - tw / 2)) + 'px';
                t.style.top = Math.max(0, y - t.offsetHeight - 14) + 'px';
            },
            hide() { t.hidden = true; }
        };
    }

    function base(box, labels, max, { pad = { t: 16, r: 16, b: 30, l: 44 }, h = 260 } = {}) {
        box.replaceChildren();
        box.classList.add('ch');
        const W = Math.max(280, box.clientWidth), H = h;
        const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img' }, box);
        const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
        const y = (v) => pad.t + ih - (v / max) * ih;
        // grade recessiva + eixo Y
        for (let i = 0; i <= 4; i++) {
            const v = (max / 4) * i, yy = y(v);
            el('line', { x1: pad.l, x2: W - pad.r, y1: yy, y2: yy, stroke: i ? C.grid : C.axis, 'stroke-width': 1 }, svg);
            const t = el('text', { x: pad.l - 8, y: yy + 3.5, 'text-anchor': 'end', class: 'ch-ax' }, svg);
            t.textContent = Number.isInteger(v) ? `${v}h` : `${v.toFixed(1).replace('.', ',')}h`;
        }
        // rótulos X sem colidir
        const n = labels.length, step = Math.ceil(n / Math.max(1, Math.floor(iw / 58)));
        return { svg, W, H, pad, iw, ih, y, step, n };
    }

    function legenda(box, itens) {
        const lg = document.createElement('div');
        lg.className = 'ch-leg';
        itens.forEach(i => {
            const s = document.createElement('span');
            const k = document.createElement('i'); k.className = i.tipo; k.style.setProperty('--c', i.cor);
            s.append(k, document.createTextNode(i.nome));
            lg.appendChild(s);
        });
        box.appendChild(lg);
    }

    // ---------- linhas: real (com área e pontos) x previsto (tracejado) ----------
    function linhas(box, { labels, titulos, real, plano, hoje }) {
        const max = niceMax(Math.max(...real.filter(v => v != null), ...plano, 0) * 1.1);
        const g = base(box, labels, max);
        const { svg, pad, iw, y, step, n } = g;
        const x = (i) => pad.l + (n === 1 ? iw / 2 : (i / (n - 1)) * iw);
        labels.forEach((l, i) => { if (i % step === 0 || (i === n - 1 && (n - 1) % step >= step * 0.6)) { const t = el('text', { x: x(i), y: g.H - 10, 'text-anchor': 'middle', class: 'ch-ax' }, svg); t.textContent = l; } });
        if (hoje != null && hoje >= 0 && hoje < n) {
            el('line', { x1: x(hoje), x2: x(hoje), y1: pad.t, y2: pad.t + g.ih, stroke: 'rgba(196,161,255,.25)', 'stroke-dasharray': '2 4' }, svg);
            const t = el('text', { x: x(hoje) + 5, y: pad.t + 10, class: 'ch-ax hoje' }, svg); t.textContent = 'hoje';
        }
        const path = (vals) => vals.map((v, i) => v == null ? null : [x(i), y(v)]).filter(Boolean);
        const pp = path(plano);
        el('polyline', { points: pp.map(p => p.join(',')).join(' '), fill: 'none', stroke: C.plan, 'stroke-width': 2, 'stroke-dasharray': '5 5', 'stroke-linejoin': 'round' }, svg);
        const rp = path(real);
        if (rp.length) {
            const defs = el('defs', {}, svg), lg = el('linearGradient', { id: 'chA', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
            el('stop', { offset: 0, 'stop-color': C.real, 'stop-opacity': .28 }, lg); el('stop', { offset: 1, 'stop-color': C.real, 'stop-opacity': 0 }, lg);
            el('polygon', { points: `${rp[0][0]},${y(0)} ${rp.map(p => p.join(',')).join(' ')} ${rp[rp.length - 1][0]},${y(0)}`, fill: 'url(#chA)' }, svg);
            el('polyline', { points: rp.map(p => p.join(',')).join(' '), fill: 'none', stroke: C.real, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg);
            real.forEach((v, i) => { if (v != null) el('circle', { cx: x(i), cy: y(v), r: 4, fill: C.real, stroke: C.surface, 'stroke-width': 2 }, svg); });
        }
        // crosshair + foco
        const cross = el('line', { y1: pad.t, y2: pad.t + g.ih, stroke: 'rgba(255,255,255,.3)', 'stroke-width': 1, visibility: 'hidden' }, svg);
        const dot = el('circle', { r: 6, fill: C.real, stroke: '#fff', 'stroke-width': 2, visibility: 'hidden' }, svg);
        const hit = el('rect', { x: pad.l - 10, y: 0, width: iw + 20, height: g.H, fill: 'transparent', tabindex: 0, 'aria-label': 'Gráfico semanal: use as setas para ler cada semana' }, svg);
        const tp = tip(box);
        let atual = -1;
        const show = (i) => {
            atual = i;
            cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible');
            if (real[i] != null) { dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(real[i])); dot.setAttribute('visibility', 'visible'); } else dot.setAttribute('visibility', 'hidden');
            const sx = x(i) * (box.clientWidth / g.W);
            tp.show(sx, y(Math.max(real[i] || 0, plano[i] || 0)), titulos[i], [{ nome: 'real', valor: real[i], cor: C.real }, { nome: 'previsto', valor: plano[i], cor: C.plan, tracejado: true }]);
        };
        const hide = () => { cross.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); tp.hide(); atual = -1; };
        hit.addEventListener('pointermove', (e) => {
            const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) * (g.W / r.width);
            show(Math.max(0, Math.min(n - 1, Math.round(((px - pad.l) / iw) * (n - 1)))));
        });
        hit.addEventListener('pointerleave', hide);
        hit.addEventListener('blur', hide);
        hit.addEventListener('focus', () => show(hoje != null && hoje >= 0 && hoje < n ? hoje : 0));
        hit.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); show(Math.max(0, Math.min(n - 1, (atual < 0 ? 0 : atual) + (e.key === 'ArrowRight' ? 1 : -1)))); }
        });
        legenda(box, [{ nome: 'Horas reais', cor: C.real, tipo: 'ln' }, { nome: 'Horas previstas', cor: C.plan, tipo: 'ln dash' }]);
    }

    // ---------- barras: horas reais por mês (previsto como contorno) ----------
    function barras(box, { labels, titulos, real, plano }) {
        const max = niceMax(Math.max(...real, ...plano, 0) * 1.1);
        const g = base(box, labels, max);
        const { svg, pad, iw, y, n } = g;
        const slot = iw / n, bw = Math.min(30, (slot * 0.7 - 2) / 2), y0 = y(0), gap = 2;
        const tp = tip(box);
        const bar = (cx, v, attrs) => {
            const top = y(v), h = y0 - top;
            if (h <= 0) return null;
            const r = Math.min(4, h, bw / 2);
            // topo arredondado (4px), base reta no zero
            const d = `M${cx - bw / 2},${y0} V${top + r} Q${cx - bw / 2},${top} ${cx - bw / 2 + r},${top} H${cx + bw / 2 - r} Q${cx + bw / 2},${top} ${cx + bw / 2},${top + r} V${y0} Z`;
            return el('path', { d, ...attrs }, svg);
        };
        labels.forEach((l, i) => {
            const cx = pad.l + slot * i + slot / 2;
            const xr = cx - bw / 2 - gap / 2, xp = cx + bw / 2 + gap / 2;
            bar(xp, plano[i], { fill: 'rgba(139,139,152,.08)', stroke: C.plan, 'stroke-width': 1.2, 'stroke-dasharray': '3 3' });
            const b = bar(xr, real[i], { fill: C.real, class: 'ch-bar' });
            if (real[i] > 0 && slot >= 64) { const t = el('text', { x: xr, y: y(real[i]) - 6, 'text-anchor': 'middle', class: 'ch-val' }, svg); t.textContent = UI.fmtH(real[i]); }
            const t = el('text', { x: cx, y: g.H - 10, 'text-anchor': 'middle', class: 'ch-ax' }, svg); t.textContent = l;
            const hit = el('rect', { x: cx - slot / 2, y: pad.t, width: slot, height: g.ih + 8, fill: 'transparent', tabindex: 0, 'aria-label': `${titulos[i]}: ${UI.fmtH(real[i])} reais de ${UI.fmtH(plano[i])} previstas` }, svg);
            const on = () => { if (b) b.classList.add('on'); tp.show(cx * (box.clientWidth / g.W), y(Math.max(real[i], plano[i])), titulos[i], [{ nome: 'real', valor: real[i], cor: C.real }, { nome: 'previsto', valor: plano[i], cor: C.plan, tracejado: true }]); };
            const off = () => { if (b) b.classList.remove('on'); tp.hide(); };
            hit.addEventListener('pointerenter', on); hit.addEventListener('pointerleave', off);
            hit.addEventListener('focus', on); hit.addEventListener('blur', off);
        });
        legenda(box, [{ nome: 'Horas reais', cor: C.real, tipo: 'sq' }, { nome: 'Horas previstas', cor: C.plan, tipo: 'sq dash' }]);
    }

    return { linhas, barras };
})();
