import { useState } from 'react';
import { Menu, Moon, Plus, Settings as SettingsIcon, LogOut, Sun } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useTheme } from '../../hooks/useTheme.js';
import { NAV_ITEMS } from '../../lib/navigation.js';
import Avatar from '../common/Avatar.jsx';
import { LogoMark } from '../common/Logo.jsx';
import { Button } from '../ui/button.jsx';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu.jsx';
import TaskForm from '../task/TaskForm.jsx';
import ApiStatus from './ApiStatus.jsx';
import GlobalSearch from './GlobalSearch.jsx';
import Notifications from './Notifications.jsx';

function usePageTitle() {
  const { pathname } = useLocation();
  const match = NAV_ITEMS.find(({ to, end }) => (end ? pathname === to : pathname.startsWith(to)));
  if (pathname.startsWith('/settings')) return 'Settings';
  return match?.label ?? 'Smart Task Maker';
}

function UserMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="h-10 gap-2 rounded-full p-1 pr-1 sm:pr-2.5"
          aria-label="Open profile menu"
        >
          <Avatar avatar={user.avatar} name={user.name} className="size-7" />
          <span className="hidden max-w-28 truncate text-[13px] font-medium sm:inline">
            {user.name}
          </span>
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-60">
        <div className="flex items-center gap-2.5 px-2.5 py-2">
          <Avatar avatar={user.avatar} name={user.name} className="size-9 text-[13px]" />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{user.name}</p>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{user.email}</p>
          </div>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => navigate('/settings')}>
          <SettingsIcon className="size-4 text-muted-foreground" />
          Settings
        </DropdownMenuItem>
        <DropdownMenuItem
          className="text-destructive focus:bg-destructive/10 focus:text-destructive"
          onSelect={() => logout.mutate()}
        >
          <LogOut className="size-4" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default function Topbar({ onOpenMobile }) {
  const { theme, toggle } = useTheme();
  const title = usePageTitle();
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-2 border-b border-border/70 bg-background/85 px-3 backdrop-blur-md md:px-6">
      <Button
        variant="ghost"
        size="icon"
        className="md:hidden"
        onClick={onOpenMobile}
        aria-label="Open navigation"
      >
        <Menu />
      </Button>

      <Link
        to="/"
        aria-label="Smart Task Maker home"
        className="flex size-9 shrink-0 items-center justify-center rounded-lg md:hidden"
      >
        <LogoMark className="size-7" />
      </Link>

      <h2 className="hidden truncate text-[13px] font-medium text-muted-foreground lg:block">
        {title}
      </h2>

      <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-1.5 sm:flex-none sm:gap-2">
        <div className="hidden w-full max-w-64 md:block">
          <GlobalSearch />
        </div>

        <Button
          size="sm"
          onClick={() => setQuickAddOpen(true)}
          aria-label="New task"
          className="h-9 gap-1.5 px-2.5 shadow-sm sm:px-3.5"
        >
          <Plus />
          <span className="hidden lg:inline">New task</span>
        </Button>

        <div className="hidden lg:block">
          <ApiStatus />
        </div>

        <Button
          variant="ghost"
          size="icon"
          onClick={toggle}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
          className="text-muted-foreground hover:text-foreground"
        >
          {theme === 'dark' ? <Sun /> : <Moon />}
        </Button>

        <Notifications />
        <UserMenu />
      </div>

      <TaskForm open={quickAddOpen} task={null} onOpenChange={setQuickAddOpen} />
    </header>
  );
}
