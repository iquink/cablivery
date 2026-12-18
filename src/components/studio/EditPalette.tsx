import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { EditorTool } from '../../types/game';
import {
  BORDERS,
  CONTROL_HEIGHTS,
  FONT_SIZES,
  GAP,
  ShellTheme,
  SPACING,
  TYPOGRAPHY,
} from '../../theme';
import { useAppPreferences } from '../../i18n';
import { UiChip } from '../ui';
import { EDITOR_TOOL_ORDER, ToolIcon } from './StudioIcons';

export interface EditPaletteProps {
  readonly activeTool: EditorTool;
  readonly onSelectTool: (tool: EditorTool) => void;
}

/** Нижняя палитра 12 инструментов конструктора уровней (`EDIT`, сетка 4×3) на базе `UiChip`. */
export const EditPalette: React.FC<EditPaletteProps> = ({
  activeTool,
  onSelectTool,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);

  return (
    <View style={styles.bottomEditDeck}>
      <Text numberOfLines={1} style={styles.deckHintText}>
        {t.tools[activeTool].hint}
      </Text>

      <View style={styles.paletteGrid}>
        {EDITOR_TOOL_ORDER.map((toolId) => {
          const isActive = activeTool === toolId;
          return (
            <UiChip
              key={toolId}
              size="sm"
              active={isActive}
              onPress={() => onSelectTool(toolId)}
              label={t.tools[toolId].label}
              iconLeft={
                <ToolIcon
                  tool={toolId}
                  active={isActive}
                  shellTheme={shellTheme}
                />
              }
              style={styles.paletteChip}
              textStyle={styles.paletteChipText}
            />
          );
        })}
      </View>
    </View>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    bottomEditDeck: {
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.md,
      paddingBottom: SPACING.base,
      borderTopWidth: BORDERS.strong,
      borderTopColor: shell.borderStrong,
      backgroundColor: shell.bg,
      gap: GAP.md,
    },
    deckHintText: {
      ...TYPOGRAPHY.caption,
      color: shell.textSecondary,
      textAlign: 'center',
    },
    paletteGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: GAP.tight + 1,
      justifyContent: 'center',
    },
    paletteChip: {
      width: '23.8%',
      minHeight: CONTROL_HEIGHTS.buttonSm + 2,
      paddingHorizontal: SPACING.xs + 1,
      borderWidth: BORDERS.strong,
    },
    paletteChipText: {
      fontSize: FONT_SIZES.xxs,
      fontWeight: '800',
      letterSpacing: 0.1,
    },
  });
}
