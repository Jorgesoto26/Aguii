-- ============================================================================
-- PERSONAL MEDIA LIBRARY
-- Supabase / PostgreSQL schema for music, movies and TV series backed by Drive.
-- Version: 1.2 (Zenda Mobile Architecture) | Generated: 2026-11-06
--
-- IMPORTANT:
-- 1) Intended for a NEW Supabase project/schema. Review before running.
-- 2) Run once in Supabase SQL Editor or deploy as a migration.
-- 3) Never store Google OAuth refresh/access tokens in these public tables.
-- 4) The service_role key is backend-only. Never ship it to the browser.
-- 5) This script creates RLS policies. Test them with at least two auth users.
-- ============================================================================

begin;

-- Extensions -----------------------------------------------------------------
create extension if not exists pgcrypto with schema extensions;

-- Enumerated values ----------------------------------------------------------
do $$ begin create type public.library_role as enum ('owner', 'editor', 'viewer'); exception when duplicate_object then null; end $$;
do $$ begin create type public.media_kind as enum ('track', 'movie', 'series', 'episode'); exception when duplicate_object then null; end $$;
do $$ begin create type public.drive_connection_status as enum ('connected', 'reauthorization_required', 'disconnected', 'error'); exception when duplicate_object then null; end $$;
do $$ begin create type public.media_file_status as enum ('pending', 'processing', 'ready', 'missing', 'trashed', 'error', 'unsupported'); exception when duplicate_object then null; end $$;
do $$ begin create type public.media_file_kind as enum ('audio', 'video', 'subtitle', 'image', 'lyrics', 'other'); exception when duplicate_object then null; end $$;
do $$ begin create type public.media_file_role as enum ('primary', 'alternate', 'subtitle', 'audio_track', 'artwork', 'lyrics', 'trailer', 'extra'); exception when duplicate_object then null; end $$;
do $$ begin create type public.album_type as enum ('album', 'single', 'ep', 'compilation', 'soundtrack', 'live', 'other'); exception when duplicate_object then null; end $$;
do $$ begin create type public.artist_credit_role as enum ('primary', 'featured', 'composer', 'producer', 'remixer', 'conductor', 'other'); exception when duplicate_object then null; end $$;
do $$ begin create type public.playlist_visibility as enum ('private', 'library'); exception when duplicate_object then null; end $$;
do $$ begin create type public.playlist_content_mode as enum ('music', 'video', 'mixed'); exception when duplicate_object then null; end $$;
do $$ begin create type public.playback_source as enum ('web', 'desktop', 'mobile', 'tv', 'other'); exception when duplicate_object then null; end $$;
do $$ begin create type public.playback_event_type as enum ('started', 'paused', 'resumed', 'seeked', 'skipped', 'completed', 'favorited', 'unfavorited', 'progress'); exception when duplicate_object then null; end $$;
do $$ begin create type public.watch_status as enum ('want_to_watch', 'in_progress', 'completed', 'dropped'); exception when duplicate_object then null; end $$;
do $$ begin create type public.media_stream_type as enum ('video', 'audio', 'subtitle', 'data'); exception when duplicate_object then null; end $$;
do $$ begin create type public.sync_run_status as enum ('queued', 'running', 'succeeded', 'partial', 'failed'); exception when duplicate_object then null; end $$;

-- Profiles -------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''),
             nullif(new.raw_user_meta_data ->> 'full_name', ''),
             split_part(coalesce(new.email, ''), '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Libraries and membership ---------------------------------------------------
create table if not exists public.media_libraries (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  description text,
  owner_id uuid not null references public.profiles(id) on delete restrict,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id)
);

create table if not exists public.library_members (
  id uuid primary key default gen_random_uuid(),
  library_id uuid not null references public.media_libraries(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.library_role not null default 'viewer',
  invited_by uuid references public.profiles(id) on delete set null,
  joined_at timestamptz not null default now(),
  unique (library_id, user_id)
);

create or replace function public.add_library_owner_membership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.library_members (library_id, user_id, role)
  values (new.id, new.owner_id, 'owner')
  on conflict (library_id, user_id) do update set role = 'owner';
  return new;
end;
$$;

-- Drive connection metadata only. OAuth secrets live outside public schema.
create table if not exists public.drive_connections (
  id uuid primary key default gen_random_uuid(),
  library_id uuid not null references public.media_libraries(id) on delete cascade,
  provider text not null default 'google_drive' check (provider = 'google_drive'),
  google_account_email text,
  root_folder_id text not null,
  root_folder_name text,
  status public.drive_connection_status not null default 'connected',
  supports_shared_drives boolean not null default false,
  connected_by uuid not null references public.profiles(id) on delete restrict,
  last_validated_at timestamptz,
  last_sync_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, library_id),
  unique (library_id, root_folder_id)
);

-- Private integration-service table: do not expose Drive page tokens through the Data API.
create table if not exists public.drive_sync_state (
  drive_connection_id uuid primary key references public.drive_connections(id) on delete cascade,
  page_token text,
  initial_scan_completed boolean not null default false,
  last_scan_started_at timestamptz,
  last_scan_completed_at timestamptz,
  last_error text,
  updated_at timestamptz not null default now()
);

create table if not exists public.sync_runs (
  id uuid primary key default gen_random_uuid(),
  library_id uuid not null references public.media_libraries(id) on delete cascade,
  drive_connection_id uuid not null references public.drive_connections(id) on delete cascade,
  run_type text not null check (run_type in ('initial', 'incremental', 'manual', 'verification')),
  status public.sync_run_status not null default 'queued',
  files_seen integer not null default 0 check (files_seen >= 0),
  files_created integer not null default 0 check (files_created >= 0),
  files_updated integer not null default 0 check (files_updated >= 0),
  files_missing integer not null default 0 check (files_missing >= 0),
  files_unsupported integer not null default 0 check (files_unsupported >= 0),
  errors_count integer not null default 0 check (errors_count >= 0),
  error_summary text,
  initiated_by uuid references public.profiles(id) on delete set null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (drive_connection_id, library_id)
    references public.drive_connections(id, library_id) on delete cascade,
  unique (id, library_id)
);

-- Physical files in Drive ----------------------------------------------------
create table if not exists public.media_files (
  id uuid primary key default gen_random_uuid(),
  library_id uuid not null references public.media_libraries(id) on delete cascade,
  drive_connection_id uuid not null,
  drive_file_id text not null,
  drive_parent_id text,
  file_name text not null,
  mime_type text not null default 'application/octet-stream',
  extension text,
  file_kind public.media_file_kind not null default 'other',
  size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  md5_checksum text,
  drive_created_at timestamptz,
  drive_modified_at timestamptz,
  status public.media_file_status not null default 'pending',
  duration_ms bigint check (duration_ms is null or duration_ms >= 0),
  container_format text,
  audio_codec text,
  video_codec text,
  audio_bitrate_kbps integer check (audio_bitrate_kbps is null or audio_bitrate_kbps >= 0),
  video_width integer check (video_width is null or video_width >= 0),
  video_height integer check (video_height is null or video_height >= 0),
  frame_rate numeric(8,3) check (frame_rate is null or frame_rate >= 0),
  sample_rate_hz integer check (sample_rate_hz is null or sample_rate_hz >= 0),
  channels smallint check (channels is null or channels >= 0),
  technical_metadata jsonb not null default '{}'::jsonb,
  processing_error text,
  last_seen_at timestamptz not null default now(),
  last_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (drive_connection_id, library_id)
    references public.drive_connections(id, library_id) on delete cascade,
  unique (drive_connection_id, drive_file_id),
  unique (id, library_id)
);

