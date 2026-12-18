import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  CampaignLevelEntry,
  CommunityErrorCode,
  CommunityLevel,
  CommunitySortMode,
  LevelsHubTab,
  StoredLevel,
  StudioMode,
} from '../../types/game';
import { BORDERS, ShellTheme, SPACING } from '../../theme';
import { getUsedLevelDimensions, isCampaignStageUnlocked } from '../../core';
import { useAppPreferences } from '../../i18n';
import { UiChip } from '../ui';
import {
  formatCommunityLevelLabel,
  validateCloudLevelForOpen,
} from '../../services/communityService';
import { CampaignLevelsSection } from './CampaignLevelsSection';
import {
  CommunityLevelsSection,
  formatCommunityDate,
} from './CommunityLevelsSection';
import { LevelPreviewOverlay } from './LevelPreviewOverlay';
import { ModalShell } from './ModalShell';
import { MyLevelsSection, formatStoredLevelDate } from './MyLevelsSection';

export const ALL_LEVELS_HUB_TABS: readonly LevelsHubTab[] = [
  'CAMPAIGN',
  'MY_LEVELS',
  'COMMUNITY',
];

type PreviewTarget =
  | { readonly kind: 'CAMPAIGN'; readonly stage: CampaignLevelEntry }
  | { readonly kind: 'MY_LEVEL'; readonly levelId: string }
  | { readonly kind: 'COMMUNITY'; readonly level: CommunityLevel };

export interface LevelsHubModalProps {
  readonly visible: boolean;
  readonly activeTab: LevelsHubTab;
  /** Позволяет точечно открывать один раздел (без панели вкладок) или полный хаб из 3 разделов. */
  readonly visibleTabs?: readonly LevelsHubTab[];
  readonly onBack?: () => void;
  readonly onClose: () => void;
  readonly onChangeTab: (tab: LevelsHubTab) => void;

  // Кампания
  readonly campaignStages: readonly CampaignLevelEntry[];
  readonly completedCampaignIds: ReadonlySet<string>;
  readonly currentCampaignStageId: string | null;
  readonly onPlayCampaignStage: (stage: CampaignLevelEntry) => void;

  // Моя библиотека
  readonly storedLevels: readonly StoredLevel[];
  readonly currentLevelId: string;
  readonly newGridSize: number;
  readonly onSelectNewGridSize: (size: number) => void;
  readonly onCreateNewLevel: () => void;
  readonly onCreateStarterDemo: () => void;
  readonly onSelectStoredLevel: (item: StoredLevel, mode: StudioMode) => void;
  readonly onPublishStoredLevel: (item: StoredLevel) => void;
  readonly onRenameStoredLevel: (item: StoredLevel, newTitle: string) => void;
  readonly onDuplicateStoredLevel: (id: string) => void;
  readonly onDeleteStoredLevel: (id: string) => void;

  // Уровни сообщества
  readonly communityLevels: readonly CommunityLevel[];
  readonly communitySortMode: CommunitySortMode;
  readonly isCommunityLoading: boolean;
  readonly communityErrorCode: CommunityErrorCode | null;
  readonly completedCommunityIds: ReadonlySet<string>;
  readonly likedCommunityIds: ReadonlySet<string>;
  readonly onChangeCommunitySortMode: (mode: CommunitySortMode) => void;
  readonly onRefreshCommunity: () => void;
  readonly onOpenPublishCurrent: () => void;
  readonly onPlayCommunityLevel: (item: CommunityLevel) => void;
  readonly onShareCommunityLevelLink: (item: CommunityLevel) => void;
}

/**
 * Единое модальное окно уровней Cablivery на общем каркасе `ModalShell`:
 * объединяет три переиспользуемых раздела («Кампания», «Моя библиотека», «Уровни сообщества»)
 * с фиксированной высотой окна без скачков при переключении вкладок, единым оверлеем предпросмотра
 * для всех трёх разделов (включая действия «Моей библиотеки») и возможностью точечного вызова
 * любого раздела через `visibleTabs`.
 */
