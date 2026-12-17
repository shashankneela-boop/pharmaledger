-- Fresh Supabase project. Only server-side clients may access these records.
create table applications (
 id uuid primary key default gen_random_uuid(), user_id uuid not null, email text not null,
 ocp text not null check(ocp ~ '^[0-9]+$'), name text not null, applicant text not null,
 address text not null, approver text not null, position text not null, phone text not null,
 proof text not null, status text default 'pending', reviewer uuid, verification jsonb,
 created_at timestamptz default now(), reviewed_at timestamptz);
create unique index pending on applications(user_id,ocp) where status='pending';
create table pharmacies (
 id uuid primary key, regulator text default 'OCP', ocp text not null, ledger jsonb not null,
 version int default 0, state text default 'trial', trial_end date default current_date+30,
 last_digest date, unique(regulator,ocp));
create table memberships (
 pharmacy_id uuid references pharmacies on delete cascade, user_id uuid references auth.users on delete cascade,
 role text check(role in ('administrator','manager','accountant','staff')) not null,
 primary key(pharmacy_id,user_id));
create table invitations(id uuid primary key default gen_random_uuid(),pharmacy_id uuid references pharmacies on delete cascade,
 email text not null,role text not null,expires timestamptz default now()+interval '7 days',inviter uuid not null, unique(pharmacy_id,email));
create table documents (
 id uuid primary key default gen_random_uuid(), pharmacy_id uuid references pharmacies on delete cascade, hash text not null,
 name text not null, path text not null, status text default 'Private review required', kind text default 'invoice',
 rows jsonb, posted boolean default false,created_at timestamptz default now(), unique(pharmacy_id,hash));
create table mailboxes (pharmacy_id uuid primary key references pharmacies on delete cascade,token text not null,senders text[] not null,
 since_date date not null, last_error text, last_sync timestamptz);
create table jobs(id uuid primary key default gen_random_uuid(), pharmacy_id uuid references pharmacies on delete cascade, document_id uuid references documents on delete cascade unique,
 state text default 'queued',started_at timestamptz,attempts int default 0);
create table oauth_states(id uuid primary key default gen_random_uuid(), pharmacy_id uuid references pharmacies on delete cascade, user_id uuid not null,
 senders text[] not null,since_date date not null,expires timestamptz default now()+interval '10 minutes');
create table security_events(id bigint generated always as identity primary key, actor uuid,pharmacy_id uuid,event text not null,created_at timestamptz default now());
do $$ declare t text; begin
 foreach t in array array['applications','pharmacies','memberships','invitations','documents','mailboxes','jobs','oauth_states','security_events'] loop
 execute format('alter table %I enable row level security',t);
 execute format('revoke all on %I from public, anon, authenticated',t);
 execute format('grant all on %I to service_role',t);
 end loop;
end $$;
insert into storage.buckets(id,name,public,file_size_limit) values('private-ledger','private-ledger',false,10485760);
create function approve_application(app uuid, reviewer_id uuid, evidence jsonb, initial jsonb) returns void language plpgsql as $$
declare a applications%rowtype; pid uuid := (initial->>'id')::uuid;
begin
 select * into strict a from applications where id=app and status='pending' and user_id<>reviewer_id for update;
 insert into pharmacies(id,ocp,ledger) values(pid,a.ocp,initial);
 insert into memberships values(pid,a.user_id,'administrator');
 update applications set status='approved',reviewed_at=now(),reviewer=reviewer_id,verification=evidence where id=app;
 insert into security_events(actor,pharmacy_id,event) values(reviewer_id,pid,'Approved registration');
end $$;
create function commit_ledger(pid uuid, previous int, updated jsonb, file_id uuid) returns void language plpgsql as $$
begin
 update pharmacies set ledger=updated,version=version+1 where id=pid and version=previous and state<>'suspended';
 if not found then raise exception 'Conflict'; end if;
 if file_id is not null then
 update documents set posted=true,status='Posted' where id=file_id and pharmacy_id=pid and posted=false;
 if not found then raise exception 'Invalid document'; end if;
 end if;
end $$;
revoke execute on function approve_application,commit_ledger from public,anon,authenticated;
grant execute on function approve_application,commit_ledger to service_role;
alter table documents add column source text default '';
create unique index gmail_source on documents(pharmacy_id,source) where source<>'';
create table drug_master(din text primary key check(din ~ '^[0-9]{8}$'),brand text not null,company text not null,molecule text,strength text,form text,updated date default current_date);
alter table drug_master enable row level security;
revoke all on drug_master from public,authenticated,anon;
grant all on drug_master to service_role;
