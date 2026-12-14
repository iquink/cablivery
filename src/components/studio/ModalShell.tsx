import React, { useMemo } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { ShellTheme } from '../../theme/swissTheme';
import { useAppPreferences } from '../../i18n';
import { useModalSheetMaxHeight } from './useModalSheetMaxHeight';

export interface ModalPrimaryAction {
  readonly label: string;
  readonly onPress: () => void;
  readonly disabled?: boolean;
}

export interface ModalFrameProps {
  readonly title: string;
  readonly titleIcon?: React.ReactNode;
  /** Кнопка «← Назад» в левом слоте шапки — показывается строго когда есть куда вернуться. */
  readonly onBack?: () => void;
  readonly backLabel?: string;
  /** Закрытие окна по крестику и (по умолчанию) по тапу на затемнённую подложку. */
  readonly onClose?: () => void;
  /** Переопределяет действие по тапу на подложку (например, возврат к списку из оверлея превью). */
  readonly onBackdropPress?: () => void;
  readonly showCloseButton?: boolean;
  readonly closeDisabled?: boolean;
  readonly dismissOnBackdrop?: boolean;
  readonly headerRightExtra?: React.ReactNode;
  readonly maxHeightFraction?: number;
  readonly minHeightFraction?: number;
  /**
   * Фиксированная высота карточки модалки как доля от доступной высоты экрана (`safe area`).
   * Предотвращает скачки высоты при переключении вкладок с разным количеством карточек.
   */
  readonly fixedHeightFraction?: number;
  readonly scrollable?: boolean;
  readonly keyboardAvoiding?: boolean;
  readonly keyboardShouldPersistTaps?: 'always' | 'never' | 'handled';
  readonly contentContainerStyle?: StyleProp<ViewStyle>;
  readonly bodyContainerStyle?: StyleProp<ViewStyle>;
  /**
   * Пользовательский футер (например, пара кнопок «Отмена» + «Загрузить»).
   * Когда передан `footer`, единая кнопка закрытия `primaryCloseAction` не добавляется.
   */
  readonly footer?: React.ReactNode;
  /** Единая нижняя кнопка для информационных/просмотровых окон без собственного набора действий. */
  readonly primaryCloseAction?: ModalPrimaryAction;
  /** Если `true`, рендерится как абсолютный оверлей поверх уже открытого `<Modal>`. */
  readonly asOverlay?: boolean;
  readonly children: React.ReactNode;
}

export interface ModalShellProps extends Omit<ModalFrameProps, 'asOverlay'> {
  readonly visible: boolean;
  readonly animationType?: 'none' | 'slide' | 'fade';
  readonly onRequestClose?: () => void;
  /** Дочерний оверлей внутри того же `<Modal>` (например, предпросмотр поверх списка уровней). */
  readonly overlay?: React.ReactNode;
}

/**
 * Базовый визуальный каркас карточки модального окна (подложка, шапка, тело и футер).
 *
 * Почему подложка закрытия вынесена отдельным соседним слоем `StyleSheet.absoluteFill` под карточкой,
 * а не родительским `Pressable`: обёрточный `Pressable` перехватывает вертикальные жесты скролла
 * у вложенных `ScrollView` / `FlatList` на мобильных платформах.
 */
