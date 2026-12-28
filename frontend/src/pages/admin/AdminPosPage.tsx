import React, { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Armchair,
  Banknote,
  CheckCircle2,
  ChefHat,
  CreditCard,
  Minus,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Tag,
  TicketPercent,
  Trash2,
  Truck,
  User as UserIcon,
  Utensils,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { extractApiError } from "../../api/client";
import { couponsApi, menuApi, ordersApi, tablesApi } from "../../api/services";
import { AdminPageHeader } from "../../components/ui/AdminPageHeader";
import { Button } from "../../components/ui/Button";
import { Checkbox } from "../../components/ui/Checkbox";
import { DishImage } from "../../components/ui/DishImage";
import { Input } from "../../components/ui/FormControls";
import { Modal } from "../../components/ui/Modal";
import { SimpleTooltip } from "../../components/ui/tooltip";
import { useRestaurantSettings } from "../../hooks/useRestaurantSettings";
import type {
  CouponValidationResponse,
  FoodAddOn,
  FoodItem,
  FoodVariation,
  OrderType,
  PaymentMethod,
  PosOrderResponse,
  RestaurantSettings,
} from "../../types";
import {
  convertCurrency,
  formatCurrency,
  formatDateTime,
  formatDisplayCurrency,
  toBaseCurrency,
  useActiveCurrency,
} from "../../utils/format";
import {
  getFoodDisplayPricing,
  getFoodEffectiveBasePrice,
  getVariationDiscountPercentage,
  getVariationEffectivePrice,
  getVariationHasDiscount,
  getVariationOriginalPrice,
} from "../../utils/pricing";

function generatePosIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `pos-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

interface PosTicketLine {
  key: string;
  food: FoodItem;
  variation: FoodVariation | null;
  addons: FoodAddOn[];
  quantity: number;
  originalUnitPrice: number;
  unitPrice: number;
}

const DISCOUNT_PRESETS = [0, 5, 10, 15];

const ORDER_TYPE_OPTIONS: { value: OrderType; label: string; icon: React.ReactNode }[] = [
  { value: "Dine-In", label: "Dine-In", icon: <Armchair className="h-3.5 w-3.5" /> },
  { value: "Takeaway", label: "Takeaway", icon: <ShoppingBag className="h-3.5 w-3.5" /> },
  { value: "Delivery", label: "Delivery", icon: <Truck className="h-3.5 w-3.5" /> },
];

const PAYMENT_ICON: Record<PaymentMethod, React.ReactNode> = {
  Cash: <Banknote className="h-4 w-4" />,
  Card: <CreditCard className="h-4 w-4" />,
  "Mobile Banking": <Smartphone className="h-4 w-4" />,
  Stripe: <CreditCard className="h-4 w-4" />,
  bKash: <Smartphone className="h-4 w-4" />,
};

function buildLineKey(
  foodId: number,
  variationId: number | null,
  addonIds: number[]
): string {
  return `${foodId}:${variationId ?? "base"}:${[...addonIds].sort((a, b) => a - b).join(",")}`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function printThermalTicket(
  receipt: PosOrderResponse,
  mode: "receipt" | "kot",
  settings: RestaurantSettings
) {
  const win = window.open("", "_blank", "width=420,height=680");
  if (!win) {
    window.print();
    return;
  }

  const isKot = mode === "kot";
  const itemsHtml = receipt.items
    .map((item) => {
      const addonsHtml = (item.addons_snapshot ?? [])
        .map(
          (a) =>
            `<div class="addon">+ ${escapeHtml(a.name)}${
              isKot ? "" : ` (${formatCurrency(a.price)})`
            }</div>`
        )
        .join("");

      const varTag = item.variation_name ? ` [${escapeHtml(item.variation_name)}]` : "";

      if (isKot) {
        return `
          <div class="kot-row">
            <div class="kot-qty">${item.quantity}x</div>
            <div class="kot-name">
              <strong>${escapeHtml(item.food_name)}${varTag}</strong>
              ${addonsHtml}
            </div>
          </div>
        `;
      }

      const discTag =
        !isKot && Number(item.item_discount_amount || 0) > 0 && item.discount_label
          ? ` (${escapeHtml(item.discount_label)})`
          : "";

      return `
        <div class="item-row">
          <div class="item-main">
            <span>${item.quantity}x ${escapeHtml(item.food_name)}${varTag}${discTag}</span>
            <span>${formatCurrency(item.subtotal)}</span>
          </div>
          ${addonsHtml}
        </div>
      `;
    })
    .join("");

  const itemSavingsAmt = Number(receipt.item_discount_total || 0);
  const discountAmt = Number(receipt.discount_amount || receipt.pos_meta.discount_amount || 0);
  const serviceChargeAmt = Number(receipt.service_charge_amount || 0);
  const vatAmt = Number(receipt.vat_amount || 0);
  const vatPct = Number(receipt.vat_percentage_snapshot || 0);
  const deliveryFeeAmt = Number(receipt.delivery_fee_amount || 0);
  const cashReceived = receipt.pos_meta.cash_received ? Number(receipt.pos_meta.cash_received) : null;
  const changeDue = receipt.pos_meta.change_due ? Number(receipt.pos_meta.change_due) : null;
  const discountLabel = receipt.coupon_code
    ? `Discount (${escapeHtml(receipt.coupon_code)})`
    : Number(receipt.pos_meta.discount_percent) > 0
      ? `Discount (${receipt.pos_meta.discount_percent}%)`
      : "Discount";

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${isKot ? "KOT" : "Receipt"} — ${escapeHtml(receipt.order_number)}</title>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+Bengali:wght@400..800&text=%E0%A7%B3&display=swap" />
  <style>
    @page { size: 80mm auto; margin: 4mm; }
    * { box-sizing: border-box; }
    body {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Noto Sans Bengali", monospace;
      font-size: 12px;
      color: #0f172a;
      margin: 0;
      padding: 12px;
      width: 300px;
    }
    .center { text-align: center; }
    .brand { font-size: 16px; font-weight: 800; letter-spacing: 0.03em; }
    .muted { color: #475569; font-size: 11px; }
    .divider { border-top: 1px dashed #94a3b8; margin: 10px 0; }
    .meta-row, .item-main, .total-row { display: flex; justify-content: space-between; gap: 8px; }
    .meta-row { margin: 2px 0; font-size: 11px; }
    .item-row { margin: 6px 0; }
    .addon { font-size: 11px; color: #475569; padding-left: 14px; }
    .total-row { margin: 3px 0; }
    .grand { font-size: 15px; font-weight: 800; margin-top: 4px; }
    .badge {
      display: inline-block;
      border: 1px solid #0f172a;
      padding: 2px 8px;
      font-weight: 800;
      font-size: 11px;
      margin-top: 6px;
    }
    .kot-header { font-size: 18px; font-weight: 900; border: 2px solid #0f172a; padding: 4px; }
    .kot-row { display: flex; gap: 10px; margin: 8px 0; font-size: 14px; }
    .kot-qty { font-weight: 900; min-width: 30px; }
    .notes { margin-top: 8px; padding: 6px; border: 1px dashed #0f172a; font-size: 12px; }
  </style>
</head>
<body>
  ${
    isKot
      ? `
    <div class="center kot-header">KITCHEN ORDER TICKET</div>
    <div class="divider"></div>
    <div class="meta-row"><span>Order #:</span><strong>${escapeHtml(receipt.order_number)}</strong></div>
    <div class="meta-row"><span>Type:</span><strong>${escapeHtml(receipt.order_type)}${
          receipt.table_number ? ` — Table ${escapeHtml(receipt.table_number)}` : ""
        }</strong></div>
    <div class="meta-row"><span>Time:</span><span>${escapeHtml(formatDateTime(receipt.created_at))}</span></div>
    <div class="meta-row"><span>Cashier:</span><span>${escapeHtml(receipt.pos_meta.cashier_name)}</span></div>
    <div class="divider"></div>
    ${itemsHtml}
    ${
      receipt.notes
        ? `<div class="notes"><strong>NOTES:</strong> ${escapeHtml(receipt.notes)}</div>`
        : ""
    }
  `
      : `
    <div class="center">
      <div class="brand">${escapeHtml(settings.restaurant_name.toUpperCase())}</div>
      <div class="muted">${escapeHtml(settings.address)}</div>
      <div class="muted">${escapeHtml(settings.phone)}</div>
      ${
        settings.bin_number
          ? `<div class="muted">BIN: ${escapeHtml(settings.bin_number)} (Mushak-6.3)</div>`
          : ""
      }
    </div>
    <div class="divider"></div>
    <div class="meta-row"><span>Bill #:</span><strong>${escapeHtml(receipt.payment?.bill_number || "-")}</strong></div>
    <div class="meta-row"><span>Order #:</span><strong>${escapeHtml(receipt.order_number)}</strong></div>
    <div class="meta-row"><span>Date:</span><span>${escapeHtml(formatDateTime(receipt.created_at))}</span></div>
    <div class="meta-row"><span>Service:</span><span>${escapeHtml(receipt.order_type)}${
          receipt.table_number ? ` (Table ${escapeHtml(receipt.table_number)})` : ""
        }</span></div>
    <div class="meta-row"><span>Cashier:</span><span>${escapeHtml(receipt.pos_meta.cashier_name)}</span></div>
    ${
      receipt.pos_meta.guest_name
        ? `<div class="meta-row"><span>Guest:</span><span>${escapeHtml(receipt.pos_meta.guest_name)}</span></div>`
        : ""
    }
    <div class="divider"></div>
    ${itemsHtml}
    <div class="divider"></div>
    ${
      itemSavingsAmt > 0
        ? `<div class="total-row"><span>Menu Offer Savings</span><span>-${formatCurrency(
            itemSavingsAmt
          )}</span></div>`
        : ""
    }
    <div class="total-row"><span>Subtotal</span><span>${formatCurrency(receipt.subtotal)}</span></div>
    ${
      discountAmt > 0
        ? `<div class="total-row"><span>${discountLabel}</span><span>-${formatCurrency(
            discountAmt
          )}</span></div>`
        : ""
    }
    ${
      serviceChargeAmt > 0
        ? `<div class="total-row"><span>Service Charge</span><span>${formatCurrency(
            serviceChargeAmt
          )}</span></div>`
        : ""
    }
    ${
      vatAmt > 0
        ? `<div class="total-row"><span>VAT${vatPct > 0 ? ` (${vatPct}%)` : ""}</span><span>${formatCurrency(
            vatAmt
          )}</span></div>`
        : ""
    }
    ${
      deliveryFeeAmt > 0
        ? `<div class="total-row"><span>Delivery Fee</span><span>${formatCurrency(
            deliveryFeeAmt
          )}</span></div>`
        : ""
    }
    <div class="total-row grand"><span>TOTAL</span><span>${formatCurrency(receipt.total_amount)}</span></div>
    <div class="divider"></div>
    <div class="meta-row"><span>Payment:</span><strong>${escapeHtml(
      receipt.payment?.payment_method || "Cash"
    )}</strong></div>
    ${
      cashReceived !== null
        ? `<div class="meta-row"><span>Cash Tendered:</span><span>${formatCurrency(cashReceived)}</span></div>`
        : ""
    }
    ${
      changeDue !== null
        ? `<div class="meta-row"><span>Change Due:</span><strong>${formatCurrency(changeDue)}</strong></div>`
        : ""
    }
    <div class="center">
      <div class="badge">${escapeHtml((receipt.payment?.payment_status || "Pending").toUpperCase())}</div>
      <p class="muted" style="margin-top:10px;">${escapeHtml(
        settings.receipt_footer || `Thank you for dining with ${settings.restaurant_name}!`
      )}</p>
    </div>
  `
  }
  <script>window.onload = function() { window.focus(); window.print(); };</script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
}

export const AdminPosPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { settings } = useRestaurantSettings();
  const activeCurrency = useActiveCurrency();

  // Catalog filters
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");

  // Live POS ticket
  const [ticket, setTicket] = useState<PosTicketLine[]>([]);
  const [orderType, setOrderType] = useState<OrderType>("Dine-In");
  const [selectedTableId, setSelectedTableId] = useState<number | null>(null);
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [couponInput, setCouponInput] = useState<string>("");
  const [appliedPromo, setAppliedPromo] = useState<CouponValidationResponse | null>(null);
  const [applyingCoupon, setApplyingCoupon] = useState<boolean>(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("Cash");
  const [payNow, setPayNow] = useState<boolean>(true);
  const [completeImmediately, setCompleteImmediately] = useState<boolean>(false);
  const [cashReceivedInput, setCashReceivedInput] = useState<string>("");
  const idempotencyKeyRef = useRef<string>(generatePosIdempotencyKey());

  // Variation & add-on picker modal when clicking a customizable dish
  const [customizingFood, setCustomizingFood] = useState<FoodItem | null>(null);
  const [pickedVariationId, setPickedVariationId] = useState<number | null>(null);
  const [pickedAddonIds, setPickedAddonIds] = useState<number[]>([]);

  // Post-order receipt & KOT modal
  const [completedOrder, setCompletedOrder] = useState<PosOrderResponse | null>(null);
  const [receiptTab, setReceiptTab] = useState<"receipt" | "kot">("receipt");

  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: () => menuApi.getCategories(),
  });

  const { data: foods = [], isLoading: loadingFoods } = useQuery({
    queryKey: ["pos-foods"],
    queryFn: () => menuApi.getFoods({ is_available: true }),
  });

  const { data: tables = [] } = useQuery({
    queryKey: ["pos-tables"],
    queryFn: () => tablesApi.getTables(),
  });

  const { data: paymentMethods = [] } = useQuery({
    queryKey: ["payment-methods"],
    queryFn: () => ordersApi.getPaymentMethods(),
  });

  const activePaymentMethods = useMemo(() => {
    const active = paymentMethods.filter((m) => m.is_active);
    if (active.length > 0) return active;
    return [
      { id: 1, method: "Cash" as PaymentMethod, label: "Cash", is_active: true, display_order: 1, updated_at: "" },
    ];
  }, [paymentMethods]);

  const effectivePaymentMethod: PaymentMethod = activePaymentMethods.some(
    (m) => m.method === paymentMethod
  )
    ? paymentMethod
    : activePaymentMethods[0].method;

  const availableTables = useMemo(
    () => tables.filter((t) => t.status === "Available"),
    [tables]
  );

  const rootCategories = useMemo(
    () => categories.filter((c) => !c.parent),
    [categories]
  );

  const selectedCategoryIds = useMemo(() => {
    if (selectedCategory === "all") return null;
    const rootId = Number(selectedCategory);
    const ids = new Set<number>([rootId]);
    for (const c of categories) {
      if (c.parent === rootId) ids.add(c.id);
    }
    return ids;
  }, [categories, selectedCategory]);

  const filteredFoods = useMemo(() => {
    const q = search.trim().toLowerCase();
    return foods.filter((f) => {
      if (selectedCategoryIds && !selectedCategoryIds.has(f.category)) return false;
      if (q && !f.name.toLowerCase().includes(q) && !f.category_name.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [foods, search, selectedCategoryIds]);

  // Ticket totals (synchronized with backend RestaurantSettings VAT / Service Charge / Delivery Fee)
  const subtotal = useMemo(
    () => ticket.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0),
    [ticket]
  );
  const posDiscountAmount = useMemo(
    () => Math.round(subtotal * (discountPercent / 100) * 100) / 100,
    [subtotal, discountPercent]
  );
  const promoDiscountAmount = useMemo(
    () => (appliedPromo ? Math.min(subtotal, Number(appliedPromo.discount_amount || 0)) : 0),
    [appliedPromo, subtotal]
  );
  const discountAmount = useMemo(
    () => Math.min(subtotal, Math.round((posDiscountAmount + promoDiscountAmount) * 100) / 100),
    [posDiscountAmount, promoDiscountAmount, subtotal]
  );
  const taxableBase = useMemo(
    () => Math.max(0, Math.round((subtotal - discountAmount) * 100) / 100),
    [subtotal, discountAmount]
  );
  const serviceChargePct = Number(settings.service_charge_percentage || 0);
  const vatPct = Number(settings.vat_percentage || 0);
  const configuredDeliveryFee = Number(settings.delivery_fee || 0);
  const freeDeliveryThreshold =
    settings.free_delivery_threshold !== null && settings.free_delivery_threshold !== ""
      ? Number(settings.free_delivery_threshold)
      : null;

  const serviceChargeAmount = useMemo(
    () =>
      orderType === "Dine-In" && serviceChargePct > 0
        ? Math.round(taxableBase * (serviceChargePct / 100) * 100) / 100
        : 0,
    [orderType, serviceChargePct, taxableBase]
  );
  const vatAmount = useMemo(
    () =>
      vatPct > 0
        ? Math.round((taxableBase + serviceChargeAmount) * (vatPct / 100) * 100) / 100
        : 0,
    [serviceChargeAmount, taxableBase, vatPct]
  );
  const deliveryFeeAmount = useMemo(() => {
    if (orderType !== "Delivery" || configuredDeliveryFee <= 0) return 0;
    if (freeDeliveryThreshold !== null && taxableBase >= freeDeliveryThreshold) return 0;
    return Math.round(configuredDeliveryFee * 100) / 100;
  }, [configuredDeliveryFee, freeDeliveryThreshold, orderType, taxableBase]);

  const totalPayable = useMemo(
    () =>
      Math.max(
        0,
        Math.round(
          (taxableBase + serviceChargeAmount + vatAmount + deliveryFeeAmount) * 100
        ) / 100
      ),
    [deliveryFeeAmount, serviceChargeAmount, taxableBase, vatAmount]
  );
  const totalItemCount = useMemo(
    () => ticket.reduce((sum, line) => sum + line.quantity, 0),
    [ticket]
  );
  const itemDiscountSavings = useMemo(
    () =>
      Math.round(
        ticket.reduce(
          (sum, line) => sum + Math.max(0, line.originalUnitPrice - line.unitPrice) * line.quantity,
          0
        ) * 100
      ) / 100,
    [ticket]
  );

  useEffect(() => {
    idempotencyKeyRef.current = generatePosIdempotencyKey();
  }, [
    ticket,
    orderType,
    selectedTableId,
    effectivePaymentMethod,
    payNow,
    completeImmediately,
    discountPercent,
    appliedPromo?.coupon.code,
    cashReceivedInput,
    guestName,
    guestPhone,
    notes,
    deliveryAddress,
  ]);

  const totalPayableDisplay = useMemo(
    () => convertCurrency(totalPayable),
    [totalPayable, activeCurrency.rate]
  );

  const parsedCashReceivedDisplay =
    cashReceivedInput.trim() === "" ? null : Number.parseFloat(cashReceivedInput);
  const cashShortfall =
    effectivePaymentMethod === "Cash" &&
    payNow &&
    parsedCashReceivedDisplay !== null &&
    !Number.isNaN(parsedCashReceivedDisplay) &&
    parsedCashReceivedDisplay < totalPayableDisplay;
  const changeDueDisplay =
    effectivePaymentMethod === "Cash" &&
    payNow &&
    parsedCashReceivedDisplay !== null &&
    !Number.isNaN(parsedCashReceivedDisplay) &&
    parsedCashReceivedDisplay >= totalPayableDisplay
      ? Math.round((parsedCashReceivedDisplay - totalPayableDisplay) * 100) / 100
      : null;

  const getTicketQtyForFood = (foodId: number, lines: PosTicketLine[] = ticket): number =>
    lines.filter((l) => l.food.id === foodId).reduce((sum, l) => sum + l.quantity, 0);

  const addLineToTicket = (
    food: FoodItem,
    addons: FoodAddOn[],
    variation: FoodVariation | null = null
  ) => {
    if (
      food.is_out_of_stock ||
      (food.stock_quantity !== null && food.stock_quantity !== undefined && food.stock_quantity <= 0)
    ) {
      toast.error(`"${food.name}" is currently sold out.`);
      return;
    }

    const currentFoodQty = getTicketQtyForFood(food.id);
    if (
      food.stock_quantity !== null &&
      food.stock_quantity !== undefined &&
      currentFoodQty + 1 > food.stock_quantity
    ) {
      toast.error(`Only ${food.stock_quantity} left in stock for "${food.name}".`);
      return;
    }

    const availVars = (food.variations ?? []).filter((v) => v.is_available);
    const resolvedVar =
      variation ??
      (availVars.length > 0 ? availVars.find((v) => v.is_default) ?? availVars[0] : null);
    const addonIds = addons.map((a) => a.id);
    const key = buildLineKey(food.id, resolvedVar?.id ?? null, addonIds);
    const origBase = resolvedVar ? getVariationOriginalPrice(resolvedVar) : Number(food.price);
    const effBase = resolvedVar
      ? getVariationEffectivePrice(resolvedVar)
      : getFoodEffectiveBasePrice(food);
    const addonsSum = addons.reduce((acc, a) => acc + Number(a.price), 0);
    const originalUnitPrice = origBase + addonsSum;
    const unitPrice = effBase + addonsSum;

    setTicket((prev) => {
      const idx = prev.findIndex((line) => line.key === key);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [
        ...prev,
        { key, food, variation: resolvedVar, addons, quantity: 1, originalUnitPrice, unitPrice },
      ];
    });
  };

  const handleDishClick = (food: FoodItem) => {
    if (
      food.is_out_of_stock ||
      (food.stock_quantity !== null && food.stock_quantity !== undefined && food.stock_quantity <= 0)
    ) {
      toast.error(`"${food.name}" is currently sold out.`);
      return;
    }
    const availableVariations = (food.variations ?? []).filter((v) => v.is_available);
    const availableAddons = (food.addons ?? []).filter((a) => a.is_available);
    if (availableVariations.length > 0 || availableAddons.length > 0) {
      const defVar =
        availableVariations.find((v) => v.is_default) ?? availableVariations[0] ?? null;
      setCustomizingFood(food);
      setPickedVariationId(defVar ? defVar.id : null);
      setPickedAddonIds([]);
      return;
    }
    addLineToTicket(food, [], null);
  };

  const updateLineQuantity = (key: string, delta: number) => {
    if (delta > 0) {
      const target = ticket.find((l) => l.key === key);
      if (
        target &&
        target.food.stock_quantity !== null &&
        target.food.stock_quantity !== undefined
      ) {
        const currentFoodQty = getTicketQtyForFood(target.food.id);
        if (currentFoodQty + delta > target.food.stock_quantity) {
          toast.error(
            `Only ${target.food.stock_quantity} left in stock for "${target.food.name}".`
          );
          return;
        }
      }
    }
    setTicket((prev) =>
      prev
        .map((line) =>
          line.key === key ? { ...line, quantity: line.quantity + delta } : line
        )
        .filter((line) => line.quantity > 0)
    );
  };

  const removeLine = (key: string) => {
    setTicket((prev) => prev.filter((line) => line.key !== key));
  };

  const resetTicket = () => {
    setTicket([]);
    setSelectedTableId(null);
    setGuestName("");
    setGuestPhone("");
    setNotes("");
    setDeliveryAddress("");
    setDiscountPercent(0);
    setCouponInput("");
    setAppliedPromo(null);
    setCashReceivedInput("");
    setPayNow(true);
    setCompleteImmediately(false);
    idempotencyKeyRef.current = generatePosIdempotencyKey();
  };

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    if (subtotal <= 0) {
      toast.error("Add items to the ticket before applying a promo code.");
      return;
    }
    setApplyingCoupon(true);
    try {
      const res = await couponsApi.validateCoupon({ code, subtotal: subtotal.toFixed(2) });
      setAppliedPromo(res);
      setCouponInput(res.coupon.code);
      toast.success(`Promo ${res.coupon.code} applied (-${formatCurrency(res.discount_amount)})`);
    } catch (err) {
      setAppliedPromo(null);
      toast.error(extractApiError(err, "Invalid promo code."));
    } finally {
      setApplyingCoupon(false);
    }
  };

  const submitMutation = useMutation({
    mutationFn: () =>
      ordersApi.createPosOrder({
        items: ticket.map((line) => ({
          food_item: line.food.id,
          ...(line.variation ? { variation_id: line.variation.id } : {}),
          quantity: line.quantity,
          addon_ids: line.addons.map((a) => a.id),
        })),
        order_type: orderType,
        table: orderType === "Dine-In" ? selectedTableId : null,
        payment_method: effectivePaymentMethod,
        pay_now: payNow,
        complete_immediately: payNow && completeImmediately,
        discount_percent: discountPercent,
        ...(appliedPromo ? { coupon_code: appliedPromo.coupon.code } : {}),
        cash_received:
          effectivePaymentMethod === "Cash" &&
          payNow &&
          parsedCashReceivedDisplay !== null &&
          !Number.isNaN(parsedCashReceivedDisplay)
            ? toBaseCurrency(parsedCashReceivedDisplay)
            : null,
        guest_name: guestName.trim(),
        guest_phone: guestPhone.trim(),
        notes: notes.trim(),
        delivery_address: orderType === "Delivery" ? deliveryAddress.trim() : "",
        idempotency_key: idempotencyKeyRef.current,
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
      queryClient.invalidateQueries({ queryKey: ["admin-payments"] });
      queryClient.invalidateQueries({ queryKey: ["pos-foods"] });
      queryClient.invalidateQueries({ queryKey: ["foods"] });
      queryClient.invalidateQueries({ queryKey: ["admin-foods"] });
      queryClient.invalidateQueries({ queryKey: ["coupons"] });
      queryClient.invalidateQueries({ queryKey: ["pos-tables"] });
      queryClient.invalidateQueries({ queryKey: ["admin-tables"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      setCompletedOrder(created);
      setReceiptTab("receipt");
      resetTicket();
      toast.success(`POS Order ${created.order_number} created!`);
    },
  });

  const handleCheckout = () => {
    if (ticket.length === 0) {
      toast.error("Add at least one dish to the ticket.");
      return;
    }
    if (orderType === "Delivery" && !deliveryAddress.trim()) {
      toast.error("Please enter a delivery address.");
      return;
    }
    if (cashShortfall) {
      toast.error("Cash received is less than the total payable.");
      return;
    }
    submitMutation.mutate();
  };

  return (
    <div className="flex flex-col gap-4 lg:h-[calc(100vh-8rem)] lg:overflow-hidden">
      <div className="shrink-0">
        <AdminPageHeader
          title="POS Terminal"
          description="Fast counter ordering, instant billing, cash change calculation, and thermal receipt / KOT printing"
          actions={
            <div className="flex items-center gap-2">
              {ticket.length > 0 && (
                <Button variant="secondary" size="md" onClick={resetTicket}>
                  <RotateCcw className="h-4 w-4" /> Clear Ticket
                </Button>
              )}
            </div>
          }
        />
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* LEFT PANE: Menu Catalog (Independent Scroll) */}
        <section className="lg:col-span-7 2xl:col-span-8 flex flex-col min-h-0 gap-3.5">
          <div className="shrink-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2.5">
            {/* Search */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search dishes or category..."
                aria-label="Search POS menu"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-10 pr-9 text-sm text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear POS search"
                  onClick={() => setSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Category Pills */}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedCategory("all")}
                className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                  selectedCategory === "all"
                    ? "bg-brand-600 text-white shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                All ({foods.length})
              </button>
              {(rootCategories.length > 0 ? rootCategories : categories).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(String(cat.id))}
                  className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                    selectedCategory === String(cat.id)
                      ? "bg-brand-600 text-white shadow-sm"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          {/* Dish Grid (Independent Scroll Container) */}
          <div className="flex-1 min-h-0 lg:overflow-y-auto overscroll-contain lg:pr-1 pb-1">
            {loadingFoods ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 2xl:grid-cols-4 gap-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-44 rounded-2xl border border-slate-200 bg-white animate-pulse"
                />
              ))}
            </div>
          ) : filteredFoods.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <Utensils className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2 text-sm font-bold text-slate-700">No matching available dishes</p>
              <p className="text-xs text-slate-500 mt-0.5">
                Try another keyword or switch category.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 2xl:grid-cols-4 gap-3">
              {filteredFoods.map((food) => {
                const availableAddonsCount = (food.addons ?? []).filter((a) => a.is_available).length;
                const availableVars = (food.variations ?? []).filter((v) => v.is_available);
                const pricing = getFoodDisplayPricing(food);
                const inTicketQty = ticket
                  .filter((l) => l.food.id === food.id)
                  .reduce((sum, l) => sum + l.quantity, 0);
                const isSoldOut =
                  Boolean(food.is_out_of_stock) ||
                  (food.stock_quantity !== null &&
                    food.stock_quantity !== undefined &&
                    food.stock_quantity <= 0);
                const hasFixedStock =
                  food.stock_quantity !== null && food.stock_quantity !== undefined;

                return (
                  <div
                    key={food.id}
                    role="button"
                    tabIndex={isSoldOut ? -1 : 0}
                    aria-disabled={isSoldOut}
                    onClick={() => handleDishClick(food)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleDishClick(food);
                      }
                    }}
                    className={`group relative flex flex-col overflow-hidden rounded-2xl border bg-white text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                      isSoldOut
                        ? "border-slate-200 opacity-60 cursor-not-allowed"
                        : inTicketQty > 0
                          ? "border-brand-500 ring-1 ring-brand-500/20 cursor-pointer hover:shadow-md"
                          : "border-slate-200 hover:border-brand-300 cursor-pointer hover:shadow-md"
                    }`}
                  >
                    <div className="relative aspect-[16/11] w-full overflow-hidden bg-slate-100">
                      <DishImage
                        src={food.image}
                        alt={food.name}
                        variant="card"
                        fallbackTitle={food.name}
                        className="h-full w-full"
                        imgClassName="transition-transform duration-300 group-hover:scale-105"
                      />
                      {hasFixedStock && (
                        <span
                          className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-extrabold text-white shadow ${
                            isSoldOut
                              ? "bg-rose-600"
                              : (food.stock_quantity ?? 0) <= 5
                                ? "bg-amber-500"
                                : "bg-slate-900/75 backdrop-blur-sm"
                          }`}
                        >
                          {isSoldOut ? "Sold Out" : `${food.stock_quantity} left`}
                        </span>
                      )}
                      {pricing.hasActiveDiscount && pricing.discountBadge && !isSoldOut && (
                        <span
                          className={`absolute ${hasFixedStock ? "left-2 top-8" : "left-2 top-2"} inline-flex items-center gap-0.5 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold text-white shadow`}
                        >
                          <Tag className="h-2.5 w-2.5" aria-hidden="true" />
                          {pricing.discountBadge}
                        </span>
                      )}
                      {inTicketQty > 0 && (
                        <span className="absolute right-2 top-2 inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-brand-600 px-1.5 text-xs font-extrabold text-white shadow">
                          {inTicketQty}
                        </span>
                      )}
                      {(availableVars.length > 0 || availableAddonsCount > 0) && (
                        <span className="absolute left-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-slate-900/75 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">
                          <Sparkles className="h-2.5 w-2.5 text-amber-300" />
                          {availableVars.length > 0 && availableAddonsCount > 0
                            ? `${availableVars.length} Sizes`
                            : availableVars.length > 0
                              ? `${availableVars.length} Sizes`
                              : "Add-ons"}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-3">
                      <div>
                        <p className="text-[11px] font-semibold text-slate-400 truncate">
                          {food.category_name}
                        </p>
                        <p className="text-xs sm:text-sm font-bold text-slate-900 line-clamp-2 leading-snug mt-0.5">
                          {food.name}
                        </p>
                      </div>
                      <div className="mt-2.5 flex items-center justify-between gap-1">
                        <div className="flex flex-col leading-tight tabular-nums">
                          <span className="text-sm font-extrabold text-brand-700">
                            {pricing.hasMultipleVariations && (
                              <span className="mr-0.5 text-[10px] font-semibold text-slate-400">
                                From{" "}
                              </span>
                            )}
                            {formatCurrency(pricing.startingEffectivePrice)}
                          </span>
                          {pricing.showStrikethrough && (
                            <span className="text-[10px] font-semibold text-slate-400 line-through">
                              {formatCurrency(pricing.startingOriginalPrice)}
                            </span>
                          )}
                        </div>
                        <SimpleTooltip content={isSoldOut ? "Sold out" : "Quick add"} side="top">
                          <button
                            type="button"
                            disabled={isSoldOut}
                            aria-label={`Quick add ${food.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              addLineToTicket(food, []);
                            }}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-700 hover:bg-brand-600 hover:text-white disabled:opacity-40 disabled:pointer-events-none transition"
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        </SimpleTooltip>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          </div>
        </section>

        {/* RIGHT PANE: Active POS Ticket & Checkout (Independent Scroll + Pinned Footer) */}
        <aside className="lg:col-span-5 2xl:col-span-4 rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden flex flex-col min-h-0 lg:h-full">
          {/* Pinned Header */}
          <div className="shrink-0 flex items-center justify-between border-b border-slate-200 bg-slate-50/80 px-4 py-3">
            <div className="flex items-center gap-2">
              <Receipt className="h-4 w-4 text-brand-600" />
              <h2 className="text-sm font-extrabold text-slate-900">Current Order Ticket</h2>
            </div>
            <span className="rounded-full bg-brand-100 px-2.5 py-0.5 text-xs font-extrabold text-brand-700">
              {totalItemCount} {totalItemCount === 1 ? "item" : "items"}
            </span>
          </div>

          {/* Scrollable Middle Body */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-3.5">
            {/* Order Type Tabs */}
            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
              {ORDER_TYPE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setOrderType(opt.value)}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition ${
                    orderType === opt.value
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {opt.icon}
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Table Selector (Dine-In) */}
            {orderType === "Dine-In" && (
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1.5">
                  Assign Table (Optional)
                </label>
                {availableTables.length === 0 ? (
                  <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    No free tables right now — you can still create a counter Dine-In ticket.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                    {availableTables.map((tbl) => {
                      const active = selectedTableId === tbl.id;
                      return (
                        <button
                          key={tbl.id}
                          type="button"
                          onClick={() => setSelectedTableId(active ? null : tbl.id)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                            active
                              ? "border-brand-600 bg-brand-600 text-white"
                              : "border-slate-200 bg-white text-slate-700 hover:border-brand-300"
                          }`}
                        >
                          {tbl.table_number} ({tbl.seating_capacity}p)
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Delivery Address */}
            {orderType === "Delivery" && (
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1">
                  Delivery Address *
                </label>
                <Input
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="House, road, area..."
                />
              </div>
            )}

            {/* Walk-in Guest & Notes */}
            <div className="grid grid-cols-2 gap-2">
              <div className="relative">
                <UserIcon className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Guest name (opt.)"
                  aria-label="Guest name"
                  className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none"
                />
              </div>
              <input
                type="text"
                value={guestPhone}
                onChange={(e) => setGuestPhone(e.target.value)}
                placeholder="Phone (opt.)"
                aria-label="Guest phone"
                className="w-full rounded-lg border border-slate-200 bg-white py-1.5 px-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none"
              />
            </div>

            {/* Ticket Line Items */}
            <div className="border-t border-b border-slate-200 py-3">
              {ticket.length === 0 ? (
                <div className="py-7 text-center">
                  <ShoppingBag className="mx-auto h-7 w-7 text-slate-300" />
                  <p className="mt-1.5 text-xs font-semibold text-slate-500">
                    Tap dishes on the left to build an order
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                  {ticket.map((line) => (
                    <div
                      key={line.key}
                      className="flex items-start justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {line.food.name}
                        </p>
                        {line.variation && (
                          <span className="mt-0.5 inline-flex items-center rounded-md bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            {line.variation.name}
                          </span>
                        )}
                        {line.addons.length > 0 && (
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            + {line.addons.map((a) => a.name).join(", ")}
                          </p>
                        )}
                        <p className="text-[11px] font-semibold text-slate-500 mt-0.5 tabular-nums flex items-center gap-1.5">
                          <span>{formatCurrency(line.unitPrice)} each</span>
                          {line.originalUnitPrice > line.unitPrice && (
                            <span className="text-slate-400 line-through font-normal">
                              {formatCurrency(line.originalUnitPrice)}
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white">
                          <button
                            type="button"
                            aria-label={`Decrease ${line.food.name}`}
                            onClick={() => updateLineQuantity(line.key, -1)}
                            className="p-1 text-slate-600 hover:bg-slate-100 rounded-l-lg"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-6 text-center text-xs font-extrabold text-slate-900 tabular-nums">
                            {line.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label={`Increase ${line.food.name}`}
                            onClick={() => updateLineQuantity(line.key, 1)}
                            className="p-1 text-slate-600 hover:bg-slate-100 rounded-r-lg"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                        <span className="w-14 text-right text-xs font-extrabold text-slate-900 tabular-nums">
                          {formatCurrency(line.unitPrice * line.quantity)}
                        </span>
                        <SimpleTooltip content="Remove" side="top">
                          <button
                            type="button"
                            aria-label={`Remove ${line.food.name}`}
                            onClick={() => removeLine(line.key)}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded-md"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </SimpleTooltip>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Kitchen Notes */}
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Kitchen notes (e.g. Less spicy, no onions)..."
              aria-label="Kitchen notes"
              className="w-full rounded-lg border border-slate-200 bg-white py-1.5 px-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none"
            />

            {/* Discount Presets & Promo Coupon */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-600">Discount</span>
                <div className="flex items-center gap-1">
                  {DISCOUNT_PRESETS.map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setDiscountPercent(pct)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                        discountPercent === pct
                          ? "bg-brand-600 text-white shadow-sm"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>

              {appliedPromo ? (
                <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-bold text-emerald-800">
                    <TicketPercent className="h-3.5 w-3.5" />
                    {appliedPromo.coupon.code} (-{formatCurrency(promoDiscountAmount)})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedPromo(null);
                      setCouponInput("");
                    }}
                    className="font-bold text-rose-600 hover:text-rose-700"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Promo code (e.g. WELCOME10)"
                    aria-label="POS promo code"
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold uppercase text-slate-800 placeholder:font-normal placeholder:normal-case placeholder:text-slate-400 focus:border-brand-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!couponInput.trim() || applyingCoupon}
                    onClick={handleApplyCoupon}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    {applyingCoupon ? "..." : "Apply"}
                  </button>
                </div>
              )}
            </div>

            {/* Payment Method */}
            <div className="space-y-2">
              <span className="block text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Payment Method
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {activePaymentMethods.map((cfg) => {
                  const selected = effectivePaymentMethod === cfg.method;
                  return (
                    <button
                      key={cfg.method}
                      type="button"
                      onClick={() => setPaymentMethod(cfg.method)}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-bold transition ${
                        selected
                          ? "border-brand-600 bg-brand-50 text-brand-700 ring-1 ring-brand-500/20"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {PAYMENT_ICON[cfg.method]}
                      <span className="truncate">{cfg.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pay Now vs Open Tab + Complete Immediately */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                <Checkbox
                  checked={payNow}
                  onChange={(e) => setPayNow(e.target.checked)}
                  aria-label="Collect payment now"
                />
                Collect payment now
              </label>
              {payNow && (
                <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-slate-600">
                  <Checkbox
                    checked={completeImmediately}
                    onChange={(e) => setCompleteImmediately(e.target.checked)}
                    aria-label="Mark completed"
                  />
                  Mark completed
                </label>
              )}
            </div>

            {/* Cash Tendered & Change Calculator */}
            {effectivePaymentMethod === "Cash" && payNow && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="pos-cash-received"
                    className="text-xs font-bold text-slate-700"
                  >
                    Cash Received ({activeCurrency.symbol})
                  </label>
                  <div className="flex items-center gap-1">
                    {(() => {
                      const exactStr = totalPayableDisplay.toFixed(2);
                      const exactActive =
                        totalPayableDisplay > 0 && cashReceivedInput.trim() === exactStr;
                      return (
                        <button
                          type="button"
                          onClick={() => setCashReceivedInput(exactStr)}
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-bold transition ${
                            exactActive
                              ? "border-brand-600 bg-brand-600 text-white"
                              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          Exact
                        </button>
                      );
                    })()}
                    {(activeCurrency.code === "BDT" ? [500, 1000, 2000] : [20, 50, 100]).map((amt) => {
                      const amtActive = cashReceivedInput.trim() === String(amt);
                      return (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setCashReceivedInput(String(amt))}
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-bold transition ${
                            amtActive
                              ? "border-brand-600 bg-brand-600 text-white"
                              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          {activeCurrency.symbol}
                          {amt}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <input
                  id="pos-cash-received"
                  type="number"
                  step="0.01"
                  min="0"
                  value={cashReceivedInput}
                  onChange={(e) => setCashReceivedInput(e.target.value)}
                  placeholder={totalPayableDisplay.toFixed(2)}
                  className={`w-full rounded-lg border bg-white px-3 py-1.5 text-sm font-bold tabular-nums focus:outline-none ${
                    cashShortfall
                      ? "border-rose-400 text-rose-700"
                      : "border-slate-200 text-slate-900 focus:border-brand-500"
                  }`}
                />
                {cashShortfall && (
                  <p className="text-[11px] font-semibold text-rose-600">
                    Cash received is less than {formatCurrency(totalPayable)}.
                  </p>
                )}
                {changeDueDisplay !== null && (
                  <div className="flex items-center justify-between rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-extrabold text-emerald-800">
                    <span>Change Due</span>
                    <span className="tabular-nums">{formatDisplayCurrency(changeDueDisplay)}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Pinned Bottom Totals & Checkout CTA */}
          <div className="shrink-0 border-t border-slate-200 bg-slate-50/90 p-3.5 space-y-2.5">
            <div className="space-y-1 text-xs">
              {itemDiscountSavings > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Menu Offer Savings</span>
                  <span className="font-semibold tabular-nums">
                    -{formatCurrency(itemDiscountSavings)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-semibold tabular-nums">{formatCurrency(subtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>
                    Discount
                    {appliedPromo
                      ? ` (${appliedPromo.coupon.code}${discountPercent > 0 ? ` + ${discountPercent}%` : ""})`
                      : ` (${discountPercent}%)`}
                  </span>
                  <span className="font-semibold tabular-nums">-{formatCurrency(discountAmount)}</span>
                </div>
              )}
              {serviceChargeAmount > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Service Charge ({serviceChargePct}%)</span>
                  <span className="font-semibold tabular-nums">
                    {formatCurrency(serviceChargeAmount)}
                  </span>
                </div>
              )}
              {vatAmount > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>VAT ({vatPct}%)</span>
                  <span className="font-semibold tabular-nums">{formatCurrency(vatAmount)}</span>
                </div>
              )}
              {deliveryFeeAmount > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Delivery Fee</span>
                  <span className="font-semibold tabular-nums">
                    {formatCurrency(deliveryFeeAmount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-1.5 text-sm font-extrabold text-slate-900">
                <span>Total Payable</span>
                <span className="text-brand-700 tabular-nums">{formatCurrency(totalPayable)}</span>
              </div>
            </div>

            <Button
              type="button"
              variant="primary"
              size="lg"
              fullWidth
              disabled={ticket.length === 0 || cashShortfall || submitMutation.isPending}
              onClick={handleCheckout}
            >
              <CheckCircle2 className="h-4 w-4" />
              {submitMutation.isPending
                ? "Processing Order..."
                : payNow
                  ? `Charge ${formatCurrency(totalPayable)} & Print`
                  : `Send to Kitchen (${formatCurrency(totalPayable)})`}
            </Button>
          </div>
        </aside>
      </div>

      {/* Variation & Add-on Customization Modal for POS Dish */}
      <Modal
        open={Boolean(customizingFood)}
        onOpenChange={(open) => !open && setCustomizingFood(null)}
        title={customizingFood ? `Customize ${customizingFood.name}` : "Customize Dish"}
        description="Choose size/portion and optional add-ons for this counter order item."
        maxWidthClassName="max-w-md"
      >
        {customizingFood && (() => {
          const availVars = (customizingFood.variations ?? []).filter((v) => v.is_available);
          const availAddons = (customizingFood.addons ?? []).filter((a) => a.is_available);
          const selectedVar =
            availVars.find((v) => v.id === pickedVariationId) ??
            availVars.find((v) => v.is_default) ??
            availVars[0] ??
            null;
          const basePrice = selectedVar
            ? getVariationEffectivePrice(selectedVar)
            : getFoodEffectiveBasePrice(customizingFood);
          const addonsTotal = availAddons
            .filter((a) => pickedAddonIds.includes(a.id))
            .reduce((sum, a) => sum + Number(a.price), 0);

          return (
            <div className="space-y-4">
              {availVars.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Choose Size / Portion
                  </p>
                  <div role="radiogroup" aria-label="Choose POS dish variation" className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {availVars.map((v) => {
                      const active = selectedVar?.id === v.id;
                      const vEff = getVariationEffectivePrice(v);
                      const vDisc = getVariationHasDiscount(v);
                      const vPct = getVariationDiscountPercentage(v);
                      return (
                        <button
                          key={v.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setPickedVariationId(v.id)}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                            active
                              ? "border-brand-600 bg-brand-50/80 text-brand-800 ring-1 ring-brand-500/30"
                              : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                          }`}
                        >
                          <span className="truncate text-left">
                            {v.name}
                            {vDisc && vPct > 0 && (
                              <span className="ml-1 rounded bg-rose-100 px-1 py-0.5 text-[9px] font-extrabold text-rose-700">
                                -{vPct}%
                              </span>
                            )}
                          </span>
                          <span className="flex flex-col items-end shrink-0 tabular-nums leading-tight">
                            <span className="font-extrabold text-brand-600">
                              {formatCurrency(vEff)}
                            </span>
                            {vDisc && (
                              <span className="text-[10px] font-normal text-slate-400 line-through">
                                {formatCurrency(v.price)}
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {availAddons.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Optional Add-ons
                  </p>
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {availAddons.map((addon) => {
                      const checked = pickedAddonIds.includes(addon.id);
                      return (
                        <label
                          key={addon.id}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs cursor-pointer transition ${
                            checked
                              ? "border-brand-600 bg-brand-50/70"
                              : "border-slate-200 bg-slate-50/60 hover:border-slate-300"
                          }`}
                        >
                          <span className="flex items-center gap-2.5 font-semibold text-slate-800">
                            <Checkbox
                              checked={checked}
                              onChange={() =>
                                setPickedAddonIds((prev) =>
                                  prev.includes(addon.id)
                                    ? prev.filter((id) => id !== addon.id)
                                    : [...prev, addon.id]
                                )
                              }
                              aria-label={addon.name}
                            />
                            <span>{addon.name}</span>
                          </span>
                          <span className="font-bold text-slate-700 tabular-nums">
                            {Number(addon.price) > 0 ? `+${formatCurrency(addon.price)}` : "Free"}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <Button variant="secondary" size="md" onClick={() => setCustomizingFood(null)}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => {
                    const chosen = availAddons.filter((a) => pickedAddonIds.includes(a.id));
                    addLineToTicket(customizingFood, chosen, selectedVar);
                    setCustomizingFood(null);
                  }}
                >
                  <Plus className="h-4 w-4" /> Add to Ticket —{" "}
                  {formatCurrency(basePrice + addonsTotal)}
                </Button>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Post-Order Receipt & KOT Print Modal */}
      <Modal
        open={Boolean(completedOrder)}
        onOpenChange={(open) => !open && setCompletedOrder(null)}
        title="Order Confirmed — Receipt & KOT"
        description={
          completedOrder
            ? `Order ${completedOrder.order_number} is ready to print for the customer and kitchen.`
            : undefined
        }
        maxWidthClassName="max-w-md"
      >
        {completedOrder && (
          <div className="space-y-4">
            {/* Switch between Customer Receipt and Kitchen Order Ticket */}
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setReceiptTab("receipt")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition ${
                  receiptTab === "receipt"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Receipt className="h-3.5 w-3.5" /> Customer Receipt
              </button>
              <button
                type="button"
                onClick={() => setReceiptTab("kot")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition ${
                  receiptTab === "kot"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <ChefHat className="h-3.5 w-3.5" /> Kitchen Ticket (KOT)
              </button>
            </div>

            {/* Thermal Paper Preview */}
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/80 p-4 font-mono text-xs text-slate-800 space-y-2.5">
              {receiptTab === "receipt" ? (
                <>
                  <div className="text-center border-b border-dashed border-slate-300 pb-2.5">
                    <p className="text-sm font-extrabold tracking-wide text-slate-900">
                      {settings.restaurant_name.toUpperCase()}
                    </p>
                    <p className="text-[11px] text-slate-500">{settings.address}</p>
                    <p className="text-[11px] text-slate-500">{settings.phone}</p>
                    {settings.bin_number && (
                      <p className="text-[11px] text-slate-500">
                        BIN: {settings.bin_number} (Mushak-6.3)
                      </p>
                    )}
                  </div>
                  <div className="space-y-0.5 text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Bill #:</span>
                      <span className="font-bold">{completedOrder.payment?.bill_number}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Order #:</span>
                      <span className="font-bold">{completedOrder.order_number}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Service:</span>
                      <span>
                        {completedOrder.order_type}
                        {completedOrder.table_number ? ` (Table ${completedOrder.table_number})` : ""}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Cashier:</span>
                      <span>{completedOrder.pos_meta.cashier_name}</span>
                    </div>
                    {completedOrder.pos_meta.guest_name && (
                      <div className="flex justify-between">
                        <span className="text-slate-500">Guest:</span>
                        <span>{completedOrder.pos_meta.guest_name}</span>
                      </div>
                    )}
                  </div>
                  <div className="border-t border-b border-dashed border-slate-300 py-2 space-y-1.5">
                    {completedOrder.items.map((item) => (
                      <div key={item.id}>
                        <div className="flex justify-between gap-2 font-semibold">
                          <span>
                            {item.quantity}x {item.food_name}
                            {item.variation_name ? ` [${item.variation_name}]` : ""}
                            {Number(item.item_discount_amount || 0) > 0 && item.discount_label
                              ? ` (${item.discount_label})`
                              : ""}
                          </span>
                          <span>{formatCurrency(item.subtotal)}</span>
                        </div>
                        {(item.addons_snapshot ?? []).map((a) => (
                          <div key={a.id} className="pl-3 text-[11px] text-slate-500">
                            + {a.name} ({formatCurrency(a.price)})
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                  <div className="space-y-1">
                    {Number(completedOrder.item_discount_total || 0) > 0 && (
                      <div className="flex justify-between text-emerald-700">
                        <span>Menu Offer Savings</span>
                        <span>-{formatCurrency(completedOrder.item_discount_total || 0)}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <span>{formatCurrency(completedOrder.subtotal)}</span>
                    </div>
                    {Number(completedOrder.discount_amount || completedOrder.pos_meta.discount_amount) > 0 && (
                      <div className="flex justify-between text-emerald-700">
                        <span>
                          Discount
                          {completedOrder.coupon_code
                            ? ` (${completedOrder.coupon_code})`
                            : Number(completedOrder.pos_meta.discount_percent) > 0
                              ? ` (${completedOrder.pos_meta.discount_percent}%)`
                              : ""}
                        </span>
                        <span>
                          -
                          {formatCurrency(
                            completedOrder.discount_amount || completedOrder.pos_meta.discount_amount
                          )}
                        </span>
                      </div>
                    )}
                    {Number(completedOrder.service_charge_amount || 0) > 0 && (
                      <div className="flex justify-between">
                        <span>Service Charge</span>
                        <span>{formatCurrency(completedOrder.service_charge_amount || 0)}</span>
                      </div>
                    )}
                    {Number(completedOrder.vat_amount || 0) > 0 && (
                      <div className="flex justify-between">
                        <span>
                          VAT
                          {Number(completedOrder.vat_percentage_snapshot || 0) > 0
                            ? ` (${Number(completedOrder.vat_percentage_snapshot)}%)`
                            : ""}
                        </span>
                        <span>{formatCurrency(completedOrder.vat_amount || 0)}</span>
                      </div>
                    )}
                    {Number(completedOrder.delivery_fee_amount || 0) > 0 && (
                      <div className="flex justify-between">
                        <span>Delivery Fee</span>
                        <span>{formatCurrency(completedOrder.delivery_fee_amount || 0)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-sm font-extrabold text-slate-900 pt-1">
                      <span>TOTAL</span>
                      <span>{formatCurrency(completedOrder.total_amount)}</span>
                    </div>
                  </div>
                  <div className="border-t border-dashed border-slate-300 pt-2 space-y-0.5 text-[11px]">
                    <div className="flex justify-between">
                      <span>Method:</span>
                      <span className="font-bold">{completedOrder.payment?.payment_method}</span>
                    </div>
                    {completedOrder.pos_meta.cash_received && (
                      <div className="flex justify-between">
                        <span>Cash Tendered:</span>
                        <span>{formatCurrency(completedOrder.pos_meta.cash_received)}</span>
                      </div>
                    )}
                    {completedOrder.pos_meta.change_due && (
                      <div className="flex justify-between font-bold text-emerald-700">
                        <span>Change Due:</span>
                        <span>{formatCurrency(completedOrder.pos_meta.change_due)}</span>
                      </div>
                    )}
                    <div className="pt-2 text-center">
                      <span className="inline-block rounded border border-slate-800 px-2.5 py-0.5 text-[11px] font-extrabold uppercase">
                        {completedOrder.payment?.payment_status}
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="text-center border-2 border-slate-900 py-1 font-extrabold text-sm">
                    KITCHEN ORDER TICKET
                  </div>
                  <div className="space-y-0.5 text-[11px] border-b border-dashed border-slate-300 pb-2">
                    <div className="flex justify-between">
                      <span>Order #:</span>
                      <span className="font-bold">{completedOrder.order_number}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Service:</span>
                      <span className="font-bold">
                        {completedOrder.order_type}
                        {completedOrder.table_number ? ` — Table ${completedOrder.table_number}` : ""}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Time:</span>
                      <span>{formatDateTime(completedOrder.created_at)}</span>
                    </div>
                  </div>
                  <div className="space-y-2 py-1">
                    {completedOrder.items.map((item) => (
                      <div key={item.id} className="flex gap-2.5">
                        <span className="font-extrabold text-sm">{item.quantity}x</span>
                        <div>
                          <p className="font-bold text-slate-900">
                            {item.food_name}
                            {item.variation_name ? ` [${item.variation_name}]` : ""}
                          </p>
                          {(item.addons_snapshot ?? []).map((a) => (
                            <p key={a.id} className="text-[11px] text-slate-600">
                              + {a.name}
                            </p>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                  {completedOrder.notes && (
                    <div className="rounded border border-dashed border-slate-400 bg-white p-2 text-[11px]">
                      <strong>NOTES:</strong> {completedOrder.notes}
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button variant="secondary" size="md" onClick={() => setCompletedOrder(null)}>
                New Order
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  variant={receiptTab === "kot" ? "primary" : "secondary"}
                  size="md"
                  onClick={() => printThermalTicket(completedOrder, "kot", settings)}
                >
                  <ChefHat className="h-4 w-4" /> Print KOT
                </Button>
                <Button
                  variant={receiptTab === "receipt" ? "primary" : "secondary"}
                  size="md"
                  onClick={() => printThermalTicket(completedOrder, "receipt", settings)}
                >
                  <Printer className="h-4 w-4" /> Print Receipt
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
