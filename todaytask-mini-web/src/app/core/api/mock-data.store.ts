import { HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { calculateTaskStatus, getTodayIsoDate } from '../config/task-rules';
import { CategoryDto } from '../models/category.model';
import { ProblemDetails } from '../models/common.model';
import { ProjectDto } from '../models/project.model';
import { TaskDto, TaskStatus } from '../models/task.model';

export interface MockTaskRecord {
  id: string;
  title: string;
  description: string | null;
  projectId: string;
  categoryId: string;
  taskDate: string; // yyyy-MM-dd
  duration: number;
  status: TaskStatus;
  completedAt: string | null;
  deletedAt: string | null;
  deleteReason: string | null;
}

export function shiftIsoDate(baseIsoDate: string, deltaDays: number): string {
  const [year, month, day] = baseIsoDate.split('-').map(Number);
  const utc = Date.UTC(year, month - 1, day + deltaDays);
  return new Date(utc).toISOString().slice(0, 10);
}

/** เลื่อนเดือนโดยกำหนดวันที่ปลอดภัย (เช่น 5..25) เพื่อไม่ให้ข้ามเดือนในเดือนที่มีวันน้อย */
export function shiftMonthIsoDate(
  baseIsoDate: string,
  deltaMonths: number,
  dayOfMonth: number,
): string {
  const [year, month] = baseIsoDate.split('-').map(Number);
  const utc = Date.UTC(year, month - 1 + deltaMonths, dayOfMonth);
  return new Date(utc).toISOString().slice(0, 10);
}

export function createProblemError(
  status: number,
  title: string,
  detail?: string,
  errors?: Record<string, string[]>,
): Observable<never> {
  const problem: ProblemDetails = {
    status,
    title,
    detail,
    ...(errors ? { errors } : {}),
  };
  return throwError(
    () =>
      new HttpErrorResponse({
        status,
        statusText: title,
        error: problem,
      }),
  );
}

export function buildHttpParams(
  query: Record<string, string | number | boolean | undefined>,
): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') {
      params = params.set(key, String(value));
    }
  }
  return params;
}

/** B4: โครงการตัวอย่าง 3 รายการ (BT-HRMS active, BT-TASK active, BT-OLD completed) */
function createInitialProjects(): ProjectDto[] {
  return [
    {
      id: 'proj-1',
      code: 'BT-HRMS',
      name: 'ระบบบริหารงานบุคคล',
      color: '#28376E',
      status: 'active',
      taskCount: 0,
      totalHours: 0,
    },
    {
      id: 'proj-2',
      code: 'BT-TASK',
      name: 'ระบบจัดการงานประจำวัน',
      color: '#16a34a',
      status: 'active',
      taskCount: 0,
      totalHours: 0,
    },
    {
      id: 'proj-3',
      code: 'BT-OLD',
      name: 'ระบบบริหารงานเดิม',
      color: '#64748b',
      status: 'completed',
      taskCount: 0,
      totalHours: 0,
    },
  ];
}

/** B4: หมวดหมู่ตัวอย่าง 5 รายการตามโจทย์ */
function createInitialCategories(): CategoryDto[] {
  return [
    { id: 'cat-1', nameTh: 'ประชุม', nameEn: 'Meeting', isActive: true, taskCount: 0 },
    { id: 'cat-2', nameTh: 'พัฒนาระบบ', nameEn: 'Development', isActive: true, taskCount: 0 },
    { id: 'cat-3', nameTh: 'วางแผน', nameEn: 'Planning', isActive: true, taskCount: 0 },
    { id: 'cat-4', nameTh: 'งานธุรการ', nameEn: 'Admin', isActive: false, taskCount: 0 },
    { id: 'cat-5', nameTh: 'วิจัย', nameEn: 'Research', isActive: true, taskCount: 0 },
  ];
}