export const ModalFrame: React.FC<ModalFrameProps> = ({
  title,
  titleIcon,
  onBack,
  backLabel,
  onClose,
  onBackdropPress,
  showCloseButton = true,
  closeDisabled = false,
  dismissOnBackdrop = true,
  headerRightExtra,
  maxHeightFraction = 0.88,
  minHeightFraction,
  fixedHeightFraction,
  scrollable = false,
  keyboardAvoiding = false,
  keyboardShouldPersistTaps = 'handled',
  contentContainerStyle,
  bodyContainerStyle,
  footer,
  primaryCloseAction,
  asOverlay = false,
  children,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);
  const maxHeight = useModalSheetMaxHeight(maxHeightFraction);
  const minHeight = useModalSheetMaxHeight(minHeightFraction ?? 0);
  const fixedHeight = useModalSheetMaxHeight(fixedHeightFraction ?? 0);

  const backdropAction = onBackdropPress ?? onClose;
  const canDismissBackdrop =
    dismissOnBackdrop && !closeDisabled && Boolean(backdropAction);
  const hasBack = Boolean(onBack);
  const hasCloseBtn = showCloseButton && Boolean(onClose);

  const sheetSizeStyle: ViewStyle = fixedHeightFraction
    ? { height: fixedHeight, maxHeight }
    : {
        maxHeight,
        ...(minHeightFraction ? { minHeight } : null),
      };

  const renderFooter = () => {
    if (footer !== undefined) {
      if (footer === null) return null;
      return <View style={styles.footer}>{footer}</View>;
    }
    if (primaryCloseAction) {
      return (
        <View style={styles.footer}>
          <Pressable
            disabled={primaryCloseAction.disabled}
            onPress={primaryCloseAction.onPress}
            style={({ pressed }) => [
              styles.primaryCloseBtn,
              primaryCloseAction.disabled && styles.btnDisabled,
              pressed && !primaryCloseAction.disabled && styles.btnPressed,
            ]}
          >
            <Text style={styles.primaryCloseBtnText}>
              {primaryCloseAction.label}
            </Text>
          </Pressable>
        </View>
      );
    }
    return null;
  };

  const card = (
    <View style={[styles.dialogSheet, sheetSizeStyle]}>
      <View style={styles.modalHeader}>
        {hasBack && (
          <Pressable
            onPress={onBack}
            style={({ pressed }) => [
              styles.backBtn,
              pressed && styles.btnPressed,
            ]}
          >
            <Text style={styles.backBtnText}>
              {backLabel ?? t.modalShell.backBtn}
            </Text>
          </Pressable>
        )}

        <View
          style={[
            styles.headerTitleWrap,
            hasBack && styles.headerTitleWrapCentered,
          ]}
        >
          {titleIcon}
          <Text
            numberOfLines={1}
            style={[
              styles.modalTitle,
              hasBack && styles.modalTitleCentered,
            ]}
          >
            {title}
          </Text>
        </View>

        {(headerRightExtra || hasCloseBtn) && (
          <View style={styles.headerRightRow}>
            {headerRightExtra}
            {hasCloseBtn && (
              <Pressable
                disabled={closeDisabled}
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel={t.modalShell.closeA11y}
                style={({ pressed }) => [
                  styles.modalCloseBtn,
                  closeDisabled && styles.closeBtnDisabled,
                  pressed && !closeDisabled && styles.btnPressed,
                ]}
              >
                <Text
                  style={[
                    styles.modalCloseText,
                    closeDisabled && styles.closeTextDisabled,
                  ]}
                >
                  ×
                </Text>
              </Pressable>
            )}
          </View>
        )}
      </View>

      {scrollable ? (
        <ScrollView
          style={styles.scrollArea}
          contentContainerStyle={[styles.scrollContent, contentContainerStyle]}
          keyboardShouldPersistTaps={keyboardShouldPersistTaps}
        >
          {children}
        </ScrollView>
      ) : (
        <View
          style={[
            styles.bodyFlex,
            Boolean(fixedHeightFraction || minHeightFraction) &&
              styles.bodyFlexGrow,
            bodyContainerStyle,
          ]}
        >
          {children}
        </View>
      )}

      {renderFooter()}
    </View>
  );

  return (
    <View style={asOverlay ? styles.overlayBackdrop : styles.modalBackdrop}>
      <Pressable
        accessible={false}
        style={styles.backdropDismissLayer}
        onPress={canDismissBackdrop ? backdropAction : undefined}
      />
      {keyboardAvoiding ? (
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.keyboardWrap}
          pointerEvents="box-none"
        >
          {card}
        </KeyboardAvoidingView>
      ) : (
        card
      )}
    </View>
  );
};

/**
 * Единый компонент-каркас модальных окон Cablivery:
 * согласованная шапка (`← Назад` только при наличии возврата, заголовок и `×`),
 * закрытие по тапу на затемнённый фон без перехвата скролла внутри карточки и гибкий футер.
 */
