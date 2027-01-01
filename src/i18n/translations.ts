import {
  AppLanguage,
  CampaignStageId,
  CommunityErrorCode,
  EditorTool,
  LevelCardMetaParams,
  LevelDecodeErrorCode,
  LevelValidationReasonCode,
  PortalColor,
  SignalChannel,
  ThemeMode,
} from '../types/game';

export type AchievementChallengeId =
  | 'ach-first-line'
  | 'ach-no-tunnel-gun'
  | 'ach-within-budget'
  | 'ach-portal-logistics'
  | 'ach-architect';

export interface ToolTranslation {
  readonly label: string;
  readonly hint: string;
}

/**
 * Строгий контракт словаря локализации Cablivery.
 * Гарантирует на этапе компиляции TypeScript полную симметрию ключей и параметров
 * между русской (`ru`) и английской (`en`) версиями интерфейса без смешения языков.
 */
export interface Translations {
  readonly header: {
    readonly brandMenuA11y: string;
    readonly modeEdit: string;
    readonly modePlay: string;
    readonly modeEditA11y: string;
    readonly modePlayA11y: string;
    readonly levels: string;
    readonly import: string;
    readonly share: string;
    readonly turn: (count: number) => string;
    readonly cableMeter: (length: number, maxLength: number | null) => string;
    readonly nodesMeter: (connected: number, total: number) => string;
    readonly exitStatus: (channel: SignalChannel, isOpen: boolean) => string;
    readonly editNodes: (count: number) => string;
    readonly editStands: (count: number) => string;
    readonly editButtons: (count: number) => string;
    readonly editExitChannel: (channel: SignalChannel) => string;
    readonly editPortalGun: string;
    readonly editBudget: (meters: number) => string;
    readonly editUndoLimit: (maxUndos: number) => string;
    readonly saving: string;
    readonly autosaved: string;
    readonly undoA11y: (remaining: number | null) => string;
    readonly restartA11y: string;
    readonly levelStatsA11y: string;
    readonly howToPlayA11y: string;
    readonly levelParamsA11y: string;
    readonly saveCommunityShort: string;
    readonly campaignStagesShort: string;
  };

  readonly tools: Readonly<Record<EditorTool, ToolTranslation>>;

  readonly playDeck: {
    readonly victoryTag: string;
    readonly defeatTag: string;
    readonly victorySummary: (cableLength: number, turnCount: number) => string;
    readonly defeatCableCut: string;
    readonly defeatMonsterCaught: string;
    readonly undoBtn: string;
    readonly undoBtnWithRemaining: (remaining: number) => string;
    readonly restartBtn: string;
    readonly nextLevelBtn: string;
    readonly campaignStagesBtn: string;
    readonly editBtn: string;
    readonly saveBtn: string;
    readonly likeBtn: (count: number, liked: boolean) => string;
    readonly orangePortalTitle: string;
    readonly bluePortalTitle: string;
    readonly portalSelectedStatus: string;
    readonly portalPlacedStatus: (x: number, y: number) => string;
    readonly portalNotPlacedStatus: string;
    readonly hackRemoteTitle: string;
    readonly hackRemoteReadyStatus: string;
    readonly hackRemoteAimStatus: (targetsCount: number) => string;
  };

  readonly playHints: {
    readonly aimWithTargets: (color: PortalColor, count: number) => string;
    readonly aimNoTargets: string;
    readonly exitLockedRepeaters: (connected: number, total: number) => string;
    readonly exitLockedChannel: (channel: SignalChannel) => string;
    readonly exitWithoutSpool: string;
    readonly cableLimitReached: string;
    readonly cableLimitReachedNoUndo: string;
    readonly defaultControls: string;
  };

  readonly modalShell: {
    readonly backBtn: string;
    readonly closeA11y: string;
  };

  readonly startScreen: {
    readonly campaignStartBtn: string;
    readonly campaignContinueBtn: string;
    readonly campaignReplayBtn: string;
    readonly stageCompletedA11y: (order: number, title: string) => string;
    readonly stageCurrentA11y: (order: number, title: string) => string;
    readonly stageUpcomingA11y: (order: number, title: string) => string;
  };

  readonly levelsHub: {
    readonly title: string;
    readonly tabCampaign: string;
    readonly tabMyLevels: string;
    readonly tabCommunity: string;
    readonly closeBtn: string;
  };

  readonly pagination: {
    readonly prevBtn: string;
    readonly nextBtn: string;
    readonly pageA11y: (page: number, total: number) => string;
  };

  readonly campaignModal: {
    readonly title: (completed: number, total: number) => string;
    readonly emptyTitle: string;
    readonly emptySubtitle: string;
    readonly currentBadge: string;
    readonly completedBadge: string;
    readonly lockedBadge: string;
    readonly lockedStageTitle: (order: number) => string;
    readonly lockedUnlockHint: string;
    readonly stageMeta: (
      cols: number,
      rows: number,
      tilesCount: number,
      maxCable: number | null,
      maxUndos?: number | null,
    ) => string;
    readonly stageTitles: Readonly<Record<CampaignStageId, string>>;
  };

  readonly achievementsModal: {
    readonly title: string;
    readonly progressSectionTitle: string;
    readonly statCampaign: string;
    readonly statCommunity: string;
    readonly statLikes: string;
    readonly statWorkshop: string;
    readonly gameplaySectionTitle: string;
    readonly statNoTunnelGun: string;
    readonly statWithinCableLimit: string;
    readonly statPortalTeleports: string;
    readonly statPortalTeleportsBreakdown: (
      crates: number,
      monsters: number,
    ) => string;
    readonly upcomingSectionTitle: string;
    readonly items: readonly {
      readonly id: AchievementChallengeId;
      readonly title: string;
      readonly description: string;
      readonly target: number;
    }[];
    readonly closeBtn: string;
  };

  readonly legalModal: {
    readonly privacyTitle: string;
    readonly termsTitle: string;
    readonly placeholderNotice: string;
    readonly openExternalLinkBtn: string;
    readonly privacySections: readonly {
      readonly heading: string;
      readonly body: string;
    }[];
    readonly termsSections: readonly {
      readonly heading: string;
      readonly body: string;
    }[];
    readonly closeBtn: string;
  };

  readonly levelPreviewModal: {
    readonly title: string;
    readonly playBtn: string;
    readonly editBtn: string;
    readonly sharePublishBtn: string;
    readonly renameBtn: string;
    readonly duplicateBtn: string;
    readonly deleteBtn: string;
    readonly shareLinkBtn: string;
    readonly corruptedTitle: string;
    readonly corruptedDescription: string;
    readonly backToListBtn: string;
  };

  readonly levelErrorBoundary: {
    readonly title: string;
    readonly description: string;
    readonly backToCatalogBtn: string;
    readonly openMenuBtn: string;
  };

  readonly deepLinkModal: {
    readonly title: string;
    readonly loadingText: string;
    readonly retryBtn: string;
    readonly closeBtn: string;
  };

  readonly appMenu: {
    readonly title: string;
    readonly homeBtn: string;
    readonly continueTitle: string;
    readonly continueSubtitle: string;
    readonly levelsTitle: string;
    readonly levelsSubtitle: string;
    readonly editorTitle: string;
    readonly editorSubtitle: string;
    readonly achievementsTitle: string;
    readonly achievementsSubtitle: string;
    readonly settingsTitle: string;
    readonly settingsSubtitle: string;
    readonly settingsBadge: (lang: AppLanguage, theme: ThemeMode) => string;
  };

  readonly appSettings: {
    readonly title: string;
    readonly languageLabel: string;
    readonly languageHint: string;
    readonly langRussian: string;
    readonly langEnglish: string;
    readonly themeLabel: string;
    readonly themeHint: string;
    readonly themeLight: string;
    readonly themeDark: string;
    readonly legalLabel: string;
    readonly privacyBtn: string;
    readonly termsBtn: string;
    readonly versionLabel: (version: string) => string;
    readonly doneBtn: string;
  };

  readonly levelsModal: {
    readonly title: (count: number) => string;
    readonly gridLabel: string;
    readonly createNewBtn: string;
    readonly createDemoBtn: string;
    readonly renamePlaceholder: string;
    readonly renameConfirmBtn: string;
    readonly currentBadge: string;
    readonly cardMeta: (params: LevelCardMetaParams) => string;
    readonly playAction: string;
    readonly editAction: string;
    readonly publishAction: string;
    readonly renameAction: string;
    readonly duplicateAction: string;
    readonly deleteAction: string;
    readonly defaultLevelTitle: (index: number) => string;
    readonly copyTitle: (originalTitle: string) => string;
  };

  readonly communityModal: {
    readonly title: string;
    readonly sortNew: string;
    readonly sortTop: string;
    readonly sortFavorites: string;
    readonly publishCurrentBtn: string;
    readonly refreshA11y: string;
    readonly loadingText: string;
    readonly retryBtn: string;
    readonly emptyListTitle: string;
    readonly emptyListSubtitle: string;
    readonly emptyFavoritesTitle: string;
    readonly emptyFavoritesSubtitle: string;
    readonly cardMeta: (params: LevelCardMetaParams) => string;
    readonly completedBadge: string;
    readonly corruptedBadge: string;
    readonly corruptedCardMeta: string;
    readonly likesStat: (count: number) => string;
    readonly completionsStat: (count: number) => string;
    readonly savedLocalTitle: (label: string) => string;
  };

