import {
  AppLanguage,
  CommunityErrorCode,
  EditorTool,
  LevelDecodeErrorCode,
  LevelValidationReasonCode,
  PortalColor,
  SignalChannel,
  ThemeMode,
} from '../types/game';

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
    readonly saving: string;
    readonly autosaved: string;
    readonly undoWithCount: (count: number) => string;
    readonly levelParamsBtn: string;
    readonly saveCommunityShort: string;
    readonly campaignStagesShort: string;
    readonly reportBrokenShort: (reported: boolean) => string;
  };

  readonly tools: Readonly<Record<EditorTool, ToolTranslation>>;

  readonly playDeck: {
    readonly victoryTag: string;
    readonly defeatTag: string;
    readonly victorySummary: (cableLength: number, turnCount: number) => string;
    readonly defeatCableCut: string;
    readonly defeatMonsterCaught: string;
    readonly undoBtn: string;
    readonly restartBtn: string;
    readonly nextLevelBtn: string;
    readonly campaignStagesBtn: string;
    readonly editBtn: string;
    readonly saveBtn: string;
    readonly likeBtn: (count: number, liked: boolean) => string;
    readonly reportBrokenBtn: (reported: boolean) => string;
    readonly dropSpool: string;
    readonly dropSpoolNeedStand: string;
    readonly pickUpSpool: string;
    readonly pickUpSpoolAtStand: (x: number, y: number) => string;
    readonly orangePortalTitle: string;
    readonly bluePortalTitle: string;
    readonly portalSelectedStatus: string;
    readonly portalPlacedStatus: (x: number, y: number) => string;
    readonly portalNotPlacedStatus: string;
  };

  readonly playHints: {
    readonly aimWithTargets: (color: PortalColor, count: number) => string;
    readonly aimNoTargets: string;
    readonly portalGunPicked: string;
    readonly exitLockedRepeaters: (connected: number, total: number) => string;
    readonly exitLockedChannel: (channel: SignalChannel) => string;
    readonly exitWithoutSpool: string;
    readonly cableLimitReached: string;
    readonly defaultControls: string;
  };

  readonly startScreen: {
    readonly tagline: string;
    readonly campaignTitle: string;
    readonly campaignSubtitle: string;
    readonly campaignProgressBadge: (
      completed: number,
      total: number,
    ) => string;
    readonly campaignStartBtn: string;
    readonly campaignContinueBtn: string;
    readonly campaignStagesBtn: string;
    readonly communityTitle: string;
    readonly communitySubtitle: string;
    readonly communityClearedBadge: (count: number) => string;
    readonly workshopTitle: string;
    readonly workshopSubtitle: string;
    readonly workshopCountBadge: (count: number) => string;
    readonly achievementsBtn: string;
    readonly settingsBtn: string;
    readonly privacyLink: string;
    readonly termsLink: string;
  };

  readonly campaignModal: {
    readonly title: (completed: number, total: number) => string;
    readonly emptyTitle: string;
    readonly emptySubtitle: string;
    readonly currentBadge: string;
    readonly completedBadge: string;
    readonly stageMeta: (
      cols: number,
      rows: number,
      tilesCount: number,
      maxCable: number | null,
    ) => string;
    readonly playStageBtn: string;
  };

  readonly achievementsModal: {
    readonly title: string;
    readonly soonBadge: string;
    readonly soonDescription: string;
    readonly statCampaign: string;
    readonly statCommunity: string;
    readonly statLikes: string;
    readonly statWorkshop: string;
    readonly upcomingSectionTitle: string;
    readonly lockedTag: string;
    readonly items: readonly {
      readonly id: string;
      readonly title: string;
      readonly description: string;
    }[];
    readonly closeBtn: string;
  };

  readonly legalModal: {
    readonly privacyTitle: string;
    readonly termsTitle: string;
    readonly placeholderNotice: string;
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

  readonly communityPreviewModal: {
    readonly title: string;
    readonly playBtn: string;
    readonly shareLinkBtn: string;
    readonly closeBtn: string;
  };

  readonly deepLinkModal: {
    readonly title: string;
    readonly loadingText: string;
    readonly retryBtn: string;
    readonly closeBtn: string;
  };

  readonly appMenu: {
    readonly title: string;
    readonly homeTitle: string;
    readonly homeSubtitle: string;
    readonly communityTitle: string;
    readonly communitySubtitle: string;
    readonly settingsTitle: string;
    readonly settingsSubtitle: string;
    readonly settingsBadge: (lang: AppLanguage, theme: ThemeMode) => string;
    readonly levelsTitle: (count: number) => string;
    readonly levelsSubtitle: string;
    readonly importTitle: string;
    readonly importSubtitle: string;
    readonly shareTitle: string;
    readonly shareSubtitle: string;
    readonly levelParamsTitle: string;
    readonly levelParamsSubtitle: string;
    readonly closeBtn: string;
  };

  readonly appSettings: {
    readonly title: string;
    readonly backToMenu: string;
    readonly languageLabel: string;
    readonly languageHint: string;
    readonly langRussian: string;
    readonly langEnglish: string;
    readonly themeLabel: string;
    readonly themeHint: string;
    readonly themeLight: string;
    readonly themeDark: string;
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
    readonly cardMeta: (params: {
      readonly width: number;
      readonly height: number;
      readonly tilesCount: number;
      readonly repeatersCount: number;
      readonly maxCable: number | null;
      readonly formattedDate: string;
    }) => string;
    readonly playAction: string;
    readonly editAction: string;
    readonly publishAction: string;
    readonly renameAction: string;
    readonly duplicateAction: string;
    readonly deleteAction: string;
    readonly openCommunityBtn: string;
    readonly defaultLevelTitle: (index: number) => string;
    readonly copyTitle: (originalTitle: string) => string;
  };

  readonly communityModal: {
    readonly title: string;
    readonly sortNew: string;
    readonly sortTop: string;
    readonly hideProblematicFilter: string;
    readonly publishCurrentBtn: string;
    readonly loadingText: string;
    readonly retryBtn: string;
    readonly emptyListTitle: string;
    readonly emptyListSubtitle: string;
    readonly cardMeta: (params: {
      readonly width: number;
      readonly height: number;
      readonly tilesCount: number;
      readonly repeatersCount: number;
      readonly maxCable: number | null;
      readonly formattedDate: string;
    }) => string;
    readonly completedBadge: string;
    readonly likesStat: (count: number) => string;
    readonly brokenBadge: (count: number) => string;
    readonly previewBtn: string;
    readonly playBtn: string;
  };

  readonly confirmBrokenModal: {
    readonly title: string;
    readonly question: (levelTitle: string) => string;
    readonly hint: string;
    readonly cancelBtn: string;
    readonly confirmBtn: string;
    readonly submittingBtn: string;
    readonly retryBtn: string;
  };

  readonly shareModal: {
    readonly title: string;
    readonly communitySectionLabel: string;
    readonly communitySectionHint: string;
    readonly croppedGridInfo: (
      cols: number,
      rows: number,
      tilesCount: number,
    ) => string;
    readonly levelTitleLabel: (len: number, max: number) => string;
    readonly levelTitlePlaceholder: string;
    readonly publishBtn: string;
    readonly publishingBtn: string;
    readonly publishedSuccess: string;
    readonly openCommunityAfterPublishBtn: string;
    readonly retryPublishBtn: string;
    readonly localCodeSectionLabel: string;
    readonly localCodeSectionHint: string;
    readonly systemShareBtn: string;
    readonly closeBtn: string;
  };

  readonly levelSettingsModal: {
    readonly title: string;
    readonly gridWidthLabel: (cols: number) => string;
    readonly gridHeightLabel: (rows: number) => string;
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
    readonly entityClearedAt: (x: number, y: number) => string;
    readonly shareOpenFailed: string;
    readonly importedAndSaved: (title: string) => string;
    readonly openedInEditorForSetup: string;
    readonly createdNewLevel: (title: string, size: number) => string;
    readonly communityErrors: Readonly<Record<CommunityErrorCode, string>>;
    readonly communityLevelLoaded: (title: string) => string;
    readonly communityCopySaved: (title: string) => string;
    readonly autosavedToLibrary: string;
    readonly thankYouForReport: string;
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
    levels: 'Уровни',
    import: 'Импорт',
    share: 'Экспорт',
    turn: (count) => `ХОД ${count}`,
    cableMeter: (length, maxLength) =>
      `КАБЕЛЬ: ${length}${maxLength !== null ? ` / ${maxLength}` : ''} М`,
    nodesMeter: (connected, total) => `УЗЛЫ: ${connected}/${total}`,
    exitStatus: (channel, isOpen) =>
      `ВЫХОД [${channel}]: ${isOpen ? 'ОТКРЫТ' : 'ЗАКР.'}`,
    editNodes: (count) => `УЗЛЫ: ${count}`,
    editStands: (count) => `СТОЙКИ: ${count}`,
    editButtons: (count) => `КНОПКИ: ${count}`,
    editExitChannel: (channel) => `ВЫХОД:${channel}`,
    editPortalGun: 'ТУНН. ПУШКА',
    editBudget: (meters) => `СМЕТА ${meters} М`,
    saving: 'СОХРАНЕНИЕ...',
    autosaved: 'АВТОСОХР.',
    undoWithCount: (count) => `↶ ОТМЕНА (${count})`,
    levelParamsBtn: 'ПАРАМ.',
    saveCommunityShort: 'СОХР.',
    campaignStagesShort: 'ЭТАПЫ',
    reportBrokenShort: (reported) =>
      reported ? 'НЕПРОХ. ✓' : 'НЕПРОХОДИМО',
  },

  tools: {
    TILE: {
      label: 'Плитка',
      hint: 'ТАП: ПЛИТКА ПОЛА · 2 ПАЛЬЦА: ЗУМ И ПАНОРАМА',
    },
    EDGE: {
      label: 'Мостик',
      hint: 'ТАП МЕЖДУ ПЛИТКАМИ: ПУСТО → МОСТИК → БАРЬЕР A → B → C → ПУСТО',
    },
    PLAYER: {
      label: 'Старт',
      hint: 'ТАП ПО ПЛИТКЕ: УСТАНОВИТЬ СТАРТ ИГРОКА (ЩИТОК)',
    },
    EXIT: {
      label: 'Выход',
      hint: 'ТАП ПО ПЛИТКЕ: УСТАНОВИТЬ ТЕРМИНАЛ ВЫХОДА',
    },
    REPEATER: {
      label: 'Репитер',
      hint: 'ТАП ПО СВОБОДНОЙ ПЛИТКЕ: ПОСТАВИТЬ / УБРАТЬ УЗЕЛ-РЕПИТЕР',
    },
    SPOOL_STAND: {
      label: 'Стойка',
      hint: 'ТАП ПО ПЛИТКЕ: ПОСТАВИТЬ / УБРАТЬ МОНТАЖНУЮ СТОЙКУ КАТУШКИ',
    },
    BUTTON: {
      label: 'Кнопка',
      hint: 'ТАП ПО ПЛИТКЕ: КНОПКА КАНАЛА A → B → C → УДАЛИТЬ',
    },
    PORTAL_GUN: {
      label: 'Тунн. пушка',
      hint: 'ТАП ПО СВОБОДНОЙ ПЛИТКЕ: ПОСТАВИТЬ / ПЕРЕНЕСТИ / УБРАТЬ ТУННЕЛЬНУЮ ПУШКУ',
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
      label: 'Монстр',
      hint: 'ТАП: ПОСТАВИТЬ / ПОВЕРНУТЬ НА 90° · УДЕРЖАНИЕ: УБРАТЬ',
    },
  },

  playDeck: {
    victoryTag: 'ПОБЕДА',
    defeatTag: 'ПОРАЖЕНИЕ',
    victorySummary: (cableLength, turnCount) =>
      `Линия подключена (${cableLength} м · ${formatRussianTurns(turnCount)})`,
    defeatCableCut: 'КАБЕЛЬ ПОВРЕЖДЁН',
    defeatMonsterCaught: 'Монстр перехватил игрока',
    undoBtn: '↶ ОТМЕНА',
    restartBtn: '↻ ЗАНОВО',
    nextLevelBtn: 'СЛЕДУЮЩИЙ УРОВЕНЬ →',
    campaignStagesBtn: 'ЭТАПЫ',
    editBtn: 'РЕДАКТОР',
    saveBtn: 'СОХРАНИТЬ',
    likeBtn: (count, liked) =>
      liked ? `ЛАЙК (${count}) ✓` : `ЛАЙК (${count})`,
    reportBrokenBtn: (reported) =>
      reported ? 'НЕПРОХОДИМО ✓' : 'НЕПРОХОДИМО',
    dropSpool: 'ПОЛОЖИТЬ КАТУШКУ',
    dropSpoolNeedStand: 'ПОЛОЖИТЬ КАТУШКУ · НУЖНА СТОЙКА',
    pickUpSpool: 'ВЗЯТЬ КАТУШКУ',
    pickUpSpoolAtStand: (x, y) => `ВЗЯТЬ КАТУШКУ · НА СТОЙКЕ (${x}, ${y})`,
    orangePortalTitle: 'ОРАНЖЕВЫЙ ПОРТАЛ',
    bluePortalTitle: 'СИНИЙ ПОРТАЛ',
    portalSelectedStatus: '● ВЫБРАН ДЛЯ ВЫСТРЕЛА',
    portalPlacedStatus: (x, y) => `УСТАНОВЛЕН (${x}, ${y})`,
    portalNotPlacedStatus: 'НЕ УСТАНОВЛЕН',
  },

  playHints: {
    aimWithTargets: (color, count) =>
      `ВЫСТРЕЛ (${color === 'ORANGE' ? 'ОРАНЖЕВЫЙ' : 'СИНИЙ'}): ТАП ПО ПУНКТИРНОЙ ПЛИТКЕ (${count})`,
    aimNoTargets: 'НЕТ СВОБОДНЫХ ЧИСТЫХ ПЛИТОК НА ЛИНИИ ПРЯМОЙ ВИДИМОСТИ',
    portalGunPicked: 'ТУННЕЛЬНАЯ ПУШКА ПОЛУЧЕНА',
    exitLockedRepeaters: (connected, total) =>
      `ПОДКЛЮЧИТЕ ВСЕ УЗЛЫ (${connected}/${total})`,
    exitLockedChannel: (channel) =>
      `УДЕРЖИВАЙТЕ КАНАЛ ${channel} АКТИВНЫМ ДЛЯ ОТКРЫТИЯ ВЫХОДА`,
    exitWithoutSpool: 'ВЕРНИТЕСЬ ЗА КАТУШКОЙ И ДОТЯНИТЕ КАБЕЛЬ ДО ВЫХОДА',
    cableLimitReached:
      'ЛИМИТ БУХТЫ ИСЧЕРПАН — ОСТАВЬТЕ КАТУШКУ НА СТОЙКЕ ИЛИ ОТМЕНИТЕ ХОД',
    defaultControls:
      '1 ПАЛЕЦ: ХОД · 2 ПАЛЬЦА: ЗУМ / ОБЗОР · ДОВЕДИТЕ КАБЕЛЬ ДО ВЫХОДА',
  },

  startScreen: {
    tagline: 'ИЗОМЕТРИЧЕСКАЯ ПРОКЛАДКА КАБЕЛЯ И СТУДИЯ УРОВНЕЙ',
    campaignTitle: 'КАМПАНИЯ',
    campaignSubtitle:
      'Последовательные этапы от базового контура до туннелей и строгой сметы',
    campaignProgressBadge: (completed, total) => `ЭТАПЫ: ${completed}/${total}`,
    campaignStartBtn: 'НАЧАТЬ КАМПАНИЮ',
    campaignContinueBtn: 'ПРОДОЛЖИТЬ',
    campaignStagesBtn: 'ЭТАПЫ',
    communityTitle: 'КОМЬЮНИТИ',
    communitySubtitle:
      'Онлайн-каталог уровней игроков, предпросмотр карт и обмен ссылками',
    communityClearedBadge: (count) => `ПРОЙДЕНО: ${count}`,
    workshopTitle: 'РЕДАКТОР УРОВНЕЙ',
    workshopSubtitle:
      'Конструктор карт, мои уровни, коды CABLIVERY:... и публикация',
    workshopCountBadge: (count) => `КАРТ: ${count}`,
    achievementsBtn: 'ДОСТИЖЕНИЯ',
    settingsBtn: 'НАСТРОЙКИ',
    privacyLink: 'Политика конфиденциальности',
    termsLink: 'Условия использования и публикации',
  },

  campaignModal: {
    title: (completed, total) =>
      `CABLIVERY · КАМПАНИЯ (${completed}/${total})`,
    emptyTitle: 'ЭТАПЫ КАМПАНИИ ГОТОВЯТСЯ',
    emptySubtitle:
      'Новые задания появятся в ближайшем обновлении. Пока можно играть в комьюнити или собрать свою карту в редакторе.',
    currentBadge: 'ТЕКУЩИЙ',
    completedBadge: '✓ ПРОЙДЕНО',
    stageMeta: (cols, rows, tilesCount, maxCable) =>
      `${cols}×${rows} · ${tilesCount} пл.` +
      (maxCable !== null ? ` · смета ≤${maxCable} м` : ''),
    playStageBtn: 'ИГРАТЬ',
  },

  achievementsModal: {
    title: 'CABLIVERY · ДОСТИЖЕНИЯ',
    soonBadge: 'В РАЗРАБОТКЕ · СКОРО',
    soonDescription:
      'Полная система испытаний появится в следующих обновлениях. Ваша локальная статистика уже сохраняется на устройстве:',
    statCampaign: 'Пройдено этапов кампании',
    statCommunity: 'Пройдено карт комьюнити',
    statLikes: 'Отмечено лайками уровней',
    statWorkshop: 'Уровней в локальной мастерской',
    upcomingSectionTitle: 'БУДУЩИЕ ИСПЫТАНИЯ',
    lockedTag: 'СКОРО',
    items: [
      {
        id: 'ach-first-line',
        title: 'Первый монтаж',
        description: 'Завершите начальную серию уровней кампании',
      },
      {
        id: 'ach-tunnel-gun',
        title: 'Инженер туннелей',
        description: 'Проложите кабель под фальшполом с помощью туннельной пушки',
      },
      {
        id: 'ach-strict-budget',
        title: 'Точный расчёт',
        description: 'Пройдите уровень в режиме сметы без единого лишнего метра',
      },
      {
        id: 'ach-architect',
        title: 'Архитектор сети',
        description: 'Соберите и опубликуйте собственный уровень в комьюнити',
      },
    ],
    closeBtn: 'ЗАКРЫТЬ',
  },

  legalModal: {
    privacyTitle: 'CABLIVERY · КОНФИДЕНЦИАЛЬНОСТЬ',
    termsTitle: 'CABLIVERY · УСЛОВИЯ И ПУБЛИКАЦИЯ',
    placeholderNotice:
      'Предварительный шаблон документа — готов к подмене на финальный юридический текст или внешнюю ссылку перед публикацией.',
    privacySections: [
      {
        heading: '1. ЛОКАЛЬНЫЕ ДАННЫЕ УСТРОЙСТВА',
        body: 'Созданные уровни, прогресс прохождения кампании, выбранный язык интерфейса, тема оформления и отметки пройденных карт хранятся локально в памяти вашего устройства.',
      },
      {
        heading: '2. ОБЛАЧНЫЙ КАТАЛОГ КОМЬЮНИТИ',
        body: 'При публикации уровня в комьюнити на сервер передаются только структура игрового поля и указанное вами название карты без привязки к персональному аккаунту.',
      },
      {
        heading: '3. ОБНОВЛЕНИЕ ДОКУМЕНТА И КОНТАКТЫ',
        body: 'Актуальная версия политики конфиденциальности и контактный адрес разработчика будут размещены здесь к моменту релиза.',
      },
    ],
    termsSections: [
      {
        heading: '1. ОБЩИЕ ПРАВИЛА ИСПОЛЬЗОВАНИЯ',
        body: 'Приложение Cablivery предоставляется для личного некоммерческого использования, прохождения головоломок и создания пользовательских карт.',
      },
      {
        heading: '2. ПРАВИЛА ПУБЛИКАЦИИ УРОВНЕЙ',
        body: 'Публикуя карту в каталог комьюнити, вы подтверждаете, что её название не содержит оскорбительных, незаконных или нарушающих чужие права материалов.',
      },
      {
        heading: '3. МОДЕРАЦИЯ КАТАЛОГА',
        body: 'Уровни с некорректным названием или большим числом подтверждённых жалоб о непроходимости могут быть понижены в рейтинге или удалены из публичного каталога.',
      },
    ],
    closeBtn: 'ПОНЯТНО',
  },

  communityPreviewModal: {
    title: 'CABLIVERY · ПРЕДПРОСМОТР',
    playBtn: 'ИГРАТЬ',
    shareLinkBtn: 'ПОДЕЛИТЬСЯ ССЫЛКОЙ',
    closeBtn: 'НАЗАД К СПИСКУ',
  },

  deepLinkModal: {
    title: 'CABLIVERY · ЗАГРУЗКА УРОВНЯ',
    loadingText: 'ЗАГРУЗКА УРОВНЯ КОМЬЮНИТИ ПО ССЫЛКЕ...',
    retryBtn: '↻ ПОВТОРИТЬ',
    closeBtn: 'ЗАКРЫТЬ',
  },

  appMenu: {
    title: 'CABLIVERY · МЕНЮ',
    homeTitle: '← ГЛАВНЫЙ ЭКРАН',
    homeSubtitle: 'Кампания, комьюнити, редактор и достижения',
    communityTitle: 'КОМЬЮНИТИ',
    communitySubtitle: 'Каталог уровней игроков, рейтинг и публикация',
    settingsTitle: 'НАСТРОЙКИ',
    settingsSubtitle: 'Язык интерфейса и тема оболочки',
    settingsBadge: (_lang, theme) =>
      `РУС · ${theme === 'dark' ? 'ТЁМНАЯ' : 'СВЕТЛАЯ'}`,
    levelsTitle: (count) => `МОИ УРОВНИ (${count})`,
    levelsSubtitle: 'Коллекция, создание и выбор уровней',
    importTitle: 'ИМПОРТ УРОВНЯ',
    importSubtitle: 'Загрузить уровень из кода CABLIVERY:...',
    shareTitle: 'ЭКСПОРТ И ПУБЛИКАЦИЯ',
    shareSubtitle: 'Отправить код уровня или опубликовать в комьюнити',
    levelParamsTitle: 'ПАРАМЕТРЫ УРОВНЯ',
    levelParamsSubtitle: 'Размер сетки, канал выхода и лимит бухты',
    closeBtn: 'ЗАКРЫТЬ',
  },

  appSettings: {
    title: 'CABLIVERY · НАСТРОЙКИ',
    backToMenu: '← МЕНЮ',
    languageLabel: 'ЯЗЫК',
    languageHint: 'Мгновенно меняет язык всех панелей, кнопок и подсказок',
    langRussian: 'Русский',
    langEnglish: 'English',
    themeLabel: 'ТЕМА ИНТЕРФЕЙСА',
    themeHint:
      'Переключает оформление оболочки и окон. Игровое поле всегда остаётся светлым',
    themeLight: 'Светлая',
    themeDark: 'Тёмная',
    doneBtn: 'ГОТОВО',
  },

  levelsModal: {
    title: (count) => `CABLIVERY · МОИ УРОВНИ (${count})`,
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
    openCommunityBtn: 'КОМЬЮНИТИ →',
    defaultLevelTitle: (index) => `Уровень #${index}`,
    copyTitle: (originalTitle) => `${originalTitle} (копия)`,
  },

  communityModal: {
    title: 'CABLIVERY · КОМЬЮНИТИ',
    sortNew: 'НОВЫЕ',
    sortTop: 'ТОП',
    hideProblematicFilter: 'СКРЫТЬ ПРОБЛЕМНЫЕ',
    publishCurrentBtn: '+ ОПУБЛИКОВАТЬ',
    loadingText: 'ЗАГРУЗКА УРОВНЕЙ КОМЬЮНИТИ...',
    retryBtn: '↻ ПОВТОРИТЬ',
    emptyListTitle: 'УРОВНЕЙ ПОКА НЕТ',
    emptyListSubtitle:
      'Опубликуйте первый уровень в каталог или отключите фильтр проблемных карт',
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
    likesStat: (count) => `ЛАЙКИ: ${count}`,
    brokenBadge: (count) => `ЖАЛОБЫ: ${count}`,
    previewBtn: 'ОБЗОР',
    playBtn: 'ИГРАТЬ',
  },

  confirmBrokenModal: {
    title: 'CABLIVERY · НЕПРОХОДИМЫЙ УРОВЕНЬ',
    question: (levelTitle) =>
      `Вы действительно хотите пометить уровень «${levelTitle}» как непроходимый?`,
    hint: 'Отметка поможет опустить некорректную карту в рейтинге комьюнити.',
    cancelBtn: 'ОТМЕНА',
    confirmBtn: 'ПОДТВЕРДИТЬ',
    submittingBtn: 'ОТПРАВКА...',
    retryBtn: '↻ ПОВТОРИТЬ',
  },

  shareModal: {
    title: 'CABLIVERY · ЭКСПОРТ И ПУБЛИКАЦИЯ',
    communitySectionLabel: 'ОПУБЛИКОВАТЬ В КОМЬЮНИТИ',
    communitySectionHint:
      'Уровень появится в общем каталоге карт для всех игроков',
    croppedGridInfo: (cols, rows, tilesCount) =>
      `РЕАЛЬНЫЙ РАЗМЕР ПОЛЯ: ${cols}×${rows} (${tilesCount} ПЛ.)`,
    levelTitleLabel: (len, max) => `НАЗВАНИЕ УРОВНЯ (${len}/${max}):`,
    levelTitlePlaceholder: 'Введите название уровня',
    publishBtn: 'ОПУБЛИКОВАТЬ В КОМЬЮНИТИ',
    publishingBtn: 'ПУБЛИКАЦИЯ...',
    publishedSuccess: 'Уровень опубликован в каталоге комьюнити',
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
    gridWidthLabel: (cols) => `ШИРИНА СЕТКИ: ${cols}`,
    gridHeightLabel: (rows) => `ВЫСОТА СЕТКИ: ${rows}`,
    exitChannelLabel: 'ПРИВЯЗКА ВЫХОДА К КАНАЛУ:',
    exitChannelHint:
      'Если выбран канал, терминал выхода откроется только при активном канале кнопки',
    channelNone: 'НЕТ',
    channelItem: (ch) => `КАНАЛ ${ch}`,
    hardcoreLabel: 'РЕЖИМ СМЕТЫ',
    hardcoreHint: 'Ограничивает доступный метраж бухты оптоволокна в игре',
    toggleOff: 'ВЫКЛ',
    toggleOn: 'ВКЛ',
    maxCableLabel: 'ЛИМИТ МЕТРОВ БУХТЫ:',
    noLimitPlaceholder: 'Без лимита',
    meterUnit: 'М',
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
      NO_PLAYER_START: 'Установите стартовую позицию игрока',
      NO_EXIT: 'Установите терминал выхода на поле',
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
        'Уровень должен содержать плитку пола, старт игрока и терминал выхода.',
      ALREADY_VOTED: 'Голос с этого устройства уже учтён.',
      SERVER_ERROR:
        'Не удалось выполнить запрос к серверу комьюнити. Попробуйте повторить.',
    },
    communityLevelLoaded: (title) => `Комьюнити: ${title}`,
    communityCopySaved: (title) => `Сохранено в «Мои уровни»: ${title}`,
    autosavedToLibrary: 'Изменения сохранены в библиотеку',
    thankYouForReport: 'Отметка «Непроходимо» отправлена',
  },
};

