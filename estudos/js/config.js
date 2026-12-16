// ==========================================
// CONFIG do Painel de Estudos
// A URL e a chave "publishable" do Supabase são PÚBLICAS por desenho:
// quem protege os dados é o RLS (só o dono logado lê e escreve).
// NUNCA coloque aqui a service_role nem a chave da API do n8n.
// ==========================================
const SUPABASE_URL = 'https://rdjqwmizkbvzjlnwjsxu.supabase.co';
const SUPABASE_KEY = 'sb_publishable_xCRBcGwOEhIqGpYNogHFDQ_XkuUl79G';

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
});

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
