import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  ExternalLink,
  Globe,
  Percent,
  Receipt,
  RefreshCw,
  Save,
  ShieldCheck,
  Sliders,
  Truck,
} from "lucide-react";
import { toast } from "sonner";
import { settingsApi } from "../../api/services";
import { AdminPageHeader } from "../../components/ui/AdminPageHeader";
import { Button } from "../../components/ui/Button";
import { FormField, Input } from "../../components/ui/FormControls";
import { InlineDivider } from "../../components/ui/InlineDivider";
import { SelectDropdown } from "../../components/ui/select";
import { CURRENCY_PRESETS } from "../../constants/site";
import {
  applySettingsCurrency,
  useRestaurantSettings,
} from "../../hooks/useRestaurantSettings";

function rateToBdtPerUnit(rateStr: string): string {
  const r = Number(rateStr);
  if (!Number.isFinite(r) || r <= 0) return "";
  return (1 / r).toFixed(2);
}

export const AdminSettingsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { settings, isLoading } = useRestaurantSettings();

  const [form, setForm] = useState({
    restaurant_name: settings.restaurant_name,
    tagline: settings.tagline,
    phone: settings.phone,
    email: settings.email,
    address: settings.address,
    currency_code: settings.currency_code,
    currency_symbol: settings.currency_symbol,
    auto_exchange_rate: Boolean(settings.auto_exchange_rate),
    currency_exchange_rate: settings.currency_exchange_rate ?? "1.000000",
    bin_number: settings.bin_number,
    vat_percentage: settings.vat_percentage,
    service_charge_percentage: settings.service_charge_percentage,
    delivery_fee: settings.delivery_fee,
    free_delivery_threshold: settings.free_delivery_threshold ?? "",
    receipt_footer: settings.receipt_footer,
  });

  const [bdtPerUnitInput, setBdtPerUnitInput] = useState<string>(() =>
    rateToBdtPerUnit(settings.currency_exchange_rate ?? "1.000000")
  );
  const [refreshingRates, setRefreshingRates] = useState(false);

  useEffect(() => {
    const rate = settings.currency_exchange_rate ?? "1.000000";
    setForm({
      restaurant_name: settings.restaurant_name,
      tagline: settings.tagline,
      phone: settings.phone,
      email: settings.email,
      address: settings.address,
      currency_code: settings.currency_code,
      currency_symbol: settings.currency_symbol,
      auto_exchange_rate: Boolean(settings.auto_exchange_rate),
      currency_exchange_rate: rate,
      bin_number: settings.bin_number,
      vat_percentage: settings.vat_percentage,
      service_charge_percentage: settings.service_charge_percentage,
      delivery_fee: settings.delivery_fee,
      free_delivery_threshold: settings.free_delivery_threshold ?? "",
      receipt_footer: settings.receipt_footer,
    });
    setBdtPerUnitInput(rateToBdtPerUnit(rate));
  }, [settings]);

  const { data: liveRatesData, isFetching: fetchingRates } = useQuery({
    queryKey: ["exchange-rates"],
    queryFn: () => settingsApi.getExchangeRates(false),
    enabled: form.auto_exchange_rate,
    staleTime: 30 * 60_000,
    retry: false,
  });

  // When Auto mode is active and live rates arrive, sync form preview rate cleanly
  useEffect(() => {
    if (!form.auto_exchange_rate || !liveRatesData?.rates) return;
    const liveRate =
      form.currency_code === "BDT" ? 1 : liveRatesData.rates[form.currency_code];
    if (typeof liveRate === "number" && liveRate > 0) {
      const formatted = liveRate.toFixed(6);
      setForm((prev) =>
        prev.currency_exchange_rate === formatted
          ? prev
          : { ...prev, currency_exchange_rate: formatted }
      );
      setBdtPerUnitInput(rateToBdtPerUnit(formatted));
    }
  }, [form.auto_exchange_rate, form.currency_code, liveRatesData]);

  const handleRefreshLiveRates = async () => {
    setRefreshingRates(true);
    try {
      const fresh = await settingsApi.getExchangeRates(true);
      queryClient.setQueryData(["exchange-rates"], fresh);
      const rate = form.currency_code === "BDT" ? 1 : fresh.rates[form.currency_code];
      if (typeof rate === "number" && rate > 0) {
        const formatted = rate.toFixed(6);
        setForm((prev) => ({ ...prev, currency_exchange_rate: formatted }));
        setBdtPerUnitInput(rateToBdtPerUnit(formatted));
      }
      toast.success(
        fresh.source === "live"
          ? "Live exchange rates refreshed from ExchangeRate-API!"
          : "Using fallback exchange rates (live provider unavailable)."
      );
    } catch {
      toast.error("Could not refresh live exchange rates right now.");
    } finally {
      setRefreshingRates(false);
    }
  };

  const handleCurrencyChange = (val: string) => {
    const preset = CURRENCY_PRESETS.find((p) => p.value === val);
    if (!preset) return;

    const liveRate =
      preset.code === "BDT"
        ? 1
        : form.auto_exchange_rate && liveRatesData?.rates?.[preset.code]
          ? liveRatesData.rates[preset.code]
          : preset.rateFromBdt;
    const formatted = liveRate.toFixed(6);

    setForm((prev) => ({
      ...prev,
      currency_code: preset.code,
      currency_symbol: preset.symbol,
      currency_exchange_rate: formatted,
    }));
    setBdtPerUnitInput(rateToBdtPerUnit(formatted));
  };

  const handleBdtPerUnitChange = (rawVal: string) => {
    setBdtPerUnitInput(rawVal);
    const num = Number(rawVal);
    if (Number.isFinite(num) && num > 0) {
      const multiplier = (1 / num).toFixed(6);
      setForm((prev) => ({ ...prev, currency_exchange_rate: multiplier }));
    }
  };

  const saveMutation = useMutation({
    mutationFn: () =>
      settingsApi.updateSettings({
        restaurant_name: form.restaurant_name.trim(),
        tagline: form.tagline.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        address: form.address.trim(),
        currency_code: form.currency_code,
        currency_symbol: form.currency_symbol,
        auto_exchange_rate: form.auto_exchange_rate,
        currency_exchange_rate:
          form.currency_code === "BDT"
            ? "1.000000"
            : form.currency_exchange_rate || "1.000000",
        bin_number: form.bin_number.trim(),
        vat_percentage: form.vat_percentage || "0.00",
        service_charge_percentage: form.service_charge_percentage || "0.00",
        delivery_fee: form.delivery_fee || "0.00",
        free_delivery_threshold:
          form.free_delivery_threshold.trim() === "" ? null : form.free_delivery_threshold,
        receipt_footer: form.receipt_footer.trim(),
      }),
    onSuccess: (updated) => {
      applySettingsCurrency(updated);
      queryClient.setQueryData(["restaurant-settings"], updated);
      queryClient.invalidateQueries({ queryKey: ["restaurant-settings"] });
      toast.success(
        `Settings saved! Store currency: ${updated.currency_code} (${updated.currency_symbol}) — ${
          updated.auto_exchange_rate ? "Auto Live Rate" : "Manual Rate"
        }`
      );
    },
  });

  const rateNum =
    form.currency_code === "BDT"
      ? 1
      : Math.max(0.000001, Number(form.currency_exchange_rate) || 1);
  const bdtPerOneUnit = rateNum > 0 ? 1 / rateNum : 1;
  const sampleBaseSubtotal = 1000; // Canonical BDT base sample (৳1,000)
  const scPct = Math.max(0, Number(form.service_charge_percentage) || 0);
  const vatPct = Math.max(0, Number(form.vat_percentage) || 0);
  const sampleBaseSc = (sampleBaseSubtotal * scPct) / 100;
  const sampleBaseVat = ((sampleBaseSubtotal + sampleBaseSc) * vatPct) / 100;
  const sampleBaseTotal = sampleBaseSubtotal + sampleBaseSc + sampleBaseVat;
  const sym = form.currency_symbol || "৳";

  const formatPreview = (baseAmt: number) => `${sym}${(baseAmt * rateNum).toFixed(2)}`;

  const isDemoLocked = Boolean(settings.demo_mode);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Restaurant & Billing Settings"
        description="Configure brand details, Auto Live API or Manual currency conversion, NBR VAT & BIN compliance, Dine-In service charge, and delivery fees"
      />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveMutation.mutate();
        }}
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
      >
        <div className="lg:col-span-8 space-y-6">
          {/* Branding & Contact */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <Building2 className="h-5 w-5 text-brand-600" />
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">
                    Restaurant Identity & Contact
                  </h2>
                  <p className="text-xs text-slate-500">
                    Printed on customer invoices and 80mm POS thermal receipts
                  </p>
                </div>
              </div>
              {isDemoLocked && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800 ring-1 ring-inset ring-amber-600/20">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Protected in Demo Mode
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Restaurant Name" required>
                <Input
                  required
                  disabled={isLoading || isDemoLocked}
                  value={form.restaurant_name}
                  onChange={(e) => setForm({ ...form, restaurant_name: e.target.value })}
                  placeholder="Saffron Lounge"
                />
              </FormField>
              <FormField label="Tagline">
                <Input
                  disabled={isLoading || isDemoLocked}
                  value={form.tagline}
                  onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                  placeholder="Kitchen & Fine Dining"
                />
              </FormField>
              <FormField label="Phone Number">
                <Input
                  disabled={isLoading || isDemoLocked}
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+880 1711-234890"
                />
              </FormField>
              <FormField label="Contact Email">
                <Input
                  type="email"
                  disabled={isLoading || isDemoLocked}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="hello@saffronlounge.com"
                />
              </FormField>
            </div>

            <FormField label="Restaurant Address">
              <Input
                disabled={isLoading || isDemoLocked}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="Rupayan Shopping Square, Block-G, Basundhara RA, Dhaka - 1229, Bangladesh"
              />
            </FormField>
          </div>

          {/* Currency, Auto/Manual Exchange Rate, VAT, Service Charge */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <Percent className="h-5 w-5 text-brand-600" />
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">
                    Currency Conversion, NBR VAT (Mushak-6.3) & Service Charge
                  </h2>
                  <p className="text-xs text-slate-500">
                    All menu prices are stored in base BDT (৳) and automatically convert across the entire website
                  </p>
                </div>
              </div>
            </div>

            {/* Auto vs Manual Conversion Mode Selector */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/75 p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wide text-slate-700">
                    Exchange Rate Mode
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Choose automatic daily market rates or set your own fixed conversion rate
                  </p>
                </div>

                <div
                  role="radiogroup"
                  aria-label="Exchange rate mode"
                  className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={form.auto_exchange_rate}
                    onClick={() => setForm((prev) => ({ ...prev, auto_exchange_rate: true }))}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      form.auto_exchange_rate
                        ? "bg-brand-600 text-white shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Globe className="h-3.5 w-3.5" />
                    Auto (Live API)
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={!form.auto_exchange_rate}
                    onClick={() => setForm((prev) => ({ ...prev, auto_exchange_rate: false }))}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      !form.auto_exchange_rate
                        ? "bg-slate-900 text-white shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Sliders className="h-3.5 w-3.5" />
                    Manual Rate
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField label="Store Display Currency">
                  <SelectDropdown
                    value={`${form.currency_code}:${form.currency_symbol}`}
                    ariaLabel="Currency preset"
                    onValueChange={handleCurrencyChange}
                    options={CURRENCY_PRESETS.map((p) => ({ value: p.value, label: p.label }))}
                  />
                </FormField>

                {form.currency_code === "BDT" ? (
                  <div className="flex flex-col justify-end">
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
                      <p className="font-bold">Base Store Currency (BDT ৳)</p>
                      <p className="text-[11px] text-emerald-700 mt-0.5">
                        1 BDT = 1 BDT
                        <InlineDivider tone="emerald" size="xs" spaced />
                        No conversion multiplier needed
                      </p>
                    </div>
                  </div>
                ) : form.auto_exchange_rate ? (
                  <div className="flex flex-col justify-end">
                    <div className="rounded-xl border border-brand-200 bg-white px-3.5 py-2.5 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-slate-900 tabular-nums">
                          1 {form.currency_code} = ৳{bdtPerOneUnit.toFixed(2)} BDT
                        </span>
                        <button
                          type="button"
                          disabled={refreshingRates || fetchingRates}
                          onClick={handleRefreshLiveRates}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50 transition"
                        >
                          <RefreshCw
                            className={`h-3 w-3 ${
                              refreshingRates || fetchingRates ? "animate-spin" : ""
                            }`}
                          />
                          Refresh
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        Live rate: ৳690 → {formatPreview(690)}{" "}
                        {liveRatesData && (
                          <span
                            className={`ml-1 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                              liveRatesData.source === "live"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-amber-50 text-amber-800"
                            }`}
                          >
                            {liveRatesData.source === "live" ? (
                              liveRatesData.cached ? (
                                <>
                                  <span>Live</span>
                                  <InlineDivider tone="emerald" size="xs" />
                                  <span>Cached</span>
                                </>
                              ) : (
                                "Live API"
                              )
                            ) : (
                              "Fallback"
                            )}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                ) : (
                  <FormField label={`Custom Rate: 1 ${form.currency_code} equals (৳ BDT)`}>
                    <Input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={bdtPerUnitInput}
                      onChange={(e) => handleBdtPerUnitChange(e.target.value)}
                      placeholder="e.g. 122.00"
                      className="h-[42px]"
                    />
                    <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                      Multiplier: 1 BDT = {rateNum.toFixed(6)} {form.currency_code}
                      <InlineDivider size="xs" spaced />
                      ৳690 → {formatPreview(690)}
                    </p>
                  </FormField>
                )}
              </div>

              {form.auto_exchange_rate && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2.5 text-[11px] text-slate-500">
                  <span>
                    Auto-synced via Redis 6h cache
                    {liveRatesData?.provider_updated_at && (
                      <>
                        <InlineDivider size="xs" spaced />
                        Updated {liveRatesData.provider_updated_at}
                      </>
                    )}
                  </span>
                  <a
                    href={liveRatesData?.provider_url || "https://www.exchangerate-api.com"}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:text-brand-700"
                  >
                    {liveRatesData?.attribution || "Rates by ExchangeRate-API"}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <FormField label="Tax / BIN Number (Mushak-6.3)">
                <Input
                  disabled={isLoading || isDemoLocked}
                  value={form.bin_number}
                  onChange={(e) => setForm({ ...form, bin_number: e.target.value })}
                  placeholder="e.g. 004829105-0102"
                />
              </FormField>
              <FormField label="VAT Percentage (%)">
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  max="30"
                  value={form.vat_percentage}
                  onChange={(e) => setForm({ ...form, vat_percentage: e.target.value })}
                  placeholder="5.00"
                />
              </FormField>
              <FormField label="Dine-In Service Charge (%)">
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  max="25"
                  value={form.service_charge_percentage}
                  onChange={(e) =>
                    setForm({ ...form, service_charge_percentage: e.target.value })
                  }
                  placeholder="5.00"
                />
              </FormField>
            </div>
          </div>

          {/* Delivery & Receipt Footer */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
              <Truck className="h-5 w-5 text-brand-600" />
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Delivery Fee & Receipt Message
                </h2>
                <p className="text-xs text-slate-500">
                  Stored in base BDT (৳) and automatically converted to {form.currency_code} at checkout
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Standard Delivery Fee (Base ৳ BDT)">
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.delivery_fee}
                  onChange={(e) => setForm({ ...form, delivery_fee: e.target.value })}
                  placeholder="80.00"
                />
                {form.currency_code !== "BDT" && Number(form.delivery_fee) > 0 && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Displays as {formatPreview(Number(form.delivery_fee))} {form.currency_code}
                  </p>
                )}
              </FormField>
              <FormField label="Free Delivery Minimum (Base ৳ BDT, optional)">
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.free_delivery_threshold}
                  onChange={(e) =>
                    setForm({ ...form, free_delivery_threshold: e.target.value })
                  }
                  placeholder="1500.00"
                />
                {form.currency_code !== "BDT" && Number(form.free_delivery_threshold) > 0 && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Displays as {formatPreview(Number(form.free_delivery_threshold))}{" "}
                    {form.currency_code}
                  </p>
                )}
              </FormField>
            </div>

            <FormField label="Thermal Receipt Footer Note">
              <Input
                disabled={isLoading || isDemoLocked}
                value={form.receipt_footer}
                onChange={(e) => setForm({ ...form, receipt_footer: e.target.value })}
                placeholder="Thank you for dining at Saffron Lounge, Rupayan Shopping Square!"
              />
            </FormField>
          </div>
        </div>

        {/* Live Receipt Preview */}
        <div className="lg:col-span-4 space-y-4 lg:sticky lg:top-24">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <Receipt className="h-4 w-4 text-brand-600" />
              <span>Live Dine-In Receipt Preview</span>
            </div>

            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/80 p-4 font-mono text-xs text-slate-800 space-y-2">
              <div className="text-center border-b border-dashed border-slate-300 pb-2">
                <p className="font-extrabold text-sm text-slate-900">
                  {(form.restaurant_name || "SAFFRON LOUNGE").toUpperCase()}
                </p>
                {form.address && <p className="text-[11px] text-slate-500">{form.address}</p>}
                {form.bin_number && (
                  <p className="text-[11px] font-bold text-slate-700 mt-0.5">
                    BIN: {form.bin_number} (Mushak-6.3)
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <div className="flex justify-between">
                  <span>Sample Food Subtotal</span>
                  <span>{formatPreview(sampleBaseSubtotal)}</span>
                </div>
                {scPct > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Service Charge ({scPct}%)</span>
                    <span>{formatPreview(sampleBaseSc)}</span>
                  </div>
                )}
                {vatPct > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>VAT ({vatPct}%)</span>
                    <span>{formatPreview(sampleBaseVat)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-dashed border-slate-300 pt-1.5 text-sm font-extrabold text-slate-900">
                  <span>GRAND TOTAL</span>
                  <span>{formatPreview(sampleBaseTotal)}</span>
                </div>
              </div>

              {form.receipt_footer && (
                <p className="border-t border-dashed border-slate-300 pt-2 text-center text-[11px] text-slate-500">
                  {form.receipt_footer}
                </p>
              )}
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              disabled={saveMutation.isPending}
            >
              <Save className="h-4 w-4" />
              {saveMutation.isPending ? "Saving Settings..." : "Save Restaurant Settings"}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
};