-- Generic catalogue item. One row for each logical track/movie/series/episode.
create table if not exists public.media_items (
  id uuid primary key default gen_random_uuid(),
  library_id uuid not null references public.media_libraries(id) on delete cascade,
  kind public.media_kind not null,
  title text not null check (length(trim(title)) between 1 and 500),
  original_title text,
  sort_title text,
  description text,
  release_date date,
  release_year smallint check (release_year is null or release_year between 1800 and 2200),
  duration_ms bigint check (duration_ms is null or duration_ms >= 0),
  language_code text check (language_code is null or length(language_code) between 2 and 12),
  country_code text check (country_code is null or length(country_code) between 2 and 3),
  content_rating text,
  artwork_path text,
  external_ids jsonb not null default '{}'::jsonb,
  search_vector tsvector generated always as (
    to_tsvector('simple'::regconfig,
      coalesce(title, '') || ' ' ||
      coalesce(original_title, '') || ' ' ||
      coalesce(sort_title, '') || ' ' ||
      coalesce(description, ''))
  ) stored,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, library_id)
);

-- A logical catalogue item can map to multiple physical variants/files.
create table if not exists public.media_item_files (
  id uuid primary key default gen_random_uuid(),
  library_id uuid not null,
  media_item_id uuid not null,
  media_file_id uuid not null,
  role public.media_file_role not null default 'alternate',
  label text,
  language_code text,
  is_default boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  foreign key (media_item_id, library_id)
    references public.media_items(id, library_id) on delete cascade,
  foreign key (media_file_id, library_id)
    references public.media_files(id, library_id) on delete cascade,
  unique (media_item_id, media_file_id, role),
  unique (id, library_id)
);
create unique index if not exists uq_media_item_primary_file
  on public.media_item_files(media_item_id)
  where role = 'primary';
create index if not exists idx_media_item_files_file
  on public.media_item_files(media_file_id);

-- Technical streams discovered with FFprobe (audio/video/subtitle tracks).
create table if not exists public.media_file_streams (
  id uuid primary key default gen_random_uuid(),
  library_id uuid not null,
  media_file_id uuid not null,
  stream_index integer not null check (stream_index >= 0),
  stream_type public.media_stream_type not null,
  codec_name text,
  language_code text,
  title text,
  channels smallint,
  sample_rate_hz integer,
  width integer,
  height integer,
  is_default boolean not null default false,
  is_forced boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  foreign key (media_file_id, library_id)
    references public.media_files(id, library_id) on delete cascade,
  unique (media_file_id, stream_index)
);

-- Music catalogue ------------------------------------------------------------
create table if not exists public.artists (
  id uuid primary key default gen_random_uuid(),
  library_id uuid not null references public.media_libraries(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 255),
  sort_name text,
  biography text,
  image_path text,
  external_ids jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, library_id)
);
create unique index if not exists uq_artists_library_name
  on public.artists(library_id, lower(name));

create table if not exists public.albums (
  id uuid primary key default gen_random_uuid(),
  library_id uuid not null references public.media_libraries(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 255),
  sort_title text,
  album_type public.album_type not null default 'album',
  release_date date,
  release_year smallint check (release_year is null or release_year between 1800 and 2200),
  label text,
  barcode text,
  cover_path text,
  external_ids jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, library_id)
);
create index if not exists idx_albums_library_title
  on public.albums(library_id, lower(title));

create table if not exists public.tracks (
  media_item_id uuid primary key,
  library_id uuid not null,
  isrc text,
  explicit boolean not null default false,
  bpm numeric(7,2) check (bpm is null or bpm > 0),
  musical_key text,
  lyrics_text text,
  foreign key (media_item_id, library_id)
    references public.media_items(id, library_id) on delete cascade,
  unique (media_item_id, library_id)
);
create unique index if not exists uq_tracks_library_isrc
  on public.tracks(library_id, isrc) where isrc is not null;

create table if not exists public.album_artists (
  id uuid primary key default gen_random_uuid(),
  library_id uuid not null,
  album_id uuid not null,
  artist_id uuid not null,
  credit_role public.artist_credit_role not null default 'primary',
  position integer not null default 0,
  foreign key (album_id, library_id)
    references public.albums(id, library_id) on delete cascade,
  foreign key (artist_id, library_id)
    references public.artists(id, library_id) on delete cascade,
  unique (album_id, artist_id, credit_role)
);

create table if not exists public.track_artists (
  id uuid primary key default gen_random_uuid(),
  library_id uuid not null,
  track_id uuid not null,
  artist_id uuid not null,
  credit_role public.artist_credit_role not null default 'primary',
  position integer not null default 0,
  foreign key (track_id, library_id)
    references public.tracks(media_item_id, library_id) on delete cascade,
  foreign key (artist_id, library_id)
    references public.artists(id, library_id) on delete cascade,
  unique (track_id, artist_id, credit_role)
);

create table if not exists public.album_tracks (
  id uuid primary key default gen_random_uuid(),
  library_id uuid not null,
  album_id uuid not null,
  track_id uuid not null,
  disc_number smallint not null default 1 check (disc_number > 0),
  track_number smallint not null check (track_number > 0),
  position integer not null default 0,
  foreign key (album_id, library_id)
    references public.albums(id, library_id) on delete cascade,
  foreign key (track_id, library_id)
    references public.tracks(media_item_id, library_id) on delete cascade,
  unique (album_id, disc_number, track_number)
);
create index if not exists idx_album_tracks_track on public.album_tracks(track_id);

create table if not exists public.genres (
  id uuid primary key default gen_random_uuid(),
  library_id uuid not null references public.media_libraries(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 100),
  created_at timestamptz not null default now(),
  unique (id, library_id)
);
create unique index if not exists uq_genres_library_name
  on public.genres(library_id, lower(name));

create table if not exists public.media_item_genres (
  library_id uuid not null,
  media_item_id uuid not null,
  genre_id uuid not null,
  primary key (media_item_id, genre_id),
  foreign key (media_item_id, library_id)
    references public.media_items(id, library_id) on delete cascade,
  foreign key (genre_id, library_id)
    references public.genres(id, library_id) on delete cascade
);
create index if not exists idx_media_item_genres_genre
  on public.media_item_genres(genre_id, media_item_id);

