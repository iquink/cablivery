import { MutableRefObject, useCallback, useMemo, useState } from 'react';
import { Share } from 'react-native';
import {
  CommunityErrorCode,
  CommunityLevel,
  LevelData,
  LevelDecodeErrorCode,
  StoredLevel,
  StudioMode,
} from '../types/game';
import {
  LevelDecodeError,
  cloneLevelData,
  decodeLevel,
  normalizeLevelWithExpansionMargin,
} from '../core';
import { getAllLevels, saveLevel } from '../storage/levelStorage';
import {
  buildCommunityLevelDeepLink,
  formatCommunityLevelLabel,
  publishCommunityLevel,
} from '../services/communityService';
import { resolveCommunityErrorCode } from './useCommunityCatalog';
import { Translations } from '../i18n';

export interface LatestDraftSnapshot {
  readonly id: string;
  readonly title: string;
  readonly data: LevelData;
}

export interface UseStudioImportShareParams {
  readonly initialStarter: LevelData;
  readonly dirtyRef: MutableRefObject<boolean>;
  readonly latestDraftRef: MutableRefObject<LatestDraftSnapshot>;
  readonly isCurrentLevelVerified: boolean;
  readonly flushPendingSave: () => Promise<void>;
  readonly closeAllModals: () => void;
  readonly openLevelsHub: () => void;
  readonly onUpdateStoredLevels: (levels: StoredLevel[]) => void;
  readonly onActivateLoadedLevel: (
    item: StoredLevel,
    preferredMode: StudioMode,
    fallbackBanner?: string,
  ) => void;
  readonly prependPublishedLevel: (level: CommunityLevel) => void;
  readonly showTemporaryBanner: (msg: string, durationMs?: number) => void;
  readonly t: Translations;
}

/**
 * Подсистема шаринга кодов `CABLIVERY:...`, публикации уровней в каталог сообщества,
 * системного шеринга ссылок `cablivery://community/<id>` и локального импорта кодов.
 */
