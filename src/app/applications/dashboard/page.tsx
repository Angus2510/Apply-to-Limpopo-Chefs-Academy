import Link from "next/link";
import { redirect } from "next/navigation";
import { checkAdminAccess } from "@/lib/adminAccess";
import { ADMIN_PAGE_SIZE, getReferralCounts, listAdminApplications } from "@/lib/applications";

export const dynamic = "force-dynamic";

function AdminMessage({ message }: { message: string }) {
  return (
    <main className="mx-auto max-w-2xl p-6">
      <Link href="/apply" className="mb-4 inline-flex rounded-md border bg-white px-4 py-2 text-sm font-medium hover:bg-gray-50">
        Back to application site
      </Link>
      <p role="alert" className="rounded border border-red-300 bg-red-50 p-4 text-red-800">{message}</p>
    </main>
  );
}

export default async function Dashboard({
  searchParams,
}: {
  searchParams: { page?: string };
}) {
  const access = await checkAdminAccess();
  if (access.status === "login") redirect("/applications/login");
  if (access.status === "error") return <AdminMessage message={access.message} />;

  const requestedPage = Number(searchParams.page);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage <= 1000000
    ? requestedPage
    : 1;
  let applications, referrals;
  try {
    [applications, referrals] = await Promise.all([
      listAdminApplications(page),
      getReferralCounts(),
    ]);
  } catch (error) {
    console.error("Admin dashboard failed to load:", error);
    return <AdminMessage message="Unable to load applications from the database. Check the Supabase settings and that both migrations have been run, then redeploy." />;
  }
  const total = referrals.reduce((sum, item) => sum + Number(item.application_count), 0);

  return (
    <main className="mx-auto max-w-6xl space-y-8 p-6">
      <header>
        <Link href="/apply" className="mb-4 inline-flex rounded-md border bg-white px-4 py-2 text-sm font-medium hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700">
          Back to application site
        </Link>
        <h1 className="text-3xl font-bold">Applications dashboard</h1>
        <p className="text-gray-600">Submitted applications: {total}</p>
      </header>
      <section>
        <h2 className="text-xl font-semibold">How applicants heard about us</h2>
        <p className="text-sm text-gray-600">Counts are for submitted applications, not website visitors.</p>
        {referrals.length === 0 ? <p className="mt-2">No submitted applications yet.</p> : (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {referrals.map((item) => (
              <li key={item.source} className="rounded border bg-white p-3">
                <span>{item.source}</span>: <strong>{item.application_count}</strong>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h2 className="text-xl font-semibold">Applications</h2>
        <div className="mt-3 overflow-x-auto rounded border bg-white">
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b">
              <th className="p-3">Applicant</th><th className="p-3">Submitted</th>
              <th className="p-3">Referral source</th><th className="p-3">Payment</th><th className="p-3">Email</th>
            </tr></thead>
            <tbody>
              {applications.slice(0, ADMIN_PAGE_SIZE).map((application) => (
                <tr key={application.id} className="border-b">
                  <td className="p-3">
                    <Link className="text-blue-700 underline" href={`/applications/dashboard/${application.id}`}>
                      {[application.application_data.studentName, application.application_data.studentSurname].filter(Boolean).join(" ") || application.id}
                    </Link>
                  </td>
                  <td className="p-3">{new Date(application.created_at).toLocaleString("en-ZA", { timeZone: "Africa/Johannesburg" })}</td>
                  <td className="p-3">{application.application_data.referralSource || "Not provided"}</td>
                  <td className="p-3">{application.payment_status}</td>
                  <td className="p-3">{application.email_status}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {applications.length === 0 && <p className="p-3">No applications on this page.</p>}
        </div>
        <nav className="mt-4 flex gap-4" aria-label="Application pages">
          {page > 1 && <Link className="text-blue-700 underline" href={`/applications/dashboard?page=${page - 1}`}>Previous</Link>}
          <span>Page {page}</span>
          {applications.length > ADMIN_PAGE_SIZE && <Link className="text-blue-700 underline" href={`/applications/dashboard?page=${page + 1}`}>Next</Link>}
        </nav>
      </section>
    </main>
  );
}
