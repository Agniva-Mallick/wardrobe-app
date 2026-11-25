import { BrowserRouter } from 'react-router';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { AppProviders } from './AppProviders';
import { AppRoutes } from './AppRoutes';

export function App() {
  return (
    <AppProviders>
      {/* Inside AppProviders: AuthProvider clears the query cache on sign-out. */}
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </AppProviders>
  );
}