export function useStudioImportShare({
  initialStarter,
  dirtyRef,
  latestDraftRef,
  isCurrentLevelVerified,
  flushPendingSave,
  closeAllModals,
  openLevelsHub,
  onUpdateStoredLevels,
  onActivateLoadedLevel,
  prependPublishedLevel,
  showTemporaryBanner,
  t,
}: UseStudioImportShareParams) {
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importCodeText, setImportCodeText] = useState('');
  const [importErrorCode, setImportErrorCode] = useState<
    LevelDecodeErrorCode | 'UNKNOWN' | null
  >(null);

  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareOpenedFromLevelsHub, setShareOpenedFromLevelsHub] =
    useState(false);
  const [shareTargetLevel, setShareTargetLevel] =
    useState<LevelData>(initialStarter);
  const [shareTargetTitle, setShareTargetTitle] =
    useState<string>('Cablivery #1');
  const [shareTargetVerified, setShareTargetVerified] = useState(false);
  const [isPublishingCommunity, setIsPublishingCommunity] = useState(false);
  const [publishErrorCode, setPublishErrorCode] =
    useState<CommunityErrorCode | null>(null);
  const [publishSuccess, setPublishSuccess] = useState(false);
  const [publishedLevelNumber, setPublishedLevelNumber] = useState<
    number | null
  >(null);

  const closeImportShareModals = useCallback(() => {
    setImportModalOpen(false);
    setShareModalOpen(false);
  }, []);

  const handleShareLevel = useCallback(
    async (fromLevelsHub = false) => {
      closeAllModals();
      const hadPendingEdits = dirtyRef.current;
      await flushPendingSave();

      const snapshot = latestDraftRef.current;
      setShareTargetLevel(cloneLevelData(snapshot.data));
      setShareTargetTitle(snapshot.title);
      setShareTargetVerified(!hadPendingEdits && isCurrentLevelVerified);
      setPublishErrorCode(null);
      setPublishSuccess(false);
      setPublishedLevelNumber(null);
      setShareOpenedFromLevelsHub(fromLevelsHub);
      setShareModalOpen(true);
    },
    [
      closeAllModals,
      dirtyRef,
      flushPendingSave,
      latestDraftRef,
      isCurrentLevelVerified,
    ],
  );

  const handlePublishStoredLevel = useCallback(
    async (item: StoredLevel) => {
      // Синхронно закрываем хаб уровней до ожидания сохранения, чтобы список не мелькал перед окном публикации
      closeAllModals();
      const hadPendingEdits = dirtyRef.current;
      await flushPendingSave();
      const isCurrentDraft = item.id === latestDraftRef.current.id;
      const sourceData = isCurrentDraft
        ? latestDraftRef.current.data
        : item.data;
      const sourceTitle = isCurrentDraft
        ? latestDraftRef.current.title
        : item.title;
      const verified = isCurrentDraft
        ? !hadPendingEdits && isCurrentLevelVerified
        : Boolean(item.verifiedForPublish);

      setShareTargetLevel(cloneLevelData(sourceData));
      setShareTargetTitle(sourceTitle);
      setShareTargetVerified(verified);
      setPublishErrorCode(null);
      setPublishSuccess(false);
      setPublishedLevelNumber(null);
      setShareOpenedFromLevelsHub(true);
      setShareModalOpen(true);
    },
    [
      closeAllModals,
      dirtyRef,
      flushPendingSave,
      latestDraftRef,
      isCurrentLevelVerified,
    ],
  );

  const handleCloseShareModal = useCallback(() => {
    setShareModalOpen(false);
    setShareOpenedFromLevelsHub(false);
  }, []);

  const handleBackFromShareToLevelsHub = useCallback(() => {
    closeAllModals();
    if (shareOpenedFromLevelsHub) {
      openLevelsHub();
    }
  }, [closeAllModals, openLevelsHub, shareOpenedFromLevelsHub]);

  const handleSystemShareCode = useCallback(
    async (code: string, cleanTitle: string) => {
      try {
        await Share.share({
          title: `Cablivery — ${cleanTitle}`,
          message: code,
        });
      } catch {
        showTemporaryBanner(t.messages.shareOpenFailed);
      }
    },
    [showTemporaryBanner, t],
  );

  const handleShareCommunityLevelLink = useCallback(
    async (item: CommunityLevel) => {
      const deepLink = buildCommunityLevelDeepLink(item.id);
      const label = formatCommunityLevelLabel(item);
      try {
        await Share.share({
          title: `Cablivery — ${label}`,
          message: deepLink,
        });
      } catch {
        showTemporaryBanner(t.messages.shareOpenFailed);
      }
    },
    [showTemporaryBanner, t],
  );

  const handlePublishToCommunity = useCallback(async () => {
    if (!shareTargetVerified) {
      return;
    }
    setIsPublishingCommunity(true);
    setPublishErrorCode(null);
    try {
      const published = await publishCommunityLevel({
        level: shareTargetLevel,
      });
      prependPublishedLevel(published);
      setPublishedLevelNumber(published.levelNumber);
      setPublishSuccess(true);
    } catch (err) {
      setPublishErrorCode(resolveCommunityErrorCode(err));
    } finally {
      setIsPublishingCommunity(false);
    }
  }, [shareTargetLevel, shareTargetVerified, prependPublishedLevel]);

  const handleOpenImportModal = useCallback(() => {
    closeAllModals();
    setImportErrorCode(null);
    setImportModalOpen(true);
  }, [closeAllModals]);

  const handleChangeImportCodeText = useCallback(
    (txt: string) => {
      setImportCodeText(txt);
      if (importErrorCode) setImportErrorCode(null);
    },
    [importErrorCode],
  );

  const importError = useMemo<string | null>(() => {
    if (!importErrorCode) return null;
    if (importErrorCode === 'UNKNOWN') {
      return t.messages.decodeErrorFallback;
    }
    return t.messages.decodeErrors[importErrorCode];
  }, [importErrorCode, t]);

  const handleConfirmImport = useCallback(async () => {
    setImportErrorCode(null);
    try {
      await flushPendingSave();
      const decoded = decodeLevel(importCodeText);
      const workspaceData = normalizeLevelWithExpansionMargin(decoded.data);
      const saved = await saveLevel({
        title: decoded.title,
        defaultTitleBuilder: t.levelsModal.defaultLevelTitle,
        data: workspaceData,
      });
      const updatedList = await getAllLevels();
      onUpdateStoredLevels(updatedList);

      onActivateLoadedLevel(saved, 'PLAY');
      setImportCodeText('');
      setImportModalOpen(false);
      showTemporaryBanner(t.messages.importedAndSaved(saved.title));
    } catch (err) {
      if (err instanceof LevelDecodeError) {
        setImportErrorCode(err.code);
      } else {
        setImportErrorCode('UNKNOWN');
      }
    }
  }, [
    importCodeText,
    flushPendingSave,
    onUpdateStoredLevels,
    onActivateLoadedLevel,
    showTemporaryBanner,
    t,
  ]);

  return {
    importModalOpen,
    setImportModalOpen,
    importCodeText,
    importError,
    shareModalOpen,
    shareOpenedFromLevelsHub,
    setShareOpenedFromLevelsHub,
    shareTargetLevel,
    shareTargetTitle,
    shareTargetVerified,
    isPublishingCommunity,
    publishErrorCode,
    publishSuccess,
    publishedLevelNumber,
    closeImportShareModals,
    handleShareLevel,
    handlePublishStoredLevel,
    handleCloseShareModal,
    handleBackFromShareToLevelsHub,
    handleSystemShareCode,
    handleShareCommunityLevelLink,
    handlePublishToCommunity,
    handleOpenImportModal,
    handleChangeImportCodeText,
    handleConfirmImport,
  };
}
