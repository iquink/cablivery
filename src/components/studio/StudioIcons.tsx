import React from 'react';
import Svg, {
  Circle,
  Ellipse,
  Line,
  Path,
  Polygon,
  Rect,
} from 'react-native-svg';
import { EditorTool } from '../../types/game';
import {
  BOARD_COLORS,
  CHANNEL_COLORS,
  LIGHT_SHELL_THEME,
  ShellTheme,
} from '../../theme/swissTheme';

/** Единая толщина штриха для всех иконок шапки, игровой панели, настроек и карточек. */
export const ACTION_ICON_STROKE_WIDTH = 1.7;

/** Общий контракт геометрических SVG-иконок интерфейса Cablivery. */
export interface StudioIconProps {
  readonly color?: string;
  readonly size?: number;
  readonly strokeWidth?: number;
}

/** Контракт переключаемых иконок состояния (лайк, отметка прохождения). */
export interface ToggleableIconProps extends StudioIconProps {
  readonly filled?: boolean;
}

/** Фиксированный порядок инструментов конструктора `EDIT` в нижней палитре. */
export const EDITOR_TOOL_ORDER: readonly EditorTool[] = [
  'TILE',
  'EDGE',
  'PLAYER',
  'EXIT',
  'REPEATER',
  'BUTTON',
  'PORTAL_GUN',
  'HACK_REMOTE',
  'INVISIBILITY',
  'CRATE',
  'WALL',
  'MONSTER',
  'HUNTER',
  'SENTRY',
];