/** B4: งานตัวอย่าง 20 รายการ กระจายเดือนปัจจุบันและเดือนก่อน ครบทั้ง 4 สถานะ */
function createInitialTasks(today: string): MockTaskRecord[] {
  const past3 = shiftIsoDate(today, -3);
  const prevMonth = (day: number) => shiftMonthIsoDate(today, -1, day);

  return [
    // เดือนปัจจุบัน - วันนี้ (5 รายการ = 9 ชม.)
    {
      id: 'task-1',
      title: 'ประชุม daily standup',
      description: 'อัปเดตความคืบหน้าประจำวันกับทีมพัฒนาและตรวจสอบปัญหาเร่งด่วน',
      projectId: 'proj-1',
      categoryId: 'cat-1',
      taskDate: today,
      duration: 0.5,
      status: 'active',
      completedAt: null,
      deletedAt: null,
      deleteReason: null,
    },
    {
      id: 'task-2',
      title: 'พัฒนาหน้า profile',
      description: 'ทำหน้าแสดงข้อมูลส่วนตัวพร้อมแก้ไขและเชื่อมต่อ API โปรไฟล์',
      projectId: 'proj-1',
      categoryId: 'cat-2',
      taskDate: today,
      duration: 4,
      status: 'completed',
      completedAt: `${today}T16:30:00+07:00`,
      deletedAt: null,
      deleteReason: null,
    },
    {
      id: 'task-3',
      title: 'วางแผน sprint',
      description: 'จัดลำดับความสำคัญงานใน Sprint ถัดไปและประเมินชั่วโมงการทำงาน',
      projectId: 'proj-2',
      categoryId: 'cat-3',
      taskDate: today,
      duration: 2,
      status: 'active',
      completedAt: null,
      deletedAt: null,
      deleteReason: null,
    },
    {
      id: 'task-4',
      title: 'ออกแบบโครงสร้างฐานข้อมูล',
      description: 'ออกแบบตาราง tasks, projects และ categories พร้อม index ที่จำเป็น',
      projectId: 'proj-2',
      categoryId: 'cat-2',
      taskDate: today,
      duration: 1.5,
      status: 'completed',
      completedAt: `${today}T14:00:00+07:00`,
      deletedAt: null,
      deleteReason: null,
    },
    {
      id: 'task-5',
      title: 'รีวิวโค้ดโมดูลลางาน',
      description: 'ตรวจสอบ pull request สำหรับฟังก์ชันคำนวณวันลาคงเหลือ',
      projectId: 'proj-1',
      categoryId: 'cat-2',
      taskDate: today,
      duration: 1,
      status: 'completed',
      completedAt: `${today}T11:30:00+07:00`,
      deletedAt: null,
      deleteReason: null,
    },
    // เดือนปัจจุบัน - พรุ่งนี้ (1 รายการ)
    {
      id: 'task-6',
      title: 'เตรียมสไลด์ Demo ประจำสัปดาห์',
      description: 'สรุปฟีเจอร์ที่พัฒนาเสร็จแล้วเพื่อนำเสนอให้ทีมและผู้เกี่ยวข้อง',
      projectId: 'proj-2',
      categoryId: 'cat-1',
      taskDate: shiftIsoDate(today, 1),
      duration: 1.5,
      status: 'active',
      completedAt: null,
      deletedAt: null,
      deleteReason: null,
    },
    // ย้อนหลัง 1-4 วัน (4 รายการ: pending 2, completed 1, closed_without_work 1)
    {
      id: 'task-7',
      title: 'แก้ไขบั๊ก API รายงาน',
      description: 'ตรวจสอบและแก้ไขเงื่อนไขการกรองวันที่ในรายงานสรุปชั่วโมง',
      projectId: 'proj-1',
      categoryId: 'cat-2',
      taskDate: shiftIsoDate(today, -1),
      duration: 3,
      status: 'active',
      completedAt: null,
      deletedAt: null,
      deleteReason: null,
    },
    {
      id: 'task-8',
      title: 'ปรับปรุงหน้า Login',
      description: 'เพิ่มข้อความแจ้งเตือนเมื่อรหัสผ่านไม่ถูกต้องและปรับ UX บนมือถือ',
      projectId: 'proj-2',
      categoryId: 'cat-2',
      taskDate: shiftIsoDate(today, -2),
      duration: 2.5,
      status: 'active',
      completedAt: null,
      deletedAt: null,
      deleteReason: null,
    },
    {
      id: 'task-9',
      title: 'ประชุมสรุป Requirement ลูกค้า',
      description: 'รวบรวมความต้องการเพิ่มเติมสำหรับรายงานสรุปรายเดือน',
      projectId: 'proj-1',
      categoryId: 'cat-1',
      taskDate: past3,
      duration: 2,
      status: 'completed',
      completedAt: `${past3}T17:00:00+07:00`,
      deletedAt: null,
      deleteReason: null,
    },
    {
      id: 'task-10',
      title: 'จัดทำคู่มือผู้ใช้งานระบบเก่า',
      description: 'จัดเตรียมโครงร่างคู่มือผู้ใช้งานสำหรับเวอร์ชันก่อนหน้า',
      projectId: 'proj-3',
      categoryId: 'cat-3',
      taskDate: shiftIsoDate(today, -4),
      duration: 0,
      status: 'closed_without_work',
      completedAt: null,
      deletedAt: null,
      deleteReason: null,
    },
    // เดือนก่อนหน้า (10 รายการ: completed 8, pending 1, closed_without_work 1)
    {
      id: 'task-11',
      title: 'ตั้งค่า CI/CD pipeline',
      description: 'ตั้งค่า build และ unit test อัตโนมัติสำหรับ repository หลัก',
      projectId: 'proj-1',
      categoryId: 'cat-2',
      taskDate: prevMonth(25),
      duration: 3,
      status: 'completed',
      completedAt: `${prevMonth(25)}T18:00:00+07:00`,
      deletedAt: null,
      deleteReason: null,
    },
    {
      id: 'task-12',
      title: 'ประชุมวางแผน Release',
      description: 'ตกลงกำหนดการปล่อยเวอร์ชันทดสอบและแผนการตรวจสอบคุณภาพ',
      projectId: 'proj-1',
      categoryId: 'cat-1',
      taskDate: prevMonth(24),
      duration: 1.5,
      status: 'completed',
      completedAt: `${prevMonth(24)}T15:30:00+07:00`,
      deletedAt: null,
      deleteReason: null,
    },
    {
      id: 'task-13',
      title: 'ออกแบบหน้า Dashboard',
      description: 'กำหนดโครงสร้างกราฟความคืบหน้าและรายการงานประจำวัน',
      projectId: 'proj-2',
      categoryId: 'cat-3',
      taskDate: prevMonth(22),
      duration: 2,
      status: 'completed',
      completedAt: `${prevMonth(22)}T16:00:00+07:00`,
      deletedAt: null,
      deleteReason: null,
    },
    {
      id: 'task-14',
      title: 'เขียน Unit Test โมดูลโครงการ',
      description: 'ครอบคลุมการตรวจสอบรหัสโครงการและการแปลงตัวพิมพ์ใหญ่อัตโนมัติ',
      projectId: 'proj-2',
      categoryId: 'cat-2',
      taskDate: prevMonth(20),
      duration: 2.5,
      status: 'completed',
      completedAt: `${prevMonth(20)}T17:15:00+07:00`,
      deletedAt: null,
      deleteReason: null,
    },
    {
      id: 'task-15',
      title: 'ตรวจสอบข้อมูลพนักงานตกหล่น',
      description: 'เปรียบเทียบข้อมูลพนักงานระหว่างระบบเดิมและฐานข้อมูลใหม่',
      projectId: 'proj-1',
      categoryId: 'cat-2',
      taskDate: prevMonth(18),
      duration: 2,
      status: 'active',
      completedAt: null,
      deletedAt: null,
      deleteReason: null,
    },
    {
      id: 'task-16',
      title: 'สรุปรายงานชั่วโมงทำงานรายเดือน',
      description: 'รวบรวมชั่วโมงการทำงานแยกตามโครงการและหมวดหมู่ของทีม',
      projectId: 'proj-1',
      categoryId: 'cat-3',
      taskDate: prevMonth(15),
      duration: 1.5,
      status: 'completed',
      completedAt: `${prevMonth(15)}T17:45:00+07:00`,
      deletedAt: null,
      deleteReason: null,
    },
    {
      id: 'task-17',
      title: 'อัปเดตเอกสาร API Contract',
      description: 'บันทึก schema ของ DTO และ HTTP status codes สำหรับทีม Frontend',
      projectId: 'proj-2',
      categoryId: 'cat-3',
      taskDate: prevMonth(12),
      duration: 1,
      status: 'completed',
      completedAt: `${prevMonth(12)}T16:20:00+07:00`,
      deletedAt: null,
      deleteReason: null,
    },
    {
      id: 'task-18',
      title: 'ประชุมทบทวนโครงสร้างระบบเก่า',
      description: 'สำรวจจุดที่ต้องปรับปรุงก่อนปิดใช้งานระบบเวอร์ชันเดิม',
      projectId: 'proj-3',
      categoryId: 'cat-1',
      taskDate: prevMonth(10),
      duration: 1,
      status: 'completed',
      completedAt: `${prevMonth(10)}T11:00:00+07:00`,
      deletedAt: null,
      deleteReason: null,
    },
    {
      id: 'task-19',
      title: 'ย้ายข้อมูลประวัติงานจากระบบเดิม',
      description: 'นำเข้าข้อมูลประวัติงานและตรวจสอบความครบถ้วนของรหัสโครงการ',
      projectId: 'proj-3',
      categoryId: 'cat-2',
      taskDate: prevMonth(8),
      duration: 3.5,
      status: 'completed',
      completedAt: `${prevMonth(8)}T18:10:00+07:00`,
      deletedAt: null,
      deleteReason: null,
    },
    {
      id: 'task-20',
      title: 'วางแผนปิดระบบเก่าประจำปี',
      description: 'กำหนดขั้นตอนยกเลิกระบบเดิมและสื่อสารกับผู้ใช้งานภายใน',
      projectId: 'proj-3',
      categoryId: 'cat-3',
      taskDate: prevMonth(5),
      duration: 0,
      status: 'closed_without_work',
      completedAt: null,
      deletedAt: null,
      deleteReason: null,
    },
  ];
}

