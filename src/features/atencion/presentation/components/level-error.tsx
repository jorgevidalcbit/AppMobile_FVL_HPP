/**
 * Message MSG-01 under the level buttons: an alert that is announced as soon as it appears
 * (CA-01.2, CA-01.8).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { View } from 'react-native';

import { Notice } from '../../../../shared/components/notice';
import { LEVEL_REQUIRED_MESSAGE } from '../attention-texts';

export const LevelError = (): ReactElement => (
  <View testID="level-error">
    <Notice message={LEVEL_REQUIRED_MESSAGE} />
  </View>
);
