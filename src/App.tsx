import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Shell } from '@/components/layout/Shell';
import { LogoMark } from '@/components/Logo';
import { useApp } from '@/app/AppContext';
import { routes } from '@/app/routes';
import AuthPage from '@/pages/AuthPage';
import NotFoundPage from '@/pages/NotFoundPage';

const lazyRoutes = routes.map((r) => ({ ...r, Component: lazy(r.lazy) }));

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
        {lazyRoutes.map((r) => (
          <Route key={r.path} path={r.path} element={<r.Component />} />
        ))}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
