export interface NavItem {
  readonly label: string;
  readonly route: string;
  readonly icon: string;
}

export const USER_NAV_ITEMS: readonly NavItem[] = [
  { label: 'วันนี้', route: '/today', icon: 'today' },
  { label: 'งานทั้งหมด', route: '/tasks', icon: 'checklist' },
] as const;

export const ADMIN_NAV_ITEMS: readonly NavItem[] = [
  { label: 'จัดการโครงการ', route: '/projects', icon: 'folder_open' },
  { label: 'หมวดหมู่งาน', route: '/categories', icon: 'category' },
  { label: 'จัดการผู้ใช้งาน', route: '/users', icon: 'manage_accounts' },
] as const;

export const MAIN_NAV_ITEMS: readonly NavItem[] = [
  ...USER_NAV_ITEMS,
  ...ADMIN_NAV_ITEMS,
] as const;
