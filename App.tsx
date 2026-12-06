import React from 'react';
import { StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GameStudioScreen } from './src/screens/GameStudioScreen';
import { SWISS_COLORS } from './src/theme/swissTheme';

/** Корневой контейнер приложения с инициализацией обработчика мультитач-жестов и SafeArea. */
export default function App(): React.JSX.Element {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <GameStudioScreen />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: SWISS_COLORS.paper,
  },
});
