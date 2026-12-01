import { Navigate, RouterProvider, createHashRouter } from 'react-router';
import { AppLayout } from './components/Layout';
import { DialogProvider } from './components/Dialog';
import { ToastProvider } from './components/Toast';
import { UpdatePrompt } from './components/UpdatePrompt';
import { HomeScreen } from './screens/HomeScreen';
import { GoalScreen } from './screens/GoalScreen';
import { CameraScreen } from './screens/CameraScreen';
import { CompareScreen } from './screens/CompareScreen';
import { PhotoScreen } from './screens/PhotoScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { ErrorScreen } from './screens/ErrorScreen';

/**
 * Hash routing (…/Looxr/#/goal/clear-skin): GitHub Pages has no SPA fallback, so the
 * server only ever needs to serve index.html, and refreshes / deep links never 404.
 */
const router = createHashRouter([
  {
    path: '/',
    element: <AppLayout />,
    errorElement: <ErrorScreen />,
    children: [
      { index: true, element: <HomeScreen /> },
      { path: 'goal/:goalId', element: <GoalScreen /> },
      { path: 'goal/:goalId/photo/:photoId', element: <PhotoScreen /> },
      { path: 'compare', element: <CompareScreen /> },
      { path: 'compare/:goalId', element: <CompareScreen /> },
      { path: 'settings', element: <SettingsScreen /> },
    ],
  },
  // Full-screen, without the tab bar.
  { path: '/goal/:goalId/camera', element: <CameraScreen />, errorElement: <ErrorScreen /> },
  { path: '*', element: <Navigate to="/" replace /> },
]);

export function App() {
  return (
    <ToastProvider>
      <DialogProvider>
        <RouterProvider router={router} />
        <UpdatePrompt />
      </DialogProvider>
    </ToastProvider>
  );
}