export const LevelsHubModal: React.FC<LevelsHubModalProps> = ({
  visible,
  activeTab,
  visibleTabs = ALL_LEVELS_HUB_TABS,
  onBack,
  onClose,
  onChangeTab,
  campaignStages,
  completedCampaignIds,
  currentCampaignStageId,
  onPlayCampaignStage,
  storedLevels,
  currentLevelId,
  newGridSize,
  onSelectNewGridSize,
  onCreateNewLevel,
  onCreateStarterDemo,
  onSelectStoredLevel,
  onPublishStoredLevel,
  onRenameStoredLevel,
  onDuplicateStoredLevel,
  onDeleteStoredLevel,
  communityLevels,
  communitySortMode,
  isCommunityLoading,
  communityErrorCode,
  completedCommunityIds,
  likedCommunityIds,
  onChangeCommunitySortMode,
  onRefreshCommunity,
  onOpenPublishCurrent,
  onPlayCommunityLevel,
  onShareCommunityLevelLink,
}) => {
  const { shellTheme, t } = useAppPreferences();
  const styles = useMemo(() => createStyles(shellTheme), [shellTheme]);
  const [previewTarget, setPreviewTarget] = useState<PreviewTarget | null>(
    null,
  );

  // Сбрасываем предпросмотр при закрытии модалки или переключении раздела
  useEffect(() => {
    if (!visible) {
      setPreviewTarget(null);
    }
  }, [visible]);

  useEffect(() => {
    setPreviewTarget(null);
  }, [activeTab]);

  const effectiveTabs =
    visibleTabs.length > 0 ? visibleTabs : ALL_LEVELS_HUB_TABS;
  const showTabBar = effectiveTabs.length > 1;
  const resolvedTab: LevelsHubTab = effectiveTabs.includes(activeTab)
    ? activeTab
    : effectiveTabs[0];

  const completedCampaignCount = useMemo(
    () =>
      campaignStages.filter((stage) => completedCampaignIds.has(stage.id))
        .length,
    [campaignStages, completedCampaignIds],
  );

  const modalTitle = useMemo(() => {
    if (showTabBar) {
      return t.levelsHub.title;
    }
    switch (resolvedTab) {
      case 'CAMPAIGN':
        return t.campaignModal.title(
          completedCampaignCount,
          campaignStages.length,
        );
      case 'MY_LEVELS':
        return t.levelsModal.title(storedLevels.length);
      case 'COMMUNITY':
        return t.communityModal.title;
    }
  }, [
    showTabBar,
    resolvedTab,
    completedCampaignCount,
    campaignStages.length,
    storedLevels.length,
    t,
  ]);

  const handleFullClose = () => {
    setPreviewTarget(null);
    onClose();
  };

  const handleRequestClose = () => {
    if (previewTarget) {
      setPreviewTarget(null);
      return;
    }
    handleFullClose();
  };

  const tabLabel = (tab: LevelsHubTab): string => {
    switch (tab) {
      case 'CAMPAIGN':
        return t.levelsHub.tabCampaign;
      case 'MY_LEVELS':
        return t.levelsHub.tabMyLevels;
      case 'COMMUNITY':
        return t.levelsHub.tabCommunity;
    }
  };

  const renderPreviewOverlay = () => {
    if (!previewTarget) return null;

    if (previewTarget.kind === 'CAMPAIGN') {
      const stage = previewTarget.stage;
      if (
        !isCampaignStageUnlocked(campaignStages, stage.id, completedCampaignIds)
      ) {
        return null;
      }
      const usedDims = getUsedLevelDimensions(stage.data);
      const isCompleted = completedCampaignIds.has(stage.id);
      const isCurrent = stage.id === currentCampaignStageId;
      const stageTitle = t.campaignModal.stageTitles[stage.id];

      return (
        <LevelPreviewOverlay
          previewKey={`campaign:${stage.id}`}
          level={stage.data}
          levelTitle={stageTitle}
          metaText={t.campaignModal.stageMeta(
            usedDims.cols,
            usedDims.rows,
            stage.data.tiles.length,
            stage.data.hardcoreMode && stage.data.maxCableLength
              ? stage.data.maxCableLength
              : null,
            stage.data.unlimitedUndos ? null : stage.data.maxUndos,
          )}
          badge={
            isCompleted
              ? { label: t.campaignModal.completedBadge, variant: 'completed' }
              : isCurrent
                ? { label: t.campaignModal.currentBadge, variant: 'current' }
                : null
          }
          onBack={() => setPreviewTarget(null)}
          onClose={handleFullClose}
          onPlay={() => {
            setPreviewTarget(null);
            onPlayCampaignStage(stage);
          }}
        />
      );
    }

    if (previewTarget.kind === 'MY_LEVEL') {
      const storedItem = storedLevels.find(
        (lvl) => lvl.id === previewTarget.levelId,
      );
      if (!storedItem) {
        return null;
      }
      const isCurrent = storedItem.id === currentLevelId;
      const usedDims = getUsedLevelDimensions(storedItem.data);

      return (
        <LevelPreviewOverlay
          previewKey={`library:${storedItem.id}`}
          level={storedItem.data}
          levelTitle={storedItem.title}
          metaText={t.levelsModal.cardMeta({
            width: usedDims.cols,
            height: usedDims.rows,
            tilesCount: storedItem.data.tiles.length,
            repeatersCount: storedItem.data.repeaters.length,
            maxCable:
              storedItem.data.hardcoreMode && storedItem.data.maxCableLength
                ? storedItem.data.maxCableLength
                : null,
            formattedDate: formatStoredLevelDate(storedItem.updatedAt),
          })}
          badge={
            isCurrent
              ? { label: t.levelsModal.currentBadge, variant: 'current' }
              : null
          }
          onBack={() => setPreviewTarget(null)}
          onClose={handleFullClose}
          onPlay={() => {
            setPreviewTarget(null);
            onSelectStoredLevel(storedItem, 'PLAY');
          }}
          libraryActions={{
            onEdit: () => {
              setPreviewTarget(null);
              onSelectStoredLevel(storedItem, 'EDIT');
            },
            onSharePublish: () => {
              setPreviewTarget(null);
              onPublishStoredLevel(storedItem);
            },
            onRename: (newTitle) => {
              onRenameStoredLevel(storedItem, newTitle);
            },
            onDuplicate: () => {
              onDuplicateStoredLevel(storedItem.id);
              setPreviewTarget(null);
            },
            onDelete: () => {
              setPreviewTarget(null);
              onDeleteStoredLevel(storedItem.id);
            },
          }}
        />
      );
    }

    const activeCommunity =
      communityLevels.find((lvl) => lvl.id === previewTarget.level.id) ??
      previewTarget.level;
    const isCompleted = completedCommunityIds.has(activeCommunity.id);
    const isLiked = likedCommunityIds.has(activeCommunity.id);
    const displayLabel = formatCommunityLevelLabel(activeCommunity);

    // Повторная безопасная валидация перед рендером превью и запуском облачной карты
    const safeValidation = validateCloudLevelForOpen(activeCommunity);
    if (!safeValidation.ok) {
      return (
        <LevelPreviewOverlay
          previewKey={`community-bad:${activeCommunity.id}`}
          level={null}
          levelTitle={displayLabel}
          metaText={t.communityModal.corruptedCardMeta}
          badge={{
            label: t.communityModal.corruptedBadge,
            variant: 'error',
          }}
          corruptedErrorText={t.levelPreviewModal.corruptedDescription}
          onBack={() => setPreviewTarget(null)}
          onClose={handleFullClose}
        />
      );
    }

    const safeData = safeValidation.data;

    return (
      <LevelPreviewOverlay
        previewKey={`community:${activeCommunity.id}`}
        level={safeData}
        levelTitle={displayLabel}
        metaText={t.communityModal.cardMeta({
          width: safeData.width,
          height: safeData.height,
          tilesCount: safeData.tiles.length,
          repeatersCount: safeData.repeaters.length,
          maxCable:
            safeData.hardcoreMode && safeData.maxCableLength
              ? safeData.maxCableLength
              : null,
          formattedDate: formatCommunityDate(activeCommunity.createdAt),
        })}
        badge={
          isCompleted
            ? { label: t.communityModal.completedBadge, variant: 'completed' }
            : null
        }
        communityStats={{
          likesCount: activeCommunity.likesCount,
          isLiked,
          completionsCount: activeCommunity.completionsCount,
          isCompleted,
        }}
        onBack={() => setPreviewTarget(null)}
        onClose={handleFullClose}
        onPlay={() => {
          setPreviewTarget(null);
          onPlayCommunityLevel({
            ...activeCommunity,
            levelData: safeData,
            isValid: true,
          });
        }}
        onShareLink={() => onShareCommunityLevelLink(activeCommunity)}
      />
    );
  };

  return (
    <ModalShell
      visible={visible}
      animationType="slide"
      title={modalTitle}
      onBack={onBack}
      onClose={handleFullClose}
      onRequestClose={handleRequestClose}
      fixedHeightFraction={0.86}
      maxHeightFraction={0.88}
      primaryCloseAction={{
        label: t.levelsHub.closeBtn,
        onPress: handleFullClose,
      }}
      overlay={renderPreviewOverlay()}
    >
      {showTabBar && (
        <View style={styles.tabBarWrap}>
          <View style={styles.tabSwitch}>
            {effectiveTabs.map((tab) => (
              <UiChip
                key={tab}
                flex
                size="md"
                active={tab === resolvedTab}
                onPress={() => onChangeTab(tab)}
                label={tabLabel(tab)}
                style={styles.tabChip}
              />
            ))}
          </View>
        </View>
      )}

      {resolvedTab === 'CAMPAIGN' && (
        <CampaignLevelsSection
          isActive={visible && resolvedTab === 'CAMPAIGN'}
          stages={campaignStages}
          completedStageIds={completedCampaignIds}
          currentStageId={currentCampaignStageId}
          onSelectPreview={(stage) => {
            if (
              !isCampaignStageUnlocked(
                campaignStages,
                stage.id,
                completedCampaignIds,
              )
            ) {
              return;
            }
            setPreviewTarget({ kind: 'CAMPAIGN', stage });
          }}
        />
      )}

      {resolvedTab === 'MY_LEVELS' && (
        <MyLevelsSection
          levels={storedLevels}
          currentLevelId={currentLevelId}
          newGridSize={newGridSize}
          onSelectNewGridSize={onSelectNewGridSize}
          onCreateNewLevel={onCreateNewLevel}
          onCreateStarterDemo={onCreateStarterDemo}
          onSelectPreview={(item) =>
            setPreviewTarget({ kind: 'MY_LEVEL', levelId: item.id })
          }
        />
      )}

      {resolvedTab === 'COMMUNITY' && (
        <CommunityLevelsSection
          levels={communityLevels}
          sortMode={communitySortMode}
          isLoading={isCommunityLoading}
          errorCode={communityErrorCode}
          completedIds={completedCommunityIds}
          likedIds={likedCommunityIds}
          onChangeSortMode={onChangeCommunitySortMode}
          onRefresh={onRefreshCommunity}
          onOpenPublishCurrent={onOpenPublishCurrent}
          onSelectPreview={(level) =>
            setPreviewTarget({ kind: 'COMMUNITY', level })
          }
        />
      )}
    </ModalShell>
  );
};

function createStyles(shell: ShellTheme) {
  return StyleSheet.create({
    tabBarWrap: {
      paddingHorizontal: SPACING.lg,
      paddingVertical: SPACING.md + 1,
      borderBottomWidth: BORDERS.strong,
      borderBottomColor: shell.borderStrong,
      backgroundColor: shell.surfaceElevated,
    },
    tabSwitch: {
      flexDirection: 'row',
      borderWidth: BORDERS.strong,
      borderColor: shell.borderStrong,
      backgroundColor: shell.surface,
    },
    tabChip: {
      borderWidth: 0,
      paddingHorizontal: SPACING.xs,
    },
  });
}
