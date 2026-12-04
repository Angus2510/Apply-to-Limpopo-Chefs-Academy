// pages/apply/submit-confirmation.tsx
"use client";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useEffect } from "react";

export default function SubmitConfirmation() {
  useEffect(() => {
    sessionStorage.removeItem("applicationId");
    sessionStorage.removeItem("applicationAccessToken");
    sessionStorage.removeItem("applicationSubmitted");
  }, []);
  return (
    <main className="flex min-h-screen flex-col items-center justify-center">
      <Card className="w-full max-w-md mx-auto mt-4">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl font-bold">
            Application Submitted
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col items-center">
          <p className="text-center mb-4">
            Thank you for your application. Our team will review your submission
            shortly. Please do not resubmit until you hear back from us. A
            member of our Admissions Department will be in touch with you to
            discuss the next steps.
          </p>
          <Link href="https://limpopochefs.co.za/">
            <Button className="mt-4">Go to Website</Button>
          </Link>
        </CardContent>
      </Card>
    </main>
  );
}
