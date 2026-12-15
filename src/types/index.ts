// src/types/index.ts

export type UserRole = 'admin' | 'member';

export interface User {
  id: string;
  displayName: string;
  email: string;
  role: UserRole;
  monthlyFixedFee: number; // En lugar de "cuotaFija"
}

export interface Booking {
  id: string;
  userId: string;
  userName: string;
  startDate: string; // ISO String es mejor para DB (2024-03-01)
  endDate: string;
  status: 'confirmed' | 'pending_payment' | 'cancelled';
  totalCost: number;
  guestCount: {
    adults: number;
    children: number;
  };
}

export interface Expense {
  id: string;
  title: string;
  amount: number;
  paidByUserId: string;
  date: string;
  proofUrl?: string; // URL de la foto de la boleta
}

export type NotificationType =
  | 'booking_request'
  | 'booking_approved'
  | 'booking_cancelled'
  | 'new_expense'
  | 'added_to_property'
  | 'payment_reported'
  | 'booking_change_requested'
  | 'booking_change_approved'
  | 'booking_change_rejected'
  | 'new_topic'
  | 'booking_updated';

export interface Notification {
  id: string;
  userId: string; // Recipient
  type: NotificationType;
  data?: {
    bookingId?: string;
    expenseId?: string;
    propertyName?: string;
    userName?: string;
    topicId?: string;
    topicTitle?: string;
  };
  isRead: boolean;
  createdAt: any; // Firestore Timestamp
}

// --- PAYMENTS ---

export type PaymentType =
  | 'outgoing_external'
  | 'outgoing_recurring'
  | 'outgoing_unique'
  | 'incoming';

export type PaymentStatus = 'pending' | 'paid' | 'overdue';

export interface PaymentRecord {
  id: string;
  propertyId: string;
  title: string;
  description?: string;
  amount: number;
  type: PaymentType;
  category?: string;
  dueDate?: string; // ISO date string YYYY-MM-DD
  paidDate?: string; // ISO date string, set when marked as paid
  status: PaymentStatus;
  notes?: string;
  syncId?: string; // Used for auto-generated payments to prevent duplicates
  createdAt: any; // Firestore Timestamp
  updatedAt: any;

  // ── Estado de cuenta mensual de un miembro (generado por syncMonthlyExpensesToPayments) ──
  // Campos estructurados: permiten que las reglas de Firestore y las consultas
  // identifiquen "mis" cuotas sin parsear el syncId ni el texto de notas.
  kind?: 'member_statement';
  memberEmail?: string; // siempre en minúsculas
  period?: string; // YYYY-MM
  sharedAmount?: number; // parte de gastos comunes
  bookingAmount?: number; // parte de estadías
  // El miembro avisa que pagó; el admin confirma (paidDate) o rechaza (se borra).
  reportedPaidAt?: { toDate: () => Date }; // Firestore Timestamp
  // Ruta en Storage (NO la URL de descarga: esa lleva un token que funciona para
  // cualquiera que la tenga). Se resuelve al momento de verla, así rigen las reglas.
  proofPath?: string;
}