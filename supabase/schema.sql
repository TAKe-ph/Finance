-- Tablas de la app de gastos por voz.
-- Cada persona solo ve y toca sus propios datos (Row Level Security).

create table if not exists public.gastos_movimientos (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  fecha          date not null default current_date,
  importe        numeric(10,2) not null check (importe >= 0),
  concepto       text not null,
  categoria      text not null default 'Otros',
  tipo           text not null check (tipo in ('esporadico', 'fijo', 'alterno', 'ingreso')),
  lugar          text,
  texto_original text,
  created_at     timestamptz not null default now()
);

create index if not exists gastos_movimientos_user_fecha_idx
  on public.gastos_movimientos (user_id, fecha desc);

create table if not exists public.gastos_fijos (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre     text not null,
  importe    numeric(10,2) not null check (importe >= 0),
  categoria  text not null default 'Otros',
  dia        smallint check (dia between 1 and 31),
  tipo       text not null check (tipo in ('fijo', 'alterno')),
  lugares    text[] not null default '{}',
  activo     boolean not null default true,
  created_at timestamptz not null default now(),
  unique (user_id, nombre)
);

alter table public.gastos_movimientos enable row level security;
alter table public.gastos_fijos       enable row level security;

create policy "movimientos: solo los míos"
  on public.gastos_movimientos for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "fijos: solo los míos"
  on public.gastos_fijos for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Cuenta de tu madre: gastos que pagas tú y ella te devuelve.
alter table public.gastos_movimientos add column if not exists de_madre boolean not null default false;
alter table public.gastos_fijos add column if not exists de_madre boolean not null default false;
alter table public.gastos_movimientos drop constraint if exists gastos_movimientos_tipo_check;
alter table public.gastos_movimientos add constraint gastos_movimientos_tipo_check
  check (tipo in ('esporadico', 'fijo', 'alterno', 'ingreso', 'devolucion'));
