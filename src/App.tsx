import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Shell } from '@/components/layout/Shell';
import { LogoMark } from '@/components/Logo';
import { useApp } from '@/app/AppContext';
import AuthPage from '@/pages/AuthPage';
import DashboardPage from '@/pages/DashboardPage';
import WorkoutPage from '@/pages/WorkoutPage';
import PlannerPage from '@/pages/PlannerPage';
import RoutinesPage from '@/pages/RoutinesPage';
import LibraryPage from '@/pages/LibraryPage';
import HistoryPage from '@/pages/HistoryPage';
import WorkoutDetailPage from '@/pages/WorkoutDetailPage';
import RecordsPage from '@/pages/RecordsPage';
import AnalyticsPage from '@/pages/AnalyticsPage';
import CalendarPage from '@/pages/CalendarPage';
import GoalsPage from '@/pages/GoalsPage';
import AchievementsPage from '@/pages/AchievementsPage';
import ChallengesPage from '@/pages/ChallengesPage';
import CommunityPage from '@/pages/CommunityPage';
import ProfilePage from '@/pages/ProfilePage';
import SettingsPage from '@/pages/SettingsPage';
import NotFoundPage from '@/pages/NotFoundPage';

function Protected({ children }: { children: React.ReactNode }) {
  const { user, loading } = useApp();
  const location = useLocation();
  if (loading) return <Splash />;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  return <>{children}</>;
}

function Splash() {
  return (
    <div className="grid min-h-screen place-items-center bg-ink-950">
      <div className="flex flex-col items-center gap-3 animate-fade-in">
        <LogoMark size={44} />
        <p className="font-display text-[11px] uppercase tracking-[0.32em] text-ink-400">
          Loading Forge
        </p>
      </div>
    </div>
  );
}

export default function App() {
  const { user, loading } = useApp();

  return (
    <Routes>
      <Route path="/login" element={loading ? <Splash /> : <AuthPage />} />
      <Route
        element={
          <Protected>
            <Shell />
          </Protected>
        }
      >
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/workout" element={<WorkoutPage />} />
        <Route path="/planner" element={<PlannerPage />} />
        <Route path="/routines" element={<RoutinesPage />} />
        <Route path="/library" element={<LibraryPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/history/:id" element={<WorkoutDetailPage />} />
        <Route path="/records" element={<RecordsPage />} />
        <Route path="/analytics" element={<AnalyticsPage />} />
        <Route path="/calendar" element={<CalendarPage />} />
        <Route path="/goals" element={<GoalsPage />} />
        <Route path="/achievements" element={<AchievementsPage />} />
        <Route path="/challenges" element={<ChallengesPage />} />
        <Route path="/community" element={<CommunityPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
