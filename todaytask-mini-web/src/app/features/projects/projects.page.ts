import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subscription } from 'rxjs';
import { ProjectService } from '../../core/api/project.service';
import { ProjectDto, ProjectStatus } from '../../core/models/project.model';
import { EmptyStateComponent } from '../../shared/empty-state/empty-state.component';
import {
  ProjectDialogComponent,
  ProjectDialogData,
} from './project-dialog/project-dialog.component';
import { PROJECT_STATUS_META, PROJECT_STATUS_OPTIONS, ProjectStatusMeta } from './project-status';

@Component({
  selector: 'app-projects-page',
  standalone: true,
  imports: [
    DecimalPipe,
    MatButtonModule,
    MatButtonToggleModule,
    MatDialogModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    MatTableModule,
    MatTooltipModule,
    EmptyStateComponent,
  ],
  templateUrl: './projects.page.html',
  styleUrl: './projects.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectsPage implements OnInit {
  private readonly projectService = inject(ProjectService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  private activeLoadSub?: Subscription;

  protected readonly displayedColumns: readonly string[] = [
    'color',
    'code',
    'name',
    'status',
    'taskCount',
    'totalHours',
    'actions',
  ];

  protected readonly statusOptions = PROJECT_STATUS_OPTIONS;

  protected readonly selectedStatus = signal<ProjectStatus | ''>('');
  protected readonly projects = signal<ProjectDto[]>([]);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.activeLoadSub?.unsubscribe();
    });
  }

  ngOnInit(): void {
    this.loadProjects();
  }

  protected getStatusMeta(status: ProjectStatus): ProjectStatusMeta {
    return PROJECT_STATUS_META[status];
  }

  protected loadProjects(): void {
    this.activeLoadSub?.unsubscribe();
    this.loading.set(true);
    this.errorMessage.set(null);

    this.activeLoadSub = this.projectService.getProjects(this.selectedStatus()).subscribe({
      next: (items) => {
        this.projects.set(items);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.errorMessage.set('ไม่สามารถโหลดรายการโครงการได้ กรุณาลองใหม่อีกครั้ง');
      },
    });
  }

  protected onStatusFilterChange(status: ProjectStatus | ''): void {
    if (this.selectedStatus() === status) {
      return;
    }
    this.selectedStatus.set(status);
    this.loadProjects();
  }

  protected openCreateDialog(): void {
    const dialogRef = this.dialog.open<ProjectDialogComponent, ProjectDialogData, ProjectDto>(
      ProjectDialogComponent,
      {
        width: '480px',
        maxWidth: '95vw',
        data: { mode: 'create' },
      },
    );

    dialogRef.afterClosed().subscribe((created) => {
      if (created) {
        this.snackBar.open(`เพิ่มโครงการ ${created.code} เรียบร้อยแล้ว`, 'ปิด', {
          duration: 3000,
        });
        this.loadProjects();
      }
    });
  }

  protected openEditDialog(project: ProjectDto): void {
    const dialogRef = this.dialog.open<ProjectDialogComponent, ProjectDialogData, ProjectDto>(
      ProjectDialogComponent,
      {
        width: '480px',
        maxWidth: '95vw',
        data: { mode: 'edit', project },
      },
    );

    dialogRef.afterClosed().subscribe((updated) => {
      if (updated) {
        this.snackBar.open(`แก้ไขโครงการ ${updated.code} เรียบร้อยแล้ว`, 'ปิด', {
          duration: 3000,
        });
        this.loadProjects();
      }
    });
  }
}
