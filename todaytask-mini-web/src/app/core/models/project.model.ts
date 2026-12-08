export type ProjectStatus = 'active' | 'on_hold' | 'completed';

export interface ProjectDto {
  id: string;
  code: string;
  name: string;
  color: string;
  status: ProjectStatus;
  taskCount: number;
  totalHours: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateProjectRequest {
  code: string;
  name: string;
  color: string;
  status: ProjectStatus;
}

export interface UpdateProjectRequest {
  code: string;
  name: string;
  color: string;
  status: ProjectStatus;
}
