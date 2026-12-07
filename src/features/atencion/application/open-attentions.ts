/**
 * Open attentions of a user for the home screen: code, level and start time of each one, the most
 * recent first. Reads only the database of the device.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { Reader } from '../../../core/database/unit-of-work';
import { attentionCodeOf, type ComplexityLevel } from '../domain';
import type { AttentionRepository } from './ports';

export const OPEN_ATTENTIONS_LIMIT = 20;

export type OpenAttentionSummary = {
  readonly attentionId: string;
  readonly code: string;
  readonly level: ComplexityLevel;
  readonly openedAt: number;
  readonly openedOffsetMin: number;
};

export type ListOpenAttentionsDeps = {
  readonly repository: Pick<AttentionRepository, 'listOpen' | 'startEventOf'>;
  readonly reader: () => Promise<Reader>;
};

export const listOpenAttentions =
  ({ repository, reader }: ListOpenAttentionsDeps) =>
  async (
    userId: string,
    limit = OPEN_ATTENTIONS_LIMIT,
  ): Promise<readonly OpenAttentionSummary[]> => {
    const source = await reader();
    const attentions = await repository.listOpen(source, userId, limit);
    const summaries: OpenAttentionSummary[] = [];
    for (const attention of attentions) {
      const start = await repository.startEventOf(source, attention.attentionId);
      // Una atención sin evento de inicio no debería existir; si aparece, no se ofrece para continuar.
      if (start !== null) {
        summaries.push({
          attentionId: attention.attentionId,
          code: attentionCodeOf(attention.attentionId),
          level: start.complexity,
          openedAt: attention.openedAt,
          openedOffsetMin: attention.openedOffsetMin,
        });
      }
    }
    return summaries;
  };
