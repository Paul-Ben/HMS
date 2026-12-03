"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  BedDouble,
  CalendarDays,
  Check,
  CheckCircle2,
  CreditCard,
  Landmark,
  Lock,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { CATEGORY_BY_SLUG, ROOM_CATEGORIES } from "@/lib/prototype-data";
import { formatNaira, formatStayDate } from "@/lib/format";
import {
  addDaysIso,
  formatDateTimeInZone,
  isValidIsoDate,
  nightsBetweenIso,
  todayIso,
} from "@/lib/booking/dates";
import { useHotelToday } from "@/lib/booking/use-hotel-today";
import { createBooking, searchAvailability } from "@/features/booking/actions";
import type {
  AvailabilityCategory,
  AvailabilityData,
  BookingConfirmation,
} from "@/features/booking/types";
import { cn } from "@/lib/utils";

type Step = "stay" | "room" | "guest" | "done";

type GuestForm = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  arrival: string;
  requests: string;
  consent: boolean;
};

const STEPS: { key: Step; label: string }[] = [
  { key: "stay", label: "Your stay" },
  { key: "room", label: "Choose a room" },
  { key: "guest", label: "Guest details" },
];

const FALLBACK_IMAGE = ROOM_CATEGORIES[0].image;
const EMPTY_FORM: GuestForm = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  arrival: "14:00 – 16:00",
  requests: "",
  consent: false,
};

function initialAdults(searchParams: URLSearchParams) {
  const value = Number(searchParams.get("guests") ?? "2");
  if (!Number.isFinite(value)) return 2;
  return Math.min(4, Math.max(1, Math.floor(value)));
}

function presentationFor(slug: string) {
  return CATEGORY_BY_SLUG[slug] ?? null;
}

function describeRoom(category: AvailabilityCategory) {
  const presentation = presentationFor(category.slug);
  const bed = category.bedConfig ?? presentation?.bed;
  const size = category.sizeSqm ?? presentation?.size;

  return [bed, size ? `${size} sqm` : null, `up to ${category.maxOccupancy} guests`]
    .filter(Boolean)
    .join(" · ");
}

