import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { EditorTool } from '../../types/game';
import { SWISS_COLORS } from '../../theme/swissTheme';
import { EDITOR_TOOLS, ToolIcon } from './StudioIcons';

export interface EditPaletteProps {
  readonly activeTool: EditorTool;
  readonly onSelectTool: (tool: EditorTool) => void;
}

/** Нижняя палитра инструментов конструктора уровней (`EDIT`). */
export const EditPalette: React.FC<EditPaletteProps> = ({
  activeTool,
  onSelectTool,
}) => {
  const activeToolMeta = useMemo(
    () => EDITOR_TOOLS.find((t) => t.id === activeTool) ?? EDITOR_TOOLS[0],
    [activeTool],
  );

  return (
    <View style={styles.bottomEditDeck}>
      <Text numberOfLines={1} style={styles.deckHintText}>
        {activeToolMeta.hint}
      </Text>

      <View style={styles.paletteGrid}>
        {EDITOR_TOOLS.map((tool) => {
          const isActive = activeTool === tool.id;
          return (
            <Pressable
              key={tool.id}
              onPress={() => onSelectTool(tool.id)}
              style={[styles.paletteBtn, isActive && styles.paletteBtnActive]}
            >
              <ToolIcon tool={tool.id} active={isActive} />
              <Text
                numberOfLines={1}
                style={[
                  styles.paletteBtnLabel,
                  isActive && styles.paletteBtnLabelActive,
                ]}
              >
                {tool.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  bottomEditDeck: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 10,
    borderTopWidth: 2,
    borderTopColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.paper,
    gap: 8,
  },
  deckHintText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#444440',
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
    borderColor: SWISS_COLORS.ink,
    backgroundColor: SWISS_COLORS.white,
    width: '23.8%',
    justifyContent: 'center',
  },
  paletteBtnActive: {
    backgroundColor: SWISS_COLORS.ink,
  },
  paletteBtnLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: SWISS_COLORS.ink,
    letterSpacing: 0.1,
    flexShrink: 1,
  },
  paletteBtnLabelActive: {
    color: SWISS_COLORS.white,
  },
});

