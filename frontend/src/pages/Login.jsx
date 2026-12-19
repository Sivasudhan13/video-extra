import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Sparkles,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
  Loader2,
  ArrowRight,
  KeyRound,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/studioService';
import { useToast } from '../context/ToastContext';

export default function Login() {
  const { login, register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname || '/dashboard';

  const [mode, setMode] = useState('login'); // 'login' | 'register' | 'forgot' | 'reset'
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setLoading(true);

    try {
      if (mode === 'login') {
        await login({ identifier, password, rememberMe });
        toast.success('Welcome back to Lumina Studio!');
        navigate(redirectTo, { replace: true });
      } else if (mode === 'register') {
        await register({ username, email, password });
        toast.success('Account created! Welcome to Lumina Studio.');
        navigate('/dashboard', { replace: true });
      } else if (mode === 'forgot') {
        const res = await authService.forgotPassword(email);
        setInfoMsg(
          res.resetToken
            ? `${res.message} Dev reset token: ${res.resetToken}`
            : res.message
        );
        if (res.resetToken) {
          setResetToken(res.resetToken);
        }
        setMode('reset');
      } else if (mode === 'reset') {
        const res = await authService.resetPassword({ token: resetToken, password });
        setInfoMsg(res.message);
        setMode('login');
        setPassword('');
      }
    } catch (err) {
      const msg = !err.response
        ? 'Cannot reach the backend server. Please ensure the backend API (port 5000) and MongoDB are running.'
        : err.response?.data?.message || 'Authentication failed. Please check your details.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#FAF9FC] dark:bg-[#111015] p-4 sm:p-6">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-2 bg-white dark:bg-[#19171D] rounded-3xl border border-[#E8E7ED] dark:border-[#2E2B38] shadow-xl overflow-hidden">
        {/* Left Brand Panel */}
        <div className="hidden lg:flex flex-col justify-between p-10 bg-[#F3EEFF] dark:bg-[#211B2E] border-r border-[#E8E7ED] dark:border-[#2E2B38]">
          <div>
            <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-white dark:bg-[#2A223D] border border-[#E8E7ED] dark:border-[#3D3159] text-xs font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
              <Sparkles className="w-4 h-4" />
              Lumina Video Processing Studio
            </div>
            <h1 className="mt-8 text-3xl font-bold tracking-tight text-[#19171D] dark:text-white leading-tight">
              Precision audio & frame engineering in one studio.
            </h1>
            <p className="mt-4 text-sm text-[#55515E] dark:text-gray-300 leading-relaxed">
              Validate media with FFprobe, clean background noise, separate vocal stems via AI adapters, and extract high-resolution frames with streaming ZIP exports.
            </p>
          </div>

          <div className="space-y-3 text-xs text-[#55515E] dark:text-gray-300">
            <div className="p-3.5 rounded-2xl bg-white/80 dark:bg-[#19171D]/70 border border-[#E8E7ED] dark:border-[#2E2B38]">
              <p className="font-semibold text-[#19171D] dark:text-white">Real-Time Socket.IO Pipeline</p>
              <p className="mt-0.5">Live FFmpeg & Sharp job progress with instant cancellation.</p>
            </div>
            <div className="p-3.5 rounded-2xl bg-white/80 dark:bg-[#19171D]/70 border border-[#E8E7ED] dark:border-[#2E2B38]">
              <p className="font-semibold text-[#19171D] dark:text-white">Private & Secure Media</p>
              <p className="mt-0.5">JWT authentication, ownership verification, and auto-cleanup.</p>
            </div>
          </div>
        </div>

        {/* Right Auth Form */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-7 sm:p-10 flex flex-col justify-center"
        >
          <div className="mb-6">
            <div className="lg:hidden inline-flex items-center gap-2 text-xs font-semibold text-[#7C3AED] mb-3">
              <Sparkles className="w-4 h-4" /> Lumina Studio
            </div>
            <h2 className="text-2xl font-bold text-[#19171D] dark:text-white">
              {mode === 'login' && 'Sign in to your studio'}
              {mode === 'register' && 'Create your studio account'}
              {mode === 'forgot' && 'Reset your password'}
              {mode === 'reset' && 'Set a new password'}
            </h2>
            <p className="mt-1 text-sm text-[#55515E] dark:text-gray-400">
              {mode === 'login' && 'Enter your username or email and password to continue.'}
              {mode === 'register' && 'Start processing videos, audio, and frames in seconds.'}
              {mode === 'forgot' && 'Enter your account email to generate a reset token.'}
              {mode === 'reset' && 'Paste your reset token and choose a strong password.'}
            </p>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {infoMsg && (
            <div className="mb-4 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-700 dark:text-emerald-300 break-all">
              {infoMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-[#55515E] dark:text-gray-400 mb-1.5">
                  Username
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#55515E] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="studio_creator"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] bg-[#FAF9FC] dark:bg-[#141218] text-sm focus:outline-none focus:ring-2 focus:ring-[#A78BFA]"
                  />
                </div>
              </div>
            )}

            {(mode === 'register' || mode === 'forgot') && (
              <div>
                <label className="block text-xs font-medium text-[#55515E] dark:text-gray-400 mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#55515E] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] bg-[#FAF9FC] dark:bg-[#141218] text-sm focus:outline-none focus:ring-2 focus:ring-[#A78BFA]"
                  />
                </div>
              </div>
            )}

            {mode === 'login' && (
              <div>
                <label className="block text-xs font-medium text-[#55515E] dark:text-gray-400 mb-1.5">
                  User ID or Email
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#55515E] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="username or email"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] bg-[#FAF9FC] dark:bg-[#141218] text-sm focus:outline-none focus:ring-2 focus:ring-[#A78BFA]"
                  />
                </div>
              </div>
            )}

            {mode === 'reset' && (
              <div>
                <label className="block text-xs font-medium text-[#55515E] dark:text-gray-400 mb-1.5">
                  Reset Token
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#55515E] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    placeholder="Paste reset token"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] bg-[#FAF9FC] dark:bg-[#141218] text-sm focus:outline-none focus:ring-2 focus:ring-[#A78BFA]"
                  />
                </div>
              </div>
            )}

            {mode !== 'forgot' && (
              <div>
                <label className="block text-xs font-medium text-[#55515E] dark:text-gray-400 mb-1.5">
                  {mode === 'reset' ? 'New Password' : 'Password'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#55515E] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-11 py-2.5 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] bg-[#FAF9FC] dark:bg-[#141218] text-sm focus:outline-none focus:ring-2 focus:ring-[#A78BFA]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#55515E] hover:text-[#19171D] dark:text-gray-400"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {mode === 'register' && (
                  <p className="mt-1 text-[11px] text-[#55515E] dark:text-gray-400">
                    Min 8 characters with uppercase, lowercase, and a number.
                  </p>
                )}
              </div>
            )}

            {mode === 'login' && (
              <div className="flex items-center justify-between text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer text-[#55515E] dark:text-gray-300">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded accent-[#A78BFA]"
                  />
                  Remember me
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setInfoMsg('');
                    setMode('forgot');
                  }}
                  className="font-medium text-[#7C3AED] dark:text-[#C4B5FD] hover:underline"
                >
                  Forgot password?
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-[#A78BFA] hover:bg-[#8B5CF6] text-white font-medium text-sm flex items-center justify-center gap-2 shadow-xs transition disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Please wait...</span>
                </>
              ) : (
                <>
                  <span>
                    {mode === 'login' && 'Sign In'}
                    {mode === 'register' && 'Create Account'}
                    {mode === 'forgot' && 'Request Reset Token'}
                    {mode === 'reset' && 'Reset Password'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-[#E8E7ED] dark:border-[#2E2B38] space-y-3 text-center text-xs text-[#55515E] dark:text-gray-400">
            {mode === 'login' && (
              <div className="p-3 rounded-xl bg-[#FAF9FC] dark:bg-[#141218] border border-[#E8E7ED] dark:border-[#2E2B38] flex items-center justify-between gap-2 text-left">
                <div>
                  <p className="font-semibold text-[#19171D] dark:text-white">Default Demo Account</p>
                  <p className="text-[11px] mt-0.5">
                    ID: <code className="font-mono">demo@luminastudio.app</code> · Pass:{' '}
                    <code className="font-mono">Studio@1234</code>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIdentifier('demo@luminastudio.app');
                    setPassword('Studio@1234');
                  }}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-[#F3EEFF] text-[#7C3AED] dark:bg-[#2A223D] dark:text-[#C4B5FD] hover:opacity-90 shrink-0"
                >
                  Fill
                </button>
              </div>
            )}
            <div>
              {mode === 'login' ? (
                <>
                  New to Lumina Studio?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setInfoMsg('');
                      setMode('register');
                    }}
                    className="font-semibold text-[#7C3AED] dark:text-[#C4B5FD] hover:underline"
                  >
                    Create an account
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setInfoMsg('');
                      setMode('login');
                    }}
                    className="font-semibold text-[#7C3AED] dark:text-[#C4B5FD] hover:underline"
                  >
                    Back to sign in
                  </button>
                </>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
