import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SessionProvider } from '@/lib/session';
import { color } from '@/lib/theme';

export default function RootLayout() {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: 1 } } }),
  );
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <SessionProvider>
          <StatusBar style="dark" />
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: color.bg },
              headerTintColor: color.primary,
              headerTitleStyle: { fontWeight: '700' },
              contentStyle: { backgroundColor: color.bg },
              headerShadowVisible: false,
            }}>
            <Stack.Screen name="index" options={{ headerShown: false, title: 'Sannidhi' }} />
            <Stack.Screen name="lead/index" options={{ title: 'Your members' }} />
            <Stack.Screen name="circle/index" options={{ title: 'Your family' }} />
            <Stack.Screen name="me/index" options={{ headerShown: false, title: 'Sannidhi' }} />
            <Stack.Screen name="member/[id]" options={{ title: 'Member' }} />
            <Stack.Screen name="call" options={{ headerShown: false, title: 'Call' }} />
          </Stack>
        </SessionProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
