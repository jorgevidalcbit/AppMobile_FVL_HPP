/**
 * P-06 «Severidad y estadio» (HU-07): the stage of the hemorrhage the rules engine gives for the
 * saved measurements, as a banner with the stage and MSG-11, the two rows that say where it comes
 * from (by IC and by volume), the findings of the last evaluation and the button «Iniciar manejo
 * inmediato». The stage is read, never decided here, and never stored; the notice is the engine's.
 * With the mark of massive hemorrhage on (HU-10) the banner «Hemorragia masiva» with MSG-13 comes
 * next to the stage, and the consultation aids of HU-08 (wheel of the shock index, shock table and,
 * in medium or high complexity, «Gases arteriales») are always offered below. Without a confirmed
 * hemorrhage there is no stage to show. «Volver al resultado» is always there:
 * the stack has no native header and no swipe back, so P-06 brings its own way back to P-05.
 *
 * @author Jorge Vidal Orozco
 * @version 1.4.0
 */

import type { ReactElement } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '../../../../core/theme';
import { Notice } from '../../../../shared/components/notice';
import { LargeButton } from '../../../../shared/ui/large-button';
import { DEATH_FACTOR_IDS, type ShockAid, aidsForLevel } from '../../../atencion';
import { DeathFactorsBox } from '../diagnosis/death-factors-box';
import { AidsList } from '../aids/aids-list';
import { FindingsList } from './findings-list';
import { MassiveBanner } from './massive-banner';
import {
  actionsOf,
  byIcTextOf,
  byVolumeTextOf,
  findingLinesOf,
  noticeTextOf,
  stageTitleOf,
} from './severity-lines';
import { SEVERITY_TEXTS } from './severity-texts';
import { StageBanner } from './stage-banner';
import { useSeverity, type SeverityServices } from './use-severity';

export type SeverityScreenProps = {
  readonly attentionId: string;
  readonly userId: string | null;
  // La pantalla vuelve a leer cuando cambia (al recuperar el foco).
  readonly refreshKey?: string;
  // «Iniciar manejo inmediato»: abre el manejo del estadio (HU-11).
  readonly onStartManagement: () => void;
  // Abre una ayuda de consulta (HU-08); se vuelve a P-06 con «Volver».
  readonly onOpenAid: (aid: ShockAid) => void;
  // Estadio III sin peso: abre los datos de la paciente para registrarlo (HUHPP_006, escenario 3).
  readonly onRegisterWeight: () => void;
  // «Volver al resultado»: deja el estadio y vuelve a P-05.
  readonly onBack: () => void;
  // Solo para pruebas.
  readonly services?: SeverityServices;
};

export const SeverityScreen = ({
  attentionId,
  userId,
  refreshKey,
  onStartManagement,
  onOpenAid,
  onRegisterWeight,
  onBack,
  services,
}: SeverityScreenProps): ReactElement => {
  const insets = useSafeAreaInsets();
  const { state, reload } = useSeverity({ attentionId, userId, refreshKey, services });
  const footerPadding = Math.max(insets.bottom, 16);

  if (state.status === 'loading') {
    return (
      <View style={styles.root} testID="severity-screen">
        <View style={styles.content}>
          <Text variant="titleMedium" style={styles.text} testID="severity-loading">
            {SEVERITY_TEXTS.loading}
          </Text>
        </View>
      </View>
    );
  }

  if (state.status === 'error') {
    const message =
      state.kind === 'rules'
        ? SEVERITY_TEXTS.rulesUnavailable
        : state.kind === 'not-found'
          ? SEVERITY_TEXTS.notFound
          : SEVERITY_TEXTS.readError;
    return (
      <View style={styles.root} testID="severity-screen">
        <View style={styles.content}>
          <View testID={state.kind === 'rules' ? 'severity-rules-unavailable' : 'severity-error'}>
            <Notice message={message} />
          </View>
        </View>
        <View style={[styles.footer, { paddingBottom: footerPadding }]}>
          {state.kind === 'not-found' ? null : (
            <LargeButton label={SEVERITY_TEXTS.retry} onPress={reload} testID="severity-retry" />
          )}
          <LargeButton
            label={SEVERITY_TEXTS.backToResult}
            onPress={onBack}
            variant="secondary"
            testID="severity-back"
          />
        </View>
      </View>
    );
  }

  const { view } = state;
  const { severity } = view;
  const actions = actionsOf(severity, view.open);

  return (
    <View style={styles.root} testID="severity-screen">
      <ScrollView contentContainerStyle={styles.content}>
        <Text variant="headlineSmall" style={styles.heading} accessibilityRole="header">
          {SEVERITY_TEXTS.title}
        </Text>
        {severity === null ? (
          <Text variant="titleMedium" style={styles.text} testID="severity-undetermined">
            {SEVERITY_TEXTS.undetermined}
          </Text>
        ) : (
          <>
            <StageBanner
              stage={severity.stage}
              title={stageTitleOf(severity)}
              message={noticeTextOf(severity)}
            />
            <MassiveBanner massive={severity.massive} />
            {view.weightMissing ? (
              <View style={styles.weight} testID="severity-weight-missing">
                <Notice message={SEVERITY_TEXTS.weightMissing} />
                {view.open ? (
                  <LargeButton
                    label={SEVERITY_TEXTS.registerWeight}
                    onPress={onRegisterWeight}
                    variant="secondary"
                    accessibilityHint={SEVERITY_TEXTS.registerWeightHint}
                    testID="severity-register-weight"
                  />
                ) : null}
              </View>
            ) : null}
            <View style={styles.origin}>
              <Text variant="titleMedium" style={styles.text} accessible testID="severity-by-ic">
                {byIcTextOf(severity)}
              </Text>
              <Text
                variant="titleMedium"
                style={styles.text}
                accessible
                testID="severity-by-volume"
              >
                {byVolumeTextOf(severity)}
              </Text>
            </View>
            <FindingsList lines={findingLinesOf(severity.findings)} />
            {/* HUHPP_007: el aviso se puede consultar durante la atención, no solo en P-05 (V-54). */}
            <DeathFactorsBox
              factors={DEATH_FACTOR_IDS.map((id) => ({ id }))}
              testID="severity-death-factors"
            />
          </>
        )}
        <AidsList aids={aidsForLevel(view.level)} onOpen={onOpenAid} />
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: footerPadding }]}>
        {actions.startManagement ? (
          <LargeButton
            label={SEVERITY_TEXTS.startManagement}
            onPress={onStartManagement}
            accessibilityHint={SEVERITY_TEXTS.startManagementHint}
            testID="severity-start-management"
          />
        ) : null}
        <LargeButton
          label={SEVERITY_TEXTS.backToResult}
          onPress={onBack}
          variant="secondary"
          accessibilityHint={SEVERITY_TEXTS.backToResultHint}
          testID="severity-back"
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.authBackground,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 16,
    gap: 16,
  },
  heading: {
    color: colors.authAction,
    fontWeight: '700',
  },
  text: {
    color: colors.authText,
  },
  origin: {
    gap: 8,
  },
  weight: {
    gap: 12,
  },
  footer: {
    paddingHorizontal: 24,
    paddingTop: 8,
    gap: 12,
    backgroundColor: colors.authBackground,
  },
});
