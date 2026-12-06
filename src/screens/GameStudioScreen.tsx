import React from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { IsoBoard } from '../components/board/IsoBoard';
import { AppMenuModal } from '../components/studio/AppMenuModal';
import { AppSettingsModal } from '../components/studio/AppSettingsModal';
import { EditPalette } from '../components/studio/EditPalette';
import { ImportLevelModal } from '../components/studio/ImportLevelModal';
import { LevelSettingsModal } from '../components/studio/LevelSettingsModal';
import { LevelsListModal } from '../components/studio/LevelsListModal';
import { OutcomeCard, PlayDeck } from '../components/studio/PlayDeck';
import { StudioHeader } from '../components/studio/StudioHeader';
import { useGameStudio } from '../hooks/useGameStudio';
import { useAppPreferences } from '../i18n';

/**
 * Главный экран студии Cablivery, собирающий воедино верхнюю панель телеметрии,
 * всегда светлую изометрическую сцену `IsoBoard`, контекстные нижние панели `EDIT` / `PLAY`
 * и модальные окна меню, настроек и управления уровнями.
 */
export const GameStudioScreen: React.FC = () => {
  const { shellTheme } = useAppPreferences();
  const studio = useGameStudio();
  const boardData =
    studio.mode === 'PLAY' ? studio.gameState : studio.editorLevel;

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: shellTheme.bg }]}
      edges={['top', 'bottom']}
    >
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
        onOpenAppMenu={studio.handleOpenAppMenu}
        onSwitchMode={studio.handleSwitchMode}
        onOpenLevelsModal={studio.handleOpenLevelsModal}
        onOpenImportModal={studio.handleOpenImportModal}
        onShareLevel={studio.handleShareLevel}
        onUndo={studio.handleUndo}
        onRestart={studio.handleRestart}
        onOpenSettingsModal={studio.handleOpenSettingsModal}
      />

      <View style={styles.boardWrapper}>
        <IsoBoard
          mode={studio.mode}
          levelKey={`${studio.currentLevelId}:${studio.manualResizeSeq}`}
          editOriginShift={studio.editOriginShift}
          width={boardData.width}
          height={boardData.height}
          tiles={boardData.tiles}
          edges={boardData.edges}
          barriers={boardData.barriers}
          spoolStands={boardData.spoolStands}
          pressurePlates={boardData.pressurePlates}
          playerStart={studio.editorLevel.playerStart}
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
          hasSpool={studio.mode === 'PLAY' ? studio.gameState.hasSpool : true}
          spoolPos={studio.mode === 'PLAY' ? studio.gameState.spoolPos : null}
          cablePath={studio.mode === 'PLAY' ? studio.gameState.cablePath : []}
          cableJacks={studio.mode === 'PLAY' ? studio.gameState.cableJacks : []}
          selectedPortalColor={
            studio.mode === 'PLAY' ? studio.selectedPortalColor : null
          }
          validPortalTargets={studio.validPortalTargets}
          activeEditorTool={studio.activeEditorTool}
          onSwipeDirection={studio.handleSwipeDirection}
          onTapCell={studio.handleTapCell}
          onLongPressCell={studio.handleLongPressCell}
          onToggleEdge={studio.handleToggleEdge}
        />

        {studio.mode === 'PLAY' && studio.gameState.status !== 'PLAYING' && (
          <OutcomeCard
            gameState={studio.gameState}
            onUndo={studio.handleUndo}
            onRestart={studio.handleRestart}
            onEdit={() => studio.handleSwitchMode('EDIT')}
          />
        )}
      </View>

      {studio.mode === 'PLAY' ? (
        <PlayDeck
          gameState={studio.gameState}
          playHintText={studio.playHintText}
          dropSpoolReady={studio.dropSpoolReady}
          pickupSpoolReady={studio.pickupSpoolReady}
          selectedPortalColor={studio.selectedPortalColor}
          onToggleSpool={studio.handleToggleSpool}
          onTogglePortalButton={studio.handleTogglePortalButton}
        />
      ) : (
        <EditPalette
          activeTool={studio.activeEditorTool}
          onSelectTool={studio.setActiveEditorTool}
        />
      )}

      <AppMenuModal
        visible={studio.appMenuOpen}
        mode={studio.mode}
        levelsCount={studio.levels.length}
        onClose={() => studio.setAppMenuOpen(false)}
        onOpenAppSettings={studio.handleOpenAppSettings}
        onOpenLevelsModal={studio.handleOpenLevelsModal}
        onOpenImportModal={studio.handleOpenImportModal}
        onShareLevel={studio.handleShareLevel}
        onOpenLevelSettingsModal={studio.handleOpenSettingsModal}
      />

      <AppSettingsModal
        visible={studio.appSettingsOpen}
        onBackToMenu={studio.handleBackFromAppSettingsToMenu}
        onClose={() => studio.setAppSettingsOpen(false)}
      />

      <LevelSettingsModal
        visible={studio.settingsModalOpen}
        editorLevel={studio.editorLevel}
        maxCableDraft={studio.maxCableDraft}
        onClose={() => studio.setSettingsModalOpen(false)}
        onChangeGridDimension={studio.handleChangeGridDimension}
        onChangeExitChannel={studio.handleChangeExitChannel}
        onToggleHardcoreMode={studio.handleToggleHardcoreMode}
        onUpdateMaxCableDraft={studio.handleUpdateMaxCableDraft}
        onStepMaxCable={studio.handleStepMaxCable}
      />

      <LevelsListModal
        visible={studio.levelsModalOpen}
        levels={studio.levels}
        currentLevelId={studio.currentLevelId}
        newGridSize={studio.newGridSize}
        onClose={() => studio.setLevelsModalOpen(false)}
        onSelectNewGridSize={studio.setNewGridSize}
        onCreateNewLevel={studio.handleCreateNewLevel}
        onCreateStarterDemo={studio.handleCreateStarterDemo}
        onSelectLevel={studio.handleSelectStoredLevel}
        onRenameLevel={studio.handleRenameStoredLevel}
        onDuplicateLevel={studio.handleDuplicateStoredLevel}
        onDeleteLevel={studio.handleDeleteStoredLevel}
      />

      <ImportLevelModal
        visible={studio.importModalOpen}
        importCodeText={studio.importCodeText}
        importError={studio.importError}
        onClose={() => studio.setImportModalOpen(false)}
        onChangeCodeText={studio.handleChangeImportCodeText}
        onConfirmImport={studio.handleConfirmImport}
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
