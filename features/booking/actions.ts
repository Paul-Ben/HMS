"use server";

import { z } from "zod";
import { getHotelCode } from "@/lib/env";
import { logger } from "@/lib/logging";
import { createAdminClient } from "@/lib/supabase/server";
import {
  isValidIsoDate,
  nightsBetweenIso,
  todayIso,
} from "@/lib/booking/dates";
import type {
  ActionResult,
  AvailabilityCategory,
  AvailabilityData,
  BookingConfirmation,
} from "@/features/booking/types";

type AdminClient = ReturnType<typeof createAdminClient>;

type HotelRow = {
  id: string;
  code: string;
  name: string;
  timezone: string;
  currency: string;
};

type HotelSettingsRow = {
  tax_rate: number;
  service_charge_rate: number;
  check_in_time: string;
  check_out_time: string;
  cancellation_hours: number;
};

type BookingSettingsRow = {
  deposit_percentage: number;
  deposit_required: boolean;
  full_payment_allowed: boolean;
  hold_minutes: number;
};

type CategoryRow = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  base_rate: number;
  max_occupancy: number;
  bed_config: string | null;
  size_sqm: number | null;
  sort_order: number;
};

type RoomRow = {
  room_id: string;
  room_number: string;
  category_id: string;
  category_name: string;
  nightly_rate: number;
  max_occupancy: number;
};

type ReservationRpcRow = {
  reservation_id: string;
  folio_id: string;
  reference: string;
  required_deposit: number;
};

type ReservationRow = {
  id: string;
  reference: string;
  check_in: string;
  check_out: string;
  nights: number;
  adults: number;
  children: number;
  room_subtotal: number;
  tax: number;
  accommodation_total: number;
  required_deposit: number;
  deposit_percentage: number;
  status: string;
  payment_status: string;
  hold_expires_at: string | null;
  currency: string;
};

type AssignmentRow = {
  room_id: string;
  nightly_rate: number;
};

type RoomNumberRow = {
  number: string;
};

type RpcError = {
  code?: string;
  message?: string;
} | null;

const isoDate = z
  .string()
  .refine(isValidIsoDate, { error: "Enter a valid date." });

const stayShape = {
  checkIn: isoDate,
  checkOut: isoDate,
  adults: z.number().int().min(1).max(8),
  children: z.number().int().min(0).max(6),
};

function validateStayShape(
  value: { checkIn: string; checkOut: string },
  context: z.core.$RefinementCtx,
) {
  if (!isValidIsoDate(value.checkIn) || !isValidIsoDate(value.checkOut)) return;

  if (value.checkOut <= value.checkIn) {
    context.addIssue({
      code: "custom",
      path: ["checkOut"],
      message: "Check-out must be after check-in.",
    });
    return;
  }

  if (nightsBetweenIso(value.checkIn, value.checkOut) > 30) {
    context.addIssue({
      code: "custom",
      path: ["checkOut"],
      message: "Stays longer than 30 nights need a call to the hotel.",
    });
  }
}

const availabilitySchema = z.object(stayShape).superRefine(validateStayShape);

const createBookingSchema = z
  .object({
    ...stayShape,
    categorySlug: z.string().trim().min(1).max(80),
    firstName: z.string().trim().min(2).max(80),
    lastName: z.string().trim().min(2).max(80),
    email: z.email({ error: "Enter a valid email address." }),
    phone: z
      .string()
      .trim()
      .min(7, { error: "Enter a valid phone number." })
      .max(30)
      .regex(/^[+0-9()\-\s]+$/, { error: "Enter a valid phone number." }),
    arrival: z.string().trim().max(40).optional().default(""),
    requests: z.string().trim().max(500).optional().default(""),
    paymentOption: z.enum(["deposit", "full"]),
    consent: z.boolean().refine((value) => value, {
      error: "Please accept the booking and cancellation terms.",
    }),
    idempotencyKey: z.uuid({ error: "Refresh the page and try again." }),
  })
  .superRefine(validateStayShape);

