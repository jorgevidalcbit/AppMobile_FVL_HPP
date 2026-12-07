/**
 * Group of the two complexity-level buttons of P-01 (CA-01.1): a `radiogroup` with no value
 * preselected. When the required-level message appears, `focusSignal` changes and the screen
 * reader focus moves to the group.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { useEffect, useRef, type ReactElement } from 'react';
import {
  AccessibilityInfo,
  findNodeHandle,
  StyleSheet,
  View,
  type ViewInstance,
} from 'react-native';

import { LevelButton } from '../../../../shared/ui/level-button';
import { COMPLEXITY_LEVELS, type ComplexityLevel } from '../../domain';
import { ATTENTION_TEXTS } from '../attention-texts';
import { LEVEL_LABELS } from '../header-texts';

const LEVEL_TEST_IDS: Readonly<Record<ComplexityLevel, string>> = {
  LOW: 'level-low',
  MEDIUM_HIGH: 'level-medium-high',
};

export type LevelSelectorProps = {
  readonly value: ComplexityLevel | null;
  readonly onChange: (level: ComplexityLevel) => void;
  // Cambia cada vez que se debe llevar el foco del lector de pantalla al grupo.
  readonly focusSignal?: number;
};

export const LevelSelector = ({
  value,
  onChange,
  focusSignal = 0,
}: LevelSelectorProps): ReactElement => {
  const groupRef = useRef<ViewInstance>(null);

  useEffect(() => {
    if (focusSignal === 0) {
      return;
    }
    try {
      const target = groupRef.current;
      const handle = target === null ? undefined : findNodeHandle(target);
      if (typeof handle === 'number') {
        AccessibilityInfo.setAccessibilityFocus(handle);
      }
    } catch {
      // Mover el foco es una ayuda: si la plataforma no puede, el mensaje igual se anuncia.
    }
  }, [focusSignal]);

  return (
    <View
      ref={groupRef}
      accessible={false}
      accessibilityRole="radiogroup"
      accessibilityLabel={ATTENTION_TEXTS.levelGroup}
      style={styles.group}
      testID="level-selector"
    >
      {COMPLEXITY_LEVELS.map((level) => (
        <LevelButton
          key={level}
          value={level}
          label={LEVEL_LABELS[level]}
          selected={value === level}
          onSelect={onChange}
          testID={LEVEL_TEST_IDS[level]}
        />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  group: {
    gap: 12,
  },
});
