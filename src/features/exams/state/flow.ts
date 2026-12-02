// Ablaeufe mit Rueckfragen fuer Lernpakete (Kalender und Tab „Arbeiten“): einplanen,
// verschieben, Zeit schaetzen, loeschen. Rueckfragen kommen als freundlicher Ja/Nein-Dialog.
// Es wird nie automatisch umgeplant oder ein Paket angelegt.

import type { IsoDate, PackageStatus, Rating, TimeOfDay } from '../../../types';
import { FREE_TIME_QUESTION, yesNo, type Ask, type FlowResult } from '../../homework/state/flow';
import type { FollowUpOffer } from '../logic';
import type { ExamActions } from './actions';
import type { ExamPackageInfo } from './view';

export const EXAM_FREE_TIME_QUESTION = FREE_TIME_QUESTION.replace('die Aufgabe', 'das Lernpaket');

export function examPackageFlow(actions: ExamActions, ask: Ask) {
  const confirmFree = async (message: string) => (await ask(yesNo(EXAM_FREE_TIME_QUESTION, message))) === 'yes';
  return {
    async schedule(info: ExamPackageInfo, date: IsoDate, startTime: TimeOfDay): Promise<FlowResult> {
      let r = await actions.schedule(info.pkg.id, info.label, { date, startTime });
      if (!r.ok && r.needsConfirmation) {
        if (!(await confirmFree(r.message))) return { ok: false, message: null };
        r = await actions.schedule(info.pkg.id, info.label, { date, startTime, confirmed: true });
      }
      return r.ok ? { ok: true, message: null } : { ok: false, message: r.message };
    },

    async move(info: ExamPackageInfo, date: IsoDate, startTime: TimeOfDay): Promise<FlowResult> {
      let r = await actions.move(info.pkg.id, info.label, { date, startTime });
      if (!r.ok && r.needsConfirmation) {
        if (!(await confirmFree(r.message))) return { ok: false, message: null };
        r = await actions.move(info.pkg.id, info.label, { date, startTime, confirmed: true });
      }
      return r.ok ? { ok: true, message: null } : { ok: false, message: r.message };
    },

    async setMinutes(info: ExamPackageInfo, minutes: number): Promise<FlowResult> {
      let r = await actions.setMinutes(info.pkg.id, info.label, minutes);
      if (!r.ok && r.needsConfirmation) {
        if (!(await confirmFree(r.message))) return { ok: false, message: null };
        r = await actions.setMinutes(info.pkg.id, info.label, minutes, true);
      }
      return { ok: r.ok, message: r.message };
    },

    async unschedule(info: ExamPackageInfo): Promise<FlowResult> {
      const r = await actions.unschedule(info.pkg.id, info.label);
      return r.ok
        ? { ok: true, message: `„${info.label}“ liegt wieder bei „Noch einzuplanen“.` }
        : { ok: false, message: 'Dieses Lernpaket gibt es nicht mehr.' };
    },

    async setStatus(info: ExamPackageInfo, status: PackageStatus): Promise<FlowResult> {
      const r = await actions.setStatus(info.pkg.id, status);
      return r.ok ? { ok: true, message: null } : { ok: false, message: r.message };
    },

    /** Freiwillige Selbsteinschaetzung; liefert hoechstens ein Angebot (legt nie etwas an). */
    async selfAssessment(info: ExamPackageInfo, value: Rating | null): Promise<{ ok: boolean; offer: FollowUpOffer | null; message: string | null }> {
      const r = await actions.selfAssessment(info.pkg.id, value);
      return r.ok ? { ok: true, offer: r.offer, message: null } : { ok: false, offer: null, message: r.message };
    },

    async rename(info: ExamPackageInfo, title: string): Promise<FlowResult> {
      const r = await actions.rename(info.pkg.id, title);
      return r.ok ? { ok: true, message: 'Der neue Name ist gespeichert.' } : { ok: false, message: r.message };
    },

    /** Loeschen; ist das Paket eingeplant, erst nachfragen. */
    async remove(info: ExamPackageInfo): Promise<FlowResult> {
      let r = await actions.deletePackage(info.pkg.id);
      if (!r.ok && r.needsConfirmation) {
        const a = await ask({
          title: r.message,
          choices: [
            { value: 'yes', label: 'Ja, löschen' },
            { value: 'no', label: 'Nein, behalten', primary: true },
          ],
          dismissValue: 'no',
        });
        if (a !== 'yes') return { ok: false, message: null };
        r = await actions.deletePackage(info.pkg.id, true);
      }
      return r.ok ? { ok: true, message: `„${info.label}“ ist gelöscht.` } : { ok: false, message: r.message };
    },
  };
}

export type ExamPackageFlow = ReturnType<typeof examPackageFlow>;
