import Link from "next/link";
import { redirect } from "next/navigation";
import { checkAdminAccess } from "@/lib/adminAccess";
import { ADMIN_PAGE_SIZE, getReferralCounts, listAdminApplications } from "@/lib/applications";
import { AdminApplicationsTable } from "@/components/admin-applications-table";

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
        <AdminApplicationsTable applications={applications.slice(0, ADMIN_PAGE_SIZE)} />
        <nav className="mt-4 flex gap-4" aria-label="Application pages">
          {page > 1 && <Link className="text-blue-700 underline" href={`/applications/dashboard?page=${page - 1}`}>Previous</Link>}
          <span>Page {page}</span>
          {applications.length > ADMIN_PAGE_SIZE && <Link className="text-blue-700 underline" href={`/applications/dashboard?page=${page + 1}`}>Next</Link>}
        </nav>
      </section>
    </main>
  );
}