export function BookingWizard() {
  const searchParams = useSearchParams();
  const requestedRoom = searchParams.get("room");
  const today = useHotelToday();

  const requestedCheckIn = searchParams.get("checkIn") ?? "";
  const requestedCheckOut = searchParams.get("checkOut") ?? "";
  const hasRequestedStay =
    isValidIsoDate(requestedCheckIn) &&
    isValidIsoDate(requestedCheckOut) &&
    requestedCheckOut > requestedCheckIn &&
    (!today || requestedCheckIn >= today);
  const defaultCheckIn = today ? addDaysIso(today, 1) : "";
  const defaultCheckOut = defaultCheckIn ? addDaysIso(defaultCheckIn, 2) : "";

  const [step, setStep] = useState<Step>("stay");
  const [checkInValue, setCheckInValue] = useState<string | null>(null);
  const [checkOutValue, setCheckOutValue] = useState<string | null>(null);
  const checkIn =
    checkInValue ?? (hasRequestedStay ? requestedCheckIn : defaultCheckIn);
  const checkOut =
    checkOutValue ?? (hasRequestedStay ? requestedCheckOut : defaultCheckOut);
  const [adults, setAdults] = useState(() => initialAdults(searchParams));
  const [children, setChildren] = useState(0);
  const [selected, setSelected] = useState(
    requestedRoom && presentationFor(requestedRoom) ? requestedRoom : "",
  );
  const [availability, setAvailability] = useState<AvailabilityData | null>(null);
  const [confirmation, setConfirmation] = useState<BookingConfirmation | null>(
    null,
  );
  const [paymentOption, setPaymentOption] = useState<"deposit" | "full">(
    "deposit",
  );
  const [form, setForm] = useState<GuestForm>({ ...EMPTY_FORM });
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [searching, setSearching] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");

  const guests = adults + children;
  const stayMatches =
    availability !== null &&
    availability.checkIn === checkIn &&
    availability.checkOut === checkOut &&
    availability.adults === adults &&
    availability.children === children;
  const activeAvailability = stayMatches ? availability : null;
  const selectedCategory =
    activeAvailability?.categories.find((item) => item.slug === selected) ??
    null;
  const presentation = presentationFor(selected);
  const displayName = selectedCategory?.name ?? presentation?.name ?? "Your room";
  const displayImage = presentation?.image ?? FALLBACK_IMAGE;

  const validStay =
    isValidIsoDate(checkIn) &&
    isValidIsoDate(checkOut) &&
    checkOut > checkIn;
  const nights =
    activeAvailability?.nights ??
    (validStay ? nightsBetweenIso(checkIn, checkOut) : 1);
  const nightlyRate = selectedCategory?.nightlyRate ?? presentation?.rate ?? 0;
  const subtotal = nightlyRate * nights;
  const taxRate = activeAvailability?.taxRate ?? 0;
  const vat = Math.round(subtotal * taxRate) / 100;
  const total = subtotal + vat;
  const depositPercentage = activeAvailability?.depositPercentage ?? 0;
  const deposit = Math.round(total * depositPercentage) / 100;
  const amountDueNow = paymentOption === "deposit" ? deposit : total;
  const balance = Math.max(total - amountDueNow, 0);
  const stepIndex = STEPS.findIndex((item) => item.key === step);

  function moveTo(next: Step) {
    setStep(next);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 180, behavior: "smooth" });
    }
  }

  function handleCheckInChange(value: string) {
    setCheckInValue(value);
    if (isValidIsoDate(value) && checkOut <= value) {
      setCheckOutValue(addDaysIso(value, 1));
    }
  }

  function chooseCategory(data: AvailabilityData) {
    const party = data.adults + data.children;
    const available = data.categories.filter(
      (category) => category.availableRooms > 0,
    );
    const fits = available.filter(
      (category) => category.maxOccupancy >= party,
    );
    const current = fits.find((category) => category.slug === selected);

    return current?.slug ?? fits[0]?.slug ?? available[0]?.slug ?? "";
  }

  async function handleStayContinue() {
    setError("");

    if (!isValidIsoDate(checkIn) || !isValidIsoDate(checkOut)) {
      setError("Choose a valid arrival and departure date.");
      return;
    }
    if (checkOut <= checkIn) {
      setError("Check-out must be after check-in.");
      return;
    }
    if (checkIn < (today || todayIso())) {
      setError("Check-in cannot be in the past.");
      return;
    }

    setSearching(true);
    const result = await searchAvailability({
      checkIn,
      checkOut,
      adults,
      children,
    });
    setSearching(false);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    const data = result.data;
    const available = data.categories.filter(
      (category) => category.availableRooms > 0,
    );

    if (available.length === 0) {
      setAvailability(data);
      setError(
        "No rooms are available for those dates. Try different dates or call the hotel.",
      );
      return;
    }

    const nextSelected = chooseCategory(data);
    setAvailability(data);
    if (nextSelected) setSelected(nextSelected);
    moveTo("room");

    if (data.categories.every((category) => category.maxOccupancy < guests)) {
      setError(
        "No single room sleeps that many guests. Please reduce the party or contact the hotel.",
      );
    }
  }

  function handleRoomContinue() {
    setError("");

    if (!selectedCategory) {
      setError("Choose a room to continue.");
      return;
    }
    if (selectedCategory.availableRooms === 0) {
      setError("That room type has just sold out. Please choose another.");
      return;
    }
    if (guests > selectedCategory.maxOccupancy) {
      setError(
        `${selectedCategory.name} sleeps up to ${selectedCategory.maxOccupancy}. Please choose a larger room or split the party.`,
      );
      return;
    }

    setIdempotencyKey(crypto.randomUUID());
    moveTo("guest");
  }

  async function refreshAvailability(message: string) {
    const result = await searchAvailability({
      checkIn,
      checkOut,
      adults,
      children,
    });

    if (result.ok) {
      setAvailability(result.data);
      const nextSelected = result.data.categories.find(
        (category) => category.slug === selected && category.availableRooms > 0,
      );
      const fallbackSlug = chooseCategory(result.data);
      setSelected(nextSelected?.slug ?? (fallbackSlug || selected));
    }

    moveTo("room");
    setError(message);
  }

  async function handleConfirm(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!selectedCategory || !activeAvailability) {
      moveTo("room");
      setError("Choose a room again so we can check live availability.");
      return;
    }
    if (!form.firstName.trim() || !form.lastName.trim()) {
      setError("Please add the lead guest's first and last name.");
      return;
    }
    if (!form.email.trim() || !form.phone.trim()) {
      setError("Please add the lead guest's email and phone number.");
      return;
    }
    if (!form.consent) {
      setError("Please accept the booking and cancellation terms.");
      return;
    }
    if (!idempotencyKey) {
      setError("Refresh the page and try again.");
      return;
    }

    setProcessing(true);
    const result = await createBooking({
      checkIn,
      checkOut,
      adults,
      children,
      categorySlug: selectedCategory.slug,
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      arrival: form.arrival,
      requests: form.requests.trim(),
      paymentOption,
      consent: form.consent,
      idempotencyKey,
    });
    setProcessing(false);

    if (!result.ok) {
      if (
        /sold out|no longer available|just taken|room is not available/i.test(
          result.message,
        )
      ) {
        await refreshAvailability(
          "That room was taken while you were booking. Choose another room and try again.",
        );
        return;
      }
      setError(result.message);
      return;
    }

    setConfirmation(result.data);
    setStep("done");
    toast.success(`Reservation received · ${result.data.reference}`);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function startAnotherBooking() {
    setStep("stay");
    setConfirmation(null);
    setAvailability(null);
    setSelected(requestedRoom && presentationFor(requestedRoom) ? requestedRoom : "");
    setForm({ ...EMPTY_FORM });
    setIdempotencyKey("");
    setPaymentOption("deposit");
    setError("");
    setProcessing(false);
    setSearching(false);
  }

  if (step === "done" && confirmation) {
    const amountLabel =
      confirmation.paymentOption === "deposit" ? "Deposit due" : "Total due";

    return (
      <div className="mx-auto max-w-3xl">
        <div className="surface-card overflow-hidden">
          <div className="bg-navy px-8 py-12 text-center text-white">
            <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-gold/15 text-gold ring-1 ring-gold/30">
              <CheckCircle2 className="size-8" />
            </span>
            <p className="mt-6 text-[10px] font-semibold tracking-[0.28em] text-gold uppercase">
              Reservation received
            </p>
            <h2 className="mt-3 font-heading text-4xl">We have your request.</h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-white/55">
              Your reference is{" "}
              <span className="font-semibold text-gold-soft">
                {confirmation.reference}
              </span>
              . Our team will confirm your stay and send payment instructions to{" "}
              {form.email}.
            </p>
          </div>

          <div className="p-7 sm:p-9">
            <div className="grid gap-8 sm:grid-cols-[1.2fr_0.8fr]">
              <div>
                <p className="eyebrow">Your reservation</p>
                <div className="mt-4 space-y-4 text-sm">
                  <div className="flex items-start gap-3">
                    <BedDouble className="mt-0.5 size-4 shrink-0 text-gold" />
                    <div>
                      <p className="font-semibold text-navy">
                        {confirmation.categoryName}
                        {confirmation.roomNumber
                          ? ` · Room ${confirmation.roomNumber}`
                          : ""}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {confirmation.nights}{" "}
                        {confirmation.nights === 1 ? "night" : "nights"} ·{" "}
                        {confirmation.adults + confirmation.children}{" "}
                        {confirmation.adults + confirmation.children === 1
                          ? "guest"
                          : "guests"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <CalendarDays className="mt-0.5 size-4 shrink-0 text-gold" />
                    <div>
                      <p className="font-semibold text-navy">
                        {formatStayDate(confirmation.checkIn)} →{" "}
                        {formatStayDate(confirmation.checkOut)}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Check-in {activeAvailability?.checkInTime ?? "14:00"} ·
                        Check-out {activeAvailability?.checkOutTime ?? "12:00"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Users className="mt-0.5 size-4 shrink-0 text-gold" />
                    <div>
                      <p className="font-semibold text-navy">
                        {form.firstName} {form.lastName}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {form.email}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-ivory p-5">
                <p className="text-xs font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                  Payment
                </p>
                <p className="mt-2 font-heading text-3xl text-navy">
                  {formatNaira(confirmation.amountDue)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {amountLabel} · payment pending
                </p>
                {confirmation.balance > 0 && (
                  <p className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs">
                    <span className="text-muted-foreground">Balance</span>
                    <span className="font-semibold text-navy">
                      {formatNaira(confirmation.balance)}
                    </span>
                  </p>
                )}
                {confirmation.holdExpiresAt && (
                  <p className="mt-4 flex items-start gap-1.5 border-t border-border pt-3 text-[10px] leading-5 text-muted-foreground">
                    <Lock className="mt-0.5 size-3 shrink-0 text-sage" />
                    Room held until{" "}
                    {formatDateTimeInZone(
                      confirmation.holdExpiresAt,
                      confirmation.timeZone,
                    )}
                    .
                  </p>
                )}
                <p className="mt-2 text-[10px] leading-5 text-muted-foreground">
                  No payment has been taken online.
                </p>
              </div>
            </div>

            <div className="mt-8 flex flex-wrap gap-3 border-t border-border pt-6">
              <Link
                href="/"
                className="inline-flex h-11 items-center rounded-full bg-navy px-6 text-sm font-semibold text-white transition-colors hover:bg-navy-800"
              >
                Back to the hotel
              </Link>
              <button
                type="button"
                onClick={startAnotherBooking}
                className="inline-flex h-11 items-center rounded-full border border-border px-6 text-sm font-semibold text-navy transition-colors hover:border-gold"
              >
                Make another booking
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 sm:gap-5">
        {STEPS.map((item, index) => {
          const active = item.key === step;
          const complete = index < stepIndex;
          return (
            <div key={item.key} className="flex items-center gap-3">
              <div
                className={cn(
                  "flex size-7 items-center justify-center rounded-full text-[11px] font-bold transition-colors",
                  active && "bg-navy text-white",
                  complete && "bg-gold text-navy",
                  !active && !complete && "border border-border bg-white text-muted-foreground",
                )}
              >
                {complete ? <Check className="size-3.5" /> : index + 1}
              </div>
              <span
                className={cn(
                  "text-xs font-semibold tracking-[0.08em] uppercase",
                  active ? "text-navy" : "text-muted-foreground",
                )}
              >
                {item.label}
              </span>
              {index < STEPS.length - 1 && (
                <span className="hidden h-px w-8 bg-border sm:block" />
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1.55fr_0.85fr] lg:items-start">
        <div className="surface-card p-6 sm:p-8">
          {step === "stay" && (
            <div>
              <p className="eyebrow">Step one</p>
              <h2 className="mt-2 font-heading text-3xl text-navy">
                When would you like to arrive?
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Rates include breakfast and access to the pool. Free cancellation
                until 48 hours before arrival.
              </p>

              <div className="mt-7 grid gap-4 sm:grid-cols-2">
                <label className="flex flex-col gap-2">
                  <span className="field-label">Check in</span>
                  <input
                    type="date"
                    value={checkIn}
                    min={today || undefined}
                    onChange={(event) => handleCheckInChange(event.target.value)}
                    className="input-luxe"
                  />
                </label>
                <label className="flex flex-col gap-2">
                  <span className="field-label">Check out</span>
                  <input
                    type="date"
                    value={checkOut}
                    min={
                      isValidIsoDate(checkIn)
                        ? addDaysIso(checkIn, 1)
                        : today || undefined
                    }
                    onChange={(event) => setCheckOutValue(event.target.value)}
                    className="input-luxe"
                  />
                </label>
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <label className="flex flex-col gap-2">
                  <span className="field-label">Adults</span>
                  <select
                    value={adults}
                    onChange={(event) => setAdults(Number(event.target.value))}
                    className="input-luxe appearance-none"
                  >
                    <option value={1}>1 adult</option>
                    <option value={2}>2 adults</option>
                    <option value={3}>3 adults</option>
                    <option value={4}>4 adults</option>
                  </select>
                </label>
                <label className="flex flex-col gap-2">
                  <span className="field-label">Children</span>
                  <select
                    value={children}
                    onChange={(event) => setChildren(Number(event.target.value))}
                    className="input-luxe appearance-none"
                  >
                    <option value={0}>No children</option>
                    <option value={1}>1 child</option>
                    <option value={2}>2 children</option>
                  </select>
                </label>
              </div>

              <div className="mt-6 flex items-start gap-2.5 rounded-xl bg-ivory p-4 text-xs leading-5 text-muted-foreground">
                <Sparkles className="mt-0.5 size-4 shrink-0 text-gold" />
                Booking direct includes a welcome drink at The Gold Room and
                priority room allocation.
              </div>

              {error && (
                <p className="mt-4 text-xs font-medium text-destructive">
                  {error}
                </p>
              )}

              <button
                type="button"
                onClick={handleStayContinue}
                disabled={searching}
                className="mt-7 inline-flex h-11 items-center gap-2 rounded-full bg-navy px-6 text-sm font-semibold text-white transition-colors hover:bg-navy-800 disabled:cursor-wait disabled:opacity-70"
              >
                {searching ? "Checking availability…" : "Choose a room"}
                <ArrowRight className="size-4" />
              </button>
            </div>
          )}

          {step === "room" && activeAvailability && (
            <div>
              <p className="eyebrow">Step two</p>
              <h2 className="mt-2 font-heading text-3xl text-navy">
                Pick your room.
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                {activeAvailability.nights}{" "}
                {activeAvailability.nights === 1 ? "night" : "nights"} · {guests}{" "}
                {guests === 1 ? "guest" : "guests"} ·{" "}
                {formatStayDate(checkIn)} to {formatStayDate(checkOut)}
              </p>

              <div className="mt-6 space-y-3">
                {activeAvailability.categories.map((roomCategory) => {
                  const isSelected = selected === roomCategory.slug;
                  const available = roomCategory.availableRooms;
                  const tooSmall = guests > roomCategory.maxOccupancy;
                  const soldOut = available === 0;
                  const image =
                    presentationFor(roomCategory.slug)?.image ?? FALLBACK_IMAGE;

                  return (
                    <button
                      key={roomCategory.slug}
                      type="button"
                      disabled={tooSmall || soldOut}
                      onClick={() => {
                        setSelected(roomCategory.slug);
                        setError("");
                      }}
                      className={cn(
                        "flex w-full gap-4 rounded-2xl border p-3 text-left transition-all",
                        isSelected
                          ? "border-gold bg-gold/5 ring-1 ring-gold/40"
                          : "border-border bg-white hover:border-gold/50",
                        (tooSmall || soldOut) &&
                          "cursor-not-allowed opacity-55 hover:border-border",
                      )}
                    >
                      <div className="relative size-24 shrink-0 overflow-hidden rounded-xl sm:size-28">
                        <Image
                          src={image}
                          alt={roomCategory.name}
                          fill
                          sizes="112px"
                          className="object-cover"
                        />
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
                        <div>
                          <div className="flex items-start justify-between gap-3">
                            <p className="font-heading text-xl text-navy">
                              {roomCategory.name}
                            </p>
                            <span
                              className={cn(
                                "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border",
                                isSelected
                                  ? "border-gold bg-gold text-navy"
                                  : "border-border bg-white",
                              )}
                            >
                              {isSelected && <Check className="size-3" />}
                            </span>
                          </div>
                          <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">
                            {describeRoom(roomCategory)}
                          </p>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs">
                            <span className="font-bold text-navy">
                              {formatNaira(roomCategory.nightlyRate)}
                            </span>
                            <span className="text-muted-foreground"> / night</span>
                          </p>
                          <span
                            className={cn(
                              "text-[10px] font-semibold tracking-[0.08em] uppercase",
                              tooSmall || soldOut
                                ? "text-clay"
                                : available <= 2
                                  ? "text-clay"
                                  : "text-sage",
                            )}
                          >
                            {soldOut
                              ? "Sold out"
                              : tooSmall
                                ? "Too small for party"
                                : available <= 2
                                  ? `${available} ${available === 1 ? "room" : "rooms"} left`
                                  : `${available} rooms available`}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {error && (
                <p className="mt-4 text-xs font-medium text-destructive">
                  {error}
                </p>
              )}

              <div className="mt-7 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => moveTo("stay")}
                  className="inline-flex h-11 items-center gap-2 rounded-full border border-border px-5 text-sm font-semibold text-navy transition-colors hover:border-gold"
                >
                  <ArrowLeft className="size-4" />
                  Back
                </button>
                <button
                  type="button"
                  onClick={handleRoomContinue}
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-navy px-6 text-sm font-semibold text-white transition-colors hover:bg-navy-800"
                >
                  Continue to details
                  <ArrowRight className="size-4" />
                </button>
              </div>
            </div>
          )}

          {step === "guest" && activeAvailability && selectedCategory && (
            <form onSubmit={handleConfirm}>
              <p className="eyebrow">Step three</p>
              <h2 className="mt-2 font-heading text-3xl text-navy">
                Who shall we expect?
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                We only need the lead guest. You can add the rest of your party
                at check-in.
              </p>

              <div className="mt-7 grid gap-4 sm:grid-cols-2">
                <label className="flex flex-col gap-2">
                  <span className="field-label">First name</span>
                  <input
                    value={form.firstName}
                    onChange={(event) =>
                      setForm({ ...form, firstName: event.target.value })
                    }
                    placeholder="Ada"
                    className="input-luxe"
                    autoComplete="given-name"
                  />
                </label>
                <label className="flex flex-col gap-2">
                  <span className="field-label">Last name</span>
                  <input
                    value={form.lastName}
                    onChange={(event) =>
                      setForm({ ...form, lastName: event.target.value })
                    }
                    placeholder="Okafor"
                    className="input-luxe"
                    autoComplete="family-name"
                  />
                </label>
                <label className="flex flex-col gap-2">
                  <span className="field-label">Email address</span>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(event) =>
                      setForm({ ...form, email: event.target.value })
                    }
                    placeholder="you@example.com"
                    className="input-luxe"
                    autoComplete="email"
                  />
                </label>
                <label className="flex flex-col gap-2">
                  <span className="field-label">Phone number</span>
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(event) =>
                      setForm({ ...form, phone: event.target.value })
                    }
                    placeholder="+234 800 000 0000"
                    className="input-luxe"
                    autoComplete="tel"
                  />
                </label>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="flex flex-col gap-2">
                  <span className="field-label">Estimated arrival</span>
                  <select
                    value={form.arrival}
                    onChange={(event) =>
                      setForm({ ...form, arrival: event.target.value })
                    }
                    className="input-luxe appearance-none"
                  >
                    <option>12:00 – 14:00</option>
                    <option>14:00 – 16:00</option>
                    <option>16:00 – 18:00</option>
                    <option>18:00 – 20:00</option>
                    <option>After 20:00</option>
                  </select>
                </label>
                <label className="flex flex-col gap-2">
                  <span className="field-label">Anything we should know?</span>
                  <input
                    value={form.requests}
                    onChange={(event) =>
                      setForm({ ...form, requests: event.target.value })
                    }
                    placeholder="Allergies, occasion, quiet room…"
                    className="input-luxe"
                  />
                </label>
              </div>

              <div className="mt-7">
                <p className="field-label">Payment</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setPaymentOption("deposit")}
                    className={cn(
                      "rounded-2xl border p-4 text-left transition-all",
                      paymentOption === "deposit"
                        ? "border-gold bg-gold/5 ring-1 ring-gold/40"
                        : "border-border bg-white hover:border-gold/50",
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex size-9 items-center justify-center rounded-full bg-navy text-gold">
                        <CreditCard className="size-4" />
                      </span>
                      <span className="rounded-full bg-gold/15 px-2.5 py-1 text-[9px] font-bold tracking-[0.1em] text-navy uppercase">
                        Recommended
                      </span>
                    </div>
                    <p className="mt-3 text-sm font-semibold text-navy">
                      Pay {depositPercentage}% deposit
                    </p>
                    <p className="mt-0.5 font-heading text-2xl text-navy">
                      {formatNaira(deposit)}
                    </p>
                    <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
                      Balance of {formatNaira(total - deposit)} at check-in
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentOption("full")}
                    className={cn(
                      "rounded-2xl border p-4 text-left transition-all",
                      paymentOption === "full"
                        ? "border-gold bg-gold/5 ring-1 ring-gold/40"
                        : "border-border bg-white hover:border-gold/50",
                    )}
                  >
                    <span className="flex size-9 items-center justify-center rounded-full bg-navy text-gold">
                      <Landmark className="size-4" />
                    </span>
                    <p className="mt-3 text-sm font-semibold text-navy">
                      Pay in full
                    </p>
                    <p className="mt-0.5 font-heading text-2xl text-navy">
                      {formatNaira(total)}
                    </p>
                    <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
                      Nothing to settle at check-in
                    </p>
                  </button>
                </div>
              </div>

              <label className="mt-5 flex items-start gap-2.5 text-xs leading-5 text-muted-foreground">
                <input
                  type="checkbox"
                  checked={form.consent}
                  onChange={(event) =>
                    setForm({ ...form, consent: event.target.checked })
                  }
                  className="mt-0.5 size-4 accent-[#0b1f33]"
                />
                <span>
                  I accept the booking terms and the cancellation policy: free
                  cancellation until {activeAvailability.cancellationHours} hours
                  before arrival, after which the first night is charged.
                </span>
              </label>

              {error && (
                <p className="mt-4 text-xs font-medium text-destructive">
                  {error}
                </p>
              )}

              <div className="mt-6 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => moveTo("room")}
                  className="inline-flex h-11 items-center gap-2 rounded-full border border-border px-5 text-sm font-semibold text-navy transition-colors hover:border-gold"
                >
                  <ArrowLeft className="size-4" />
                  Back
                </button>
                <button
                  type="submit"
                  disabled={processing}
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-gold px-6 text-sm font-semibold text-navy transition-colors hover:bg-gold-soft disabled:cursor-wait disabled:opacity-70"
                >
                  <Lock className="size-4" />
                  {processing ? "Creating your reservation…" : "Reserve your room"}
                </button>
              </div>
              <p className="mt-3 flex items-start gap-1.5 text-[10px] leading-5 text-muted-foreground">
                <ShieldCheck className="mt-0.5 size-3 shrink-0 text-sage" />
                No payment is taken online. Our team will confirm your stay and
                send secure payment instructions.
              </p>
            </form>
          )}
        </div>

        <aside className="surface-card overflow-hidden lg:sticky lg:top-28">
          <div className="relative aspect-[16/9]">
            <Image
              src={displayImage}
              alt={displayName}
              fill
              sizes="(min-width: 1024px) 32vw, 100vw"
              className="object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-navy/70 to-transparent" />
            <div className="absolute bottom-4 left-4 text-white">
              <p className="text-[10px] font-semibold tracking-[0.2em] text-gold uppercase">
                Your selection
              </p>
              <p className="mt-1 font-heading text-2xl">{displayName}</p>
            </div>
          </div>
          <div className="p-5">
            <div className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Dates</span>
                <span className="text-right text-xs font-semibold text-navy">
                  {isValidIsoDate(checkIn) && isValidIsoDate(checkOut)
                    ? `${formatStayDate(checkIn)} → ${formatStayDate(checkOut)}`
                    : "Choose your dates"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Guests</span>
                <span className="font-semibold text-navy">{guests}</span>
              </div>
              {activeAvailability && selectedCategory ? (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">
                      {formatNaira(nightlyRate)} × {nights}{" "}
                      {nights === 1 ? "night" : "nights"}
                    </span>
                    <span className="font-semibold text-navy">
                      {formatNaira(subtotal)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">
                      VAT ({taxRate}%)
                    </span>
                    <span className="font-semibold text-navy">
                      {formatNaira(vat)}
                    </span>
                  </div>
                </>
              ) : (
                <p className="rounded-xl bg-ivory p-3 text-xs leading-5 text-muted-foreground">
                  {presentation
                    ? `From ${formatNaira(presentation.rate)} per night. Choose your dates to see live availability and the exact total.`
                    : "Choose your dates to see live availability and the exact total."}
                </p>
              )}
            </div>

            {activeAvailability && selectedCategory && (
              <>
                <div className="mt-4 flex items-end justify-between border-t border-border pt-4">
                  <span className="text-sm font-semibold text-navy">Total</span>
                  <span className="font-heading text-2xl text-navy">
                    {formatNaira(total)}
                  </span>
                </div>

                {step === "guest" && (
                  <div className="mt-4 rounded-xl bg-ivory p-3.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Due now</span>
                      <span className="font-bold text-navy">
                        {formatNaira(amountDueNow)}
                      </span>
                    </div>
                    {balance > 0 && (
                      <div className="mt-1.5 flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">
                          At check-in
                        </span>
                        <span className="font-semibold text-navy">
                          {formatNaira(balance)}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            <div className="mt-5 space-y-2 border-t border-border pt-4 text-[11px] text-muted-foreground">
              <p className="flex items-center gap-2">
                <ShieldCheck className="size-3.5 text-sage" />
                Free cancellation up to{" "}
                {activeAvailability?.cancellationHours ?? 48}h before arrival
              </p>
              <p className="flex items-center gap-2">
                <Lock className="size-3.5 text-sage" />
                Secure payment arranged with the hotel
              </p>
              <p className="flex items-center gap-2">
                <CalendarDays className="size-3.5 text-sage" />
                Check-in {activeAvailability?.checkInTime ?? "14:00"} · Check-out{" "}
                {activeAvailability?.checkOutTime ?? "12:00"}
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
