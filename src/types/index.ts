export type UserRole = 'superadmin' | 'kasir';

// The logged-in user as seen by the UI. `role` is always derived from `loginId`.
export interface User {
  loginId: string;
  name: string;
  role: UserRole;
  avatar?: string;
  shift?: string;
}

export type AccountStatus = 'Aktif' | 'Nonaktif';

// A staff account created by the owner, as returned by the API (never includes the password hash).
export interface StaffAccount {
  loginId: string;
  name: string;
  phone: string;
  shift: string;
  status: AccountStatus;
  avatar?: string;
}

export type MenuCategory = 'all' | 'kopi' | 'non-kopi' | 'makanan' | 'cemilan' | 'signature';

export interface MenuItem {
  id: string;
  name: string;
  category: 'kopi' | 'non-kopi' | 'makanan' | 'cemilan' | 'signature';
  price: number;
  costPrice: number;
  description: string;
  image: string;
  isAvailable: boolean;
  stock: number;
  popular?: boolean;
}

export interface CartItem {
  menuItem: MenuItem;
  quantity: number;
  notes?: string;
}

export type OrderStatus = 'pending' | 'accepted' | 'processing' | 'ready' | 'completed' | 'cancelled';
export type OrderType = 'dine_in' | 'takeaway' | 'delivery';
export type PaymentMethod = 'cash' | 'qris' | 'qris_demo' | 'transfer' | 'debit';

export interface Order {
  id: string;
  orderNumber: string;
  customerName: string;
  tableNumber?: string;
  orderType: OrderType;
  items: CartItem[];
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: 'paid' | 'unpaid';
  amountPaid: number;
  change: number;
  status: OrderStatus;
  createdAt: string;
  cashierName: string;
  notes?: string;
}

// One page of the Riwayat list (GET /api/orders/history). The totals cover every matching order in
// the database, not just the rows on this page.
export interface OrderHistoryPage {
  orders: Order[];
  page: number;
  pageSize: number;
  totalPages: number;
  totalCount: number;
  completedCount: number;
  completedRevenue: number;
}

export interface StockItem {
  id: string;
  name: string;
  category: string;
  unit: string;
  currentStock: number;
  minStock: number;
  costPerUnit: number;
  supplier: string;
  lastRestocked: string;
}

export interface StoreSettings {
  storeName: string;
  tagline: string;
  address: string;
  phone: string;
  taxRate: number; // in percentage e.g. 10
  serviceChargeRate: number;
  receiptHeader: string;
  receiptFooter: string;
  wifiPassword?: string;
  openHours: string;
}

// The public part of the settings (GET /api/settings/public), shown on the login page.
export type StoreInfo = Pick<StoreSettings, 'storeName' | 'tagline' | 'address' | 'phone' | 'openHours'>;

export type AttendanceStatus = 'Hadir' | 'Terlambat';

export interface AttendanceSnapshot {
  date: string;
  checkInTime: string;
  checkOutTime?: string;
  status: AttendanceStatus;
}

export interface AttendanceRecord extends AttendanceSnapshot {
  id: string;
  loginId: string;
  staffName: string;
  role: string;
  avatar?: string;
  durationMinutes: number | null;
}

export interface AttendanceCorrection {
  id: string;
  attendanceId: string;
  correctedBy: string;
  before: AttendanceSnapshot;
  after: AttendanceSnapshot;
  reason: string;
  correctedAt: string;
}

// Mirrors backend-ikhsan/src/utils/types.ts. totalPages is 0 when there is no data.
export interface AttendancePagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface AttendanceListResponse {
  attendance: AttendanceRecord[];
  pagination: AttendancePagination;
}

export interface AttendanceSummary {
  hadir: number;
  terlambat: number;
  total: number;
}

export interface AttendanceSummaryResponse {
  summary: AttendanceSummary;
}

// Dashboard pages (URL segments). Lives here so shared access rules don't import from the frontend.
export type DashboardTab =
  | 'dashboard'
  | 'overview'
  | 'pos'
  | 'orders'
  | 'menu'
  | 'inventory'
  | 'reports'
  | 'attendance'
  | 'team'
  | 'notifications'
  | 'profile'
  | 'settings';
