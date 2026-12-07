/**
 * Action buttons of the header («Reevaluar», «Historial», «Contactar Hospital Padrino»). They show
 * only with a confirmed HPP; the stories that own each action pass what it does in `onAction`.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import type { HeaderAction } from '../../domain';
import { ACTION_LABELS } from '../header-texts';

const MIN_TOUCH_TARGET = 48;

export type HeaderActionsProps = {
  readonly actions: readonly HeaderAction[];
  readonly onAction?: (action: HeaderAction) => void;
};

export const HeaderActions = ({ actions, onAction }: HeaderActionsProps): ReactElement | null =>
  actions.length === 0 ? null : (
    <View style={styles.row} testID="header-actions">
      {actions.map((action) => (
        <Button
          key={action}
          mode="outlined"
          compact
          onPress={() => onAction?.(action)}
          style={styles.button}
          contentStyle={styles.content}
          textColor={colors.authAction}
          accessibilityRole="button"
          accessibilityLabel={ACTION_LABELS[action]}
          testID={`header-action-${action}`}
        >
          {ACTION_LABELS[action]}
        </Button>
      ))}
    </View>
  );

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  button: {
    minHeight: MIN_TOUCH_TARGET,
    justifyContent: 'center',
  },
  content: {
    minHeight: MIN_TOUCH_TARGET,
  },
});