export const ModalShell: React.FC<ModalShellProps> = ({
  visible,
  animationType = 'fade',
  onRequestClose,
  overlay,
  ...frameProps
}) => {
  const handleSystemBack = () => {
    if (onRequestClose) {
      onRequestClose();
      return;
    }
    if (!frameProps.closeDisabled) {
      frameProps.onClose?.();
    }
  };

  const hasOverlay = Boolean(overlay);

  return (
    <Modal
      visible={visible}
      animationType={animationType}
      transparent
      onRequestClose={handleSystemBack}
    >
      <View style={staticStyles.root}>
        {/*
          Когда поверх открыт дочерний оверлей (например, превью уровня поверх списка уровней),
          скрываем базовое окно через `display: 'none'`:
          - полностью исключается визуальное наложение двух модалок и двойное затемнение фона;
          - список остаётся смонтированным, поэтому при возврате «← Назад» сохраняются активная
            вкладка, текущая страница пагинации и позиция скролла.
        */}
        <View
          style={hasOverlay ? staticStyles.hiddenBaseLayer : staticStyles.root}
        >
          <ModalFrame {...frameProps} />
        </View>
        {overlay}
      </View>
    </Modal>
  );
};

const staticStyles = StyleSheet.create({
  root: {
    flex: 1,
  },
  hiddenBaseLayer: {
    display: 'none',
  },
});

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    btnPressed: {
      opacity: 0.74,
    },
    btnDisabled: {
      opacity: 0.45,
    },
    modalBackdrop: {
      flex: 1,
      backgroundColor: shell.backdrop,
      justifyContent: 'center',
      padding: 14,
    },
    overlayBackdrop: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      backgroundColor: shell.backdrop,
      justifyContent: 'center',
      padding: 14,
    },
    backdropDismissLayer: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      zIndex: 0,
    },
    keyboardWrap: {
      width: '100%',
      justifyContent: 'center',
      zIndex: 1,
    },
    dialogSheet: {
      zIndex: 1,
      overflow: 'hidden',
      backgroundColor: shell.bg,
      borderWidth: 2.5,
      borderColor: shell.modalBorder,
    },
    modalHeader: {
      minHeight: 50,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderBottomWidth: 2,
      borderBottomColor: shell.borderStrong,
      backgroundColor: shell.surfaceElevated,
    },
    backBtn: {
      paddingHorizontal: 8,
      paddingVertical: 5,
      borderWidth: 1.8,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surfaceSubtle,
    },
    backBtnText: {
      fontSize: 10,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.5,
    },
    headerTitleWrap: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      minWidth: 0,
    },
    headerTitleWrapCentered: {
      justifyContent: 'center',
    },
    modalTitle: {
      flexShrink: 1,
      fontSize: 13,
      fontWeight: '900',
      color: shell.textPrimary,
      letterSpacing: 0.8,
    },
    modalTitleCentered: {
      textAlign: 'center',
    },
    headerRightRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    modalCloseBtn: {
      width: 28,
      height: 28,
      borderWidth: 2,
      borderColor: shell.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: shell.surfaceSubtle,
    },
    closeBtnDisabled: {
      borderColor: shell.borderDisabled,
      backgroundColor: shell.surfaceDisabled,
    },
    modalCloseText: {
      fontSize: 16,
      lineHeight: 18,
      fontWeight: '900',
      color: shell.textPrimary,
    },
    closeTextDisabled: {
      color: shell.textDisabled,
    },
    scrollArea: {
      flexGrow: 0,
      flexShrink: 1,
    },
    scrollContent: {
      padding: 14,
      gap: 12,
    },
    bodyFlex: {
      flexShrink: 1,
      minHeight: 0,
    },
    bodyFlexGrow: {
      flexGrow: 1,
    },
    footer: {
      paddingHorizontal: 14,
      paddingVertical: 11,
      borderTopWidth: 2,
      borderTopColor: shell.borderStrong,
      backgroundColor: shell.surfaceElevated,
      gap: 8,
    },
    primaryCloseBtn: {
      paddingVertical: 11,
      borderWidth: 2,
      borderColor: shell.accentFill,
      backgroundColor: shell.accentFill,
      alignItems: 'center',
    },
    primaryCloseBtnText: {
      fontSize: 11,
      fontWeight: '900',
      color: shell.accentText,
      letterSpacing: 0.8,
    },
  });
}
