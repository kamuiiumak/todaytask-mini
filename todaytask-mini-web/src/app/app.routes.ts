import { Routes } from '@angular/router';
import { adminGuard, authGuard, guestGuard } from './core/auth/auth.guards';
import { ShellComponent } from './layout/shell/shell.component';

export const routes: Routes = [
  {
    path: 'login',
    title: 'เข้าสู่ระบบ | TodayTask Mini',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/login/login.page').then((m) => m.LoginPage),
  },
  {
    path: 'register',
    title: 'สมัครสมาชิก | TodayTask Mini',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/register/register.page').then((m) => m.RegisterPage),
  },
  {
    path: '',
    component: ShellComponent,
    canActivate: [authGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'today',
      },
      {
        path: 'today',
        title: 'วันนี้ | TodayTask Mini',
        loadComponent: () => import('./features/today/today.page').then((m) => m.TodayPage),
      },
      {
        path: 'tasks',
        title: 'งานทั้งหมด | TodayTask Mini',
        loadComponent: () => import('./features/tasks/tasks.page').then((m) => m.TasksPage),
      },
      {
        path: 'projects',
        title: 'จัดการโครงการ | TodayTask Mini',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/projects/projects.page').then((m) => m.ProjectsPage),
      },
      {
        path: 'categories',
        title: 'หมวดหมู่งาน | TodayTask Mini',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/categories/categories.page').then((m) => m.CategoriesPage),
      },
      {
        path: 'users',
        title: 'จัดการผู้ใช้งาน | TodayTask Mini',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/users/users.page').then((m) => m.UsersPage),
      },
      {
        path: 'support-requests',
        title: 'คำขอช่วยเหลือ | TodayTask Mini',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/support-requests/support-requests.page').then(
            (m) => m.SupportRequestsPage,
          ),
      },
    ],
  },
  {
    path: '**',
    redirectTo: 'today',
  },
];
