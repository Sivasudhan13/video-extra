import { useEffect, useState } from 'react';
import { User, Lock, Moon, Sun, Cpu, HardDrive, Save, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { authService, audioService } from '../services/studioService';
import { formatBytes } from '../utils/formatters';

export default function Settings() {
  const { user, stats, refreshUser } = useAuth();
  const { darkMode, toggleDarkMode } = useTheme();
  const toast = useToast();

  const [username, setUsername] = useState(user?.username || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [capabilities, setCapabilities] = useState(null);

  useEffect(() => {
    setUsername(user?.username || '');
    audioService
      .getCapabilities()
      .then(setCapabilities)
      .catch(() => {});
  }, [user]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await authService.updateProfile({
        username,
        ...(newPassword ? { currentPassword, newPassword } : {}),
      });
      await refreshUser();
      setCurrentPassword('');
      setNewPassword('');
      toast.success('Profile settings updated.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#19171D] dark:text-white">Settings</h1>
        <p className="mt-1 text-sm text-[#55515E] dark:text-gray-400">
          Manage your profile, appearance, storage, and processing engine capabilities.
        </p>
      </div>

      {/* Appearance */}
      <section className="bg-white dark:bg-[#19171D] rounded-2xl border border-[#E8E7ED] dark:border-[#2E2B38] p-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-[#F3EEFF] dark:bg-[#2A223D] text-[#7C3AED] dark:text-[#C4B5FD]">
            {darkMode ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
          </div>
          <div>
            <h2 className="text-sm font-semibold">Appearance</h2>
            <p className="text-xs text-[#55515E] dark:text-gray-400">
              Toggle between light lavender and dark studio mode.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleDarkMode}
          className="px-4 py-2 rounded-xl text-xs font-medium border border-[#E8E7ED] dark:border-[#2E2B38] hover:border-[#A78BFA] transition"
        >
          {darkMode ? 'Switch to Light' : 'Switch to Dark'}
        </button>
      </section>

      {/* Profile Management */}
      <form
        onSubmit={handleSaveProfile}
        className="bg-white dark:bg-[#19171D] rounded-2xl border border-[#E8E7ED] dark:border-[#2E2B38] p-6 space-y-4"
      >
        <div className="flex items-center gap-2">
          <User className="w-4.5 h-4.5 text-[#A78BFA]" />
          <h2 className="text-base font-semibold">Profile & Security</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#55515E] dark:text-gray-400 mb-1.5">
              Username
            </label>
            <input
              type="text"
              required
              minLength={3}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] bg-[#FAF9FC] dark:bg-[#141218] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#55515E] dark:text-gray-400 mb-1.5">
              Email (read-only)
            </label>
            <input
              type="email"
              disabled
              value={user?.email || ''}
              className="w-full px-3.5 py-2 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] bg-gray-50 dark:bg-[#141218] text-sm opacity-70"
            />
          </div>
        </div>

        <div className="pt-2 border-t border-[#E8E7ED] dark:border-[#2E2B38] grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#55515E] dark:text-gray-400 mb-1.5">
              Current Password (to change password)
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#55515E] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] bg-[#FAF9FC] dark:bg-[#141218] text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#55515E] dark:text-gray-400 mb-1.5">
              New Password
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min 8 chars, mixed case + number"
              className="w-full px-3.5 py-2 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] bg-[#FAF9FC] dark:bg-[#141218] text-sm"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-medium bg-[#A78BFA] hover:bg-[#8B5CF6] text-white transition disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>Save Changes</span>
          </button>
        </div>
      </form>

      {/* Storage & Engine Capabilities */}
      <section className="bg-white dark:bg-[#19171D] rounded-2xl border border-[#E8E7ED] dark:border-[#2E2B38] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Cpu className="w-4.5 h-4.5 text-[#A78BFA]" />
          <h2 className="text-base font-semibold">Storage & Processing Engine</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-xl bg-[#FAF9FC] dark:bg-[#24212B] border border-[#E8E7ED] dark:border-[#2E2B38]">
            <p className="font-medium text-[#55515E] dark:text-gray-400 flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5 text-[#A78BFA]" />
              Storage Consumption
            </p>
            <p className="mt-1 text-base font-bold text-[#19171D] dark:text-white">
              {formatBytes(stats.storageUsedBytes)} across {stats.projectCount} projects
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#FAF9FC] dark:bg-[#24212B] border border-[#E8E7ED] dark:border-[#2E2B38]">
            <p className="font-medium text-[#55515E] dark:text-gray-400">AI Vocal Separation</p>
            <p className="mt-1 text-sm font-semibold text-[#19171D] dark:text-white">
              {capabilities?.vocalSeparation?.available
                ? `Enabled (${capabilities.vocalSeparation.provider})`
                : 'Disabled (Not Configured)'}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