function fieldErrors(error: z.ZodError) {
  return error.flatten().fieldErrors as Record<string, string[]>;
}

function firstError(error: z.ZodError) {
  const flattened = error.flatten();
  return (
    flattened.formErrors[0] ??
    Object.values(flattened.fieldErrors).flat().find(Boolean) ??
    "Check the details and try again."
  );
}

function publicMessage(error: unknown, fallback: string) {
  if (
    error instanceof Error &&
    error.message.startsWith("Missing required environment variable")
  ) {
    return "Online booking is temporarily unavailable. Please contact the hotel.";
  }
  return fallback;
}

function isRetryableRoomError(error: RpcError) {
  if (!error) return false;
  if (error.code === "23P01" || error.code === "23514") return true;
  return /no longer available|room is not available|under maintenance/i.test(
    error.message ?? "",
  );
}

function timeOnly(value: string) {
  return value.slice(0, 5);
}

async function loadHotel(admin: AdminClient) {
  const code = getHotelCode();
  const { data: hotel, error: hotelError } = await admin
    .from("hotels")
    .select("id, code, name, timezone, currency")
    .eq("code", code)
    .eq("is_active", true)
    .maybeSingle<HotelRow>();

  if (hotelError) throw hotelError;
  if (!hotel) throw new Error(`Hotel ${code} is not configured.`);

  const [hotelSettingsResult, bookingSettingsResult] = await Promise.all([
    admin
      .from("hotel_settings")
      .select(
        "tax_rate, service_charge_rate, check_in_time, check_out_time, cancellation_hours",
      )
      .eq("hotel_id", hotel.id)
      .maybeSingle<HotelSettingsRow>(),
    admin
      .from("booking_settings")
      .select(
        "deposit_percentage, deposit_required, full_payment_allowed, hold_minutes",
      )
      .eq("hotel_id", hotel.id)
      .maybeSingle<BookingSettingsRow>(),
  ]);

  if (hotelSettingsResult.error) throw hotelSettingsResult.error;
  if (bookingSettingsResult.error) throw bookingSettingsResult.error;
  if (!hotelSettingsResult.data || !bookingSettingsResult.data) {
    throw new Error(`Settings for hotel ${code} are missing.`);
  }

  return {
    hotel,
    hotelSettings: hotelSettingsResult.data,
    bookingSettings: bookingSettingsResult.data,
  };
}

async function loadCategories(admin: AdminClient, hotelId: string) {
  const { data, error } = await admin
    .from("room_categories")
    .select(
      "id, slug, name, description, base_rate, max_occupancy, bed_config, size_sqm, sort_order",
    )
    .eq("hotel_id", hotelId)
    .eq("is_active", true)
    .order("sort_order");

  if (error) throw error;
  return (data ?? []) as CategoryRow[];
}

async function loadAvailableRooms(
  admin: AdminClient,
  checkIn: string,
  checkOut: string,
  categoryId: string | null,
  partySize: number,
) {
  // get_available_rooms filters by occupancy through p_adults. Pass the whole
  // party size so children are counted, then use the real adult count when the
  // reservation is created.
  const { data, error } = await admin.rpc("get_available_rooms", {
    p_check_in: checkIn,
    p_check_out: checkOut,
    p_room_category_id: categoryId,
    p_adults: partySize,
  });

  if (error) throw error;
  return (data ?? []) as RoomRow[];
}

function stayDateError(
  timeZone: string,
  checkIn: string,
  checkOut: string,
) {
  if (checkIn < todayIso(timeZone)) {
    return "Check-in cannot be in the past.";
  }
  if (nightsBetweenIso(checkIn, checkOut) > 30) {
    return "Stays longer than 30 nights need a call to the hotel.";
  }
  return null;
}

