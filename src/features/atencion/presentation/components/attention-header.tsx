/**
 * Persistent header P-00 of an attention (CA-E06). It shows the level, the code and the sync state
 * and, when there is data, the IC, the volume, the stage, the stopwatch, the next milestone and the
 * actions. It is drawn above the scrolling area, so it never covers a field. With enlarged text or
 * a short screen it uses one line (level, stage, stopwatch) and leaves the rest behind «Ver más».
 * A closed attention has no header.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { useState, type ReactElement } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Button } from 'react-native-paper';

import { colors } from '../../../../core/theme';
import { SyncStateBadge } from '../../../../shared/ui/sync-state-badge';
import { isCompactHeader, type HeaderAction, type HeaderView } from '../../domain';
import { HEADER_TEXTS } from '../header-texts';
import { AttentionCodeLabel } from './attention-code-label';
import { HeaderActions } from './header-actions';
import { LevelLabel } from './level-label';
import { MassiveHemorrhageBanner } from './massive-hemorrhage-banner';
import { MeasurementSlots } from './measurement-slots';
import { StageIndicator } from './stage-indicator';
import { NextMilestoneLabel, Stopwatch } from './stopwatch';

export type AttentionHeaderProps = {
  readonly view: HeaderView;
  // Medidas de la pantalla; por defecto las del sistema. Las pruebas las fijan para cada caso.
  readonly fontScale?: number;
  readonly height?: number;
  readonly onAction?: (action: HeaderAction) => void;
  // Reintento manual cuando el estado es «error».
  readonly onRetry?: () => void;
};

const MIN_TOUCH_TARGET = 48;

export const AttentionHeader = ({
  view,
  fontScale,
  height,
  onAction,
  onRetry,
}: AttentionHeaderProps): ReactElement | null => {
  const window = useWindowDimensions();
  const [expanded, setExpanded] = useState(false);
  if (view.closed) {
    return null;
  }
  const compact = isCompactHeader({
    fontScale: fontScale ?? window.fontScale,
    height: height ?? window.height,
  });

  const stopwatch = view.stopwatch ? (
    <Stopwatch
      stopwatch={view.stopwatch}
      nextMilestone={view.nextMilestone}
      showNextMilestone={!compact}
    />
  ) : null;

  const details = (
    <>
      <View style={styles.row}>
        <AttentionCodeLabel code={view.code} />
      </View>
      <MeasurementSlots ic={view.ic} volumeMl={view.volumeMl} />
      {view.massive ? <MassiveHemorrhageBanner /> : null}
      {compact && view.nextMilestone ? <NextMilestoneLabel milestone={view.nextMilestone} /> : null}
      <HeaderActions actions={view.actions} onAction={onAction} />
      <SyncStateBadge state={view.syncState} onRetry={onRetry} />
    </>
  );

  return (
    <View
      style={styles.root}
      accessibilityRole="header"
      accessibilityLabel={HEADER_TEXTS.region}
      testID={compact ? 'attention-header-compact' : 'attention-header'}
    >
      <View style={styles.row}>
        {view.level ? <LevelLabel level={view.level} /> : null}
        {view.stage ? <StageIndicator stage={view.stage} /> : null}
        {compact ? stopwatch : null}
      </View>
      {compact ? null : (
        <>
          {stopwatch}
          {details}
        </>
      )}
      {compact && expanded ? details : null}
      {compact ? (
        <Button
          mode="text"
          compact
          onPress={() => setExpanded((current) => !current)}
          style={styles.more}
          accessibilityRole="button"
          accessibilityLabel={expanded ? HEADER_TEXTS.seeLess : HEADER_TEXTS.seeMore}
          testID="header-see-more"
        >
          {expanded ? HEADER_TEXTS.seeLess : HEADER_TEXTS.seeMore}
        </Button>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.authOutline,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  more: {
    alignSelf: 'flex-end',
    minHeight: MIN_TOUCH_TARGET,
    justifyContent: 'center',
  },
});
