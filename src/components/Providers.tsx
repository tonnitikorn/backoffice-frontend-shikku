'use client';

import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiClientError } from '@/lib/apiClient';
import { SavingOverlay } from './SavingOverlay';
import { WakingNotice } from './WakingNotice';

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          // Unreachable (status 0): apiFetch has already waited for the server and tried again.
          queries: { retry: (count, err) => count < 1 && !(err instanceof ApiClientError && err.status === 0), staleTime: 15_000, refetchOnWindowFocus: false },
        },
      }),
  );

  return (
    <QueryClientProvider client={client}>
      {children}
      <SavingOverlay />
      <WakingNotice />
    </QueryClientProvider>
  );
}