export const ToolIcon: React.FC<{
  readonly tool: EditorTool;
  readonly active: boolean;
  readonly shellTheme?: ShellTheme;
}> = ({ tool, active, shellTheme = LIGHT_SHELL_THEME }) => {
  const stroke = active ? shellTheme.accentText : shellTheme.textPrimary;
  const invFill = active ? shellTheme.accentFill : shellTheme.surface;

  switch (tool) {
    case 'TILE':
      return (
        <Svg width={18} height={18} viewBox="0 0 18 18">
          <Polygon
            points="9,3 16,9 9,15 2,9"
            fill={invFill}
            stroke={stroke}
            strokeWidth={1.8}
          />
        </Svg>
      );
    case 'EDGE':
      return (
        <Svg width={18} height={18} viewBox="0 0 18 18">
          <Line
            x1={4}
            y1={13}
            x2={14}
            y2={5}
            stroke={stroke}
            strokeWidth={2.2}
          />
          <Circle
            cx={4}
            cy={13}
            r={2.6}
            fill={invFill}
            stroke={stroke}
            strokeWidth={1.6}
          />
          <Circle
            cx={14}
            cy={5}
            r={2.6}
            fill={invFill}
            stroke={stroke}
            strokeWidth={1.6}
          />
        </Svg>
      );
    case 'PLAYER':
      return (
        <Svg width={18} height={18} viewBox="0 0 18 18">
          <Rect
            x={3}
            y={3}
            width={12}
            height={12}
            fill={BOARD_COLORS.white}
            stroke={stroke}
            strokeWidth={1.8}
          />
          <Circle cx={9} cy={9} r={2.4} fill={BOARD_COLORS.ink} />
        </Svg>
      );
    case 'EXIT':
      return (
        <Svg width={18} height={18} viewBox="0 0 18 18">
          {/* Монитор сервера без галочки */}
          <Rect
            x={4}
            y={1.8}
            width={10}
            height={6.2}
            fill={invFill}
            stroke={stroke}
            strokeWidth={1.5}
          />
          <Line x1={6} y1={4.2} x2={12} y2={4.2} stroke={stroke} strokeWidth={1.1} />
          <Line x1={6} y1={6} x2={9.8} y2={6} stroke={stroke} strokeWidth={1.1} />
          <Line x1={9} y1={8} x2={9} y2={10} stroke={stroke} strokeWidth={1.6} />
          {/* Серверный корпус-стойка */}
          <Rect
            x={3}
            y={10}
            width={12}
            height={6.2}
            fill={invFill}
            stroke={stroke}
            strokeWidth={1.6}
          />
          <Line x1={5} y1={12.4} x2={10.5} y2={12.4} stroke={stroke} strokeWidth={1.2} />
          <Line x1={5} y1={14.3} x2={10.5} y2={14.3} stroke={stroke} strokeWidth={1.2} />
          <Circle cx={12.8} cy={13.3} r={1} fill={stroke} />
        </Svg>
      );
    case 'REPEATER':
      return (
        <Svg width={18} height={18} viewBox="0 0 18 18">
          {/* Плоская вилка и розетка с разрывом в стиле Swiss */}
          <Line x1={1} y1={9} x2={3} y2={9} stroke={stroke} strokeWidth={1.6} />
          <Rect
            x={3}
            y={6}
            width={4}
            height={6}
            fill={invFill}
            stroke={stroke}
            strokeWidth={1.5}
          />
          <Line x1={7} y1={7.6} x2={8.7} y2={7.6} stroke={stroke} strokeWidth={1.4} />
          <Line x1={7} y1={10.4} x2={8.7} y2={10.4} stroke={stroke} strokeWidth={1.4} />
          <Rect
            x={11}
            y={6}
            width={4}
            height={6}
            fill={invFill}
            stroke={stroke}
            strokeWidth={1.5}
          />
          <Line x1={15} y1={9} x2={17} y2={9} stroke={stroke} strokeWidth={1.6} />
          {/* Штрихи разрыва сверху и снизу */}
          <Line x1={9.4} y1={2.5} x2={9.4} y2={4.5} stroke={stroke} strokeWidth={1.3} />
          <Line x1={9.4} y1={13.5} x2={9.4} y2={15.5} stroke={stroke} strokeWidth={1.3} />
        </Svg>
      );
    case 'BUTTON':
      return (
        <Svg width={18} height={18} viewBox="0 0 18 18">
          <Polygon
            points="9,2.5 16,9 9,15.5 2,9"
            fill={invFill}
            stroke={CHANNEL_COLORS.A}
            strokeWidth={1.8}
          />
          <Polygon
            points="9,5.3 13,9 9,12.7 5,9"
            fill={CHANNEL_COLORS.A}
            stroke={BOARD_COLORS.ink}
            strokeWidth={1.3}
          />
        </Svg>
      );
    case 'PORTAL_GUN':
      return (
        <Svg width={18} height={18} viewBox="0 0 18 18">
          <Rect
            x={2.5}
            y={5}
            width={10.5}
            height={8}
            rx={2}
            fill={BOARD_COLORS.white}
            stroke={stroke}
            strokeWidth={1.6}
          />
          <Line
            x1={13}
            y1={9}
            x2={16.5}
            y2={9}
            stroke={stroke}
            strokeWidth={2}
            strokeLinecap="round"
          />
          <Circle cx={6} cy={9} r={2} fill={BOARD_COLORS.orangePortal} />
          <Circle cx={9.8} cy={9} r={2} fill={BOARD_COLORS.bluePortal} />
        </Svg>
      );
    case 'HACK_REMOTE':
      return (
        <Svg width={18} height={18} viewBox="0 0 18 18">
          <Line
            x1={11.5}
            y1={7.5}
            x2={11.5}
            y2={3.5}
            stroke={stroke}
            strokeWidth={1.6}
            strokeLinecap="round"
          />
          <Path
            d="M 8.5 3.8 Q 11.5 1.2 14.5 3.8"
            fill="none"
            stroke={BOARD_COLORS.hunterPathLine}
            strokeWidth={1.4}
            strokeLinecap="round"
          />
          <Rect
            x={3.5}
            y={7}
            width={11}
            height={8.5}
            rx={1.5}
            fill={invFill}
            stroke={stroke}
            strokeWidth={1.6}
          />
          <Circle cx={7.5} cy={11.2} r={2.2} fill={BOARD_COLORS.hunterPathLine} />
          <Line
            x1={11.2}
            y1={10}
            x2={12.8}
            y2={10}
            stroke={stroke}
            strokeWidth={1.3}
          />
          <Line
            x1={11.2}
            y1={12.4}
            x2={12.8}
            y2={12.4}
            stroke={stroke}
            strokeWidth={1.3}
          />
        </Svg>
      );
    case 'INVISIBILITY':
      return (
        <Svg width={18} height={18} viewBox="0 0 18 18">
          <Line
            x1={4}
            y1={7.5}
            x2={1.5}
            y2={5.2}
            stroke={stroke}
            strokeWidth={1.6}
            strokeLinecap="round"
          />
          <Rect
            x={4}
            y={3.5}
            width={11}
            height={11}
            rx={2.2}
            fill={BOARD_COLORS.ink}
            stroke={stroke}
            strokeWidth={1.4}
          />
          <Polygon
            points="5.8,7.3 13.2,7.3 12.2,10.7 6.8,10.7"
            fill={BOARD_COLORS.white}
          />
          <Circle cx={8} cy={9} r={0.95} fill={BOARD_COLORS.ink} />
          <Circle cx={11} cy={9} r={0.95} fill={BOARD_COLORS.ink} />
        </Svg>
      );
    case 'CRATE':
      return (
        <Svg width={18} height={18} viewBox="0 0 18 18">
          <Rect
            x={2.5}
            y={2.5}
            width={13}
            height={13}
            fill={BOARD_COLORS.crateTop}
            stroke={stroke}
            strokeWidth={1.5}
          />
          <Rect
            x={5}
            y={5}
            width={8}
            height={8}
            fill={BOARD_COLORS.crateLeft}
            stroke={BOARD_COLORS.crateBrace}
            strokeWidth={1.2}
          />
          <Line
            x1={5}
            y1={13}
            x2={13}
            y2={5}
            stroke={BOARD_COLORS.crateBrace}
            strokeWidth={1.3}
            strokeLinecap="round"
          />
        </Svg>
      );
    case 'WALL':
      return (
        <Svg width={18} height={18} viewBox="0 0 18 18">
          <Polygon
            points="2,8.5 9,12 9,16 2,12.5"
            fill={BOARD_COLORS.wallLeft}
            stroke={stroke}
            strokeWidth={1.3}
            strokeLinejoin="round"
          />
          <Polygon
            points="9,12 16,8.5 16,12.5 9,16"
            fill={BOARD_COLORS.wallRight}
            stroke={stroke}
            strokeWidth={1.3}
            strokeLinejoin="round"
          />
          <Polygon
            points="9,5 16,8.5 9,12 2,8.5"
            fill={BOARD_COLORS.wallTop}
            stroke={stroke}
            strokeWidth={1.3}
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'MONSTER':
      return (
        <Svg width={18} height={18} viewBox="0 0 18 18">
          <Rect
            x={3}
            y={3}
            width={12}
            height={12}
            fill={BOARD_COLORS.ink}
            stroke={stroke}
            strokeWidth={1.5}
          />
          <Polygon
            points="9,5 13,12 9,10.5 5,12"
            fill={BOARD_COLORS.monsterEye}
          />
        </Svg>
      );
    case 'HUNTER':
      return (
        <Svg width={18} height={18} viewBox="0 0 18 18">
          <Rect
            x={3}
            y={3}
            width={12}
            height={12}
            fill={BOARD_COLORS.hunterCalmTop}
            stroke={stroke}
            strokeWidth={1.5}
          />
          <Polygon
            points="9,5.4 12.6,9 9,12.6 5.4,9"
            fill="none"
            stroke={BOARD_COLORS.white}
            strokeWidth={1.4}
          />
          <Circle cx={9} cy={9} r={1.4} fill={BOARD_COLORS.white} />
        </Svg>
      );
    case 'SENTRY':
      return (
        <Svg width={18} height={18} viewBox="0 0 18 18">
          <Circle
            cx={9}
            cy={9}
            r={6.2}
            fill={BOARD_COLORS.hunterCalmTop}
            stroke={stroke}
            strokeWidth={1.5}
          />
          <Polygon
            points="9,5 12.2,11.6 9,10.2 5.8,11.6"
            fill={BOARD_COLORS.white}
          />
        </Svg>
      );
  }
};

export const MenuBurgerIcon: React.FC<StudioIconProps> = ({
  color = BOARD_COLORS.white,
  size = 12,
  strokeWidth = ACTION_ICON_STROKE_WIDTH,
}) => (
  <Svg width={size} height={size} viewBox="0 0 14 14">
    <Line
      x1={1.5}
      y1={3}
      x2={12.5}
      y2={3}
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="square"
    />
    <Line
      x1={1.5}
      y1={7}
      x2={12.5}
      y2={7}
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="square"
    />
    <Line
      x1={1.5}
      y1={11}
      x2={12.5}
      y2={11}
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="square"
    />
  </Svg>
);

export const FolderListIcon: React.FC<StudioIconProps> = ({
  color = BOARD_COLORS.ink,
  size = 15,
  strokeWidth = ACTION_ICON_STROKE_WIDTH,
}) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Path
      d="M1.5 3.5 H6 L7.5 5 H14.5 V13 H1.5 Z"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinejoin="miter"
    />
    <Line
      x1={4.5}
      y1={8}
      x2={11.5}
      y2={8}
      stroke={color}
      strokeWidth={strokeWidth}
    />
    <Line
      x1={4.5}
      y1={10.5}
      x2={9.5}
      y2={10.5}
      stroke={color}
      strokeWidth={strokeWidth}
    />
  </Svg>
);

