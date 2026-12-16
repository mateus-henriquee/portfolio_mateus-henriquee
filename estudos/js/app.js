// ==========================================
// APP: guarda de sessão, roteador por #hash e telas
// A guarda só decide o que mostrar. Quem protege os dados é o RLS.
// ==========================================
(async () => {
    const root = document.documentElement;
    const { data: { session } } = await db.auth.getSession();
    if (!session) { location.replace('login.html'); return; }
    root.classList.remove('guard');

    // sessão expirou ou saiu em outra aba
    db.auth.onAuthStateChange((ev, s) => { if (ev === 'SIGNED_OUT' || !s) location.replace('login.html'); });

    const view = document.getElementById('view');
    const user = session.user;
    document.getElementById('user').textContent = user.email;
    document.getElementById('sair').addEventListener('click', async () => { await db.auth.signOut(); location.replace('login.html'); });

    // ---------- menu mobile ----------
    const burger = document.getElementById('burger');
    const setMenu = (open) => { document.body.classList.toggle('menu-open', open); burger.setAttribute('aria-expanded', open); };
    burger.addEventListener('click', () => setMenu(!document.body.classList.contains('menu-open')));
    document.getElementById('scrim').addEventListener('click', () => setMenu(false));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });

    // ---------- telas ----------
    const head = (eyebrow, titulo, sub) => `<div class="view-head"><span class="eyebrow">${esc(eyebrow)}</span><h1>${esc(titulo)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}</div>`;
    const vazio = (icone, titulo, texto) => `<div class="empty"><i class="fa-solid ${icone}"></i><h3>${esc(titulo)}</h3><p>${esc(texto)}</p></div>`;

    const views = {
        visao: async () => {
            const stats = ['Horas totais', 'Média por dia', 'Sequência', 'Cursos concluídos', 'Projetos']
                .map(t => `<div class="card stat"><small>${t}</small><strong class="dim">—</strong></div>`).join('');
            return head('01 — Painel', 'Visão geral', 'Horas, ritmo e previsão de término.')
                + `<div class="grid" style="margin-bottom:20px">${stats}</div>`
                + vazio('fa-seedling', 'Nada por aqui ainda', 'Quando você iniciar o primeiro curso, os indicadores e gráficos aparecem aqui.');
        },
        cursos: async () => head('02 — Estudo', 'Cursos', 'Certificações, cursos e cronômetro.') + vazio('fa-graduation-cap', 'Cursos entram na Fase 2', 'Aqui ficam os cards das certificações com o cronômetro de cada curso.'),
        metas: async () => head('03 — Planejamento', 'Metas', 'Metas, checklist e previsão por horas semanais.') + vazio('fa-bullseye', 'Metas entram na Fase 3', 'Crie metas com checklist e veja a data prevista de término.'),
        registros: async () => head('04 — Histórico', 'Registros', 'Sessões, avaliações e projetos.') + vazio('fa-table-list', 'Registros entram na Fase 2', 'Tabela com todas as sessões, avaliações e projetos, com exportação em JSON e CSV.'),
        config: async () => {
            const [{ count: certs, error }, { data: u }] = await Promise.all([
                db.from('certificacoes').select('*', { count: 'exact', head: true }),
                db.auth.getUser()
            ]);
            const banco = error ? `<span class="err">erro: ${esc(error.message)}</span>` : `<span class="ok">conectado</span> · ${certs} certificação(ões)`;
            const quando = (t) => t ? new Date(t).toLocaleString('pt-BR') : '—';
            return head('05 — Conta', 'Configurações', 'Dados da sessão e do banco.')
                + `<div class="card"><dl class="kv">
                    <dt>E-mail</dt><dd>${esc(user.email)}</dd>
                    <dt>Banco (Supabase)</dt><dd>${banco}</dd>
                    <dt>Último login</dt><dd>${esc(quando(u?.user?.last_sign_in_at))}</dd>
                    <dt>Cadastro público</dt><dd>desativado (um único usuário)</dd>
                </dl></div>`;
        }
    };

    // ---------- roteador ----------
    async function route() {
        const key = (location.hash.replace(/^#\/?/, '') || 'visao').split('/')[0];
        const name = views[key] ? key : 'visao';
        document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('active', a.dataset.v === name));
        view.innerHTML = '';
        try { view.innerHTML = await views[name](); }
        catch (e) { view.innerHTML = head('Erro', 'Algo deu errado', e.message || 'Tente de novo.'); }
        document.title = 'Painel de Estudos';
        setMenu(false);
        window.scrollTo(0, 0);
    }
    window.addEventListener('hashchange', route);
    if (!location.hash) history.replaceState(null, '', '#/visao');
    route();
})();
