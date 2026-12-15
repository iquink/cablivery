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

/** Фиксированный порядок 11 инструментов конструктора `EDIT` в нижней палитре (катушка сбрасывается свободно без стойки). */
export const EDITOR_TOOL_ORDER: readonly EditorTool[] = [
  'TILE',
  'EDGE',
  'PLAYER',
  'EXIT',
  'REPEATER',
  'BUTTON',
  'PORTAL_GUN',
  'CRATE',
  'WALL',
  'MONSTER',
  'HUNTER',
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
    case 'SPOOL_STAND':
      return (
        <Svg width={18} height={18} viewBox="0 0 18 18">
          <Polygon
            points="9,11 15,13.8 9,16.5 3,13.8"
            fill={BOARD_COLORS.white}
            stroke={stroke}
            strokeWidth={1.5}
          />
          <Rect
            x={7.5}
            y={3}
            width={3}
            height={10.5}
            fill={BOARD_COLORS.white}
            stroke={BOARD_COLORS.ink}
            strokeWidth={1.4}
          />
          <Line
            x1={5}
            y1={5}
            x2={13}
            y2={5}
            stroke={stroke}
            strokeWidth={1.8}
            strokeLinecap="round"
          />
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
  }
};

export const MenuBurgerIcon: React.FC<{
  readonly color?: string;
  readonly size?: number;
}> = ({ color = BOARD_COLORS.white, size = 12 }) => (
  <Svg width={size} height={size} viewBox="0 0 14 14">
    <Line
      x1={1.5}
      y1={3}
      x2={12.5}
      y2={3}
      stroke={color}
      strokeWidth={2}
      strokeLinecap="square"
    />
    <Line
      x1={1.5}
      y1={7}
      x2={12.5}
      y2={7}
      stroke={color}
      strokeWidth={2}
      strokeLinecap="square"
    />
    <Line
      x1={1.5}
      y1={11}
      x2={12.5}
      y2={11}
      stroke={color}
      strokeWidth={2}
      strokeLinecap="square"
    />
  </Svg>
);

export const FolderListIcon: React.FC<{
  readonly color?: string;
  readonly size?: number;
}> = ({ color = BOARD_COLORS.ink, size = 15 }) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Path
      d="M1.5 3.5 H6 L7.5 5 H14.5 V13 H1.5 Z"
      fill="none"
      stroke={color}
      strokeWidth={1.7}
      strokeLinejoin="miter"
    />
    <Line
      x1={4.5}
      y1={8}
      x2={11.5}
      y2={8}
      stroke={color}
      strokeWidth={1.4}
    />
    <Line
      x1={4.5}
      y1={10.5}
      x2={9.5}
      y2={10.5}
      stroke={color}
      strokeWidth={1.4}
    />
  </Svg>
);

export const GearIcon: React.FC<{
  readonly color?: string;
  readonly size?: number;
}> = ({ color = BOARD_COLORS.ink, size = 15 }) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Circle
      cx={8}
      cy={8}
      r={4.2}
      fill="none"
      stroke={color}
      strokeWidth={1.8}
    />
    <Circle cx={8} cy={8} r={1.5} fill={color} />
    <Line x1={8} y1={1} x2={8} y2={3.1} stroke={color} strokeWidth={1.8} />
    <Line x1={8} y1={12.9} x2={8} y2={15} stroke={color} strokeWidth={1.8} />
    <Line x1={1} y1={8} x2={3.1} y2={8} stroke={color} strokeWidth={1.8} />
    <Line x1={12.9} y1={8} x2={15} y2={8} stroke={color} strokeWidth={1.8} />
    <Line
      x1={3.1}
      y1={3.1}
      x2={4.6}
      y2={4.6}
      stroke={color}
      strokeWidth={1.6}
    />
    <Line
      x1={11.4}
      y1={11.4}
      x2={12.9}
      y2={12.9}
      stroke={color}
      strokeWidth={1.6}
    />
    <Line
      x1={12.9}
      y1={3.1}
      x2={11.4}
      y2={4.6}
      stroke={color}
      strokeWidth={1.6}
    />
    <Line
      x1={4.6}
      y1={11.4}
      x2={3.1}
      y2={12.9}
      stroke={color}
      strokeWidth={1.6}
    />
  </Svg>
);

export const ImportBoxIcon: React.FC<{
  readonly color?: string;
  readonly size?: number;
}> = ({ color = BOARD_COLORS.ink, size = 16 }) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Path
      d="M2 10 V13.5 H14 V10"
      fill="none"
      stroke={color}
      strokeWidth={1.8}
      strokeLinejoin="miter"
    />
    <Line x1={8} y1={2} x2={8} y2={10} stroke={color} strokeWidth={1.8} />
    <Path
      d="M5 7.2 L8 10.3 L11 7.2"
      fill="none"
      stroke={color}
      strokeWidth={1.8}
      strokeLinejoin="miter"
    />
  </Svg>
);