/** Иконка «Уровни / Этапы» — чёткая швейцарская сетка плиток `2×2`. */
export const TileGridIcon: React.FC<StudioIconProps> = ({
  color = BOARD_COLORS.ink,
  size = 15,
  strokeWidth = ACTION_ICON_STROKE_WIDTH,
}) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Rect
      x={2}
      y={2}
      width={4.8}
      height={4.8}
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
    />
    <Rect
      x={9.2}
      y={2}
      width={4.8}
      height={4.8}
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
    />
    <Rect
      x={2}
      y={9.2}
      width={4.8}
      height={4.8}
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
    />
    <Rect
      x={9.2}
      y={9.2}
      width={4.8}
      height={4.8}
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
    />
  </Svg>
);

/** Иконка «Редактирование» — строгий геометрический карандаш под углом 45°. */
export const EditPencilIcon: React.FC<StudioIconProps> = ({
  color = BOARD_COLORS.ink,
  size = 15,
  strokeWidth = ACTION_ICON_STROKE_WIDTH,
}) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Path
      d="M 2.6 13.4 L 3.4 9.8 L 10.6 2.6 L 13.4 5.4 L 6.2 12.6 Z"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinejoin="miter"
    />
    <Line
      x1={9}
      y1={4.2}
      x2={11.8}
      y2={7}
      stroke={color}
      strokeWidth={strokeWidth}
    />
  </Svg>
);