-- Films and television -------------------------------------------------------
create table if not exists public.movies (
  media_item_id uuid primary key,
  library_id uuid not null,
  tagline text,
  imdb_id text,
  tmdb_id bigint,
  original_language text,
  runtime_minutes integer check (runtime_minutes is null or runtime_minutes >= 0),
  foreign key (media_item_id, library_id)
    references public.media_items(id, library_id) on delete cascade,
  unique (media_item_id, library_id)
);
create unique index if not exists uq_movies_library_imdb
  on public.movies(library_id, imdb_id) where imdb_id is not null;

create table if not exists public.series (
  media_item_id uuid primary key,
  library_id uuid not null,
  series_status text check (series_status is null or series_status in ('continuing', 'ended', 'cancelled', 'unknown')),
  total_seasons smallint check (total_seasons is null or total_seasons >= 0),
  imdb_id text,
  tmdb_id bigint,
  foreign key (media_item_id, library_id)
    references public.media_items(id, library_id) on delete cascade,
  unique (media_item_id, library_id)
);

create table if not exists public.seasons (
  id uuid primary key default gen_random_uuid(),
  library_id uuid not null,
  series_id uuid not null,
  season_number smallint not null check (season_number >= 0),
  title text,
  description text,
  release_year smallint check (release_year is null or release_year between 1800 and 2200),
  artwork_path text,
  created_at timestamptz not null default now(),
  foreign key (series_id, library_id)
    references public.series(media_item_id, library_id) on delete cascade,
  unique (series_id, season_number),
  unique (id, library_id)
);

create table if not exists public.episodes (
  media_item_id uuid primary key,
  library_id uuid not null,
  season_id uuid not null,
  episode_number smallint not null check (episode_number > 0),
  absolute_episode_number integer check (absolute_episode_number is null or absolute_episode_number > 0),
  production_code text,
  foreign key (media_item_id, library_id)
    references public.media_items(id, library_id) on delete cascade,
  foreign key (season_id, library_id)
    references public.seasons(id, library_id) on delete cascade,
  unique (season_id, episode_number),
  unique (media_item_id, library_id)
);

create table if not exists public.people (
  id uuid primary key default gen_random_uuid(),
  library_id uuid not null references public.media_libraries(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 255),
  sort_name text,
  biography text,
  photo_path text,
  external_ids jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (id, library_id)
);
create unique index if not exists uq_people_library_name
  on public.people(library_id, lower(name));

create table if not exists public.media_item_credits (
  id uuid primary key default gen_random_uuid(),
  library_id uuid not null,
  media_item_id uuid not null,
  person_id uuid not null,
  credit_role text not null check (credit_role in ('director', 'actor', 'writer', 'producer', 'composer', 'cinematographer', 'editor', 'creator', 'other')),
  character_name text,
  billing_order integer not null default 0,
  foreign key (media_item_id, library_id)
    references public.media_items(id, library_id) on delete cascade,
  foreign key (person_id, library_id)
    references public.people(id, library_id) on delete cascade,
  unique (media_item_id, person_id, credit_role, character_name)
);
create index if not exists idx_media_item_credits_person
  on public.media_item_credits(person_id, media_item_id);

-- User collections and playback ---------------------------------------------
create table if not exists public.playlists (
  id uuid primary key default gen_random_uuid(),
  library_id uuid not null references public.media_libraries(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  description text,
  visibility public.playlist_visibility not null default 'private',
  content_mode public.playlist_content_mode not null default 'music',
  artwork_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, library_id)
);
create index if not exists idx_playlists_owner on public.playlists(owner_id, updated_at desc);

-- Deliberately allows the same media item more than once in a playlist.
create table if not exists public.playlist_items (
  id uuid primary key default gen_random_uuid(),
  library_id uuid not null,
  playlist_id uuid not null,
  media_item_id uuid not null,
  position bigint not null check (position >= 0),
  added_by uuid references public.profiles(id) on delete set null,
  added_at timestamptz not null default now(),
  foreign key (playlist_id, library_id)
    references public.playlists(id, library_id) on delete cascade,
  foreign key (media_item_id, library_id)
    references public.media_items(id, library_id) on delete cascade,
  unique (playlist_id, position) deferrable initially deferred
);
create index if not exists idx_playlist_items_order
  on public.playlist_items(playlist_id, position);

create table if not exists public.user_media_state (
  id uuid primary key default gen_random_uuid(),
  library_id uuid not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  media_item_id uuid not null,
  is_favorite boolean not null default false,
  watch_status public.watch_status,
  personal_rating smallint check (personal_rating is null or personal_rating between 1 and 5),
  last_position_ms bigint not null default 0 check (last_position_ms >= 0),
  last_played_at timestamptz,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  foreign key (media_item_id, library_id)
    references public.media_items(id, library_id) on delete cascade,
  unique (user_id, media_item_id)
);
create index if not exists idx_user_media_state_recent
  on public.user_media_state(user_id, library_id, last_played_at desc);
create index if not exists idx_user_media_state_favorites
  on public.user_media_state(user_id, library_id, is_favorite)
  where is_favorite = true;

create table if not exists public.playback_sessions (
  id uuid primary key default gen_random_uuid(),
  library_id uuid not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  media_item_id uuid not null,
  source public.playback_source not null default 'web',
  device_label text,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  last_position_ms bigint not null default 0 check (last_position_ms >= 0),
  listened_ms bigint not null default 0 check (listened_ms >= 0),
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (media_item_id, library_id)
    references public.media_items(id, library_id) on delete cascade,
  check (ended_at is null or ended_at >= started_at)
);
create index if not exists idx_playback_sessions_user_time
  on public.playback_sessions(user_id, library_id, started_at desc);
create index if not exists idx_playback_sessions_item
  on public.playback_sessions(media_item_id, user_id, started_at desc);

-- Append-only behavioural events; do not insert a heartbeat every second.
create table if not exists public.playback_events (
  id uuid primary key default gen_random_uuid(),
  library_id uuid not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  media_item_id uuid not null,
  session_id uuid references public.playback_sessions(id) on delete set null,
  event_type public.playback_event_type not null,
  position_ms bigint check (position_ms is null or position_ms >= 0),
  listened_ms bigint check (listened_ms is null or listened_ms >= 0),
  event_metadata jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now(),
  foreign key (media_item_id, library_id)
    references public.media_items(id, library_id) on delete cascade
);
create index if not exists idx_playback_events_user_time
  on public.playback_events(user_id, library_id, occurred_at desc);
create index if not exists idx_playback_events_item_type
  on public.playback_events(media_item_id, event_type, occurred_at desc);

