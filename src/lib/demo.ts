import type { Tables } from "@/integrations/supabase/types";

// Temporary, in-memory demo. No credentials, network calls, or persistent storage.
export type DemoSession = { user: { id: string; email: string }; access_token: string };
type Profile = Tables<"profiles">;
type Listing = Tables<"listings">;
type Order = Tables<"orders">;
type TableMap = {
  profiles: Profile;
  listings: Listing;
  orders: Order;
  payment_methods: Tables<"payment_methods">;
  impact_metrics: Tables<"impact_metrics">;
  vendor_public_info: Profile;
};
type TableName = keyof TableMap;
type Result<T> = { data: T | null; error: { message: string } | null };
export const demoAccounts = [
  { id: "demo-vendor", email: "vendor@demo.com", role: "vendor", name: "Demo Vendor", business: "Jimat Kitchen" },
  { id: "demo-student", email: "student@demo.com", role: "user", name: "Demo Student", business: null },
  { id: "demo-composter", email: "compost@demo.com", role: "composter", name: "Demo Composter", business: "Green Cycle" },
  { id: "demo-admin", email: "admin@demo.com", role: "admin", name: "Demo Admin", business: null },
] as const;
let session: DemoSession | null = null;
const listeners = new Set<(event: string, value: DemoSession | null) => void>();
const stamp = () => new Date().toISOString();
const db: { [K in Exclude<TableName, "vendor_public_info">]: TableMap[K][] } = {
  profiles: [], listings: [], orders: [], payment_methods: [], impact_metrics: [],
};

export function resetDemo() {
  session = null;
  Object.values(db).forEach(rows => rows.splice(0));
  const now = stamp();
  for (const account of demoAccounts) {
    db.profiles.push({ id: account.id, email: account.email, full_name: account.name,
      role: account.role, business_name: account.business, phone: "+60 12-000 0000",
      location: account.business ? "Jalan Sultan, Kuala Lumpur" : null,
      halal_verified: false, halal_status: "none", halal_cert_url: null, created_at: now, updated_at: now });
    db.impact_metrics.push({ id: `impact-${account.id}`, user_id: account.id, food_saved_kg: 0,
      co2_reduced_kg: 0, meals_rescued: 0, money_saved: 0, updated_at: now });
    db.payment_methods.push({ id: `payment-${account.id}`, user_id: account.id, type: "tng",
      nickname: "Demo wallet (no charge)", detail: "Sample payment method", created_at: now });
  }
  const items = [
    ["Nasi Lemak", "rice", 8, 4, 0.4],
    ["Roti Canai", "bread", 5, 2, 0.2],
    ["Mixed Vegetables", "vegetables", 12, 5, 0.5],
    ["Assorted Kuih", "pastries", 10, 4, 0.3],
    ["Composting Vegetable Scraps", "vegetables", 0, 0, 1],
  ] as const;
  items.forEach(([title, category, original, price, weight], i) => {
    db.listings.push({ id: `demo-listing-${i + 1}`, title, category, original_price: original,
      discounted_price: price, weight_kg: weight, quantity: 8, unit: "unit", vendor_id: "demo-vendor",
      status: i === 4 ? "expired" : "active", description: "Sample listing for demonstration",
      image_url: null, pickup_address: "Jalan Sultan, Kuala Lumpur", pickup_lat: 3.1435, pickup_lng: 101.697,
      pickup_start: now, pickup_end: new Date(Date.now() + (i === 4 ? -60000 : 7200000)).toISOString(),
      created_at: now, updated_at: now });
  });
  db.orders.push({ id: "demo-order-completed", listing_id: "demo-listing-1", vendor_id: "demo-vendor",
    buyer_id: "demo-student", quantity: 2, weight_kg: 0.8, total_price: 8, status: "completed",
    created_at: now, updated_at: now });
  for (const id of ["demo-vendor", "demo-student"]) {
    Object.assign(db.impact_metrics.find(m => m.user_id === id)!, {
      food_saved_kg: 0.8, co2_reduced_kg: 2, meals_rescued: 2, money_saved: id === "demo-student" ? 8 : 0,
    });
  }
}
resetDemo();