/** Иконка «Отмена (Undo)» — угловатая стрелка шага назад в духе Deus Ex. */
export const UndoStepIcon: React.FC<StudioIconProps> = ({
  color = BOARD_COLORS.ink,
  size = 15,
  strokeWidth = ACTION_ICON_STROKE_WIDTH,
}) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Path
      d="M 6.2 2.8 L 2.7 6 L 6.2 9.2"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="square"
      strokeLinejoin="miter"
    />
    <Path
      d="M 3.2 6 H 10.4 L 13.3 8.9 V 11.1 L 11.2 13.2 H 5.2"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="square"
      strokeLinejoin="miter"
    />
  </Svg>
);

/** Иконка «Заново (Restart)» — круговая стрелка с треугольником Play внутри. */
export const RestartPlayIcon: React.FC<StudioIconProps> = ({
  color = BOARD_COLORS.ink,
  size = 15,
  strokeWidth = ACTION_ICON_STROKE_WIDTH,
}) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Path
      d="M 13.2 10.5 A 5.8 5.8 0 1 1 12.1 3.9"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="square"
    />
    <Path
      d="M 9.6 4.4 L 12.6 4.4 L 12.6 1.4"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="square"
      strokeLinejoin="miter"
    />
    <Polygon
      points="6.7,5.7 10.6,8 6.7,10.3"
      fill={color}
    />
  </Svg>
);

/** Иконка сохранения копии уровня сообщества в локальную библиотеку. */
export const SaveCopyIcon: React.FC<StudioIconProps> = ({
  color = BOARD_COLORS.ink,
  size = 15,
  strokeWidth = ACTION_ICON_STROKE_WIDTH,
}) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Path
      d="M 2.4 2.4 H 11.4 L 13.6 4.6 V 13.6 H 2.4 Z"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinejoin="miter"
    />
    <Path
      d="M 5 2.4 V 6 H 10.2 V 2.4"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinejoin="miter"
    />
    <Path
      d="M 4.8 13.6 V 9.4 H 11.2 V 13.6"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinejoin="miter"
    />
  </Svg>
);

/** Иконка замка для заблокированного следующего этапа кампании. */
export const LockIcon: React.FC<StudioIconProps> = ({
  color = BOARD_COLORS.ink,
  size = 15,
  strokeWidth = ACTION_ICON_STROKE_WIDTH,
}) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Path
      d="M 5.2 7.2 V 5 A 2.8 2.8 0 0 1 10.8 5 V 7.2"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="square"
    />
    <Rect
      x={3.2}
      y={7.2}
      width={9.6}
      height={6.6}
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
    />
    <Line
      x1={8}
      y1={9.4}
      x2={8}
      y2={11.6}
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="square"
    />
  </Svg>
);

