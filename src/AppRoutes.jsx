import { Navigate, Route, Routes, useParams } from "react-router-dom";
import { ProtectedRoute } from "./components/auth/ProtectedRoute";
import App from "./App";
import { useAuth } from "./hooks/useAuth";
import { ForgotPasswordPage } from "./pages/ForgotPasswordPage";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { ResetPasswordPage } from "./pages/ResetPasswordPage";
import { VerifyEmailOtpPage } from "./pages/VerifyEmailOtpPage";

function AppRouteWrapper() {
  const { tab, postId } = useParams();
  // Force a remount on tab/post changes to avoid "stuck" renders after Messages on some devices.
  return <App key={`${tab || ""}:${postId || ""}`} />;
}

export function AppRoutes() {
  const { isAuthenticated, isBootstrapping } = useAuth();

  if (isBootstrapping) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 text-sm text-slate-600">
        Loading session...
      </div>
    );
  }

  return (
    <Routes>
      <Route
        path="/"
        element={<Navigate to={isAuthenticated ? "/app/home" : "/register"} replace />}
      />
      <Route
        path="/login"
        element={isAuthenticated ? <Navigate to="/app/home" replace /> : <LoginPage />}
      />
      <Route
        path="/register"
        element={isAuthenticated ? <Navigate to="/app/home" replace /> : <RegisterPage />}
      />
      <Route
        path="/forgot-password"
        element={isAuthenticated ? <Navigate to="/app/home" replace /> : <ForgotPasswordPage />}
      />
      <Route
        path="/reset-password"
        element={isAuthenticated ? <Navigate to="/app/home" replace /> : <ResetPasswordPage />}
      />
      <Route path="/verify-email" element={<VerifyEmailOtpPage />} />

      <Route element={<ProtectedRoute />}>
        <Route path="/app/:tab" element={<AppRouteWrapper />} />
        <Route path="/app/:tab/comments/:postId" element={<AppRouteWrapper />} />
        <Route path="/app/:tab/post/:postId" element={<AppRouteWrapper />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
