import { beforeEach, describe, expect, it } from "vitest";
import { demo, demoAccounts, resetDemo } from "@/lib/demo";

beforeEach(resetDemo);
const login = (email = "student@demo.com") => demo.auth.signInWithPassword({ email, password: "demo123456" });
const order = (quantity = 1) => demo.from("orders").insert({ buyer_id: "demo-student", vendor_id: "demo-vendor", listing_id: "demo-listing-2", quantity, status: "pending" }).select();

describe("temporary demo accounts", () => {
  it("signs in every supplied demo role without a service", async () => {
    for (const account of demoAccounts) {
      expect((await login(account.email)).error).toBeNull();
      expect((await demo.auth.getSession()).data.session?.user.id).toBe(account.id);
    }
  });
  it("rejects invalid credentials and pauses real registration", async () => {
    expect((await demo.auth.signInWithPassword({ email: "student@demo.com", password: "wrong" })).error).not.toBeNull();
    expect((await demo.auth.signUp({ email: "new@example.com" })).error).not.toBeNull();
    expect((await demo.auth.getSession()).data.session).toBeNull();
  });
  it("signs out and resets the session on a fresh demo", async () => {
    await login(); await demo.auth.signOut();
    expect((await demo.auth.getSession()).data.session).toBeNull();
    await login(); resetDemo();
    expect((await demo.auth.getSession()).data.session).toBeNull();
  });
  it("keeps saved payments separate for each account", async () => {
    await login();
    expect((await demo.from("payment_methods").eq("user_id", "demo-student")).data).toHaveLength(1);
    expect((await demo.from("payment_methods").delete().eq("user_id", "demo-vendor")).error).not.toBeNull();
    await demo.from("payment_methods").delete().eq("user_id", "demo-student");
    expect((await demo.from("payment_methods").eq("user_id", "demo-student")).data).toHaveLength(0);
    expect((await demo.from("payment_methods").eq("user_id", "demo-vendor")).data).toHaveLength(1);
  });
  it("rejects self-assigned roles and updates only the current profile", async () => {
    await login();
    expect((await demo.from("profiles").update({ role: "admin" }).eq("id", "demo-student")).error).not.toBeNull();
    expect((await demo.from("profiles").update({ full_name: "Other" }).eq("id", "demo-vendor")).error).not.toBeNull();
    await demo.from("profiles").update({ full_name: "Changed" }).eq("id", "demo-student");
    expect((await demo.from("profiles").eq("id", "demo-student").single()).data?.full_name).toBe("Changed");
  });
});

describe("demo order rules", () => {
  it("decrements available units and derives price and weight", async () => {
    await login();
    const result = await order(3);
    expect(result.error).toBeNull();
    expect(result.data?.[0].weight_kg).toBeCloseTo(0.6);
    expect(result.data?.[0]).toMatchObject({ quantity: 3, total_price: 6 });
    expect((await demo.from("listings").eq("id", "demo-listing-2").single()).data?.quantity).toBe(5);
  });
  it("rejects orders above stock without consuming inventory", async () => {
    await login(); expect((await order(9)).error).not.toBeNull();
    expect((await demo.from("listings").eq("id", "demo-listing-2").single()).data?.quantity).toBe(8);
  });
  it("counts pickup impact once and not when the order is pending", async () => {
    await login(); const placed = (await order(2)).data![0];
    const read = () => demo.from("impact_metrics").eq("user_id", "demo-student").single();
    expect((await read()).data?.food_saved_kg).toBe(0.8);
    await demo.from("orders").update({ status: "completed" }).eq("id", placed.id);
    expect((await read()).data?.food_saved_kg).toBeCloseTo(1.2);
    expect((await read()).data?.co2_reduced_kg).toBe(3);
    await demo.from("orders").update({ status: "completed" }).eq("id", placed.id);
    expect((await read()).data?.food_saved_kg).toBeCloseTo(1.2);
  });
  it("limits free composting claims to the composter role", async () => {
    await login();
    const claim = () => demo.from("orders").insert({ buyer_id: "demo-composter", vendor_id: "demo-vendor", listing_id: "demo-listing-5", quantity: 1 });
    expect((await claim()).error).not.toBeNull();
    await login("compost@demo.com");
    expect((await claim()).data?.[0].total_price).toBe(0);
  });
});
