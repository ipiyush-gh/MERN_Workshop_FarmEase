export type Role = 'farmer' | 'officer' | 'admin';

export type Language = 'en' | 'mr';

export type QueueState =
  | 'Waiting'
  | 'Called'
  | 'In Progress'
  | 'Completed'
  | 'Skipped'
  | 'Superseded';

export type PaymentStatus = 'Pending' | 'Paid';

export type SlotStatus = 'open' | 'full' | 'closed';

export interface UserAccount {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  phone: string;
  village?: string;
  role: Role;
  verified: boolean;
  assignedCentreId?: string;
  assignedCentreLabel?: string;
  tenantLabel: string;
}

export interface ProcurementCentre {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  nameMr: string;
  location: string;
  locationMr: string;
  crops: string;
  cropsMr: string;
  deskPhone: string;
  operatingHours: string;
  gateLabel: string;
  active: boolean;
}

export interface SlotInventory {
  id: string;
  tenantId: string;
  centreId: string;
  dateKey: string;
  dateLabel: string;
  dateShortLabel: string;
  dateShortLabelMr: string;
  windowLabel: string;
  weighbridge: string;
  weighbridgeMr: string;
  capacity: number;
  bookedCount: number;
  status: SlotStatus;
}

export interface BookingQueueEntry {
  id: string;
  tenantId: string;
  token: string;
  farmerId: string;
  farmerName: string;
  centreId: string;
  centreName: string;
  slotId: string;
  dateKey: string;
  dateLabel: string;
  slotWindow: string;
  gate: string;
  state: QueueState;
  version: number;
  createdAt: string;
  updatedAt: string;
  calledAt?: string;
  startedAt?: string;
  completedAt?: string;
  skippedAt?: string;
  skipReason?: string;
  supersededByToken?: string;
  supersedesToken?: string;
  procurementId?: string;
  paymentId?: string;
  idempotencyKey?: string;
}

export interface ProcurementRecord {
  id: string;
  tenantId: string;
  recordNumber: string;
  bookingId: string;
  token: string;
  farmerId: string;
  farmerName: string;
  centreId: string;
  centreName: string;
  dateKey: string;
  dateLabel: string;
  commodity: string;
  quantityQtl: number;
  qualityGrade: 'FAQ' | 'Grade A' | 'Grade B';
  moisturePct?: number;
  officerId: string;
  officerName: string;
  completedAt: string;
  notes?: string;
}

export interface PaymentRecord {
  id: string;
  tenantId: string;
  procurementId: string;
  recordNumber: string;
  token: string;
  bookingId: string;
  farmerId: string;
  farmerName: string;
  centreId: string;
  centreName: string;
  dateKey: string;
  dateLabel: string;
  commodity: string;
  quantityQtl: number;
  qualityGrade: 'FAQ' | 'Grade A' | 'Grade B';
  completedBy: string;
  status: PaymentStatus;
  evidenceRef?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface AuditEvent {
  id: string;
  tenantId: string;
  actorId: string;
  actorName: string;
  actorRole: Role | 'system';
  centreId?: string;
  action: string;
  category: 'Auth' | 'Booking' | 'Queue' | 'Procurement' | 'Payment';
  targetId: string;
  previousState?: string;
  newState?: string;
  reasonOrRef?: string;
  timestamp: string;
  requestId: string;
  outcome: 'Success' | 'Rejected';
}

export interface OtpChallenge {
  email: string;
  name: string;
  phone: string;
  village: string;
  code: string;
  expiresAt: number;
  resendAvailableAt: number;
  attemptsRemaining: number;
}
