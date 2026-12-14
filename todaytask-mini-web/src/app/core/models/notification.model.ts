export type NotificationType =
  | 'support_request_created'
  | 'support_request_resolved'
  | 'user_registered'
  | 'task_pending_reminder'
  | 'password_reset'
  | 'system';

export interface NotificationDto {
  readonly id: string;
  readonly type: NotificationType;
  readonly title: string;
  readonly message: string;
  readonly linkUrl: string | null;
  readonly referenceId: string | null;
  readonly isRead: boolean;
  readonly readAt: string | null;
  readonly createdAt: string;
}

export interface NotificationListResponse {
  readonly items: readonly NotificationDto[];
  readonly unreadCount: number;
}

export interface UnreadCountResponse {
  readonly unreadCount: number;
}
