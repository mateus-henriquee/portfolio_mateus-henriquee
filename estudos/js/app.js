// ==========================================
// APP: guarda de sessão, roteador por #hash, cronômetro ao vivo
// A guarda só decide o que mostrar. Quem protege os dados é o RLS.
// ==========================================
(async () => {
    const root = document.documentElement;
    const { data: { session } } = await db.auth.getSession();
    if (!session) { location.replace('login.html'); return; }
    root.classList.remove('guard');
    Store.s.uid = session.user.id;

    // sessão expirou ou saiu em outra aba
    db.auth.onAuthStateChange((ev, s) => { if (ev === 'SIGNED_OUT' || !s) location.replace('login.html'); });

    let view = document.getElementById('view');
    const user = session.user;
    document.getElementById('user').textContent = user.email;
    document.getElementById('sair').addEventListener('click', async () => { await db.auth.signOut(); location.replace('login.html'); });

    // ---------- menu mobile ----------
    const burger = document.getElementById('burger');
    const setMenu = (open) => { document.body.classList.toggle('menu-open', open); burger.setAttribute('aria-expanded', open); };
    burger.addEventListener('click', () => setMenu(!document.body.classList.contains('menu-open')));
    document.getElementById('scrim').addEventListener('click', () => setMenu(false));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !document.querySelector('.modal')) setMenu(false); });

    // ---------- telas ----------
    const head = (eyebrow, titulo, sub) => `<div class="view-head"><span class="eyebrow">${esc(eyebrow)}</span><h1>${esc(titulo)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}</div>`;
    const vazio = (icone, titulo, texto) => `<div class="empty"><i class="fa-solid ${icone}"></i><h3>${esc(titulo)}</h3><p>${esc(texto)}</p></div>`;

    const views = {
        visao: {
            render: async () => {
                const stats = ['Horas totais', 'Média por dia', 'Sequência', 'Cursos concluídos', 'Projetos']
                    .map(t => `<div class="card stat"><small>${t}</small><strong class="dim">—</strong></div>`).join('');
                return head('01 — Painel', 'Visão geral', 'Horas, ritmo e previsão de término.')
                    + `<div class="grid" style="margin-bottom:20px">${stats}</div>`
                    + vazio('fa-seedling', 'Indicadores na Fase 4', 'Os gráficos e a previsão de término entram na Fase 4. Comece a estudar em Cursos.');
            }
        },
        cursos: Cursos,
        certificados: Certificados,
        metas: { render: async () => head('04 — Planejamento', 'Metas', 'Metas, checklist e previsão por horas semanais.') + vazio('fa-bullseye', 'Metas entram na Fase 3', 'Crie metas com checklist e veja a data prevista de término.') },
        registros: Registros,
        config: {
            render: async () => {
                const [{ count: certs, error }, { data: u }] = await Promise.all([
                    db.from('certificacoes').select('*', { count: 'exact', head: true }),
                    db.auth.getUser()
                ]);
                const banco = error ? `<span class="err">erro: ${esc(error.message)}</span>` : `<span class="ok">conectado</span> · ${certs} certificações`;
                return head('06 — Conta', 'Configurações', 'Dados da sessão e do banco.')
                    + `<div class="card"><dl class="kv">
                        <dt>E-mail</dt><dd>${esc(user.email)}</dd>
                        <dt>Banco (Supabase)</dt><dd>${banco}</dd>
                        <dt>Último login</dt><dd>${esc(UI.fmtDataHora(u?.user?.last_sign_in_at))}</dd>
                        <dt>Cadastro público</dt><dd>desativado (um único usuário)</dd>
                    </dl></div>`;
            }
        }
    };

    // ---------- roteador ----------
    let atual = '', geracao = 0;
    async function route() {
        const key = (location.hash.replace(/^#\/?/, '') || 'visao').split(/[/?]/)[0];
        const name = views[key] ? key : 'visao';
        const g = ++geracao;
        document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('active', a.dataset.v === name));
        if (name !== atual) { view.innerHTML = '<div class="loading">carregando…</div>'; window.scrollTo(0, 0); }
        try {
            const html = await views[name].render();
            if (g !== geracao) return;                 // outra rota foi aberta no meio
            const novo = view.cloneNode(false);        // troca o nó para limpar os listeners da tela anterior
            novo.innerHTML = html;
            view.replaceWith(novo);
            view = novo;
            if (views[name].bind) views[name].bind(view, rerender);
        } catch (e) {
            if (g === geracao) view.innerHTML = head('Erro', 'Algo deu errado', UI.traduz(e));
        }
        atual = name;
        setMenu(false);
        ligarLive();
    }
    async function rerender() { const y = window.scrollY; await route(); window.scrollTo(0, y); }
    window.addEventListener('hashchange', route);
    if (!location.hash) history.replaceState(null, '', '#/visao');

    // ---------- cronômetro ao vivo (barra lateral + linha do curso) ----------
    const live = document.getElementById('live'), liveName = document.getElementById('live-name'), liveClock = document.getElementById('live-clock');
    function ligarLive() {
        const ab = Store.aberta();
        live.hidden = !ab;
        if (ab) liveName.textContent = Store.curso(ab.curso_id)?.nome || 'Sessão';
    }
    setInterval(() => {
        const ab = Store.aberta();
        if (ab) liveClock.textContent = UI.fmtClock(Date.now() - new Date(ab.inicio));
        document.querySelectorAll('[data-live]').forEach(el => { el.textContent = UI.fmtClock(Date.now() - new Date(el.dataset.live)); });
    }, 1000);
    document.getElementById('live-pause').addEventListener('click', async (e) => {
        const b = e.currentTarget;
        b.disabled = true;
        try { await Cursos.pausar(); await Store.load(); UI.toast('Sessão pausada.'); await rerender(); }
        catch (err) { UI.toast(err.message, 'err'); }
        finally { b.disabled = false; }
    });

    // ao voltar para a aba, atualiza (outra aba ou o celular pode ter mexido)
    document.addEventListener('visibilitychange', () => { if (!document.hidden && !document.querySelector('.modal')) rerender(); });

    await Store.load().catch(() => {});
    route();
})();