-- Utility functions and triggers --------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.assert_media_item_kind()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  expected_kind public.media_kind;
begin
  select mi.kind into expected_kind
  from public.media_items mi
  where mi.id = new.media_item_id and mi.library_id = new.library_id;

  if expected_kind is null then
    raise exception 'Media item % does not exist in library %', new.media_item_id, new.library_id;
  end if;

  if tg_table_name = 'tracks' and expected_kind <> 'track' then
    raise exception 'tracks requires media_items.kind = track';
  elsif tg_table_name = 'movies' and expected_kind <> 'movie' then
    raise exception 'movies requires media_items.kind = movie';
  elsif tg_table_name = 'series' and expected_kind <> 'series' then
    raise exception 'series requires media_items.kind = series';
  elsif tg_table_name = 'episodes' and expected_kind <> 'episode' then
    raise exception 'episodes requires media_items.kind = episode';
  end if;
  return new;
end;
$$;

create or replace function public.validate_playlist_item_mode()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_mode public.playlist_content_mode;
  v_kind public.media_kind;
begin
  select p.content_mode into v_mode
  from public.playlists p
  where p.id = new.playlist_id and p.library_id = new.library_id;

  select mi.kind into v_kind
  from public.media_items mi
  where mi.id = new.media_item_id and mi.library_id = new.library_id;

  if v_mode = 'music' and v_kind <> 'track' then
    raise exception 'A music playlist can contain tracks only';
  elsif v_mode = 'video' and v_kind not in ('movie', 'series', 'episode') then
    raise exception 'A video playlist can contain movies, series or episodes only';
  end if;
  return new;
end;
$$;

create or replace function public.is_library_member(p_library_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.library_members lm
    where lm.library_id = p_library_id
      and lm.user_id = (select auth.uid())
  );
$$;

create or replace function public.has_library_role(
  p_library_id uuid,
  p_allowed_roles public.library_role[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.library_members lm
    where lm.library_id = p_library_id
      and lm.user_id = (select auth.uid())
      and lm.role = any(p_allowed_roles)
  );
$$;

create or replace function public.record_playback_event(
  p_library_id uuid,
  p_media_item_id uuid,
  p_event_type public.playback_event_type,
  p_session_id uuid default null,
  p_position_ms bigint default null,
  p_listened_ms bigint default null,
  p_event_metadata jsonb default '{}'::jsonb,
  p_occurred_at timestamptz default now()
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_event_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_library_member(p_library_id) then
    raise exception 'Library access denied';
  end if;

  if p_session_id is not null and not exists (
    select 1 from public.playback_sessions ps
    where ps.id = p_session_id
      and ps.user_id = v_user_id
      and ps.library_id = p_library_id
      and ps.media_item_id = p_media_item_id
  ) then
    raise exception 'Playback session not found for this user and media item';
  end if;

  insert into public.playback_events (
    library_id, user_id, media_item_id, session_id, event_type,
    position_ms, listened_ms, event_metadata, occurred_at
  ) values (
    p_library_id, v_user_id, p_media_item_id, p_session_id, p_event_type,
    p_position_ms, p_listened_ms, coalesce(p_event_metadata, '{}'::jsonb),
    coalesce(p_occurred_at, now())
  ) returning id into v_event_id;

  return v_event_id;
end;
$$;

-- Type integrity triggers ----------------------------------------------------
create trigger trg_tracks_kind before insert or update on public.tracks
for each row execute function public.assert_media_item_kind();
create trigger trg_movies_kind before insert or update on public.movies
for each row execute function public.assert_media_item_kind();
create trigger trg_series_kind before insert or update on public.series
for each row execute function public.assert_media_item_kind();
create trigger trg_episodes_kind before insert or update on public.episodes
for each row execute function public.assert_media_item_kind();
create trigger trg_playlist_item_mode before insert or update on public.playlist_items
for each row execute function public.validate_playlist_item_mode();

-- New-user and library-owner triggers ---------------------------------------
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_auth_user();

-- Backfill profiles when installing this schema into a project with existing users.
insert into public.profiles (id, display_name)
select
  u.id,
  coalesce(nullif(u.raw_user_meta_data ->> 'display_name', ''),
           nullif(u.raw_user_meta_data ->> 'full_name', ''),
           split_part(coalesce(u.email, ''), '@', 1))
from auth.users u
on conflict (id) do nothing;

create trigger trg_library_owner_membership
after insert on public.media_libraries
for each row execute function public.add_library_owner_membership();

-- updated_at triggers --------------------------------------------------------
create trigger trg_profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();
create trigger trg_libraries_updated_at before update on public.media_libraries for each row execute function public.set_updated_at();
create trigger trg_drive_connections_updated_at before update on public.drive_connections for each row execute function public.set_updated_at();
create trigger trg_media_files_updated_at before update on public.media_files for each row execute function public.set_updated_at();
create trigger trg_media_items_updated_at before update on public.media_items for each row execute function public.set_updated_at();
create trigger trg_artists_updated_at before update on public.artists for each row execute function public.set_updated_at();
create trigger trg_albums_updated_at before update on public.albums for each row execute function public.set_updated_at();
create trigger trg_playlists_updated_at before update on public.playlists for each row execute function public.set_updated_at();
create trigger trg_user_media_state_updated_at before update on public.user_media_state for each row execute function public.set_updated_at();
create trigger trg_playback_sessions_updated_at before update on public.playback_sessions for each row execute function public.set_updated_at();

-- Indexes for catalogue and search -------------------------------------------
create index if not exists idx_media_items_library_kind
  on public.media_items(library_id, kind, title);
create index if not exists idx_media_items_release_year
  on public.media_items(library_id, release_year desc);
create index if not exists idx_media_items_search
  on public.media_items using gin(search_vector);
create index if not exists idx_media_files_library_status
  on public.media_files(library_id, status, file_kind);
create index if not exists idx_media_files_drive_parent
  on public.media_files(drive_connection_id, drive_parent_id);
create index if not exists idx_media_files_modified
  on public.media_files(drive_connection_id, drive_modified_at desc);
create index if not exists idx_track_artists_artist
  on public.track_artists(artist_id, track_id);
create index if not exists idx_album_artists_artist
  on public.album_artists(artist_id, album_id);
create index if not exists idx_media_genres_item
  on public.media_item_genres(media_item_id, genre_id);
create index if not exists idx_seasons_series
  on public.seasons(series_id, season_number);
create index if not exists idx_episodes_season
  on public.episodes(season_id, episode_number);
create index if not exists idx_sync_runs_library
  on public.sync_runs(library_id, started_at desc);

-- Row Level Security ---------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.media_libraries enable row level security;
alter table public.library_members enable row level security;
alter table public.drive_connections enable row level security;
alter table public.drive_sync_state enable row level security;
alter table public.sync_runs enable row level security;

create policy profiles_select_self_or_library_member on public.profiles
for select to authenticated
using (
  id = (select auth.uid()) or exists (
    select 1 from public.library_members lm
    where lm.user_id = profiles.id
      and public.is_library_member(lm.library_id)
  )
);
create policy profiles_update_self on public.profiles
for update to authenticated using (id = (select auth.uid()))
with check (id = (select auth.uid()));

create policy libraries_select_member on public.media_libraries
for select to authenticated using (public.is_library_member(id));
create policy libraries_insert_owner on public.media_libraries
for insert to authenticated with check (owner_id = (select auth.uid()));
create policy libraries_update_owner on public.media_libraries
for update to authenticated using (owner_id = (select auth.uid()))
with check (owner_id = (select auth.uid()));
create policy libraries_delete_owner on public.media_libraries
for delete to authenticated using (owner_id = (select auth.uid()));

create policy library_members_select_member on public.library_members
for select to authenticated using (public.is_library_member(library_id));
create policy library_members_insert_owner on public.library_members
for insert to authenticated
with check (
  role <> 'owner' and
  public.has_library_role(library_id, array['owner']::public.library_role[])
);
create policy library_members_update_owner on public.library_members
for update to authenticated
using (
  role <> 'owner' and
  public.has_library_role(library_id, array['owner']::public.library_role[])
)
with check (
  role <> 'owner' and
  public.has_library_role(library_id, array['owner']::public.library_role[])
);
create policy library_members_delete_owner on public.library_members
for delete to authenticated
using (
  role <> 'owner' and
  public.has_library_role(library_id, array['owner']::public.library_role[])
);

create policy drive_connections_select_managers on public.drive_connections
for select to authenticated
using (public.has_library_role(library_id, array['owner', 'editor']::public.library_role[]));
create policy drive_connections_insert_owner on public.drive_connections
for insert to authenticated
with check (
  connected_by = (select auth.uid()) and
  public.has_library_role(library_id, array['owner']::public.library_role[])
);
create policy drive_connections_update_owner on public.drive_connections
for update to authenticated
using (public.has_library_role(library_id, array['owner']::public.library_role[]))
with check (public.has_library_role(library_id, array['owner']::public.library_role[]));
create policy drive_connections_delete_owner on public.drive_connections
for delete to authenticated
using (public.has_library_role(library_id, array['owner']::public.library_role[]));

-- Page tokens and worker sync state are service-role only.
create policy sync_runs_select_managers on public.sync_runs
for select to authenticated
using (public.has_library_role(library_id, array['owner', 'editor']::public.library_role[]));

-- Standard catalogue tables all contain library_id. Members read; owner/editor write.
do $$
declare
  t text;
  standard_tables text[] := array[
    'media_files', 'media_items', 'media_item_files', 'media_file_streams',
    'artists', 'albums', 'tracks', 'album_artists', 'track_artists',
    'album_tracks', 'genres', 'media_item_genres', 'movies', 'series',
    'seasons', 'episodes', 'people', 'media_item_credits'
  ];
begin
  foreach t in array standard_tables loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.is_library_member(library_id))',
      t || '_select_member', t
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (public.has_library_role(library_id, array[''owner'', ''editor'']::public.library_role[]))',
      t || '_insert_editor', t
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using (public.has_library_role(library_id, array[''owner'', ''editor'']::public.library_role[])) with check (public.has_library_role(library_id, array[''owner'', ''editor'']::public.library_role[]))',
      t || '_update_editor', t
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated using (public.has_library_role(library_id, array[''owner'', ''editor'']::public.library_role[]))',
      t || '_delete_editor', t
    );
  end loop;
