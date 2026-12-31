-- Run in a transaction against an installed schema. No sample content persists.
begin;
set local role service_role;
do $$
declare
 v uuid;
 t uuid;
 n int;
 who text:=gen_random_uuid()::text;
begin
 insert into public.cn_posts(kind,slug,title,status,actor)
 values('video',gen_random_uuid()::text,'QA video','draft',who) returning id into v;
 insert into public.cn_posts(kind,slug,title,status,actor)
 values('idea',gen_random_uuid()::text,'QA topic','pending',who) returning id into t;
 insert into public.cn_reviews(video,actor,data) values(v,who,'{"overall":5}');
 begin
 insert into public.cn_reviews(video,actor,data) values(v,who,'{}');
 raise exception 'Duplicate review allowed';
 exception when unique_violation then null;
 end;
 insert into public.cn_votes(post,actor) values(t,who);
 insert into public.cn_votes(post,actor) values(t,who) on conflict do nothing;
 select total into n from public.cn_counts where post=t;
 if n is distinct from 1 then raise exception 'Invalid vote count'; end if;
 insert into public.cn_events(video,actor,kind) values(v,who,'start');
 select total into n from public.cn_activity where video=v and kind='start';
 if n is distinct from 1 then raise exception 'Invalid event count'; end if;
 if not public.cn_consume(who,3600,1) or public.cn_consume(who,3600,1) then raise exception 'Invalid limit'; end if;
end $$;
rollback;
select 'Write checks passed and rolled back' as outcome;
