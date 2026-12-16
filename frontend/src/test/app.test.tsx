import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClientProvider, useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { TOKEN_KEYS } from "../api/client";
import * as services from "../api/services";
import { App } from "../App";
import { AuthProvider } from "../context/AuthContext";
import { createAppQueryClient } from "../lib/queryClient";
import { CategoryIcon, suggestCategoryIcon } from "../components/CategoryIcon";
import { ProtectedRoute } from "../components/ProtectedRoute";
import { Button } from "../components/ui/Button";
import { Breadcrumb } from "../components/ui/Breadcrumb";
import { DishImage } from "../components/ui/DishImage";
import {
  ChartCard,
  ChartTooltip,
  formatCurrencyAxisTick,
} from "../components/ui/ChartCard";
import { FilterPills } from "../components/ui/FilterPills";
import { MediaPlaybackButton } from "../components/ui/MediaPlaybackButton";
import { RichTextEditor } from "../components/ui/RichTextEditor";
import { ConfirmDialog, Modal } from "../components/ui/Modal";
import { OrderSummaryCard } from "../components/ui/OrderSummaryCard";
import { PageContainer } from "../components/ui/PageContainer";
import { QuantityStepper } from "../components/ui/QuantityStepper";
import { StatCard } from "../components/ui/StatCard";
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui/Table";
import { buildPageRange, TablePagination } from "../components/ui/TablePagination";
import { TableToolbar } from "../components/ui/TableToolbar";
import { SelectDropdown } from "../components/ui/select";
import { TopProgressBar } from "../components/ui/TopProgressBar";
import { SITE_INFO } from "../constants/site";
import { useAddToCart } from "../hooks/useAddToCart";
import { usePagination } from "../hooks/usePagination";
import { compareSortValues, useTableSort } from "../hooks/useTableSort";
import { buildCsvContent, escapeCsvCell } from "../utils/csv";
import { formatCurrency, formatDecimal } from "../utils/format";
import { sanitizeRichTextHtml, stripHtmlTags } from "../utils/richText";
import { AdminLayout } from "../layouts/AdminLayout";
import { CustomerLayout } from "../layouts/CustomerLayout";
import { AdminCategoriesPage } from "../pages/admin/AdminCategoriesPage";
import { AdminCustomersPage } from "../pages/admin/AdminCustomersPage";
import { AdminDashboardPage } from "../pages/admin/AdminDashboardPage";
import { AdminFoodsPage } from "../pages/admin/AdminFoodsPage";
import { AdminOrdersPage } from "../pages/admin/AdminOrdersPage";
import { AdminPaymentsPage } from "../pages/admin/AdminPaymentsPage";
import { AdminSalesReportPage } from "../pages/admin/AdminSalesReportPage";
import { AdminTablesPage } from "../pages/admin/AdminTablesPage";
import { HomePage } from "../pages/customer/HomePage";
import { LoginPage } from "../pages/customer/LoginPage";
import { MenuPage } from "../pages/customer/MenuPage";
import { CartPage } from "../pages/customer/CartPage";
import { CheckoutPage } from "../pages/customer/CheckoutPage";
import { FoodDetailPage } from "../pages/customer/FoodDetailPage";
import { OrderDetailPage } from "../pages/customer/OrderDetailPage";
import type { Order, Payment, User } from "../types";

