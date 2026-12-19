export type MaterialStatus = 'NOT_CHECKED' | 'INCOMPLETE' | 'SHORTAGE' | 'OVER_QUANTITY' | 'CHECKED' | 'REJECTED'
export type SubmissionStatus = 'DRAFT' | 'IN_PROGRESS' | 'SUBMITTED' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED'
export type ChangeoverStatus = 'PREPARING' | 'ATTENTION_REQUIRED' | 'PENDING_APPROVAL' | 'COMPLETED'

export interface Line { id: string; line_name: string; line_code: string; is_active: boolean }
export interface Model { id: string; model_name: string; model_code: string; is_active: boolean }
export interface LineModel { production_line_id: string; model_id: string }
export interface Group { id: string; group_name: string; group_code: string; description: string | null; is_active: boolean }
export interface Profile { id: string; full_name: string; email: string | null; is_active: boolean }
export interface UserRole { role_name: string; group_id: string | null }

export interface Changeover {
  id: string; production_line_id: string; model_id: string; current_model_id: string | null
  work_order_no: string | null; planned_production_quantity: number | null; planned_start_at: string | null; preparation_deadline: string | null
  status: ChangeoverStatus; created_at: string; updated_at: string
}
export interface Evidence { id: string; material_check_id: string; storage_path: string; uploaded_at: string }
export interface Check {
  id: string; changeover_material_id: string; actual_quantity: number | null
  material_status: MaterialStatus; remarks: string | null; updated_at: string
  material_evidence: Evidence[]
}
export interface Material {
  id: string; changeover_id: string; material_name: string; planning_quantity: number; unit: string
  responsibility_group_id: string; photo_required: boolean; sort_order: number; updated_at: string
}
export interface MaterialWithCheck extends Material { check: Check | null }
export interface Approval {
  id: string; submission_id: string; revision: number; approver_id: string
  approver_role: 'process_engineer' | 'leader'; decision: 'APPROVED' | 'REJECTED'
  comments: string | null; decided_at: string; profiles?: { full_name: string } | null
}
export interface Submission {
  id: string; changeover_id: string; responsibility_group_id: string; status: SubmissionStatus
  revision: number; submitted_by: string | null; submitted_at: string | null; approvals: Approval[]
}
export interface Bundle { changeover: Changeover; materials: MaterialWithCheck[]; submissions: Submission[] }
export interface Masters { lines: Line[]; models: Model[]; lineModels: LineModel[]; groups: Group[] }
