"use client";

import Link from "next/link";
import type { AdminApplication, Campus } from "@/lib/applications";
import { SendAcceptanceLetterButton } from "@/components/send-acceptance-letter-button";

interface AdminApplicationsTableProps {
  applications: AdminApplication[];
  campus?: Campus;
  page: number;
}

export function AdminApplicationsTable({ applications, campus, page }: AdminApplicationsTableProps) {
  return (
    <div className="mt-3 overflow-x-auto rounded border bg-white">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b">
            <th className="p-3">Applicant</th>
            <th className="p-3">Submitted</th>
            <th className="p-3">Campus</th>
            <th className="p-3">Referral source</th>
            <th className="p-3">Payment</th>
            <th className="p-3">Email</th>
            <th className="p-3">Action</th>
          </tr>
        </thead>
        <tbody>
          {applications.map((application) => (
            <tr key={application.id} className="border-b">
              <td className="p-3">
                <Link
                  className="text-blue-700 underline"
                  href={{ pathname: `/applications/dashboard/${application.id}`, query: { page, ...(campus ? { campus } : {}) } }}
                >
                  {[application.application_data.studentName, application.application_data.studentSurname]
                    .filter(Boolean)
                    .join(" ") || application.id}
                </Link>
              </td>
              <td className="p-3">
                {new Date(application.created_at).toLocaleString("en-ZA", {
                  timeZone: "Africa/Johannesburg",
                })}
              </td>
              <td className="p-3">{application.application_data.campusChoice || "Not provided"}</td>
              <td className="p-3">{application.application_data.referralSource || "Not provided"}</td>
              <td className="p-3">{application.payment_status}</td>
              <td className="p-3">{application.email_status}</td>
              <td className="p-3">
                <SendAcceptanceLetterButton
                  applicationId={application.id}
                  studentEmail={application.application_data.emailAddress}
                  courseName={application.application_data.choiceOfCourse}
                  campus={application.application_data.campusChoice}
                  intakeMonth={application.application_data.intake}
                  studentName={`${application.application_data.studentName || ""} ${application.application_data.studentSurname || ""}`.trim()}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {applications.length === 0 && <p className="p-3">No applications on this page.</p>}
    </div>
  );
}