function renderWithProviders(
  ui: React.ReactElement,
  initialEntries: string[] = ["/"]
) {
  const queryClient = createAppQueryClient({ retry: false });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>
        <AuthProvider>{ui}</AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

const mockCustomer: User = {
  id: 10,
  username: "customer",
  email: "customer@saffronlounge.local",
  first_name: "John",
  last_name: "Doe",
  role: "CUSTOMER",
  phone: "+1-555-0199",
  address: "742 Evergreen Terrace",
  is_active: true,
  date_joined: "2026-12-01T00:00:00Z",
};

const mockAdmin: User = {
  ...mockCustomer,
  id: 1,
  username: "admin",
  email: "admin@saffronlounge.local",
  role: "ADMIN",
};

describe("Restaurant Management System Frontend Suite", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("redirects unauthenticated visitors from protected routes to /login", async () => {
    renderWithProviders(
      <Routes>
        <Route path="/login" element={<div>Login Screen</div>} />
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={["ADMIN"]}>
              <div>Secret Admin Dashboard</div>
            </ProtectedRoute>
          }
        />
      </Routes>,
      ["/admin"]
    );

    expect(await screen.findByText("Login Screen")).toBeInTheDocument();
    expect(screen.queryByText("Secret Admin Dashboard")).not.toBeInTheDocument();
  });

  it("blocks authenticated CUSTOMER users from accessing ADMIN routes", async () => {
    localStorage.setItem(TOKEN_KEYS.ACCESS, "fake-jwt-token");
    localStorage.setItem(TOKEN_KEYS.USER, JSON.stringify(mockCustomer));
    vi.spyOn(services.authApi, "getProfile").mockResolvedValue(mockCustomer);

    renderWithProviders(
      <Routes>
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={["ADMIN"]}>
              <div>Secret Admin Dashboard</div>
            </ProtectedRoute>
          }
        />
      </Routes>,
      ["/admin"]
    );

    expect(await screen.findByText("Access Restricted")).toBeInTheDocument();
    expect(screen.queryByText("Secret Admin Dashboard")).not.toBeInTheDocument();
  });

  it("allows quick-fill demo login and redirects ADMIN to /admin", async () => {
    const user = userEvent.setup();
    vi.spyOn(services.authApi, "login").mockResolvedValue({
      message: "Login successful.",
      user: mockAdmin,
      access: "admin-access-jwt",
      refresh: "admin-refresh-jwt",
    });

    renderWithProviders(
      <Routes>
        <Route element={<CustomerLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<div>Register Placeholder</div>} />
          <Route path="/admin" element={<div>Admin Portal Loaded</div>} />
        </Route>
      </Routes>,
      ["/login"]
    );

    const loginHeading = screen.getByRole("heading", { name: "Sign in to Saffron Lounge" });
    expect(loginHeading.closest("main")).toHaveClass("flex-1", "flex", "flex-col");
    expect(screen.getByRole("contentinfo")).not.toHaveClass("mt-12");

    await user.click(screen.getByRole("button", { name: "Admin" }));
    expect(screen.getByLabelText(/Email or Username/i)).toHaveValue("admin");
    expect(screen.getByRole("link", { name: "Create account" })).toHaveAttribute("href", "/register");

    await user.click(screen.getByRole("button", { name: /Sign In/i }));
    expect(await screen.findByText("Admin Portal Loaded")).toBeInTheDocument();
  });

  it("renders MenuPage with categories and available food items", async () => {
    vi.spyOn(services.menuApi, "getCategories").mockResolvedValue([
      {
        id: 1,
        name: "Pizza",
        slug: "pizza",
        description: "Wood-fired",
        food_count: 2,
        available_food_count: 2,
        created_at: "",
        updated_at: "",
      },
    ]);
    vi.spyOn(services.menuApi, "getFoods").mockResolvedValue([
      {
        id: 101,
        name: "Margherita Classica Pizza",
        description: "Fresh buffalo mozzarella and basil",
        image: null,
        category: 1,
        category_name: "Pizza",
        price: "14.50",
        is_available: true,
        is_featured: true,
        preparation_time: 18,
        created_at: "",
        updated_at: "",
      },
    ]);

    renderWithProviders(<MenuPage />, ["/menu"]);

    expect(await screen.findByText("Margherita Classica Pizza")).toBeInTheDocument();
    expect(screen.getByText("$14.50")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Pizza \(2\)/i })).toBeInTheDocument();
  });

  it("displays backend-calculated cart totals and disables checkout when an item is unavailable", async () => {
    localStorage.setItem(TOKEN_KEYS.ACCESS, "cust-jwt");
    localStorage.setItem(TOKEN_KEYS.USER, JSON.stringify(mockCustomer));
    vi.spyOn(services.authApi, "getProfile").mockResolvedValue(mockCustomer);
    vi.spyOn(services.cartApi, "getCart").mockResolvedValue({
      id: 1,
      total_items: 2,
      subtotal: "29.00",
      total_amount: "29.00",
      has_unavailable_items: true,
      updated_at: "",
      items: [
        {
          id: 55,
          food_item: 101,
          quantity: 2,
          subtotal: "29.00",
          is_available: false,
          created_at: "",
          updated_at: "",
          food_item_detail: {
            id: 101,
            name: "Sold Out Special",
            description: "",
            image: null,
            category: 1,
            category_name: "Pizza",
            price: "14.50",
            is_available: false,
            is_featured: false,
            preparation_time: 15,
            created_at: "",
            updated_at: "",
          },
        },
      ],
    });

    renderWithProviders(<CartPage />, ["/cart"]);

    expect(await screen.findByText("Sold Out Special")).toBeInTheDocument();
    expect(
      screen.getByText(/Some items in your cart are currently unavailable/i)
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Proceed to Checkout/i })).toBeDisabled();
  });

  it("renders OrderDetailPage invoice with snapshotted unit prices and live status tracker", async () => {
    localStorage.setItem(TOKEN_KEYS.ACCESS, "cust-jwt");
    localStorage.setItem(TOKEN_KEYS.USER, JSON.stringify(mockCustomer));
    vi.spyOn(services.authApi, "getProfile").mockResolvedValue(mockCustomer);
    vi.spyOn(services.ordersApi, "getBill").mockResolvedValue({
      restaurant_name: "Saffron Lounge",
      bill_number: "BILL-20261209-ABC123",
      payment: {
        id: 7,
        bill_number: "BILL-20261209-ABC123",
        order: 42,
        order_number: "ORD-20261209-XYZ789",
        order_status: "Preparing",
        customer_name: "Jordan Taylor",
        customer_username: "customer",
        payment_method: "Cash",
        payment_status: "Pending",
        amount: "27.00",
        transaction_reference: "",
        paid_at: null,
        created_at: "2026-12-09T03:00:00Z",
        updated_at: "2026-12-09T03:00:00Z",
      },
      order: {
        id: 42,
        order_number: "ORD-20261209-XYZ789",
        customer: 10,
        customer_username: "customer",
        customer_name: "Jordan Taylor",
        customer_email: "customer@saffronlounge.local",
        customer_phone: "+1-555-0199",
        table: 1,
        table_number: "T-01",
        order_type: "Dine-In",
        notes: "Extra basil",
        delivery_address: "",
        subtotal: "27.00",
        total_amount: "27.00",
        status: "Preparing",
        created_at: "2026-12-09T03:00:00Z",
        updated_at: "2026-12-09T03:00:00Z",
        items: [
          {
            id: 1,
            food_item: 101,
            food_name: "Double Smash Mutton Burger",
            food_image: null,
            quantity: 2,
            unit_price: "13.50",
            subtotal: "27.00",
          },
        ],
        payment: {
          id: 7,
          bill_number: "BILL-20261209-ABC123",
          order: 42,
          order_number: "ORD-20261209-XYZ789",
          order_status: "Preparing",
          customer_name: "Jordan Taylor",
          customer_username: "customer",
          payment_method: "Cash",
          payment_status: "Pending",
          amount: "27.00",
          transaction_reference: "",
          paid_at: null,
          created_at: "2026-12-09T03:00:00Z",
          updated_at: "2026-12-09T03:00:00Z",
        },
      },
    });

    renderWithProviders(
      <Routes>
        <Route path="/orders/:id" element={<OrderDetailPage />} />
      </Routes>,
      ["/orders/42"]
    );

    await waitFor(() => {
      expect(screen.getByText("BILL-20261209-ABC123")).toBeInTheDocument();
    });
    expect(screen.getByText("Double Smash Mutton Burger")).toBeInTheDocument();
    expect(screen.getByText("$13.50")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Pay Now/i })).toBeInTheDocument();
  });

  it("opens shadcn SelectDropdown and preserves empty-string filter values", async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    render(
      <SelectDropdown
        value="price"
        onValueChange={handleChange}
        ariaLabel="Sort options"
        options={[
          { value: "", label: "Featured First" },
          { value: "price", label: "Price: Low to High" },
          { value: "-price", label: "Price: High to Low" },
        ]}
      />
    );

    const trigger = screen.getByRole("combobox", { name: "Sort options" });
    expect(trigger).toHaveTextContent("Price: Low to High");

    await user.click(trigger);
    const featuredOption = await screen.findByRole("option", { name: "Featured First" });
    await user.click(featuredOption);

    expect(handleChange).toHaveBeenCalledWith("");
  });

  it("sanitizes rich text descriptions and renders the Tiptap editor toolbar", () => {
    const dirty =
      '<p onclick="alert(1)">Slow-roasted <strong>mutton</strong> roast</p><script>alert(2)</script>';
    const sanitized = sanitizeRichTextHtml(dirty);
    expect(sanitized).toBe("<p>Slow-roasted <strong>mutton</strong> roast</p>");
    expect(stripHtmlTags(sanitized)).toBe("Slow-roasted mutton roast");

    render(<RichTextEditor value="<p>Tender grilled chicken</p>" onChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Bold" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Bullet List" })).toBeInTheDocument();
    expect(screen.getByText(/3 words/i)).toBeInTheDocument();
  });

  it("renders the ambient hero background video on HomePage with accessible playback control", async () => {
    vi.spyOn(services.menuApi, "getCategories").mockResolvedValue([]);
    vi.spyOn(services.menuApi, "getFoods").mockResolvedValue([]);
    vi.spyOn(services.tablesApi, "getTables").mockResolvedValue([]);

    const playSpy = vi
      .spyOn(HTMLMediaElement.prototype, "play")
      .mockImplementation(() => Promise.resolve());
    const pauseSpy = vi
      .spyOn(HTMLMediaElement.prototype, "pause")
      .mockImplementation(() => {});

    const { container } = renderWithProviders(<HomePage />);

    const video = container.querySelector("video") as HTMLVideoElement | null;
    expect(video).not.toBeNull();
    expect(video?.getAttribute("src")).toBe("/videos/hero-ambience.mp4");
    expect(video?.muted).toBe(true);
    expect(video?.loop).toBe(true);
    expect(video?.playsInline).toBe(true);

    const toggleBtn = screen.getByRole("button", { name: "Pause background video" });
    const user = userEvent.setup();
    await user.click(toggleBtn);

    expect(pauseSpy).toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Play background video" })
    ).toBeInTheDocument();

    playSpy.mockRestore();
    pauseSpy.mockRestore();
  });

  it("blends the CustomerLayout navbar over the hero on / and turns frosted white on scroll or /menu", async () => {
    Object.defineProperty(window, "scrollY", { value: 0, writable: true });

    const { container, unmount } = renderWithProviders(
      <Routes>
        <Route element={<CustomerLayout />}>
          <Route path="/" element={<div>Hero Home</div>} />
          <Route path="/menu" element={<div>Menu Content</div>} />
        </Route>
      </Routes>,
      ["/"]
    );

    const header = container.querySelector("header");
    expect(header).toHaveAttribute("data-hero-overlay", "true");
    expect(header?.className).toContain("fixed");

    Object.defineProperty(window, "scrollY", { value: 120, writable: true });
    fireEvent.scroll(window);

    expect(header).toHaveAttribute("data-hero-overlay", "false");

    unmount();
    Object.defineProperty(window, "scrollY", { value: 0, writable: true });

    const menuRender = renderWithProviders(
      <Routes>
        <Route element={<CustomerLayout />}>
          <Route path="/" element={<div>Hero Home</div>} />
          <Route path="/menu" element={<div>Menu Content</div>} />
        </Route>
      </Routes>,
      ["/menu"]
    );
    const menuHeader = menuRender.container.querySelector("header");
    expect(menuHeader).toHaveAttribute("data-hero-overlay", "false");
    expect(menuHeader?.className).toContain("sticky");

    const diningLink = menuRender.getByRole("link", { name: "Dining" });
    const aboutLink = menuRender.getByRole("link", { name: "About" });
    expect(diningLink).toHaveAttribute("href", "/#tables-preview");
    expect(aboutLink).toHaveAttribute("href", "/#about-saffron-lounge");

    const user = userEvent.setup();
    await user.click(aboutLink);
    expect(menuRender.getByText("Hero Home")).toBeInTheDocument();

    const footer = menuRender.container.querySelector("footer");
    expect(footer).toHaveTextContent(/© \d{4} Saffron Lounge\. All rights reserved\./);
    expect(footer).toHaveTextContent(/Developed by Arka Karmoker/);
    const devLink = menuRender.getByRole("link", { name: "Arka Karmoker" });
    expect(devLink).toHaveAttribute("href", "https://github.com/ArkaKarmoker");
    expect(devLink).toHaveAttribute("target", "_blank");
    expect(footer).not.toHaveTextContent("Browse Menu");
    expect(footer).not.toHaveTextContent("Open Daily");
  });

  it("renders the About Saffron Lounge showcase video, controls, gallery photos, and story", async () => {
    vi.spyOn(services.menuApi, "getCategories").mockResolvedValue([]);
    vi.spyOn(services.menuApi, "getFoods").mockResolvedValue([]);
    vi.spyOn(services.tablesApi, "getTables").mockResolvedValue([
      {
        id: 1,
        table_number: "T-01",
        seating_capacity: 2,
        status: "Available",
        location: "Window Side",
        created_at: "2026-12-09T00:00:00Z",
        updated_at: "2026-12-09T00:00:00Z",
      },
      {
        id: 2,
        table_number: "T-03",
        seating_capacity: 4,
        status: "Occupied",
        location: "Main Dining",
        created_at: "2026-12-09T00:00:00Z",
        updated_at: "2026-12-09T00:00:00Z",
      },
    ]);

    const playSpy = vi
      .spyOn(HTMLMediaElement.prototype, "play")
      .mockImplementation(() => Promise.resolve());
    const pauseSpy = vi
      .spyOn(HTMLMediaElement.prototype, "pause")
      .mockImplementation(() => {});

    const { container } = renderWithProviders(<HomePage />);

    await waitFor(() => {
      expect(screen.getByText("T-01")).toBeInTheDocument();
    });
    const tablesPreview = container.querySelector("#tables-preview");
    expect(tablesPreview?.querySelectorAll("svg").length).toBe(1);

    expect(screen.getByText("Crafted Ambience, Culinary Theatre")).toBeInTheDocument();
    const videos = Array.from(container.querySelectorAll("video"));
    expect(videos.some((v) => v.getAttribute("src") === "/videos/about-tour.mp4")).toBe(true);

    expect(
      screen.getByAltText("Main Dining Hall")
    ).toHaveAttribute("src", "/images/about/main-dining.jpg");
    expect(
      screen.getByAltText("Open Chef Kitchen & Wood-Fired Hearth")
    ).toHaveAttribute("src", "/images/about/open-kitchen.jpg");
    expect(
      screen.getByAltText("Serene Candlelit Garden Patio")
    ).toHaveAttribute("src", "/images/about/garden-patio.jpg");
    expect(
      screen.getByAltText("Private VIP Dining Lounge")
    ).toHaveAttribute("src", "/images/about/vip-lounge.jpg");

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Pause tour video" }));
    expect(pauseSpy).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Play tour video" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Unmute tour video" }));
    expect(screen.getByRole("button", { name: "Mute tour video" })).toBeInTheDocument();

    playSpy.mockRestore();
    pauseSpy.mockRestore();
  });

  it("auto-suggests category icons and lets admins choose a custom icon when creating categories", async () => {
    expect(suggestCategoryIcon("Seafood Grill")).toBe("fish");
    expect(suggestCategoryIcon("Coffee & Lattes")).toBe("coffee");
    expect(suggestCategoryIcon("Artisan Burgers")).toBe("burger");

    vi.spyOn(services.menuApi, "getCategories").mockResolvedValue([
      {
        id: 1,
        name: "Pizza",
        slug: "pizza",
        icon: "pizza",
        description: "Wood-fired",
        food_count: 5,
        available_food_count: 5,
        created_at: "2026-12-09T00:00:00Z",
        updated_at: "2026-12-09T00:00:00Z",
      },
    ]);
    const createSpy = vi.spyOn(services.menuApi, "createCategory").mockResolvedValue({
      id: 9,
      name: "Ocean Platters",
      slug: "ocean-platters",
      icon: "fish",
      description: "Fresh grilled seafood",
      food_count: 0,
      available_food_count: 0,
      created_at: "2026-12-10T00:00:00Z",
      updated_at: "2026-12-10T00:00:00Z",
    });

    const user = userEvent.setup();
    renderWithProviders(<AdminCategoriesPage />);

    await waitFor(() => {
      expect(screen.getByText("Pizza")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /Add Category/i }));
    const picker = screen.getByRole("radiogroup", { name: "Choose category icon" });
    expect(picker).toBeInTheDocument();

    const nameInput = screen.getByPlaceholderText("e.g. Pizza, Desserts, Drinks");
    await user.type(nameInput, "Ocean Platters");
    await user.click(screen.getByRole("radio", { name: "Seafood" }));
    expect(screen.getByRole("radio", { name: "Seafood" })).toHaveAttribute(
      "aria-checked",
      "true"
    );

    await user.click(screen.getByRole("button", { name: "Save Category" }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith({
        name: "Ocean Platters",
        description: "",
        icon: "fish",
      });
    });

    const iconCheck = render(<CategoryIcon icon="burger" name="Burger" />);
    expect(iconCheck.container.querySelector("svg")).not.toBeNull();
  });

  it("renders left-to-right underline hover classes on primary navbar links", () => {
    renderWithProviders(
      <Routes>
        <Route element={<CustomerLayout />}>
          <Route path="/menu" element={<div>Menu</div>} />
        </Route>
      </Routes>,
      ["/menu"]
    );

    const homeLink = screen.getByRole("link", { name: "Home" });
    const menuLink = screen.getByRole("link", { name: "Food Menu" });
    const diningLink = screen.getByRole("link", { name: "Dining" });
    const aboutLink = screen.getByRole("link", { name: "About" });
    const contactLink = screen.getByRole("link", { name: "Contact" });

    for (const link of [homeLink, diningLink, aboutLink, contactLink]) {
      expect(link.className).toContain("after:origin-left");
      expect(link.className).toContain("after:scale-x-0");
      expect(link.className).toContain("hover:after:scale-x-100");
    }
    expect(contactLink).toHaveAttribute("href", "/#contact-us");
    expect(menuLink.className).toContain("after:origin-left");
    expect(menuLink.className).toContain("after:scale-x-100");
  });

  it("moves active navbar underline automatically on homepage scroll (Scrollspy)", async () => {
    renderWithProviders(
      <Routes>
        <Route element={<CustomerLayout />}>
          <Route
            path="/"
            element={
              <div>
                <section id="tables-preview">Dining</section>
                <section id="about-saffron-lounge">About</section>
              </div>
            }
          />
        </Route>
      </Routes>,
      ["/"]
    );

    const homeLink = screen.getByRole("link", { name: "Home" });
    const diningLink = screen.getByRole("link", { name: "Dining" });
    const aboutLink = screen.getByRole("link", { name: "About" });

    expect(homeLink.className).toContain("after:scale-x-100");

    const tablesEl = document.getElementById("tables-preview")!;
    const aboutEl = document.getElementById("about-saffron-lounge")!;
    vi.spyOn(tablesEl, "getBoundingClientRect").mockReturnValue({ top: 100 } as DOMRect);
    vi.spyOn(aboutEl, "getBoundingClientRect").mockReturnValue({ top: 500 } as DOMRect);
    Object.defineProperty(window, "scrollY", { value: 900, configurable: true });
    fireEvent.scroll(window);

    await waitFor(() => {
      expect(diningLink.className).toContain("after:scale-x-100");
    });
    expect(homeLink.className).toContain("after:scale-x-0");

    vi.spyOn(aboutEl, "getBoundingClientRect").mockReturnValue({ top: 120 } as DOMRect);
    fireEvent.scroll(window);

    await waitFor(() => {
      expect(aboutLink.className).toContain("after:scale-x-100");
    });
    expect(diningLink.className).toContain("after:scale-x-0");

    Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
    fireEvent.scroll(window);

    await waitFor(() => {
      expect(homeLink.className).toContain("after:scale-x-100");
    });
  });

  it("resets scroll position to top on route navigation unless a section hash is targeted", async () => {
    vi.spyOn(services.menuApi, "getCategories").mockResolvedValue([]);
    vi.spyOn(services.menuApi, "getFoods").mockResolvedValue([]);
    vi.spyOn(services.tablesApi, "getTables").mockResolvedValue([]);
    const scrollToSpy = vi.spyOn(window, "scrollTo").mockImplementation(() => {});

    const user = userEvent.setup();
    renderWithProviders(<App />, ["/menu"]);

    await waitFor(() => {
      expect(screen.getByText("Our Food Menu")).toBeInTheDocument();
    });

    scrollToSpy.mockClear();
    await user.click(screen.getByRole("link", { name: "Create Account" }));

    await waitFor(() => {
      expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
    });

    scrollToSpy.mockClear();
    await user.click(screen.getByRole("link", { name: "Dining" }));

    await waitFor(() => {
      expect(screen.getByText(/Crafted Ambience/i)).toBeInTheDocument();
    });
    expect(scrollToSpy).not.toHaveBeenCalledWith(0, 0);
    scrollToSpy.mockRestore();
  });

  it("collapses and expands the admin sidebar in ChatGPT icon-rail style", async () => {
    localStorage.clear();
    localStorage.setItem(TOKEN_KEYS.ACCESS, "fake-jwt-token");
    localStorage.setItem(TOKEN_KEYS.USER, JSON.stringify(mockAdmin));
    vi.spyOn(services.authApi, "getProfile").mockResolvedValue(mockAdmin);
    const user = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route element={<AdminLayout />}>
          <Route path="/admin" element={<div>Overview</div>} />
        </Route>
      </Routes>,
      ["/admin"]
    );

    const profileLink = await screen.findByRole("link", { name: "admin@saffronlounge.local" });
    expect(profileLink).toHaveAttribute("href", "/profile");
    expect(profileLink.querySelector("svg.lucide-user")).not.toBeNull();

    const aside = screen.getByLabelText("Admin sidebar");
    expect(aside.className).toContain("lg:w-64");

    await user.click(screen.getByRole("button", { name: "Close sidebar" }));
    expect(aside.className).toContain("lg:w-[72px]");
    expect(localStorage.getItem("saffron_admin_sidebar_collapsed")).toBe("true");

    await user.click(screen.getByRole("button", { name: "Open sidebar" }));
    expect(aside.className).toContain("lg:w-64");
    expect(localStorage.getItem("saffron_admin_sidebar_collapsed")).toBe("false");
  });

  it("renders accessible shimmer skeletons while homepage and admin data load", () => {
    vi.spyOn(services.menuApi, "getCategories").mockImplementation(
      () => new Promise(() => {})
    );
    vi.spyOn(services.menuApi, "getFoods").mockImplementation(
      () => new Promise(() => {})
    );
    vi.spyOn(services.tablesApi, "getTables").mockImplementation(
      () => new Promise(() => {})
    );
    vi.spyOn(services.adminApi, "getDashboard").mockImplementation(
      () => new Promise(() => {})
    );

    renderWithProviders(<HomePage />, ["/"]);
    expect(screen.getByRole("status", { name: "Loading food categories" })).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Loading dishes" })).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Loading live dining tables" })).toBeInTheDocument();

    renderWithProviders(<AdminDashboardPage />, ["/admin"]);
    expect(
      screen.getByRole("status", { name: "Loading restaurant analytics" })
    ).toBeInTheDocument();
  });

  it("renders tailored skeletons across all remaining admin management pages", () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const never = () => new Promise<any>(() => {});
    vi.spyOn(services.ordersApi, "getOrders").mockImplementation(never);
    vi.spyOn(services.menuApi, "getCategories").mockImplementation(never);
    vi.spyOn(services.menuApi, "getFoods").mockImplementation(never);
    vi.spyOn(services.tablesApi, "getTables").mockImplementation(never);
    vi.spyOn(services.adminApi, "getPayments").mockImplementation(never);
    vi.spyOn(services.adminApi, "getCustomers").mockImplementation(never);
    vi.spyOn(services.adminApi, "getSalesReport").mockImplementation(never);

    renderWithProviders(<AdminOrdersPage />, ["/admin/orders"]);
    expect(screen.getByRole("status", { name: "Loading orders" })).toBeInTheDocument();

    renderWithProviders(<AdminCategoriesPage />, ["/admin/categories"]);
    expect(screen.getByRole("status", { name: "Loading categories" })).toBeInTheDocument();

    renderWithProviders(<AdminFoodsPage />, ["/admin/foods"]);
    expect(screen.getByRole("status", { name: "Loading menu items" })).toBeInTheDocument();

    renderWithProviders(<AdminTablesPage />, ["/admin/tables"]);
    expect(screen.getByRole("status", { name: "Loading floor tables" })).toBeInTheDocument();

    renderWithProviders(<AdminPaymentsPage />, ["/admin/payments"]);
    expect(screen.getByRole("status", { name: "Loading payment ledger" })).toBeInTheDocument();

    renderWithProviders(<AdminCustomersPage />, ["/admin/customers"]);
    expect(screen.getByRole("status", { name: "Loading user directory" })).toBeInTheDocument();

    renderWithProviders(<AdminSalesReportPage />, ["/admin/reports"]);
    expect(screen.getByRole("status", { name: "Generating sales report" })).toBeInTheDocument();
  });

  it("opens food item editing inside a right-side Sheet drawer and closes on Escape", async () => {
    vi.spyOn(services.menuApi, "getCategories").mockResolvedValue([
      {
        id: 1,
        name: "Pizza",
        slug: "pizza",
        icon: "pizza",
        description: "Wood-fired",
        food_count: 1,
        available_food_count: 1,
        created_at: "2026-12-09T00:00:00Z",
        updated_at: "2026-12-09T00:00:00Z",
      },
    ]);
    vi.spyOn(services.menuApi, "getFoods").mockResolvedValue([
      {
        id: 10,
        name: "Margherita Classica Pizza",
        category: 1,
        category_name: "Pizza",
        price: "14.50",
        description: "<p>San Marzano tomatoes</p>",
        image: null,
        is_available: true,
        is_featured: true,
        preparation_time: 18,
        created_at: "2026-12-09T00:00:00Z",
        updated_at: "2026-12-09T00:00:00Z",
      },
    ]);

    const user = userEvent.setup();
    renderWithProviders(<AdminFoodsPage />, ["/admin/foods"]);

    await waitFor(() => {
      expect(screen.getByText("Margherita Classica Pizza")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /Edit/i }));
    const dialog = screen.getByRole("dialog", { name: "Edit Food Item" });
    expect(dialog).toBeInTheDocument();
    expect(dialog.className).toContain("sheet-panel-in");
    expect(dialog.parentElement?.className).toContain("justify-end");
    expect(screen.getByRole("button", { name: "Save Dish" })).toHaveAttribute(
      "form",
      "food-item-form"
    );

    // Opening Category dropdown and pressing Escape closes only the dropdown, keeping Sheet open
    await user.click(screen.getByRole("combobox", { name: "Food category" }));
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    });
    expect(screen.getByRole("dialog", { name: "Edit Food Item" })).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Edit Food Item" })).not.toBeInTheDocument();
    });
  });

  it("navigates from About card legal links to dedicated Terms, Privacy, and Refund Policy pages", async () => {
    vi.spyOn(services.menuApi, "getCategories").mockResolvedValue([]);
    vi.spyOn(services.menuApi, "getFoods").mockResolvedValue([]);
    vi.spyOn(services.tablesApi, "getTables").mockResolvedValue([]);

    const user = userEvent.setup();
    renderWithProviders(<App />, ["/"]);

    expect(screen.getByRole("link", { name: "Terms of Service" })).toHaveAttribute("href", "/terms");
    expect(screen.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy");
    expect(screen.getByRole("link", { name: "Refund Policy" })).toHaveAttribute(
      "href",
      "/refund-policy"
    );

    await user.click(screen.getByRole("link", { name: "Terms of Service" }));
    expect(screen.getByRole("heading", { name: "Terms of Service" })).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "Privacy Policy" }));
    expect(screen.getByRole("heading", { name: "Privacy Policy" })).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "Refund Policy" }));
    expect(
      screen.getByRole("heading", { name: "Refund & Cancellation Policy" })
    ).toBeInTheDocument();
  });

  it("toggles password visibility on login and registration forms", async () => {
    const user = userEvent.setup();
    renderWithProviders(<App />, ["/login"]);

    const passwordInput = screen.getByLabelText("Password");
    expect(passwordInput).toHaveAttribute("type", "password");

    const showBtn = screen.getByRole("button", { name: "Show password" });
    await user.click(showBtn);
    expect(passwordInput).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: "Hide password" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    await user.click(screen.getByRole("button", { name: "Hide password" }));
    expect(passwordInput).toHaveAttribute("type", "password");
  });

  it("renders unified TableToolbar search and resets active filters", async () => {
    const user = userEvent.setup();
    const Wrapper: React.FC = () => {
      const [search, setSearch] = React.useState("");
      const [status, setStatus] = React.useState("Paid");
      return (
        <TableToolbar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search records..."
          filters={[
            {
              id: "status",
              value: status,
              onValueChange: setStatus,
              ariaLabel: "Filter by status",
              options: [
                { value: "", label: "All Statuses" },
                { value: "Paid", label: "Paid" },
                { value: "Pending", label: "Pending" },
              ],
            },
          ]}
        />
      );
    };

    render(<Wrapper />);
    const input = screen.getByPlaceholderText("Search records...");
    expect(input.parentElement).toHaveClass("sm:w-80", "xl:w-96", "shrink-0");
    expect(input.parentElement).not.toHaveClass("flex-1");
    expect(input.parentElement?.parentElement).toHaveClass("justify-between");
    const statusCombo = screen.getByRole("combobox", { name: "Filter by status" });
    expect(statusCombo.parentElement).toHaveClass("sm:ml-auto", "sm:justify-end");
    await user.type(input, "John Doe");
    expect(input).toHaveValue("John Doe");

    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(input).toHaveValue("");

    const resetBtn = screen.getByRole("button", { name: /Reset/i });
    await user.click(resetBtn);
    expect(screen.getByRole("combobox", { name: "Filter by status" })).toHaveTextContent("All Statuses");
    expect(screen.queryByRole("button", { name: /Reset/i })).not.toBeInTheDocument();
  });

  it("validates shared Modal, ConfirmDialog, QuantityStepper, StatCard, and format helpers", async () => {
    expect(formatCurrency("12.5")).toBe("$12.50");
    expect(formatCurrency(null)).toBe("$0.00");
    expect(formatDecimal(7)).toBe("7.00");

    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const ModalTester: React.FC = () => {
      const [modalOpen, setModalOpen] = React.useState(true);
      const [confirmOpen, setConfirmOpen] = React.useState(true);
      const [qty, setQty] = React.useState(1);

      return (
        <div className="space-y-6">
          <StatCard label="Revenue" value={formatCurrency(120)} tone="emerald" />
          <QuantityStepper
            value={qty}
            min={1}
            max={3}
            onDecrement={() => setQty((q) => q - 1)}
            onIncrement={() => setQty((q) => q + 1)}
          />
          <Modal open={modalOpen} onOpenChange={setModalOpen} title="Edit Item">
            <p>Modal content</p>
          </Modal>
          <ConfirmDialog
            open={confirmOpen}
            onOpenChange={setConfirmOpen}
            title="Delete Record"
            description="Confirm permanent deletion?"
            onConfirm={onConfirm}
          />
        </div>
      );
    };

    const { container } = render(<ModalTester />);
    expect(screen.getByText("$120.00")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Decrease quantity" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Increase quantity" }));
    expect(screen.getByText("2")).toBeInTheDocument();

    const editDialog = screen.getByRole("dialog", { name: "Edit Item" });
    expect(editDialog).toBeInTheDocument();
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(editDialog.parentElement?.parentElement).toBe(document.body);
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Edit Item" })).not.toBeInTheDocument();
  });

  it("validates shared Button, FilterPills, PageContainer, OrderSummaryCard, MediaPlaybackButton, and SITE_INFO", async () => {
    const user = userEvent.setup();
    const onSelectPill = vi.fn();
    const onToggleMedia = vi.fn();

    renderWithProviders(
      <PageContainer maxWidth="4xl">
        <Button variant="dark" size="sm">
          {SITE_INFO.name} Action
        </Button>
        <Button variant="successSoft" size="xs">
          Mark Paid
        </Button>
        <FilterPills
          items={[
            { id: "all", label: "All Dishes" },
            { id: "pizza", label: "Pizza" },
          ]}
          activeId="all"
          onSelect={onSelectPill}
          activeTone="brand"
        />
        <OrderSummaryCard
          title="Summary"
          rows={[{ label: "Subtotal", value: "$24.00" }]}
          totalLabel="Total"
          totalAmount="24.00"
          footer={<span>Summary Footer</span>}
        />
        <MediaPlaybackButton
          isPlaying={true}
          onToggle={onToggleMedia}
          pauseAriaLabel="Pause tour"
          playAriaLabel="Play tour"
          pauseText="Pause Tour"
          playText="Play Tour"
        />
      </PageContainer>
    );

    const actionBtn = screen.getByRole("button", { name: "Saffron Lounge Action" });
    expect(actionBtn).toBeInTheDocument();
    expect(actionBtn.parentElement).toHaveClass("w-full", "max-w-4xl", "mx-auto");
    const compactBtn = screen.getByRole("button", { name: "Mark Paid" });
    expect(compactBtn).toHaveClass("rounded-lg", "px-2.5", "py-1.5", "border-emerald-200", "bg-emerald-50");
    await user.click(screen.getByRole("button", { name: "Pizza" }));
    expect(onSelectPill).toHaveBeenCalledWith("pizza");

    expect(screen.getAllByText("$24.00")).toHaveLength(2);
    expect(screen.getByText("Summary Footer")).toBeInTheDocument();

    const mediaBtn = screen.getByRole("button", { name: "Pause tour" });
    await user.click(mediaBtn);
    expect(onToggleMedia).toHaveBeenCalledTimes(1);
  });

  it("centralizes mutation error toasting in createAppQueryClient and handles useAddToCart auth/success", async () => {
    const user = userEvent.setup();
    const errorToastSpy = vi.spyOn(toast, "error").mockImplementation(() => "");
    const infoToastSpy = vi.spyOn(toast, "info").mockImplementation(() => "");
    const successToastSpy = vi.spyOn(toast, "success").mockImplementation(() => "");

    const MutationHarness: React.FC = () => {
      const failDefault = useMutation({
        mutationFn: async () => {
          throw new Error("Server unavailable");
        },
      });
      const failSilent = useMutation({
        mutationFn: async () => {
          throw new Error("Ignored failure");
        },
        meta: { skipGlobalErrorToast: true },
      });

      return (
        <div>
          <button type="button" onClick={() => failDefault.mutate()}>
            Trigger Default Error
          </button>
          <button type="button" onClick={() => failSilent.mutate()}>
            Trigger Silent Error
          </button>
        </div>
      );
    };

    renderWithProviders(<MutationHarness />);
    await user.click(screen.getByRole("button", { name: "Trigger Default Error" }));
    await waitFor(() => expect(errorToastSpy).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole("button", { name: "Trigger Silent Error" }));
    await waitFor(() => expect(errorToastSpy).toHaveBeenCalledTimes(1));

    // useAddToCart redirects unauthenticated visitor with info toast
    const CartHarness: React.FC = () => {
      const { addToCart } = useAddToCart();
      return (
        <button
          type="button"
          onClick={() => addToCart({ foodId: 5, foodName: "Saffron Biryani", redirectTo: "/menu" })}
        >
          Add Saffron
        </button>
      );
    };

    renderWithProviders(
      <Routes>
        <Route path="/menu" element={<CartHarness />} />
        <Route path="/login" element={<div>Login Redirected</div>} />
      </Routes>,
      ["/menu"]
    );

    await user.click(screen.getByRole("button", { name: "Add Saffron" }));
    expect(infoToastSpy).toHaveBeenCalledWith("Please sign in as a customer to add items to your cart.");
    expect(await screen.findByText("Login Redirected")).toBeInTheDocument();

    // Authenticated customer triggers cartApi.addItem + success toast
    localStorage.setItem(TOKEN_KEYS.ACCESS, "cust-jwt");
    localStorage.setItem(TOKEN_KEYS.USER, JSON.stringify(mockCustomer));
    vi.spyOn(services.authApi, "getProfile").mockResolvedValue(mockCustomer);
    const addSpy = vi.spyOn(services.cartApi, "addItem").mockResolvedValue({
      id: 1,
      items: [],
      total_items: 1,
      subtotal: "16.50",
      total_amount: "16.50",
      has_unavailable_items: false,
      updated_at: "2026-12-01T00:00:00Z",
    });

    renderWithProviders(<CartHarness />, ["/menu"]);
    const buttons = screen.getAllByRole("button", { name: "Add Saffron" });
    await user.click(buttons[buttons.length - 1]);
    await waitFor(() => expect(addSpy).toHaveBeenCalledWith(5, 1));
    expect(successToastSpy).toHaveBeenCalledWith('Added "Saffron Biryani" to your cart');
  });

  it("paginates rows via usePagination and TablePagination with Show entries switcher and filter reset", async () => {
    const user = userEvent.setup();
    const allRows = Array.from({ length: 23 }, (_, idx) => ({
      id: idx + 1,
      name: `Entry ${idx + 1}`,
      tag: idx < 3 ? "VIP" : "Standard",
    }));

    const PaginationHarness: React.FC = () => {
      const [tagFilter, setTagFilter] = React.useState<"ALL" | "VIP">("ALL");
      const filtered = React.useMemo(
        () => (tagFilter === "VIP" ? allRows.filter((r) => r.tag === "VIP") : allRows),
        [tagFilter]
      );
      const { paginatedItems, paginationProps } = usePagination(filtered, {
        resetDeps: [tagFilter],
      });

      return (
        <div>
          <button type="button" onClick={() => setTagFilter((f) => (f === "ALL" ? "VIP" : "ALL"))}>
            Toggle VIP
          </button>
          <TableContainer footer={<TablePagination {...paginationProps} />}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedItems.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{row.name}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </div>
      );
    };

    render(<PaginationHarness />);
    expect(screen.getByText("Entry 1")).toBeInTheDocument();
    expect(screen.getByText("Entry 10")).toBeInTheDocument();
    expect(screen.queryByText("Entry 11")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "First page" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Previous page" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Page 1" })).toHaveAttribute("aria-current", "page");

    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(screen.getByText("Entry 11")).toBeInTheDocument();
    expect(screen.getByText("Entry 20")).toBeInTheDocument();
    expect(screen.queryByText("Entry 1")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Last page" }));
    expect(screen.getByText("Entry 21")).toBeInTheDocument();
    expect(screen.getByText("Entry 23")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Last page" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "First page" }));
    expect(screen.getByText("Entry 1")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "First page" })).toBeDisabled();

    // Switching "Show entries" to 5 resets cleanly to Page 1 and adds Page 5
    await user.click(screen.getByRole("combobox", { name: "Entries per page" }));
    await user.click(screen.getByRole("option", { name: "5" }));
    expect(screen.getByText("Entry 1")).toBeInTheDocument();
    expect(screen.getByText("Entry 5")).toBeInTheDocument();
    expect(screen.queryByText("Entry 6")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Page 5" })).toBeInTheDocument();

    // Advance to Page 4, then apply filter -> automatically resets to Page 1
    await user.click(screen.getByRole("button", { name: "Page 4" }));
    expect(screen.getByText("Entry 16")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Toggle VIP" }));
    expect(screen.getByText("Entry 1")).toBeInTheDocument();
    expect(screen.getByText("Entry 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Page 1" })).toHaveAttribute("aria-current", "page");

    // Verify canonical fixed 7-slot range invariants across start, middle, and end windows
    expect(buildPageRange(1, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(buildPageRange(1, 10)).toEqual([1, 2, 3, 4, 5, "ellipsis", 10]);
    expect(buildPageRange(4, 10)).toEqual([1, 2, 3, 4, 5, "ellipsis", 10]);
    expect(buildPageRange(5, 10)).toEqual([1, "ellipsis", 4, 5, 6, "ellipsis", 10]);
    expect(buildPageRange(6, 10)).toEqual([1, "ellipsis", 5, 6, 7, "ellipsis", 10]);
    expect(buildPageRange(7, 10)).toEqual([1, "ellipsis", 6, 7, 8, 9, 10]);
    expect(buildPageRange(10, 10)).toEqual([1, "ellipsis", 6, 7, 8, 9, 10]);
    for (let p = 1; p <= 20; p += 1) {
      expect(buildPageRange(p, 20)).toHaveLength(7);
    }
  });

  it("keeps full payment KPI totals intact across paginated pages in AdminPaymentsPage", async () => {
    const user = userEvent.setup();
    vi.spyOn(services.adminApi, "getPayments").mockResolvedValue(
      Array.from({ length: 12 }, (_, idx) => ({
        id: idx + 1,
        bill_number: `BILL-2026-${String(idx + 1).padStart(2, "0")}`,
        order: idx + 1,
        order_number: `ORD-${idx + 1}`,
        order_status: "Completed" as const,
        customer_name: "John Doe",
        customer_username: "customer",
        payment_method: "Card" as const,
        payment_status: "Paid" as const,
        amount: "10.00",
        transaction_reference: `REF-${idx + 1}`,
        paid_at: "2026-12-01T12:00:00Z",
        created_at: "2026-12-01T12:00:00Z",
        updated_at: "2026-12-01T12:00:00Z",
      }))
    );

    renderWithProviders(<AdminPaymentsPage />, ["/admin/payments"]);
    expect(await screen.findByText("BILL-2026-01")).toBeInTheDocument();
    expect(screen.queryByText("BILL-2026-11")).not.toBeInTheDocument();
    // Full 12 × $10 = $120.00 KPI stays complete on Page 1 & Page 2
    expect(screen.getByText("$120.00")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Page 2" }));
    expect(screen.getByText("BILL-2026-11")).toBeInTheDocument();
    expect(screen.getByText("BILL-2026-12")).toBeInTheDocument();
    expect(screen.getByText("$120.00")).toBeInTheDocument();

    // Clicking Export CSV on Page 2 exports ALL 12 rows & ALL columns across pages
    expect(escapeCsvCell('Chef, "Special"')).toBe('"Chef, ""Special"""');
    expect(buildCsvContent(["A", "B"], [[null, "line1\nline2"]])).toBe('\uFEFFA,B\r\n,"line1\nline2"');

    let exportedBlob: Blob | null = null;
    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn((blob: Blob) => {
      exportedBlob = blob;
      return "blob:mock-csv";
    });
    URL.revokeObjectURL = vi.fn();
    const anchorClickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    try {
      await user.click(screen.getByRole("button", { name: "Export CSV" }));
      expect(exportedBlob).not.toBeNull();
      const csvText = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.readAsText(exportedBlob!);
      });
      const lines = csvText.replace(/^\uFEFF/, "").split("\r\n");
      // 1 header line + all 12 rows across both pages
      expect(lines).toHaveLength(13);
      expect(lines[0]).toBe(
        "Bill #,Order #,Order Status,Customer Name,Customer Username,Payment Method,Amount ($),Payment Status,Transaction Reference,Paid At,Created At"
      );
      expect(lines[1]).toContain("BILL-2026-01,ORD-1,Completed,John Doe,customer,Card,10.00,Paid,REF-1");
      expect(lines[12]).toContain("BILL-2026-12,ORD-12,Completed,John Doe,customer,Card,10.00,Paid,REF-12");
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
    } finally {
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
    }
  });

  it("sorts columns DataTables-style across paginated pages with asc/desc/reset cycling and aria-sort", async () => {
    expect(compareSortValues("ORD-2", "ORD-10", "asc")).toBeLessThan(0);
    expect(compareSortValues("ORD-2", "ORD-10", "desc")).toBeGreaterThan(0);
    expect(compareSortValues("", "Alpha", "asc")).toBeGreaterThan(0);
    expect(compareSortValues(null, "Alpha", "desc")).toBeGreaterThan(0);

    const user = userEvent.setup();
    interface Row {
      id: number;
      code: string;
      customer: string;
      total: number;
    }
    const sampleRows: Row[] = [
      { id: 1, code: "ORD-10", customer: "Zara", total: 45 },
      { id: 2, code: "ORD-2", customer: "Alex", total: 120 },
      { id: 3, code: "ORD-1", customer: "Maya", total: 18 },
      { id: 4, code: "ORD-7", customer: "Ben", total: 90 },
      { id: 5, code: "ORD-3", customer: "Chloe", total: 32 },
      { id: 6, code: "ORD-5", customer: "Devon", total: 210 },
    ];

    const SortableTableHarness: React.FC = () => {
      const { sortedItems, sortResetKey, getSortProps } = useTableSort(sampleRows, {
        code: (r) => r.code,
        customer: (r) => r.customer,
        total: (r) => r.total,
      });
      const { paginatedItems, paginationProps } = usePagination(sortedItems, {
        initialPageSize: 5,
        resetDeps: [sortResetKey],
      });

      return (
        <TableContainer footer={<TablePagination {...paginationProps} />}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead {...getSortProps("code")}>Order</TableHead>
                <TableHead {...getSortProps("customer")}>Customer</TableHead>
                <TableHead className="text-right" {...getSortProps("total")}>
                  Total
                </TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedItems.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>{row.code}</TableCell>
                  <TableCell>{row.customer}</TableCell>
                  <TableCell>${row.total}</TableCell>
                  <TableCell>View</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      );
    };

    renderWithProviders(<SortableTableHarness />);

    const orderHeader = screen.getByRole("columnheader", { name: "Order" });
    const totalHeader = screen.getByRole("columnheader", { name: "Total" });
    const actionsHeader = screen.getByRole("columnheader", { name: "Actions" });

    expect(orderHeader).toHaveAttribute("aria-sort", "none");
    expect(totalHeader).toHaveAttribute("aria-sort", "none");
    expect(totalHeader.querySelector("svg.lucide-arrow-up-down")).not.toBeNull();
    expect(actionsHeader).not.toHaveAttribute("aria-sort");

    // Navigate to Page 2 first, then sort by Total ascending -> resets to Page 1 across ALL 6 rows
    await user.click(screen.getByRole("button", { name: "Page 2" }));
    expect(screen.getByText("ORD-5")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Total" }));
    expect(totalHeader).toHaveAttribute("aria-sort", "ascending");
    expect(totalHeader.querySelector("svg.lucide-arrow-up")).not.toBeNull();
    const ascCells = screen.getAllByRole("cell");
    expect(ascCells[0]).toHaveTextContent("ORD-1"); // $18 lowest across all 6 rows

    // 2nd click -> descending ($210 ORD-5 moves from Page 2 to #1 on Page 1)
    await user.click(screen.getByRole("button", { name: "Total" }));
    expect(totalHeader).toHaveAttribute("aria-sort", "descending");
    expect(totalHeader.querySelector("svg.lucide-arrow-down")).not.toBeNull();
    expect(screen.getAllByRole("cell")[0]).toHaveTextContent("ORD-5");

    // 3rd click directly on the <th> padding surface -> restores unsorted initial order (ORD-10 first)
    fireEvent.click(totalHeader);
    expect(totalHeader).toHaveAttribute("aria-sort", "none");
    expect(totalHeader.querySelector("svg.lucide-arrow-up-down")).not.toBeNull();
    expect(screen.getAllByRole("cell")[0]).toHaveTextContent("ORD-10");

    // Natural alphanumeric sorting on Order code: ORD-1, ORD-2, ORD-3, ORD-5, ORD-7 (ORD-10 moves to Page 2)
    await user.click(screen.getByRole("button", { name: "Order" }));
    expect(orderHeader).toHaveAttribute("aria-sort", "ascending");
    expect(screen.getAllByRole("cell")[0]).toHaveTextContent("ORD-1");
    expect(screen.queryByText("ORD-10")).not.toBeInTheDocument();
  });

  it("filters floor tables by search query, status, zone, and capacity in AdminTablesPage while preserving KPI totals", async () => {
    const user = userEvent.setup();
    vi.spyOn(services.tablesApi, "getTables").mockResolvedValue([
      {
        id: 1,
        table_number: "T-01",
        seating_capacity: 2,
        status: "Available",
        location: "Window Side",
        created_at: "2026-12-01T12:00:00Z",
        updated_at: "2026-12-01T12:00:00Z",
      },
      {
        id: 2,
        table_number: "T-05",
        seating_capacity: 6,
        status: "Reserved",
        location: "Garden Patio",
        created_at: "2026-12-01T12:00:00Z",
        updated_at: "2026-12-01T12:00:00Z",
      },
      {
        id: 3,
        table_number: "T-07",
        seating_capacity: 8,
        status: "Occupied",
        location: "VIP Lounge",
        created_at: "2026-12-01T12:00:00Z",
        updated_at: "2026-12-01T12:00:00Z",
      },
    ]);

    renderWithProviders(<AdminTablesPage />, ["/admin/tables"]);
    expect(await screen.findByText("T-01")).toBeInTheDocument();
    expect(screen.getByText("T-05")).toBeInTheDocument();
    expect(screen.getByText("T-07")).toBeInTheDocument();

    // Filter by floor zone -> Garden Patio
    await user.click(screen.getByRole("combobox", { name: "Filter by floor zone" }));
    await user.click(await screen.findByRole("option", { name: "Garden Patio" }));
    expect(screen.getByText("T-05")).toBeInTheDocument();
    expect(screen.queryByText("T-01")).not.toBeInTheDocument();
    expect(screen.queryByText("T-07")).not.toBeInTheDocument();

    // Combine with conflicting status -> shows "No matching tables" while KPI totals stay 1 / 1 / 1
    await user.click(screen.getByRole("combobox", { name: "Filter by table status" }));
    await user.click(await screen.findByRole("option", { name: "Occupied" }));
    expect(screen.getByText("No matching tables")).toBeInTheDocument();

    // Reset restores all 3 table cards
    await user.click(screen.getByRole("button", { name: /Reset/i }));
    expect(screen.getByText("T-01")).toBeInTheDocument();
    expect(screen.getByText("T-05")).toBeInTheDocument();
    expect(screen.getByText("T-07")).toBeInTheDocument();

    // Search by capacity text ("8 guests") or zone name
    const searchInput = screen.getByPlaceholderText("Search by table, zone, or guests...");
    await user.type(searchInput, "8 guests");
    expect(screen.getByText("T-07")).toBeInTheDocument();
    expect(screen.queryByText("T-01")).not.toBeInTheDocument();
  });

  it("renders ChartCard empty states, compact currency axis ticks, and styled ChartTooltip metadata", async () => {
    expect(formatCurrencyAxisTick(0)).toBe("$0");
    expect(formatCurrencyAxisTick(45)).toBe("$45");
    expect(formatCurrencyAxisTick(1200)).toBe("$1.2k");
    expect(formatCurrencyAxisTick(2000)).toBe("$2k");
    expect(formatCurrencyAxisTick(3.5)).toBe("$3.50");

    renderWithProviders(
      <>
        <ChartTooltip
          active
          label="Dec 06"
          valueLabel="Revenue"
          valueFormatter={formatCurrency}
          color="#ea580c"
          payload={[{ value: 37.3, payload: { orders_count: 3 } }]}
          metaFormatter={(row) => [{ label: "Orders", value: String(row.orders_count ?? 0) }]}
        />
        <ChartCard
          title="Empty Chart"
          subtitle="Period summary"
          isEmpty
          emptyTitle="No standalone revenue recorded"
          emptyDescription="Completed sales will populate here."
        >
          <span>Chart child</span>
        </ChartCard>
      </>
    );

    expect(screen.getByText("Dec 06")).toBeInTheDocument();
    expect(screen.getByText("Revenue")).toBeInTheDocument();
    expect(screen.getByText("$37.30")).toBeInTheDocument();
    expect(screen.getByText("Orders")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();

    expect(screen.getByText("No standalone revenue recorded")).toBeInTheDocument();
    expect(screen.queryByText("Chart child")).not.toBeInTheDocument();

    vi.spyOn(services.adminApi, "getSalesReport").mockResolvedValue({
      start_date: "2026-12-01",
      end_date: "2026-12-15",
      summary: {
        total_revenue: "0.00",
        valid_sales_count: 0,
        total_orders_in_period: 0,
        cancelled_orders_count: 0,
        average_order_value: "0.00",
      },
      daily_sales: [],
      category_sales: [],
      payment_methods: [],
      top_selling_items: [],
    });

    renderWithProviders(<AdminSalesReportPage />, ["/admin/reports"]);
    expect(await screen.findByText("Revenue by Food Category ($)")).toBeInTheDocument();
    expect(screen.getByText("No daily revenue recorded")).toBeInTheDocument();
    expect(screen.getByText("No category revenue recorded")).toBeInTheDocument();
  });

  it("renders multi-line Textarea message field for checkout kitchen notes and preserves line breaks on submit", async () => {
    const user = userEvent.setup();
    vi.spyOn(services.cartApi, "getCart").mockResolvedValue({
      id: 1,
      items: [
        {
          id: 10,
          food_item: 5,
          food_item_detail: {
            id: 5,
            name: "Margherita Classica Pizza",
            category: 1,
            category_name: "Pizza",
            description: "Fresh basil",
            price: "14.50",
            image: null,
            is_available: true,
            is_featured: true,
            preparation_time: 18,
            created_at: "2026-12-01T00:00:00Z",
            updated_at: "2026-12-01T00:00:00Z",
          },
          quantity: 1,
          subtotal: "14.50",
          is_available: true,
          created_at: "2026-12-01T00:00:00Z",
          updated_at: "2026-12-01T00:00:00Z",
        },
      ],
      total_items: 1,
      subtotal: "14.50",
      total_amount: "14.50",
      has_unavailable_items: false,
      updated_at: "2026-12-01T00:00:00Z",
    });
    vi.spyOn(services.tablesApi, "getTables").mockResolvedValue([]);
    const placeOrderSpy = vi.spyOn(services.ordersApi, "placeOrder").mockResolvedValue({
      id: 99,
      order_number: "ORD-20261216-NOTE01",
      customer: 1,
      customer_username: "customer",
      customer_name: "John Doe",
      customer_email: "customer@saffronlounge.local",
      customer_phone: "+1-555-0199",
      table: null,
      table_number: null,
      order_type: "Dine-In",
      notes: "Less spicy\nNo peanuts",
      delivery_address: "",
      subtotal: "14.50",
      total_amount: "14.50",
      status: "Pending",
      items: [],
      payment: {
        id: 50,
        bill_number: "BILL-20261216-NOTE01",
        order: 99,
        order_number: "ORD-20261216-NOTE01",
        order_status: "Pending",
        customer_name: "John Doe",
        customer_username: "customer",
        payment_method: "Card",
        payment_status: "Paid",
        amount: "14.50",
        transaction_reference: "SIM-123",
        paid_at: "2026-12-16T00:00:00Z",
        created_at: "2026-12-16T00:00:00Z",
        updated_at: "2026-12-16T00:00:00Z",
      },
      created_at: "2026-12-16T00:00:00Z",
      updated_at: "2026-12-16T00:00:00Z",
    });

    renderWithProviders(<CheckoutPage />, ["/checkout"]);

    const notesBox = await screen.findByLabelText(/Special Instructions \/ Kitchen Notes/i);
    expect(notesBox.tagName).toBe("TEXTAREA");
    expect(notesBox).toHaveAttribute("rows", "2");

    // Switching payment method to Mobile Banking shows a Bangladeshi MFS phone number default
    expect(screen.getByLabelText("Simulated Card Number")).toHaveValue("4242 •••• •••• 4242");
    await user.click(screen.getByRole("button", { name: /Mobile Banking/i }));
    expect(screen.getByLabelText("Mobile Banking Phone Number")).toHaveValue("01711-000000");
    await user.click(screen.getByRole("button", { name: /^Card\b/i }));
    expect(screen.getByLabelText("Simulated Card Number")).toHaveValue("4242 •••• •••• 4242");

    await user.type(notesBox, "Less spicy{enter}No peanuts");
    expect(notesBox).toHaveValue("Less spicy\nNo peanuts");
    expect(placeOrderSpy).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: /Confirm & Place Order/i }));
    await waitFor(() => {
      expect(placeOrderSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          notes: "Less spicy\nNo peanuts",
        })
      );
    });
  });

  it("supports View, Edit, and Delete actions in AdminCustomersPage with self-delete protection", async () => {
    const user = userEvent.setup();
    localStorage.setItem(TOKEN_KEYS.ACCESS, "fake-admin-jwt");
    localStorage.setItem(TOKEN_KEYS.USER, JSON.stringify(mockAdmin));
    vi.spyOn(services.authApi, "getProfile").mockResolvedValue(mockAdmin);

    const adminRowUser: User = {
      ...mockAdmin,
      first_name: "Alex",
      last_name: "Morgan",
    };
    const customerRow: User = {
      ...mockCustomer,
      orders_count: 3,
      total_spent: "112.60",
    };

    vi.spyOn(services.adminApi, "getCustomers").mockResolvedValue([adminRowUser, customerRow]);
    const updateSpy = vi.spyOn(services.adminApi, "updateCustomer").mockResolvedValue({
      ...customerRow,
      first_name: "Johnny",
      phone: "+1-555-8888",
    });
    const deleteSpy = vi.spyOn(services.adminApi, "deleteCustomer").mockResolvedValue();

    renderWithProviders(<AdminCustomersPage />, ["/admin/customers"]);

    expect(await screen.findByText("John Doe")).toBeInTheDocument();
    // Logged-in admin cannot delete own account
    expect(screen.getByRole("button", { name: "Delete John Doe" })).toBeEnabled();
    // Find admin's own Delete button via the (You) row
    const adminRow = screen.getByText("(You)").closest("tr")!;
    expect(adminRow.querySelector('button[disabled][aria-label^="Delete "]')).not.toBeNull();

    // 1. View Account Details modal -> Edit Account transition
    await user.click(screen.getByRole("button", { name: "View John Doe" }));
    const viewDialog = await screen.findByRole("dialog", { name: "Account Details" });
    expect(viewDialog).toHaveTextContent("$112.60");
    expect(viewDialog).toHaveTextContent("742 Evergreen Terrace");

    await user.click(screen.getByRole("button", { name: "Edit Account" }));
    expect(screen.getByRole("dialog", { name: "Edit Account" })).toBeInTheDocument();

    const firstNameInput = screen.getByLabelText("First Name");
    await user.clear(firstNameInput);
    await user.type(firstNameInput, "Johnny");
    await user.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        customerRow.id,
        expect.objectContaining({
          first_name: "Johnny",
          email: "customer@saffronlounge.local",
        })
      );
    });

    // 2. Delete confirmation modal -> calls deleteCustomer
    await user.click(screen.getByRole("button", { name: "Delete John Doe" }));
    const confirmDialog = await screen.findByRole("dialog", { name: "Delete User Account" });
    expect(confirmDialog).toHaveTextContent("3 linked order record(s)");
    await user.click(screen.getByRole("button", { name: "Delete" }));

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith(customerRow.id);
    });
  });

  it("opens Category Details view modal and transitions to Edit Category in AdminCategoriesPage", async () => {
    const user = userEvent.setup();
    vi.spyOn(services.menuApi, "getCategories").mockResolvedValue([
      {
        id: 1,
        name: "Burgers",
        slug: "burgers",
        icon: "burger",
        description: "Chargrilled artisanal brioche burgers.",
        food_count: 5,
        available_food_count: 4,
        created_at: "2026-12-09T10:00:00Z",
        updated_at: "2026-12-10T10:00:00Z",
      },
    ]);

    renderWithProviders(<AdminCategoriesPage />, ["/admin/categories"]);

    expect(await screen.findByText("Burgers")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "View Burgers" }));

    const viewDialog = await screen.findByRole("dialog", { name: "Category Details" });
    expect(viewDialog).toHaveTextContent("/burgers");
    expect(viewDialog).toHaveTextContent("Chargrilled artisanal brioche burgers.");

    await user.click(screen.getByRole("button", { name: "Edit Category" }));
    expect(await screen.findByRole("dialog", { name: "Update Category" })).toBeInTheDocument();
  });

  it("opens Dish Details view drawer inside a Sheet with sanitized description and transitions to Edit Dish Sheet", async () => {
    const user = userEvent.setup();
    vi.spyOn(services.menuApi, "getCategories").mockResolvedValue([
      {
        id: 1,
        name: "Pizza",
        slug: "pizza",
        icon: "pizza",
        description: "Wood-fired",
        food_count: 1,
        available_food_count: 1,
        created_at: "2026-12-09T00:00:00Z",
        updated_at: "2026-12-09T00:00:00Z",
      },
    ]);
    vi.spyOn(services.menuApi, "getFoods").mockResolvedValue([
      {
        id: 10,
        name: "Margherita Classica Pizza",
        category: 1,
        category_name: "Pizza",
        price: "14.50",
        description: "<p>San Marzano tomatoes &amp; fresh basil</p><script>alert(1)</script>",
        image: null,
        is_available: true,
        is_featured: true,
        preparation_time: 18,
        created_at: "2026-12-09T00:00:00Z",
        updated_at: "2026-12-10T00:00:00Z",
      },
    ]);

    renderWithProviders(<AdminFoodsPage />, ["/admin/foods"]);

    expect(await screen.findByText("Margherita Classica Pizza")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "View Margherita Classica Pizza" }));

    const viewDialog = await screen.findByRole("dialog", { name: "Dish Details" });
    expect(viewDialog.className).toContain("sheet-panel-in");
    expect(viewDialog).toHaveTextContent("18 mins");
    expect(viewDialog).toHaveTextContent("San Marzano tomatoes & fresh basil");
    expect(viewDialog.querySelector("script")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Edit Dish" }));
    expect(await screen.findByRole("dialog", { name: "Edit Food Item" })).toBeInTheDocument();
  });

  it("opens Order Details and Payment & Bill Details modals without destructive delete controls", async () => {
    const user = userEvent.setup();
    const payment: Payment = {
      id: 77,
      bill_number: "BILL-20261216-778899",
      order: 42,
      order_number: "ORD-20261216-0042",
      order_status: "Preparing",
      customer_name: "John Doe",
      customer_username: "johndoe",
      payment_method: "Mobile Banking",
      payment_status: "Paid",
      amount: "29.00",
      transaction_reference: "SIM-FULL-REF-998877665544332211",
      paid_at: "2026-12-16T12:15:00Z",
      created_at: "2026-12-16T12:10:00Z",
      updated_at: "2026-12-16T12:15:00Z",
    };
    const order: Order = {
      id: 42,
      order_number: "ORD-20261216-0042",
      customer: 9,
      customer_username: "johndoe",
      customer_name: "John Doe",
      customer_email: "customer@saffronlounge.local",
      customer_phone: "+8801712345678",
      table: null,
      table_number: null,
      order_type: "Delivery",
      notes: "Less spicy, ring bell twice",
      delivery_address: "House 14, Road 5, Dhanmondi, Dhaka",
      subtotal: "29.00",
      total_amount: "29.00",
      status: "Preparing",
      items: [
        {
          id: 501,
          food_item: 10,
          food_name: "BBQ Smoked Chicken Pizza",
          food_image: null,
          quantity: 2,
          unit_price: "14.50",
          subtotal: "29.00",
        },
      ],
      payment,
      created_at: "2026-12-16T12:10:00Z",
      updated_at: "2026-12-16T12:15:00Z",
    };

    vi.spyOn(services.ordersApi, "getOrders").mockResolvedValue([order]);
    vi.spyOn(services.adminApi, "getPayments").mockResolvedValue([payment]);

    renderWithProviders(<AdminOrdersPage />, ["/admin/orders"]);
    expect(await screen.findByText("ORD-20261216-0042")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Delete/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "View ORD-20261216-0042" }));
    const orderDialog = await screen.findByRole("dialog", { name: "Order Details" });
    expect(orderDialog).toHaveTextContent("+8801712345678");
    expect(orderDialog).toHaveTextContent("House 14, Road 5, Dhanmondi, Dhaka");
    expect(orderDialog).toHaveTextContent("Less spicy, ring bell twice");
    expect(orderDialog).toHaveTextContent("BBQ Smoked Chicken Pizza");

    await user.click(screen.getByRole("button", { name: "Close" }));

    renderWithProviders(<AdminPaymentsPage />, ["/admin/payments"]);
    expect(await screen.findByText("BILL-20261216-778899")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Delete/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "View BILL-20261216-778899" }));
    const payDialog = await screen.findByRole("dialog", { name: "Payment & Bill Details" });
    expect(payDialog).toHaveTextContent("SIM-FULL-REF-998877665544332211");
    expect(payDialog).toHaveTextContent("ORD-20261216-0042");
  });

  it("renders visible grey shimmer skeleton pills while menu categories are loading", () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const never = () => new Promise<any>(() => {});
    vi.spyOn(services.menuApi, "getCategories").mockImplementation(never);
    vi.spyOn(services.menuApi, "getFoods").mockImplementation(never);

    renderWithProviders(<MenuPage />, ["/menu"]);

    const pillStatus = screen.getByRole("status", { name: "Loading category filters" });
    const pills = pillStatus.querySelectorAll(".skeleton-shimmer");
    expect(pills).toHaveLength(6);
    pills.forEach((pill) => {
      expect(pill.className).toContain("bg-slate-200/80");
      expect(pill.className).not.toContain("bg-white");
    });
  });

  it("shows TopProgressBar on route navigation and completes once pending fetches settle", async () => {
    const user = userEvent.setup();
    vi.spyOn(services.menuApi, "getCategories").mockResolvedValue([]);
    vi.spyOn(services.menuApi, "getFoods").mockResolvedValue([]);
    vi.spyOn(services.tablesApi, "getTables").mockResolvedValue([]);

    renderWithProviders(<App />, ["/login"]);

    // Idle on initial static route without pending queries
    expect(screen.queryByRole("progressbar", { name: "Page loading progress" })).not.toBeInTheDocument();

    // Navigate to another route (/register) -> progressbar appears immediately and completes cleanly
    await user.click(screen.getByRole("link", { name: "Create account" }));
    const bar = await screen.findByRole("progressbar", { name: "Page loading progress" });
    expect(bar).toHaveAttribute("aria-valuemin", "0");
    expect(bar).toHaveAttribute("aria-valuemax", "100");

    await waitFor(
      () => {
        expect(screen.queryByRole("progressbar", { name: "Page loading progress" })).not.toBeInTheDocument();
      },
      { timeout: 1500 }
    );

    // Verify cold pending query holds TopProgressBar open until it resolves, then settles cleanly
    let resolveSlowQuery!: (val: string) => void;
    const SlowProbe: React.FC = () => {
      const [started, setStarted] = React.useState(false);
      const query = useQuery({
        queryKey: ["slow-progress-probe"],
        queryFn: () =>
          new Promise<string>((resolve) => {
            resolveSlowQuery = resolve;
          }),
        enabled: started,
      });

      return (
        <div>
          <TopProgressBar />
          <button type="button" onClick={() => setStarted(true)}>
            Start Fetch
          </button>
          <button type="button" onClick={() => query.refetch()}>
            Background Refetch
          </button>
          <span>{query.data ?? "idle"}</span>
        </div>
      );
    };

    renderWithProviders(<SlowProbe />, ["/probe"]);
    expect(screen.queryByRole("progressbar", { name: "Page loading progress" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Start Fetch" }));
    expect(await screen.findByRole("progressbar", { name: "Page loading progress" })).toBeInTheDocument();

    resolveSlowQuery("done");
    expect(await screen.findByText("done")).toBeInTheDocument();

    await waitFor(
      () => {
        expect(screen.queryByRole("progressbar", { name: "Page loading progress" })).not.toBeInTheDocument();
      },
      { timeout: 1500 }
    );

    // Silent refetch once status === "success" should NOT flicker TopProgressBar
    await user.click(screen.getByRole("button", { name: "Background Refetch" }));
    expect(screen.queryByRole("progressbar", { name: "Page loading progress" })).not.toBeInTheDocument();
    resolveSlowQuery("refreshed");
    expect(await screen.findByText("refreshed")).toBeInTheDocument();
  });

  it("renders accessible WAI-ARIA Breadcrumb trails with category deep-links on FoodDetailPage", async () => {
    vi.spyOn(services.menuApi, "getFood").mockResolvedValue({
      id: 2,
      name: "BBQ Smoked Chicken Pizza",
      category: 5,
      category_name: "Pizza",
      price: "16.90",
      description: "<p>Wood-fired crust</p>",
      image: null,
      is_available: true,
      is_featured: true,
      preparation_time: 20,
      created_at: "2026-12-09T00:00:00Z",
      updated_at: "2026-12-10T00:00:00Z",
    });
    vi.spyOn(services.menuApi, "getFoods").mockResolvedValue([]);

    renderWithProviders(
      <Routes>
        <Route path="/menu/:id" element={<FoodDetailPage />} />
      </Routes>,
      ["/menu/2"]
    );

    const nav = await screen.findByRole("navigation", { name: "Breadcrumb" });
    expect(nav.querySelector('a[href="/"]')).toHaveTextContent("Home");
    expect(nav.querySelector('a[href="/menu"]')).toHaveTextContent("Food Menu");
    expect(nav.querySelector('a[href="/menu?category=5"]')).toHaveTextContent("Pizza");
    const current = nav.querySelector('[aria-current="page"]');
    expect(current).toHaveTextContent("BBQ Smoked Chicken Pizza");

    // Also verify reusable Breadcrumb hideOnPrint prop adds no-print class
    renderWithProviders(
      <Breadcrumb
        hideOnPrint
        items={[{ label: "Home", to: "/" }, { label: "Terms of Service" }]}
      />
    );
    const navs = screen.getAllByRole("navigation", { name: "Breadcrumb" });
    expect(navs[1].className).toContain("no-print");
  });

  it("supports multi-row selection and confirmed bulk delete in AdminFoodsPage", async () => {
    const user = userEvent.setup();
    const foods = Array.from({ length: 12 }, (_, i) => ({
      id: i + 1,
      name: `Test Dish ${i + 1}`,
      category: 1,
      category_name: "Pizza",
      price: "10.00",
      description: "<p>Tasty</p>",
      image: null,
      is_available: true,
      is_featured: false,
      preparation_time: 15,
      created_at: "2026-12-09T00:00:00Z",
      updated_at: "2026-12-09T00:00:00Z",
    }));
    vi.spyOn(services.menuApi, "getCategories").mockResolvedValue([]);
    vi.spyOn(services.menuApi, "getFoods").mockResolvedValue(foods);
    const bulkSpy = vi
      .spyOn(services.menuApi, "bulkDeleteFoods")
      .mockResolvedValue({ deleted: 3, deleted_ids: [1, 2, 3], not_found_ids: [] });

    renderWithProviders(<AdminFoodsPage />, ["/admin/foods"]);
    expect(await screen.findByText("Test Dish 1")).toBeInTheDocument();

    // No bulk bar until something is selected
    expect(screen.queryByRole("region", { name: "Bulk actions" })).not.toBeInTheDocument();

    // Header checkbox selects the current page only (10 of 12) and offers dataset-wide selection
    const headerCb = screen.getByRole("checkbox", { name: "Select all dishes on this page" });
    await user.click(headerCb);
    const bar = screen.getByRole("region", { name: "Bulk actions" });
    expect(bar).toHaveTextContent("10 dishes selected");
    await user.click(screen.getByRole("button", { name: "Select all 12" }));
    expect(bar).toHaveTextContent("12 dishes selected");

    // Clearing removes the bar and unchecks everything
    await user.click(screen.getByRole("button", { name: /Clear selection/i }));
    expect(screen.queryByRole("region", { name: "Bulk actions" })).not.toBeInTheDocument();

    // Shift+Click range selection (rows 1..3)
    await user.click(screen.getByRole("checkbox", { name: "Select Test Dish 1" }));
    await user.keyboard("{Shift>}");
    await user.click(screen.getByRole("checkbox", { name: "Select Test Dish 3" }));
    await user.keyboard("{/Shift}");
    expect(screen.getByRole("region", { name: "Bulk actions" })).toHaveTextContent("3 dishes selected");
    expect(screen.getByRole("checkbox", { name: "Select Test Dish 2" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Select all dishes on this page" })).not.toBeChecked();

    // Confirmation dialog lists the selection, cancelling does not call the API
    await user.click(screen.getByRole("button", { name: "Delete Selected" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete 3 Menu Items" });
    expect(dialog).toHaveTextContent("Test Dish 1, Test Dish 2, Test Dish 3");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(bulkSpy).not.toHaveBeenCalled();

    // Confirming sends all IDs in a single bulk request and clears the selection
    await user.click(screen.getByRole("button", { name: "Delete Selected" }));
    await user.click(await screen.findByRole("button", { name: "Delete 3 Items" }));
    await waitFor(() => expect(bulkSpy).toHaveBeenCalledWith([1, 2, 3]));
    await waitFor(() => {
      expect(screen.queryByRole("region", { name: "Bulk actions" })).not.toBeInTheDocument();
    });

    // Bulk Availability updates selected dishes without deleting
    const availSpy = vi
      .spyOn(services.menuApi, "bulkUpdateAvailability")
      .mockResolvedValue({ updated: 2, updated_ids: [1, 2], not_found_ids: [], is_available: false });
    await user.click(screen.getByRole("checkbox", { name: "Select Test Dish 1" }));
    await user.click(screen.getByRole("checkbox", { name: "Select Test Dish 2" }));
    await user.click(screen.getByRole("button", { name: "Mark Unavailable" }));
    await waitFor(() => expect(availSpy).toHaveBeenCalledWith([1, 2], false));
    await waitFor(() => {
      expect(screen.queryByRole("region", { name: "Bulk actions" })).not.toBeInTheDocument();
    });
  });

  it("supports bulk activate and confirmed bulk disable in AdminCustomersPage with self protection and no bulk delete", async () => {
    const user = userEvent.setup();
    localStorage.setItem(TOKEN_KEYS.ACCESS, "fake-admin-jwt");
    localStorage.setItem(TOKEN_KEYS.USER, JSON.stringify(mockAdmin));
    vi.spyOn(services.authApi, "getProfile").mockResolvedValue(mockAdmin);

    const adminSelf: User = { ...mockAdmin, first_name: "Alex", last_name: "Morgan" };
    const cust1: User = { ...mockCustomer, id: 2, first_name: "John", last_name: "Doe" };
    const cust2: User = {
      ...mockCustomer,
      id: 3,
      username: "sarah",
      email: "sarah@saffronlounge.local",
      first_name: "Sarah",
      last_name: "Lee",
      is_active: false,
    };

    vi.spyOn(services.adminApi, "getCustomers").mockResolvedValue([adminSelf, cust1, cust2]);
    const bulkSpy = vi
      .spyOn(services.adminApi, "bulkUpdateCustomerStatus")
      .mockResolvedValue({ updated: 2, updated_ids: [2, 3], not_found_ids: [], is_active: false });

    renderWithProviders(<AdminCustomersPage />, ["/admin/customers"]);
    expect(await screen.findByText("John Doe")).toBeInTheDocument();

    // Own admin row checkbox must be disabled; selecting all selects only the 2 other accounts
    expect(screen.getByRole("checkbox", { name: "Select Alex Morgan" })).toBeDisabled();
    await user.click(screen.getByRole("checkbox", { name: "Select all accounts on this page" }));
    const bar = screen.getByRole("region", { name: "Bulk actions" });
    expect(bar).toHaveTextContent("2 accounts selected");
    expect(bar.querySelector("button")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Delete Selected" })).not.toBeInTheDocument();

    // Disabling opens confirmation dialog; confirming calls bulkUpdateCustomerStatus
    await user.click(screen.getByRole("button", { name: "Disable Selected" }));
    const dialog = await screen.findByRole("dialog", { name: "Disable 2 User Accounts" });
    expect(dialog).toHaveTextContent("John Doe, Sarah Lee");
    await user.click(screen.getByRole("button", { name: "Disable 2 Accounts" }));

    await waitFor(() => expect(bulkSpy).toHaveBeenCalledWith([2, 3], false));
    await waitFor(() => {
      expect(screen.queryByRole("region", { name: "Bulk actions" })).not.toBeInTheDocument();
    });
  });

  it("supports bulk status updates in AdminOrdersPage while locking terminal orders and guarding bulk cancel", async () => {
    const user = userEvent.setup();
    const basePayment: Payment = {
      id: 90,
      bill_number: "BILL-1",
      order: 11,
      order_number: "ORD-11",
      order_status: "Pending",
      customer_name: "John Doe",
      customer_username: "john",
      payment_method: "Cash",
      payment_status: "Pending",
      amount: "15.00",
      transaction_reference: "",
      paid_at: null,
      created_at: "2026-12-16T10:00:00Z",
      updated_at: "2026-12-16T10:00:00Z",
    };
    const makeOrder = (id: number, status: Order["status"]): Order => ({
      id,
      order_number: `ORD-${id}`,
      customer: 2,
      customer_username: "john",
      customer_name: "John Doe",
      customer_email: "customer@saffronlounge.local",
      customer_phone: "+8801712345678",
      table: null,
      table_number: null,
      order_type: "Takeaway",
      notes: "",
      delivery_address: "",
      subtotal: "15.00",
      total_amount: "15.00",
      status,
      items: [],
      payment: { ...basePayment, id: id + 100, order: id, order_number: `ORD-${id}`, order_status: status },
      created_at: "2026-12-16T10:00:00Z",
      updated_at: "2026-12-16T10:00:00Z",
    });

    vi.spyOn(services.ordersApi, "getOrders").mockResolvedValue([
      makeOrder(11, "Pending"),
      makeOrder(12, "Preparing"),
      makeOrder(13, "Completed"),
    ]);
    const bulkSpy = vi
      .spyOn(services.ordersApi, "bulkUpdateOrderStatus")
      .mockResolvedValue({ updated: 2, updated_ids: [11, 12], not_found_ids: [], status: "Confirmed" });

    renderWithProviders(<AdminOrdersPage />, ["/admin/orders"]);
    expect(await screen.findByText("ORD-11")).toBeInTheDocument();

    // Terminal order checkbox is disabled and excluded from Select All
    expect(screen.getByRole("checkbox", { name: "Select ORD-13" })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Select ORD-11" }).parentElement?.className).not.toContain(
      "inline-flex"
    );
    await user.click(screen.getByRole("checkbox", { name: "Select all modifiable orders on this page" }));
    expect(screen.getByRole("region", { name: "Bulk actions" })).toHaveTextContent("2 orders selected");

    await user.click(screen.getByRole("button", { name: "Apply Status" }));
    await waitFor(() => expect(bulkSpy).toHaveBeenCalledWith([11, 12], "Confirmed"));
    await waitFor(() => {
      expect(screen.queryByRole("region", { name: "Bulk actions" })).not.toBeInTheDocument();
    });
  });

  it("renders branded kitchen fallback in DishImage when an image URL fails to load", () => {
    render(
      <DishImage
        src="/media/foods/missing-dish.jpg"
        alt="Missing Dish"
        fallbackTitle="BBQ Smoked Chicken Pizza"
      />
    );

    const img = screen.getByRole("img", { name: "Missing Dish" });
    fireEvent.error(img);

    expect(screen.queryByRole("img", { name: "Missing Dish" })).not.toBeInTheDocument();
    expect(screen.getByText("BBQ Smoked Chicken Pizza")).toBeInTheDocument();
    expect(screen.getByText("Freshly prepared to order")).toBeInTheDocument();
  });
});
