import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
import {
  CategoryDto,
  CreateCategoryRequest,
  UpdateCategoryRequest,
} from '../models/category.model';
import { API_BASE_URL, USE_MOCK_DATA } from './api.tokens';
import { buildHttpParams, createProblemError, MockDataStore } from './mock-data.store';

@Injectable({ providedIn: 'root' })
export class CategoryService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);
  private readonly useMockData = inject(USE_MOCK_DATA);
  private readonly store = inject(MockDataStore);

  getCategories(activeOnly?: boolean): Observable<CategoryDto[]> {
    if (!this.useMockData) {
      const params = buildHttpParams({ activeOnly });
      return this.http.get<CategoryDto[]>(`${this.baseUrl}/categories`, { params });
    }

    const filtered = activeOnly
      ? this.store.categories.filter((c) => c.isActive)
      : this.store.categories;
    return of(filtered.map((c) => this.store.enrichCategory(c)));
  }

  getActiveCategories(): Observable<CategoryDto[]> {
    return this.getCategories(true);
  }

  createCategory(request: CreateCategoryRequest): Observable<CategoryDto> {
    if (!this.useMockData) {
      return this.http.post<CategoryDto>(`${this.baseUrl}/categories`, request);
    }

    const nameTh = request.nameTh.trim();
    const nameEn = request.nameEn.trim();
    const validationError = this.validateCategoryPayload(nameTh, nameEn);
    if (validationError) {
      return validationError;
    }

    const created: CategoryDto = {
      id: this.store.generateId('cat'),
      nameTh,
      nameEn,
      isActive: request.isActive ?? true,
      taskCount: 0,
      createdAt: new Date().toISOString(),
    };

    this.store.categories = [...this.store.categories, created];
    return of(this.store.enrichCategory(created));
  }

  updateCategory(id: string, request: UpdateCategoryRequest): Observable<CategoryDto> {
    if (!this.useMockData) {
      return this.http.put<CategoryDto>(`${this.baseUrl}/categories/${id}`, request);
    }

    const index = this.store.categories.findIndex((c) => c.id === id);
    if (index === -1) {
      return createProblemError(404, 'ไม่พบหมวดหมู่', `ไม่พบหมวดหมู่รหัสอ้างอิง ${id}`);
    }

    const nameTh = request.nameTh.trim();
    const nameEn = request.nameEn.trim();
    const validationError = this.validateCategoryPayload(nameTh, nameEn, id);
    if (validationError) {
      return validationError;
    }

    const updated: CategoryDto = {
      ...this.store.categories[index],
      nameTh,
      nameEn,
      isActive: request.isActive,
      updatedAt: new Date().toISOString(),
    };

    this.store.categories = this.store.categories.map((c) => (c.id === id ? updated : c));
    return of(this.store.enrichCategory(updated));
  }

  toggleActive(
    category: Pick<CategoryDto, 'id' | 'nameTh' | 'nameEn'>,
    isActive: boolean,
  ): Observable<CategoryDto> {
    return this.updateCategory(category.id, {
      nameTh: category.nameTh,
      nameEn: category.nameEn,
      isActive,
    });
  }

  deleteCategory(id: string): Observable<void> {
    if (!this.useMockData) {
      return this.http.delete<void>(`${this.baseUrl}/categories/${id}`);
    }

    const existing = this.store.categories.find((c) => c.id === id);
    if (!existing) {
      return createProblemError(404, 'ไม่พบหมวดหมู่', `ไม่พบหมวดหมู่รหัสอ้างอิง ${id}`);
    }

    const enriched = this.store.enrichCategory(existing);
    if (enriched.taskCount > 0) {
      return createProblemError(
        409,
        'ไม่สามารถลบหมวดหมู่ได้',
        'หมวดหมู่ที่มีงานใช้อยู่ ห้ามลบ ให้ปิดใช้งานแทน',
      );
    }

    this.store.categories = this.store.categories.filter((c) => c.id !== id);
    return of(undefined);
  }

  private validateCategoryPayload(
    nameTh: string,
    nameEn: string,
    excludeId?: string,
  ): Observable<never> | null {
    const requiredErrors: Record<string, string[]> = {};
    if (!nameTh) {
      requiredErrors['nameTh'] = ['กรุณาระบุชื่อหมวดหมู่ภาษาไทย'];
    }
    if (!nameEn) {
      requiredErrors['nameEn'] = ['กรุณาระบุชื่อหมวดหมู่ภาษาอังกฤษ'];
    }
    if (Object.keys(requiredErrors).length > 0) {
      return createProblemError(400, 'ข้อมูลหมวดหมู่ไม่ถูกต้อง', 'กรุณากรอกข้อมูลให้ครบถ้วน', requiredErrors);
    }

    const duplicateErrors: Record<string, string[]> = {};
    const lowerTh = nameTh.toLowerCase();
    const lowerEn = nameEn.toLowerCase();

    if (
      this.store.categories.some(
        (c) => c.id !== excludeId && c.nameTh.trim().toLowerCase() === lowerTh,
      )
    ) {
      duplicateErrors['nameTh'] = ['ชื่อภาษาไทยนี้มีอยู่ในระบบแล้ว'];
    }
    if (
      this.store.categories.some(
        (c) => c.id !== excludeId && c.nameEn.trim().toLowerCase() === lowerEn,
      )
    ) {
      duplicateErrors['nameEn'] = ['ชื่อภาษาอังกฤษนี้มีอยู่ในระบบแล้ว'];
    }

    if (Object.keys(duplicateErrors).length > 0) {
      return createProblemError(409, 'ชื่อหมวดหมู่ซ้ำ', 'ชื่อหมวดหมู่ภาษาไทยหรืออังกฤษซ้ำกับที่มีอยู่', duplicateErrors);
    }

    return null;
  }
}
