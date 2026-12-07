/**
 * Tests for the sound and the vibration of the alert with the app in the foreground (HU-12, CA-12.6,
 * CA-12.8, CA-12.9): the vibration pattern, the sound that is played from the start each time with a
 * single player, the audio module loaded only when needed, and every failure swallowed so the alert
 * stays on screen.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  createAlertEffects,
  type AudioModule,
} from '../../../../src/features/atencion/infrastructure/expo-alert-effects';

const createAudio = () => {
  const log: string[] = [];
  const state = { created: 0, loads: 0, failPlay: false };
  const module: AudioModule = {
    createAudioPlayer: (source) => {
      state.created += 1;
      log.push(`create:${String(source)}`);
      return {
        seekTo: async (seconds) => {
          log.push(`seek:${seconds.toString()}`);
        },
        play: () => {
          if (state.failPlay) {
            throw new Error('no audio');
          }
          log.push('play');
        },
      };
    },
  };
  return { module, log, state };
};

describe('vibrate', () => {
  it('vibrates with a pattern, with no permission needed', () => {
    const calls: unknown[] = [];
    const effects = createAlertEffects(
      () => createAudio().module,
      () => 'sonido',
      { vibrate: (pattern) => calls.push(pattern) },
    );
    effects.vibrate();
    expect(calls).toHaveLength(1);
    expect(Array.isArray(calls[0])).toBe(true);
  });

  it('does not fail on a phone without a vibrator', () => {
    const effects = createAlertEffects(
      () => createAudio().module,
      () => 'sonido',
      {
        vibrate: () => {
          throw new Error('sin vibrador');
        },
      },
    );
    expect(() => effects.vibrate()).not.toThrow();
  });
});

describe('playSound', () => {
  it('plays the sound of the milestone from the start, each time, with one player', async () => {
    const audio = createAudio();
    const effects = createAlertEffects(
      () => {
        audio.state.loads += 1;
        return audio.module;
      },
      () => 'sonido-hito',
      { vibrate: () => undefined },
    );
    expect(audio.state.loads).toBe(0);
    await effects.playSound();
    await effects.playSound();
    expect(audio.state.created).toBe(1);
    expect(audio.state.loads).toBe(1);
    expect(audio.log).toEqual(['create:sonido-hito', 'seek:0', 'play', 'seek:0', 'play']);
  });

  it('does not fail if the audio module or the player fails', async () => {
    const broken = createAlertEffects(
      () => {
        throw new Error('sin módulo');
      },
      () => 'sonido',
      { vibrate: () => undefined },
    );
    await expect(broken.playSound()).resolves.toBeUndefined();

    const audio = createAudio();
    audio.state.failPlay = true;
    const failing = createAlertEffects(
      () => audio.module,
      () => 'sonido',
      {
        vibrate: () => undefined,
      },
    );
    await expect(failing.playSound()).resolves.toBeUndefined();
  });
});
