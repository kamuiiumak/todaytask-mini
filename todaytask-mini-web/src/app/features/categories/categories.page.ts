import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSlideToggleChange, MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subscription } from 'rxjs';
import { CategoryService } from '../../core/api/category.service';
import { CATEGORY_RULES } from '../../core/config/task-rules';
import { I18nService, TranslatePipe } from '../../core/i18n';
import { CategoryDto } from '../../core/models/category.model';
import { ProblemDetails } from '../../core/models/common.model';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '../../shared/confirm-dialog/confirm-dialog.component';
import { EmptyStateComponent } from '../../shared/empty-state/empty-state.component';
import {
  CategoryDialogComponent,
  CategoryDialogData,
} from './category-dialog/category-dialog.component';

@Component({
  selector: 'app-categories-page',
  standalone: true,
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatSlideToggleModule,
    MatSnackBarModule,
    MatTableModule,
    MatTooltipModule,
    EmptyStateComponent,
    TranslatePipe,
  ],
  templateUrl: './categories.page.html',
  styleUrl: './categories.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CategoriesPage implements OnInit {
  private readonly categoryService = inject(CategoryService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);

  private activeLoadSub?: Subscription;

  protected readonly displayedColumns: readonly string[] = [
    'nameTh',
    'nameEn',
    'taskCount',
    'isActive',
    'actions',
  ];

  protected readonly categories = signal<CategoryDto[]>([]);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);
  /** id ของหมวดหมู่ที่กำลังบันทึกการสลับสถานะ (กันกดซ้ำระหว่างรอ API) */
  protected readonly togglingIds = signal<ReadonlySet<string>>(new Set());

  constructor() {
    this.destroyRef.onDestroy(() => this.activeLoadSub?.unsubscribe());
  }

  ngOnInit(): void {
    this.loadCategories();
  }

  /** C2: ลบได้เฉพาะเมื่อ taskCount === 0 */
  protected canDelete(category: CategoryDto): boolean {
    return CATEGORY_RULES.ALLOW_DELETE_ONLY_WHEN_ZERO_TASKS ? category.taskCount === 0 : true;
  }

  protected isToggling(id: string): boolean {
    return this.togglingIds().has(id);
  }

  protected loadCategories(): void {
    this.activeLoadSub?.unsubscribe();
    this.loading.set(true);
    this.errorMessage.set(null);

    this.activeLoadSub = this.categoryService.getCategories().subscribe({
      next: (items) => {
        this.categories.set(items);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.errorMessage.set('ไม่สามารถโหลดรายการหมวดหมู่ได้ กรุณาลองใหม่อีกครั้ง');
      },
    });
  }

  /** Slide toggle: บันทึกผ่าน API ทันที ถ้าล้มเหลวให้ rollback กลับค่าเดิม */
  protected onToggleActive(category: CategoryDto, event: MatSlideToggleChange): void {
    const nextValue = event.checked;
    const previousValue = category.isActive;

    if (nextValue === previousValue || this.isToggling(category.id)) {
      return;
    }

    this.setToggling(category.id, true);

    this.categoryService.toggleActive(category, nextValue).subscribe({
      next: (updated) => {
        this.categories.update((list) => list.map((c) => (c.id === updated.id ? updated : c)));
        this.setToggling(category.id, false);
        this.snackBar.open(
          `${nextValue ? 'เปิด' : 'ปิด'}ใช้งานหมวดหมู่ "${updated.nameTh}" แล้ว`,
          'ปิด',
          { duration: 2500 },
        );
      },
      error: (err: unknown) => {
        // rollback: คืนค่า toggle กลับเป็นค่าเดิมที่เซิร์ฟเวอร์ยังเก็บอยู่
        event.source.checked = previousValue;
        this.setToggling(category.id, false);
        this.snackBar.open(this.extractMessage(err, 'ไม่สามารถเปลี่ยนสถานะหมวดหมู่ได้'), 'ปิด', {
          duration: 4000,
        });
      },
    });
  }

  protected openCreateDialog(): void {
    const ref = this.dialog.open<CategoryDialogComponent, CategoryDialogData, CategoryDto>(
      CategoryDialogComponent,
      { width: '480px', maxWidth: '95vw', data: { mode: 'create' } },
    );

    ref.afterClosed().subscribe((created) => {
      if (created) {
        this.snackBar.open(`เพิ่มหมวดหมู่ "${created.nameTh}" เรียบร้อยแล้ว`, 'ปิด', {
          duration: 3000,
        });
        this.loadCategories();
      }
    });
  }

  protected openEditDialog(category: CategoryDto): void {
    const ref = this.dialog.open<CategoryDialogComponent, CategoryDialogData, CategoryDto>(
      CategoryDialogComponent,
      { width: '480px', maxWidth: '95vw', data: { mode: 'edit', category } },
    );

    ref.afterClosed().subscribe((updated) => {
      if (updated) {
        this.snackBar.open(`แก้ไขหมวดหมู่ "${updated.nameTh}" เรียบร้อยแล้ว`, 'ปิด', {
          duration: 3000,
        });
        this.loadCategories();
      }
    });
  }

  protected confirmDelete(category: CategoryDto): void {
    if (!this.canDelete(category)) {
      return;
    }

    const ref = this.dialog.open<ConfirmDialogComponent, ConfirmDialogData, boolean>(
      ConfirmDialogComponent,
      {
        width: '420px',
        maxWidth: '95vw',
        data: {
          title: this.i18n.t('categories.confirmDeleteTitle'),
          message: this.i18n.t('categories.confirmDeleteMsg', {
            nameTh: category.nameTh,
            nameEn: category.nameEn,
          }),
          confirmText: this.i18n.t('common.delete'),
          cancelText: this.i18n.t('common.cancel'),
          destructive: true,
          icon: 'delete_outline',
        },
      },
    );

    ref.afterClosed().subscribe((confirmed) => {
      if (confirmed === true) {
        this.deleteCategory(category);
      }
    });
  }

  private deleteCategory(category: CategoryDto): void {
    this.categoryService.deleteCategory(category.id).subscribe({
      next: () => {
        this.snackBar.open(`ลบหมวดหมู่ "${category.nameTh}" เรียบร้อยแล้ว`, 'ปิด', {
          duration: 3000,
        });
        this.loadCategories();
      },
      error: (err: unknown) => {
        this.snackBar.open(this.extractMessage(err, 'ไม่สามารถลบหมวดหมู่ได้'), 'ปิด', {
          duration: 4000,
        });
      },
    });
  }

  private setToggling(id: string, busy: boolean): void {
    this.togglingIds.update((current) => {
      const next = new Set(current);
      if (busy) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }

  private extractMessage(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      const problem = err.error as ProblemDetails | undefined;
      return problem?.detail ?? problem?.title ?? fallback;
    }
    return fallback;
  }
}
