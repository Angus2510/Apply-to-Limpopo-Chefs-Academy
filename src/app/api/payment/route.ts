import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  APPLICATION_FEE_CENTS,
  findApplication,
  updateApplication,
} from "@/lib/applications";

const requestSchema = z.object({
  applicationId: z.string().uuid(),
  accessToken: z.string().uuid(),
  action: z.enum(["status", "now", "later"]),
});

export async function POST(request: NextRequest) {
  try {
    const parsed = requestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ message: "Invalid payment request" }, { status: 400 });
    }
    const { applicationId, accessToken, action } = parsed.data;
    const application = await findApplication(applicationId, accessToken);
    if (!application) {
      return NextResponse.json({ message: "Application not found" }, { status: 404 });
    }

    if (action === "status") {
      return NextResponse.json({
        paymentStatus: application.payment_status,
        emailStatus: application.email_status,
      });
    }
    if (action === "later") {
      const updated = await updateApplication({ id: `eq.${applicationId}` }, { payment_choice: "later" });
      if (!updated.length) throw new Error("Application disappeared while deferring payment");
      return NextResponse.json({ message: "Payment deferred" });
    }
    if (application.payment_status === "paid") {
      return NextResponse.json({ message: "This application has already been paid" }, { status: 409 });
    }
    const choiceUpdated = await updateApplication(
      { id: `eq.${applicationId}`, payment_status: "neq.paid" },
      { payment_choice: "now" },
    );
    if (!choiceUpdated.length) {
      return NextResponse.json({ message: "This application has already been paid" }, { status: 409 });
    }
    if (application.yoco_redirect_url) {
      return NextResponse.json({ redirectUrl: application.yoco_redirect_url });
    }

    const secret = process.env.YOCO_SECRET_KEY;
    const baseUrl = process.env.APP_URL;
    if (!secret || !baseUrl || !process.env.YOCO_WEBHOOK_SECRET) {
      throw new Error("Yoco is not configured");
    }
    const appUrl = new URL(baseUrl);
    if (appUrl.protocol !== "https:" && appUrl.hostname !== "localhost") {
      throw new Error("APP_URL must use HTTPS");
    }
    const paymentUrl = new URL("/apply/payment", appUrl);
    const checkoutResponse = await fetch("https://payments.yoco.com/api/checkouts", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
        "Idempotency-Key": applicationId,
      },
      body: JSON.stringify({
        amount: APPLICATION_FEE_CENTS,
        currency: "ZAR",
        successUrl: `${paymentUrl}?result=returned`,
        cancelUrl: `${paymentUrl}?result=cancelled`,
        failureUrl: `${paymentUrl}?result=failed`,
        metadata: { applicationId },
      }),
    });
    if (!checkoutResponse.ok) {
      console.error("Yoco checkout failed:", checkoutResponse.status, await checkoutResponse.text());
      throw new Error("Could not create Yoco checkout");
    }
    const checkoutSchema = z.object({
      id: z.string().min(1),
      redirectUrl: z.string().url(),
      amount: z.literal(APPLICATION_FEE_CENTS),
      currency: z.literal("ZAR"),
    });
    const checkout = checkoutSchema.parse(await checkoutResponse.json());
    const redirectUrl = new URL(checkout.redirectUrl);
    if (redirectUrl.protocol !== "https:" ||
        !(redirectUrl.hostname === "yoco.com" || redirectUrl.hostname.endsWith(".yoco.com"))) {
      throw new Error("Invalid Yoco checkout URL");
    }
    const updated = await updateApplication(
      { id: `eq.${applicationId}`, payment_status: "neq.paid" },
      {
        payment_choice: "now",
        payment_status: "pending",
        yoco_checkout_id: checkout.id,
        yoco_redirect_url: checkout.redirectUrl,
      },
    );
    if (!updated.length) {
      return NextResponse.json({ message: "This application has already been paid" }, { status: 409 });
    }
    return NextResponse.json({ redirectUrl: checkout.redirectUrl });
  } catch (error) {
    console.error("Payment request failed:", error);
    return NextResponse.json(
      { message: "Unable to process payment. Please try again or pay later." },
      { status: 500 },
    );
  }
}
