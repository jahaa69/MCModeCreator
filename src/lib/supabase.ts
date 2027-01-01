// Bibliothèque communautaire et store : Supabase (voir supabase/schema.sql)
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { ModProject, Preset } from '../types';
import { codeCounts, projectCode } from './codeSafety';

// Store communautaire commun, fixé dans l'application (non modifiable par l'utilisateur).
// Clé « publishable » : publique par conception, la sécurité repose sur les règles RLS (supabase/schema.sql).
const SUPABASE_URL = 'https://dphmfngpzpapvxjxkluq.supabase.co';
const SUPABASE_KEY = 'sb_publishable_ei2z8K20AiTfNHTrvAWocw_pIu_JV3d';

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!client) client = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, storageKey: 'mcmodcreator-auth' } });
  return client;
}

export interface RemoteMod {
  id: string;
  owner_id: string;
  owner_name: string | null;
  name: string;
  mod_id: string;
  description: string;
  mc_version: string;
  loader: string;
  version: string;
  tags: string[];
  icon: string | null;
  visibility: 'public' | 'private';
  downloads: number;
  github_url: string | null;
  jar_path: string | null;
  element_counts: Record<string, number>;
  created_at: string;
  updated_at: string;
}

export interface RemoteVersion { id: string; mod_id: string; version: string; changelog: string; mc_version: string; loader: string; jar_path: string | null; created_at: string }

export async function currentUser(sb: SupabaseClient): Promise<User | null> {
  const { data } = await sb.auth.getUser();
  return data.user;
}

// nombre d'éléments par type + compteurs de cartes en code (badge « Java libre » du store)
const counts = (p: ModProject) => ({ ...p.elements.reduce<Record<string, number>>((acc, e) => ({ ...acc, [e.type]: (acc[e.type] || 0) + 1 }), {}), ...codeCounts(projectCode(p)) });

export async function listMods(sb: SupabaseClient, opts: { search?: string; mine?: boolean; loader?: string; mc?: string; sort?: 'recent' | 'popular' } = {}) {
  let q = sb.from('mods').select('id,owner_id,owner_name,name,mod_id,description,mc_version,loader,version,tags,icon,visibility,downloads,github_url,jar_path,element_counts,created_at,updated_at');
  if (opts.mine) {
    const u = await currentUser(sb);
    if (!u) return [];
    q = q.eq('owner_id', u.id);
  } else q = q.eq('visibility', 'public');
  if (opts.search) q = q.or(`name.ilike.%${opts.search.replace(/[%,()]/g, '')}%,description.ilike.%${opts.search.replace(/[%,()]/g, '')}%`);
  if (opts.loader) q = q.eq('loader', opts.loader);
  if (opts.mc) q = q.eq('mc_version', opts.mc);
  q = opts.sort === 'popular' ? q.order('downloads', { ascending: false }) : q.order('updated_at', { ascending: false });
  const { data, error } = await q.limit(100);
  if (error) throw error;
  return data as RemoteMod[];
}

export async function getModProject(sb: SupabaseClient, id: string): Promise<ModProject> {
  const { data, error } = await sb.from('mods').select('project').eq('id', id).single();
  if (error) throw error;
  await sb.rpc('increment_downloads', { mod: id });
  return data.project as ModProject;
}

export async function listVersions(sb: SupabaseClient, modId: string) {
  const { data, error } = await sb.from('mod_versions').select('*').eq('mod_id', modId).order('created_at', { ascending: false });
  if (error) throw error;
  return data as RemoteVersion[];
}

/** Publie ou met à jour un mod (avec une nouvelle entrée de version et, si fourni, le .jar compilé). */
export async function publishMod(sb: SupabaseClient, p: ModProject, opts: { visibility: 'public' | 'private'; changelog: string; jarBase64?: string; jarName?: string }) {
  const user = await currentUser(sb);
  if (!user) throw new Error('Connectez-vous d’abord (onglet Store).');
  let jar_path: string | null = null;
  if (opts.jarBase64) {
    const bytes = Uint8Array.from(atob(opts.jarBase64), (c) => c.charCodeAt(0));
    jar_path = `${user.id}/${p.modId}/${p.version}/${opts.jarName || p.modId + '.jar'}`;
    const { error } = await sb.storage.from('mod-files').upload(jar_path, new Blob([bytes], { type: 'application/java-archive' }), { upsert: true });
    if (error) throw error;
  }
  const row = {
    owner_id: user.id,
    owner_name: (user.user_metadata as any)?.username || 'anonyme',
    name: p.name, mod_id: p.modId, description: p.description, mc_version: p.mcVersion, loader: p.loader, version: p.version,
    tags: p.tags || [], icon: p.icon || null, visibility: opts.visibility, github_url: p.github?.url || null,
    element_counts: counts(p), project: { ...p, remoteId: undefined }, updated_at: new Date().toISOString(),
    ...(jar_path ? { jar_path } : {}),
  };
  let id = p.remoteId;
  if (id) {
    const { error } = await sb.from('mods').update(row).eq('id', id);
    if (error) throw error;
  } else {
    const { data, error } = await sb.from('mods').insert(row).select('id').single();
    if (error) throw error;
    id = data.id as string;
  }
  const { error: vErr } = await sb.from('mod_versions').insert({ mod_id: id, version: p.version, changelog: opts.changelog, mc_version: p.mcVersion, loader: p.loader, jar_path, project: row.project });
  if (vErr) throw vErr;
  return id!;
}

export async function deleteRemoteMod(sb: SupabaseClient, id: string) {
  const { error } = await sb.from('mods').delete().eq('id', id);
  if (error) throw error;
}

export function jarUrl(sb: SupabaseClient, path: string) {
  return sb.storage.from('mod-files').getPublicUrl(path).data.publicUrl;
}

export async function listRemotePresets(sb: SupabaseClient) {
  const { data, error } = await sb.from('presets').select('*').eq('is_public', true).order('created_at', { ascending: false }).limit(200);
  if (error) throw error;
  return (data || []).map((r: any) => ({ ...(r.data as Preset), id: 'remote-' + r.id, remoteId: r.id, author: r.owner_name })) as Preset[];
}

export async function sharePreset(sb: SupabaseClient, preset: Preset) {
  const user = await currentUser(sb);
  if (!user) throw new Error('Connectez-vous d’abord (onglet Store).');
  const { error } = await sb.from('presets').insert({
    owner_id: user.id, owner_name: (user.user_metadata as any)?.username || 'anonyme', name: preset.name, description: preset.description,
    element_type: preset.type, data: preset, is_public: true,
  });
  if (error) throw error;
}