end $$;

-- Playlists: a private playlist is visible only to its owner; library playlists
-- are visible to all library members. Only the playlist owner edits its list.
alter table public.playlists enable row level security;
alter table public.playlist_items enable row level security;
create policy playlists_select_accessible on public.playlists
for select to authenticated
using (
  public.is_library_member(library_id) and
  (visibility = 'library' or owner_id = (select auth.uid()))
);
create policy playlists_insert_self on public.playlists
for insert to authenticated
with check (
  owner_id = (select auth.uid()) and
  public.is_library_member(library_id)
);
create policy playlists_update_owner on public.playlists
for update to authenticated
using (owner_id = (select auth.uid()) and public.is_library_member(library_id))
with check (owner_id = (select auth.uid()) and public.is_library_member(library_id));
create policy playlists_delete_owner on public.playlists
for delete to authenticated
using (owner_id = (select auth.uid()) and public.is_library_member(library_id));

create policy playlist_items_select_accessible on public.playlist_items
for select to authenticated
using (
  exists (
    select 1 from public.playlists p
    where p.id = public.playlist_items.playlist_id and p.library_id = public.playlist_items.library_id
      and public.is_library_member(p.library_id)
      and (p.visibility = 'library' or p.owner_id = (select auth.uid()))
  )
);
create policy playlist_items_insert_owner on public.playlist_items
for insert to authenticated
with check (
  exists (
    select 1 from public.playlists p
    where p.id = public.playlist_items.playlist_id and p.library_id = public.playlist_items.library_id
      and p.owner_id = (select auth.uid())
  )
);
create policy playlist_items_update_owner on public.playlist_items
for update to authenticated
using (
  exists (
    select 1 from public.playlists p
    where p.id = public.playlist_items.playlist_id and p.library_id = public.playlist_items.library_id
      and p.owner_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1 from public.playlists p
    where p.id = public.playlist_items.playlist_id and p.library_id = public.playlist_items.library_id
      and p.owner_id = (select auth.uid())
  )
);
create policy playlist_items_delete_owner on public.playlist_items
for delete to authenticated
using (
  exists (
    select 1 from public.playlists p
    where p.id = public.playlist_items.playlist_id and p.library_id = public.playlist_items.library_id
      and p.owner_id = (select auth.uid())
  )
);

-- Per-user state is private to that user, even inside a shared library.
alter table public.user_media_state enable row level security;
create policy user_media_state_select_self on public.user_media_state
for select to authenticated
using (user_id = (select auth.uid()) and public.is_library_member(library_id));
create policy user_media_state_insert_self on public.user_media_state
for insert to authenticated
with check (user_id = (select auth.uid()) and public.is_library_member(library_id));
create policy user_media_state_update_self on public.user_media_state
for update to authenticated
using (user_id = (select auth.uid()) and public.is_library_member(library_id))
with check (user_id = (select auth.uid()) and public.is_library_member(library_id));
create policy user_media_state_delete_self on public.user_media_state
for delete to authenticated
using (user_id = (select auth.uid()) and public.is_library_member(library_id));

-- Playback history is private to each account.
alter table public.playback_sessions enable row level security;
alter table public.playback_events enable row level security;
create policy playback_sessions_select_self on public.playback_sessions
for select to authenticated
using (user_id = (select auth.uid()) and public.is_library_member(library_id));
create policy playback_sessions_insert_self on public.playback_sessions
for insert to authenticated
with check (user_id = (select auth.uid()) and public.is_library_member(library_id));
create policy playback_sessions_update_self on public.playback_sessions
for update to authenticated
using (user_id = (select auth.uid()) and public.is_library_member(library_id))
with check (user_id = (select auth.uid()) and public.is_library_member(library_id));
create policy playback_sessions_delete_self on public.playback_sessions
for delete to authenticated
using (user_id = (select auth.uid()) and public.is_library_member(library_id));

