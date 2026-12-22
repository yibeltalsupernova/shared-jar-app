import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AppLayout } from './shell';
import { PlaceholderPage } from '../pages/PlaceholderPage';
import { AllowanceBoundaryPage } from '../pages/AllowanceBoundaryPage';
import { HouseholdPage } from '../pages/HouseholdPage';
import { OnboardingPage } from '../pages/OnboardingPage';
import { InvitationPage } from '../pages/InvitationPage';
import { LoginPage, RegisterPage, ResetPasswordPage } from '../pages/AuthPages';
import { GuestOnly, RequireAuth } from '../auth/RouteGuards';
export const router = createBrowserRouter([
  { element: <GuestOnly />, children: [
    { path: '/login', element: <LoginPage /> },
    { path: '/register', element: <RegisterPage /> },
  ]},
  { path: '/reset-password', element: <ResetPasswordPage /> },
  { path: '/', element: <Navigate to="/app" replace /> },
  { element: <RequireAuth />, children: [
    { path: '/onboarding', element: <OnboardingPage /> },
    { path: '/invite/:token', element: <InvitationPage /> },
    { path: '/app', element: <AppLayout />, children: [
      { index: true, element: <HouseholdPage /> },
      { path: 'buckets', element: <PlaceholderPage title="Shared buckets" description="Shared bucket data will be introduced in a later approved milestone." /> },
      { path: 'buckets/:id', element: <PlaceholderPage title="Bucket details" description="No balances or transactions are loaded." /> },
      { path: 'payday', element: <PlaceholderPage title="Payday plan" description="Static route placeholder." /> },
      { path: 'safety-reserve', element: <PlaceholderPage title="Safety Reserve" description="Static route placeholder." /> },
      { path: 'goals', element: <PlaceholderPage title="Future Goals" description="Static route placeholder." /> },
      { path: 'commitments', element: <PlaceholderPage title="Fixed Obligations" description="Static route placeholder." /> },
      { path: 'renewals', element: <PlaceholderPage title="Renewal checkpoints" description="Static route placeholder." /> },
      { path: 'household', element: <HouseholdPage /> },
      { path: 'allowance', element: <AllowanceBoundaryPage /> },
      { path: 'profile', element: <PlaceholderPage title="Profile" description="Static route placeholder." /> },
    ]},
  ]},
  { path: '*', element: <PlaceholderPage title="Page not found" description="This route is not part of the current scaffold." /> },
]);
