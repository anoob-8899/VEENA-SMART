export type DocumentCategory =
  | "LEARNER_LICENCE"
  | "DRIVING_LICENCE"
  | "INSTRUCTOR_LICENCE"
  | "OTHER";

export interface DocumentItem {
  id: string;
  ownerId: string;
  uploadedById: string;
  category: DocumentCategory;
  resourceType: string;
  format?: string | null;
  bytes: number;
  originalFilename: string;
  isPrivate: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VoucherItem {
  id: string;
  code: string;
  title: string;
  description?: string | null;
  discountType: "PERCENTAGE" | "FIXED";
  discountValue: number;
  minCourseFee: number;
  maxUses?: number | null;
  usedCount: number;
  validFrom: string;
  validUntil?: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface DiscountRecordItem {
  id: string;
  studentId: string;
  reason: string;
  discountAmount: number;
  createdAt: string;
  student?: { user: { fullName: string } };
  voucher?: { code: string; title: string } | null;
  appliedBy?: { fullName: string } | null;
}

export interface PaymentSummary {
  courseFee: number;
  amountPaid: number;
  discountAmount: number;
  outstandingBalance: number;
  paymentStatus: "PAID" | "PARTIAL" | "PENDING" | "N/A";
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  linkUrl?: string | null;
  createdAt: string;
}