create policy playback_events_select_self on public.playback_events
for select to authenticated
using (user_id = (select auth.uid()) and public.is_library_member(library_id));
create policy playback_events_insert_self on public.playback_events
for insert to authenticated
with check (
  user_id = (select auth.uid()) and
  public.is_library_member(library_id) and
  (session_id is null or exists (
    select 1 from public.playback_sessions ps
    where ps.id = playback_events.session_id
      and ps.user_id = (select auth.uid())
      and ps.library_id = playback_events.library_id
      and ps.media_item_id = playback_events.media_item_id
  ))
);

-- Supabase Storage: private artwork/thumbnail bucket (not media originals).
-- Store object paths as <library_uuid>/<entity>/<filename> in *_path columns.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'media-artwork', 'media-artwork', false, 10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy media_artwork_select_library_members on storage.objects
for select to authenticated
using (
  bucket_id = 'media-artwork' and exists (
    select 1 from public.media_libraries ml
    where ml.id::text = split_part(storage.objects.name, '/', 1)
      and public.is_library_member(ml.id)
  )
);
create policy media_artwork_insert_editors on storage.objects
for insert to authenticated
with check (
  bucket_id = 'media-artwork' and exists (
    select 1 from public.media_libraries ml
    where ml.id::text = split_part(storage.objects.name, '/', 1)
      and public.has_library_role(ml.id, array['owner', 'editor']::public.library_role[])
  )
);
create policy media_artwork_update_editors on storage.objects
for update to authenticated
using (
  bucket_id = 'media-artwork' and exists (
    select 1 from public.media_libraries ml
    where ml.id::text = split_part(storage.objects.name, '/', 1)
      and public.has_library_role(ml.id, array['owner', 'editor']::public.library_role[])
  )
)
with check (
  bucket_id = 'media-artwork' and exists (
    select 1 from public.media_libraries ml
    where ml.id::text = split_part(storage.objects.name, '/', 1)
      and public.has_library_role(ml.id, array['owner', 'editor']::public.library_role[])
  )
);
create policy media_artwork_delete_editors on storage.objects
for delete to authenticated
using (
  bucket_id = 'media-artwork' and exists (
    select 1 from public.media_libraries ml
    where ml.id::text = split_part(storage.objects.name, '/', 1)
      and public.has_library_role(ml.id, array['owner', 'editor']::public.library_role[])
  )
);

-- Privileges -----------------------------------------------------------------
revoke all on public.drive_sync_state from anon, authenticated;
grant all on public.drive_sync_state to service_role;
grant select on public.sync_runs to authenticated;
grant all on public.sync_runs to service_role;

-- Reset default table grants, then re-grant only the operations each role needs.
revoke all on all tables in schema public from anon, authenticated;

-- Profile, library and membership permissions.
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.media_libraries to authenticated;
grant select, insert, update, delete on public.library_members to authenticated;
grant select, insert, update, delete on public.drive_connections to authenticated;

-- Catalogue tables. Physical Drive identifiers stay backend-only: authenticated
-- clients can read safe technical/display fields from media_files, but cannot
-- select drive_file_id, drive_parent_id, drive_connection_id or mutate file rows.
revoke all on public.media_files from anon, authenticated;
grant select (
  id, library_id, file_name, mime_type, extension, file_kind, size_bytes,
  status, duration_ms, container_format, audio_codec, video_codec,
  audio_bitrate_kbps, video_width, video_height, frame_rate, sample_rate_hz,
  channels, technical_metadata, last_seen_at,
  last_verified_at, created_at, updated_at
) on public.media_files to authenticated;

grant select, insert, update, delete on
  public.media_items, public.media_item_files,
  public.media_file_streams, public.artists, public.albums, public.tracks,
  public.album_artists, public.track_artists, public.album_tracks,
  public.genres, public.media_item_genres, public.movies, public.series,
  public.seasons, public.episodes, public.people, public.media_item_credits
  to authenticated;

-- User data tables.
grant select, insert, update, delete on
  public.playlists, public.playlist_items, public.user_media_state,
  public.playback_sessions to authenticated;
grant select, insert on public.playback_events to authenticated;

-- Private integration service has privileged access for ingestion/sync. Keep its key server-only.
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- Restrict execution of privileged helpers. RLS invokes these as needed.
revoke all on function public.handle_new_auth_user() from public, anon, authenticated;
revoke all on function public.add_library_owner_membership() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.assert_media_item_kind() from public, anon, authenticated;
revoke all on function public.validate_playlist_item_mode() from public, anon, authenticated;
revoke all on function public.is_library_member(uuid) from public, anon;
revoke all on function public.has_library_role(uuid, public.library_role[]) from public, anon;
grant execute on function public.is_library_member(uuid) to authenticated;
grant execute on function public.has_library_role(uuid, public.library_role[]) to authenticated;
revoke all on function public.record_playback_event(uuid, uuid, public.playback_event_type, uuid, bigint, bigint, jsonb, timestamptz) from public, anon;
grant execute on function public.record_playback_event(uuid, uuid, public.playback_event_type, uuid, bigint, bigint, jsonb, timestamptz) to authenticated;


-- ============================================================================
-- ZENDA RPC FUNCTIONS (Mobile-First, SECURITY DEFINER, Atomic Transactions)
-- ============================================================================

-- 1. Auto-onboarding: obtiene o inicializa la biblioteca personal del usuario
create or replace function public.get_or_create_user_library(p_name text default 'Mi Biblioteca')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_lib_id uuid;
  v_lib_name text;
  v_role public.library_role;
begin
  if v_user_id is null then
    raise exception 'Usuario no autenticado';
  end if;

  select ml.id, ml.name, lm.role
  into v_lib_id, v_lib_name, v_role
  from public.media_libraries ml
  join public.library_members lm on lm.library_id = ml.id
  where lm.user_id = v_user_id and ml.is_active = true
  order by (case when lm.role = 'owner' then 0 when lm.role = 'editor' then 1 else 2 end), ml.created_at asc
  limit 1;

  if v_lib_id is not null then
    return jsonb_build_object('library_id', v_lib_id, 'name', v_lib_name, 'role', v_role, 'is_new', false);
  end if;

  insert into public.media_libraries (name, description, owner_id)
  values (coalesce(nullif(trim(p_name), ''), 'Mi Biblioteca'), 'Biblioteca personal Agüií', v_user_id)
  returning id, name into v_lib_id, v_lib_name;

  return jsonb_build_object('library_id', v_lib_id, 'name', v_lib_name, 'role', 'owner'::public.library_role, 'is_new', true);
end;
$$;

