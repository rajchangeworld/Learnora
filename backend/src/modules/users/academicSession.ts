/**
 * Indian school sessions mostly run April → March. Until Phase 3 adds an
 * AcademicSession collection per board, onboarding offers the current
 * session and the next one, computed from the date.
 */
export function sessionLabelFor(date: Date): string {
  const y = date.getFullYear();
  const start = date.getMonth() >= 3 ? y : y - 1; // month index 3 = April
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

export function sessionOptions(now = new Date()): { label: string; isCurrent: boolean }[] {
  const current = sessionLabelFor(now);
  const next = sessionLabelFor(new Date(now.getFullYear() + 1, now.getMonth(), 1));
  return [
    { label: current, isCurrent: true },
    { label: next, isCurrent: false },
  ];
}
