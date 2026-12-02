// Aktionen des Bereichs „Arbeiten“ fuer die Oberflaeche. Alle laufen ueber den gemeinsamen
// Kalender-Controller (ein Verlauf fuer Woche, Aufgaben und Arbeiten):
// - Planungsschritte mit Lernpaketen (einplanen, verschieben, herausnehmen, Schaetzung) landen
//   im Rueckgaengig-Verlauf (Change-Art examLearningPackages, Vorher/Nachher-Schnappschuss).
// - Alles andere (Status, Selbsteinschaetzung, Anlegen/Umbenennen/Loeschen, Angaben ergaenzen,
//   Reflexion, Konflikte) wird nur gespeichert; danach gleicht der Controller ab und meldet
//   eine neue revision, damit alle Ansichten neu laden.

import type { Id, PackageStatus, Rating } from '../../../types';
import type { ConflictDecision, EigenwaertsDatabase } from '../../../storage';
import type { CalendarController } from '../../calendar/state/controller';
import type { ScheduleRequest } from '../../homework/services';
import type { ExamPackageInput, ExamReflectionPatch, LocalAdditionsPatch, ManualExamInput } from '../logic';
import {
  addExamTopics,
  createExamPackage,
  createExamPackagesFromTopics,
  createManualExam,
  deleteExamPackage,
  deleteManualExam,
  editManualExam,
  moveExamPackageEvent,
  recordSelfAssessment,
  renameExamPackageService,
  resolveExamConflict,
  saveExamReflection,
  scheduleExamPackage,
  setExamLocalAdditions,
  setExamPackageMinutes,
  setExamPackageStatusService,
  unscheduleExamPackage,
} from '../services';

const named = (t: string) => `„${t}“`;

export function examActions(db: EigenwaertsDatabase, controller: CalendarController) {
  return {
    /** Einplanen (bzw. Verschieben, falls schon eingeplant). Im Verlauf. */
    schedule: (packageId: Id, title: string, req: ScheduleRequest) =>
      controller.record(
        (r) => (r.ok && r.action === 'moved' ? `${named(title)} verschoben` : `${named(title)} eingeplant`),
        () => scheduleExamPackage(db, packageId, req),
        { isOk: (r) => r.ok },
      ),

    move: (packageId: Id, title: string, req: ScheduleRequest) =>
      controller.record(`${named(title)} verschoben`, () => moveExamPackageEvent(db, packageId, req), { isOk: (r) => r.ok }),

    unschedule: (packageId: Id, title: string) =>
      controller.record(`${named(title)} zurück zu „Noch einzuplanen“`, () => unscheduleExamPackage(db, packageId), {
        isOk: (r) => r.ok,
      }),

    setMinutes: (packageId: Id, title: string, minutes: number, confirmed = false) =>
      controller.record(`Zeit für ${named(title)} geändert`, () => setExamPackageMinutes(db, packageId, minutes, { confirmed }), {
        isOk: (r) => r.ok,
      }),

    /** Status ist eine Rueckmeldung, kein Planungsschritt (nicht im Verlauf). */
    setStatus: (packageId: Id, status: PackageStatus) => controller.run(() => setExamPackageStatusService(db, packageId, status)),

    selfAssessment: (packageId: Id, value: Rating | null) => controller.run(() => recordSelfAssessment(db, packageId, value)),

    rename: (packageId: Id, title: string) => controller.run(() => renameExamPackageService(db, packageId, title)),

    createPackage: (examId: Id, input: ExamPackageInput) => controller.run(() => createExamPackage(db, examId, input)),

    createFromTopics: (examId: Id, topics: readonly string[]) => controller.run(() => createExamPackagesFromTopics(db, examId, topics)),

    addTopics: (examId: Id, topics: readonly string[]) => controller.run(() => addExamTopics(db, examId, topics)),

    deletePackage: (packageId: Id, confirmed = false) => controller.run(() => deleteExamPackage(db, packageId, { confirmed })),

    createExam: (input: ManualExamInput) => controller.run(() => createManualExam(db, input)),

    editExam: (examId: Id, patch: Partial<ManualExamInput>) => controller.run(() => editManualExam(db, examId, patch)),

    setLocal: (examId: Id, patch: LocalAdditionsPatch) => controller.run(() => setExamLocalAdditions(db, examId, patch)),

    deleteExam: (examId: Id, confirmed = false) => controller.run(() => deleteManualExam(db, examId, { confirmed })),

    saveReflection: (examId: Id, patch: ExamReflectionPatch) => controller.run(() => saveExamReflection(db, examId, patch)),

    resolveConflict: (conflictId: Id, decision: ConflictDecision) => controller.run(() => resolveExamConflict(db, conflictId, decision)),
  };
}

export type ExamActions = ReturnType<typeof examActions>;
