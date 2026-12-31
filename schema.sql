-- Apply once in a dedicated Supabase project's SQL editor.
begin;
create table public.cn_posts(
 id uuid primary key default gen_random_uuid(),kind text not null check(kind in ('video','blog','idea','problem','comment','solution','report')),
 slug text unique not null, title text not null, body text not null default '', meta jsonb not null default '{}',
 parent uuid references public.cn_posts, source text, status text not null check(status in ('published','pending','archived','draft')),
 actor text not null, created timestamptz default now() not null);
create table public.cn_reviews(
 id uuid primary key default gen_random_uuid(),video uuid not null references public.cn_posts,
 actor text not null, data jsonb not null,created timestamptz default now() not null, unique(video,actor));
create table public.cn_votes(
 post uuid references public.cn_posts,actor text not null,source text,created timestamptz default now() not null,primary key(post,actor));
create table public.cn_events(
 video uuid references public.cn_posts,actor text not null,kind text check(kind in ('visit','start','bank')),created timestamptz default now() not null,primary key(video,actor,kind));
create index cn_post_parent on public.cn_posts(parent);
create index cn_post_kind on public.cn_posts(kind,status);
create index cn_actor on public.cn_posts(actor,created);
alter table public.cn_posts enable row level security;
alter table public.cn_reviews enable row level security;
alter table public.cn_votes enable row level security;
alter table public.cn_events enable row level security;
revoke all on public.cn_posts,public.cn_votes,public.cn_reviews,public.cn_events from public,anon,authenticated;
grant select,insert,update,delete on public.cn_posts,public.cn_votes,public.cn_reviews,public.cn_events to service_role;
create index cn_review_actor on public.cn_reviews(actor,video);
create index cn_vote_actor on public.cn_votes(actor,post);
create index cn_post_order on public.cn_posts(created desc,id);
create index cn_review_order on public.cn_reviews(created desc,id);
create table public.cn_limits(
 bucket text not null, window_start bigint not null, hits int not null,
 primary key(window_start,bucket));
alter table public.cn_limits enable row level security;
revoke all on public.cn_limits from public,anon,authenticated;
grant select,insert,update,delete on public.cn_limits to service_role;
-- Atomic fixed-window limits. Only the server can call this procedure.
create function public.cn_consume(bucket_key text, period_seconds integer, ceiling integer)
returns boolean language plpgsql security invoker set search_path='' as $$
declare
 t bigint := floor(extract(epoch from now()));
 n integer;
begin
 if period_seconds not between 1 and 3600 or ceiling not between 1 and 5000 then return false; end if;
 insert into public.cn_limits as l(bucket,window_start,hits)
 values(bucket_key,t-t%period_seconds,1)
 on conflict (window_start,bucket) do update set hits=l.hits+1 where l.hits <= ceiling
 returning hits into n;
 if random()<0.02 then delete from public.cn_limits where window_start<t-7200; end if;
 return coalesce(n<=ceiling,false);
end $$;
revoke execute on function public.cn_consume(text,integer,integer) from public,anon,authenticated;
grant execute on function public.cn_consume(text,integer,integer) to service_role;
create view public.cn_counts with(security_invoker=true) as
 select post,count(*)::int as total from public.cn_votes group by post;
create view public.cn_activity with(security_invoker=true) as
 select video,kind,count(*)::int as total from public.cn_events group by video,kind;
create view public.cn_referrals with(security_invoker=true) as
 select source,count(*)::int as total from public.cn_votes where source is not null group by source;
revoke all on public.cn_counts, public.cn_activity, public.cn_referrals from public,anon,authenticated;
grant select on public.cn_counts,public.cn_activity,public.cn_referrals to service_role;
commit;
