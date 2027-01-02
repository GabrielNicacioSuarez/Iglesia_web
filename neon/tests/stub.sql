-- Imitación mínima de Neon para probar los permisos en un Postgres común.
create role anonymous nologin;
create role authenticated nologin;
create schema neon_auth;
create table neon_auth."user" (id uuid primary key, email text, name text, "createdAt" timestamptz default now());
create table neon_auth.session (id serial primary key, "userId" uuid);
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
grant usage on schema auth to anonymous, authenticated;
grant execute on function auth.uid() to public;