  readonly shareModal: {
    readonly title: string;
    readonly communitySectionLabel: string;
    readonly communitySectionHint: string;
    readonly autoNumberNote: string;
    readonly croppedGridInfo: (
      cols: number,
      rows: number,
      tilesCount: number,
    ) => string;
    readonly mustBeatBeforePublishWarning: string;
    readonly publishBtn: string;
    readonly publishingBtn: string;
    readonly publishedSuccess: string;
    readonly publishedSuccessWithNumber: (levelNumber: number) => string;
    readonly openCommunityAfterPublishBtn: string;
    readonly retryPublishBtn: string;
    readonly localCodeSectionLabel: string;
    readonly localCodeSectionHint: string;
    readonly systemShareBtn: string;
    readonly closeBtn: string;
  };

  readonly levelSettingsModal: {
    readonly title: string;
    readonly gridWidthLabel: string;
    readonly gridHeightLabel: string;
    readonly allowCropOccupiedLabel: string;
    readonly exitChannelLabel: string;
    readonly exitChannelHint: string;
    readonly channelNone: string;
    readonly channelItem: (ch: SignalChannel) => string;
    readonly hardcoreLabel: string;
    readonly hardcoreHint: string;
    readonly toggleOff: string;
    readonly toggleOn: string;
    readonly maxCableLabel: string;
    readonly noLimitPlaceholder: string;
    readonly meterUnit: string;
    readonly unlimitedUndosLabel: string;
    readonly unlimitedUndosHint: string;
    readonly maxUndosLabel: string;
    readonly undoUnit: string;
    readonly doneBtn: string;
  };

  readonly importModal: {
    readonly title: string;
    readonly promptLabel: string;
    readonly cancelBtn: string;
    readonly submitBtn: string;
  };

  readonly messages: {
    readonly levelNotReadyFallback: string;
    readonly validation: Readonly<Record<LevelValidationReasonCode, string>>;
    readonly decodeErrors: Readonly<Record<LevelDecodeErrorCode, string>>;
    readonly decodeErrorFallback: string;
    readonly portalGunNeedsFreeTile: string;
    readonly hackRemoteNeedsFreeTile: string;
    readonly invisibilityNeedsFreeTile: string;
    readonly entityClearedAt: (x: number, y: number) => string;
    readonly shareOpenFailed: string;
    readonly importedAndSaved: (title: string) => string;
    readonly openedInEditorForSetup: string;
    readonly createdNewLevel: (title: string, size: number) => string;
    readonly communityErrors: Readonly<Record<CommunityErrorCode, string>>;
    readonly communityCopySaved: (title: string) => string;
    readonly autosavedToLibrary: string;
  };

  readonly onboarding: {
    readonly carouselTitle: string;
    readonly swipeTitle: string;
    readonly swipeCaption: string;
    readonly exitServerTitle: string;
    readonly exitServerCaption: string;
    readonly cameraTitle: string;
    readonly cameraCaption: string;
    readonly spoolTitle: string;
    readonly spoolCaption: string;
    readonly crateTitle: string;
    readonly crateCaption: string;
    readonly portalGunTitle: string;
    readonly portalGunCaption: string;
    readonly ninjaTitle: string;
    readonly ninjaCaption: string;
    readonly portalMiniOrange: string;
    readonly portalMiniBlue: string;
    readonly prevSlideA11y: string;
    readonly nextSlideA11y: string;
    readonly nextBtn: string;
    readonly gotItBtn: string;
  };

  readonly levelStatsModal: {
    readonly title: string;
    readonly gridLabel: string;
    readonly turnLabel: string;
    readonly cableLabel: string;
    readonly spoolLabel: string;
    readonly spoolInHand: string;
    readonly spoolDropped: (x: number, y: number) => string;
    readonly spoolDroppedFallback: string;
    readonly repeatersLabel: string;
    readonly exitChannelLabel: string;
    readonly undosLabel: string;
    readonly unlimitedValue: string;
    readonly gearLabel: string;
    readonly gearPortalGun: string;
    readonly gearHackRemote: string;
    readonly gearNinjaReady: string;
    readonly gearNinjaActive: (turnsLeft: number) => string;
    readonly closeBtn: string;
  };
}

function formatRussianTurns(count: number): string {
  const abs = Math.abs(count) % 100;
  const last = abs % 10;
  if (abs >= 11 && abs <= 19) {
    return `${count} ходов`;
  }
  if (last === 1) {
    return `${count} ход`;
  }
  if (last >= 2 && last <= 4) {
    return `${count} хода`;
  }
  return `${count} ходов`;
}