export async function searchAvailability(input: {
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
}): Promise<ActionResult<AvailabilityData>> {
  const parsed = availabilitySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: firstError(parsed.error),
      fieldErrors: fieldErrors(parsed.error),
    };
  }

  const { checkIn, checkOut, adults, children } = parsed.data;

  try {
    const admin = createAdminClient();
    const { hotel, hotelSettings, bookingSettings } = await loadHotel(admin);

    const dateError = stayDateError(hotel.timezone, checkIn, checkOut);
    if (dateError) return { ok: false, message: dateError };

    const categories = await loadCategories(admin, hotel.id);
    if (categories.length === 0) {
      return {
        ok: false,
        message: "No rooms are available to book online yet.",
      };
    }

    const rooms = await loadAvailableRooms(
      admin,
      checkIn,
      checkOut,
      null,
      adults + children,
    );

    const roomsByCategory = new Map<string, RoomRow[]>();
    for (const room of rooms) {
      const current = roomsByCategory.get(room.category_id) ?? [];
      current.push(room);
      roomsByCategory.set(room.category_id, current);
    }

    const availableCategories: AvailabilityCategory[] = categories.map(
      (category) => {
        const categoryRooms = roomsByCategory.get(category.id) ?? [];
        const rates = categoryRooms.map((room) => Number(room.nightly_rate));

        return {
          id: category.id,
          slug: category.slug,
          name: category.name,
          description: category.description,
          nightlyRate:
            rates.length > 0 ? Math.min(...rates) : Number(category.base_rate),
          maxOccupancy: Number(category.max_occupancy),
          bedConfig: category.bed_config,
          sizeSqm:
            category.size_sqm === null ? null : Number(category.size_sqm),
          availableRooms: categoryRooms.length,
        };
      },
    );

    return {
      ok: true,
      data: {
        checkIn,
        checkOut,
        nights: nightsBetweenIso(checkIn, checkOut),
        adults,
        children,
        currency: hotel.currency,
        taxRate: Number(hotelSettings.tax_rate),
        depositPercentage: Number(bookingSettings.deposit_percentage),
        holdMinutes: Number(bookingSettings.hold_minutes),
        checkInTime: timeOnly(hotelSettings.check_in_time),
        checkOutTime: timeOnly(hotelSettings.check_out_time),
        cancellationHours: Number(hotelSettings.cancellation_hours),
        categories: availableCategories,
      },
    };
  } catch (error) {
    logger.error("Availability search failed", {
      error: error instanceof Error ? error.message : "Unknown error",
    });
    return {
      ok: false,
      message: publicMessage(
        error,
        "We could not check availability. Please try again.",
      ),
    };
  }
}

