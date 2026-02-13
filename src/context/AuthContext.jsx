import { useCallback, useMemo, useState } from "react";
import {
  loginUser,
  registerUser,
  resetPassword as resetPasswordApi,
  resendEmailOtp,
  requestPasswordReset,
  verifyPasswordResetOtp,
  verifyEmailOtp,
  updateCurrentProfile,
} from "../api/authApi";
import { AuthContext } from "./auth-context";

const SESSION_TOKEN_KEY = "pulse_auth_token";
const SESSION_USER_KEY = "pulse_auth_user";

function getStoredSession() {
  const storedToken = localStorage.getItem(SESSION_TOKEN_KEY);
  const storedUser = localStorage.getItem(SESSION_USER_KEY);
  if (!storedToken || !storedUser) {
    return { token: null, user: null };
  }

  try {
    return { token: storedToken, user: JSON.parse(storedUser) };
  } catch {
    localStorage.removeItem(SESSION_TOKEN_KEY);
    localStorage.removeItem(SESSION_USER_KEY);
    return { token: null, user: null };
  }
}

export function AuthProvider({ children }) {
  const initialSession = getStoredSession();
  const [token, setToken] = useState(initialSession.token);
  const [user, setUser] = useState(initialSession.user);
  const [isBootstrapping] = useState(false);

  const persistSession = useCallback(({ token: nextToken, user: nextUser }) => {
    setToken(nextToken);
    setUser(nextUser);
    localStorage.setItem(SESSION_TOKEN_KEY, nextToken);
    localStorage.setItem(SESSION_USER_KEY, JSON.stringify(nextUser));
  }, []);

  const login = useCallback(async (payload) => {
    const session = await loginUser(payload);
    persistSession(session);
    return session.user;
  }, [persistSession]);

  const register = useCallback(async (payload) => {
    const response = await registerUser(payload);
    if (response?.token && response?.user) {
      persistSession(response);
      return response.user;
    }
    return response;
  }, [persistSession]);

  const verifyEmail = useCallback(
    async (payload) => {
      const response = await verifyEmailOtp(payload);
      if (response?.token && response?.user) {
        persistSession({ token: response.token, user: response.user });
      }
      return response;
    },
    [persistSession],
  );
  const resendOtp = useCallback(async (payload) => resendEmailOtp(payload), []);

  const forgotPassword = useCallback(async (payload) => requestPasswordReset(payload), []);
  const verifyResetOtp = useCallback(async (payload) => verifyPasswordResetOtp(payload), []);
  const resetPassword = useCallback(async (payload) => resetPasswordApi(payload), []);

  const updateProfile = useCallback(
    async (patch) => {
      if (!user) return null;

      if (!token) {
        const nextUser = { ...user, ...patch };
        localStorage.setItem(SESSION_USER_KEY, JSON.stringify(nextUser));
        setUser(nextUser);
        return nextUser;
      }

      const response = await updateCurrentProfile(patch, token);
      const nextUser = response.user;
      localStorage.setItem(SESSION_USER_KEY, JSON.stringify(nextUser));
      setUser(nextUser);
      return nextUser;
    },
    [token, user],
  );

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    localStorage.removeItem(SESSION_TOKEN_KEY);
    localStorage.removeItem(SESSION_USER_KEY);
  }, []);

  const value = useMemo(
    () => ({
      token,
      user,
      isBootstrapping,
      isAuthenticated: Boolean(token && user),
      login,
      register,
      forgotPassword,
      verifyResetOtp,
      resetPassword,
      verifyEmail,
      resendOtp,
      updateProfile,
      logout,
    }),
    [
      token,
      user,
      isBootstrapping,
      login,
      register,
      forgotPassword,
      verifyResetOtp,
      resetPassword,
      verifyEmail,
      resendOtp,
      updateProfile,
      logout,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
