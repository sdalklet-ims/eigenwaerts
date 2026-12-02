// Von Hand angelegte Aufgabe speichern (putManual) – mit Fach und Standard-Paket.

import type { AssignmentPackage, WeeklyAssignment } from '../../../types';
import { createRepositories, type EigenwaertsDatabase } from '../../../storage';
import { buildManualAssignment, createDefaultPackage, type FieldError, type ManualAssignmentInput } from '../logic';
import { resolveContext, type ServiceOptions } from './context';
import { ensureSubjects } from './subjects';

export type CreateManualResult =
  | { ok: true; assignment: WeeklyAssignment; pkg: AssignmentPackage; message: string }
  | { ok: false; errors: FieldError[]; message: string };

export async function createManualAssignment(
  db: EigenwaertsDatabase,
  input: ManualAssignmentInput,
  options: ServiceOptions = {},
): Promise<CreateManualResult> {
  const ctx = resolveContext(options);
  const now = ctx.clock();
  const built = buildManualAssignment(input, { now, today: ctx.today(), makeId: ctx.makeId });
  if (!built.ok) return { ok: false, errors: built.errors, message: built.errors[0]?.message ?? 'Bitte prüf die Angaben noch einmal.' };

  const write = await createRepositories(db).assignments.putManual(built.assignment);
  if (!write.ok) return { ok: false, errors: [], message: write.message };
  const pkg = createDefaultPackage(built.assignment, now);
  await db.put('assignmentPackages', pkg);
  await ensureSubjects(db, { ...options, weekId: built.assignment.weekId });
  return { ok: true, assignment: built.assignment, pkg, message: 'Die Aufgabe ist eingetragen.' };
}
