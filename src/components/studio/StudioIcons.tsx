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
import { CHANNEL_COLORS, SWISS_COLORS } from '../../theme/swissTheme';

export interface ToolDescriptor {
  readonly id: EditorTool;
  readonly label: string;
  readonly hint: string;
}

/** Описание 11 инструментов конструктора `EDIT` и их контекстных подсказок. */
export const EDITOR_TOOLS: readonly ToolDescriptor[] = [
  {
    id: 'TILE',
    label: 'Tile',
    hint: 'ТАП: ПЛИТКА · 2 ПАЛЬЦА: ЗУМ И ПАНОРАМА',
  },
  {
    id: 'EDGE',
    label: 'Bridge',
    hint: 'ТАП МЕЖДУ ПЛИТКАМИ: ПУСТО → МОСТИК → ЗАГРАЖДЕНИЕ A → B → C → ПУСТО',
  },
  {
    id: 'PLAYER',
    label: 'Player',
    hint: 'ТАП ПО ПЛИТКЕ: УСТАНОВИТЬ СТАРТ ИГРОКА (ЩИТОК)',
  },
  {
    id: 'EXIT',
    label: 'Exit',
    hint: 'ТАП ПО ПЛИТКЕ: УСТАНОВИТЬ ТЕРМИНАЛ ВЫХОДА',
  },
  {
    id: 'REPEATER',
    label: 'Repeater',
    hint: 'ТАП ПО СВОБОДНОЙ ПЛИТКЕ: ПОСТАВИТЬ / УБРАТЬ УЗЕЛ-РЕПИТЕР',
  },
  {
    id: 'SPOOL_STAND',
    label: 'Spool Stand',
    hint: 'ТАП ПО ПЛИТКЕ: ПОСТАВИТЬ / УБРАТЬ МОНТАЖНУЮ СТОЙКУ КАТУШКИ',
  },
  {
    id: 'BUTTON',
    label: 'Button',
    hint: 'ТАП ПО ПЛИТКЕ: КНОПКА КАНАЛА A → B → C → УДАЛИТЬ',
  },
  {
    id: 'PORTAL_GUN',
    label: 'Portal Gun',
    hint: 'ТАП ПО СВОБОДНОЙ ПЛИТКЕ: ПОСТАВИТЬ / ПЕРЕНЕСТИ / УБРАТЬ ПУШКУ',
  },
  {
    id: 'CRATE',
    label: 'Box',
    hint: 'ТАП: ПОСТАВИТЬ / УБРАТЬ ПОДВИЖНЫЙ ДЕРЕВЯННЫЙ ЯЩИК',
  },
  {
    id: 'WALL',
    label: 'Wall',
    hint: 'ТАП: ПОСТАВИТЬ / УБРАТЬ СТЕНУ (АВТОСОЕДИНЕНИЕ)',
  },
  {
    id: 'MONSTER',
    label: 'Monster',
    hint: 'ТАП: ПОСТАВИТЬ / ПОВЕРНУТЬ НА 90° · УДЕРЖАНИЕ: УБРАТЬ',
  },
];

export const ToolIcon: React.FC<{ tool: EditorTool; active: boolean }> = ({
  tool,
  active,
}) => {
  const stroke = active ? SWISS_COLORS.white : SWISS_COLORS.ink;
  const invFill = active ? SWISS_COLORS.ink : SWISS_COLORS.white;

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
            fill={SWISS_COLORS.white}
            stroke={stroke}
            strokeWidth={1.8}
          />
          <Circle cx={9} cy={9} r={2.4} fill={SWISS_COLORS.ink} />
        </Svg>
      );
    case 'EXIT':
      return (
        <Svg width={18} height={18} viewBox="0 0 18 18">
          <Polygon
            points="9,2 16,9 9,16 2,9"
            fill="none"
            stroke={stroke}
            strokeWidth={1.7}
          />
          <Polygon points="9,6 12,9 9,12 6,9" fill={stroke} />
        </Svg>
      );
    case 'REPEATER':
      return (
        <Svg width={18} height={18} viewBox="0 0 18 18">
          <Polygon
            points="9,2 16,9 9,16 2,9"
            fill={invFill}
            stroke={stroke}
            strokeWidth={1.7}
            strokeDasharray="3,2"
          />
          <Circle cx={9} cy={9} r={2.6} fill={SWISS_COLORS.orangePortal} />
        </Svg>
      );
    case 'SPOOL_STAND':
      return (
        <Svg width={18} height={18} viewBox="0 0 18 18">
          <Polygon
            points="9,11 15,13.8 9,16.5 3,13.8"
            fill={SWISS_COLORS.white}
            stroke={stroke}
            strokeWidth={1.5}
          />
          <Rect
            x={7.5}
            y={3}
            width={3}
            height={10.5}
            fill={SWISS_COLORS.white}
            stroke={SWISS_COLORS.ink}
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
            stroke={SWISS_COLORS.ink}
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
            fill={SWISS_COLORS.white}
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
          <Circle cx={6} cy={9} r={2} fill={SWISS_COLORS.orangePortal} />
          <Circle cx={9.8} cy={9} r={2} fill={SWISS_COLORS.bluePortal} />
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
            fill={SWISS_COLORS.crateTop}
            stroke={stroke}
            strokeWidth={1.5}
          />
          <Rect
            x={5}
            y={5}
            width={8}
            height={8}
            fill={SWISS_COLORS.crateLeft}
            stroke={SWISS_COLORS.crateBrace}
            strokeWidth={1.2}
          />
          <Line
            x1={5}
            y1={13}
            x2={13}
            y2={5}
            stroke={SWISS_COLORS.crateBrace}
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
            fill={SWISS_COLORS.wallLeft}
            stroke={stroke}
            strokeWidth={1.3}
            strokeLinejoin="round"
          />
          <Polygon
            points="9,12 16,8.5 16,12.5 9,16"
            fill={SWISS_COLORS.wallRight}
            stroke={stroke}
            strokeWidth={1.3}
            strokeLinejoin="round"
          />
          <Polygon
            points="9,5 16,8.5 9,12 2,8.5"
            fill={SWISS_COLORS.wallTop}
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
            fill={SWISS_COLORS.ink}
            stroke={stroke}
            strokeWidth={1.5}
          />
          <Polygon
            points="9,5 13,12 9,10.5 5,12"
            fill={SWISS_COLORS.monsterEye}
          />
        </Svg>
      );
  }
};