const RU_TRANSLATIONS: Translations = {
  header: {
    brandMenuA11y: 'Открыть меню Cablivery',
    modeEdit: 'РЕД.',
    modePlay: 'ИГРА',
    modeEditA11y: 'Режим редактора',
    modePlayA11y: 'Режим игры',
    levels: 'Уровни',
    import: 'Импорт',
    share: 'Экспорт',
    turn: (count) => `ХОД ${count}`,
    cableMeter: (length, maxLength) =>
      `КАБЕЛЬ: ${length}${maxLength !== null ? ` / ${maxLength}` : ''} М`,
    nodesMeter: (connected, total) => `РОЗЕТКИ: ${connected}/${total}`,
    exitStatus: (channel, isOpen) =>
      `СЕРВЕР [${channel}]: ${isOpen ? 'ОТКРЫТ' : 'ЗАКР.'}`,
    editNodes: (count) => `РОЗЕТКИ: ${count}`,
    editStands: (count) => `СТОЙКИ: ${count}`,
    editButtons: (count) => `КНОПКИ: ${count}`,
    editExitChannel: (channel) => `ВЫХОД:${channel}`,
    editPortalGun: 'ТУНН. ПУШКА',
    editBudget: (meters) => `СМЕТА ${meters} М`,
    editUndoLimit: (maxUndos) => `ОТМЕНЫ: ${maxUndos}`,
    saving: 'СОХРАНЕНИЕ...',
    autosaved: 'АВТОСОХР.',
    undoA11y: (remaining) =>
      remaining === null
        ? 'Отменить ход'
        : `Отменить ход (осталось: ${remaining})`,
    restartA11y: 'Начать уровень заново',
    levelStatsA11y: 'Статистика уровня',
    howToPlayA11y: 'Как играть',
    levelParamsA11y: 'Настройки уровня',
    saveCommunityShort: 'Сохранить в библиотеку',
    campaignStagesShort: 'Этапы кампании',
  },

  tools: {
    TILE: {
      label: 'Плитка',
      hint: 'ТАП: ПЛИТКА ПОЛА · 2 ПАЛЬЦА: ЗУМ И ПАНОРАМА',
    },
    EDGE: {
      label: 'Мостик',
      hint: 'ТАП МЕЖДУ ПЛИТКАМИ: МОСТИК → ПРОПАСТЬ → БАРЬЕР A → B → C → МОСТИК',
    },
    PLAYER: {
      label: 'Старт',
      hint: 'ТАП ПО ПЛИТКЕ: УСТАНОВИТЬ СТАРТ МОНТАЖНИКА (ЩИТОК)',
    },
    EXIT: {
      label: 'Выход',
      hint: 'ТАП ПО ПЛИТКЕ: УСТАНОВИТЬ СЕРВЕР ВЫХОДА',
    },
    REPEATER: {
      label: 'Репитер',
      hint: 'ТАП ПО СВОБОДНОЙ ПЛИТКЕ: ПОСТАВИТЬ / УБРАТЬ РОЗЕТКУ-РЕПИТЕР',
    },
    BUTTON: {
      label: 'Кнопка',
      hint: 'ТАП ПО ПЛИТКЕ: КНОПКА КАНАЛА A → B → C → УДАЛИТЬ',
    },
    PORTAL_GUN: {
      label: 'Тунн. пушка',
      hint: 'ТАП ПО СВОБОДНОЙ ПЛИТКЕ: ПОСТАВИТЬ / ПЕРЕНЕСТИ / УБРАТЬ ТУННЕЛЬНУЮ ПУШКУ',
    },
    HACK_REMOTE: {
      label: 'Пульт',
      hint: 'ТАП ПО СВОБОДНОЙ ПЛИТКЕ: ОДНОРАЗОВЫЙ РАДИОПУЛЬТ ВЗЛОМА МОНСТРА',
    },
    INVISIBILITY: {
      label: 'Ниндзя',
      hint: 'ТАП ПО СВОБОДНОЙ ПЛИТКЕ: БОНУС НЕВИДИМОСТИ НА 1 ХОД',
    },
    CRATE: {
      label: 'Ящик',
      hint: 'ТАП: ПОСТАВИТЬ / УБРАТЬ ПОДВИЖНЫЙ ДЕРЕВЯННЫЙ ЯЩИК',
    },
    WALL: {
      label: 'Стена',
      hint: 'ТАП: ПОСТАВИТЬ / УБРАТЬ СТЕНУ (АВТОСОЕДИНЕНИЕ)',
    },
    MONSTER: {
      label: 'Патруль',
      hint: 'ТАП: ПОСТАВИТЬ / ПОВЕРНУТЬ НА 90° · УДЕРЖАНИЕ: УБРАТЬ',
    },
    HUNTER: {
      label: 'Охотник',
      hint: 'ТАП: ПОСТАВИТЬ / ПОВЕРНУТЬ НА 90° · УДЕРЖАНИЕ: УБРАТЬ',
    },
    SENTRY: {
      label: 'Сторож',
      hint: 'ТАП: ПОСТАВИТЬ / ПОВЕРНУТЬ НА 90° · УДЕРЖАНИЕ: УБРАТЬ',
    },
  },

  playDeck: {
    victoryTag: 'ПОБЕДА',
    defeatTag: 'ПОРАЖЕНИЕ',
    victorySummary: (cableLength, turnCount) =>
      `Линия подключена (${cableLength} м · ${formatRussianTurns(turnCount)})`,
    defeatCableCut: 'КАБЕЛЬ ПОВРЕЖДЁН',
    defeatMonsterCaught: 'Патруль перехватил монтажника',
    undoBtn: 'ОТМЕНА',
    undoBtnWithRemaining: (remaining) => `ОТМЕНА · ${remaining}`,
    restartBtn: 'ЗАНОВО',
    nextLevelBtn: 'СЛЕДУЮЩИЙ УРОВЕНЬ →',
    campaignStagesBtn: 'ЭТАПЫ',
    editBtn: 'РЕДАКТОР',
    saveBtn: 'СОХРАНИТЬ',
    likeBtn: (count, liked) =>
      liked ? `ЛАЙК (${count}) ✓` : `ЛАЙК (${count})`,
    orangePortalTitle: 'ОРАНЖЕВЫЙ ПОРТАЛ',
    bluePortalTitle: 'СИНИЙ ПОРТАЛ',
    portalSelectedStatus: '● ВЫБРАН ДЛЯ ВЫСТРЕЛА',
    portalPlacedStatus: (x, y) => `УСТАНОВЛЕН (${x}, ${y})`,
    portalNotPlacedStatus: 'НЕ УСТАНОВЛЕН',
    hackRemoteTitle: 'РАДИОПУЛЬТ ВЗЛОМА · 1×',
    hackRemoteReadyStatus: 'НАЖМИТЕ И ВЫБЕРИТЕ ЦЕЛЬ (1 МОНСТР)',
    hackRemoteAimStatus: (count) =>
      count > 0
        ? `● ТАП ПО МОНСТРУ С КРАСНЫМ КОНТУРОМ (${count})`
        : 'НЕТ ДОСТУПНЫХ ЦЕЛЕЙ НА КАРТЕ',
  },

  playHints: {
    aimWithTargets: (color, count) =>
      `ВЫСТРЕЛ (${color === 'ORANGE' ? 'ОРАНЖЕВЫЙ' : 'СИНИЙ'}): ТАП ПО ПУНКТИРНОЙ ПЛИТКЕ (${count})`,
    aimNoTargets: 'НЕТ СВОБОДНЫХ ЧИСТЫХ ПЛИТОК НА ЛИНИИ ПРЯМОЙ ВИДИМОСТИ',
    exitLockedRepeaters: (connected, total) =>
      `ПОДКЛЮЧИТЕ ВСЕ РОЗЕТКИ-РЕПИТЕРЫ (${connected}/${total})`,
    exitLockedChannel: (channel) =>
      `УДЕРЖИВАЙТЕ КАНАЛ ${channel} АКТИВНЫМ ДЛЯ ОТКРЫТИЯ СЕРВЕРА`,
    exitWithoutSpool: 'ВЕРНИТЕСЬ ЗА КАТУШКОЙ И ПОДКЛЮЧИТЕ КАБЕЛЬ К СЕРВЕРУ',
    cableLimitReached:
      'ЛИМИТ БУХТЫ ИСЧЕРПАН — ПОЛОЖИТЕ КАТУШКУ ТАПОМ ИЛИ ОТМЕНИТЕ ХОД',
    cableLimitReachedNoUndo:
      'ЛИМИТ БУХТЫ И ОТМЕНЫ ИСЧЕРПАНЫ — ПОЛОЖИТЕ КАТУШКУ ТАПОМ ИЛИ НАЧНИТЕ ЗАНОВО',
    defaultControls:
      'СВАЙП: ХОД · ТАП: ПОЛОЖИТЬ ИЛИ ПОДОБРАТЬ КАТУШКУ · 2 ПАЛЬЦА: ЗУМ / ОБЗОР',
  },

  modalShell: {
    backBtn: '← НАЗАД',
    closeA11y: 'Закрыть окно',
  },

  startScreen: {
    campaignStartBtn: 'СТАРТ',
    campaignContinueBtn: 'ПРОДОЛЖИТЬ',
    campaignReplayBtn: 'ПРОЙТИ ЗАНОВО',
    stageCompletedA11y: (order, title) =>
      `Пройденный этап ${order}: ${title}`,
    stageCurrentA11y: (order, title) => `Текущий этап ${order}: ${title}`,
    stageUpcomingA11y: (order, title) =>
      `Предстоящий этап ${order}: ${title}`,
  },

  levelsHub: {
    title: 'CABLIVERY · УРОВНИ',
    tabCampaign: 'КАМПАНИЯ',
    tabMyLevels: 'МОЯ БИБЛИОТЕКА',
    tabCommunity: 'СООБЩЕСТВО',
    closeBtn: 'ЗАКРЫТЬ',
  },

  pagination: {
    prevBtn: '‹ НАЗАД',
    nextBtn: 'ВПЕРЁД ›',
    pageA11y: (page, total) => `Страница ${page} из ${total}`,
  },

  campaignModal: {
    title: (completed, total) =>
      `CABLIVERY · КАМПАНИЯ (${completed}/${total})`,
    emptyTitle: 'ЭТАПЫ КАМПАНИИ ГОТОВЯТСЯ',
    emptySubtitle:
      'Новые задания появятся в ближайшем обновлении. Пока можно играть в комьюнити или собрать свою карту в редакторе.',
    currentBadge: 'ТЕКУЩИЙ',
    completedBadge: '✓ ПРОЙДЕНО',
    lockedBadge: 'ЗАКРЫТО',
    lockedStageTitle: (order) =>
      `${String(order).padStart(2, '0')} · СЛЕДУЮЩИЙ ЭТАП`,
    lockedUnlockHint: 'Откроется после прохождения текущего уровня',
    stageMeta: (cols, rows, tilesCount, maxCable, maxUndos = null) =>
      `${cols}×${rows} · ${tilesCount} пл.` +
      (maxCable !== null ? ` · смета ≤${maxCable} м` : '') +
      (maxUndos !== null ? ` · отмены: ${maxUndos}` : ''),
    stageTitles: {
      'campaign-01': '01 · Первый контур',
      'campaign-02': '02 · Свой провод',
      'campaign-03': '03 · Петля шпильки',
      'campaign-04': '04 · Сброс катушки',
      'campaign-05': '05 · Деревянный ящик',
      'campaign-06': '06 · Нажимная плита',
      'campaign-07': '07 · Сквозная розетка',
      'campaign-08': '08 · Сигнальный контур',
      'campaign-09': '09 · Живой клин',
      'campaign-10': '10 · Противовес',
      'campaign-11': '11 · Опасный люк',
      'campaign-12': '12 · Туннельная пушка',
      'campaign-13': '13 · Туннельный пробой',
      'campaign-14': '14 · Муфта под полом',
      'campaign-15': '15 · Грузовой телепорт',
      'campaign-16': '16 · Портальный кран',
      'campaign-17': '17 · Заслон от бага',
      'campaign-18': '18 · Патрульный баг',
      'campaign-19': '19 · Тихий обход',
      'campaign-20': '20 · След без провода',
      'campaign-21': '21 · Перекрёстный след',
      'campaign-22': '22 · Точная смета',
      'campaign-23': '23 · Четыре шлюза',
      'campaign-24': '24 · Карантин и шлюз',
      'campaign-25': '25 · Обратный клапан',
      'campaign-26': '26 · Сквозной репитер',
      'campaign-27': '27 · Замкнутый контур',
      'campaign-28': '28 · По следу хищника',
      'campaign-29': '29 · Шахматный прыжок',
      'campaign-30': '30 · Цепной выпуск',
      'campaign-31': '31 · Сектор сторожей',
      'campaign-32': '32 · Перекрёстный сектор',
      'campaign-33': '33 · Обратный шлюз',
      'campaign-34': '34 · Гамбит сети',
      'campaign-35': '35 · Перехват охотника',
    },
  },

  achievementsModal: {
    title: 'CABLIVERY · ДОСТИЖЕНИЯ',
    progressSectionTitle: 'ОБЩИЙ ПРОГРЕСС',
    statCampaign: 'Пройдено этапов кампании',
    statCommunity: 'Пройдено карт комьюнити',
    statLikes: 'Отмечено лайками уровней',
    statWorkshop: 'Уровней в локальной мастерской',
    gameplaySectionTitle: 'ТАКТИЧЕСКИЕ СЧЁТЧИКИ',
    statNoTunnelGun: 'Побед без туннельной пушки (при её наличии)',
    statWithinCableLimit: 'Побед в пределах лимита кабеля',
    statPortalTeleports: 'Ящиков и багов перемещено через порталы',
    statPortalTeleportsBreakdown: (crates, monsters) =>
      `Ящики: ${crates} · Баги: ${monsters}`,
    upcomingSectionTitle: 'ИСПЫТАНИЯ',
    items: [
      {
        id: 'ach-first-line',
        title: 'Первый монтаж',
        description: 'Завершите все этапы сюжетной кампании',
        target: 35,
      },
      {
        id: 'ach-no-tunnel-gun',
        title: 'Чистая трасса',
        description:
          'Пройдите уровень с туннельной пушкой на поле, ни разу не выстрелив порталом',
        target: 1,
      },
      {
        id: 'ach-within-budget',
        title: 'Точная смета',
        description:
          'Уложитесь в заданный лимит длины кабеля на трёх уровнях со сметой',
        target: 3,
      },
      {
        id: 'ach-portal-logistics',
        title: 'Грузовой туннель',
        description:
          'Переместите деревянные ящики или патрульных багов через порталы три раза',
        target: 3,
      },
      {
        id: 'ach-architect',
        title: 'Архитектор сети',
        description: 'Создайте и сохраните собственные карты в редакторе уровней',
        target: 3,
      },
    ],
    closeBtn: 'ЗАКРЫТЬ',
  },

  legalModal: {
    privacyTitle: 'CABLIVERY · КОНФИДЕНЦИАЛЬНОСТЬ',
    termsTitle: 'CABLIVERY · УСЛОВИЯ И ПУБЛИКАЦИЯ',
    placeholderNotice:
      'Предварительный шаблон документа — текст или внешняя ссылка легко заменяются на финальную редакцию перед релизом.',
    openExternalLinkBtn: 'ОТКРЫТЬ ПОЛНУЮ ВЕРСИЮ НА САЙТЕ ↗',
    privacySections: [
      {
        heading: '1. ОТСУТСТВИЕ РЕГИСТРАЦИИ И ЛИЧНЫХ ДАННЫХ',
        body: 'Приложение Cablivery не требует создания учётной записи или авторизации. Мы не запрашиваем и не собираем ваше имя, адрес электронной почты, номер телефона, список контактов, точную геолокацию или рекламные идентификаторы.',
      },
      {
        heading: '2. ЛОКАЛЬНОЕ ХРАНЕНИЕ НА УСТРОЙСТВЕ',
        body: 'Выбранный язык интерфейса, тема оформления, уровни в локальной мастерской, прогресс кампании, локальные счётчики достижений и отметки уже пройденных или оценённых карт хранятся исключительно в локальной памяти вашего устройства и удаляются вместе с данными приложения.',
      },
      {
        heading: '3. КАТАЛОГ КОМЬЮНИТИ И АНОНИМНЫЕ СЧЁТЧИКИ',
        body: 'При просмотре каталога комьюнити, открытии карты по ссылке или публикации собственного уровня передаются и считываются только код структуры уровня CABLIVERY:..., размеры сетки, порядковый номер, время публикации и обезличенные счётчики лайков и прохождений без привязки к личности игрока.',
      },
      {
        heading: '4. ОБНОВЛЕНИЯ И КОНТАКТЫ РАЗРАБОТЧИКА',
        body: 'Финальная веб-ссылка на политику конфиденциальности и контактный адрес разработчика для обращений размещаются в этом разделе к моменту релиза.',
      },
    ],
    termsSections: [
      {
        heading: '1. НАЗНАЧЕНИЕ ПРИЛОЖЕНИЯ',
        body: 'Приложение Cablivery предоставляется для личного некоммерческого использования: прохождения кампании, запуска карт комьюнити, обмена кодами CABLIVERY:... и создания собственных головоломок.',
      },
      {
        heading: '2. ПРАВА АВТОРА И ЛИЦЕНЗИЯ НА УРОВНИ КОМЬЮНИТИ',
        body: 'Публикуя уровень в каталог комьюнити, автор сохраняет за собой права на созданный им уровень, но безвозмездно предоставляет приложению Cablivery и другим игрокам неисключительное разрешение на размещение, хранение и показ карты в публичном каталоге, передачу по ссылкам и кодам, а также локальное копирование, сохранение и редактирование уровня внутри приложения.',
      },
      {
        heading: '3. ПРАВИЛА ОФОРМЛЕНИЯ ПУБЛИКАЦИЙ',
        body: 'Отправляя карту в комьюнити, вы подтверждаете, что её название и конструкция не содержат оскорбительных, незаконных, спам-материалов или сведений, нарушающих права третьих лиц.',
      },
      {
        heading: '4. МОДЕРАЦИЯ И УДАЛЕНИЕ ЗАПИСЕЙ',
        body: 'Администрация каталога вправе скрывать или удалять опубликованные записи уровней без предварительного уведомления при нарушении правил сервиса или техническом повреждении данных уровня.',
      },
    ],
    closeBtn: 'ПОНЯТНО',
  },

  levelPreviewModal: {
    title: 'CABLIVERY · ПРЕДПРОСМОТР',
    playBtn: 'ИГРАТЬ',
    editBtn: 'РЕДАКТИРОВАТЬ',
    sharePublishBtn: 'ЭКСПОРТ / ПУБЛ.',
    renameBtn: 'ИМЯ',
    duplicateBtn: 'КОПИЯ',
    deleteBtn: 'УДАЛИТЬ',
    shareLinkBtn: 'ПОДЕЛИТЬСЯ ССЫЛКОЙ',
    corruptedTitle: 'НЕКОРРЕКТНЫЙ УРОВЕНЬ',
    corruptedDescription:
      'Данные этого облачного уровня повреждены или не проходят проверку сетки (2×2..20×20). Запуск и предпросмотр заблокированы.',
    backToListBtn: '← ВЕРНУТЬСЯ В СПИСОК',
  },

  levelErrorBoundary: {
    title: 'СБОЙ ОТРИСОВКИ КАРТЫ',
    description:
      'Не удалось безопасно отобразить этот уровень. Вы можете вернуться в каталог уровней или открыть меню.',
    backToCatalogBtn: 'В КАТАЛОГ',
    openMenuBtn: 'МЕНЮ',
  },

  deepLinkModal: {
    title: 'CABLIVERY · ЗАГРУЗКА УРОВНЯ',
    loadingText: 'ЗАГРУЗКА УРОВНЯ КОМЬЮНИТИ ПО ССЫЛКЕ...',
    retryBtn: '↻ ПОВТОРИТЬ',
    closeBtn: 'ЗАКРЫТЬ',
  },

  appMenu: {
    title: 'CABLIVERY · МЕНЮ',
    homeBtn: 'ДОМОЙ',
    continueTitle: 'ПРОДОЛЖИТЬ',
    continueSubtitle: 'Вернуться в текущий уровень или редактор',
    levelsTitle: 'УРОВНИ',
    levelsSubtitle: 'Кампания, моя библиотека и уровни сообщества',
    editorTitle: 'РЕДАКТОР УРОВНЕЙ',
    editorSubtitle: 'Открыть конструктор карт и инструменты сборки',
    achievementsTitle: 'ДОСТИЖЕНИЯ',
    achievementsSubtitle: 'Прогресс, тактические счётчики и испытания',
    settingsTitle: 'НАСТРОЙКИ',
    settingsSubtitle: 'Язык, тема оболочки и правовая информация',
    settingsBadge: (_lang, theme) =>
      `РУС · ${theme === 'dark' ? 'ТЁМНАЯ' : 'СВЕТЛАЯ'}`,
  },

  appSettings: {
    title: 'CABLIVERY · НАСТРОЙКИ',
    languageLabel: 'ЯЗЫК',
    languageHint: 'Мгновенно меняет язык всех панелей, кнопок и подсказок',
    langRussian: 'Русский',
    langEnglish: 'English',
    themeLabel: 'ТЕМА ИНТЕРФЕЙСА',
    themeHint:
      'Переключает оформление оболочки и окон. Игровое поле всегда остаётся светлым',
    themeLight: 'Светлая',
    themeDark: 'Тёмная',
    legalLabel: 'ПРАВОВАЯ ИНФОРМАЦИЯ',
    privacyBtn: 'Политика конфиденциальности',
    termsBtn: 'Условия использования и лицензия',
    versionLabel: (version) => `Версия ${version}`,
    doneBtn: 'ГОТОВО',
  },

  levelsModal: {
    title: (count) => `CABLIVERY · МОЯ БИБЛИОТЕКА (${count})`,
    gridLabel: 'СЕТКА:',
    createNewBtn: '+ НОВЫЙ УРОВЕНЬ',
    createDemoBtn: '+ ДЕМО',
    renamePlaceholder: 'Название уровня',
    renameConfirmBtn: 'ОК',
    currentBadge: 'ТЕКУЩИЙ',
    cardMeta: ({
      width,
      height,
      tilesCount,
      repeatersCount,
      maxCable,
      formattedDate,
    }) =>
      `${width}×${height} · ${tilesCount} пл.` +
      (repeatersCount > 0 ? ` · ${repeatersCount} узл.` : '') +
      (maxCable !== null ? ` · ≤${maxCable}м` : '') +
      ` · изм. ${formattedDate}`,
    playAction: 'ИГРАТЬ',
    editAction: 'РЕД.',
    publishAction: 'ПУБЛ.',
    renameAction: 'ИМЯ',
    duplicateAction: 'КОПИЯ',
    deleteAction: 'УДАЛ.',
    defaultLevelTitle: (index) => `Уровень #${index}`,
    copyTitle: (originalTitle) => `${originalTitle} (копия)`,
  },

  communityModal: {
    title: 'CABLIVERY · УРОВНИ СООБЩЕСТВА',
    sortNew: 'НОВЫЕ',
    sortTop: 'ТОП',
    sortFavorites: 'ИЗБРАННОЕ',
    publishCurrentBtn: '+ ОПУБЛИКОВАТЬ',
    refreshA11y: 'Обновить список уровней сообщества',
    loadingText: 'ЗАГРУЗКА УРОВНЕЙ СООБЩЕСТВА...',
    retryBtn: '↻ ПОВТОРИТЬ',
    emptyListTitle: 'УРОВНЕЙ ПОКА НЕТ',
    emptyListSubtitle:
      'Опубликуйте первый уровень в каталог из своей библиотеки',
    emptyFavoritesTitle: 'НЕТ ИЗБРАННЫХ УРОВНЕЙ',
    emptyFavoritesSubtitle:
      'Поставьте лайк понравившемуся уровню сообщества после прохождения — он появится в этом разделе',
    cardMeta: ({
      width,
      height,
      tilesCount,
      repeatersCount,
      maxCable,
      formattedDate,
    }) =>
      `${width}×${height} · ${tilesCount} пл.` +
      (repeatersCount > 0 ? ` · ${repeatersCount} узл.` : '') +
      (maxCable !== null ? ` · ≤${maxCable}м` : '') +
      ` · ${formattedDate}`,
    completedBadge: '✓ ПРОЙДЕНО',
    corruptedBadge: 'ОШИБКА ДАННЫХ',
    corruptedCardMeta: 'Уровень повреждён и не может быть запущен',
    likesStat: (count) => `ЛАЙКИ: ${count}`,
    completionsStat: (count) => `ПРОШЛИ: ${count}`,
    savedLocalTitle: (label) => `Уровень ${label}`,
  },

  shareModal: {
    title: 'CABLIVERY · ЭКСПОРТ И ПУБЛИКАЦИЯ',
    communitySectionLabel: 'ОПУБЛИКОВАТЬ В КОМЬЮНИТИ',
    communitySectionHint:
      'Уровень появится в общем каталоге карт для всех игроков',
    autoNumberNote:
      'Для упрощения модерации в каталоге сообщества вместо названия карте автоматически присваивается порядковый номер в базе данных (#1, #2...).',
    croppedGridInfo: (cols, rows, tilesCount) =>
      `РЕАЛЬНЫЙ РАЗМЕР ПОЛЯ: ${cols}×${rows} (${tilesCount} ПЛ.)`,
    mustBeatBeforePublishWarning:
      'Чтобы опубликовать уровень в сообществе, сначала пройдите его до победы (PLAY) после последних изменений.',
    publishBtn: 'ОПУБЛИКОВАТЬ В КОМЬЮНИТИ',
    publishingBtn: 'ПУБЛИКАЦИЯ...',
    publishedSuccess: 'Уровень опубликован в каталоге комьюнити',
    publishedSuccessWithNumber: (levelNumber) =>
      `Уровень опубликован в каталоге комьюнити под номером #${levelNumber}`,
    openCommunityAfterPublishBtn: 'ОТКРЫТЬ КОМЬЮНИТИ →',
    retryPublishBtn: '↻ ПОВТОРИТЬ',
    localCodeSectionLabel: 'ЛОКАЛЬНЫЙ КОД УРОВНЯ (CABLIVERY:...)',
    localCodeSectionHint:
      'Отправьте текстовый код напрямую в мессенджер или заметки',
    systemShareBtn: 'ОТПРАВИТЬ КОД',
    closeBtn: 'ЗАКРЫТЬ',
  },

  levelSettingsModal: {
    title: 'CABLIVERY · ПАРАМЕТРЫ УРОВНЯ',
    gridWidthLabel: 'ШИРИНА СЕТКИ',
    gridHeightLabel: 'ВЫСОТА СЕТКИ',
    allowCropOccupiedLabel: 'Разрешить обрезку занятых клеток',
    exitChannelLabel: 'ПРИВЯЗКА ВЫХОДА К КНОПКЕ:',
    exitChannelHint:
      'Если выбрана кнопка, сервер выхода откроется только при её нажатии',
    channelNone: 'Нет (без привязки)',
    channelItem: (ch) =>
      ch === 'A'
        ? 'Жёлтая кнопка A'
        : ch === 'B'
          ? 'Синяя кнопка B'
          : 'Фиолетовая кнопка C',
    hardcoreLabel: 'РЕЖИМ СМЕТЫ',
    hardcoreHint: 'Ограничивает доступный метраж кабельной бухты в игре',
    toggleOff: 'ВЫКЛ',
    toggleOn: 'ВКЛ',
    maxCableLabel: 'ЛИМИТ МЕТРОВ БУХТЫ:',
    noLimitPlaceholder: 'Без лимита',
    meterUnit: 'М',
    unlimitedUndosLabel: 'БЕЗЛИМИТНЫЕ ОТМЕНЫ',
    unlimitedUndosHint:
      'Если выключено, в раунде действует ограниченное число нажатий «Отмена»',
    maxUndosLabel: 'ДОСТУПНО ОТМЕН ЗА РАУНД:',
    undoUnit: 'ШТ',
    doneBtn: 'ГОТОВО',
  },

  importModal: {
    title: 'CABLIVERY · ИМПОРТ',
    promptLabel: 'Вставьте код уровня (формат CABLIVERY:...):',
    cancelBtn: 'ОТМЕНА',
    submitBtn: 'ЗАГРУЗИТЬ',
  },

  messages: {
    levelNotReadyFallback: 'Уровень ещё не готов к игре',
    validation: {
      NO_TILES: 'Добавьте хотя бы одну плитку пола',
      NO_PLAYER_START: 'Установите стартовую позицию монтажника',
      NO_EXIT: 'Установите сервер выхода на поле',
      INVALID_MAX_UNDOS: 'Укажите корректный лимит отмен ходов (0..999)',
    },
    decodeErrors: {
      EMPTY_CODE: 'Введите код уровня (формат CABLIVERY:...)',
      EMPTY_BASE64: 'Код уровня пуст — проверьте скопированную строку',
      INVALID_BASE64: 'Некорректные символы в коде уровня CABLIVERY:...',
      INVALID_UTF8: 'Код уровня обрезан или повреждён при копировании',
      INVALID_JSON: 'Не удалось прочитать данные уровня. Проверьте код CABLIVERY:...',
      INVALID_FORMAT: 'Неверный формат данных уровня',
      UNSUPPORTED_VERSION: 'Неподдерживаемая версия кода уровня Cablivery',
    },
    decodeErrorFallback: 'Ошибка чтения кода уровня',
    portalGunNeedsFreeTile:
      'Туннельную пушку можно ставить только на свободную плитку пола',
    hackRemoteNeedsFreeTile:
      'Радиопульт взлома можно ставить только на свободную плитку пола',
    invisibilityNeedsFreeTile:
      'Бонус невидимости можно ставить только на свободную плитку пола',
    entityClearedAt: (x, y) => `Объект убран с клетки (${x}, ${y})`,
    shareOpenFailed: 'Не удалось открыть системное меню отправки',
    importedAndSaved: (title) => `Импортирован и сохранён: ${title}`,
    openedInEditorForSetup: 'Уровень открыт в редакторе для доработки',
    createdNewLevel: (title, size) => `Создан ${title} (${size}×${size})`,
    communityErrors: {
      NOT_CONFIGURED:
        'Облачный каталог комьюнити не настроен в конфигурации сборки.',
      TIMEOUT_OR_PAUSED:
        'Сервер не отвечает или бесплатный проект на паузе после неактивности. Подождите несколько секунд и нажмите «Повторить».',
      NETWORK_ERROR:
        'Нет соединения с сервером комьюнити. Проверьте подключение к интернету и попробуйте снова.',
      LEVEL_NOT_FOUND:
        'Уровень по этой ссылке не найден или был удалён из каталога комьюнити.',
      INVALID_TITLE: 'Введите название уровня (от 1 до 80 символов).',
      INVALID_LEVEL:
        'Уровень должен содержать плитку пола (2×2..20×20), старт монтажника и сервер выхода.',
      CORRUPTED_LEVEL:
        'Этот облачный уровень повреждён или содержит некорректную структуру и не может быть открыт.',
      ALREADY_VOTED: 'Голос с этого устройства уже учтён.',
      SERVER_ERROR:
        'Не удалось выполнить запрос к серверу комьюнити. Попробуйте повторить.',
    },
    communityCopySaved: (title) => `Сохранено в «Мою библиотеку»: ${title}`,
    autosavedToLibrary: 'Изменения сохранены в библиотеку',
  },

  onboarding: {
    carouselTitle: 'КАК ИГРАТЬ',
    swipeTitle: 'ПЕРВЫЙ ШАГ · СВАЙП',
    swipeCaption: 'Свайпайте в нужном направлении, чтобы двигаться и тянуть кабель.',
    exitServerTitle: 'СЕРВЕР · ПОДКЛЮЧЕНИЕ',
    exitServerCaption: 'Свайпните с катушкой в сторону открытого сервера, чтобы подключить линию.',
    cameraTitle: 'КАМЕРА · ЗУМ И ОБЗОР',
    cameraCaption: 'Двумя пальцами приближайте и перемещайте карту.',
    spoolTitle: 'КАТУШКА · ТАП ПО ПОЛЮ',
    spoolCaption: 'Тап по полю оставляет или забирает катушку. Без неё можно ходить без провода.',
    crateTitle: 'ЯЩИК · ВПЕРЁД И НАЗАД',
    crateCaption: 'Нажимайте на мигающие чёрные стрелки, чтобы толкать ящик вперёд или тянуть его на себя (налегке).',
    portalGunTitle: 'ТУННЕЛЬНАЯ ПУШКА',
    portalGunCaption: 'Выберите портал, поставьте пару на карте и шагните в проход.',
    ninjaTitle: 'НЕВИДИМОСТЬ · НИНДЗЯ',
    ninjaCaption: 'Нажмите квадратную кнопку дважды (контур → маска), чтобы проскочить мимо монстра за 2 хода без обрыва кабеля.',
    portalMiniOrange: 'ОРАНЖ.',
    portalMiniBlue: 'СИНИЙ',
    prevSlideA11y: 'Предыдущая подсказка',
    nextSlideA11y: 'Следующая подсказка',
    nextBtn: 'ДАЛЕЕ',
    gotItBtn: 'ПОНЯТНО',
  },

  levelStatsModal: {
    title: 'CABLIVERY · СТАТИСТИКА',
    gridLabel: 'СЕТКА ПОЛЯ',
    turnLabel: 'ХОД',
    cableLabel: 'КАБЕЛЬ',
    spoolLabel: 'КАТУШКА',
    spoolInHand: 'В РУКАХ',
    spoolDropped: (x, y) => `НА ПОЛЕ (${x}, ${y})`,
    spoolDroppedFallback: 'НА ПОЛЕ',
    repeatersLabel: 'РОЗЕТКИ-РЕПИТЕРЫ',
    exitChannelLabel: 'СЕРВЕР ВЫХОДА',
    undosLabel: 'ОТМЕНЫ (UNDO)',
    unlimitedValue: '∞ БЕЗ ЛИМИТА',
    gearLabel: 'УСТРОЙСТВА',
    gearPortalGun: 'ТУНН. ПУШКА',
    gearHackRemote: 'РАДИОПУЛЬТ 1×',
    gearNinjaReady: 'НИНДЗЯ ГОТОВ',
    gearNinjaActive: (turns) => `НИНДЗЯ (${turns} Х.)`,
    closeBtn: 'ЗАКРЫТЬ',
  },
};

