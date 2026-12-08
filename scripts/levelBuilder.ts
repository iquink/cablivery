/**
 * Переэкспорт чистого сборщика уровней из `src/core/campaignLevels.ts` для CLI-скриптов в `scripts/`.
 * Исключает дублирование парсера ASCII-схем между ядром приложения и инструментами верификации.
 */
export {
  buildLevelFromSpec as buildLevel,
  type CampaignStageSpec as LevelSpec,
} from '../src/core';
