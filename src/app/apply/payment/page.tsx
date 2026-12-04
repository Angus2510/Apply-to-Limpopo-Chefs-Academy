"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ReCAPTCHA from "react-google-recaptcha";
import { useAddApplyContext } from "@/contexts/applyContext";
import { getInvalidApplicationStep } from "@/schemas";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

type PaymentStatus = "unpaid" | "pending" | "paid";
type PaymentChoice = "now" | "later";

async function requestPayment(action: "status" | PaymentChoice) {
  const applicationId = sessionStorage.getItem("applicationId");
  const accessToken = sessionStorage.getItem("applicationAccessToken");
  if (!applicationId || !accessToken) {
    throw new Error("Your application reference is missing. Please contact admissions.");
  }
  const response = await fetch("/api/payment", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ applicationId, accessToken, action }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || "Unable to process your request.");
  return data;
}

export default function PaymentPage() {
  const router = useRouter();
  const { newApplyData, dataLoaded } = useAddApplyContext();
  const [loading, setLoading] = useState(true);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [choice, setChoice] = useState<PaymentChoice | "">("");
  const [status, setStatus] = useState<PaymentStatus>("unpaid");
  const [emailStatus, setEmailStatus] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const [captchaValue, setCaptchaValue] = useState<string | null>(null);
  const recaptchaRef = useRef<ReCAPTCHA>(null);
  const siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY;

  const refreshStatus = useCallback(async () => {
    try {
      const data = await requestPayment("status");
      if (data.paymentStatus === "paid") {
        sessionStorage.removeItem("applicationId");
        sessionStorage.removeItem("applicationAccessToken");
        sessionStorage.removeItem("applicationSubmitted");
        const email = data.emailStatus === "sent" ? "sent" : "unconfirmed";
        router.replace(`/apply?payment=success&email=${email}`);
        return;
      }
      setStatus(data.paymentStatus);
      setEmailStatus(data.emailStatus);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to check payment status.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    setResult(new URLSearchParams(window.location.search).get("result") || "");
    const alreadySubmitted = sessionStorage.getItem("applicationSubmitted") === "true";
    setSubmitted(alreadySubmitted);
    if (alreadySubmitted) {
      void refreshStatus();
    } else {
      setLoading(false);
    }
  }, [refreshStatus]);

  useEffect(() => {
    if (!submitted || loading || result !== "returned" || status === "paid" || error) return;

    let checking = false;
    const timer = window.setInterval(async () => {
      if (checking) return;
      checking = true;
      try {
        await refreshStatus();
      } finally {
        checking = false;
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [submitted, loading, result, status, error, refreshStatus]);

  async function continuePayment(action: PaymentChoice) {
    const data = await requestPayment(action);
    if (action === "now") {
      window.location.assign(data.redirectUrl);
    } else {
      router.push("/submit-confirmation");
    }
  }

  async function submitApplication() {
    if (!choice || (siteKey && !captchaValue)) return;
    const missingStep = getInvalidApplicationStep(newApplyData);
    if (missingStep) {
      router.push(`/apply/${missingStep}`);
      return;
    }
    setBusy(true);
    setError("");
    let saved = false;
    try {
      let applicationId = sessionStorage.getItem("applicationId");
      let accessToken = sessionStorage.getItem("applicationAccessToken");
      if (!applicationId || !accessToken) {
        applicationId = crypto.randomUUID();
        accessToken = crypto.randomUUID();
        sessionStorage.setItem("applicationId", applicationId);
        sessionStorage.setItem("applicationAccessToken", accessToken);
      }
      const response = await axios.post("/api/finalSubmit", {
        ...newApplyData,
        captchaToken: captchaValue,
        applicationId,
        accessToken,
        paymentChoice: choice,
      }, { timeout: 60000 });
      saved = true;
      sessionStorage.setItem("applicationSubmitted", "true");
      setSubmitted(true);
      setEmailStatus(response.data.emailStatus);
      if (response.data.emailStatus === "sent") {
        await continuePayment(choice);
      }
    } catch (err) {
      console.error("Application submission or payment failed:", err);
      setError(saved
        ? "Your application was saved, but payment could not be started. Please try again or pay later."
        : "Unable to submit your application. Please try again.");
      if (!saved) {
        recaptchaRef.current?.reset();
        setCaptchaValue(null);
      }
    } finally {
      setBusy(false);
    }
  }

  async function chooseAfterSubmission(action: PaymentChoice) {
    setBusy(true);
    setError("");
    try {
      await continuePayment(action);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to process your request.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center">
      <Card className="w-full max-w-3xl mx-auto mt-4">
        <CardHeader>
          <CardTitle>Application Fee</CardTitle>
          <CardDescription>
            {submitted && emailStatus ? "Your application has been saved. " : ""}
            The application fee is R350.00.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {loading && <p>Checking your application...</p>}
          {emailStatus && emailStatus !== "sent" && (
            <p role="alert" className="text-amber-800">
              Your application was saved, but email delivery could not be confirmed. Please contact admissions.
            </p>
          )}
          {error && <p role="alert" className="text-red-700">{error}</p>}
          {!loading && !submitted && (
            <>
              <p>Choose how you would like to pay, then submit your application.</p>
              <RadioGroup
                aria-label="Payment option"
                value={choice}
                onValueChange={(value) => {
                  if (value === "now" || value === "later") setChoice(value);
                }}
                disabled={busy}
              >
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="now" id="pay-now" />
                  <label htmlFor="pay-now">Pay now securely through Yoco</label>
                </div>
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="later" id="pay-later" />
                  <label htmlFor="pay-later">Pay later</label>
                </div>
              </RadioGroup>
              <div className="flex flex-col items-center">
                {siteKey ? (
                  <>
                    <p className="mb-2 text-sm text-gray-600">Please verify that you&#39;re not a robot</p>
                    <ReCAPTCHA ref={recaptchaRef} sitekey={siteKey} onChange={setCaptchaValue} />
                  </>
                ) : (
                  <p className="max-w-md rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-center text-sm text-amber-900">
                    CAPTCHA is not configured for this environment, so you can submit without verification while developing locally.
                  </p>
                )}
              </div>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button disabled={!dataLoaded || busy || !choice || Boolean(siteKey && !captchaValue)}>
                    {busy ? "Submitting..." : "Submit application"}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Submit your application?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Your application will be saved first.
                      {choice === "now" ? " You will then be taken to Yoco to pay." : " You have chosen to pay later."}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={() => void submitApplication()}>Submit</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
              <div><Link className="underline" href="/apply/review">Return to review</Link></div>
            </>
          )}
          {!loading && submitted && emailStatus && status !== "paid" && (
            <>
              {result === "returned" && (
                <p>Payment confirmation is pending. We will check the status automatically before returning you to the application page.</p>
              )}
              {(result === "cancelled" || result === "failed") && (
                <p>Payment was cancelled or failed. You can try again or pay later.</p>
              )}
              <p>Continue to Yoco to pay now, or continue without paying today.</p>
              <div className="flex flex-wrap gap-3">
                <Button disabled={busy || result === "returned"} onClick={() => void chooseAfterSubmission("now")}>Pay now</Button>
                <Button disabled={busy} variant="outline" onClick={() => void chooseAfterSubmission("later")}>Pay later</Button>
                {result === "returned" && (
                  <Button disabled={busy} variant="outline" onClick={() => void refreshStatus()}>Check payment status</Button>
                )}
              </div>
            </>
          )}
          {error && submitted && !emailStatus && (
            <Button variant="outline" onClick={() => void refreshStatus()}>Try again</Button>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
