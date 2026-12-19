import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  AudioWaveform,
  Images,
  FolderKanban,
  Settings,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
  Sparkles,
  HardDrive,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useSocket } from '../../context/SocketContext';
import { formatBytes } from '../../utils/formatters';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/vocal-remover', label: 'Vocal Remover', icon: AudioWaveform },
  { to: '/frame-extractor', label: 'Frame Extractor', icon: Images },
  { to: '/projects', label: 'My Projects', icon: FolderKanban },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function AppLayout({ children }) {
  const { user, stats, logout } = useAuth();
  const { darkMode, toggleDarkMode } = useTheme();
  const { connected } = useSocket();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="px-5 py-5 flex items-center gap-3 border-b border-[#E8E7ED] dark:border-[#25222D]">
        <div className="w-9 h-9 rounded-xl bg-[#A78BFA] flex items-center justify-center text-white shadow-sm">
          <Sparkles className="w-5 h-5" />
        </div>
        <div>
          <span className="font-bold text-base tracking-tight text-[#19171D] dark:text-white block leading-none">
            Lumina Studio
          </span>
          <span className="text-[11px] text-[#55515E] dark:text-gray-400">
            Video Processing
          </span>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-[#F3EEFF] text-[#7C3AED] dark:bg-[#2A223D] dark:text-[#C4B5FD]'
                    : 'text-[#55515E] dark:text-gray-400 hover:bg-[#FAF9FC] dark:hover:bg-[#1F1C26] hover:text-[#19171D] dark:hover:text-white'
                }`
              }
            >
              <Icon className="w-4.5 h-4.5 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="p-4 border-t border-[#E8E7ED] dark:border-[#25222D] space-y-3">
        <div className="p-3 rounded-xl bg-[#FAF9FC] dark:bg-[#1F1C26] border border-[#E8E7ED] dark:border-[#2E2B38]">
          <div className="flex items-center justify-between text-xs text-[#55515E] dark:text-gray-400 mb-1.5">
            <span className="flex items-center gap-1.5 font-medium">
              <HardDrive className="w-3.5 h-3.5 text-[#A78BFA]" />
              Storage Used
            </span>
            <span className="font-semibold text-[#19171D] dark:text-white">
              {formatBytes(stats.storageUsedBytes)}
            </span>
          </div>
          <div className="w-full h-1.5 bg-[#E8E7ED] dark:bg-[#2E2B38] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#A78BFA] rounded-full transition-all"
              style={{
                width: `${Math.min(100, Math.max(4, ((stats.storageUsedBytes || 0) / (2 * 1024 * 1024 * 1024)) * 100))}%`,
              }}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-[#55515E] dark:text-gray-400">
            {stats.projectCount} active project{stats.projectCount === 1 ? '' : 's'}
          </p>
        </div>

        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition"
        >
          <LogOut className="w-4.5 h-4.5" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#FAF9FC] dark:bg-[#111015] text-[#19171D] dark:text-white">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 bg-white dark:bg-[#17151C] border-r border-[#E8E7ED] dark:border-[#25222D] sticky top-0 h-screen">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-68 max-w-[85vw] bg-white dark:bg-[#17151C] h-full shadow-xl z-10">
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-[#55515E] hover:bg-[#FAF9FC] dark:text-gray-400"
            >
              <X className="w-5 h-5" />
            </button>
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white/90 dark:bg-[#17151C]/90 backdrop-blur-md border-b border-[#E8E7ED] dark:border-[#25222D] px-4 sm:px-6 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] text-[#19171D] dark:text-white"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-xs font-medium px-2.5 py-1 rounded-full bg-[#FAF9FC] dark:bg-[#24212B] border border-[#E8E7ED] dark:border-[#2E2B38]">
              <span
                className={`w-2 h-2 rounded-full ${
                  connected ? 'bg-emerald-500' : 'bg-amber-400'
                }`}
              />
              <span className="text-[#55515E] dark:text-gray-300">
                {connected ? 'Live Engine Connected' : 'Connecting Engine...'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={toggleDarkMode}
              className="p-2 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] text-[#55515E] dark:text-gray-300 hover:bg-[#FAF9FC] dark:hover:bg-[#24212B] transition"
              title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {darkMode ? <Sun className="w-4.5 h-4.5" /> : <Moon className="w-4.5 h-4.5" />}
            </button>

            <div className="flex items-center gap-2.5 pl-2 border-l border-[#E8E7ED] dark:border-[#25222D]">
              <div className="w-8 h-8 rounded-full bg-[#F3EEFF] dark:bg-[#2A223D] text-[#7C3AED] dark:text-[#C4B5FD] flex items-center justify-center font-semibold text-sm">
                {(user?.username || 'U').charAt(0).toUpperCase()}
              </div>
              <div className="hidden sm:block text-left">
                <p className="text-sm font-medium leading-none text-[#19171D] dark:text-white">
                  {user?.username}
                </p>
                <p className="text-[11px] text-[#55515E] dark:text-gray-400 mt-0.5">
                  {user?.email}
                </p>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