export const ShareBoxIcon: React.FC<{
  readonly color?: string;
  readonly size?: number;
}> = ({ color = BOARD_COLORS.ink, size = 16 }) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Path
      d="M2 10 V13.5 H14 V10"
      fill="none"
      stroke={color}
      strokeWidth={1.8}
      strokeLinejoin="miter"
    />
    <Line x1={8} y1={10} x2={8} y2={2.2} stroke={color} strokeWidth={1.8} />
    <Path
      d="M5 5.2 L8 2.1 L11 5.2"
      fill="none"
      stroke={color}
      strokeWidth={1.8}
      strokeLinejoin="miter"
    />
  </Svg>
);

export const SunIcon: React.FC<{
  readonly color?: string;
  readonly size?: number;
}> = ({ color = BOARD_COLORS.ink, size = 15 }) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Circle
      cx={8}
      cy={8}
      r={3.2}
      fill="none"
      stroke={color}
      strokeWidth={1.7}
    />
    <Line x1={8} y1={1.2} x2={8} y2={3.2} stroke={color} strokeWidth={1.6} />
    <Line x1={8} y1={12.8} x2={8} y2={14.8} stroke={color} strokeWidth={1.6} />
    <Line x1={1.2} y1={8} x2={3.2} y2={8} stroke={color} strokeWidth={1.6} />
    <Line x1={12.8} y1={8} x2={14.8} y2={8} stroke={color} strokeWidth={1.6} />
    <Line
      x1={3.2}
      y1={3.2}
      x2={4.6}
      y2={4.6}
      stroke={color}
      strokeWidth={1.5}
    />
    <Line
      x1={11.4}
      y1={11.4}
      x2={12.8}
      y2={12.8}
      stroke={color}
      strokeWidth={1.5}
    />
    <Line
      x1={12.8}
      y1={3.2}
      x2={11.4}
      y2={4.6}
      stroke={color}
      strokeWidth={1.5}
    />
    <Line
      x1={4.6}
      y1={11.4}
      x2={3.2}
      y2={12.8}
      stroke={color}
      strokeWidth={1.5}
    />
  </Svg>
);

export const MoonIcon: React.FC<{
  readonly color?: string;
  readonly size?: number;
}> = ({ color = BOARD_COLORS.ink, size = 15 }) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Path
      d="M10.8 2.4 A5.6 5.6 0 1 0 13.6 11.2 A4.6 4.6 0 0 1 10.8 2.4 Z"
      fill="none"
      stroke={color}
      strokeWidth={1.7}
      strokeLinejoin="round"
    />
  </Svg>
);

export const CommunityGlobeIcon: React.FC<{
  readonly color?: string;
  readonly size?: number;
}> = ({ color = BOARD_COLORS.ink, size = 16 }) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Circle
      cx={8}
      cy={8}
      r={6.2}
      fill="none"
      stroke={color}
      strokeWidth={1.6}
    />
    <Ellipse
      cx={8}
      cy={8}
      rx={3.1}
      ry={6.2}
      fill="none"
      stroke={color}
      strokeWidth={1.4}
    />
    <Line x1={2} y1={8} x2={14} y2={8} stroke={color} strokeWidth={1.4} />
  </Svg>
);

export const HeartIcon: React.FC<{
  readonly color?: string;
  readonly filled?: boolean;
  readonly size?: number;
}> = ({ color = BOARD_COLORS.ink, filled = false, size = 13 }) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Path
      d="M8 13.8 L2.6 8.5 A3.3 3.3 0 0 1 7.3 3.9 L8 4.6 L8.7 3.9 A3.3 3.3 0 0 1 13.4 8.5 Z"
      fill={filled ? color : 'none'}
      stroke={color}
      strokeWidth={1.7}
      strokeLinejoin="miter"
    />
  </Svg>
);

/** Геометрическая иконка галочки в квадрате в стиле Swiss для счётчика уникальных прохождений. */
export const CompletionsIcon: React.FC<{
  readonly color?: string;
  readonly filled?: boolean;
  readonly size?: number;
}> = ({ color = BOARD_COLORS.ink, filled = false, size = 13 }) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Rect
      x={2}
      y={2}
      width={12}
      height={12}
      fill={filled ? color : 'none'}
      stroke={color}
      strokeWidth={1.6}
    />
    <Path
      d="M4.8 8.3 L7.1 10.6 L11.4 5.6"
      fill="none"
      stroke={filled ? BOARD_COLORS.white : color}
      strokeWidth={1.8}
      strokeLinecap="square"
      strokeLinejoin="miter"
    />
  </Svg>
);

/** Иконка предупреждения в стиле Swiss для повреждённых или недоступных облачных карт. */
export const AlertTriangleIcon: React.FC<{
  readonly color?: string;
  readonly size?: number;
}> = ({ color = BOARD_COLORS.ink, size = 14 }) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Polygon
      points="8,2 14.5,13.5 1.5,13.5"
      fill="none"
      stroke={color}
      strokeWidth={1.6}
      strokeLinejoin="miter"
    />
    <Line x1={8} y1={6.2} x2={8} y2={9.8} stroke={color} strokeWidth={1.7} />
    <Circle cx={8} cy={11.7} r={0.95} fill={color} />
  </Svg>
);

