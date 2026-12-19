import { supabase } from '../lib/supabase'
import type { Bundle, Changeover, Masters, MaterialWithCheck, Profile, Submission, UserRole, Line, Model, LineModel, Group } from '../types'

async function q<T>(p: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p
  if (error) throw new Error(error.message)
  return data as T
}
const one = <T,>(x: T | T[] | null | undefined): T | null => (Array.isArray(x) ? (x[0] ?? null) : (x ?? null))

export const api = {
  async getMe(uid: string) {
    const [profile, roles] = await Promise.all([
      q<Profile | null>(supabase.from('profiles').select('*').eq('id', uid).maybeSingle()),
      q<UserRole[]>(supabase.from('user_roles').select('role_name, group_id').eq('user_id', uid)),
    ])
    return { profile, roles }
  },

  async getMasters(): Promise<Masters> {
    const [lines, models, lineModels, groups] = await Promise.all([
      q<Line[]>(supabase.from('production_lines').select('*').eq('is_active', true).order('line_name')),
      q<Model[]>(supabase.from('models').select('*').eq('is_active', true).order('model_name')),
      q<LineModel[]>(supabase.from('line_models').select('*')),
      q<Group[]>(supabase.from('responsibility_groups').select('*').order('group_name')),
    ])
    return { lines, models, lineModels, groups }
  },

  getChangeovers: () => q<Changeover[]>(supabase.from('changeovers').select('*').order('created_at', { ascending: false }).limit(100)),

  async getBundle(id: string): Promise<Bundle> {
    const [changeover, rows, submissions] = await Promise.all([
      q<Changeover>(supabase.from('changeovers').select('*').eq('id', id).single()),
      q<any[]>(
        supabase.from('changeover_materials').select('*, material_checks(*, material_evidence(*))')
          .eq('changeover_id', id).order('sort_order').order('created_at'),
      ),
      q<Submission[]>(
        supabase.from('group_checksheet_submissions').select('*, approvals(*, profiles:approver_id(full_name))').eq('changeover_id', id),
      ),
    ])
    const materials: MaterialWithCheck[] = rows.map(({ material_checks, ...m }) => ({ ...m, check: one(material_checks) }))
    return { changeover, materials, submissions }
  },

  createChangeover: (p: { production_line_id: string; model_id: string; current_model_id: string | null; work_order_no: string; planned_production_quantity: number | null; planned_start_at: string | null; preparation_deadline: string | null }) =>
    q<Changeover>(supabase.from('changeovers').insert(p).select().single()),

  updateWorkOrder: (id: string, wo: string) => q<unknown>(supabase.from('changeovers').update({ work_order_no: wo }).eq('id', id)),

  saveMaterial(p: { id?: string; changeover_id: string; material_name: string; planning_quantity: number; unit: string; responsibility_group_id: string; photo_required: boolean }) {
    const { id, ...rest } = p
    return id
      ? q<unknown>(supabase.from('changeover_materials').update(rest).eq('id', id))
      : q<unknown>(supabase.from('changeover_materials').insert(rest))
  },
  deleteMaterial: (id: string) => q<unknown>(supabase.from('changeover_materials').delete().eq('id', id)),

  getOrCreateModel: (name: string) => q<string>(supabase.rpc('get_or_create_model', { p_name: name })),
  getOrCreateGroup: (name: string) => q<string>(supabase.rpc('get_or_create_group', { p_name: name })),

  async signedUrl(path: string) {
    const { data, error } = await supabase.storage.from('mcpms-evidence').createSignedUrl(path, 3600)
    if (error) throw new Error(error.message)
    return data.signedUrl
  },

  submit: (changeoverId: string, groupId: string) =>
    q<unknown>(supabase.rpc('submit_checksheet', { p_changeover: changeoverId, p_group: groupId })),
  review: (submissionId: string, decision: 'APPROVED' | 'REJECTED', comments: string) =>
    q<unknown>(supabase.rpc('review_checksheet', { p_submission: submissionId, p_decision: decision, p_comments: comments || null })),
}
