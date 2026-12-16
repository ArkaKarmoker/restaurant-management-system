import type { PaymentMethod } from "../types";

export const SITE_INFO = {
  name: "Saffron Lounge",
  tagline: "Kitchen & Dining",
  phone: "+1 (555) 234-8910",
  phoneHref: "tel:+15552348910",
  email: "hello@saffronlounge.com",
  emailHref: "mailto:hello@saffronlounge.com",
  address: "420 Mercer St, SoHo, New York, NY 10013",
  mapsUrl: "https://maps.google.com/?q=SoHo+New+York+NY+10013",
  hours: "Open Daily 10:00 AM – 11:00 PM",
  developerName: "Arka Karmoker",
  developerUrl: "https://github.com/ArkaKarmoker",
} as const;

export const PAYMENT_METHOD_OPTIONS: Array<{ value: PaymentMethod; label: string }> = [
  { value: "Card", label: "Card" },
  { value: "Mobile Banking", label: "Mobile Banking" },
  { value: "Cash", label: "Cash" },
];
