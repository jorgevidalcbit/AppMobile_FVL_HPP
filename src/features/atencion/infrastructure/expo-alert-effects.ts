/**
 * Sound and vibration of the alert of a milestone with the app in the foreground (HU-12, CA-12.6,
 * CA-12.8, CA-12.9). They do not depend on the notification permission: the vibration is the one of
 * React Native and the sound is played by `expo-audio`, which is loaded the first time it is used.
 * Neither can fail the attention: any error is swallowed. The sound respects the silent switch of
 * the phone and the vibration does not (CA-12.9): on a silent phone the alert still vibrates and is
 * shown on screen.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { Vibration } from 'react-native';

export type AlertEffects = {
  readonly vibrate: () => void;
  readonly playSound: () => Promise<void>;
};

type AudioPlayer = {
  readonly play: () => void;
  readonly seekTo: (seconds: number) => Promise<void>;
};

export type AudioModule = {
  readonly createAudioPlayer: (source: unknown) => AudioPlayer;
};

const VIBRATION_PATTERN = [0, 500, 200, 500, 200, 500];

export const loadExpoAudio = (): AudioModule =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('expo-audio') as AudioModule;

export const loadMilestoneSound = (): unknown =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('../../../../assets/sounds/milestone.wav') as unknown;

export const createAlertEffects = (
  loadAudio: () => AudioModule = loadExpoAudio,
  loadSound: () => unknown = loadMilestoneSound,
  vibration: Pick<typeof Vibration, 'vibrate'> = Vibration,
): AlertEffects => {
  let player: AudioPlayer | null = null;
  return {
    vibrate: () => {
      try {
        vibration.vibrate(VIBRATION_PATTERN);
      } catch {
        // Un teléfono sin vibrador no es un error de la atención.
      }
    },
    playSound: async () => {
      try {
        player ??= loadAudio().createAudioPlayer(loadSound());
        await player.seekTo(0);
        player.play();
      } catch {
        // Sin sonido el aviso sigue en pantalla.
      }
    },
  };
};
