/**
 * The ABCDE of the attention as the treatment service gives it, and a small in-memory service that
 * behaves like it (marks, voids, the rules' notices), for the render and route tests of P-08 (HU-14).
 * It is plain data: no database or rules engine is needed to show it.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type {
  AbcdeItemView,
  AbcdeMarkView,
  AbcdeNotice,
  AbcdeView,
  LoadAbcdeResult,
  MarkTreatmentInput,
  TreatmentWriteResult,
  VoidTreatmentInput,
} from '../../src/features/atencion';
import {
  LETTER_OF_ITEM,
  TREATMENT_ITEMS,
  type ComplexityLevel,
  type MisoprostolRoute,
  type TreatmentItem,
} from '../../src/features/atencion/domain';
import type { AbcdeApi } from '../../src/features/manejo/presentation/use-abcde';

// 03/12/2026 15:52 en Colombia (UTC-5).
export const FIRST_AT = Date.UTC(2026, 11, 3, 20, 52, 0, 0);
export const FIRST_CLOCK = '15:52';

export const MSG_18_TEXT =
  'Metilergonovina: cada 20 minutos las dos primeras dosis, luego cada 4 horas. Máximo 5 dosis.';
export const MSG_17_TEXT = 'Si el sangrado persiste, repita 1 g de ácido tranexámico.';

export const markOf = (eventId: string, overrides: Partial<AbcdeMarkView> = {}): AbcdeMarkView => ({
  eventId,
  occurredAt: FIRST_AT,
  offsetMin: -300,
  route: null,
  ordinal: null,
  ...overrides,
});

export type ViewOverrides = {
  readonly open?: boolean;
  readonly stage?: 1 | 2 | 3 | null;
  readonly level?: ComplexityLevel;
  readonly massage?: boolean;
  readonly marks?: Partial<Record<TreatmentItem, readonly AbcdeMarkView[]>>;
  readonly notices?: readonly AbcdeNotice[];
  readonly watchReminder?: boolean;
};

export const abcdeViewOf = ({
  open = true,
  stage = 2,
  level = 'LOW',
  massage = true,
  marks = {},
  notices = [],
  watchReminder = false,
}: ViewOverrides = {}): AbcdeView => ({
  open,
  stage,
  level,
  items: TREATMENT_ITEMS.map((item): AbcdeItemView => ({
    item,
    letter: LETTER_OF_ITEM[item],
    visible: item === 'UTERINE_MASSAGE' ? massage : true,
    marks: marks[item] ?? [],
  })),
  notices,
  watchReminder,
});

export const loadedOf = (overrides: ViewOverrides = {}): LoadAbcdeResult => ({
  ok: true,
  view: abcdeViewOf(overrides),
});

export type FakeAbcde = {
  readonly api: AbcdeApi;
  readonly marked: { readonly item: TreatmentItem; readonly route: MisoprostolRoute | null }[];
  readonly voided: string[];
  // Cambia lo que el servicio responde en la próxima lectura.
  readonly set: (overrides: ViewOverrides) => void;
};

// Un servicio en memoria: cada «Hecho» agrega un registro con la hora de `FIRST_AT` más un minuto por registro.
export const createFakeAbcde = (initial: ViewOverrides = {}): FakeAbcde => {
  let state: ViewOverrides = initial;
  let counter = 0;
  const marked: FakeAbcde['marked'] = [];
  const voided: string[] = [];
  const marksOf = (item: TreatmentItem): readonly AbcdeMarkView[] => state.marks?.[item] ?? [];
  const api: AbcdeApi = {
    loadAbcde: () => Promise.resolve(loadedOf(state)),
    markTreatment: (input: MarkTreatmentInput, afterSave) => {
      counter += 1;
      const medicine = ['OXYTOCIN', 'METHYLERGONOVINE', 'MISOPROSTOL', 'TRANEXAMIC_ACID'].includes(
        input.item,
      );
      const mark = markOf(`mark-${counter.toString()}`, {
        occurredAt: FIRST_AT + counter * 60_000,
        route: input.route ?? null,
        ordinal: medicine ? marksOf(input.item).length + 1 : null,
      });
      marked.push({ item: input.item, route: input.route ?? null });
      state = { ...state, marks: { ...state.marks, [input.item]: [...marksOf(input.item), mark] } };
      afterSave?.();
      return Promise.resolve<TreatmentWriteResult>({ ok: true, saved: true });
    },
    voidTreatment: (input: VoidTreatmentInput, afterSave) => {
      voided.push(input.eventId);
      const next: Partial<Record<TreatmentItem, readonly AbcdeMarkView[]>> = {};
      for (const item of TREATMENT_ITEMS) {
        next[item] = marksOf(item).filter((mark) => mark.eventId !== input.eventId);
      }
      state = { ...state, marks: next };
      afterSave?.();
      return Promise.resolve<TreatmentWriteResult>({ ok: true, saved: true });
    },
  };
  return {
    api,
    marked,
    voided,
    set: (overrides) => {
      state = { ...state, ...overrides };
    },
  };
};
