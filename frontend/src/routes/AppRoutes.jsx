import { Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from '../components/common/ProtectedRoute';
import AppLayout from '../components/layout/AppLayout';
import Login from '../pages/Login';
import Dashboard from '../pages/Dashboard';
import VocalRemover from '../pages/VocalRemover';
import FrameExtractor from '../pages/FrameExtractor';
import ProjectHistory from '../pages/ProjectHistory';
import Settings from '../pages/Settings';
import NotFound from '../pages/NotFound';

function ProtectedPage({ children }) {
  return (
    <ProtectedRoute>
      <AppLayout>{children}</AppLayout>
    </ProtectedRoute>
  );
}

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route
        path="/dashboard"
        element={
          <ProtectedPage>
            <Dashboard />
          </ProtectedPage>
        }
      />
      <Route
        path="/vocal-remover"
        element={
          <ProtectedPage>
            <VocalRemover />
          </ProtectedPage>
        }
      />
      <Route
        path="/frame-extractor"
        element={
          <ProtectedPage>
            <FrameExtractor />
          </ProtectedPage>
        }
      />
      <Route
        path="/projects"
        element={
          <ProtectedPage>
            <ProjectHistory />
          </ProtectedPage>
        }
      />
      <Route
        path="/settings"
        element={
          <ProtectedPage>
            <Settings />
          </ProtectedPage>
        }
      />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