const EN_TRANSLATIONS: Translations = {
  header: {
    brandMenuA11y: 'Open Cablivery menu',
    modeEdit: 'EDIT',
    modePlay: 'PLAY',
    levels: 'Levels',
    import: 'Import',
    share: 'Share',
    turn: (count) => `TURN ${count}`,
    cableMeter: (length, maxLength) =>
      `CABLE: ${length}${maxLength !== null ? ` / ${maxLength}` : ''} M`,
    nodesMeter: (connected, total) => `NODES: ${connected}/${total}`,
    exitStatus: (channel, isOpen) =>
      `EXIT [${channel}]: ${isOpen ? 'OPEN' : 'LOCKED'}`,
    editNodes: (count) => `NODES: ${count}`,
    editStands: (count) => `STANDS: ${count}`,
    editButtons: (count) => `BUTTONS: ${count}`,
    editExitChannel: (channel) => `EXIT:${channel}`,
    editPortalGun: 'TUNNEL GUN',
    editBudget: (meters) => `BUDGET ${meters} M`,
    saving: 'SAVING...',
    autosaved: 'AUTOSAVED',
    undoWithCount: (count) => `↶ UNDO (${count})`,
    levelParamsBtn: 'SETUP',
    saveCommunityShort: 'SAVE',
    campaignStagesShort: 'STAGES',
    reportBrokenShort: (reported) => (reported ? 'REPORTED ✓' : 'UNBEATABLE'),
  },

  tools: {
    TILE: {
      label: 'Tile',
      hint: 'TAP: FLOOR TILE · 2 FINGERS: ZOOM & PAN',
    },
    EDGE: {
      label: 'Bridge',
      hint: 'TAP BETWEEN TILES: NONE → BRIDGE → BARRIER A → B → C → NONE',
    },
    PLAYER: {
      label: 'Player',
      hint: 'TAP TILE: SET PLAYER START (JUNCTION BOX)',
    },
    EXIT: {
      label: 'Exit',
      hint: 'TAP TILE: SET EXIT TERMINAL',
    },
    REPEATER: {
      label: 'Repeater',
      hint: 'TAP FREE TILE: PLACE / REMOVE REPEATER NODE',
    },
    SPOOL_STAND: {
      label: 'Stand',
      hint: 'TAP TILE: PLACE / REMOVE SPOOL MOUNTING STAND',
    },
    BUTTON: {
      label: 'Button',
      hint: 'TAP TILE: CHANNEL PLATE A → B → C → REMOVE',
    },
    PORTAL_GUN: {
      label: 'Tunnel Gun',
      hint: 'TAP FREE TILE: PLACE / MOVE / REMOVE TUNNEL GUN',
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
      label: 'Monster',
      hint: 'TAP: PLACE / ROTATE 90° · LONG PRESS: REMOVE',
    },
  },

  playDeck: {
    victoryTag: 'VICTORY',
    defeatTag: 'DEFEAT',
    victorySummary: (cableLength, turnCount) =>
      `Line connected (${cableLength} m · ${turnCount === 1 ? '1 turn' : `${turnCount} turns`})`,
    defeatCableCut: 'CABLE SEVERED',
    defeatMonsterCaught: 'Monster intercepted the player',
    undoBtn: '↶ UNDO',
    restartBtn: '↻ RESTART',
    nextLevelBtn: 'NEXT LEVEL →',
    campaignStagesBtn: 'STAGES',
    editBtn: 'EDIT',
    saveBtn: 'SAVE',
    likeBtn: (count, liked) => (liked ? `LIKED (${count})` : `LIKE (${count})`),
    reportBrokenBtn: (reported) => (reported ? 'REPORTED ✓' : 'UNBEATABLE'),
    dropSpool: 'DROP SPOOL',
    dropSpoolNeedStand: 'DROP SPOOL · STAND REQUIRED',
    pickUpSpool: 'PICK UP SPOOL',
    pickUpSpoolAtStand: (x, y) => `PICK UP SPOOL · AT STAND (${x}, ${y})`,
    orangePortalTitle: 'ORANGE PORTAL',
    bluePortalTitle: 'BLUE PORTAL',
    portalSelectedStatus: '● SELECTED TO FIRE',
    portalPlacedStatus: (x, y) => `PLACED (${x}, ${y})`,
    portalNotPlacedStatus: 'NOT PLACED',
  },

  playHints: {
    aimWithTargets: (color, count) =>
      `FIRE (${color === 'ORANGE' ? 'ORANGE' : 'BLUE'}): TAP HIGHLIGHTED TILE (${count})`,
    aimNoTargets: 'NO CLEAR TILES IN LINE OF SIGHT',
    portalGunPicked: 'TUNNEL GUN ACQUIRED',
    exitLockedRepeaters: (connected, total) =>
      `CONNECT ALL REPEATER NODES (${connected}/${total})`,
    exitLockedChannel: (channel) =>
      `KEEP CHANNEL ${channel} ACTIVE TO UNLOCK EXIT`,
    exitWithoutSpool: 'RETRIEVE THE SPOOL AND BRING THE CABLE TO EXIT',
    cableLimitReached:
      'CABLE LIMIT REACHED — PLACE SPOOL ON A STAND OR UNDO',
    defaultControls:
      '1 FINGER: MOVE · 2 FINGERS: ZOOM / PAN · ROUTE CABLE TO EXIT',
  },

  startScreen: {
    tagline: 'ISOMETRIC CABLE-ROUTING PUZZLE & LEVEL STUDIO',
    campaignTitle: 'CAMPAIGN',
    campaignSubtitle:
      'Progressive stages from basic circuits to tunnels and strict budgets',
    campaignProgressBadge: (completed, total) =>
      `STAGES: ${completed}/${total}`,
    campaignStartBtn: 'START CAMPAIGN',
    campaignContinueBtn: 'CONTINUE',
    campaignStagesBtn: 'STAGES',
    communityTitle: 'COMMUNITY',
    communitySubtitle:
      'Online player levels catalog, map preview, and link sharing',
    communityClearedBadge: (count) => `CLEARED: ${count}`,
    workshopTitle: 'LEVEL EDITOR',
    workshopSubtitle:
      'Map builder, local library, CABLIVERY:... codes, and publishing',
    workshopCountBadge: (count) => `MAPS: ${count}`,
    achievementsBtn: 'ACHIEVEMENTS',
    settingsBtn: 'SETTINGS',
    privacyLink: 'Privacy Policy',
    termsLink: 'Terms of Use & Publishing',
  },

  campaignModal: {
    title: (completed, total) =>
      `CABLIVERY · CAMPAIGN (${completed}/${total})`,
    emptyTitle: 'CAMPAIGN STAGES COMING SOON',
    emptySubtitle:
      'New campaign stages will arrive in an upcoming update. Explore Community levels or build a map in the Level Editor.',
    currentBadge: 'CURRENT',
    completedBadge: '✓ COMPLETED',
    stageMeta: (cols, rows, tilesCount, maxCable) =>
      `${cols}×${rows} · ${tilesCount} tiles` +
      (maxCable !== null ? ` · budget ≤${maxCable} m` : ''),
    playStageBtn: 'PLAY',
  },

  achievementsModal: {
    title: 'CABLIVERY · ACHIEVEMENTS',
    soonBadge: 'COMING SOON',
    soonDescription:
      'Challenges and unlockable badges will arrive in future updates. Your local progress is already tracked on this device:',
    statCampaign: 'Campaign stages completed',
    statCommunity: 'Community levels completed',
    statLikes: 'Community levels liked',
    statWorkshop: 'Levels in local workshop',
    upcomingSectionTitle: 'UPCOMING CHALLENGES',
    lockedTag: 'SOON',
    items: [
      {
        id: 'ach-first-line',
        title: 'First Installation',
        description: 'Complete the opening series of Campaign stages',
      },
      {
        id: 'ach-tunnel-gun',
        title: 'Tunnel Engineer',
        description: 'Route fiber beneath the subfloor using the Tunnel Gun',
      },
      {
        id: 'ach-strict-budget',
        title: 'Zero Waste',
        description: 'Beat a Hardcore Budget level without a single spare meter',
      },
      {
        id: 'ach-architect',
        title: 'Network Architect',
        description: 'Design and publish your own puzzle to Community',
      },
    ],
    closeBtn: 'CLOSE',
  },

  legalModal: {
    privacyTitle: 'CABLIVERY · PRIVACY POLICY',
    termsTitle: 'CABLIVERY · TERMS & PUBLISHING',
    placeholderNotice:
      'Draft legal document template — ready to be replaced with final legal copy or external URL before release.',
    privacySections: [
      {
        heading: '1. LOCAL DEVICE STORAGE',
        body: 'Your custom levels, Campaign progress, selected UI language, theme preference, and completed map records are stored locally on your device.',
      },
      {
        heading: '2. COMMUNITY CATALOG DATA',
        body: 'When you publish a level to Community, only the puzzle geometry and the level title you enter are transmitted to the server without personal account credentials.',
      },
      {
        heading: '3. UPDATES & CONTACT',
        body: 'The finalized Privacy Policy URL and developer contact address will be published here prior to release.',
      },
    ],
    termsSections: [
      {
        heading: '1. GENERAL USE',
        body: 'Cablivery is provided for personal puzzle gameplay and user-generated level creation.',
      },
      {
        heading: '2. LEVEL PUBLISHING RULES',
        body: 'By publishing a level to the public Community catalog, you confirm that the level title contains no offensive, unlawful, or infringing content.',
      },
      {
        heading: '3. CATALOG MODERATION',
        body: 'Levels with inappropriate titles or repeated unbeatable reports may be demoted in rankings or removed from the public catalog.',
      },
    ],
    closeBtn: 'CLOSE',
  },

  communityPreviewModal: {
    title: 'CABLIVERY · LEVEL PREVIEW',
    playBtn: 'PLAY',
    shareLinkBtn: 'SHARE LINK',
    closeBtn: 'BACK TO LIST',
  },

  deepLinkModal: {
    title: 'CABLIVERY · LOADING LEVEL',
    loadingText: 'FETCHING COMMUNITY LEVEL FROM LINK...',
    retryBtn: '↻ RETRY',
    closeBtn: 'CLOSE',
  },

  appMenu: {
    title: 'CABLIVERY · MENU',
    homeTitle: '← START SCREEN',
    homeSubtitle: 'Campaign, community, level editor, and achievements',
    communityTitle: 'COMMUNITY',
    communitySubtitle: 'Player levels catalog, ratings, and publishing',
    settingsTitle: 'SETTINGS',
    settingsSubtitle: 'Interface language and shell UI theme',
    settingsBadge: (_lang, theme) =>
      `EN · ${theme === 'dark' ? 'DARK' : 'LIGHT'}`,
    levelsTitle: (count) => `MY LEVELS (${count})`,
    levelsSubtitle: 'Browse, create, and manage saved levels',
    importTitle: 'IMPORT LEVEL',
    importSubtitle: 'Load a level from a CABLIVERY:... code',
    shareTitle: 'SHARE & PUBLISH',
    shareSubtitle: 'Export level code or publish to community',
    levelParamsTitle: 'LEVEL SETTINGS',
    levelParamsSubtitle: 'Grid dimensions, exit channel, and cable budget',
    closeBtn: 'CLOSE',
  },

  appSettings: {
    title: 'CABLIVERY · SETTINGS',
    backToMenu: '← MENU',
    languageLabel: 'LANGUAGE',
    languageHint: 'Instantly updates all panels, buttons, and hints',
    langRussian: 'Русский',
    langEnglish: 'English',
    themeLabel: 'UI THEME',
    themeHint:
      'Switches shell and modal appearance. The game board always stays light',
    themeLight: 'Light',
    themeDark: 'Dark',
    doneBtn: 'DONE',
  },

  levelsModal: {
    title: (count) => `CABLIVERY · MY LEVELS (${count})`,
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
    openCommunityBtn: 'COMMUNITY →',
    defaultLevelTitle: (index) => `Level #${index}`,
    copyTitle: (originalTitle) => `${originalTitle} (Copy)`,
  },

  communityModal: {
    title: 'CABLIVERY · COMMUNITY',
    sortNew: 'NEW',
    sortTop: 'TOP',
    hideProblematicFilter: 'HIDE BROKEN',
    publishCurrentBtn: '+ PUBLISH',
    loadingText: 'LOADING COMMUNITY LEVELS...',
    retryBtn: '↻ RETRY',
    emptyListTitle: 'NO COMMUNITY LEVELS YET',
    emptyListSubtitle:
      'Publish the first level to the catalog or disable the broken levels filter',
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
    likesStat: (count) => `LIKES: ${count}`,
    brokenBadge: (count) => `BROKEN: ${count}`,
    previewBtn: 'PREVIEW',
    playBtn: 'PLAY',
  },

  confirmBrokenModal: {
    title: 'CABLIVERY · REPORT UNBEATABLE',
    question: (levelTitle) =>
      `Are you sure you want to mark "${levelTitle}" as unbeatable?`,
    hint: 'Reports help lower broken maps in community rankings.',
    cancelBtn: 'CANCEL',
    confirmBtn: 'REPORT',
    submittingBtn: 'SENDING...',
    retryBtn: '↻ RETRY',
  },

  shareModal: {
    title: 'CABLIVERY · SHARE & PUBLISH',
    communitySectionLabel: 'PUBLISH TO COMMUNITY',
    communitySectionHint:
      'Your map will appear in the public community catalog for all players',
    croppedGridInfo: (cols, rows, tilesCount) =>
      `ACTUAL BOARD SIZE: ${cols}×${rows} (${tilesCount} TILES)`,
    levelTitleLabel: (len, max) => `LEVEL TITLE (${len}/${max}):`,
    levelTitlePlaceholder: 'Enter level title',
    publishBtn: 'PUBLISH TO COMMUNITY',
    publishingBtn: 'PUBLISHING...',
    publishedSuccess: 'Level published to community catalog',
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
    gridWidthLabel: (cols) => `GRID WIDTH: ${cols}`,
    gridHeightLabel: (rows) => `GRID HEIGHT: ${rows}`,
    exitChannelLabel: 'EXIT TERMINAL CHANNEL:',
    exitChannelHint:
      'When selected, the exit terminal unlocks only while that button channel is active',
    channelNone: 'NONE',
    channelItem: (ch) => `CHANNEL ${ch}`,
    hardcoreLabel: 'HARDCORE BUDGET',
    hardcoreHint: 'Strictly limits available fiber-optic cable length in play',
    toggleOff: 'OFF',
    toggleOn: 'ON',
    maxCableLabel: 'MAX CABLE LENGTH:',
    noLimitPlaceholder: 'No limit',
    meterUnit: 'M',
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
      NO_PLAYER_START: 'Set a player start position',
      NO_EXIT: 'Set an exit terminal tile',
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
        'Level must contain floor tiles, a player start, and an exit terminal.',
      ALREADY_VOTED: 'Vote from this device has already been recorded.',
      SERVER_ERROR:
        'Community server request failed. Please try again.',
    },
    communityLevelLoaded: (title) => `Community: ${title}`,
    communityCopySaved: (title) => `Saved to My Levels: ${title}`,
    autosavedToLibrary: 'Changes saved to library',
    thankYouForReport: 'Unbeatable level report submitted',
  },
};

export const TRANSLATIONS: Readonly<Record<AppLanguage, Translations>> = {
  ru: RU_TRANSLATIONS,
  en: EN_TRANSLATIONS,
};

