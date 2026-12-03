export type AvailabilityCategory = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  nightlyRate: number;
  maxOccupancy: number;
  bedConfig: string | null;
  sizeSqm: number | null;
  availableRooms: number;
};

export type AvailabilityData = {
  checkIn: string;
  checkOut: string;
  nights: number;
  adults: number;
  children: number;
  currency: string;
  taxRate: number;
  depositPercentage: number;
  holdMinutes: number;
  checkInTime: string;
  checkOutTime: string;
  cancellationHours: number;
  categories: AvailabilityCategory[];
};

export type BookingConfirmation = {
  reservationId: string;
  folioId: string;
  reference: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  adults: number;
  children: number;
  categoryName: string;
  roomNumber: string | null;
  currency: string;
  roomSubtotal: number;
  tax: number;
  total: number;
  requiredDeposit: number;
  depositPercentage: number;
  paymentOption: "deposit" | "full";
  amountDue: number;
  balance: number;
  status: string;
  paymentStatus: string;
  holdExpiresAt: string | null;
  timeZone: string;
};

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; message: string; fieldErrors?: Record<string, string[]> };
