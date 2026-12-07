
import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { LogOut, Moon, Sun, CheckSquare } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, logout } = useAuth();
  const [dark, setDark] = useState(() => localStorage.getItem('theme') === 'dark');

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  }, [dark]);

  const roleBadgeColor = {
    Admin: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
    Manager: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
    User: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  };

  const navLinkClass = ({ isActive }) =>
    `px-3 py-1.5 rounded-md text-sm font-medium ${
      isActive
        ? 'bg-gray-100 text-gray-900 dark:bg-gray-800 dark:text-white'
        : 'text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white'
    }`;

  return (
    <header className="bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-2">
        <div className="flex items-center gap-4 sm:gap-6">
          <NavLink
            to="/"
            className="flex items-center gap-2 font-semibold text-gray-900 dark:text-white"
          >
            <CheckSquare className="w-5 h-5 text-blue-600" />
            <span>TaskFlow</span>
          </NavLink>

          {user?.role === 'Admin' && (
            <nav className="flex items-center gap-1">
              <NavLink to="/" end className={navLinkClass}>
                Tasks
              </NavLink>
              <NavLink to="/admin/users" className={navLinkClass}>
                Users
              </NavLink>
            </nav>
          )}
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {user && (
            <div className="flex items-center gap-2 text-sm">
              <span className="hidden sm:inline text-gray-700 dark:text-gray-300 font-medium">
                {user.name}
              </span>
              <span
                className={`px-2 py-0.5 rounded text-xs font-medium ${
                  roleBadgeColor[user.role] || ''
                }`}
              >
                {user.role}
              </span>
            </div>
          )}

          <button
            onClick={() => setDark((prev) => !prev)}
            title="Toggle theme"
            className="p-2 rounded-md border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            onClick={logout}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md text-sm font-medium text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </div>
    </header>
  );
}