export const GearIcon: React.FC<StudioIconProps> = ({
  color = BOARD_COLORS.ink,
  size = 15,
  strokeWidth = ACTION_ICON_STROKE_WIDTH,
}) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Circle
      cx={8}
      cy={8}
      r={4}
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
    />
    <Circle cx={8} cy={8} r={1.4} fill={color} />
    <Line x1={8} y1={1.1} x2={8} y2={3.2} stroke={color} strokeWidth={strokeWidth} />
    <Line x1={8} y1={12.8} x2={8} y2={14.9} stroke={color} strokeWidth={strokeWidth} />
    <Line x1={1.1} y1={8} x2={3.2} y2={8} stroke={color} strokeWidth={strokeWidth} />
    <Line x1={12.8} y1={8} x2={14.9} y2={8} stroke={color} strokeWidth={strokeWidth} />
    <Line
      x1={3.1}
      y1={3.1}
      x2={4.6}
      y2={4.6}
      stroke={color}
      strokeWidth={strokeWidth}
    />
    <Line
      x1={11.4}
      y1={11.4}
      x2={12.9}
      y2={12.9}
      stroke={color}
      strokeWidth={strokeWidth}
    />
    <Line
      x1={12.9}
      y1={3.1}
      x2={11.4}
      y2={4.6}
      stroke={color}
      strokeWidth={strokeWidth}
    />
    <Line
      x1={4.6}
      y1={11.4}
      x2={3.1}
      y2={12.9}
      stroke={color}
      strokeWidth={strokeWidth}
    />
  </Svg>
);

export const ImportBoxIcon: React.FC<StudioIconProps> = ({
  color = BOARD_COLORS.ink,
  size = 15,
  strokeWidth = ACTION_ICON_STROKE_WIDTH,
}) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Path
      d="M2.2 10.2 V13.6 H13.8 V10.2"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="square"
      strokeLinejoin="miter"
    />
    <Line
      x1={8}
      y1={2}
      x2={8}
      y2={9.8}
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="square"
    />
    <Path
      d="M5.1 7.1 L8 10 L10.9 7.1"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="square"
      strokeLinejoin="miter"
    />
  </Svg>
);

export const ShareBoxIcon: React.FC<StudioIconProps> = ({
  color = BOARD_COLORS.ink,
  size = 15,
  strokeWidth = ACTION_ICON_STROKE_WIDTH,
}) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Path
      d="M2.2 10.2 V13.6 H13.8 V10.2"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="square"
      strokeLinejoin="miter"
    />
    <Line
      x1={8}
      y1={10.2}
      x2={8}
      y2={2.4}
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="square"
    />
    <Path
      d="M5.1 5.1 L8 2.2 L10.9 5.1"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="square"
      strokeLinejoin="miter"
    />
  </Svg>
);

export const SunIcon: React.FC<StudioIconProps> = ({
  color = BOARD_COLORS.ink,
  size = 15,
  strokeWidth = ACTION_ICON_STROKE_WIDTH,
}) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Circle
      cx={8}
      cy={8}
      r={3.2}
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
    />
    <Line x1={8} y1={1.2} x2={8} y2={3.2} stroke={color} strokeWidth={strokeWidth} />
    <Line x1={8} y1={12.8} x2={8} y2={14.8} stroke={color} strokeWidth={strokeWidth} />
    <Line x1={1.2} y1={8} x2={3.2} y2={8} stroke={color} strokeWidth={strokeWidth} />
    <Line x1={12.8} y1={8} x2={14.8} y2={8} stroke={color} strokeWidth={strokeWidth} />
    <Line
      x1={3.2}
      y1={3.2}
      x2={4.6}
      y2={4.6}
      stroke={color}
      strokeWidth={strokeWidth}
    />
    <Line
      x1={11.4}
      y1={11.4}
      x2={12.8}
      y2={12.8}
      stroke={color}
      strokeWidth={strokeWidth}
    />
    <Line
      x1={12.8}
      y1={3.2}
      x2={11.4}
      y2={4.6}
      stroke={color}
      strokeWidth={strokeWidth}
    />
    <Line
      x1={4.6}
      y1={11.4}
      x2={3.2}
      y2={12.8}
      stroke={color}
      strokeWidth={strokeWidth}
    />
  </Svg>
);

