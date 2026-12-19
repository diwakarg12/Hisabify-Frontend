import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { logout } from '../../../redux/authSlice';
import { getReceivedRequests } from '../../../redux/requestSlice';
import Logo from '../Primitives/Logo';
import Button from '../Primitives/Button';
// Dialogs load the first time they are opened (#9); the QR library only with the scanner.
import { RequestDailog, NotificationDialog, ScanAndPayModal } from '../Lazy/LazyModals';
import usePolling from '../../../helpers/usePolling';
import { FaBell, FaUserPlus, FaSignOutAlt, FaMoon, FaSun, FaChartPie, FaQrcode } from 'react-icons/fa';
import { cldThumb } from '../../../helpers/cloudinaryUrl';
import { fetchNotificationCounts } from '../../../redux/notificationSlice';
import { useTheme } from '../../../theme/useTheme';

export const Header = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();

  const { isAuthenticated, user } = useSelector((state) => state.auth);
  const [openRequests, setOpenRequests] = useState(false);
  const [openNotifications, setOpenNotifications] = useState(false);
  const [openScanPay, setOpenScanPay] = useState(false);
  const unreadNotifs = useSelector((state) => state.notification.unreadCount);
  const pendingInvites = useSelector((state) => state.notification.pendingInvites);
  const live = useSelector((state) => state.notification.live);
  const { theme, setPref: setThemePref } = useTheme();
  const isDarkMode = theme === 'dark';

  // Badges: unread notifications and pending invitations, every 30 s while
  // the tab is visible (#9); every 5 min while live updates are connected,
  // which refresh them at once on each signal (#13).
  usePolling(
    () => dispatch(fetchNotificationCounts()),
    live ? 5 * 60 * 1000 : 30000,
    { enabled: Boolean(isAuthenticated) }
  );

  // An explicit light/dark choice, remembered on this device (#11). Settings also offers "System".
  const toggleDarkMode = () => setThemePref(isDarkMode ? 'light' : 'dark');

  const handleLogout = async () => {
    await dispatch(logout()).unwrap();
    navigate('/');
  };

  const getPageTitle = () => {
    const path = location.pathname;
    if (path === '/dashboard') return 'Dashboard';
    if (path === '/myexpense') return 'Personal expenses';
    if (path === '/teamlist') return 'Group expenses';
    if (path.startsWith('/group-expense')) return 'Group expenses';
    if (path === '/lend-borrow') return 'Lend & Borrow';
    if (path === '/setting') return 'Settings';
    if (path === '/contact') return 'Contact us';
    if (path === '/profile') return 'Profile';
    return '';
  };

  return (
    <header className="h-16 bg-[var(--surface-1)] border-b border-[var(--border)] px-4 md:px-6 flex items-center justify-between shadow-sm sticky top-0 z-40">
      {/* Brand Logo - ALWAYS links to / (Home page) */}
      <Link to="/" className="flex items-center" title="HisabiFY Home">
        <Logo size="md" />
      </Link>

      {/* Center Page Title */}
      <div className="hidden sm:block text-center flex-1">
        <h1 className="text-base font-semibold text-[var(--text-primary)]">{getPageTitle()}</h1>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Dark Mode Toggle */}
        <button
          onClick={toggleDarkMode}
          className="w-9 h-9 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--surface-2)] transition-colors"
          aria-label={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          title={isDarkMode ? 'Light mode' : 'Dark mode'}
        >
          {isDarkMode ? <FaSun className="w-4 h-4 text-amber-400" /> : <FaMoon className="w-4 h-4" />}
        </button>

        {isAuthenticated ? (
          <>
            {/* Scan & Pay Button */}
            <button
              onClick={() => setOpenScanPay(true)}
              className="h-9 px-2.5 sm:px-3 rounded-lg bg-gradient-to-r from-[var(--brand)] to-[var(--brand-hover)] text-white font-bold text-xs flex items-center gap-1.5 shadow-sm hover:opacity-95 transition-all"
              title="Scan & Pay via UPI"
            >
              <FaQrcode className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Scan & Pay</span>
            </button>
            <ScanAndPayModal open={openScanPay} onClose={() => setOpenScanPay(false)} />

            {/* Invitations / Requests */}
            <button
              onClick={() => {
                setOpenRequests(true);
                dispatch(getReceivedRequests());
              }}
              title="Group invitations"
              aria-label={pendingInvites > 0 ? `Group invitations, ${pendingInvites} pending` : 'Group invitations'}
              className="relative w-9 h-9 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text-primary)] flex items-center justify-center hover:border-[var(--brand)] transition-all"
            >
              <FaUserPlus className="w-4 h-4" />
              {pendingInvites > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-[10px] font-extrabold rounded-full flex items-center justify-center">
                  {pendingInvites > 9 ? '9+' : pendingInvites}
                </span>
              )}
            </button>
            <RequestDailog open={openRequests} onClose={() => setOpenRequests(false)} />

            {/* Notifications */}
            <button
              onClick={() => setOpenNotifications(true)}
              aria-label={unreadNotifs > 0 ? `Notifications, ${unreadNotifs} unread` : 'Notifications'}
              className="relative w-9 h-9 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text-primary)] flex items-center justify-center hover:border-[var(--brand)] transition-all"
              title="Notifications"
            >
              <FaBell className="w-4 h-4" />
              {unreadNotifs > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-[10px] font-extrabold rounded-full flex items-center justify-center animate-pulse">
                  {unreadNotifs > 9 ? '9+' : unreadNotifs}
                </span>
              )}
            </button>
            <NotificationDialog
              open={openNotifications}
              onClose={() => setOpenNotifications(false)}
              onOpenRequests={() => {
                setOpenNotifications(false);
                setOpenRequests(true);
                dispatch(getReceivedRequests());
              }}
            />

            {/* Profile Avatar */}
            <Link
              to="/profile"
              className="w-9 h-9 rounded-full border-2 border-[var(--brand)] overflow-hidden shadow-sm flex items-center justify-center bg-[var(--surface-2)] text-[var(--brand)] font-bold text-sm hover:opacity-90"
              title="Profile"
            >
              {user?.profile ? (
                <img src={cldThumb(user.profile, 96)} alt={user.firstName} className="w-full h-full object-cover" />
              ) : (
                user?.firstName?.[0] || 'U'
              )}
            </Link>

            {/* Logout button (Desktop only, hidden on mobile phone screens) */}
            <button
              onClick={handleLogout}
              className="hidden md:flex w-9 h-9 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text-secondary)] items-center justify-center hover:text-[var(--negative)] hover:border-[var(--negative)] transition-all shrink-0"
              title="Log out"
              aria-label="Log out"
            >
              <FaSignOutAlt className="w-4 h-4" />
            </button>
          </>
        ) : (
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => navigate('/login')}>
              Log in
            </Button>
            <Button size="sm" variant="primary" onClick={() => navigate('/login')}>
              Get started
            </Button>
          </div>
        )}
      </div>
    </header>
  );
};

export default Header;
