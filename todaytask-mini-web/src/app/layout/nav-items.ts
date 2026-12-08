export interface NavItem {
  readonly label: string;
  readonly route: string;
  readonly icon: string;
}

export const MAIN_NAV_ITEMS: readonly NavItem[] = [
  { label: 'วันนี้', route: '/today', icon: 'today' },
  { label: 'งานทั้งหมด', route: '/tasks', icon: 'checklist' },
  { label: 'จัดการโครงการ', route: '/projects', icon: 'folder_open' },
  { label: 'หมวดหมู่งาน', route: '/categories', icon: 'category' },
] as const;
