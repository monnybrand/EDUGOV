export interface SchoolMembership {
  school_id: string;
  role: string;
}

export type SchoolMembershipResolution =
  | { kind: 'none' }
  | { kind: 'single'; membership: SchoolMembership }
  | { kind: 'ambiguous' }
  | { kind: 'invalid' };

export const resolveSchoolMemberships = (value: unknown): SchoolMembershipResolution => {
  if (!Array.isArray(value)) return { kind: 'invalid' };
  if (!value.length) return { kind: 'none' };
  if (value.length > 1) return { kind: 'ambiguous' };

  const row: unknown = value[0];
  if (typeof row !== 'object' || row === null) return { kind: 'invalid' };
  const membership = row as Record<string, unknown>;
  if (typeof membership.school_id !== 'string' || !membership.school_id.trim()
    || typeof membership.role !== 'string' || !membership.role.trim()) {
    return { kind: 'invalid' };
  }
  return {
    kind: 'single',
    membership: {
      school_id: membership.school_id,
      role: membership.role
    }
  };
};
