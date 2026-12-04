import { createHmac, timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { APPLICATION_FEE_CENTS, updateApplication } from "@/lib/applications";

export async function POST(request: NextRequest) {
  const secret = process.env.YOCO_WEBHOOK_SECRET;
  const yocoKey = process.env.YOCO_SECRET_KEY;
  if (!secret?.startsWith("whsec_") || !yocoKey) {
    console.error("Yoco webhook is not configured");
    return new NextResponse("Webhook not configured", { status: 500 });
  }
  const id = request.headers.get("webhook-id");
  const timestamp = request.headers.get("webhook-timestamp");
  const signatures = request.headers.get("webhook-signature");
  const body = await request.text();
  if (!id || !timestamp || !signatures || !/^\d+$/.test(timestamp) ||
      Math.abs(Date.now() / 1000 - Number(timestamp)) > 180) {
    return new NextResponse("Invalid webhook", { status: 400 });
  }
  const expected = createHmac("sha256", Buffer.from(secret.slice(6), "base64"))
    .update(`${id}.${timestamp}.${body}`).digest();
  const valid = signatures.split(" ").some((signature) => {
    const [version, value] = signature.split(",");
    if (version !== "v1" || !value) return false;
    const actual = Buffer.from(value, "base64");
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  });
  if (!valid) return new NextResponse("Invalid signature", { status: 401 });

  try {
    const event = z.object({
      type: z.string(),
      payload: z.unknown(),
    }).parse(JSON.parse(body));
    if (event.type !== "payment.succeeded") return new NextResponse(null, { status: 204 });
    const payment = z.object({
      id: z.string().min(1),
      amount: z.literal(APPLICATION_FEE_CENTS),
      currency: z.literal("ZAR"),
      status: z.literal("succeeded"),
      mode: z.enum(["live", "test"]),
      metadata: z.object({ checkoutId: z.string().min(1) }),
    }).parse(event.payload);
    const expectedMode = yocoKey.startsWith("sk_live_") ? "live" :
      yocoKey.startsWith("sk_test_") ? "test" : null;
    if (!expectedMode || payment.mode !== expectedMode) {
      console.error("Yoco payment mode does not match configured key");
      return new NextResponse("Invalid payment mode", { status: 400 });
    }
    await updateApplication(
      { yoco_checkout_id: `eq.${payment.metadata.checkoutId}`, payment_status: "neq.paid" },
      { payment_status: "paid", yoco_payment_id: payment.id, paid_at: new Date().toISOString() },
    );
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error("Yoco webhook processing failed:", error);
    return new NextResponse("Webhook processing failed", { status: 500 });
  }
}
