This is a [Next.js](https://nextjs.org/) project bootstrapped with [`create-next-app`](https://github.com/vercel/next.js/tree/canary/packages/create-next-app).

## Application storage and payments

After reviewing, applicants choose whether to pay the R350 application fee
through Yoco or pay later and submit from the payment page. Applications and
the chosen option are saved in Supabase before any Yoco redirect. The existing application emails
are sent after saving. If email delivery fails, the application remains saved,
its `email_status` is marked `failed`, and the applicant is advised to contact
admissions. Monitor failed or pending email statuses in Supabase.

1. Create a Supabase project and run
   [`supabase/migrations/20261201000000_applications.sql`](supabase/migrations/20261201000000_applications.sql)
   in its SQL editor. Row-level security is enabled with no public access
   policies; application records contain sensitive personal information.
2. Set the following server-side environment variables in `.env.local` and in
   the deployment environment. Never expose the service role or Yoco secrets
   through `NEXT_PUBLIC_` variables or commit them to the repository.

   ```text
   SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   SUPABASE_SECRET_KEY=YOUR_SUPABASE_SECRET_KEY
   APP_URL=https://YOUR_VERIFIED_DOMAIN
   YOCO_SECRET_KEY=YOUR_YOCO_SECRET_KEY
   YOCO_WEBHOOK_SECRET=YOUR_YOCO_WEBHOOK_SECRET
   ```

   Find the server-side secret key in Supabase under **Settings > API Keys**.
   The older `SUPABASE_SERVICE_ROLE_KEY` is also supported for existing setups.

3. Configure `SMTP_HOST`, `SMTP_PORT`, `EMAIL_USER` and `EMAIL_PASS` for
   application email delivery. Configure the existing reCAPTCHA variables as
   appropriate for the deployment.
4. Register `https://YOUR_VERIFIED_DOMAIN/api/yoco/webhook` using the
   [Yoco Checkout API webhook registration](https://developer.yoco.com/guides/online-payments/webhooks/listen-for-events).
   Save the returned webhook secret as `YOCO_WEBHOOK_SECRET` and enable
   `payment.succeeded` events. Use Yoco test keys and a publicly accessible HTTPS
   webhook for testing; live keys require a verified domain.

The browser returning from Yoco does not confirm payment. Only a verified Yoco
webhook marks an application `paid`; applicants can check the status on the
payment page. After returning from a successful checkout, the payment page
checks for confirmation automatically and returns the applicant to the main
application page once payment is confirmed. A cancelled or failed checkout can be retried using the same
checkout, or the applicant can choose to pay later. Check Yoco and Supabase if
confirmation remains pending, and reconcile refunds manually.

Run the focused payment tests with `node --test tests/payment.test.cjs`.

## Applications dashboard

The database stores each submitted application's validated form fields in
`applications.application_data`, along with its submission time, payment
choice and status, Yoco payment references, and email delivery status. An
access-token hash is also stored for the applicant's payment flow. The form
progress is stored only in the applicant's browser until final submission;
abandoned drafts are not saved to Supabase. Uploaded files are not part of
the current application form.

Visit `/applications/login` to access the
dashboard and individual submitted applications. Configure `LOGIN_EMAIL`,
`LOGIN_PASSWORD`, `NEXTAUTH_SECRET`, and `NEXTAUTH_URL` as server-side
environment variables; `NEXTAUTH_URL` must be the deployed site's HTTPS URL.
Use a unique, strong password and a strong random NextAuth secret. The existing
login is a single shared account, not individual accounts or an audit trail;
restrict access to trusted staff and protect the login against brute-force
attacks at the deployment layer before exposing it publicly.

The dashboard counts submitted applications by their recorded referral source;
it does not track visitors or incomplete applications. Older submissions without
a source appear as "Not provided". Data that was not captured in an earlier
submission cannot be recovered by this dashboard.
The campus filter applies to both the applications list and referral counts,
across all pages. "All campuses" includes older submissions without a campus;
those applications are not included when a specific campus is selected.
Referral counts read the saved applications directly; campus filtering does not
require an additional database function.

Run the focused dashboard and submission tests with
`node --test tests/admin.test.cjs tests/payment.test.cjs`.

The optional server-side PostgreSQL helper in `src/lib/db.ts` uses
`DATABASE_URL`. Set it in `.env.local` as a PostgreSQL connection URI using
your Supabase connection parameters and database password; never commit the
URI or share the password in chat. The application submission flow currently
uses the Supabase API settings above, not this helper.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/basic-features/font-optimization) to automatically optimize and load Inter, a custom Google Font.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js/) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/deployment) for more details.