const EN_TRANSLATIONS: Translations = {
  header: {
    brandMenuA11y: 'Open Cablivery menu',
    modeEdit: 'EDIT',
    modePlay: 'PLAY',
    modeEditA11y: 'Editor mode',
    modePlayA11y: 'Play mode',
    levels: 'Levels',
    import: 'Import',
    share: 'Export',
    turn: (count) => `TURN ${count}`,
    cableMeter: (length, maxLength) =>
      `CABLE: ${length}${maxLength !== null ? ` / ${maxLength}` : ''} M`,
    nodesMeter: (connected, total) => `SOCKETS: ${connected}/${total}`,
    exitStatus: (channel, isOpen) =>
      `SERVER [${channel}]: ${isOpen ? 'OPEN' : 'LOCKED'}`,
    editNodes: (count) => `SOCKETS: ${count}`,
    editStands: (count) => `STANDS: ${count}`,
    editButtons: (count) => `BUTTONS: ${count}`,
    editExitChannel: (channel) => `EXIT:${channel}`,
    editPortalGun: 'TUNNEL GUN',
    editBudget: (meters) => `BUDGET ${meters} M`,
    editUndoLimit: (maxUndos) => `UNDOS: ${maxUndos}`,
    saving: 'SAVING...',
    autosaved: 'AUTOSAVED',
    undoA11y: (remaining) =>
      remaining === null ? 'Undo move' : `Undo move (${remaining} left)`,
    restartA11y: 'Restart level',
    levelStatsA11y: 'Level stats',
    howToPlayA11y: 'How to play',
    levelParamsA11y: 'Level settings',
    saveCommunityShort: 'Save to library',
    campaignStagesShort: 'Campaign stages',
  },

  tools: {
    TILE: {
      label: 'Tile',
      hint: 'TAP: FLOOR TILE · 2 FINGERS: ZOOM & PAN',
    },
    EDGE: {
      label: 'Bridge',
      hint: 'TAP BETWEEN TILES: BRIDGE → GAP → BARRIER A → B → C → BRIDGE',
    },
    PLAYER: {
      label: 'Start',
      hint: 'TAP TILE: SET CABLE INSTALLER START (JUNCTION BOX)',
    },
    EXIT: {
      label: 'Exit',
      hint: 'TAP TILE: SET EXIT SERVER TERMINAL',
    },
    REPEATER: {
      label: 'Repeater',
      hint: 'TAP FREE TILE: PLACE / REMOVE REPEATER SOCKET',
    },
    BUTTON: {
      label: 'Button',
      hint: 'TAP TILE: CHANNEL PLATE A → B → C → REMOVE',
    },
    PORTAL_GUN: {
      label: 'Tunnel Gun',
      hint: 'TAP FREE TILE: PLACE / MOVE / REMOVE TUNNEL GUN',
    },
    HACK_REMOTE: {
      label: 'Remote',
      hint: 'TAP FREE TILE: ONE-USE RADIO MONSTER HACK REMOTE',
    },
    INVISIBILITY: {
      label: 'Ninja',
      hint: 'TAP FREE TILE: 1-TURN INVISIBILITY BONUS (NINJA)',
    },
    CRATE: {
      label: 'Crate',
      hint: 'TAP: PLACE / REMOVE MOVABLE WOODEN CRATE',
    },
    WALL: {
      label: 'Wall',
      hint: 'TAP: PLACE / REMOVE WALL (AUTO-JOINING)',
    },
    MONSTER: {
      label: 'Patrol',
      hint: 'TAP: PLACE / ROTATE 90° · LONG PRESS: REMOVE',
    },
    HUNTER: {
      label: 'Hunter',
      hint: 'TAP: PLACE / ROTATE 90° · LONG PRESS: REMOVE',
    },
    SENTRY: {
      label: 'Sentry',
      hint: 'TAP: PLACE / ROTATE 90° · LONG PRESS: REMOVE',
    },
  },

  playDeck: {
    victoryTag: 'VICTORY',
    defeatTag: 'DEFEAT',
    victorySummary: (cableLength, turnCount) =>
      `Line connected (${cableLength} m · ${turnCount === 1 ? '1 turn' : `${turnCount} turns`})`,
    defeatCableCut: 'CABLE SEVERED',
    defeatMonsterCaught: 'Patrol intercepted the cable installer',
    undoBtn: 'UNDO',
    undoBtnWithRemaining: (remaining) => `UNDO · ${remaining}`,
    restartBtn: 'RESTART',
    nextLevelBtn: 'NEXT LEVEL →',
    campaignStagesBtn: 'STAGES',
    editBtn: 'EDIT',
    saveBtn: 'SAVE',
    likeBtn: (count, liked) => (liked ? `LIKED (${count})` : `LIKE (${count})`),
    orangePortalTitle: 'ORANGE PORTAL',
    bluePortalTitle: 'BLUE PORTAL',
    portalSelectedStatus: '● SELECTED TO FIRE',
    portalPlacedStatus: (x, y) => `PLACED (${x}, ${y})`,
    portalNotPlacedStatus: 'NOT PLACED',
    hackRemoteTitle: 'HACK REMOTE · 1×',
    hackRemoteReadyStatus: 'TAP TO TARGET ANY 1 MONSTER (RADIO)',
    hackRemoteAimStatus: (count) =>
      count > 0
        ? `● TAP RED-OUTLINED MONSTER (${count})`
        : 'NO MONSTER TARGETS ON BOARD',
  },

  playHints: {
    aimWithTargets: (color, count) =>
      `FIRE (${color === 'ORANGE' ? 'ORANGE' : 'BLUE'}): TAP HIGHLIGHTED TILE (${count})`,
    aimNoTargets: 'NO CLEAR TILES IN LINE OF SIGHT',
    exitLockedRepeaters: (connected, total) =>
      `CONNECT ALL REPEATER SOCKETS (${connected}/${total})`,
    exitLockedChannel: (channel) =>
      `KEEP CHANNEL ${channel} ACTIVE TO UNLOCK SERVER`,
    exitWithoutSpool: 'RETRIEVE THE SPOOL AND CONNECT CABLE TO SERVER',
    cableLimitReached:
      'CABLE LIMIT REACHED — TAP TO DROP SPOOL OR UNDO',
    cableLimitReachedNoUndo:
      'CABLE & UNDO LIMITS REACHED — TAP TO DROP SPOOL OR RESTART',
    defaultControls:
      'SWIPE: MOVE · TAP TO DROP OR PICK UP SPOOL · 2 FINGERS: ZOOM / PAN',
  },

  modalShell: {
    backBtn: '← BACK',
    closeA11y: 'Close modal',
  },

  startScreen: {
    campaignStartBtn: 'START',
    campaignContinueBtn: 'CONTINUE',
    campaignReplayBtn: 'REPLAY FROM START',
    stageCompletedA11y: (order, title) => `Completed stage ${order}: ${title}`,
    stageCurrentA11y: (order, title) => `Current stage ${order}: ${title}`,
    stageUpcomingA11y: (order, title) => `Upcoming stage ${order}: ${title}`,
  },

  levelsHub: {
    title: 'CABLIVERY · LEVELS',
    tabCampaign: 'CAMPAIGN',
    tabMyLevels: 'MY LIBRARY',
    tabCommunity: 'COMMUNITY',
    closeBtn: 'CLOSE',
  },

  pagination: {
    prevBtn: '‹ PREV',
    nextBtn: 'NEXT ›',
    pageA11y: (page, total) => `Page ${page} of ${total}`,
  },

  campaignModal: {
    title: (completed, total) =>
      `CABLIVERY · CAMPAIGN (${completed}/${total})`,
    emptyTitle: 'CAMPAIGN STAGES COMING SOON',
    emptySubtitle:
      'New campaign stages will arrive in an upcoming update. Explore Community levels or build a map in the Level Editor.',
    currentBadge: 'CURRENT',
    completedBadge: '✓ COMPLETED',
    lockedBadge: 'LOCKED',
    lockedStageTitle: (order) =>
      `${String(order).padStart(2, '0')} · NEXT STAGE`,
    lockedUnlockHint: 'Unlocks after completing the current level',
    stageMeta: (cols, rows, tilesCount, maxCable, maxUndos = null) =>
      `${cols}×${rows} · ${tilesCount} tiles` +
      (maxCable !== null ? ` · budget ≤${maxCable} m` : '') +
      (maxUndos !== null ? ` · undos: ${maxUndos}` : ''),
    stageTitles: {
      'campaign-01': '01 · First Circuit',
      'campaign-02': '02 · Own Cable',
      'campaign-03': '03 · Hairpin Loop',
      'campaign-04': '04 · Spool Drop',
      'campaign-05': '05 · Wooden Crate',
      'campaign-06': '06 · Pressure Plate',
      'campaign-07': '07 · Socket Pass',
      'campaign-08': '08 · Signal Circuit',
      'campaign-09': '09 · Live Wire Wedge',
      'campaign-10': '10 · Counterweight',
      'campaign-11': '11 · Live Hatch',
      'campaign-12': '12 · Tunnel Gun',
      'campaign-13': '13 · Tunnel Breach',
      'campaign-14': '14 · Subfloor Splice',
      'campaign-15': '15 · Cargo Teleport',
      'campaign-16': '16 · Portal Crane',
      'campaign-17': '17 · Patrol Shield',
      'campaign-18': '18 · Patrol Bug',
      'campaign-19': '19 · Silent Bypass',
      'campaign-20': '20 · Unwired Trail',
      'campaign-21': '21 · Crossfire Lane',
      'campaign-22': '22 · Strict Budget',
      'campaign-23': '23 · Four Locks',
      'campaign-24': '24 · Quarantine Airlock',
      'campaign-25': '25 · Check Valve',
      'campaign-26': '26 · Pass-Through Relay',
      'campaign-27': '27 · Closed Loop',
      'campaign-28': "28 · Predator's Trail",
      'campaign-29': '29 · Checkerboard Jump',
      'campaign-30': '30 · Chain Release',
      'campaign-31': '31 · Sentry Sector',
      'campaign-32': '32 · Cross-Sector Sweep',
      'campaign-33': '33 · Reverse Lock',
      'campaign-34': '34 · Grid Gambit',
      'campaign-35': '35 · Predator Intercept',
    },
  },

  achievementsModal: {
    title: 'CABLIVERY · ACHIEVEMENTS',
    progressSectionTitle: 'OVERALL PROGRESS',
    statCampaign: 'Campaign stages completed',
    statCommunity: 'Community levels completed',
    statLikes: 'Community levels liked',
    statWorkshop: 'Levels in local workshop',
    gameplaySectionTitle: 'GAMEPLAY COUNTERS',
    statNoTunnelGun: 'Wins without Tunnel Gun (when present)',
    statWithinCableLimit: 'Wins within cable length limit',
    statPortalTeleports: 'Crates & bugs moved through portals',
    statPortalTeleportsBreakdown: (crates, monsters) =>
      `Crates: ${crates} · Bugs: ${monsters}`,
    upcomingSectionTitle: 'CHALLENGES',
    items: [
      {
        id: 'ach-first-line',
        title: 'First Installation',
        description: 'Complete all stages of the Campaign',
        target: 35,
      },
      {
        id: 'ach-no-tunnel-gun',
        title: 'Pure Routing',
        description:
          'Beat a level that contains a Tunnel Gun without firing a single portal',
        target: 1,
      },
      {
        id: 'ach-within-budget',
        title: 'Strict Estimate',
        description:
          'Finish within the cable length limit across three budgeted levels',
        target: 3,
      },
      {
        id: 'ach-portal-logistics',
        title: 'Portal Logistics',
        description:
          'Send wooden crates or patrolling bugs through portals three times',
        target: 3,
      },
      {
        id: 'ach-architect',
        title: 'Network Architect',
        description: 'Design and save custom maps in the Level Editor',
        target: 3,
      },
    ],
    closeBtn: 'CLOSE',
  },

  legalModal: {
    privacyTitle: 'CABLIVERY · PRIVACY POLICY',
    termsTitle: 'CABLIVERY · TERMS & PUBLISHING',
    placeholderNotice:
      'Structured legal template — text sections or external URL can be replaced directly prior to store release.',
    openExternalLinkBtn: 'OPEN FULL DOCUMENT ONLINE ↗',
    privacySections: [
      {
        heading: '1. NO REGISTRATION OR PERSONAL DATA',
        body: 'Cablivery requires no account creation or sign-in. We do not collect or request your name, email address, phone number, contact list, precise geolocation, or advertising identifiers.',
      },
      {
        heading: '2. ON-DEVICE LOCAL STORAGE',
        body: 'Your language choice, shell UI theme, custom levels in the workshop, Campaign progress, local achievement counters, and completed or voted level markers are stored locally on your device and removed when you clear app data or uninstall the app.',
      },
      {
        heading: '3. COMMUNITY CATALOG & ANONYMOUS COUNTERS',
        body: 'When browsing the Community catalog, opening a shared level link, or publishing a map, only the puzzle geometry code CABLIVERY:..., grid dimensions, catalog number, creation timestamp, and anonymous like and completion counters are transmitted and read without personal identity data.',
      },
      {
        heading: '4. UPDATES & DEVELOPER CONTACT',
        body: 'The finalized public Privacy Policy URL and developer contact address for inquiries will be listed in this section upon release.',
      },
    ],
    termsSections: [
      {
        heading: '1. GENERAL USE',
        body: 'Cablivery is provided for personal non-commercial puzzle gameplay, Campaign progression, Community catalog play, CABLIVERY:... code sharing, and custom level creation.',
      },
      {
        heading: '2. AUTHOR OWNERSHIP & COMMUNITY LEVEL LICENSE',
        body: 'By publishing a level to the Community catalog, the author retains ownership of their created level while granting Cablivery and its players a non-exclusive, royalty-free permission to host, store, and display the level in the catalog, share it via links and codes, and locally copy, save, and edit the level inside the app.',
      },
      {
        heading: '3. PUBLISHING & NAMING RULES',
        body: 'When submitting a map to Community, you confirm that its title and layout contain no offensive, unlawful, spam, or third-party infringing material.',
      },
      {
        heading: '4. CATALOG MODERATION & REMOVAL',
        body: 'We may hide or remove published level entries from the Community catalog without prior notice in cases of policy violations or corrupted level payloads.',
      },
    ],
    closeBtn: 'CLOSE',
  },

  levelPreviewModal: {
    title: 'CABLIVERY · LEVEL PREVIEW',
    playBtn: 'PLAY',
    editBtn: 'EDIT',
    sharePublishBtn: 'SHARE / PUBLISH',
    renameBtn: 'RENAME',
    duplicateBtn: 'CLONE',
    deleteBtn: 'DELETE',
    shareLinkBtn: 'SHARE LINK',
    corruptedTitle: 'INVALID CLOUD LEVEL',
    corruptedDescription:
      'This cloud level is corrupted or fails board validation (2×2..20×20). Preview and playback are blocked.',
    backToListBtn: '← BACK TO LIST',
  },

  levelErrorBoundary: {
    title: 'MAP RENDER ERROR',
    description:
      'This level could not be rendered safely. You can return to the levels catalog or open the menu.',
    backToCatalogBtn: 'BACK TO CATALOG',
    openMenuBtn: 'MENU',
  },

  deepLinkModal: {
    title: 'CABLIVERY · LOADING LEVEL',
    loadingText: 'FETCHING COMMUNITY LEVEL FROM LINK...',
    retryBtn: '↻ RETRY',
    closeBtn: 'CLOSE',
  },

  appMenu: {
    title: 'CABLIVERY · MENU',
    homeBtn: 'HOME',
    continueTitle: 'CONTINUE',
    continueSubtitle: 'Return to your current level or editor',
    levelsTitle: 'LEVELS',
    levelsSubtitle: 'Campaign, my library, and community catalog',
    editorTitle: 'LEVEL EDITOR',
    editorSubtitle: 'Open the map builder and editing tools',
    achievementsTitle: 'ACHIEVEMENTS',
    achievementsSubtitle: 'Progress, gameplay counters, and challenges',
    settingsTitle: 'SETTINGS',
    settingsSubtitle: 'Language, shell theme, and legal information',
    settingsBadge: (_lang, theme) =>
      `EN · ${theme === 'dark' ? 'DARK' : 'LIGHT'}`,
  },

  appSettings: {
    title: 'CABLIVERY · SETTINGS',
    languageLabel: 'LANGUAGE',
    languageHint: 'Instantly updates all panels, buttons, and hints',
    langRussian: 'Русский',
    langEnglish: 'English',
    themeLabel: 'UI THEME',
    themeHint:
      'Switches shell and modal appearance. The game board always stays light',
    themeLight: 'Light',
    themeDark: 'Dark',
    legalLabel: 'LEGAL INFORMATION',
    privacyBtn: 'Privacy Policy',
    termsBtn: 'Terms of Use & License',
    versionLabel: (version) => `Version ${version}`,
    doneBtn: 'DONE',
  },

  levelsModal: {
    title: (count) => `CABLIVERY · MY LIBRARY (${count})`,
    gridLabel: 'GRID:',
    createNewBtn: '+ NEW LEVEL',
    createDemoBtn: '+ DEMO',
    renamePlaceholder: 'Level title',
    renameConfirmBtn: 'OK',
    currentBadge: 'ACTIVE',
    cardMeta: ({
      width,
      height,
      tilesCount,
      repeatersCount,
      maxCable,
      formattedDate,
    }) =>
      `${width}×${height} · ${tilesCount} tiles` +
      (repeatersCount > 0 ? ` · ${repeatersCount} nodes` : '') +
      (maxCable !== null ? ` · ≤${maxCable}m` : '') +
      ` · upd. ${formattedDate}`,
    playAction: 'PLAY',
    editAction: 'EDIT',
    publishAction: 'PUBLISH',
    renameAction: 'RENAME',
    duplicateAction: 'CLONE',
    deleteAction: 'DELETE',
    defaultLevelTitle: (index) => `Level #${index}`,
    copyTitle: (originalTitle) => `${originalTitle} (Copy)`,
  },

  communityModal: {
    title: 'CABLIVERY · COMMUNITY LEVELS',
    sortNew: 'NEW',
    sortTop: 'TOP',
    sortFavorites: 'FAVORITES',
    publishCurrentBtn: '+ PUBLISH',
    refreshA11y: 'Refresh community levels',
    loadingText: 'LOADING COMMUNITY LEVELS...',
    retryBtn: '↻ RETRY',
    emptyListTitle: 'NO COMMUNITY LEVELS YET',
    emptyListSubtitle:
      'Publish the first level to the catalog from your library',
    emptyFavoritesTitle: 'NO FAVORITE LEVELS YET',
    emptyFavoritesSubtitle:
      'Like a community level after completing it and it will appear here',
    cardMeta: ({
      width,
      height,
      tilesCount,
      repeatersCount,
      maxCable,
      formattedDate,
    }) =>
      `${width}×${height} · ${tilesCount} tiles` +
      (repeatersCount > 0 ? ` · ${repeatersCount} nodes` : '') +
      (maxCable !== null ? ` · ≤${maxCable}m` : '') +
      ` · ${formattedDate}`,
    completedBadge: '✓ COMPLETED',
    corruptedBadge: 'CORRUPTED',
    corruptedCardMeta: 'Level data is corrupted and cannot be played',
    likesStat: (count) => `LIKES: ${count}`,
    completionsStat: (count) => `CLEARS: ${count}`,
    savedLocalTitle: (label) => `Level ${label}`,
  },

  shareModal: {
    title: 'CABLIVERY · SHARE & PUBLISH',
    communitySectionLabel: 'PUBLISH TO COMMUNITY',
    communitySectionHint:
      'Your map will appear in the public community catalog for all players',
    autoNumberNote:
      'For simpler moderation, published levels receive a sequential catalog number in the database (#1, #2...) instead of a custom title.',
    croppedGridInfo: (cols, rows, tilesCount) =>
      `ACTUAL BOARD SIZE: ${cols}×${rows} (${tilesCount} TILES)`,
    mustBeatBeforePublishWarning:
      'Beat this level in PLAY mode after your latest changes before publishing it to Community.',
    publishBtn: 'PUBLISH TO COMMUNITY',
    publishingBtn: 'PUBLISHING...',
    publishedSuccess: 'Level published to community catalog',
    publishedSuccessWithNumber: (levelNumber) =>
      `Level published to community catalog as #${levelNumber}`,
    openCommunityAfterPublishBtn: 'OPEN COMMUNITY →',
    retryPublishBtn: '↻ RETRY',
    localCodeSectionLabel: 'LOCAL LEVEL CODE (CABLIVERY:...)',
    localCodeSectionHint:
      'Send the compact text code directly via messenger or notes',
    systemShareBtn: 'SHARE CODE',
    closeBtn: 'CLOSE',
  },

  levelSettingsModal: {
    title: 'CABLIVERY · LEVEL SETTINGS',
    gridWidthLabel: 'GRID WIDTH',
    gridHeightLabel: 'GRID HEIGHT',
    allowCropOccupiedLabel: 'Allow cropping occupied cells',
    exitChannelLabel: 'BIND EXIT TO BUTTON:',
    exitChannelHint:
      'When selected, the exit server unlocks only while that button is pressed',
    channelNone: 'None (unbound)',
    channelItem: (ch) =>
      ch === 'A'
        ? 'Yellow Button A'
        : ch === 'B'
          ? 'Blue Button B'
          : 'Purple Button C',
    hardcoreLabel: 'HARDCORE BUDGET',
    hardcoreHint: 'Strictly limits available cable spool length in play',
    toggleOff: 'OFF',
    toggleOn: 'ON',
    maxCableLabel: 'MAX CABLE LENGTH:',
    noLimitPlaceholder: 'No limit',
    meterUnit: 'M',
    unlimitedUndosLabel: 'UNLIMITED UNDOS',
    unlimitedUndosHint:
      'When off, limits how many times Undo can be used per round',
    maxUndosLabel: 'AVAILABLE UNDOS PER ROUND:',
    undoUnit: '×',
    doneBtn: 'DONE',
  },

  importModal: {
    title: 'CABLIVERY · IMPORT',
    promptLabel: 'Paste level code (CABLIVERY:... format):',
    cancelBtn: 'CANCEL',
    submitBtn: 'IMPORT',
  },

  messages: {
    levelNotReadyFallback: 'Level is not ready to play yet',
    validation: {
      NO_TILES: 'Place at least one floor tile',
      NO_PLAYER_START: 'Set a cable installer start position',
      NO_EXIT: 'Set an exit server tile',
      INVALID_MAX_UNDOS: 'Set a valid undo limit (0..999)',
    },
    decodeErrors: {
      EMPTY_CODE: 'Enter a level code (CABLIVERY:... format)',
      EMPTY_BASE64: 'Level code is empty — check the pasted string',
      INVALID_BASE64: 'Invalid characters in CABLIVERY:... level code',
      INVALID_UTF8: 'Level code is truncated or corrupted',
      INVALID_JSON: 'Could not parse level payload. Check CABLIVERY:... code',
      INVALID_FORMAT: 'Invalid level data structure',
      UNSUPPORTED_VERSION: 'Unsupported Cablivery level code version',
    },
    decodeErrorFallback: 'Failed to read level code',
    portalGunNeedsFreeTile:
      'Tunnel Gun can only be placed on an empty floor tile',
    hackRemoteNeedsFreeTile:
      'Hack remote can only be placed on an empty floor tile',
    invisibilityNeedsFreeTile:
      'Invisibility bonus can only be placed on an empty floor tile',
    entityClearedAt: (x, y) => `Cleared entity at (${x}, ${y})`,
    shareOpenFailed: 'Could not open system Share sheet',
    importedAndSaved: (title) => `Imported and saved: ${title}`,
    openedInEditorForSetup: 'Level opened in editor to finish setup',
    createdNewLevel: (title, size) => `Created ${title} (${size}×${size})`,
    communityErrors: {
      NOT_CONFIGURED:
        'Community cloud catalog is not configured in this build.',
      TIMEOUT_OR_PAUSED:
        'Server timed out or the free-tier project is paused after inactivity. Wait a few seconds and tap Retry.',
      NETWORK_ERROR:
        'Could not connect to the community server. Check your internet connection and try again.',
      LEVEL_NOT_FOUND:
        'The linked community level could not be found or was removed.',
      INVALID_TITLE: 'Enter a level title (1 to 80 characters).',
      INVALID_LEVEL:
        'Level must have a valid grid (2×2..20×20), floor tiles, a cable installer start, and an exit server.',
      CORRUPTED_LEVEL:
        'This cloud level is corrupted or has invalid structure and cannot be opened.',
      ALREADY_VOTED: 'Vote from this device has already been recorded.',
      SERVER_ERROR:
        'Community server request failed. Please try again.',
    },
    communityCopySaved: (title) => `Saved to My Library: ${title}`,
    autosavedToLibrary: 'Changes saved to library',
  },

  onboarding: {
    carouselTitle: 'HOW TO PLAY',
    swipeTitle: 'FIRST STEP · SWIPE',
    swipeCaption: 'Swipe in any direction to move and lay cable.',
    exitServerTitle: 'EXIT SERVER · PLUG IN',
    exitServerCaption: 'Swipe toward the unlocked server with the spool to connect the cable.',
    cameraTitle: 'CAMERA · ZOOM & PAN',
    cameraCaption: 'Use two fingers to zoom and pan around the board.',
    spoolTitle: 'SPOOL · TAP BOARD',
    spoolCaption: 'Tap the board to drop or pick up the spool. Walk freely without cable.',
    crateTitle: 'CRATE · PUSH & PULL',
    crateCaption: 'Tap blinking black arrows to push a crate forward or pull it back (without the spool).',
    portalGunTitle: 'TUNNEL GUN',
    portalGunCaption: 'Select a portal, place a pair on the map, and step through.',
    ninjaTitle: 'INVISIBILITY · NINJA',
    ninjaCaption: 'Tap the square button twice (outline → ninja mask) to slip past a monster over 2 turns without cutting the cable.',
    portalMiniOrange: 'ORANGE',
    portalMiniBlue: 'BLUE',
    prevSlideA11y: 'Previous tip',
    nextSlideA11y: 'Next tip',
    nextBtn: 'NEXT',
    gotItBtn: 'GOT IT',
  },

  levelStatsModal: {
    title: 'CABLIVERY · STATS',
    gridLabel: 'BOARD GRID',
    turnLabel: 'TURN',
    cableLabel: 'CABLE',
    spoolLabel: 'SPOOL',
    spoolInHand: 'IN HAND',
    spoolDropped: (x, y) => `ON BOARD (${x}, ${y})`,
    spoolDroppedFallback: 'ON BOARD',
    repeatersLabel: 'REPEATER SOCKETS',
    exitChannelLabel: 'EXIT SERVER',
    undosLabel: 'UNDOS',
    unlimitedValue: '∞ UNLIMITED',
    gearLabel: 'EQUIPMENT',
    gearPortalGun: 'TUNNEL GUN',
    gearHackRemote: 'HACK REMOTE 1×',
    gearNinjaReady: 'NINJA READY',
    gearNinjaActive: (turns) => `NINJA (${turns}T)`,
    closeBtn: 'CLOSE',
  },
};

export const TRANSLATIONS: Readonly<Record<AppLanguage, Translations>> = {
  ru: RU_TRANSLATIONS,
  en: EN_TRANSLATIONS,
};

