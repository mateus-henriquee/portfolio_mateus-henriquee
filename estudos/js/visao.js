// ==========================================
// VISÃO GERAL: indicadores, gráficos, previsão e ranking
// Filtros (certificação e período) valem para tudo na tela.
// ==========================================
const Visao = (() => {
    const S = Store.s;
    const { fmtH, fmtData, hojeISO, diasEntre } = UI;
    const st = { cert: '', per: 'tudo', de: '', ate: '' };
    const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
    const num = (n, d = 1) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: d });

    // ---------- datas (sempre no fuso local) ----------
    const pad = UI.pad;
    const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const dia = (s) => new Date(s + 'T12:00:00');
    const somaDias = (s, n) => { const d = dia(s); d.setDate(d.getDate() + n); return iso(d); };
    const segunda = (s) => { const d = dia(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return iso(d); };
    const diaLocal = (ts) => iso(new Date(ts));

    // ---------- recorte pelos filtros ----------
    function recorte() {
        const hoje = hojeISO();
        const certs = S.certs.filter(c => !c.externo && (!st.cert || c.id === st.cert));
        const ids = new Set(certs.map(c => c.id));
        const cursos = S.cursos.filter(c => ids.has(c.certificacao_id));
        const cids = new Set(cursos.map(c => c.id));
        const inicioPlano = certs.map(c => c.inicio_previsto).filter(Boolean).sort()[0] || hoje;
        const fimPlano = certs.map(c => c.fim_previsto).filter(Boolean).sort().pop() || hoje;
        let de = null, ate = null;
        if (st.per === '7') de = somaDias(hoje, -6);
        else if (st.per === '30') de = somaDias(hoje, -29);
        else if (st.per === '90') de = somaDias(hoje, -89);
        else if (st.per === 'mes') de = hoje.slice(0, 8) + '01';
        else if (st.per === 'custom') { de = st.de || null; ate = st.ate || null; }
        const dentro = (d) => (!de || d >= de) && (!ate || d <= ate);
        const todas = S.sessoes.filter(s => cids.has(s.curso_id));
        const sessoes = todas.filter(s => dentro(diaLocal(s.inicio)));
        return { hoje, certs, cursos, cids, inicioPlano, fimPlano, de, ate, dentro, todas, sessoes };
    }

    // horas previstas por dia: cada certificação espalha suas horas pelos seus dias previstos
    function previstoDia(certs) {
        const porCert = certs.filter(c => c.inicio_previsto && c.fim_previsto).map(c => ({ ini: c.inicio_previsto, fim: c.fim_previsto, h: Store.previstoCert(c.id) / diasEntre(c.inicio_previsto, c.fim_previsto) }));
        return (d) => porCert.reduce((t, c) => t + (d >= c.ini && d <= c.fim ? c.h : 0), 0);
    }

    function calcular() {
        const R = recorte();
        const { hoje, sessoes, todas, cursos } = R;
        const h = (lista) => UI.horas(lista.reduce((t, s) => t + Store.durMs(s), 0));
        const horas = h(sessoes);

        // dias corridos: do início (período ou plano, ou 1ª sessão se for antes) até hoje (ou o fim do período)
        const primeira = sessoes.map(s => diaLocal(s.inicio)).sort()[0];
        let inicio = R.de || [R.inicioPlano, primeira].filter(Boolean).sort()[0];
        const fimJanela = R.ate && R.ate < hoje ? R.ate : hoje;
        const corridos = inicio <= fimJanela ? diasEntre(inicio, fimJanela) : 0;
        const diasEstudo = new Set(sessoes.map(s => diaLocal(s.inicio))).size;
        const mediaDia = corridos ? horas / corridos : 0;
        const mediaEstudado = diasEstudo ? horas / diasEstudo : 0;

        // sequência: dias seguidos com sessão até hoje (se hoje ainda não teve, conta até ontem)
        const diasSet = new Set(todas.map(s => diaLocal(s.inicio)));
        let seq = 0, d = diasSet.has(hoje) ? hoje : somaDias(hoje, -1);
        while (diasSet.has(d)) { seq++; d = somaDias(d, -1); }
        let melhor = 0, run = 0, ant = null;
        [...diasSet].sort().forEach(x => { run = ant && somaDias(ant, 1) === x ? run + 1 : 1; melhor = Math.max(melhor, run); ant = x; });

        const concl = cursos.filter(c => c.status === 'concluido' && (!c.fim || R.dentro(c.fim)));
        const projetos = S.projetos.filter(p => p.curso_id && R.cids.has(p.curso_id) && R.dentro(diaLocal(p.criado_em)));

        // ---------- semanas: real x previsto ----------
        const pd = previstoDia(R.certs);
        const ini = segunda(R.de || [R.inicioPlano, primeira].filter(Boolean).sort()[0]);
        const fimSem = segunda(R.ate || (R.de ? hoje : [R.fimPlano, hoje].sort().pop()));
        const semanas = [];
        for (let w = ini; w <= fimSem; w = somaDias(w, 7)) semanas.push(w);
        const realSem = new Map(semanas.map(w => [w, 0]));
        sessoes.forEach(s => { const w = segunda(diaLocal(s.inicio)); if (realSem.has(w)) realSem.set(w, realSem.get(w) + UI.horas(Store.durMs(s))); });
        const semHoje = semanas.indexOf(segunda(hoje));
        const sem = {
            labels: semanas.map(w => `${w.slice(8)}/${w.slice(5, 7)}`),
            titulos: semanas.map(w => `Semana de ${fmtData(w)} a ${fmtData(somaDias(w, 6))}`),
            real: semanas.map(w => w <= hoje ? realSem.get(w) : null),
            plano: semanas.map(w => { let t = 0; for (let k = 0; k < 7; k++) { const x = somaDias(w, k); if (R.dentro(x)) t += pd(x); } return t; }),
            hoje: semHoje
        };

        // ---------- meses ----------
        const m0 = (R.de || ini).slice(0, 7), m1 = (R.ate || (R.de ? hoje : somaDias(fimSem, 6))).slice(0, 7), meses = [];
        for (let m = m0; m <= m1; m = (() => { const [a, b] = m.split('-').map(Number); return b === 12 ? `${a + 1}-01` : `${a}-${pad(b + 1)}`; })()) meses.push(m);
        const realMes = new Map(meses.map(m => [m, 0]));
        sessoes.forEach(s => { const m = diaLocal(s.inicio).slice(0, 7); if (realMes.has(m)) realMes.set(m, realMes.get(m) + UI.horas(Store.durMs(s))); });
        const mes = {
            labels: meses.map(m => `${MES[+m.slice(5) - 1]}${new Set(meses.map(x => x.slice(0, 4))).size > 1 ? '/' + m.slice(2, 4) : ''}`),
            titulos: meses.map(m => `${MES[+m.slice(5) - 1]} de ${m.slice(0, 4)}`),
            real: meses.map(m => realMes.get(m)),
            plano: meses.map(m => { let t = 0; for (let x = m + '-01'; x.slice(0, 7) === m; x = somaDias(x, 1)) if (R.dentro(x)) t += pd(x); return t; })
        };

        // ---------- previsão no ritmo atual (sempre desde o início do plano, sem o filtro de período) ----------
        const horasPlano = h(todas);
        const primeiraGeral = todas.map(s => diaLocal(s.inicio)).sort()[0];
        const iniPlano = [R.inicioPlano, primeiraGeral].filter(Boolean).sort()[0];
        const corridosPlano = iniPlano <= hoje ? diasEntre(iniPlano, hoje) : 0;
        const ritmo = corridosPlano ? horasPlano / corridosPlano : 0;           // h por dia corrido
        const previsto = cursos.reduce((t, c) => t + Number(c.horas_previstas || 0), 0);
        const restantes = cursos.reduce((t, c) => t + (c.status === 'concluido' ? 0 : Math.max(0, Number(c.horas_previstas || 0) - Store.horasCurso(c.id))), 0);
        const diasFaltam = ritmo > 0 ? Math.ceil(restantes / ritmo) : null;
        const termino = diasFaltam != null ? somaDias(hoje, diasFaltam) : null;
        const alvo = R.fimPlano;
        const diasAteAlvo = alvo >= hoje ? diasEntre(hoje, alvo) : 0;
        const necessario = diasAteAlvo ? restantes / diasAteAlvo : null;           // h por dia para chegar no alvo
        const prev = { horasPlano, iniPlano, corridosPlano, ritmo, previsto, restantes, diasFaltam, termino, alvo, necessario, diasAteAlvo,
            folga: termino ? diasEntre(termino, alvo) - 1 : null };

        // ---------- ranking ----------
        const avalCurso = S.avals.filter(a => a.curso_id && R.cids.has(a.curso_id));
        const rapidos = cursos.filter(c => c.status === 'concluido' && c.inicio && c.fim)
            .map(c => ({ c, dias: diasEntre(c.inicio, c.fim), h: Store.horasCurso(c.id) }))
            .sort((a, b) => a.dias - b.dias || a.h - b.h).slice(0, 5);
        const dificeis = avalCurso.slice().sort((a, b) => b.dificuldade - a.dificuldade || b.qualidade - a.qualidade).slice(0, 5);
        const melhores = avalCurso.slice().sort((a, b) => b.qualidade - a.qualidade || a.dificuldade - b.dificuldade).slice(0, 5);

        return { R, horas, inicio, fimJanela, corridos, diasEstudo, mediaDia, mediaEstudado, seq, melhor, concl, projetos, sem, mes, prev, rapidos, dificeis, melhores, vazio: !S.sessoes.length };
    }

    // ---------- HTML ----------
    const stat = (rot, val, sub, cls = '') => `<div class="card stat ${cls}"><small>${rot}</small><strong>${val}</strong>${sub ? `<span class="mono dim">${sub}</span>` : ''}</div>`;
    const dots = (n) => `<span class="dots">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;
    const rank = (titulo, icone, lista, item, vazio) => `<div class="card rank"><h3><i class="fa-solid ${icone}"></i> ${titulo}</h3>
        ${lista.length ? `<ol>${lista.map((x, i) => `<li><span class="pos mono">${i + 1}</span>${item(x)}</li>`).join('')}</ol>` : `<p class="hint">${vazio}</p>`}</div>`;

    function previsaoHTML(k) {
        const p = k.prev;
        if (!p.previsto) return '';
        let estado = 'none', msg = 'Comece a estudar para calcular o término no seu ritmo.';
        if (p.restantes <= 0) { estado = 'done'; msg = 'Tudo concluído!'; }
        else if (p.termino) {
            if (p.termino <= p.alvo) { estado = 'ok'; msg = `No ritmo atual você termina em ${fmtData(p.termino)}, ${p.folga} dia${p.folga === 1 ? '' : 's'} antes da data alvo.`; }
            else { estado = 'late'; msg = `No ritmo atual você termina em ${fmtData(p.termino)}, ${-p.folga} dias depois da data alvo.`; }
        }
        const pct = p.previsto ? ((p.previsto - p.restantes) / p.previsto) * 100 : 0;
        return `<section class="card prev st-${estado}">
            <div class="prev-top"><div><span class="eyebrow">Previsão de término</span>
                <h2>${p.termino && p.restantes > 0 ? fmtData(p.termino) : (estado === 'done' ? 'Concluído' : '—')}</h2>
                <p class="alerta a-${estado}"><i class="fa-solid ${{ ok: 'fa-circle-check', late: 'fa-triangle-exclamation', done: 'fa-trophy', none: 'fa-circle-info' }[estado]}"></i> ${esc(msg)}</p></div>
                <dl class="prev-nums mono">
                    <div><dt>Data alvo</dt><dd>${fmtData(p.alvo)}</dd></div>
                    <div><dt>Ritmo atual</dt><dd>${fmtH(p.ritmo)}/dia</dd></div>
                    <div><dt>Necessário</dt><dd class="${p.necessario != null && p.ritmo < p.necessario ? 'err' : ''}">${p.necessario != null ? fmtH(p.necessario) + '/dia' : '—'}</dd></div>
                    <div><dt>Faltam</dt><dd>${fmtH(p.restantes)}</dd></div>
                </dl></div>
            <div class="meta-prog"><div class="bar"><i style="width:${pct}%"></i></div><b class="mono">${Math.round(pct)}%</b></div>
        </section>`;
    }

    function calculosHTML(k) {
        const p = k.prev;
        return `<details class="card calc"><summary><i class="fa-solid fa-calculator"></i> Como os números são calculados</summary><ul class="mono">
            <li><b>Média por dia</b> = horas totais ÷ dias corridos desde o início = ${fmtH(k.horas)} ÷ ${k.corridos} dias (${fmtData(k.inicio)} → ${fmtData(k.fimJanela)}) = <b>${fmtH(k.mediaDia)}</b></li>
            <li><b>Média por dia estudado</b> = horas totais ÷ dias com sessão = ${fmtH(k.horas)} ÷ ${k.diasEstudo} = <b>${fmtH(k.mediaEstudado)}</b></li>
            <li><b>Dias por curso</b> = data de fim − data de início + 1</li>
            <li><b>Sequência</b> = dias seguidos com pelo menos uma sessão, até hoje (ou ontem, se hoje ainda não teve)</li>
            <li><b>Previsto por semana</b> = horas previstas de cada certificação ÷ dias do seu período previsto, somadas por semana</li>
            <li><b>Ritmo atual</b> = ${fmtH(p.horasPlano)} ÷ ${p.corridosPlano} dias desde ${fmtData(p.iniPlano)} = ${fmtH(p.ritmo)}/dia</li>
            <li><b>Faltam</b> = horas previstas dos cursos não concluídos − horas já estudadas neles = ${fmtH(p.restantes)}</li>
            <li><b>Término</b> = hoje + faltam ÷ ritmo atual${p.diasFaltam != null ? ` = hoje + ${p.diasFaltam} dias = ${fmtData(p.termino)}` : ''}</li>
            <li><b>Necessário</b> = faltam ÷ dias até a data alvo${p.necessario != null ? ` = ${fmtH(p.restantes)} ÷ ${p.diasAteAlvo} dias = ${fmtH(p.necessario)}/dia (${fmtH(p.necessario * 7)}/semana)` : ''}</li>
        </ul></details>`;
    }

    function tabelaHTML(k) {
        const linhas = k.sem.labels.map((_, i) => `<tr><td>${esc(k.sem.titulos[i])}</td><td class="mono">${k.sem.real[i] == null ? '—' : fmtH(k.sem.real[i])}</td><td class="mono">${fmtH(k.sem.plano[i])}</td></tr>`).join('');
        return `<details class="tbl-toggle"><summary>Ver como tabela</summary><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Semana</th><th>Real</th><th>Previsto</th></tr></thead><tbody>${linhas}</tbody></table></div></details>`;
    }

    function corpo(k) {
        const totalCursos = k.R.cursos.length;
        return `${k.vazio ? `<div class="empty hero-empty"><i class="fa-solid fa-seedling"></i><h3>Seu painel começa na primeira sessão</h3>
                <p>A linha tracejada já mostra o plano. Inicie um curso e os indicadores, a linha roxa e o ranking ganham vida.</p>
                <a class="btn primary" href="#/cursos"><i class="fa-solid fa-play"></i> Ir para Cursos</a></div>` : ''}
            <div class="grid stats">
                ${stat('Horas totais', fmtH(k.horas), `${k.diasEstudo} dia${k.diasEstudo === 1 ? '' : 's'} estudados`)}
                ${stat('Média por dia', fmtH(k.mediaDia), `${fmtH(k.mediaEstudado)} por dia estudado`)}
                ${stat('Sequência', `${k.seq} dia${k.seq === 1 ? '' : 's'}`, `recorde: ${k.melhor}`, k.seq ? 'hot' : '')}
                ${stat('Cursos concluídos', `${k.concl.length}<small class="of">/${totalCursos}</small>`, totalCursos ? `${Math.round((k.R.cursos.filter(c => c.status === 'concluido').length / totalCursos) * 100)}% do plano` : '')}
                ${stat('Projetos', String(k.projetos.length), 'feitos nos cursos')}
            </div>
            ${previsaoHTML(k)}
            <div class="charts">
                <section class="card chart-card wide"><header><h3>Horas por semana</h3><span class="mono dim">real × previsto</span></header><div class="chart" data-ch="sem"></div>${tabelaHTML(k)}</section>
                <section class="card chart-card"><header><h3>Horas por mês</h3><span class="mono dim">real × previsto</span></header><div class="chart" data-ch="mes"></div></section>
            </div>
            <div class="ranks">
                ${rank('Mais rápidos', 'fa-bolt', k.rapidos, x => `<div><b>${esc(x.c.nome)}</b><small class="mono dim">${x.dias} dia${x.dias === 1 ? '' : 's'} · ${fmtH(x.h)}</small></div>`, 'Conclua cursos para ver quais foram mais rápidos.')}
                ${rank('Mais difíceis', 'fa-mountain', k.dificeis, a => `<div><b>${esc(Store.curso(a.curso_id)?.nome || '')}</b><small class="mono dim">dificuldade ${a.dificuldade}/5</small></div>${dots(a.dificuldade)}`, 'Avalie os cursos ao concluir.')}
                ${rank('Mais bem avaliados', 'fa-star', k.melhores, a => `<div><b>${esc(Store.curso(a.curso_id)?.nome || '')}</b><small class="mono dim">qualidade ${a.qualidade}/5</small></div>${dots(a.qualidade)}`, 'Avalie os cursos ao concluir.')}
            </div>
            ${calculosHTML(k)}`;
    }

    let ultimo = null;
    async function render() {
        await Store.load();
        const certOpts = UI.opcoes(S.certs.filter(c => !c.externo).map(c => ({ v: c.id, t: c.nome })), st.cert, 'Todas as certificações');
        const per = [['tudo', 'Tudo'], ['7', '7 dias'], ['30', '30 dias'], ['90', '90 dias'], ['mes', 'Este mês'], ['custom', 'Personalizado']];
        ultimo = calcular();
        return `<div class="view-head"><span class="eyebrow">01 — Painel</span><h1>Visão geral</h1><p>Horas, ritmo e previsão de término.</p></div>
            <div class="filters">
                <div class="field"><label for="v-cert">Certificação</label><select id="v-cert" data-f="cert">${certOpts}</select></div>
                <div class="seg" role="group" aria-label="Período">${per.map(([v, t]) => `<button type="button" class="${st.per === v ? 'active' : ''}" aria-pressed="${st.per === v}" data-per="${v}">${t}</button>`).join('')}</div>
                <div class="custom" ${st.per === 'custom' ? '' : 'hidden'}>
                    <div class="field"><label for="v-de">De</label><input id="v-de" type="date" data-f="de" value="${st.de}"></div>
                    <div class="field"><label for="v-ate">Até</label><input id="v-ate" type="date" data-f="ate" value="${st.ate}"></div>
                </div>
            </div>
            <div data-corpo>${corpo(ultimo)}</div>`;
    }

    function desenhar(view) {
        const k = ultimo;
        const s = view.querySelector('[data-ch=sem]'), m = view.querySelector('[data-ch=mes]');
        if (s) Charts.linhas(s, k.sem);
        if (m) Charts.barras(m, k.mes);
    }

    function bind(view) {
        desenhar(view);
        const atualizar = () => {
            const box = view.querySelector('[data-corpo]');
            box.classList.add('refetch');
            ultimo = calcular();
            box.innerHTML = corpo(ultimo);
            box.classList.remove('refetch');
            desenhar(view);
        };
        view.addEventListener('click', (e) => {
            const b = e.target.closest('[data-per]');
            if (!b) return;
            st.per = b.dataset.per;
            view.querySelectorAll('[data-per]').forEach(x => { x.classList.toggle('active', x === b); x.setAttribute('aria-pressed', x === b); });
            view.querySelector('.custom').hidden = st.per !== 'custom';
            atualizar();
        });
        view.addEventListener('change', (e) => { const f = e.target.dataset.f; if (f) { st[f] = e.target.value; atualizar(); } });
        let t = 0;
        const onResize = () => { clearTimeout(t); t = setTimeout(() => { if (view.isConnected) desenhar(view); else window.removeEventListener('resize', onResize); }, 150); };
        window.addEventListener('resize', onResize);
    }

    return { render, bind };
})();
