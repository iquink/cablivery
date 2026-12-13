import {
  Dispatch,
  SetStateAction,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Linking } from 'react-native';
import {
  CommunityErrorCode,
  CommunityLevel,
  CommunitySortMode,
  GameStatus,
  StudioMode,
} from '../types/game';
import {
  CommunityServiceError,
  classifySupabaseError,
} from '../services/supabaseClient';
import {
  CommunityVoteState,
  assignCommunitySerialNumbers,
  computeCommunityScore,
  fetchCommunityLevelById,
  fetchCommunityLevels,
  getCommunityVoteState,
  likeCommunityLevel,
  markCommunityLevelCompleted,
  parseCommunityLevelDeepLink,
  reportCommunityLevelBroken,
  sortAndFilterCommunityLevels,
} from '../services/communityService';
import { Translations } from '../i18n';

export interface ActiveCommunityMeta {
  readonly id: string;
  readonly rpcId: string | number;
  readonly likesCount: number;
  readonly brokenReportsCount: number;
}

/**
 * Приводит любую сетевую/клиентскую ошибку комьюнити к доменному коду `CommunityErrorCode`,
 * чтобы UI всегда показывал локализованное сообщение без утечки технических деталей Supabase.
 */
export function resolveCommunityErrorCode(err: unknown): CommunityErrorCode {
  return err instanceof CommunityServiceError
    ? err.code
    : classifySupabaseError(err).code;
}

export interface UseCommunityCatalogParams {
  readonly mode: StudioMode;
  readonly gameStatus: GameStatus;
  readonly activeCommunityMeta: ActiveCommunityMeta | null;
  readonly setActiveCommunityMeta: Dispatch<
    SetStateAction<ActiveCommunityMeta | null>
  >;
  readonly isCommunityUnsaved: boolean;
  readonly onPlayCommunityLevel: (item: CommunityLevel) => Promise<void>;
  readonly showTemporaryBanner: (msg: string, durationMs?: number) => void;
  readonly t: Translations;
}

/**
 * Подсистема облачного каталога комьюнити, локальных голосований и входящих deep-link ссылок
 * `cablivery://community/<id>`.
 *
 * Зачем вынесена из `useGameStudio`:
 * - изолирует сетевой цикл (каталог, сортировки, фильтр Избранного, защита от гонок запросов
 *   через монотонные счётчики `communityFetchSeqRef` / `deepLinkFetchSeqRef`);
 * - централизует синхронизацию локальных отметок (`liked` / `broken` / `completed`) и
 *   обновление счётчиков активной карты без повторного запроса всего списка.
 */