-- 2. Reproduccion segura: entrega drive_file_id unicamente tras validar membresia
create or replace function public.get_media_playback_info(p_media_item_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_library_id uuid;
  v_drive_file_id text;
  v_mime_type text;
  v_file_name text;
  v_duration_ms bigint;
  v_status public.media_file_status;
begin
  if v_user_id is null then
    raise exception 'Usuario no autenticado';
  end if;

  select mi.library_id into v_library_id
  from public.media_items mi
  where mi.id = p_media_item_id;

  if v_library_id is null then
    raise exception 'Elemento multimedia no encontrado';
  end if;

  if not public.is_library_member(v_library_id) then
    raise exception 'Acceso denegado a la biblioteca';
  end if;

  select mf.drive_file_id, mf.mime_type, mf.file_name, mf.duration_ms, mf.status
  into v_drive_file_id, v_mime_type, v_file_name, v_duration_ms, v_status
  from public.media_item_files mif
  join public.media_files mf on mf.id = mif.media_file_id
  where mif.media_item_id = p_media_item_id
  order by (case when mif.role = 'primary' then 0 else 1 end), mif.position
  limit 1;

  if v_drive_file_id is null then
    raise exception 'No se encontro archivo reproducible para este elemento';
  end if;

  return jsonb_build_object(
    'media_item_id', p_media_item_id,
    'drive_file_id', v_drive_file_id,
    'mime_type', v_mime_type,
    'file_name', v_file_name,
    'duration_ms', v_duration_ms,
    'status', v_status
  );
end;
$$;

-- 3. Ingesta transaccional de pista escaneada (crea artista, album, pista y archivo en 1 llamada)
create or replace function public.upsert_scanned_track(
  p_library_id uuid,
  p_drive_connection_id uuid,
  p_drive_file_id text,
  p_drive_parent_id text,
  p_file_name text,
  p_mime_type text,
  p_extension text,
  p_size_bytes bigint,
  p_artist_name text,
  p_album_title text,
  p_album_year smallint default null,
  p_track_title text default null,
  p_track_number smallint default 1,
  p_disc_number smallint default 1,
  p_duration_ms bigint default null,
  p_artwork_url text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_artist_id uuid;
  v_album_id uuid;
  v_item_id uuid;
  v_file_id uuid;
  v_final_title text;
begin
  if v_user_id is null then
    raise exception 'Usuario no autenticado';
  end if;

  if not public.has_library_role(p_library_id, array['owner', 'editor']::public.library_role[]) then
    raise exception 'Permiso denegado para editar la biblioteca';
  end if;

  v_final_title := coalesce(nullif(trim(p_track_title), ''), p_file_name);

  -- A. Artista
  insert into public.artists (library_id, name)
  values (p_library_id, coalesce(nullif(trim(p_artist_name), ''), 'Artista Desconocido'))
  on conflict (library_id, lower(name)) do update set updated_at = now()
  returning id into v_artist_id;

  -- B. Album
  insert into public.albums (library_id, title, release_year, cover_path)
  values (
    p_library_id,
    coalesce(nullif(trim(p_album_title), ''), 'Album Desconocido'),
    p_album_year,
    p_artwork_url
  )
  on conflict (library_id, lower(title)) do update set
    release_year = coalesce(excluded.release_year, public.albums.release_year),
    cover_path = coalesce(public.albums.cover_path, excluded.cover_path),
    updated_at = now()
  returning id into v_album_id;

  -- Enlazar artista al album
  insert into public.album_artists (library_id, album_id, artist_id, credit_role)
  values (p_library_id, v_album_id, v_artist_id, 'primary')
  on conflict (album_id, artist_id, credit_role) do nothing;

  -- C. Archivo fisico en Drive
  insert into public.media_files (
    library_id, drive_connection_id, drive_file_id, drive_parent_id,
    file_name, mime_type, extension, file_kind, size_bytes,
    status, duration_ms
  ) values (
    p_library_id, p_drive_connection_id, p_drive_file_id, p_drive_parent_id,
    p_file_name, p_mime_type, p_extension, 'audio', p_size_bytes,
    'ready', p_duration_ms
  )
  on conflict (drive_connection_id, drive_file_id) do update set
    file_name = excluded.file_name,
    size_bytes = excluded.size_bytes,
    duration_ms = coalesce(excluded.duration_ms, public.media_files.duration_ms),
    status = 'ready',
    last_seen_at = now(),
    updated_at = now()
  returning id into v_file_id;

  -- D. Item logico (media_items)
  insert into public.media_items (
    library_id, kind, title, release_year, duration_ms, artwork_path, created_by
  ) values (
    p_library_id, 'track', v_final_title, p_album_year, p_duration_ms, p_artwork_url, v_user_id
  )
  returning id into v_item_id;

  -- E. Detalle de Track
  insert into public.tracks (media_item_id, library_id)
  values (v_item_id, p_library_id)
  on conflict (media_item_id, library_id) do nothing;

  -- F. Enlace Track <-> Artista
  insert into public.track_artists (library_id, track_id, artist_id, credit_role)
  values (p_library_id, v_item_id, v_artist_id, 'primary')
  on conflict (track_id, artist_id, credit_role) do nothing;

  -- G. Enlace Album <-> Track
  insert into public.album_tracks (library_id, album_id, track_id, disc_number, track_number)
  values (p_library_id, v_album_id, v_item_id, coalesce(p_disc_number, 1), coalesce(p_track_number, 1))
  on conflict (album_id, disc_number, track_number) do update set track_id = excluded.track_id;

  -- H. Enlace Item <-> Archivo fisico
  insert into public.media_item_files (library_id, media_item_id, media_file_id, role, is_default)
  values (p_library_id, v_item_id, v_file_id, 'primary', true)
  on conflict (media_item_id, media_file_id, role) do nothing;

  return jsonb_build_object(
    'success', true,
    'media_item_id', v_item_id,
    'media_file_id', v_file_id,
    'album_id', v_album_id,
    'artist_id', v_artist_id
  );
end;
$$;

-- Permisos sobre las nuevas funciones
grant execute on function public.get_or_create_user_library(text) to authenticated;
grant execute on function public.get_media_playback_info(uuid) to authenticated;
grant execute on function public.upsert_scanned_track(uuid, uuid, text, text, text, text, text, bigint, text, text, smallint, text, smallint, smallint, bigint, text) to authenticated;

-- 4. Ingesta transaccional de Película (Zenda Blueprint)
create or replace function public.upsert_scanned_movie(
  p_library_id uuid,
  p_drive_connection_id uuid,
  p_drive_file_id text,
  p_drive_parent_id text,
  p_file_name text,
  p_mime_type text,
  p_size_bytes bigint,
  p_title text,
  p_release_year smallint default null,
  p_overview text default null,
  p_poster_url text default null,
  p_backdrop_url text default null,
  p_duration_minutes integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_item_id uuid;
  v_file_id uuid;
begin
  if v_user_id is null then
    raise exception 'Usuario no autenticado';
  end if;

  if not public.has_library_role(p_library_id, array['owner', 'editor']::public.library_role[]) then
    raise exception 'Permiso denegado para editar la biblioteca';
  end if;

  -- A. Archivo fisico en Drive
  insert into public.media_files (
    library_id, drive_connection_id, drive_file_id, drive_parent_id,
    file_name, mime_type, extension, file_kind, size_bytes,
    status, duration_ms
  ) values (
    p_library_id, p_drive_connection_id, p_drive_file_id, p_drive_parent_id,
    p_file_name, p_mime_type, 'video', 'video', p_size_bytes,
    'ready', coalesce(p_duration_minutes * 60000, null)
  )
  on conflict (drive_connection_id, drive_file_id) do update set
    file_name = excluded.file_name,
    size_bytes = excluded.size_bytes,
    status = 'ready',
    last_seen_at = now(),
    updated_at = now()
  returning id into v_file_id;

  -- B. Item logico (media_items)
  insert into public.media_items (
    library_id, kind, title, release_year, duration_ms, artwork_path, created_by
  ) values (
    p_library_id, 'movie', coalesce(nullif(trim(p_title), ''), p_file_name),
    p_release_year, coalesce(p_duration_minutes * 60000, null), p_poster_url, v_user_id
  )
  returning id into v_item_id;

  -- C. Detalle de pelicula
  insert into public.movies (
    media_item_id, library_id, overview, poster_path, backdrop_path, duration_minutes
  ) values (
    v_item_id, p_library_id, p_overview, p_poster_url, p_backdrop_url, p_duration_minutes
  )
  on conflict (media_item_id, library_id) do update set
    overview = coalesce(excluded.overview, public.movies.overview),
    poster_path = coalesce(excluded.poster_path, public.movies.poster_path),
    backdrop_path = coalesce(excluded.backdrop_path, public.movies.backdrop_path);

  -- D. Enlace Item <-> Archivo fisico
  insert into public.media_item_files (library_id, media_item_id, media_file_id, role, is_default)
  values (p_library_id, v_item_id, v_file_id, 'primary', true)
  on conflict (media_item_id, media_file_id, role) do nothing;

  return jsonb_build_object(
    'success', true,
    'media_item_id', v_item_id,
    'media_file_id', v_file_id
  );
end;
$$;

-- 5. Ingesta transaccional de Episodio de Serie (Zenda Blueprint)
create or replace function public.upsert_scanned_series_episode(
  p_library_id uuid,
  p_drive_connection_id uuid,
  p_drive_file_id text,
  p_drive_parent_id text,
  p_file_name text,
  p_mime_type text,
  p_size_bytes bigint,
  p_series_title text,
  p_series_overview text default null,
  p_series_poster text default null,
  p_season_number smallint default 1,
  p_episode_number smallint default 1,
  p_episode_title text default null,
  p_episode_overview text default null,
  p_still_url text default null,
  p_duration_minutes integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_series_item_id uuid;
  v_season_id uuid;
  v_episode_item_id uuid;
  v_file_id uuid;
  v_final_ep_title text;
begin
  if v_user_id is null then
    raise exception 'Usuario no autenticado';
  end if;

  if not public.has_library_role(p_library_id, array['owner', 'editor']::public.library_role[]) then
    raise exception 'Permiso denegado para editar la biblioteca';
  end if;

  v_final_ep_title := coalesce(nullif(trim(p_episode_title), ''), 'Episodio ' || coalesce(p_episode_number, 1));

  -- A. Archivo fisico en Drive
  insert into public.media_files (
    library_id, drive_connection_id, drive_file_id, drive_parent_id,
    file_name, mime_type, extension, file_kind, size_bytes,
    status, duration_ms
  ) values (
    p_library_id, p_drive_connection_id, p_drive_file_id, p_drive_parent_id,
    p_file_name, p_mime_type, 'video', 'video', p_size_bytes,
    'ready', coalesce(p_duration_minutes * 60000, null)
  )
  on conflict (drive_connection_id, drive_file_id) do update set
    file_name = excluded.file_name,
    size_bytes = excluded.size_bytes,
    status = 'ready',
    last_seen_at = now(),
    updated_at = now()
  returning id into v_file_id;

  -- B. Serie en media_items
  select id into v_series_item_id
  from public.media_items
  where library_id = p_library_id and kind = 'series' and lower(title) = lower(trim(p_series_title))
  limit 1;

  if v_series_item_id is null then
    insert into public.media_items (
      library_id, kind, title, artwork_path, created_by
    ) values (
      p_library_id, 'series', coalesce(nullif(trim(p_series_title), ''), 'Serie Desconocida'), p_series_poster, v_user_id
    ) returning id into v_series_item_id;

    insert into public.series (media_item_id, library_id, overview, poster_path)
    values (v_series_item_id, p_library_id, p_series_overview, p_series_poster)
    on conflict (media_item_id, library_id) do nothing;
  end if;

  -- C. Temporada en seasons
  insert into public.seasons (series_id, library_id, season_number, title, poster_path)
  values (v_series_item_id, p_library_id, coalesce(p_season_number, 1), 'Temporada ' || coalesce(p_season_number, 1), p_series_poster)
  on conflict (series_id, season_number) do update set updated_at = now()
  returning id into v_season_id;

  -- D. Episodio en media_items
  insert into public.media_items (
    library_id, kind, title, duration_ms, artwork_path, created_by
  ) values (
    p_library_id, 'episode', v_final_ep_title, coalesce(p_duration_minutes * 60000, null), p_still_url, v_user_id
  ) returning id into v_episode_item_id;

  -- E. Detalle del episodio
  insert into public.episodes (
    media_item_id, library_id, season_id, episode_number, duration_minutes, overview, still_path
  ) values (
    v_episode_item_id, p_library_id, v_season_id, coalesce(p_episode_number, 1), p_duration_minutes, p_episode_overview, p_still_url
  )
  on conflict (season_id, episode_number) do update set
    overview = coalesce(excluded.overview, public.episodes.overview),
    still_path = coalesce(excluded.still_path, public.episodes.still_path);

  -- F. Enlace Episodio <-> Archivo fisico
  insert into public.media_item_files (library_id, media_item_id, media_file_id, role, is_default)
  values (p_library_id, v_episode_item_id, v_file_id, 'primary', true)
  on conflict (media_item_id, media_file_id, role) do nothing;

  return jsonb_build_object(
    'success', true,
    'series_id', v_series_item_id,
    'season_id', v_season_id,
    'episode_id', v_episode_item_id,
    'media_file_id', v_file_id
  );
end;
$$;

grant execute on function public.upsert_scanned_movie(uuid, uuid, text, text, text, text, bigint, text, smallint, text, text, text, integer) to authenticated;
grant execute on function public.upsert_scanned_series_episode(uuid, uuid, text, text, text, text, bigint, text, text, text, smallint, smallint, text, text, text, integer) to authenticated;

commit;

-- ============================================================================
-- INITIAL SETUP EXAMPLE (run separately after creating/signing in a user):
--
-- insert into public.media_libraries (name, description, owner_id)
-- values ('Mi biblioteca', 'Música y vídeo personal', auth.uid());
--
-- The owner membership is created automatically by a trigger.
-- Then connect Drive through the private integration service OAuth flow and insert the resulting
-- drive_connections metadata row. Store OAuth refresh tokens outside public DB.
-- ============================================================================
