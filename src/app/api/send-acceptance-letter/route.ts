import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { checkAdminAccess } from "@/lib/adminAccess";
import { findAdminApplication } from "@/lib/applications";
import {
  acceptanceApplicantSchema,
  acceptanceLetterSchema,
  generateAcceptanceLetter,
} from "@/lib/acceptance-letters";

const copyRecipients = [
  "Admin@limpopochefs.co.za",
  "polokwane@limpopochefs.co.za",
  "reception@limpopochefs.co.za",
];

export async function POST(request: NextRequest) {
  const access = await checkAdminAccess();
  if (access.status === "login") {
    return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  }
  if (access.status === "error") {
    return NextResponse.json({ error: access.message }, { status: 503 });
  }

  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return NextResponse.json({ error: "Expected a JSON request." }, { status: 415 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const requestData = acceptanceLetterSchema.safeParse(body);
  if (!requestData.success) {
    const invalidReference = requestData.error.issues.some((issue) => issue.path[0] === "applicationId");
    const invalidYear = requestData.error.issues.some((issue) => issue.path[0] === "intakeYear");
    const error = invalidReference
      ? "Invalid application reference. Refresh the dashboard and try again."
      : invalidYear
        ? "Enter a four-digit intake year between 2000 and 2100."
        : "Enter a valid student number (up to 80 characters, on one line).";
    return NextResponse.json({ error }, { status: 400 });
  }

  try {
    const application = await findAdminApplication(requestData.data.applicationId);
    if (!application) {
      return NextResponse.json({ error: "Application not found." }, { status: 404 });
    }

    const applicant = acceptanceApplicantSchema.safeParse(application.application_data);
    if (!applicant.success) {
      const labels = {
        emailAddress: "email address",
        studentName: "first name",
        studentSurname: "surname",
        studentIdNumber: "ID number",
        choiceOfCourse: "course",
        campusChoice: "campus",
        intake: "intake month",
      };
      const invalidFields = Object.entries(labels)
        .filter(([key]) => applicant.error.issues.some((issue) => issue.path[0] === key))
        .map(([, label]) => label);
      const error = invalidFields.length
        ? `Cannot send: missing or invalid ${invalidFields.join(", ")}. Check the application details.`
        : "Cannot send: the saved application details are invalid.";
      return NextResponse.json(
        { error },
        { status: 400 },
      );
    }

    const host = process.env.SMTP_HOST;
    const port = Number(process.env.SMTP_PORT);
    const user = process.env.EMAIL_USER;
    const pass = process.env.EMAIL_PASS;
    if (!host || !Number.isInteger(port) || port < 1 || port > 65535 || !user || !pass) {
      return NextResponse.json({ error: "The existing email service is not configured on this server." }, { status: 503 });
    }

    const doc = generateAcceptanceLetter(applicant.data, requestData.data.intakeYear, requestData.data.studentNumber);
    const pdf = await new Promise<Buffer>((resolve, reject) => {
      const chunks: Buffer[] = [];
      doc.on("data", (chunk: Buffer) => chunks.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);
      doc.end();
    });

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: true,
      auth: { user, pass },
    });
    const result: { accepted: string[] } = await transporter.sendMail({
      from: user,
      to: applicant.data.emailAddress,
      cc: copyRecipients,
      subject: `Acceptance Letter - ${applicant.data.choiceOfCourse}`,
      text: `Dear ${applicant.data.studentName},\n\nPlease find attached your acceptance letter for ${applicant.data.choiceOfCourse}.\n\nIf you have any questions, please contact the Admissions Department.\n\nBest regards,\nLimpopo Chefs Academy`,
      attachments: [{
        filename: "Acceptance_Letter.pdf",
        content: pdf,
        contentType: "application/pdf",
      }],
    });
    if (!result.accepted.some((address) => address.toLowerCase() === applicant.data.emailAddress.toLowerCase())) {
      console.error("Acceptance letter recipient was not accepted by the email server.");
      return NextResponse.json({ error: "The email server did not accept the applicant's address. Copies may have been sent." }, { status: 502 });
    }

    const acceptedAddresses = new Set(result.accepted.map((address) => address.toLowerCase()));
    const rejectedCopies = copyRecipients.filter((address) => !acceptedAddresses.has(address.toLowerCase()));
    return NextResponse.json({
      message: `Email server accepted the letter for ${applicant.data.emailAddress}.${rejectedCopies.length ? ` Copies not accepted: ${rejectedCopies.join(", ")}.` : ""}`,
    });
  } catch (error) {
    console.error("Error sending acceptance letter:", error);
    return NextResponse.json(
      { error: "Could not send the acceptance letter. Check the server logs and email configuration." },
      { status: 500 },
    );
  }
}