export function useCommunityCatalog({
  mode,
  gameStatus,
  activeCommunityMeta,
  setActiveCommunityMeta,
  isCommunityUnsaved,
  onPlayCommunityLevel,
  showTemporaryBanner,
  t,
}: UseCommunityCatalogParams) {
  const [rawCommunityLevels, setRawCommunityLevels] = useState<
    CommunityLevel[]
  >([]);
  const [communitySortMode, setCommunitySortMode] =
    useState<CommunitySortMode>('NEW');
  const [hideProblematicLevels, setHideProblematicLevels] = useState(false);
  const [isCommunityLoading, setIsCommunityLoading] = useState(false);
  const [communityErrorCode, setCommunityErrorCode] =
    useState<CommunityErrorCode | null>(null);

  const [likedCommunityIds, setLikedCommunityIds] = useState<
    ReadonlySet<string>
  >(() => new Set());
  const [reportedBrokenCommunityIds, setReportedBrokenCommunityIds] = useState<
    ReadonlySet<string>
  >(() => new Set());
  const [completedCommunityIds, setCompletedCommunityIds] = useState<
    ReadonlySet<string>
  >(() => new Set());
  const [isVotingCommunity, setIsVotingCommunity] = useState(false);

  // Загрузка уровня по входящему deep-link cablivery://community/<id>
  const [deepLinkTargetId, setDeepLinkTargetId] = useState<string | null>(null);
  const [isDeepLinkLoading, setIsDeepLinkLoading] = useState(false);
  const [deepLinkErrorCode, setDeepLinkErrorCode] =
    useState<CommunityErrorCode | null>(null);

  // Диалог подтверждения жалобы «Непроходимо» в игровой сессии
  const [confirmBrokenModalOpen, setConfirmBrokenModalOpen] = useState(false);
  const [confirmBrokenErrorCode, setConfirmBrokenErrorCode] =
    useState<CommunityErrorCode | null>(null);
  const [isReportingBroken, setIsReportingBroken] = useState(false);

  // Монотонные идентификаторы запросов отсекают устаревшие ответы при быстром переключении вкладок/ссылок
  const communityFetchSeqRef = useRef(0);
  const deepLinkFetchSeqRef = useRef(0);

  const hydrateVoteState = useCallback((voteState: CommunityVoteState) => {
    setLikedCommunityIds(voteState.likedLevelIds);
    setReportedBrokenCommunityIds(voteState.reportedBrokenLevelIds);
    setCompletedCommunityIds(voteState.completedLevelIds);
  }, []);

  const prependPublishedLevel = useCallback((published: CommunityLevel) => {
    setRawCommunityLevels((prev) =>
      assignCommunitySerialNumbers([
        published,
        ...prev.filter((item) => item.id !== published.id),
      ]),
    );
  }, []);

  // Автоматическая фиксация статуса «Пройдено» для карт комьюнити при достижении VICTORY
  useEffect(() => {
    if (mode !== 'PLAY' || gameStatus !== 'VICTORY' || !activeCommunityMeta) {
      return;
    }
    const completedId = activeCommunityMeta.id;
    if (completedCommunityIds.has(completedId)) {
      return;
    }
    setCompletedCommunityIds((prev) => {
      const next = new Set(prev);
      next.add(completedId);
      return next;
    });
    void markCommunityLevelCompleted(completedId);
  }, [mode, gameStatus, activeCommunityMeta, completedCommunityIds]);

  const loadCommunityCatalog = useCallback(
    async (sortOverride?: CommunitySortMode) => {
      const activeSort = sortOverride ?? communitySortMode;
      const reqSeq = communityFetchSeqRef.current + 1;
      communityFetchSeqRef.current = reqSeq;

      setIsCommunityLoading(true);
      setCommunityErrorCode(null);

      try {
        const voteState = await getCommunityVoteState();
        // Передаём `includeIds` с лайкнутыми уровнями, чтобы вкладка «Избранное» находила их даже за пределами свежих 200
        const items = await fetchCommunityLevels({
          sortMode: activeSort === 'FAVORITES' ? 'NEW' : activeSort,
          hideProblematic: false,
          limit: 200,
          includeIds: Array.from(voteState.likedLevelIds),
        });

        if (communityFetchSeqRef.current !== reqSeq) return;
        setRawCommunityLevels(items);
        hydrateVoteState(voteState);
      } catch (err) {
        if (communityFetchSeqRef.current !== reqSeq) return;
        setCommunityErrorCode(resolveCommunityErrorCode(err));
      } finally {
        if (communityFetchSeqRef.current === reqSeq) {
          setIsCommunityLoading(false);
        }
      }
    },
    [communitySortMode, hydrateVoteState],
  );

  const handleChangeCommunitySortMode = useCallback(
    (nextMode: CommunitySortMode) => {
      if (nextMode === communitySortMode) return;
      setCommunitySortMode(nextMode);
      // Если каталог уже загружен, переключение на «Избранное» фильтрует локально без лишнего сетевого запроса
      if (nextMode === 'FAVORITES' && rawCommunityLevels.length > 0) {
        return;
      }
      void loadCommunityCatalog(nextMode);
    },
    [communitySortMode, rawCommunityLevels.length, loadCommunityCatalog],
  );

  const handleToggleHideProblematic = useCallback(() => {
    setHideProblematicLevels((prev) => !prev);
  }, []);

  const displayedCommunityLevels = useMemo(
    () =>
      sortAndFilterCommunityLevels(
        rawCommunityLevels,
        communitySortMode,
        hideProblematicLevels,
        reportedBrokenCommunityIds,
        likedCommunityIds,
      ),
    [
      rawCommunityLevels,
      communitySortMode,
      hideProblematicLevels,
      reportedBrokenCommunityIds,
      likedCommunityIds,
    ],
  );

  const loadAndOpenDeepLinkedCommunityLevel = useCallback(
    async (targetId: string) => {
      const reqSeq = deepLinkFetchSeqRef.current + 1;
      deepLinkFetchSeqRef.current = reqSeq;

      setDeepLinkTargetId(targetId);
      setIsDeepLinkLoading(true);
      setDeepLinkErrorCode(null);

      try {
        const [fetchedLevel, voteState] = await Promise.all([
          fetchCommunityLevelById(targetId),
          getCommunityVoteState(),
        ]);

        if (deepLinkFetchSeqRef.current !== reqSeq) return;
        hydrateVoteState(voteState);
        setDeepLinkTargetId(null);
        setIsDeepLinkLoading(false);
        await onPlayCommunityLevel(fetchedLevel);
      } catch (err) {
        if (deepLinkFetchSeqRef.current !== reqSeq) return;
        setDeepLinkErrorCode(resolveCommunityErrorCode(err));
        setIsDeepLinkLoading(false);
      }
    },
    [hydrateVoteState, onPlayCommunityLevel],
  );

  const handleRetryDeepLink = useCallback(() => {
    if (!deepLinkTargetId) return;
    void loadAndOpenDeepLinkedCommunityLevel(deepLinkTargetId);
  }, [deepLinkTargetId, loadAndOpenDeepLinkedCommunityLevel]);

  const handleCloseDeepLinkModal = useCallback(() => {
    deepLinkFetchSeqRef.current += 1;
    setDeepLinkTargetId(null);
    setIsDeepLinkLoading(false);
    setDeepLinkErrorCode(null);
  }, []);

  // Подписка на холодный старт и фоновые переходы по cablivery://community/<id>
  useEffect(() => {
    let active = true;

    Linking.getInitialURL()
      .then((initialUrl) => {
        if (!active || !initialUrl) return;
        const parsedId = parseCommunityLevelDeepLink(initialUrl);
        if (parsedId) {
          void loadAndOpenDeepLinkedCommunityLevel(parsedId);
        }
      })
      .catch(() => undefined);

    const subscription = Linking.addEventListener('url', ({ url }) => {
      const parsedId = parseCommunityLevelDeepLink(url);
      if (parsedId) {
        void loadAndOpenDeepLinkedCommunityLevel(parsedId);
      }
    });

    return () => {
      active = false;
      subscription.remove();
    };
  }, [loadAndOpenDeepLinkedCommunityLevel]);

  const handleLikeActiveCommunityLevel = useCallback(async () => {
    if (
      !activeCommunityMeta ||
      likedCommunityIds.has(activeCommunityMeta.id) ||
      isVotingCommunity
    ) {
      return;
    }

    const target = activeCommunityMeta;
    setIsVotingCommunity(true);
    try {
      const result = await likeCommunityLevel({
        id: target.id,
        rpcId: target.rpcId,
      });
      setLikedCommunityIds((prev) => {
        const next = new Set(prev);
        next.add(target.id);
        return next;
      });

      if (!result.alreadyLiked) {
        setActiveCommunityMeta((prev) =>
          prev && prev.id === target.id
            ? { ...prev, likesCount: prev.likesCount + 1 }
            : prev,
        );
        setRawCommunityLevels((prev) =>
          prev.map((lvl) => {
            if (lvl.id !== target.id) return lvl;
            const nextLikes = lvl.likesCount + 1;
            return {
              ...lvl,
              likesCount: nextLikes,
              score: computeCommunityScore(nextLikes, lvl.brokenReportsCount),
            };
          }),
        );
      }
    } catch (err) {
      const code = resolveCommunityErrorCode(err);
      showTemporaryBanner(t.messages.communityErrors[code]);
    } finally {
      setIsVotingCommunity(false);
    }
  }, [
    activeCommunityMeta,
    likedCommunityIds,
    isVotingCommunity,
    setActiveCommunityMeta,
    showTemporaryBanner,
    t,
  ]);

  const handleRequestReportBroken = useCallback(() => {
    // Сохранённая локальная копия карты сообщества уже принадлежит локальной мастерской
    // и может быть изменена пользователем, поэтому репорт «Непроходимо» для неё запрещён.
    if (
      !activeCommunityMeta ||
      !isCommunityUnsaved ||
      reportedBrokenCommunityIds.has(activeCommunityMeta.id)
    ) {
      return;
    }
    setConfirmBrokenErrorCode(null);
    setConfirmBrokenModalOpen(true);
  }, [activeCommunityMeta, isCommunityUnsaved, reportedBrokenCommunityIds]);

  const handleConfirmReportBroken = useCallback(async () => {
    if (!activeCommunityMeta || !isCommunityUnsaved || isReportingBroken) {
      return;
    }
    if (reportedBrokenCommunityIds.has(activeCommunityMeta.id)) {
      setConfirmBrokenModalOpen(false);
      return;
    }

    const target = activeCommunityMeta;
    setIsReportingBroken(true);
    setConfirmBrokenErrorCode(null);

    try {
      const result = await reportCommunityLevelBroken({
        id: target.id,
        rpcId: target.rpcId,
      });
      setReportedBrokenCommunityIds((prev) => {
        const next = new Set(prev);
        next.add(target.id);
        return next;
      });

      if (!result.alreadyReported) {
        setActiveCommunityMeta((prev) =>
          prev && prev.id === target.id
            ? { ...prev, brokenReportsCount: prev.brokenReportsCount + 1 }
            : prev,
        );
        setRawCommunityLevels((prev) =>
          prev.map((lvl) => {
            if (lvl.id !== target.id) return lvl;
            const nextBroken = lvl.brokenReportsCount + 1;
            return {
              ...lvl,
              brokenReportsCount: nextBroken,
              score: computeCommunityScore(lvl.likesCount, nextBroken),
            };
          }),
        );
      }
      setConfirmBrokenModalOpen(false);
      showTemporaryBanner(t.messages.thankYouForReport);
    } catch (err) {
      setConfirmBrokenErrorCode(resolveCommunityErrorCode(err));
    } finally {
      setIsReportingBroken(false);
    }
  }, [
    activeCommunityMeta,
    isCommunityUnsaved,
    isReportingBroken,
    reportedBrokenCommunityIds,
    setActiveCommunityMeta,
    showTemporaryBanner,
    t,
  ]);

  return {
    displayedCommunityLevels,
    communitySortMode,
    hideProblematicLevels,
    isCommunityLoading,
    communityErrorCode,
    likedCommunityIds,
    reportedBrokenCommunityIds,
    completedCommunityIds,
    isVotingCommunity,
    deepLinkModalVisible: deepLinkTargetId !== null,
    isDeepLinkLoading,
    deepLinkErrorCode,
    confirmBrokenModalOpen,
    confirmBrokenErrorCode,
    isReportingBroken,
    setConfirmBrokenModalOpen,
    hydrateVoteState,
    prependPublishedLevel,
    loadCommunityCatalog,
    handleChangeCommunitySortMode,
    handleToggleHideProblematic,
    handleRetryDeepLink,
    handleCloseDeepLinkModal,
    handleLikeActiveCommunityLevel,
    handleRequestReportBroken,
    handleConfirmReportBroken,
  };
}
