/**
 * Role → permission map. Routes check permissions, never role names,
 * so roles can be re-mixed later (or moved to a Role collection for
 * per-organisation customisation) without touching route code.
 */

export const ROLES = ['student', 'teacher', 'content_editor', 'reviewer', 'admin', 'super_admin'] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  'profile:self',
  'doubts:answer',
  'attempts:evaluate',
  'content:create',
  'content:update',
  'content:review',
  'content:verify',
  'content:publish',
  'boards:manage',
  'users:manage',
  'reports:view',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const student: Permission[] = ['profile:self'];
const teacher: Permission[] = [...student, 'doubts:answer', 'attempts:evaluate'];
const contentEditor: Permission[] = [...student, 'content:create', 'content:update'];
const reviewer: Permission[] = [...contentEditor, 'content:review', 'content:verify'];
const admin: Permission[] = [...reviewer, 'doubts:answer', 'attempts:evaluate', 'content:publish', 'boards:manage', 'users:manage', 'reports:view'];

export const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  student: new Set(student),
  teacher: new Set(teacher),
  content_editor: new Set(contentEditor),
  reviewer: new Set(reviewer),
  admin: new Set(admin),
  super_admin: new Set(PERMISSIONS),
};

export function hasPermission(role: string, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role as Role]?.has(permission) ?? false;
}

export function isStaff(role: string): boolean {
  return role !== 'student';
}
