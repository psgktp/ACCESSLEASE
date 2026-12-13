import {
  LayoutDashboard,
  ClipboardList,
  KeyRound,
  Database,
  Users,
  ScrollText,
  UserCog,
  FolderOpen,
  TerminalSquare,
  History,
} from 'lucide-react';

export const ADMIN_NAV_ITEMS = [
  { to: '/admin/overview', label: 'Overview', icon: LayoutDashboard },
  { to: '/admin/requests', label: 'Access Requests', icon: ClipboardList },
  { to: '/admin/leases', label: 'Leases', icon: KeyRound },
  { to: '/admin/resources', label: 'Resource Management', icon: Database },
  { to: '/admin/users', label: 'User Management', icon: Users },
  { to: '/admin/audit-logs', label: 'Audit Logs', icon: ScrollText },
  { to: '/admin/profile', label: 'Profile & Settings', icon: UserCog },
];

export const DEVELOPER_NAV_ITEMS = [
  { to: '/developer/overview', label: 'Overview', icon: LayoutDashboard },
  { to: '/developer/resources', label: 'Resource Catalog', icon: FolderOpen },
  { to: '/developer/requests', label: 'My Requests', icon: ClipboardList },
  { to: '/developer/leases', label: 'My Leases', icon: KeyRound },
  { to: '/developer/workspace', label: 'Protected Workspace', icon: TerminalSquare },
  { to: '/developer/history', label: 'Access History', icon: History },
  { to: '/developer/profile', label: 'Profile & Settings', icon: UserCog },
];

export function getNavItemsForRole(role) {
  if (role === 'ADMIN') return ADMIN_NAV_ITEMS;
  if (role === 'DEVELOPER') return DEVELOPER_NAV_ITEMS;
  return [];
}
