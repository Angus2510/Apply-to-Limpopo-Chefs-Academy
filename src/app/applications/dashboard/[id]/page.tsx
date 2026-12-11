import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { checkAdminAccess } from "@/lib/adminAccess";
import { findAdminApplication } from "@/lib/applications";
import { SendAcceptanceLetterButton } from "@/components/send-acceptance-letter-button";

export const dynamic = "force-dynamic";

function label(key: string) {
  return key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/^./, (letter) => letter.toUpperCase());
}

function valueText(value: unknown) {
  if (value === null || value === undefined || value === "") return "Not provided";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export default async function ApplicationDetails({
  params,
  searchParams = {},
}: {
  params: { id: string };
  searchParams?: { page?: string; campus?: string };
}) {
  const access = await checkAdminAccess();
  if (access.status === "login") redirect("/applications/login");
  if (access.status === "error") {
    return (
      <main className="mx-auto max-w-2xl p-6">
        <Link href="/applications/dashboard" className="text-blue-700 underline">Back to applications</Link>
        <p role="alert" className="mt-4 rounded border border-red-300 bg-red-50 p-4 text-red-800">{access.message}</p>
      </main>
    );
  }
  if (!z.string().uuid().safeParse(params.id).success) notFound();

  const application = await findAdminApplication(params.id);
  if (!application) notFound();

  const campus = searchParams.campus === "Mokopane" || searchParams.campus === "Polokwane"
    ? searchParams.campus
    : undefined;
  const requestedPage = Number(searchParams.page);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage <= 1000000
    ? requestedPage
    : 1;
  const dashboardHref = { pathname: "/applications/dashboard", query: { page, ...(campus ? { campus } : {}) } };

  const metadata = {
    "Application ID": application.id,
    "Submitted (South Africa time)": new Date(application.created_at).toLocaleString("en-ZA", { timeZone: "Africa/Johannesburg" }),
    "Payment choice": application.payment_choice,
    "Payment status": application.payment_status,
    "Email status": application.email_status,
    "Yoco checkout ID": application.yoco_checkout_id,
    "Yoco payment ID": application.yoco_payment_id,
    "Paid at": application.paid_at,
  };

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-6">
      <div className="flex items-center justify-between">
        <Link href={dashboardHref} className="text-blue-700 underline">Back to applications</Link>
        <SendAcceptanceLetterButton
          applicationId={application.id}
          studentEmail={application.application_data.emailAddress}
          courseName={application.application_data.choiceOfCourse}
          campus={application.application_data.campusChoice}
          intakeMonth={application.application_data.intake}
          studentName={`${application.application_data.studentName || ""} ${application.application_data.studentSurname || ""}`.trim()}
        />
      </div>
      <h1 className="text-3xl font-bold">Application details</h1>
      <section className="rounded border bg-white p-5">
        <h2 className="mb-3 text-xl font-semibold">Submission and payment</h2>
        <dl className="grid gap-3 sm:grid-cols-2">
          {Object.entries(metadata).map(([key, value]) => (
            <div key={key}><dt className="font-semibold">{key}</dt><dd className="break-words">{valueText(value)}</dd></div>
          ))}
        </dl>
      </section>
      <section className="rounded border bg-white p-5">
        <h2 className="mb-3 text-xl font-semibold">Provided form data</h2>
        <dl className="grid gap-3 sm:grid-cols-2">
          {Object.entries(application.application_data).map(([key, value]) => (
            <div key={key}><dt className="font-semibold">{label(key)}</dt><dd className="whitespace-pre-wrap break-words">{valueText(value)}</dd></div>
          ))}
        </dl>
      </section>
    </main>
  );
}