export const CampaignRouteIcon: React.FC<{
  readonly color?: string;
  readonly size?: number;
}> = ({ color = BOARD_COLORS.ink, size = 18 }) => (
  <Svg width={size} height={size} viewBox="0 0 18 18">
    <Polygon
      points="9,2 16,6 9,10 2,6"
      fill="none"
      stroke={color}
      strokeWidth={1.7}
      strokeLinejoin="miter"
    />
    <Path
      d="M2 10 L9 14 L16 10"
      fill="none"
      stroke={color}
      strokeWidth={1.7}
      strokeLinejoin="miter"
    />
    <Circle cx={9} cy={6} r={1.8} fill={BOARD_COLORS.orangePortal} />
  </Svg>
);

export const WorkshopGridIcon: React.FC<{
  readonly color?: string;
  readonly size?: number;
}> = ({ color = BOARD_COLORS.ink, size = 18 }) => (
  <Svg width={size} height={size} viewBox="0 0 18 18">
    <Rect
      x={2.2}
      y={2.2}
      width={6}
      height={6}
      fill="none"
      stroke={color}
      strokeWidth={1.7}
    />
    <Rect
      x={9.8}
      y={2.2}
      width={6}
      height={6}
      fill="none"
      stroke={color}
      strokeWidth={1.7}
    />
    <Rect
      x={2.2}
      y={9.8}
      width={6}
      height={6}
      fill="none"
      stroke={color}
      strokeWidth={1.7}
    />
    <Rect
      x={9.8}
      y={9.8}
      width={6}
      height={6}
      fill={BOARD_COLORS.orangePortal}
      stroke={color}
      strokeWidth={1.7}
    />
  </Svg>
);

export const TrophyIcon: React.FC<{
  readonly color?: string;
  readonly size?: number;
}> = ({ color = BOARD_COLORS.ink, size = 16 }) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Path
      d="M4.5 2.5 H11.5 V6.8 A3.5 3.5 0 0 1 4.5 6.8 Z"
      fill="none"
      stroke={color}
      strokeWidth={1.6}
    />
    <Path
      d="M4.5 4 H2.2 V6.2 A2 2 0 0 0 4.5 8"
      fill="none"
      stroke={color}
      strokeWidth={1.4}
    />
    <Path
      d="M11.5 4 H13.8 V6.2 A2 2 0 0 1 11.5 8"
      fill="none"
      stroke={color}
      strokeWidth={1.4}
    />
    <Line x1={8} y1={10.3} x2={8} y2={13.5} stroke={color} strokeWidth={1.6} />
    <Line
      x1={5}
      y1={13.5}
      x2={11}
      y2={13.5}
      stroke={color}
      strokeWidth={1.8}
    />
  </Svg>
);

export const LinkShareIcon: React.FC<{
  readonly color?: string;
  readonly size?: number;
}> = ({ color = BOARD_COLORS.ink, size = 14 }) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Path
      d="M6.5 9.5 L9.5 6.5"
      fill="none"
      stroke={color}
      strokeWidth={1.7}
      strokeLinecap="round"
    />
    <Path
      d="M8.8 4.4 L10.6 2.6 A2.4 2.4 0 0 1 14 6 L12.2 7.8"
      fill="none"
      stroke={color}
      strokeWidth={1.7}
      strokeLinecap="round"
    />
    <Path
      d="M7.2 11.6 L5.4 13.4 A2.4 2.4 0 0 1 2 10 L3.8 8.2"
      fill="none"
      stroke={color}
      strokeWidth={1.7}
      strokeLinecap="round"
    />
  </Svg>
);

export const PlayTriangleIcon: React.FC<{
  readonly color?: string;
  readonly size?: number;
}> = ({ color = BOARD_COLORS.ink, size = 15 }) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Polygon
      points="4,2.5 13.5,8 4,13.5"
      fill={color}
      stroke={color}
      strokeWidth={1.2}
      strokeLinejoin="miter"
    />
  </Svg>
);

/** Геометрическая иконка домика в стиле Swiss для кнопки «Домой» в шапке бургер-меню. */
export const HomeIcon: React.FC<{
  readonly color?: string;
  readonly size?: number;
}> = ({ color = BOARD_COLORS.ink, size = 14 }) => (
  <Svg width={size} height={size} viewBox="0 0 16 16">
    <Path
      d="M 2.2 7.6 L 8 2.6 L 13.8 7.6"
      fill="none"
      stroke={color}
      strokeWidth={1.8}
      strokeLinecap="square"
      strokeLinejoin="miter"
    />
    <Path
      d="M 4 6.6 L 4 13.4 L 12 13.4 L 12 6.6"
      fill="none"
      stroke={color}
      strokeWidth={1.7}
      strokeLinecap="square"
      strokeLinejoin="miter"
    />
    <Line
      x1={8}
      y1={13.4}
      x2={8}
      y2={9.4}
      stroke={color}
      strokeWidth={1.7}
      strokeLinecap="square"
    />
  </Svg>
);
