import {
  NotoNaskhArabic_400Regular,
  NotoNaskhArabic_700Bold,
} from '@expo-google-fonts/noto-naskh-arabic';
import {
  NotoNastaliqUrdu_400Regular,
  NotoNastaliqUrdu_700Bold,
} from '@expo-google-fonts/noto-nastaliq-urdu';
import { useFonts } from 'expo-font';
import { getLocales } from 'expo-localization';
import { Stack, router, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@/components/primitives/toast';
import { configureNotificationHandler } from '@/core/notifications';
import { StoreProvider, useStore } from '@/core/store';
import { AppThemeProvider, useAppTheme } from '@/design/theme';
import { useNotificationResponses } from '@/hooks/use-notification-responses';
import { I18nProvider } from '@/i18n';

import '@/global.css';

SplashScreen.preventAutoHideAsync().catch(() => undefined);
configureNotificationHandler();

/**
 * Keeps the tabs underneath any screen opened directly — a notification tap, a
 * deep link, or a browser refresh on `/reminder/…` — so Back always has
 * somewhere to go instead of failing with an unhandled GO_BACK.
 */
export const unstable_settings = { anchor: '(tabs)' };

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    NotoNastaliqUrdu_400Regular,
    NotoNastaliqUrdu_700Bold,
    NotoNaskhArabic_400Regular,
    NotoNaskhArabic_700Bold,
  });

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StoreProvider>
          <AppShell fontsLoaded={fontsLoaded} />
        </StoreProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/**
 * Sits inside the store so language, digits and theme all come from the user's
 * settings rather than from the device alone.
 */
function AppShell({ fontsLoaded }: { fontsLoaded: boolean }) {
  const { state } = useStore();
  const { settings, ready } = state;

  const deviceLanguage = getLocales()[0]?.languageCode === 'ur' ? 'ur' : 'en';
  const language = settings.uiLanguageAuto ? deviceLanguage : settings.uiLanguage;

  useEffect(() => {
    if (fontsLoaded && ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [fontsLoaded, ready]);

  if (!fontsLoaded || !ready) return null;

  return (
    <I18nProvider language={language} easternDigits={settings.easternDigits}>
      <AppThemeProvider preference={settings.theme}>
        <ThemedNavigation onboardingComplete={settings.onboardingComplete} />
      </AppThemeProvider>
    </I18nProvider>
  );
}

function ThemedNavigation({ onboardingComplete }: { onboardingComplete: boolean }) {
  const { scheme, colors } = useAppTheme();
  const segments = useSegments();
  useNotificationResponses();

  // Anyone who has not finished onboarding starts there, every launch — there
  // is nothing useful behind it yet. Guarded on the current route: settings
  // change during onboarding (the language step), and redirecting again would
  // remount the screen and throw away the user's progress.
  const onOnboarding = segments[0] === 'onboarding';
  useEffect(() => {
    if (!onboardingComplete && !onOnboarding) router.replace('/onboarding');
  }, [onboardingComplete, onOnboarding]);

  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
        <Stack.Screen
          name="capture"
          options={{ presentation: 'fullScreenModal', animation: 'fade' }}
        />
        <Stack.Screen name="review" options={{ presentation: 'modal' }} />
        <Stack.Screen name="search" options={{ presentation: 'modal' }} />
        <Stack.Screen name="settings" options={{ presentation: 'card' }} />
        <Stack.Screen name="profile" options={{ presentation: 'card' }} />
        <Stack.Screen name="reminder/[id]" options={{ presentation: 'card' }} />
        <Stack.Screen name="note/[id]" options={{ presentation: 'card' }} />
      </Stack>
      <ToastHost />
    </>
  );
}
