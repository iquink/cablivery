import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GridPos } from '../types/game';
import { samePos } from '../core';
import { IsoBoard } from '../components/board/IsoBoard';
import { AchievementsModal } from '../components/studio/AchievementsModal';
import { AppMenuModal } from '../components/studio/AppMenuModal';
import { AppSettingsModal } from '../components/studio/AppSettingsModal';
import { DeepLinkLoadingModal } from '../components/studio/DeepLinkLoadingModal';
import { EditPalette } from '../components/studio/EditPalette';
import { ImportLevelModal } from '../components/studio/ImportLevelModal';
import { LegalDocumentModal } from '../components/studio/LegalDocumentModal';
import { LevelRenderErrorBoundary } from '../components/studio/LevelRenderErrorBoundary';
import { LevelSettingsModal } from '../components/studio/LevelSettingsModal';
import { LevelStatsModal } from '../components/studio/LevelStatsModal';
import { LevelsHubModal } from '../components/studio/LevelsHubModal';
import { OnboardingPlayerModal } from '../components/studio/OnboardingPlayerModal';
import { OutcomeCard, PlayDeck } from '../components/studio/PlayDeck';
import { ShareLevelModal } from '../components/studio/ShareLevelModal';
import { StartScreenView } from '../components/studio/StartScreenView';
import { StudioHeader } from '../components/studio/StudioHeader';
import { useGameStudio } from '../hooks/useGameStudio';
import { useThreatAttackSequence } from '../hooks/useThreatAttackSequence';
import { useAppPreferences } from '../i18n';

/** Задержка перед показом плашки победы, чтобы игрок увидел доводку кабеля и «Матрицу» на мониторе сервера. */
const VICTORY_OUTCOME_DELAY_MS = 950;

/**
 * Корневой экран Cablivery:
 * показывает стартовый экран (`StartScreenView`) только при запуске приложения,
 * а после перехода в сессию/редактор открывает меню и все модальные окна поверх текущего контекста.
 */
