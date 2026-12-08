import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
import { PROJECT_RULES } from '../config/task-rules';
import {
  CreateProjectRequest,
  ProjectDto,
  ProjectStatus,
  UpdateProjectRequest,
} from '../models/project.model';
import { API_BASE_URL, USE_MOCK_DATA } from './api.tokens';
import { buildHttpParams, createProblemError, MockDataStore } from './mock-data.store';

@Injectable({ providedIn: 'root' })
export class ProjectService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);
  private readonly useMockData = inject(USE_MOCK_DATA);
  private readonly store = inject(MockDataStore);

  getProjects(status?: ProjectStatus | ''): Observable<ProjectDto[]> {
    if (!this.useMockData) {
      const params = buildHttpParams({ status });
      return this.http.get<ProjectDto[]>(`${this.baseUrl}/projects`, { params });
    }

    const filtered = status
      ? this.store.projects.filter((p) => p.status === status)
      : this.store.projects;
    return of(filtered.map((p) => this.store.enrichProject(p)));
  }

  getActiveProjects(): Observable<ProjectDto[]> {
    return this.getProjects('active');
  }

  getProjectById(id: string): Observable<ProjectDto> {
    if (!this.useMockData) {
      return this.http.get<ProjectDto>(`${this.baseUrl}/projects/${id}`);
    }

    const project = this.store.projects.find((p) => p.id === id);
    if (!project) {
      return createProblemError(404, 'ไม่พบโครงการ', `ไม่พบโครงการรหัสอ้างอิง ${id}`);
    }
    return of(this.store.enrichProject(project));
  }

  createProject(request: CreateProjectRequest): Observable<ProjectDto> {
    if (!this.useMockData) {
      return this.http.post<ProjectDto>(`${this.baseUrl}/projects`, {
        ...request,
        code: request.code.trim().toUpperCase(),
      });
    }

    const normalizedCode = request.code.trim().toUpperCase();
    const validationError = this.validateProjectPayload(normalizedCode, request.name);
    if (validationError) {
      return validationError;
    }

    const duplicate = this.store.projects.some((p) => p.code === normalizedCode);
    if (duplicate) {
      return createProblemError(409, 'รหัสโครงการซ้ำ', 'รหัสโครงการนี้ถูกใช้งานแล้ว', {
        code: ['รหัสโครงการนี้ถูกใช้งานแล้ว'],
      });
    }

    const created: ProjectDto = {
      id: this.store.generateId('proj'),
      code: normalizedCode,
      name: request.name.trim(),
      color: request.color,
      status: request.status,
      taskCount: 0,
      totalHours: 0,
      createdAt: new Date().toISOString(),
    };

    this.store.projects = [...this.store.projects, created];
    return of(this.store.enrichProject(created));
  }

  updateProject(id: string, request: UpdateProjectRequest): Observable<ProjectDto> {
    if (!this.useMockData) {
      return this.http.put<ProjectDto>(`${this.baseUrl}/projects/${id}`, {
        ...request,
        code: request.code.trim().toUpperCase(),
      });
    }

    const index = this.store.projects.findIndex((p) => p.id === id);
    if (index === -1) {
      return createProblemError(404, 'ไม่พบโครงการ', `ไม่พบโครงการรหัสอ้างอิง ${id}`);
    }

    const normalizedCode = request.code.trim().toUpperCase();
    const validationError = this.validateProjectPayload(normalizedCode, request.name);
    if (validationError) {
      return validationError;
    }

    const duplicate = this.store.projects.some((p) => p.id !== id && p.code === normalizedCode);
    if (duplicate) {
      return createProblemError(409, 'รหัสโครงการซ้ำ', 'รหัสโครงการนี้ถูกใช้งานแล้ว', {
        code: ['รหัสโครงการนี้ถูกใช้งานแล้ว'],
      });
    }

    const updated: ProjectDto = {
      ...this.store.projects[index],
      code: normalizedCode,
      name: request.name.trim(),
      color: request.color,
      status: request.status,
      updatedAt: new Date().toISOString(),
    };

    this.store.projects = this.store.projects.map((p) => (p.id === id ? updated : p));
    return of(this.store.enrichProject(updated));
  }

  private validateProjectPayload(code: string, name: string): Observable<never> | null {
    const errors: Record<string, string[]> = {};

    if (!PROJECT_RULES.CODE_REGEX.test(code)) {
      errors['code'] = ['รหัสโครงการต้องเป็น A-Z, 0-9 หรือ - ความยาว 1-20 ตัวอักษร'];
    }
    if (!name.trim()) {
      errors['name'] = ['กรุณาระบุชื่อโครงการ'];
    }

    if (Object.keys(errors).length > 0) {
      return createProblemError(400, 'ข้อมูลโครงการไม่ถูกต้อง', 'กรุณาตรวจสอบข้อมูลที่กรอก', errors);
    }

    return null;
  }
}
