/**
 * RNF-07: the clinical data entered offline reaches the server complete, once,
 * and is never lost, under the situations a delivery room really has. Each
 * scenario runs the real queue, sink and handler over the SQLite double against
 * a fake server that applies the idempotency and version rules of the backend.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { createFakeHppServer } from '../../../support/fake-hpp-server';
import { setupSync } from '../../../support/sync-setup';

describe('RNF-07: airplane mode', () => {
  it('keeps every save locally and sends them in order when the network is back, keeping the open attention', async () => {
    const s = await setupSync();
    s.server.script('network', 'network');
    await s.save('a1', 1);
    expect(await s.cycle()).toMatchObject({ sent: 0, stoppedBy: 'offline' });
    await s.save('a1', 2);
    await s.save('a1', 3);
    expect(await s.cycle()).toMatchObject({ sent: 0, stoppedBy: 'offline' });

    // Sin red no se gasta ningún intento. La primera ya se ofreció a la red (pudo llegar): se conserva con su
    // llave; las siguientes se resumen en una sola operación con el cuerpo completo más nuevo.
    expect(
      (await s.rows('a1')).map((row) => [row.status, row.payload_revision, row.attempts]),
    ).toEqual([
      ['sending', 1, 0],
      ['pending', 3, 0],
    ]);

    expect(await s.cycle()).toMatchObject({ sent: 2, stoppedBy: 'empty' });
    expect(await s.rows('a1')).toEqual([]);
    expect(s.server.calls.slice(-2).map((call) => call.versionBase)).toEqual([
      null,
      'AAAAAAAAAAE=',
    ]);
    expect(s.server.storedAttention('a1')?.eventos).toHaveLength(3);
    expect(await s.attention('a1')).toMatchObject({
      synced_revision: 3,
      local_revision: 3,
      server_version: s.server.versionOf('a1'),
    });
    // Una atención abierta nunca se borra, aunque todo esté sincronizado.
    expect((await s.attention('a1'))?.visit_state).toBe('OPEN');
  });
});

describe('RNF-07: the app is closed right after saving', () => {
  it('finds the saved change in the queue after a restart and sends it', async () => {
    const s = await setupSync();
    await s.save('a1', 1);
    // «Cerrar la app» en pleno envío: la operación quedó en `sending`.
    const [row] = await s.rows('a1');
    await s.store.markSending([row?.id ?? ''], s.clock.now);

    expect(await s.cycle()).toMatchObject({ sent: 1 });
    expect(s.server.calls).toHaveLength(1);
    expect(s.server.storedAttention('a1')?.eventos).toHaveLength(1);
    expect(await s.rows('a1')).toEqual([]);
  });
});

describe('RNF-07: the answer is lost while sending', () => {
  it('resends with the same key and the server does not apply it twice', async () => {
    const s = await setupSync();
    await s.save('a1', 1);
    const [before] = await s.rows('a1');
    s.server.script('lose-response');

    expect(await s.cycle()).toMatchObject({ sent: 0, stoppedBy: 'offline' });
    // El servidor la aplicó, pero la app no lo sabe: sigue en la cola, sin versión.
    expect(await s.rows('a1')).toHaveLength(1);
    expect((await s.attention('a1'))?.server_version).toBeNull();

    expect(await s.cycle()).toMatchObject({ sent: 1, stoppedBy: 'empty' });
    expect(s.server.calls.map((call) => call.key)).toEqual([
      before?.idempotency_key,
      before?.idempotency_key,
    ]);
    // La repetición recibió el resultado guardado (misma versión): no hubo una segunda aplicación.
    expect(s.server.versionOf('a1')).toBe((await s.attention('a1'))?.server_version);
    expect(s.server.versionOf('a1')).toBe('AAAAAAAAAAE=');
    expect(await s.rows('a1')).toEqual([]);
  });

  it('resends the saved key even when the user saved again in between', async () => {
    const s = await setupSync();
    await s.save('a1', 1);
    const [first] = await s.rows('a1');
    s.server.script('lose-response');
    await s.cycle();

    // Mientras la primera sigue sin confirmarse, el usuario guarda otra vez: hay una segunda operación.
    await s.save('a1', 2);
    expect((await s.rows('a1')).map((row) => row.status)).toEqual(['sending', 'pending']);

    expect(await s.cycle()).toMatchObject({ sent: 2, stoppedBy: 'empty' });
    expect(s.server.calls[1]?.key).toBe(first?.idempotency_key);
    expect(s.server.storedAttention('a1')?.eventos).toHaveLength(2);
    // La segunda partió de la versión que dejó la primera: no hay conflicto contra sí misma.
    expect(s.server.calls[2]?.versionBase).toBe('AAAAAAAAAAE=');
    expect(await s.attention('a1')).toMatchObject({
      synced_revision: 2,
      conflict_server_version: null,
    });
  });
});

describe('RNF-07: the answer is lost and the attempts run out', () => {
  // La operación pudo haberse aplicado: lo nuevo no puede salir de una versión que no la incluye.
  const exhaust = async (s: Awaited<ReturnType<typeof setupSync>>) => {
    await s.save('a1', 1);
    s.server.script('lose-response');
    await s.cycle();
    await s.save('a1', 2);
    for (let attempt = 0; attempt < 3; attempt += 1) {
      s.server.script('unavailable');
      s.clock.now += 60_000;
      await s.cycle();
    }
  };

  it('holds the newer operation behind the failed one instead of reporting a false conflict', async () => {
    const s = await setupSync();
    await exhaust(s);
    expect((await s.rows('a1')).map((row) => [row.status, row.payload_revision])).toEqual([
      ['failed', 1],
      ['pending', 2],
    ]);
    const callsBefore = s.server.calls.length;
    s.clock.now += 60_000;
    expect(await s.cycle()).toMatchObject({ sent: 0, conflicts: 0, stoppedBy: 'empty' });
    expect(s.server.calls).toHaveLength(callsBefore);
    expect((await s.attention('a1'))?.conflict_server_version).toBeNull();
  });

  it('after the manual retry settles the first one with its key and then sends the newer one from its version', async () => {
    const s = await setupSync();
    await exhaust(s);
    const [failed] = await s.rows('a1');

    expect(await s.retryFailed('a1')).toBe(1);
    expect(
      (await s.rows('a1')).map((row) => [row.status, row.payload_revision, row.attempts]),
    ).toEqual([
      ['sending', 1, 0],
      ['pending', 2, 0],
    ]);
    expect(await s.cycle()).toMatchObject({ sent: 2, conflicts: 0, stoppedBy: 'empty' });
    // La primera se contestó con el resultado guardado (misma llave); la segunda partió de esa versión.
    const last = s.server.calls.slice(-2);
    expect(last[0]?.key).toBe(failed?.idempotency_key);
    expect(last.map((call) => call.versionBase)).toEqual([null, 'AAAAAAAAAAE=']);
    expect(s.server.storedAttention('a1')?.eventos).toHaveLength(2);
    expect(await s.attention('a1')).toMatchObject({
      synced_revision: 2,
      conflict_server_version: null,
    });
  });

  it('keeps it too when the user saves again while it waits', async () => {
    const s = await setupSync();
    await exhaust(s);
    await s.save('a1', 3);
    expect((await s.rows('a1')).map((row) => [row.status, row.payload_revision])).toEqual([
      ['failed', 1],
      ['pending', 3],
    ]);
    await s.retryFailed(null);
    expect(await s.cycle()).toMatchObject({ sent: 2, conflicts: 0 });
    expect(s.server.storedAttention('a1')?.eventos).toHaveLength(3);
  });
});

describe('RNF-07: edit from two devices', () => {
  it('keeps both versions, stops retrying and never overwrites the server', async () => {
    const s = await setupSync();
    s.server.editFromAnotherDevice('a1');
    await s.save('a1', 1);

    expect(await s.cycle()).toMatchObject({ sent: 0, conflicts: 1 });
    expect(await s.rows('a1')).toEqual([
      expect.objectContaining({ status: 'conflict', last_error: 'conflict' }),
    ]);
    expect(await s.attention('a1')).toMatchObject({
      local_revision: 1,
      synced_revision: 0,
      server_version: null,
      conflict_server_version: 'AAAAAAAAAAE=',
    });
    expect(JSON.parse((await s.attention('a1'))?.conflict_summary ?? 'null')).toMatchObject({
      eventos: 0,
    });
    expect(s.server.storedAttention('a1')).toBeUndefined();

    // Un conflicto no se reintenta solo, ni en el siguiente ciclo ni más tarde.
    s.clock.now += 3_600_000;
    expect(await s.cycle()).toMatchObject({ sent: 0, conflicts: 0, stoppedBy: 'empty' });
    expect(s.server.calls).toHaveLength(1);
  });

  it('does not queue new saves of an attention in conflict, but keeps them locally', async () => {
    const s = await setupSync();
    s.server.editFromAnotherDevice('a1');
    await s.save('a1', 1);
    await s.cycle();
    await s.save('a1', 2);
    expect(await s.rows('a1')).toEqual([expect.objectContaining({ status: 'conflict' })]);
    expect((await s.attention('a1'))?.local_revision).toBe(2);
  });

  it('drops the other pending operations of the attention when the conflict arrives', async () => {
    const s = await setupSync();
    s.server.editFromAnotherDevice('a1');
    await s.save('a1', 1);
    const [row] = await s.rows('a1');
    await s.store.markSending([row?.id ?? ''], s.clock.now);
    await s.save('a1', 2);
    expect((await s.rows('a1')).map((r) => r.status)).toEqual(['sending', 'pending']);

    await s.cycle();
    expect((await s.rows('a1')).map((r) => r.status)).toEqual(['conflict']);
  });
});

describe('RNF-07: expired session when the network returns', () => {
  it('asks to sign in again, keeps everything pending with the reason and loses nothing', async () => {
    const s = await setupSync();
    await s.save('a1', 1);
    s.server.script('unauthorized');

    expect(await s.cycle()).toMatchObject({ sent: 0, stoppedBy: 'reauth-required' });
    expect(s.onUnauthorized).toHaveBeenCalledTimes(1);
    expect(await s.rows('a1')).toEqual([
      expect.objectContaining({ status: 'pending', attempts: 0, last_error: 'reauth-required' }),
    ]);

    // Con la sesión de nuevo, sale con la misma llave y sin esperar un plazo de reintento.
    expect(await s.cycle()).toMatchObject({ sent: 1 });
    expect(await s.rows('a1')).toEqual([]);
  });

  it('lets the user keep saving while the session is expired', async () => {
    const s = await setupSync();
    s.server.script('unauthorized');
    await s.save('a1', 1);
    await s.cycle();
    await s.save('a1', 2);
    expect((await s.rows('a1')).map((row) => [row.status, row.payload_revision])).toEqual([
      ['sending', 1],
      ['pending', 2],
    ]);
    expect(await s.cycle()).toMatchObject({ sent: 2, stoppedBy: 'empty' });
    expect(s.server.storedAttention('a1')?.eventos).toHaveLength(2);
  });
});

describe('RNF-07: update with pending changes', () => {
  it('sends the in-flight operation and then the newer one, in order and from the right version', async () => {
    const s = await setupSync();
    await s.save('a1', 1);
    const [first] = await s.rows('a1');
    await s.store.markSending([first?.id ?? ''], s.clock.now);
    await s.save('a1', 2);

    expect(await s.cycle()).toMatchObject({ sent: 2, stoppedBy: 'empty' });
    expect(s.server.calls.map((call) => call.versionBase)).toEqual([null, 'AAAAAAAAAAE=']);
    expect(s.server.versionOf('a1')).toBe('AAAAAAAAAAI=');
    expect(await s.attention('a1')).toMatchObject({
      synced_revision: 2,
      server_version: 'AAAAAAAAAAI=',
    });
  });
});

describe('RNF-07: temporary server failures', () => {
  it("waits with backoff and the server's Retry-After, then sends with the same key", async () => {
    const s = await setupSync();
    await s.save('a1', 1);
    const [row] = await s.rows('a1');
    s.server.script('unavailable');

    expect(await s.cycle()).toMatchObject({ stoppedBy: 'retry-later' });
    const [waiting] = await s.rows('a1');
    expect(waiting).toMatchObject({ status: 'pending', attempts: 1 });
    // Retry-After de 34 s con una política de prueba de máximo 8 s: se recorta al máximo.
    expect(waiting?.next_attempt_at).toBe(s.clock.now + 8_000);

    expect(await s.cycle()).toMatchObject({ sent: 0, stoppedBy: 'empty' });
    s.clock.now += 8_000;
    expect(await s.cycle()).toMatchObject({ sent: 1 });
    expect(s.server.calls.map((call) => call.key)).toEqual([
      row?.idempotency_key,
      row?.idempotency_key,
    ]);
  });

  it('moves the operation to failed after the last attempt, keeps the attention and allows a manual retry with the same key', async () => {
    const s = await setupSync();
    await s.save('a1', 1);
    const [row] = await s.rows('a1');
    s.server.script('unavailable', 'unavailable', 'unavailable');
    for (let attempt = 0; attempt < 3; attempt += 1) {
      s.clock.now += 10_000;
      await s.cycle();
    }
    expect(await s.rows('a1')).toEqual([expect.objectContaining({ status: 'failed' })]);
    expect((await s.attention('a1'))?.local_revision).toBe(1);

    expect(await s.retryFailed('a1')).toBe(1);
    expect(await s.rows('a1')).toEqual([
      expect.objectContaining({
        status: 'pending',
        attempts: 0,
        idempotency_key: row?.idempotency_key,
      }),
    ]);
    expect(await s.cycle()).toMatchObject({ sent: 1 });
  });

  it('keeps a rejected operation as failed with its reason, and the data stays', async () => {
    const s = await setupSync();
    await s.save('a1', 1);
    s.server.script('rejected');
    expect(await s.cycle()).toMatchObject({ failed: 1 });
    expect(await s.rows('a1')).toEqual([
      expect.objectContaining({ status: 'failed', last_error: 'HTTP 422: HPP_EVENTO_MODIFICADO' }),
    ]);
    expect((await s.attention('a1'))?.local_revision).toBe(1);
  });
});

describe('RNF-07: low disk space', () => {
  it('rolls back the whole save: neither the revision nor the operation change', async () => {
    const s = await setupSync();
    await s.save('a1', 1);
    s.control.diskFull = true;
    await expect(s.save('a1', 2)).rejects.toThrow();
    s.control.diskFull = false;

    expect((await s.attention('a1'))?.local_revision).toBe(1);
    expect(await s.rows('a1')).toEqual([
      expect.objectContaining({ status: 'pending', payload_revision: 1 }),
    ]);
    // Lo que sí estaba guardado sigue enviándose completo.
    expect(await s.cycle()).toMatchObject({ sent: 1 });
    expect(s.server.storedAttention('a1')?.eventos).toHaveLength(1);
  });

  it('does not apply a result halfway: if recording the confirmation fails, the operation stays and is resent safely', async () => {
    const s = await setupSync();
    await s.save('a1', 1);
    s.control.diskFull = true;
    await expect(s.cycle()).rejects.toThrow();
    s.control.diskFull = false;

    // El servidor la aplicó pero la app no pudo anotarlo: sin versión y con la operación intacta.
    expect((await s.attention('a1'))?.server_version).toBeNull();
    expect(await s.rows('a1')).toHaveLength(1);
    expect(await s.cycle()).toMatchObject({ sent: 1 });
    expect(s.server.versionOf('a1')).toBe('AAAAAAAAAAE=');
    expect(await s.attention('a1')).toMatchObject({
      server_version: 'AAAAAAAAAAE=',
      synced_revision: 1,
    });
  });
});

describe('RNF-07: deletion after confirmation', () => {
  it('deletes a closed attention once the server confirmed the last revision', async () => {
    const s = await setupSync();
    await s.save('a1', 1);
    await s.close('a1');
    expect(await s.cycle()).toMatchObject({ sent: 1 });
    expect(await s.attention('a1')).toBeNull();
    expect(await s.rows()).toEqual([]);
  });

  it('keeps a closed attention that changed after the confirmed revision', async () => {
    const s = await setupSync();
    await s.save('a1', 1);
    const [row] = await s.rows('a1');
    await s.store.markSending([row?.id ?? ''], s.clock.now);
    await s.save('a1', 2);
    await s.close('a1');
    // La primera se confirma, pero queda la segunda: todavía no se puede borrar.
    s.server.script();
    const first = await s.store.peekDue(s.clock.now, 1);
    expect(first).toHaveLength(1);
    expect(await s.cycle(createFirstOnlyTransport(s.server))).toMatchObject({ sent: 1 });
    expect(await s.attention('a1')).not.toBeNull();
    expect(await s.cycle()).toMatchObject({ sent: 1 });
    expect(await s.attention('a1')).toBeNull();
  });

  it('keeps a closed attention with a conflict', async () => {
    const s = await setupSync();
    s.server.editFromAnotherDevice('a1');
    await s.save('a1', 1);
    await s.close('a1');
    await s.cycle();
    expect(await s.attention('a1')).not.toBeNull();
    expect(await s.rows('a1')).toEqual([expect.objectContaining({ status: 'conflict' })]);
  });
});

// Transporte que atiende la primera llamada y luego se queda sin red, para detener el ciclo entre dos operaciones.
const createFirstOnlyTransport = (server: ReturnType<typeof createFakeHppServer>) => {
  let calls = 0;
  return {
    send: async (...args: Parameters<typeof server.transport.send>) => {
      calls += 1;
      return calls === 1 ? server.transport.send(...args) : ({ kind: 'network' } as const);
    },
  };
};