export const GameStudioScreen: React.FC = () => {
  const { shellTheme, t } = useAppPreferences();
  const studio = useGameStudio();
  const boardData =
    studio.mode === 'PLAY' ? studio.gameState : studio.editorLevel;

  const isPlayVictory =
    studio.mode === 'PLAY' && studio.gameState.status === 'VICTORY';

  // Вычисляем плитку перед сервером EXIT, на которой визуально остаётся персонаж при подключении кабеля
  const victoryStandPos = useMemo<GridPos | null>(() => {
    const exitPos = studio.gameState.exitPos;
    if (!isPlayVictory || !exitPos) {
      return null;
    }

    const { cablePath, history } = studio.gameState;
    for (let i = cablePath.length - 1; i >= 0; i -= 1) {
      const seg = cablePath[i];
      if (samePos(seg.to, exitPos) && !samePos(seg.from, exitPos)) {
        return seg.from;
      }
      if (samePos(seg.from, exitPos) && !samePos(seg.to, exitPos)) {
        return seg.to;
      }
    }

    for (let i = history.length - 1; i >= 0; i -= 1) {
      const prevPos = history[i].playerPos;
      if (!samePos(prevPos, exitPos)) {
        return prevPos;
      }
    }

    return null;
  }, [isPlayVictory, studio.gameState]);

  const [victoryOutcomeVisible, setVictoryOutcomeVisible] = useState(false);

  useEffect(() => {
    if (!isPlayVictory) {
      setVictoryOutcomeVisible(false);
      return;
    }

    setVictoryOutcomeVisible(false);
    const timer = setTimeout(() => {
      setVictoryOutcomeVisible(true);
    }, VICTORY_OUTCOME_DELAY_MS);

    return () => {
      clearTimeout(timer);
    };
  }, [isPlayVictory, studio.currentLevelId, studio.playRoundSeq]);

  const threatSequence = useThreatAttackSequence({
    mode: studio.mode,
    isDefeat: studio.gameState.status === 'DEFEAT',
    threatAttackSource: studio.gameState.threatAttackSource,
    resetKey: `${studio.currentLevelId}:${studio.playRoundSeq}:${studio.gameState.turnCount}:${studio.gameState.undosUsed}:${studio.gameState.history.length}`,
  });

  const showOutcomeCard =
    studio.mode === 'PLAY' &&
    ((studio.gameState.status === 'DEFEAT' && !threatSequence.isOutcomeDelayed) ||
      (isPlayVictory && victoryOutcomeVisible));

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: shellTheme.bg }]}
      edges={['top', 'bottom']}
    >
      {studio.activeScreen === 'START' ? (
        <StartScreenView
          campaignStages={studio.campaignStages}
          completedCampaignIds={studio.completedCampaignIds}
          campaignCompletedCount={studio.campaignCompletedCount}
          isCampaignAllCompleted={studio.isCampaignAllCompleted}
          currentCampaignStageId={studio.resolvedCampaignPointerId}
          isCampaignReplayInProgress={studio.isCampaignReplayInProgress}
          onOpenAppMenu={studio.handleOpenAppMenu}
          onPlayCampaignStage={(stage) => {
            void studio.launchCampaignStage(stage);
          }}
          onReplayCampaignFromStart={studio.handleReplayCampaignFromStart}
          onOpenCampaignStages={studio.handleOpenCampaignModal}
        />
      ) : (
        <>
          <StudioHeader
            mode={studio.mode}
            currentTitle={studio.currentTitle}
            editorLevel={studio.editorLevel}
            gameState={studio.gameState}
            totalRepeaters={studio.totalRepeaters}
            connectedRepeaters={studio.connectedRepeaters}
            hardcoreLimitActive={studio.hardcoreLimitActive}
            isAtCableLimit={studio.isAtCableLimit}
            activePlayChannels={studio.activePlayChannels}
            saveIndicator={studio.saveIndicator}
            bannerMessage={studio.bannerMessage}
            isCampaignLevel={studio.isCampaignLevel}
            isCommunityLevel={studio.isActiveCommunityLevel}
            isCommunityUnsaved={studio.isCommunityUnsaved}
            onOpenAppMenu={studio.handleOpenAppMenu}
            onSwitchMode={studio.handleSwitchMode}
            onOpenCampaignStages={studio.handleOpenCampaignModal}
            onSaveCommunityCopy={studio.handleSaveCommunityCopy}
            onOpenLevelsModal={() => {
              void studio.handleOpenLevelsModal();
            }}
            onOpenImportModal={studio.handleOpenImportModal}
            onShareLevel={() => {
              void studio.handleShareLevel(false);
            }}
            onOpenLevelStats={studio.handleOpenLevelStats}
            onOpenHowToPlay={studio.handleOpenHowToPlay}
            onUndo={studio.handleUndo}
            onRestart={studio.handleRestart}
            onOpenSettingsModal={studio.handleOpenSettingsModal}
          />

          <View style={styles.boardWrapper}>
            <LevelRenderErrorBoundary
              resetKey={`${studio.currentLevelId}:${studio.playRoundSeq}:${studio.mode}`}
              shellTheme={shellTheme}
              title={t.levelErrorBoundary.title}
              description={t.levelErrorBoundary.description}
              primaryActionLabel={t.levelErrorBoundary.backToCatalogBtn}
              onPrimaryAction={() => {
                if (studio.isActiveCommunityLevel) {
                  studio.handleOpenCommunityModal();
                } else {
                  void studio.handleOpenLevelsModal();
                }
              }}
              secondaryActionLabel={t.levelErrorBoundary.openMenuBtn}
              onSecondaryAction={studio.handleOpenAppMenu}
            >
              <IsoBoard
                mode={studio.mode}
                levelKey={`${studio.currentLevelId}:${studio.manualResizeSeq}`}
                exitSpawnKey={`${studio.currentLevelId}:${studio.playRoundSeq}`}
                editOriginShift={studio.editOriginShift}
                width={boardData.width}
                height={boardData.height}
                tiles={boardData.tiles}
                edges={boardData.edges}
                barriers={boardData.barriers}
                spoolStands={boardData.spoolStands}
                pressurePlates={boardData.pressurePlates}
                playerStart={boardData.playerStart}
                playerPos={
                  studio.mode === 'PLAY'
                    ? studio.gameState.playerPos
                    : studio.editorLevel.playerStart
                }
                exitPos={boardData.exitPos}
                exitChannel={boardData.exitChannel}
                crates={boardData.crates}
                walls={boardData.walls}
                monsters={boardData.monsters}
                repeaters={
                  studio.mode === 'PLAY'
                    ? studio.gameState.repeaters
                    : studio.editorRepeaterNodes
                }
                portals={
                  studio.mode === 'PLAY'
                    ? studio.gameState.portals
                    : { orange: null, blue: null }
                }
                hasPortalGun={
                  studio.mode === 'PLAY' ? studio.gameState.hasPortalGun : false
                }
                portalGunPos={
                  studio.mode === 'PLAY'
                    ? studio.gameState.portalGunPos
                    : studio.editorLevel.portalGunPos
                }
                hasHackRemote={
                  studio.mode === 'PLAY'
                    ? studio.gameState.hasHackRemote
                    : false
                }
                hackRemotePos={
                  studio.mode === 'PLAY'
                    ? studio.gameState.hackRemotePos
                    : (studio.editorLevel.hackRemotePos ?? null)
                }
                hasInvisibility={
                  studio.mode === 'PLAY'
                    ? studio.gameState.hasInvisibility
                    : false
                }
                invisibilityPos={
                  studio.mode === 'PLAY'
                    ? studio.gameState.invisibilityPos
                    : (studio.editorLevel.invisibilityPos ?? null)
                }
                invisibilityState={
                  studio.mode === 'PLAY'
                    ? studio.gameState.invisibilityState
                    : 'NONE'
                }
                onPressInvisibility={studio.handlePressInvisibility}
                hasSpool={
                  studio.mode === 'PLAY' ? studio.gameState.hasSpool : true
                }
                spoolPos={
                  studio.mode === 'PLAY' ? studio.gameState.spoolPos : null
                }
                cablePath={
                  studio.mode === 'PLAY' ? studio.gameState.cablePath : []
                }
                cableJacks={
                  studio.mode === 'PLAY' ? studio.gameState.cableJacks : []
                }
                isVictory={isPlayVictory}
                victoryStandPos={victoryStandPos}
                threatAttackPhase={threatSequence.phase}
                threatAttackSource={threatSequence.activeThreat}
                lastEliminatedMonster={
                  studio.mode === 'PLAY'
                    ? studio.gameState.lastEliminatedMonster
                    : null
                }
                selectedPortalColor={
                  studio.mode === 'PLAY' ? studio.selectedPortalColor : null
                }
                validPortalTargets={studio.validPortalTargets}
                selectedHackRemote={studio.isHackTargeting}
                hackTargetIds={studio.hackTargetIds}
                hackTargetPositions={studio.hackTargetPositions}
                firstMoveHintDirections={studio.firstMoveHintDirections}
                crateMoveOptions={studio.crateMoveOptions}
                activeEditorTool={studio.activeEditorTool}
                onSwipeDirection={studio.handleSwipeDirection}
                onTapCell={studio.handleTapCell}
                onTapOutsideCell={studio.handleTapOutsideCellInPlay}
                onLongPressCell={studio.handleLongPressCell}
                onToggleEdge={studio.handleToggleEdge}
              />
            </LevelRenderErrorBoundary>

            {showOutcomeCard && (
              <OutcomeCard
                gameState={studio.gameState}
                isCampaignLevel={studio.isCampaignLevel}
                hasNextCampaignStage={studio.hasNextCampaignStage}
                isCommunityLevel={studio.isActiveCommunityLevel}
                isCommunityUnsaved={studio.isCommunityUnsaved}
                communityLikesCount={studio.activeCommunityLikesCount}
                isCommunityLiked={studio.isActiveCommunityLiked}
                isVotingCommunity={studio.isVotingCommunity}
                onUndo={studio.handleUndo}
                onRestart={studio.handleRestart}
                onNextCampaignStage={studio.handleNextCampaignStage}
                onOpenCampaignStages={studio.handleOpenCampaignModal}
                onEdit={() => studio.handleSwitchMode('EDIT')}
                onSaveCommunityCopy={studio.handleSaveCommunityCopy}
                onLikeCommunityLevel={studio.handleLikeActiveCommunityLevel}
              />
            )}
          </View>

          {studio.mode === 'PLAY' ? (
            <PlayDeck
              gameState={studio.gameState}
              selectedPortalColor={studio.selectedPortalColor}
              onTogglePortalButton={studio.handleTogglePortalButton}
            />
          ) : (
            <EditPalette
              activeTool={studio.activeEditorTool}
              onSelectTool={studio.setActiveEditorTool}
            />
          )}
        </>
      )}

      <AppMenuModal
        visible={studio.appMenuOpen}
        isOnStartScreen={studio.activeScreen === 'START'}
        onClose={() => studio.setAppMenuOpen(false)}
        onGoHome={() => {
          void studio.handleReturnHomeFromMenu();
        }}
        onOpenLevelsHub={studio.handleOpenLevelsHubFromMenu}
        onOpenLevelEditor={() => {
          void studio.handleOpenLevelEditorFromMenu();
        }}
        onOpenAchievements={studio.handleOpenAchievementsFromMenu}
        onOpenAppSettings={studio.handleOpenAppSettingsFromMenu}
      />

      <LevelsHubModal
        visible={studio.levelsHubOpen}
        activeTab={studio.levelsHubTab}
        visibleTabs={studio.levelsHubVisibleTabs}
        onBack={
          studio.levelsHubOpenedFromMenu
            ? studio.handleBackFromLevelsHubToMenu
            : undefined
        }
        onClose={studio.handleCloseLevelsHub}
        onChangeTab={studio.handleChangeLevelsHubTab}
        campaignStages={studio.campaignStages}
        completedCampaignIds={studio.completedCampaignIds}
        currentCampaignStageId={studio.resolvedCampaignPointerId}
        onPlayCampaignStage={(stage) => {
          void studio.launchCampaignStage(stage);
        }}
        storedLevels={studio.levels}
        currentLevelId={studio.currentLevelId}
        newGridSize={studio.newGridSize}
        onSelectNewGridSize={studio.setNewGridSize}
        onCreateNewLevel={studio.handleCreateNewLevel}
        onCreateStarterDemo={studio.handleCreateStarterDemo}
        onSelectStoredLevel={studio.handleSelectStoredLevel}
        onPublishStoredLevel={studio.handlePublishStoredLevel}
        onRenameStoredLevel={studio.handleRenameStoredLevel}
        onDuplicateStoredLevel={studio.handleDuplicateStoredLevel}
        onDeleteStoredLevel={studio.handleDeleteStoredLevel}
        communityLevels={studio.displayedCommunityLevels}
        communitySortMode={studio.communitySortMode}
        isCommunityLoading={studio.isCommunityLoading}
        communityErrorCode={studio.communityErrorCode}
        completedCommunityIds={studio.completedCommunityIds}
        likedCommunityIds={studio.likedCommunityIds}
        onChangeCommunitySortMode={studio.handleChangeCommunitySortMode}
        onRefreshCommunity={() => {
          void studio.loadCommunityCatalog();
        }}
        onOpenPublishCurrent={() => {
          void studio.handleShareLevel(true);
        }}
        onPlayCommunityLevel={studio.handlePlayCommunityLevel}
        onShareCommunityLevelLink={studio.handleShareCommunityLevelLink}
      />

      <AppSettingsModal
        visible={studio.appSettingsOpen}
        onBack={
          studio.settingsOpenedFromMenu
            ? studio.handleBackFromAppSettingsToMenu
            : undefined
        }
        onClose={studio.handleCloseAppSettings}
        onOpenPrivacy={() => studio.handleOpenLegalFromSettings('PRIVACY')}
        onOpenTerms={() => studio.handleOpenLegalFromSettings('TERMS')}
      />

      <AchievementsModal
        visible={studio.achievementsModalOpen}
        campaignCompleted={studio.campaignCompletedCount}
        campaignTotal={studio.campaignStagesCount}
        communityCompleted={studio.completedCommunityIds.size}
        communityLiked={studio.likedCommunityIds.size}
        workshopCount={studio.levels.length}
        achievementStats={studio.achievementStats}
        onBack={
          studio.achievementsOpenedFromMenu
            ? studio.handleBackFromAchievementsToMenu
            : undefined
        }
        onClose={studio.handleCloseAchievements}
      />

      <LegalDocumentModal
        docKind={studio.legalDocKind}
        onBack={
          studio.legalOpenedFromSettings
            ? studio.handleBackFromLegalToSettings
            : undefined
        }
        onClose={studio.handleCloseLegalModal}
      />

      <DeepLinkLoadingModal
        visible={studio.deepLinkModalVisible}
        isLoading={studio.isDeepLinkLoading}
        errorCode={studio.deepLinkErrorCode}
        onRetry={studio.handleRetryDeepLink}
        onClose={studio.handleCloseDeepLinkModal}
      />

      <ShareLevelModal
        visible={studio.shareModalOpen}
        level={studio.shareTargetLevel}
        levelTitle={studio.shareTargetTitle}
        isVerifiedForPublish={studio.shareTargetVerified}
        isPublishing={studio.isPublishingCommunity}
        publishErrorCode={studio.publishErrorCode}
        publishSuccess={studio.publishSuccess}
        publishedLevelNumber={studio.publishedLevelNumber}
        onBack={
          studio.shareOpenedFromLevelsHub
            ? studio.handleBackFromShareToLevelsHub
            : undefined
        }
        onClose={studio.handleCloseShareModal}
        onPublishToCommunity={studio.handlePublishToCommunity}
        onOpenCommunityCatalog={studio.handleOpenCommunityModal}
        onSystemShareCode={studio.handleSystemShareCode}
      />

      <LevelSettingsModal
        visible={studio.settingsModalOpen}
        editorLevel={studio.editorLevel}
        maxCableDraft={studio.maxCableDraft}
        maxUndosDraft={studio.maxUndosDraft}
        onClose={() => studio.setSettingsModalOpen(false)}
        onChangeGridDimension={studio.handleChangeGridDimension}
        onChangeExitChannel={studio.handleChangeExitChannel}
        onToggleHardcoreMode={studio.handleToggleHardcoreMode}
        onUpdateMaxCableDraft={studio.handleUpdateMaxCableDraft}
        onStepMaxCable={studio.handleStepMaxCable}
        onToggleUnlimitedUndos={studio.handleToggleUnlimitedUndos}
        onUpdateMaxUndosDraft={studio.handleUpdateMaxUndosDraft}
        onStepMaxUndos={studio.handleStepMaxUndos}
      />

      <LevelStatsModal
        visible={studio.levelStatsModalOpen}
        levelTitle={studio.currentTitle}
        gameState={studio.gameState}
        totalRepeaters={studio.totalRepeaters}
        connectedRepeaters={studio.connectedRepeaters}
        hardcoreLimitActive={studio.hardcoreLimitActive}
        isAtCableLimit={studio.isAtCableLimit}
        activePlayChannels={studio.activePlayChannels}
        onClose={() => studio.setLevelStatsModalOpen(false)}
      />

      <ImportLevelModal
        visible={studio.importModalOpen}
        importCodeText={studio.importCodeText}
        importError={studio.importError}
        onClose={() => studio.setImportModalOpen(false)}
        onChangeCodeText={studio.handleChangeImportCodeText}
        onConfirmImport={studio.handleConfirmImport}
      />

      <OnboardingPlayerModal
        kind={studio.onboardingTipKind}
        carousel={studio.onboardingCarouselMode}
        onClose={studio.handleCloseOnboardingTip}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  boardWrapper: {
    flex: 1,
    position: 'relative',
  },
});
