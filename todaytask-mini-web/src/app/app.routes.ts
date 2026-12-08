import { Routes } from '@angular/router';

export const routes: Routes = [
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
    loadComponent: () => import('./features/projects/projects.page').then((m) => m.ProjectsPage),
  },
  {
    path: 'categories',
    title: 'หมวดหมู่งาน | TodayTask Mini',
    loadComponent: () =>
      import('./features/categories/categories.page').then((m) => m.CategoriesPage),
  },
  {
    path: '**',
    redirectTo: 'today',
  },
];
