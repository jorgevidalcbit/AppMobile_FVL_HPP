/**
 * The contact notice of the Hospital Padrino on P-05 (HU-04): MSG-34 as a critical notice that stays
 * on screen with the HPP confirmed. It has no button; it does not block anything. The text is the
 * rules engine's.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import type { ReactElement } from 'react';
import { View } from 'react-native';

import { Notice } from '../../../../shared/components/notice';

export type ContactNoticeProps = {
  readonly text: string;
};

export const ContactNotice = ({ text }: ContactNoticeProps): ReactElement => (
  <View testID="diagnosis-contact-notice">
    <Notice message={text} />
  </View>
);
