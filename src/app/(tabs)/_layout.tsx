import { Tabs } from 'expo-router';
import React from 'react';

import { TabBar } from '@/components/tab-bar';

/**
 * The mic is not a tab — it opens the capture modal from anywhere — so the tab
 * bar is rendered by hand rather than by the navigator.
 */
export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="reminders" />
      <Tabs.Screen name="notes" />
      <Tabs.Screen name="calendar" />
    </Tabs>
  );
}
