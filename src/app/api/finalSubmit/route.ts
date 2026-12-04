// app/api/finalSubmit/route.ts
import { NextRequest, NextResponse } from "next/server";
import { handleFinalSubmission } from "@/utils/formSubmission";
import axios from "axios";
import { z } from "zod";
import {
  newApplyInitialValuesSchema,
  stepOneSchema,
  guardianFormSchema,
  educationFormSchema,
  studyDetailsSchema,
} from "@/schemas";
import { createApplication, findApplication, updateApplication } from "@/lib/applications";

export async function POST(req: NextRequest) {
  try {
    const data = await req.json();
    const captchaSecret = process.env.RECAPTCHA_SECRET_KEY;

    // Extract the captcha token from the request
    const { captchaToken, applicationId, accessToken, paymentChoice, ...formData } = data;
    const parsedChoice = z.enum(["now", "later"]).safeParse(paymentChoice);
    if (!z.string().uuid().safeParse(applicationId).success ||
        !z.string().uuid().safeParse(accessToken).success ||
        !parsedChoice.success) {
      return NextResponse.json({ message: "Invalid application reference" }, { status: 400 });
    }

    const parsed = newApplyInitialValuesSchema.safeParse(formData);
    if (!parsed.success || ![stepOneSchema, guardianFormSchema, educationFormSchema, studyDetailsSchema]
      .every((schema) => schema.safeParse(formData).success)) {
      return NextResponse.json({ message: "Invalid application details" }, { status: 400 });
    }

    if (captchaSecret && !captchaToken) {
      return NextResponse.json(
        { message: "CAPTCHA verification required" },
        { status: 400 },
      );
    }

    // Verify the captcha token with Google's reCAPTCHA API
    if (captchaSecret) {
      const captchaVerification = await axios.post(
      "https://www.google.com/recaptcha/api/siteverify",
      null,
      {
        params: {
          secret: captchaSecret,
          response: captchaToken,
        },
      },
    );

    // If verification failed, return an error
      if (!captchaVerification.data.success) {
        return NextResponse.json(
          { message: "CAPTCHA verification failed" },
          { status: 400 },
        );
      }
    }

    const created = await createApplication(applicationId, accessToken, parsed.data, parsedChoice.data);
    const application = created ?? await findApplication(applicationId, accessToken);
    if (!application) {
      return NextResponse.json({ message: "Invalid application reference" }, { status: 409 });
    }

    let emailStatus = application.email_status;
    if (created) {
      try {
        await handleFinalSubmission(parsed.data);
        emailStatus = "sent";
      } catch (error) {
        console.error("Application saved but email delivery failed:", error);
        emailStatus = "failed";
      }
      const updated = await updateApplication({ id: `eq.${applicationId}` }, { email_status: emailStatus });
      if (!updated.length) throw new Error("Application disappeared while recording email status");
    }
    return NextResponse.json({ message: "Final submission successful", emailStatus });
  } catch (error) {
    console.error("Error during final submission:", error);
    return NextResponse.json(
      { message: "Error during final submission" },
      { status: 500 },
    );
  }
}
