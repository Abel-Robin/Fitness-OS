import React from 'react';

// Single source of truth for the application's routes.
// Route files are loaded lazily via React.lazy (see src/App.tsx).
export interface AppRoute {
  path: string;
  label: string;
  lazy: () => Promise<{ default: React.ComponentType<any> }>;
}

export const routes: AppRoute[] = [
  { path: '/dashboard', label: 'Dashboard', lazy: () => import('../pages/DashboardPage') },
  { path: '/workout', label: 'Start Workout', lazy: () => import('../pages/WorkoutPage') },
  { path: '/planner', label: 'Workout Planner', lazy: () => import('../pages/PlannerPage') },
  { path: '/routines', label: 'My Routines', lazy: () => import('../pages/RoutinesPage') },
  { path: '/programs', label: 'Training Blocks', lazy: () => import('../pages/ProgramsPage') },
  { path: '/library', label: 'Exercise Library', lazy: () => import('../pages/LibraryPage') },
  { path: '/history', label: 'Workout History', lazy: () => import('../pages/HistoryPage') },
  {
    path: '/history/:id',
    label: 'Workout Detail',
    lazy: () => import('../pages/WorkoutDetailPage'),
  },
  { path: '/records', label: 'Personal Records', lazy: () => import('../pages/RecordsPage') },
  { path: '/analytics', label: 'Progress Analytics', lazy: () => import('../pages/AnalyticsPage') },
  { path: '/calendar', label: 'Training Calendar', lazy: () => import('../pages/CalendarPage') },
  { path: '/goals', label: 'Goals', lazy: () => import('../pages/GoalsPage') },
  { path: '/achievements', label: 'Achievements', lazy: () => import('../pages/AchievementsPage') },
  { path: '/challenges', label: 'Challenges', lazy: () => import('../pages/ChallengesPage') },
  { path: '/community', label: 'Community', lazy: () => import('../pages/CommunityPage') },
  { path: '/profile', label: 'Profile', lazy: () => import('../pages/ProfilePage') },
  { path: '/settings', label: 'Settings', lazy: () => import('../pages/SettingsPage') },
];