export const FolderListIcon: React.FC = () => (
  <Svg width={15} height={15} viewBox="0 0 16 16">
    <Path
      d="M1.5 3.5 H6 L7.5 5 H14.5 V13 H1.5 Z"
      fill="none"
      stroke={SWISS_COLORS.ink}
      strokeWidth={1.7}
      strokeLinejoin="miter"
    />
    <Line
      x1={4.5}
      y1={8}
      x2={11.5}
      y2={8}
      stroke={SWISS_COLORS.ink}
      strokeWidth={1.4}
    />
    <Line
      x1={4.5}
      y1={10.5}
      x2={9.5}
      y2={10.5}
      stroke={SWISS_COLORS.ink}
      strokeWidth={1.4}
    />
  </Svg>
);

export const GearIcon: React.FC = () => (
  <Svg width={15} height={15} viewBox="0 0 16 16">
    <Circle
      cx={8}
      cy={8}
      r={4.2}
      fill="none"
      stroke={SWISS_COLORS.ink}
      strokeWidth={1.8}
    />
    <Circle cx={8} cy={8} r={1.5} fill={SWISS_COLORS.ink} />
    <Line x1={8} y1={1} x2={8} y2={3.1} stroke={SWISS_COLORS.ink} strokeWidth={1.8} />
    <Line x1={8} y1={12.9} x2={8} y2={15} stroke={SWISS_COLORS.ink} strokeWidth={1.8} />
    <Line x1={1} y1={8} x2={3.1} y2={8} stroke={SWISS_COLORS.ink} strokeWidth={1.8} />
    <Line x1={12.9} y1={8} x2={15} y2={8} stroke={SWISS_COLORS.ink} strokeWidth={1.8} />
    <Line x1={3.1} y1={3.1} x2={4.6} y2={4.6} stroke={SWISS_COLORS.ink} strokeWidth={1.6} />
    <Line x1={11.4} y1={11.4} x2={12.9} y2={12.9} stroke={SWISS_COLORS.ink} strokeWidth={1.6} />
    <Line x1={12.9} y1={3.1} x2={11.4} y2={4.6} stroke={SWISS_COLORS.ink} strokeWidth={1.6} />
    <Line x1={4.6} y1={11.4} x2={3.1} y2={12.9} stroke={SWISS_COLORS.ink} strokeWidth={1.6} />
  </Svg>
);

export const SpoolIcon: React.FC<{ disabled?: boolean; inverted?: boolean }> = ({
  disabled = false,
  inverted = false,
}) => {
  const stroke = disabled
    ? '#999990'
    : inverted
      ? SWISS_COLORS.white
      : SWISS_COLORS.ink;
  const fill = inverted ? SWISS_COLORS.ink : SWISS_COLORS.white;
  return (
    <Svg width={18} height={16} viewBox="0 0 18 16">
      <Ellipse
        cx={9}
        cy={11.5}
        rx={6.5}
        ry={3}
        fill={fill}
        stroke={stroke}
        strokeWidth={1.5}
      />
      <Rect x={4.2} y={5} width={9.6} height={6.5} fill={stroke} />
      <Ellipse
        cx={9}
        cy={5}
        rx={6.5}
        ry={3}
        fill={fill}
        stroke={stroke}
        strokeWidth={1.5}
      />
      <Ellipse
        cx={9}
        cy={5}
        rx={3}
        ry={1.5}
        fill={disabled ? '#999990' : SWISS_COLORS.orangePortal}
      />
    </Svg>
  );
};