export const MoonIcon: React.FC<StudioIconProps> = ({
  color = BOARD_COLORS.ink,
  size = 15,
  strokeWidth = ACTION_ICON_STROKE_WIDTH,
}) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Path
      d="M10.8 2.4 A5.6 5.6 0 1 0 13.6 11.2 A4.6 4.6 0 0 1 10.8 2.4 Z"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinejoin="round"
    />
  </Svg>
);

export const CommunityGlobeIcon: React.FC<StudioIconProps> = ({
  color = BOARD_COLORS.ink,
  size = 16,
  strokeWidth = ACTION_ICON_STROKE_WIDTH,
}) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Circle
      cx={8}
      cy={8}
      r={6.2}
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
    />
    <Ellipse
      cx={8}
      cy={8}
      rx={3.1}
      ry={6.2}
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth * 0.85}
    />
    <Line x1={2} y1={8} x2={14} y2={8} stroke={color} strokeWidth={strokeWidth * 0.85} />
  </Svg>
);

export const HeartIcon: React.FC<ToggleableIconProps> = ({
  color = BOARD_COLORS.ink,
  filled = false,
  size = 13,
  strokeWidth = ACTION_ICON_STROKE_WIDTH,
}) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Path
      d="M8 13.8 L2.6 8.5 A3.3 3.3 0 0 1 7.3 3.9 L8 4.6 L8.7 3.9 A3.3 3.3 0 0 1 13.4 8.5 Z"
      fill={filled ? color : 'none'}
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinejoin="miter"
    />
  </Svg>
);

/** Геометрическая иконка галочки в квадрате в стиле Swiss для счётчика уникальных прохождений. */
export const CompletionsIcon: React.FC<ToggleableIconProps> = ({
  color = BOARD_COLORS.ink,
  filled = false,
  size = 13,
  strokeWidth = ACTION_ICON_STROKE_WIDTH,
}) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Rect
      x={2}
      y={2}
      width={12}
      height={12}
      fill={filled ? color : 'none'}
      stroke={color}
      strokeWidth={strokeWidth}
    />
    <Path
      d="M4.8 8.3 L7.1 10.6 L11.4 5.6"
      fill="none"
      stroke={filled ? BOARD_COLORS.white : color}
      strokeWidth={strokeWidth}
      strokeLinecap="square"
      strokeLinejoin="miter"
    />
  </Svg>
);

/** Иконка предупреждения в стиле Swiss для повреждённых или недоступных облачных карт. */
export const AlertTriangleIcon: React.FC<StudioIconProps> = ({
  color = BOARD_COLORS.ink,
  size = 14,
  strokeWidth = ACTION_ICON_STROKE_WIDTH,
}) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Polygon
      points="8,2 14.5,13.5 1.5,13.5"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinejoin="miter"
    />
    <Line x1={8} y1={6.2} x2={8} y2={9.8} stroke={color} strokeWidth={strokeWidth} />
    <Circle cx={8} cy={11.7} r={0.95} fill={color} />
  </Svg>
);

export const CampaignRouteIcon: React.FC<StudioIconProps> = ({
  color = BOARD_COLORS.ink,
  size = 18,
  strokeWidth = ACTION_ICON_STROKE_WIDTH,
}) => (
  <Svg width={size} height={size} viewBox="0 0 18 18">
    <Polygon
      points="9,2 16,6 9,10 2,6"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinejoin="miter"
    />
    <Path
      d="M2 10 L9 14 L16 10"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinejoin="miter"
    />
    <Circle cx={9} cy={6} r={1.8} fill={BOARD_COLORS.orangePortal} />
  </Svg>
);

export const WorkshopGridIcon: React.FC<StudioIconProps> = ({
  color = BOARD_COLORS.ink,
  size = 18,
  strokeWidth = ACTION_ICON_STROKE_WIDTH,
}) => (
  <Svg width={size} height={size} viewBox="0 0 18 18">
    <Rect
      x={2.2}
      y={2.2}
      width={6}
      height={6}
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
    />
    <Rect
      x={9.8}
      y={2.2}
      width={6}
      height={6}
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
    />
    <Rect
      x={2.2}
      y={9.8}
      width={6}
      height={6}
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
    />
    <Rect
      x={9.8}
      y={9.8}
      width={6}
      height={6}
      fill={BOARD_COLORS.orangePortal}
      stroke={color}
      strokeWidth={strokeWidth}
    />
  </Svg>
);

