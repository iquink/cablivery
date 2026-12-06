import { SignalChannel } from '../types/game';

/**
 * Цветовая система Cablivery в эстетике Swiss minimalism:
 * тёплая чертёжная бумага (`paper`), плотный графитовый контур (`ink`),
 * чистые белые плоскости плиток и функциональные сигнальные акценты без градиентов.
 */
export const SWISS_COLORS = {
  paper: '#F4F4F0',
  white: '#FFFFFF',
  ink: '#111111',
  subtleSide: '#E7E7E0',

  // Семантические акценты статусов UI (победа / подключение / ошибка / поражение)
  greenTop: '#2E8B57',
  redTop: '#D9381E',

  // Архитектурные стены с автосоединением (верхняя и две освещённые боковые грани)
  wallTop: '#B8BFC7',
  wallLeft: '#959DA6',
  wallRight: '#7A828C',

  // Подвижный деревянный ящик (верх, боковины и диагональная распорка рамы)
  crateTop: '#E0A458',
  crateLeft: '#C4863D',
  crateRight: '#A66D2B',
  crateBrace: '#5C3A14',

  // Портальная пара и индикаторы муфт
  orangePortal: '#FF5500',
  bluePortal: '#0066FF',

  // Контрастный глаз-шеврон монстра-бага
  monsterEye: '#FF331F',

  // Вспомогательные технические тона для сетки конструктора и заблокированного EXIT
  ghostStroke: '#9E9E96',
  lockedStroke: '#8A8A82',
  lockedFill: '#EAEAE2',
} as const;

/** Основные цвета сигнальных каналов `A / B / C` (верхние грани кнопок, шлагбаумов и трасс). */
export const CHANNEL_COLORS: Readonly<Record<SignalChannel, string>> = {
  A: '#FFB800',
  B: '#00A3FF',
  C: '#B833FF',
};

/** Боковая юбка нажимной плиты соответствующего канала. */
export const CHANNEL_SIDE_COLORS: Readonly<Record<SignalChannel, string>> = {
  A: '#C99000',
  B: '#007CC4',
  C: '#8B20C9',
};

/** Левая освещённая грань объёмного шлагбаума (`BARRIER_WALL`). */
export const CHANNEL_LEFT_COLORS: Readonly<Record<SignalChannel, string>> = {
  A: '#E5A400',
  B: '#008CE0',
  C: '#9D28DF',
};

/** Правая теневая грань объёмного шлагбаума (`BARRIER_WALL`). */
export const CHANNEL_RIGHT_COLORS: Readonly<Record<SignalChannel, string>> = {
  A: '#C48B00',
  B: '#0073B8',
  C: '#801BB8',
};

