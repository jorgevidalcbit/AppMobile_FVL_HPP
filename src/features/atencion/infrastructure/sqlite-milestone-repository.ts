/**
 * SQLite storage of the device state of the stopwatch (HU-12): milestones delivered, the timer of
 * each attention, manual changes of the device clock and the device settings. Every statement is
 * parameterized. Writes receive the transaction of the caller.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { Reader, Tx } from '../../../core/database/unit-of-work';
import type { ClockChange, ClockChangeSource } from '../domain';
import type { MilestoneRepository, TimerRecord } from '../application/milestone-ports';

type TimerRow = {
  readonly attention_id: string;
  readonly last_seen_at: number | null;
  readonly permission_notice_at: number | null;
};

type ClockChangeRow = {
  readonly attention_id: string;
  readonly detected_at: number;
  readonly shift_ms: number;
  readonly source: string;
};

const isSource = (value: string): value is ClockChangeSource =>
  value === 'RUNTIME' || value === 'REOPEN';

export const createSqliteMilestoneRepository = (): MilestoneRepository => ({
  deliveredOf: async (reader: Reader, attentionId) => {
    const rows = await reader.query<{ readonly minute: number }>(
      'SELECT minute FROM attention_milestone WHERE attention_id = ? ORDER BY minute',
      [attentionId],
    );
    return rows.map((row) => row.minute);
  },

  markDelivered: async (tx: Tx, attentionId, minutes, deliveredAt) => {
    for (const minute of minutes) {
      // Entregado una vez es entregado para siempre: repetir el hito no cambia la hora de la primera vez.
      await tx.exec(
        `INSERT INTO attention_milestone (attention_id, minute, delivered_at) VALUES (?, ?, ?)
         ON CONFLICT (attention_id, minute) DO NOTHING`,
        [attentionId, minute, deliveredAt],
      );
    }
  },

  timerOf: async (reader: Reader, attentionId): Promise<TimerRecord | null> => {
    const row = await reader.first<TimerRow>(
      `SELECT attention_id, last_seen_at, permission_notice_at
         FROM attention_timer WHERE attention_id = ?`,
      [attentionId],
    );
    return row === null
      ? null
      : {
          attentionId: row.attention_id,
          lastSeenAt: row.last_seen_at,
          permissionNoticeAt: row.permission_notice_at,
        };
  },

  touch: async (tx: Tx, attentionId, lastSeenAt) => {
    await tx.exec(
      `INSERT INTO attention_timer (attention_id, last_seen_at) VALUES (?, ?)
       ON CONFLICT (attention_id) DO UPDATE SET last_seen_at = excluded.last_seen_at`,
      [attentionId, lastSeenAt],
    );
  },

  markPermissionNotice: async (tx: Tx, attentionId, at) => {
    await tx.exec(
      `INSERT INTO attention_timer (attention_id, permission_notice_at) VALUES (?, ?)
       ON CONFLICT (attention_id) DO UPDATE SET permission_notice_at = excluded.permission_notice_at`,
      [attentionId, at],
    );
  },

  recordClockChange: async (tx: Tx, changeId, change: ClockChange) => {
    await tx.exec(
      `INSERT INTO attention_clock_change (change_id, attention_id, detected_at, shift_ms, source)
       VALUES (?, ?, ?, ?, ?)`,
      [changeId, change.attentionId, change.detectedAt, change.shiftMs, change.source],
    );
  },

  clockChangesOf: async (reader: Reader, attentionId) => {
    const rows = await reader.query<ClockChangeRow>(
      `SELECT attention_id, detected_at, shift_ms, source FROM attention_clock_change
        WHERE attention_id = ? ORDER BY detected_at, change_id`,
      [attentionId],
    );
    return rows.flatMap((row): ClockChange[] =>
      isSource(row.source)
        ? [
            {
              attentionId: row.attention_id,
              detectedAt: row.detected_at,
              shiftMs: row.shift_ms,
              source: row.source,
            },
          ]
        : [],
    );
  },

  settingOf: async (reader: Reader, key) => {
    const row = await reader.first<{ readonly value: string }>(
      'SELECT value FROM device_setting WHERE key = ?',
      [key],
    );
    return row === null ? null : row.value;
  },

  saveSetting: async (tx: Tx, key, value) => {
    await tx.exec(
      `INSERT INTO device_setting (key, value) VALUES (?, ?)
       ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
      [key, value],
    );
  },
});
