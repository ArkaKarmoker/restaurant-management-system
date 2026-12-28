import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { settingsApi } from "../api/services";
import { CURRENCY_PRESETS, SITE_INFO } from "../constants/site";
import type { RestaurantSettings } from "../types";
import { setActiveCurrency } from "../utils/format";

export const DEFAULT_RESTAURANT_SETTINGS: RestaurantSettings = {
  restaurant_name: SITE_INFO.name,
  tagline: SITE_INFO.tagline,
  phone: SITE_INFO.phone,
  email: SITE_INFO.email,
  address: SITE_INFO.address,
  currency_code: "BDT",
  currency_symbol: "৳",
  auto_exchange_rate: true,
  currency_exchange_rate: "1.000000",
  bin_number: "",
  vat_percentage: "0.00",
  service_charge_percentage: "0.00",
  delivery_fee: "0.00",
  free_delivery_threshold: null,
  receipt_footer: "Thank you for dining with us!",
};

export function resolveCurrencyRate(code: string, serverRate?: string | number | null): number {
  if (serverRate === undefined || serverRate === null || serverRate === "") {
    return 1;
  }
  const parsed = Number(serverRate);
  if (Number.isFinite(parsed) && parsed > 0) {
    return parsed;
  }
  const normalized = (code || "").trim().toUpperCase();
  const preset = CURRENCY_PRESETS.find((p) => p.code === normalized);
  return preset ? preset.rateFromBdt : 1;
}

export function applySettingsCurrency(
  cfg: Pick<RestaurantSettings, "currency_code" | "currency_symbol" | "currency_exchange_rate">
): void {
  setActiveCurrency({
    code: cfg.currency_code,
    symbol: cfg.currency_symbol,
    rate: resolveCurrencyRate(cfg.currency_code, cfg.currency_exchange_rate),
  });
}

export function useRestaurantSettings() {
  const query = useQuery({
    queryKey: ["restaurant-settings"],
    queryFn: settingsApi.getSettings,
    staleTime: 60_000,
    retry: false,
  });

  const settings = query.data ?? DEFAULT_RESTAURANT_SETTINGS;

  useEffect(() => {
    if (query.data?.currency_symbol) {
      applySettingsCurrency(query.data);
    }
  }, [
    query.data,
    query.data?.currency_code,
    query.data?.currency_symbol,
    query.data?.currency_exchange_rate,
  ]);

  return {
    settings,
    isLoading: query.isLoading,
    refetch: query.refetch,
  };
}
