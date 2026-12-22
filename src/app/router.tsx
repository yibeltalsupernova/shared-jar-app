import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AppLayout } from './shell';
import { PlaceholderPage } from '../pages/PlaceholderPage';
import { AllowanceBoundaryPage } from '../pages/AllowanceBoundaryPage';

export const router = createBrowserRouter([
  { path: '/', element: <Navigate to="/login" replace /> },
  { path: '/login', element: <PlaceholderPage title="Sign in" description="Authentication is intentionally not connected in PR 1." /> },
  { path: '/register', element: <PlaceholderPage title="Create account" description="Registration is reserved for a separately approved milestone." /> },
  { path: '/reset-password', element: <PlaceholderPage title="Reset password" description="Password recovery is reserved for a separately approved milestone." /> },
  { path: '/onboarding', element: <PlaceholderPage title="Household setup" description="Static route placeholder. No household data is read or written." /> },
  { path: '/invite/:token', element: <PlaceholderPage title="Household invitation" description="Static route placeholder. Invitation tokens are not processed or logged." /> },
  {
    path: '/app', element: <AppLayout />, children: [
      { index: true, element: <PlaceholderPage title="Your household" description="A calm overview will be introduced in a later approved milestone." /> },
      { path: 'buckets', element: <PlaceholderPage title="Shared buckets" description="Shared bucket views are placeholders only; no Supabase calls are present." /> },
      { path: 'buckets/:id', element: <PlaceholderPage title="Bucket details" description="Static route placeholder. No balances or transactions are loaded." /> },
      { path: 'payday', element: <PlaceholderPage title="Payday plan" description="Static route placeholder." /> },
      { path: 'safety-reserve', element: <PlaceholderPage title="Safety Reserve" description="Static route placeholder." /> },
      { path: 'goals', element: <PlaceholderPage title="Future Goals" description="Static route placeholder." /> },
      { path: 'commitments', element: <PlaceholderPage title="Fixed Obligations" description="Static route placeholder." /> },
      { path: 'renewals', element: <PlaceholderPage title="Renewal checkpoints" description="Static route placeholder." /> },
      { path: 'household', element: <PlaceholderPage title="Household members" description="Static route placeholder." /> },
      { path: 'allowance', element: <AllowanceBoundaryPage /> },
      { path: 'profile', element: <PlaceholderPage title="Profile" description="Static route placeholder." /> },
    ],
  },
  { path: '*', element: <PlaceholderPage title="Page not found" description="This route is not part of the current scaffold." /> },
]);