export const TrophyIcon: React.FC<StudioIconProps> = ({
  color = BOARD_COLORS.ink,
  size = 16,
  strokeWidth = ACTION_ICON_STROKE_WIDTH,
}) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Path
      d="M4.5 2.5 H11.5 V6.8 A3.5 3.5 0 0 1 4.5 6.8 Z"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
    />
    <Path
      d="M4.5 4 H2.2 V6.2 A2 2 0 0 0 4.5 8"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth * 0.85}
    />
    <Path
      d="M11.5 4 H13.8 V6.2 A2 2 0 0 1 11.5 8"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth * 0.85}
    />
    <Line x1={8} y1={10.3} x2={8} y2={13.5} stroke={color} strokeWidth={strokeWidth} />
    <Line
      x1={5}
      y1={13.5}
      x2={11}
      y2={13.5}
      stroke={color}
      strokeWidth={strokeWidth}
    />
  </Svg>
);

export const LinkShareIcon: React.FC<StudioIconProps> = ({
  color = BOARD_COLORS.ink,
  size = 14,
  strokeWidth = ACTION_ICON_STROKE_WIDTH,
}) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Path
      d="M6.5 9.5 L9.5 6.5"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
    />
    <Path
      d="M8.8 4.4 L10.6 2.6 A2.4 2.4 0 0 1 14 6 L12.2 7.8"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
    />
    <Path
      d="M7.2 11.6 L5.4 13.4 A2.4 2.4 0 0 1 2 10 L3.8 8.2"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
    />
  </Svg>
);

export const PlayTriangleIcon: React.FC<StudioIconProps> = ({
  color = BOARD_COLORS.ink,
  size = 15,
  strokeWidth = ACTION_ICON_STROKE_WIDTH,
}) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Polygon
      points="4.2,2.8 13.2,8 4.2,13.2"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinejoin="miter"
    />
  </Svg>
);

/** Геометрическая иконка домика в стиле Swiss для кнопки «Домой» в шапке бургер-меню. */
export const HomeIcon: React.FC<StudioIconProps> = ({
  color = BOARD_COLORS.ink,
  size = 14,
  strokeWidth = ACTION_ICON_STROKE_WIDTH,
}) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Path
      d="M 2.2 7.6 L 8 2.6 L 13.8 7.6"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="square"
      strokeLinejoin="miter"
    />
    <Path
      d="M 4 6.6 L 4 13.4 L 12 13.4 L 12 6.6"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="square"
      strokeLinejoin="miter"
    />
    <Line
      x1={8}
      y1={13.4}
      x2={8}
      y2={9.4}
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="square"
    />
  </Svg>
);

/** Геометрическая иконка вопроса `?` единой толщины штриха для кнопки «Как играть». */
export const HelpQuestionIcon: React.FC<StudioIconProps> = ({
  color = BOARD_COLORS.ink,
  size = 15,
  strokeWidth = ACTION_ICON_STROKE_WIDTH,
}) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Path
      d="M 5.4 5.8 C 5.4 4.1 6.6 3.1 8.1 3.1 C 9.6 3.1 10.7 4 10.7 5.4 C 10.7 6.5 10 7.2 8.9 7.8 C 8.3 8.1 8 8.5 8 9.4 L 8 9.9"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <Circle cx={8} cy={12.4} r={1.05} fill={color} />
  </Svg>
);

/** Геометрическая иконка статистики (три столбика единой толщины штриха) для кнопки слева от `?`. */
export const StatsBarsIcon: React.FC<StudioIconProps> = ({
  color = BOARD_COLORS.ink,
  size = 15,
  strokeWidth = ACTION_ICON_STROKE_WIDTH,
}) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Line
      x1={3.5}
      y1={12.8}
      x2={3.5}
      y2={8.2}
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="square"
    />
    <Line
      x1={8}
      y1={12.8}
      x2={8}
      y2={4.2}
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="square"
    />
    <Line
      x1={12.5}
      y1={12.8}
      x2={12.5}
      y2={6.4}
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="square"
    />
    <Line
      x1={2}
      y1={13.2}
      x2={14}
      y2={13.2}
      stroke={color}
      strokeWidth={Math.max(1.2, strokeWidth * 0.78)}
      strokeLinecap="square"
    />
  </Svg>
);