function fail<T>(message: string): Result<T> { return { data: null, error: { message } }; }
class DemoQuery<T extends Record<string, any>> implements PromiseLike<Result<T[]>> {
  private filters: ((row: T) => boolean)[] = [];
  private sort: { column: string; ascending: boolean } | null = null;
  private action: "read" | "insert" | "update" | "delete" = "read";
  private values: Partial<T>[] = [];
  constructor(private table: TableName) {}
  select(_columns = "*") { return this; }
  eq(column: string, value: unknown) { this.filters.push(row => row[column] === value); return this; }
  in(column: string, values: unknown[]) { this.filters.push(row => values.includes(row[column])); return this; }
  or(expression: string) {
    const clauses = expression.split(",").map(part => part.split(".eq."));
    this.filters.push(row => clauses.some(([key, value]) => String(row[key]) === value)); return this;
  }
  order(column: string, options = { ascending: true }) { this.sort = { column, ascending: options.ascending }; return this; }
  insert(value: Partial<T> | Partial<T>[]) { this.action = "insert"; this.values = Array.isArray(value) ? value : [value]; return this; }
  update(value: Partial<T>) { this.action = "update"; this.values = [value]; return this; }
  delete() { this.action = "delete"; return this; }
  async single(): Promise<Result<T>> {
    const result = this.execute();
    return result.error ? { data: null, error: result.error } : { data: result.data?.[0] ?? null, error: null };
  }
  then<TResult1 = Result<T[]>, TResult2 = never>(
    onfulfilled?: ((value: Result<T[]>) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> { return Promise.resolve(this.execute()).then(onfulfilled, onrejected); }
  private execute(): Result<T[]> {
    const source = db[this.table === "vendor_public_info" ? "profiles" : this.table] as unknown as T[];
    let rows = source.filter(row => this.filters.every(filter => filter(row)));
    if (this.action !== "read") {
      if (!session) return fail("Please sign in to a demo account.");
      if (this.action === "insert") {
        const created: T[] = [];
        for (const value of this.values) {
          const row = { id: crypto.randomUUID(), created_at: stamp(), updated_at: stamp(), ...value } as unknown as T;
          if (this.table === "orders") {
            const order = row as unknown as Order;
            const listing = db.listings.find(l => l.id === order.listing_id);
            if (!listing || !Number.isInteger(order.quantity) || order.quantity < 1 || order.quantity > listing.quantity)
              return fail("This quantity is no longer available.");
            if (order.buyer_id !== session.user.id || listing.vendor_id !== order.vendor_id) return fail("Invalid demo order.");
            const isCompost = listing.status === "expired" || Date.parse(listing.pickup_end || "") <= Date.now();
            if (isCompost && db.profiles.find(p => p.id === session?.user.id)?.role !== "composter") return fail("Only composters can claim these items.");
            order.total_price = isCompost ? 0 : listing.discounted_price * order.quantity;
            order.weight_kg = listing.weight_kg * order.quantity;
            order.status = "pending";
            listing.quantity -= order.quantity;
          }
          if (this.table === "payment_methods" && row.user_id !== session.user.id) return fail("Invalid demo account.");
          if (this.table === "listings") {
            const profile = db.profiles.find(p => p.id === session?.user.id);
            if (profile?.role !== "vendor" || row.vendor_id !== session.user.id) return fail("Only demo vendors can create listings.");
            if (!Number.isInteger(row.quantity) || row.quantity < 1 || !(row.weight_kg > 0)) return fail("Enter valid units and weight.");
            Object.assign(row, { unit: "unit", description: null, image_url: null, ...row });
          }
          source.push(row); created.push(row);
        }
        rows = created;
      } else {
        for (const row of rows) {
          const profile = db.profiles.find(p => p.id === session?.user.id);
          const admin = profile?.role === "admin";
          const own = this.table === "profiles" ? row.id === session.user.id
            : this.table === "orders" ? row.buyer_id === session.user.id || row.vendor_id === session.user.id
            : this.table === "listings" ? row.vendor_id === session.user.id : row.user_id === session.user.id;
          if (!own && !admin) return fail("This belongs to another demo account.");
          if (this.action === "delete") { source.splice(source.indexOf(row), 1); continue; }
          const updates = this.values[0];
          if (this.table === "profiles" && !admin && ["role", "halal_status", "halal_verified"].some(key => key in updates))
            return fail("This field cannot be changed by this demo account.");
          const previous = row.status;
          Object.assign(row, updates);
          if (this.table === "profiles" && "halal_cert_url" in updates) {
            Object.assign(row, { halal_status: row.halal_cert_url ? "pending" : "none", halal_verified: false });
          }
          if (this.table === "orders" && previous !== "completed" && row.status === "completed") {
            const listing = db.listings.find(l => l.id === row.listing_id);
            for (const id of new Set([row.buyer_id, row.vendor_id])) {
              const metric = db.impact_metrics.find(m => m.user_id === id);
              if (!metric) continue;
              metric.food_saved_kg += row.weight_kg;
              metric.co2_reduced_kg += row.weight_kg * 2.5;
              metric.meals_rescued += row.quantity;
              if (id === row.buyer_id) metric.money_saved += Math.max(0, (listing?.original_price || 0) * row.quantity - row.total_price);
            }
          }
        }
      }
    }
    if (this.sort) {
      const { column, ascending } = this.sort;
      rows.sort((a, b) => (a[column] > b[column] ? 1 : a[column] < b[column] ? -1 : 0) * (ascending ? 1 : -1));
    }
    return { data: rows.map(row => ({ ...row })), error: null };
  }
}
const files = new Map<string, string>();
export const demo = {
  from<K extends TableName>(table: K) { return new DemoQuery<TableMap[K]>(table); },
  auth: {
    async getSession() { return { data: { session } }; },
    onAuthStateChange(callback: (event: string, value: DemoSession | null) => void) {
      listeners.add(callback); return { data: { subscription: { unsubscribe: () => { listeners.delete(callback); } } } };
    },
    async signInWithPassword({ email, password }: { email: string; password: string }) {
      const account = demoAccounts.find(a => a.email === email.trim().toLowerCase());
      if (!account || password !== "demo123456") return { error: { message: "Use a demo account and password demo123456." } };
      session = { user: { id: account.id, email: account.email }, access_token: "demo-only-not-a-real-token" };
      listeners.forEach(listener => listener("SIGNED_IN", session)); return { error: null };
    },
    async signUp(_options: unknown) { return { error: { message: "Registration is paused in demo mode. Choose a demo account instead." } }; },
    async signOut() { session = null; listeners.forEach(listener => listener("SIGNED_OUT", null)); },
  },
  functions: { async invoke(_name: string, _options: unknown): Promise<Result<Record<string, any>>> {
    return fail("AI photo analysis is paused in demo mode. Please enter the listing details manually.");
  } },
  storage: { from(_bucket: string) { return {
    async upload(path: string, file: File, _options: unknown) { files.set(path, URL.createObjectURL(file)); return { error: null }; },
    getPublicUrl(path: string) { return { data: { publicUrl: files.get(path) || "" } }; },
    async remove(paths: string[]) { for (const path of paths) { const url = files.get(path); if (url) URL.revokeObjectURL(url); files.delete(path); } return { error: null }; },
  }; } },
};

export function demoHelp(question: string, lang: string) {
  if (lang === "ms") return "Mod demo: tiada bayaran sebenar. Gunakan Browse untuk memilih makanan, Profile untuk kaedah bayaran demo, dan Activity → Your Orders untuk pesanan. Analisis AI dan e-mel dihentikan sementara.";
  const text = question.toLowerCase();
  if (/order|pickup/.test(text)) return "Open Activity → Your Orders to see purchases and confirm pickup. Vendors can switch to Received Orders. All orders are simulated in this demo.";
  if (/list|surplus/.test(text)) return "Use the vendor demo account and open List Item. Enter the units available and weight per unit. AI photo analysis is paused; enter details manually.";
  if (/halal/.test(text)) return "Vendors can try uploading a certificate in Profile. This only simulates the review process and does not verify any real business.";
  if (/impact|sustainab/.test(text)) return "Open Activity → Sustainability Statistics. Sample impact data and completed demo pickups appear here; ESG payments are simulated.";
  if (/buy|food|payment/.test(text)) return "Open Browse, choose a listing, select the quantity and a demo payment method, then place the order. No real payment is taken.";
  return "This is demo help, not live AI. You can try Browse, Your Orders, Profile, listing creation, and Sustainability Statistics. Changes reset when you refresh.";
}
