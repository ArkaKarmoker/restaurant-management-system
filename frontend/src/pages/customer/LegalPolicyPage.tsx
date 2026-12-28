import React from "react";
import { FileText, RotateCcw, ShieldCheck } from "lucide-react";
import { Breadcrumb } from "../../components/ui/Breadcrumb";
import { FilterPills } from "../../components/ui/FilterPills";
import { PageContainer } from "../../components/ui/PageContainer";
import { SITE_INFO } from "../../constants/site";

export type PolicySlug = "terms" | "privacy" | "refund";

interface PolicySection {
  heading: string;
  body: string;
}

interface PolicyDocument {
  title: string;
  badge: string;
  updated: string;
  summary: string;
  icon: React.ComponentType<{ className?: string }>;
  sections: PolicySection[];
}

const POLICY_DOCUMENTS: Record<PolicySlug, PolicyDocument> = {
  terms: {
    title: "Terms of Service",
    badge: "Guest Agreement",
    updated: "December 2026",
    summary:
      "These demo Terms of Service govern dining room reservations, takeaway pickups, doorstep delivery orders, and account usage at Saffron Lounge.",
    icon: FileText,
    sections: [
      {
        heading: "1. Ordering & Menu Availability",
        body: "All dishes on the Saffron Lounge menu are prepared fresh to order at our Bashundhara R/A kitchen in Dhaka. Base prices are listed in Bangladeshi Taka (BDT ৳) and automatically convert when another display currency is selected. Seasonal items or limited bakery specials may become temporarily unavailable during peak dining hours.",
      },
      {
        heading: "2. Dine-In Table Selection & Reservations",
        body: "Selecting an open table during Dine-In checkout holds that table for your party upon order confirmation. If all tables are occupied, our host team assigns the next available seating in your preferred dining zone whenever possible.",
      },
      {
        heading: "3. Accounts, Billing & Acceptable Use",
        body: "Customers are responsible for maintaining the confidentiality of their login credentials and providing accurate contact details for delivery or pickup notifications. Digital bills are finalized once settled via Cash, Card, or Mobile Banking.",
      },
      {
        heading: "4. Dietary Standards & Allergens",
        body: "Saffron Lounge prepares exclusively poultry, slow-braised mutton, Atlantic salmon, and vegetarian cuisine. Please list any allergies or dietary notes in the Kitchen Notes field before placing your order.",
      },
    ],
  },
  privacy: {
    title: "Privacy Policy",
    badge: "Data & Privacy",
    updated: "December 2026",
    summary:
      "Saffron Lounge respects your privacy. This demo policy explains what account, order, and dining preference data we collect and how it is protected.",
    icon: ShieldCheck,
    sections: [
      {
        heading: "1. Information We Collect",
        body: "When you create an account or place an order, we collect your name, email address, phone number (optional), delivery address when applicable, and order history so our kitchen and dining team can fulfill your requests accurately.",
      },
      {
        heading: "2. How Your Data Is Used",
        body: "Your contact details are used strictly to coordinate dine-in seating, prepare kitchen tickets, provide real-time order status updates, and issue digital receipts. We never sell or rent guest information to third-party marketers.",
      },
      {
        heading: "3. Session & Payment Security",
        body: "Authentication uses signed JWT tokens with secure password hashing. Payment status records store only the selected payment method and transaction reference needed for digital invoicing and audit reconciliation.",
      },
      {
        heading: "4. Updating or Removing Your Information",
        body: `You may update your profile details or change your password anytime from the Profile page, or contact our hospitality team at ${SITE_INFO.email} for account assistance.`,
      },
    ],
  },
  refund: {
    title: "Refund & Cancellation Policy",
    badge: "Billing Assurance",
    updated: "December 2026",
    summary:
      "Our goal is every dish leaving the Saffron Lounge hearth meets our standards. Review how order cancellations, kitchen adjustments, and demo refunds are handled.",
    icon: RotateCcw,
    sections: [
      {
        heading: "1. Order Cancellations Before Preparation",
        body: "Orders may be cancelled at no charge while still in Pending or Confirmed status prior to kitchen preparation. Once an order enters Preparing, our chefs have already begun cooking fresh ingredients.",
      },
      {
        heading: "2. Incorrect, Missing, or Damaged Items",
        body: `If any item in your Dine-In, Takeaway, or Delivery order arrives incomplete or below expectation, please notify our team within 2 hours of fulfillment at ${SITE_INFO.phone} or ${SITE_INFO.email} for a prompt remake or full credit.`,
      },
      {
        heading: "3. Unavailable Dish Adjustments",
        body: "In the rare event an ingredient runs out immediately after checkout, our staff will contact you right away to offer an equivalent substitution or remove the item from your bill before payment settlement.",
      },
      {
        heading: "4. Refund Processing Timeline",
        body: "Approved card or mobile banking refunds are initiated within 1–2 business days and typically appear on your statement within 3–5 business days depending on your payment provider.",
      },
    ],
  },
};

const POLICY_TABS: Array<{ slug: PolicySlug; label: string; to: string }> = [
  { slug: "terms", label: "Terms of Service", to: "/terms" },
  { slug: "privacy", label: "Privacy Policy", to: "/privacy" },
  { slug: "refund", label: "Refund Policy", to: "/refund-policy" },
];

export const LegalPolicyPage: React.FC<{ policy: PolicySlug }> = ({ policy }) => {
  const doc = POLICY_DOCUMENTS[policy];
  const Icon = doc.icon;

  return (
    <PageContainer maxWidth="4xl">
      <Breadcrumb
        items={[
          { label: "Home", to: "/" },
          { label: doc.title },
        ]}
      />

      <article className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-6">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 ring-1 ring-brand-600/20">
              <Icon className="h-3.5 w-3.5" />
              {doc.badge}
            </span>
            <h1 className="mt-3 font-display text-3xl sm:text-4xl font-bold text-slate-900">
              {doc.title}
            </h1>
            <p className="mt-2 text-sm text-slate-500 max-w-2xl leading-relaxed">{doc.summary}</p>
          </div>
          <span className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-500 self-start">
            Last updated: {doc.updated}
          </span>
        </div>

        <div className="mt-8 space-y-6">
          {doc.sections.map((section) => (
            <section key={section.heading}>
              <h2 className="text-base font-bold text-slate-900">{section.heading}</h2>
              <p className="mt-1.5 font-editorial text-[15px] leading-relaxed text-slate-600">
                {section.body}
              </p>
            </section>
          ))}
        </div>

        <div className="mt-10 pt-6 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <FilterPills
            items={POLICY_TABS.map((tab) => ({ id: tab.slug, label: tab.label, to: tab.to }))}
            activeId={policy}
            className="pb-0"
          />
          <a
            href={SITE_INFO.emailHref}
            className="text-xs font-semibold text-brand-600 hover:text-brand-700"
          >
            Questions? {SITE_INFO.email}
          </a>
        </div>
      </article>
    </PageContainer>
  );
};
