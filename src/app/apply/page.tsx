'use client';
import Link from 'next/link';
import Head from 'next/head';
import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export default function ApplyCard() {
  const [paymentMessage, setPaymentMessage] = useState<'confirmed' | 'email-unconfirmed' | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('payment') === 'success') {
      setPaymentMessage(params.get('email') === 'sent' ? 'confirmed' : 'email-unconfirmed');
    }
  }, []);

  return (
    <>
      <Head>
        <title>Apply to Limpopo Chefs Academy</title>
        <meta name="description" content="Join us and start your culinary journey today!" />
        <meta property="og:title" content="Apply to Limpopo Chefs Academy" />
        <meta property="og:description" content="Join us and start your culinary journey today!" />
        <meta property="og:image" content="/img/Banner.png" /> {/* Path to the banner image */}
        <meta property="og:url" content="https://limpopochefs-apply.vercel.app/apply" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="Apply to Limpopo Chefs Academy" />
        <meta name="twitter:description" content="Join us and start your culinary journey today!" />
        <meta name="twitter:image" content="/img/Banner.png" /> {/* Path to the banner image */}
      </Head>
      <main className="flex min-h-screen flex-col items-center">
        <Card className="w-full max-w-3xl mx-auto mt-4">
          <CardHeader className="px-6 pt-8 text-center sm:px-10 sm:pt-10">
            {paymentMessage && (
              <div role="status" className="mb-4 rounded-lg border border-[#cbdcc5] bg-[#edf3e9] p-4 text-sm leading-relaxed text-[#274a27]">
                <p>Your payment has been confirmed. Thank you for your application.</p>
                <p>Please do not resubmit until you hear back from admissions.</p>
                {paymentMessage === 'email-unconfirmed' && (
                  <p className="mt-2 text-amber-900">Email delivery could not be confirmed. Please contact admissions.</p>
                )}
              </div>
            )}
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#66845a]">Your future in food</p>
            <CardTitle className="pt-2 text-2xl font-semibold leading-tight text-[#253728] sm:text-3xl">Apply to Limpopo Chefs Academy</CardTitle>
            <p className="pt-2 text-sm leading-relaxed text-gray-500">Join us and start your culinary journey today!</p>
          </CardHeader>
          <CardContent className="flex justify-center pb-10">
            <Link href="/apply/step-one">
              <Button className="mt-4 bg-[#315c35] px-8 hover:bg-[#244b29]">Apply</Button>
            </Link>
          </CardContent>
        </Card>
      </main>
    </>
  );
}
