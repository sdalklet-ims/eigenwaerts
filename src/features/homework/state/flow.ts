// Gemeinsame Ablaeufe mit Rueckfragen (Woche und Aufgaben): einplanen, Zeit schaetzen,
// Schere. Rueckfragen kommen als freundlicher Ja/Nein-Dialog (ask), nie automatisch.

import type { IsoDate, PackageStatus, TimeOfDay } from '../../../types';
import type { ChoiceSpec } from '../../calendar/ui/Sheet';
import type { HomeworkActions } from './actions';
import type { PackageInfo } from './view';

export type Ask = (spec: ChoiceSpec) => Promise<string>;

export interface FlowResult {
  ok: boolean;
  /** Freundliche Rueckmeldung (Ablehnung oder Hinweis), sonst null. */
  message: string | null;
}

export const FREE_TIME_QUESTION = 'Hier ist schon etwas Schönes geplant. Soll die Aufgabe trotzdem hierhin?';

export function yesNo(title: string, text?: string): ChoiceSpec {
  return {
    title,
    ...(text ? { text } : {}),
    choices: [
      { value: 'yes', label: 'Ja', primary: true },
      { value: 'no', label: 'Nein' },
    ],
    dismissValue: 'no',
  };
}

export function packageFlow(actions: HomeworkActions, ask: Ask) {
  return {
    async schedule(info: PackageInfo, date: IsoDate, startTime: TimeOfDay): Promise<FlowResult> {
      let r = await actions.schedule(info.pkg.id, info.title, { date, startTime });
      if (!r.ok && r.needsConfirmation) {
        if ((await ask(yesNo(FREE_TIME_QUESTION, r.message))) !== 'yes') return { ok: false, message: null };
        r = await actions.schedule(info.pkg.id, info.title, { date, startTime, confirmed: true });
      }
      return r.ok ? { ok: true, message: null } : { ok: false, message: r.message };
    },

    async move(info: PackageInfo, date: IsoDate, startTime: TimeOfDay): Promise<FlowResult> {
      let r = await actions.move(info.pkg.id, info.title, { date, startTime });
      if (!r.ok && r.needsConfirmation) {
        if ((await ask(yesNo(FREE_TIME_QUESTION, r.message))) !== 'yes') return { ok: false, message: null };
        r = await actions.move(info.pkg.id, info.title, { date, startTime, confirmed: true });
      }
      return r.ok ? { ok: true, message: null } : { ok: false, message: r.message };
    },

    async setMinutes(info: PackageInfo, minutes: number): Promise<FlowResult> {
      let r = await actions.setMinutes(info.pkg.id, info.title, minutes);
      if (!r.ok && r.needsConfirmation) {
        if ((await ask(yesNo(FREE_TIME_QUESTION, r.message))) !== 'yes') return { ok: false, message: null };
        r = await actions.setMinutes(info.pkg.id, info.title, minutes, true);
      }
      return r.ok ? { ok: true, message: r.message } : { ok: false, message: r.message };
    },

    async unschedule(info: PackageInfo): Promise<FlowResult> {
      const r = await actions.unschedule(info.pkg.id, info.title);
      return r.ok
        ? { ok: true, message: `${info.label} liegt wieder bei „Noch einzuplanen“.` }
        : { ok: false, message: 'Dieses Paket gibt es nicht mehr.' };
    },

    async setStatus(info: PackageInfo, status: PackageStatus): Promise<FlowResult> {
      const r = await actions.setStatus(info.pkg.id, status);
      return r.ok ? { ok: true, message: null } : { ok: false, message: r.message };
    },

    /** Schere: Schnitt bzw. Zusammenlegen, mit Rueckfrage bei eingeplanten Paketen. */
    async scissor(kind: 'cut' | 'merge', assignmentId: string, page: number): Promise<FlowResult> {
      const run = kind === 'cut' ? actions.cut : actions.merge;
      let r = await run(assignmentId, page);
      if (!r.ok && r.needsConfirmation) {
        if ((await ask(yesNo(r.message))) !== 'yes') return { ok: false, message: null };
        r = await run(assignmentId, page, true);
      }
      return { ok: r.ok, message: r.message };
    },
  };
}

export type PackageFlow = ReturnType<typeof packageFlow>;
