import type { PaymentMethod } from "../types";

export const SITE_INFO = {
  name: "Saffron Lounge",
  tagline: "Kitchen & Dining",
  phone: "+880 1711-234890",
  phoneHref: "tel:+8801711234890",
  email: "hello@saffronlounge.com",
  emailHref: "mailto:hello@saffronlounge.com",
  address: "Rupayan Shopping Square, Block-G, Basundhara RA, Dhaka - 1229, Bangladesh",
  mapsUrl:
    "https://www.google.com/maps/place/Rupayan+Shopping+Square/@23.8238503,90.4296376,901m/data=!3m2!1e3!4b1!4m6!3m5!1s0x3755c647b763c915:0x21d7dbcd42c27567!8m2!3d23.8238503!4d90.4296376!16s%2Fg%2F11ddxqnnfd?entry=ttu&g_ep=EgoyMDI2MTIxNi4wIKXMDSoASAFQAw%3D%3D",
  mapsEmbedUrl:
    "https://maps.google.com/maps?q=Rupayan+Shopping+Square,+Block-G,+Basundhara+RA,+Dhaka+1229&ll=23.8238503,90.4296376&t=&z=16&ie=UTF8&iwloc=&output=embed",
  hours: "Open Daily 11:00 AM – 11:30 PM",
  developerName: "Arka Karmoker",
  developerUrl: "https://github.com/ArkaKarmoker",
} as const;

export interface CurrencyPreset {
  value: string;
  code: string;
  symbol: string;
  label: string;
  shortLabel: string;
  /** Default conversion rate from base Bangladeshi Taka (BDT ৳ = 1.000000). */
  rateFromBdt: number;
  rateLabel: string;
}

export const CURRENCY_PRESETS: CurrencyPreset[] = [
  {
    value: "BDT:৳",
    code: "BDT",
    symbol: "৳",
    label: "BDT (৳) — Bangladeshi Taka",
    shortLabel: "৳ BDT",
    rateFromBdt: 1,
    rateLabel: "Base currency (৳1 = ৳1)",
  },
  {
    value: "USD:$",
    code: "USD",
    symbol: "$",
    label: "USD ($) — US Dollar",
    shortLabel: "$ USD",
    rateFromBdt: 0.0082,
    rateLabel: "1 USD ≈ ৳122",
  },
  {
    value: "EUR:€",
    code: "EUR",
    symbol: "€",
    label: "EUR (€) — Euro",
    shortLabel: "€ EUR",
    rateFromBdt: 0.0076,
    rateLabel: "1 EUR ≈ ৳132",
  },
  {
    value: "GBP:£",
    code: "GBP",
    symbol: "£",
    label: "GBP (£) — British Pound",
    shortLabel: "£ GBP",
    rateFromBdt: 0.0065,
    rateLabel: "1 GBP ≈ ৳154",
  },
  {
    value: "INR:₹",
    code: "INR",
    symbol: "₹",
    label: "INR (₹) — Indian Rupee",
    shortLabel: "₹ INR",
    rateFromBdt: 0.695,
    rateLabel: "1 INR ≈ ৳1.44",
  },
  {
    value: "AED:د.إ",
    code: "AED",
    symbol: "د.إ",
    label: "AED (د.إ) — UAE Dirham",
    shortLabel: "د.إ AED",
    rateFromBdt: 0.0301,
    rateLabel: "1 AED ≈ ৳33.2",
  },
  {
    value: "SAR:﷼",
    code: "SAR",
    symbol: "﷼",
    label: "SAR (﷼) — Saudi Riyal",
    shortLabel: "﷼ SAR",
    rateFromBdt: 0.0307,
    rateLabel: "1 SAR ≈ ৳32.6",
  },
  {
    value: "CAD:C$",
    code: "CAD",
    symbol: "C$",
    label: "CAD (C$) — Canadian Dollar",
    shortLabel: "C$ CAD",
    rateFromBdt: 0.0114,
    rateLabel: "1 CAD ≈ ৳87.7",
  },
  {
    value: "AUD:A$",
    code: "AUD",
    symbol: "A$",
    label: "AUD (A$) — Australian Dollar",
    shortLabel: "A$ AUD",
    rateFromBdt: 0.0126,
    rateLabel: "1 AUD ≈ ৳79.4",
  },
];

export const PAYMENT_METHOD_OPTIONS: Array<{ value: PaymentMethod; label: string }> = [
  { value: "Stripe", label: "Stripe (Card)" },
  { value: "bKash", label: "bKash" },
  { value: "Card", label: "Card (Simulated)" },
  { value: "Mobile Banking", label: "Mobile Banking (Simulated)" },
  { value: "Cash", label: "Cash" },
];
