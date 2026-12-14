import { TranslationKey } from '../core/i18n';

export interface NavItem {
  readonly label: string;
  readonly labelKey: TranslationKey;
  readonly route: string;
  readonly icon: string;
}

export const USER_NAV_ITEMS: readonly NavItem[] = [
  { label: 'วันนี้', labelKey: 'nav.today', route: '/today', icon: 'today' },
  { label: 'งานทั้งหมด', labelKey: 'nav.tasks', route: '/tasks', icon: 'checklist' },
] as const;

export const ADMIN_NAV_ITEMS: readonly NavItem[] = [
  { label: 'จัดการโครงการ', labelKey: 'nav.projects', route: '/projects', icon: 'folder_open' },
  { label: 'หมวดหมู่งาน', labelKey: 'nav.categories', route: '/categories', icon: 'category' },
  { label: 'จัดการผู้ใช้งาน', labelKey: 'nav.users', route: '/users', icon: 'manage_accounts' },
  {
    label: 'คำขอช่วยเหลือ',
    labelKey: 'nav.supportRequests',
    route: '/support-requests',
    icon: 'support_agent',
  },
] as const;

export const MAIN_NAV_ITEMS: readonly NavItem[] = [
  ...USER_NAV_ITEMS,
  ...ADMIN_NAV_ITEMS,
] as const;
