import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { EditorTool } from '../../types/game';
import { ShellTheme } from '../../theme/swissTheme';
import { useAppPreferences } from '../../i18n';
import { EDITOR_TOOL_ORDER, ToolIcon } from './StudioIcons';

export interface EditPaletteProps {
  readonly activeTool: EditorTool;
  readonly onSelectTool: (tool: EditorTool) => void;
}

/** Нижняя палитра инструментов конструктора уровней (`EDIT`). */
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
            <Pressable
              key={toolId}
              onPress={() => onSelectTool(toolId)}
              style={[styles.paletteBtn, isActive && styles.paletteBtnActive]}
            >
              <ToolIcon
                tool={toolId}
                active={isActive}
                shellTheme={shellTheme}
              />
              <Text
                numberOfLines={1}
                style={[
                  styles.paletteBtnLabel,
                  isActive && styles.paletteBtnLabelActive,
                ]}
              >
                {t.tools[toolId].label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    bottomEditDeck: {
      paddingHorizontal: 12,
      paddingTop: 8,
      paddingBottom: 10,
      borderTopWidth: 2,
      borderTopColor: shell.borderStrong,
      backgroundColor: shell.bg,
      gap: 8,
    },
    deckHintText: {
      fontSize: 10,
      fontWeight: '700',
      color: shell.textSecondary,
      letterSpacing: 0.4,
      textAlign: 'center',
    },
    paletteGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 5,
      justifyContent: 'center',
    },
    paletteBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingVertical: 6,
      paddingHorizontal: 5,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
      width: '23.8%',
      justifyContent: 'center',
    },
    paletteBtnActive: {
      backgroundColor: shell.accentFill,
      borderColor: shell.accentFill,
    },
    paletteBtnLabel: {
      fontSize: 9,
      fontWeight: '800',
      color: shell.textPrimary,
      letterSpacing: 0.1,
      flexShrink: 1,
    },
    paletteBtnLabelActive: {
      color: shell.accentText,
    },
  });
}
