import React from 'react';
import { StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GameStudioScreen } from './src/screens/GameStudioScreen';
import { AppPreferencesProvider, useAppPreferences } from './src/i18n';

const AppShell: React.FC = () => {
  const { themeMode, shellTheme } = useAppPreferences();

  return (
    <GestureHandlerRootView
      style={[styles.root, { backgroundColor: shellTheme.bg }]}
    >
      <SafeAreaProvider>
        <StatusBar style={themeMode === 'dark' ? 'light' : 'dark'} />
        <GameStudioScreen />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
};

/**
 * Корневой контейнер приложения с провайдером пользовательских настроек (`ru`/`en`, `light`/`dark`),
 * обработчиком мультитач-жестов и SafeArea.
 */
export default function App(): React.JSX.Element {
  return (
    <AppPreferencesProvider>
      <AppShell />
    </AppPreferencesProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
