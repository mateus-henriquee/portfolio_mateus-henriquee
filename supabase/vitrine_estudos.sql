-- ==========================================================
-- VITRINE PÚBLICA DO PAINEL DE ESTUDOS (seção "Estudando agora" do portfólio)
-- Expõe só dados agregados e seguros: nada de comentários, avaliações ou sessões individuais.
-- ==========================================================

-- 1) o dono escolhe quais certificados aparecem no portfólio
alter table public.certificados add column if not exists publico boolean not null default true;

-- 2) resumo público (SECURITY DEFINER: lê as tabelas do dono, devolve só o que está abaixo)
create or replace function public.vitrine_estudos()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
with dono as (
    select id from auth.users order by created_at limit 1
),
s as (
    select s.id, s.curso_id, s.inicio, s.fim,
           extract(epoch from (coalesce(s.fim, now()) - s.inicio)) / 3600.0 as h,
           (s.inicio at time zone 'America/Sao_Paulo')::date as dia
    from public.sessoes s where s.owner_id = (select id from dono)
),
cu as (
    select c.*, coalesce((select sum(s.h) from s where s.curso_id = c.id), 0) as h,
           (select max(coalesce(s.fim, now())) from s where s.curso_id = c.id) as ultima
    from public.cursos c where c.owner_id = (select id from dono)
),
ce as (
    select * from public.certificacoes where owner_id = (select id from dono)
),
aberta as (
    select * from s where s.fim is null order by s.inicio desc limit 1
),
atual as (
    select cu.* from cu
    where cu.status <> 'concluido'
    order by (cu.id = (select curso_id from aberta)) desc nulls last,
             cu.ultima desc nulls last,
             (cu.status = 'em_andamento') desc,
             (select ordem from ce where ce.id = cu.certificacao_id), cu.ordem
    limit 1
),
dias as (select distinct dia from s),
ilhas as (select dia, dia - (row_number() over (order by dia))::int as g from dias),
seq as (select g, count(*) as n, max(dia) as fim from ilhas group by g),
hoje as (select (now() at time zone 'America/Sao_Paulo')::date as d)
select jsonb_build_object(
    'gerado_em', now(),
    'ao_vivo', (select jsonb_build_object('inicio', a.inicio, 'curso', c.nome, 'certificacao', e.nome)
                from aberta a left join cu c on c.id = a.curso_id left join ce e on e.id = c.certificacao_id),
    'curso_atual', (select jsonb_build_object(
                        'nome', a.nome, 'link', a.link, 'status', a.status, 'ordem', a.ordem,
                        'horas', round(a.h::numeric, 1), 'horas_previstas', a.horas_previstas,
                        'certificacao', e.nome, 'emissor', e.emissor, 'logo', e.logo, 'link_certificacao', e.link,
                        'total_cursos', (select count(*) from cu x where x.certificacao_id = e.id),
                        'concluidos', (select count(*) from cu x where x.certificacao_id = e.id and x.status = 'concluido'),
                        'posicao', (select count(*) from cu x where x.certificacao_id = e.id and x.ordem <= a.ordem))
                    from atual a left join ce e on e.id = a.certificacao_id),
    'numeros', jsonb_build_object(
        'horas', round(coalesce((select sum(h) from s), 0)::numeric, 1),
        'sessoes', (select count(*) from s),
        'dias', (select count(*) from dias),
        'sequencia', coalesce((select n from seq, hoje where seq.fim >= hoje.d - 1), 0),
        'melhor_sequencia', coalesce((select max(n) from seq), 0),
        'cursos_concluidos', (select count(*) from cu where status = 'concluido'),
        'certificados', (select count(*) from public.certificados x where x.owner_id = (select id from dono) and x.publico),
        'desde', (select min(dia) from s),
        'ultima', (select max(coalesce(fim, now())) from s)),
    'trilhas', coalesce((select jsonb_agg(jsonb_build_object(
                    'nome', e.nome, 'emissor', e.emissor, 'logo', e.logo, 'link', e.link,
                    'status', e.status, 'externo', e.externo, 'fim_previsto', e.fim_previsto,
                    'horas', round(coalesce((select sum(h) from cu where cu.certificacao_id = e.id), 0)::numeric, 1),
                    'horas_previstas', coalesce((select sum(horas_previstas) from cu where cu.certificacao_id = e.id), 0),
                    'cursos', coalesce((select jsonb_agg(jsonb_build_object('nome', cu.nome, 'status', cu.status) order by cu.ordem)
                                        from cu where cu.certificacao_id = e.id), '[]'::jsonb))
                  order by (e.status = 'em_andamento') desc, (e.status = 'concluido'), e.ordem)
                from ce e), '[]'::jsonb),
    'metas', coalesce((select jsonb_agg(jsonb_build_object(
                    'titulo', m.titulo, 'data_inicio', m.data_inicio, 'data_alvo', m.data_alvo,
                    'horas_semanais', m.horas_semanais,
                    'itens', (select count(*) from public.itens_meta i where i.meta_id = m.id),
                    'feitos', (select count(*) from public.itens_meta i where i.meta_id = m.id and i.concluido),
                    'total', coalesce((select sum(i.horas) from public.itens_meta i where i.meta_id = m.id), 0),
                    'restantes', coalesce((select sum(case when i.concluido then 0
                                     else greatest(0, coalesce(i.horas, 0) - coalesce((select c.h from cu c where c.id = i.curso_id), 0)) end)
                                     from public.itens_meta i where i.meta_id = m.id), 0),
                    'proximos', coalesce((select jsonb_agg(t.texto) from (select i.texto from public.itens_meta i
                                     where i.meta_id = m.id and not i.concluido order by i.ordem limit 3) t), '[]'::jsonb))
                  order by m.data_alvo nulls last)
                from public.metas m where m.owner_id = (select id from dono)), '[]'::jsonb),
    'certificados', coalesce((select jsonb_agg(jsonb_build_object(
                    'id', x.id, 'titulo', x.titulo, 'emitido_em', x.emitido_em,
                    'arquivo_path', x.arquivo_path, 'arquivo_tipo', x.arquivo_tipo,
                    'link_credencial', case when x.link_credencial ~* '^https?://' then x.link_credencial end,
                    'tipo', case when x.curso_id is not null then 'Curso' else 'Certificação' end,
                    'curso', c.nome,
                    'emissor', coalesce(e.emissor, e2.emissor), 'logo', coalesce(e.logo, e2.logo),
                    'certificacao', coalesce(e.nome, e2.nome), 'externo', coalesce(e.externo, e2.externo, false))
                  order by x.emitido_em desc nulls last, x.criado_em desc)
                from public.certificados x
                left join cu c on c.id = x.curso_id
                left join ce e on e.id = c.certificacao_id
                left join ce e2 on e2.id = x.certificacao_id
                where x.owner_id = (select id from dono) and x.publico), '[]'::jsonb)
);
$$;

revoke all on function public.vitrine_estudos() from public;
grant execute on function public.vitrine_estudos() to anon, authenticated;

-- 3) arquivos: o visitante só lê arquivos de certificados marcados como públicos
--    (função no schema private: não fica exposta na API)
create or replace function private.certificado_publico(p text)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.certificados where arquivo_path = p and publico); $$;
revoke all on function private.certificado_publico(text) from public;
grant usage on schema private to anon;
grant execute on function private.certificado_publico(text) to anon;

drop policy if exists "visitante le certificados publicos" on storage.objects;
create policy "visitante le certificados publicos" on storage.objects
    for select to anon
    using (bucket_id = 'certificados' and private.certificado_publico(name));