export async function createBooking(input: {
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  categorySlug: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  arrival?: string;
  requests?: string;
  paymentOption: "deposit" | "full";
  consent: boolean;
  idempotencyKey: string;
}): Promise<ActionResult<BookingConfirmation>> {
  const parsed = createBookingSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: firstError(parsed.error),
      fieldErrors: fieldErrors(parsed.error),
    };
  }

  const {
    checkIn,
    checkOut,
    adults,
    children,
    categorySlug,
    firstName,
    lastName,
    email,
    phone,
    arrival,
    requests,
    paymentOption,
    idempotencyKey,
  } = parsed.data;

  try {
    const admin = createAdminClient();
    const { hotel } = await loadHotel(admin);

    const dateError = stayDateError(hotel.timezone, checkIn, checkOut);
    if (dateError) return { ok: false, message: dateError };

    const categories = await loadCategories(admin, hotel.id);
    const category = categories.find((item) => item.slug === categorySlug);
    if (!category) {
      return {
        ok: false,
        message: "That room type is no longer available. Please search again.",
      };
    }

    const partySize = adults + children;
    if (partySize > Number(category.max_occupancy)) {
      return {
        ok: false,
        message: `${category.name} sleeps up to ${category.max_occupancy} guests.`,
      };
    }

    const rooms = await loadAvailableRooms(
      admin,
      checkIn,
      checkOut,
      category.id,
      partySize,
    );

    if (rooms.length === 0) {
      return {
        ok: false,
        message:
          "That room type has just sold out for these dates. Please search again.",
      };
    }

    const orderedRooms = [...rooms].sort(
      (left, right) =>
        Number(left.nightly_rate) - Number(right.nightly_rate) ||
        left.room_number.localeCompare(right.room_number),
    );

    let reservationRow: ReservationRpcRow | null = null;

    for (const room of orderedRooms.slice(0, 5)) {
      const { data, error } = await admin.rpc("create_reservation", {
        p_hotel_id: hotel.id,
        p_room_id: room.room_id,
        p_check_in: checkIn,
        p_check_out: checkOut,
        p_guest_id: null,
        p_guest_full_name: `${firstName} ${lastName}`.trim(),
        p_guest_email: email,
        p_guest_phone: phone,
        p_adults: adults,
        p_children: children,
        p_source: "web",
        p_idempotency_key: idempotencyKey,
      });

      if (!error) {
        const rows = data as ReservationRpcRow[] | null;
        reservationRow = rows?.[0] ?? null;
        if (reservationRow) break;
      }

      if (isRetryableRoomError(error)) {
        logger.warn("Room was taken while creating reservation", {
          room: room.room_number,
          code: error?.code,
        });
        continue;
      }

      throw error;
    }

    if (!reservationRow) {
      return {
        ok: false,
        message:
          "The last room for those dates was just taken. Please search again.",
      };
    }

    const specialRequests = [
      arrival ? `Estimated arrival: ${arrival}` : null,
      requests || null,
    ]
      .filter(Boolean)
      .join("\n");

    if (specialRequests) {
      const { error: requestError } = await admin
        .from("reservations")
        .update({ special_requests: specialRequests })
        .eq("id", reservationRow.reservation_id);

      if (requestError) {
        logger.warn("Unable to store guest requests", {
          error: requestError.message,
        });
      }
    }

    const { data: reservation, error: reservationError } = await admin
      .from("reservations")
      .select(
        "id, reference, check_in, check_out, nights, adults, children, room_subtotal, tax, accommodation_total, required_deposit, deposit_percentage, status, payment_status, hold_expires_at, currency",
      )
      .eq("id", reservationRow.reservation_id)
      .single<ReservationRow>();

    if (reservationError || !reservation) {
      throw reservationError ?? new Error("Reservation could not be loaded.");
    }

    const { data: assignment } = await admin
      .from("reservation_room_assignments")
      .select("room_id, nightly_rate")
      .eq("reservation_id", reservation.id)
      .eq("is_primary", true)
      .maybeSingle<AssignmentRow>();

    let roomNumber: string | null = null;
    if (assignment) {
      const { data: room } = await admin
        .from("rooms")
        .select("number")
        .eq("id", assignment.room_id)
        .maybeSingle<RoomNumberRow>();
      roomNumber = room?.number ?? null;
    }

    const total = Number(reservation.accommodation_total);
    const requiredDeposit = Number(reservation.required_deposit);
    const amountDue = paymentOption === "full" ? total : requiredDeposit;

    return {
      ok: true,
      data: {
        reservationId: reservation.id,
        folioId: reservationRow.folio_id,
        reference: reservation.reference,
        checkIn: reservation.check_in,
        checkOut: reservation.check_out,
        nights: Number(reservation.nights),
        adults: Number(reservation.adults),
        children: Number(reservation.children),
        categoryName: category.name,
        roomNumber,
        currency: reservation.currency,
        roomSubtotal: Number(reservation.room_subtotal),
        tax: Number(reservation.tax),
        total,
        requiredDeposit,
        depositPercentage: Number(reservation.deposit_percentage),
        paymentOption,
        amountDue,
        balance: Math.max(total - amountDue, 0),
        status: reservation.status,
        paymentStatus: reservation.payment_status,
        holdExpiresAt: reservation.hold_expires_at,
        timeZone: hotel.timezone,
      },
    };
  } catch (error) {
    logger.error("Reservation creation failed", {
      error: error instanceof Error ? error.message : "Unknown error",
    });
    return {
      ok: false,
      message: publicMessage(
        error,
        "We could not complete your reservation. Please try again.",
      ),
    };
  }
}