@Injectable({ providedIn: 'root' })
export class MockDataStore {
  projects: ProjectDto[] = [];
  categories: CategoryDto[] = [];
  tasks: MockTaskRecord[] = [];

  private nextSequence = 100;

  constructor() {
    this.reset();
  }

  /** R11: งานที่ยังไม่ถูกลบ (Global Query Filter) */
  get activeTaskRecords(): MockTaskRecord[] {
    return this.tasks.filter((t) => t.deletedAt === null);
  }

  reset(todayIsoDate: string = getTodayIsoDate()): void {
    this.projects = createInitialProjects();
    this.categories = createInitialCategories();
    this.tasks = createInitialTasks(todayIsoDate);
    this.nextSequence = 100;
  }

  generateId(prefix: string): string {
    this.nextSequence += 1;
    return `${prefix}-${this.nextSequence}`;
  }

  enrichTask(record: MockTaskRecord, todayIsoDate: string = getTodayIsoDate()): TaskDto {
    const project = this.projects.find((p) => p.id === record.projectId);
    const category = this.categories.find((c) => c.id === record.categoryId);

    return {
      id: record.id,
      title: record.title,
      description: record.description,
      taskDate: record.taskDate,
      duration: record.duration,
      status: calculateTaskStatus(
        {
          status: record.status,
          completedAt: record.completedAt,
          taskDate: record.taskDate,
        },
        todayIsoDate,
      ),
      completedAt: record.completedAt,
      project: {
        id: project?.id ?? record.projectId,
        code: project?.code ?? 'ไม่ระบุโครงการ',
        name: project?.name ?? '',
        color: project?.color ?? '#64748b',
      },
      category: {
        id: category?.id ?? record.categoryId,
        nameTh: category?.nameTh ?? '-',
        nameEn: category?.nameEn ?? '-',
      },
    };
  }

  enrichProject(project: ProjectDto): ProjectDto {
    const projectTasks = this.activeTaskRecords.filter((t) => t.projectId === project.id);
    const totalHours = projectTasks.reduce((sum, t) => sum + t.duration, 0);

    return {
      ...project,
      taskCount: projectTasks.length,
      totalHours: Math.round(totalHours * 100) / 100,
    };
  }

  enrichCategory(category: CategoryDto): CategoryDto {
    const taskCount = this.activeTaskRecords.filter((t) => t.categoryId === category.id).length;

    return {
      ...category,
      taskCount,
    };
  }

  getDailyHours(taskDate: string, excludeTaskId?: string): number {
    const total = this.activeTaskRecords
      .filter((t) => t.taskDate === taskDate && t.id !== excludeTaskId)
      .reduce((sum, t) => sum + t.duration, 0);
    return Math.round(total * 100) / 100;
  }
}
