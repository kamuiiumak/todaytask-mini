export interface CategoryDto {
  id: string;
  nameTh: string;
  nameEn: string;
  isActive: boolean;
  taskCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateCategoryRequest {
  nameTh: string;
  nameEn: string;
  isActive?: boolean;
}

export interface UpdateCategoryRequest {
  nameTh: string;
  nameEn: string;
  isActive: boolean;
}
