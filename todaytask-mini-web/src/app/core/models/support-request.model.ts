export type SupportRequestType = 'forgot_password' | 'account_issue' | 'other';
export type SupportRequestStatus = 'pending' | 'resolved';

export const SUPPORT_REQUEST_TYPE_LABELS: Readonly<Record<SupportRequestType, string>> = {
  forgot_password: 'ลืมรหัสผ่าน',
  account_issue: 'ปัญหาการเข้าใช้งาน',
  other: 'อื่นๆ',
};

export interface CreateSupportRequestPayload {
  readonly username: string;
  readonly requestType: SupportRequestType;
  readonly requestedPassword?: string;
  readonly contactInfo?: string;
  readonly message?: string;
}

export interface CreateSupportRequestResponse {
  readonly message: string;
}

export interface SupportRequestDto {
  readonly id: string;
  readonly userId: string | null;
  readonly username: string;
  readonly displayName: string | null;
  readonly userIsActive: boolean | null;
  readonly requestType: SupportRequestType;
  readonly contactInfo: string | null;
  readonly message: string | null;
  readonly hasRequestedPassword: boolean;
  readonly status: SupportRequestStatus;
  readonly resolutionNote: string | null;
  readonly resolvedBy: string | null;
  readonly resolvedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface PendingCountResponse {
  readonly pendingCount: number;
}
