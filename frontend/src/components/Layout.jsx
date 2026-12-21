import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LayoutDashboard, CheckSquare, Briefcase, FileText, LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { Logo, cx } from './ui';

const NAV = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/tasks', icon: CheckSquare, label: 'Tasks' },
  { to: '/applications', icon: Briefcase, label: 'Applications' },
  { to: '/templates', icon: FileText, label: 'Templates' },
];

function Nav({ onNavigate }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="flex flex-col h-full">
      <nav className="p-3 space-y-1 flex-1">
        {NAV.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            onClick={onNavigate}
            className={({ isActive }) => cx('flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
              isActive ? 'bg-brand/10 text-brand' : 'text-muted hover:text-fg hover:bg-surface-2')}
          >
            <Icon className="w-4 h-4" />{label}
          </NavLink>
        ))}
      </nav>
      <div className="p-3 border-t">
        <div className="px-3 py-2">
          <div className="text-sm font-medium truncate">{user?.name}</div>
          <div className="text-xs text-muted truncate">{user?.email}</div>
        </div>
        <button
          // Leave the protected area first, otherwise the auth guard redirects to /login
          onClick={async () => { navigate('/'); await logout(); }}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-muted hover:text-fg hover:bg-surface-2"
        >
          <LogOut className="w-4 h-4" />Log out
        </button>
      </div>
    </div>
  );
}

export default function Layout() {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-screen">
      <aside className="hidden md:flex fixed inset-y-0 left-0 w-60 flex-col border-r bg-surface/50">
        <div className="h-16 flex items-center px-6 border-b"><Logo /></div>
        <Nav />
      </aside>

      <header className="md:hidden sticky top-0 z-40 h-14 flex items-center justify-between px-4 border-b bg-bg/80 backdrop-blur">
        <Logo />
        <button onClick={() => setOpen(!open)} className="p-2 -mr-2 text-muted" aria-label="Toggle menu">
          {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </header>
      {open && (
        <div className="md:hidden fixed inset-0 top-14 z-30">
          <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <aside className="relative w-64 h-full bg-surface border-r animate-pop"><Nav onNavigate={() => setOpen(false)} /></aside>
        </div>
      )}

      <main className="md:pl-60">
        <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8"><Outlet /></div>
      </main>
    </div>
  );
}
