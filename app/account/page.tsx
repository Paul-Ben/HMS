import { GuestPortal } from "@/components/account/guest-portal";

// The portal is session-gated: every visit reads the current guest's stay,
// folio and payments, so the route is rendered at request time. Instant
// navigation validation does not apply to it.
export const instant = false;

export default function GuestPortalPage() {
  return <GuestPortal />;
}
