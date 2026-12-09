import React from 'react';
import PageHeader from '@/components/PageHeader';
import StepNavigation from '@/components/StepNavigation';
import { AddApplyContextProvider } from '@/contexts/applyContext';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

function AdminLink({ className }: { className?: string }) {
  return (
    <Link
      href="/applications/dashboard"
      className={cn(buttonVariants({ variant: "outline", size: "sm" }), className)}
    >
      Admin
    </Link>
  );
}

export default function ApplyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AddApplyContextProvider>
      <div className="min-h-screen bg-[#f6f5f0]">
        <aside className="fixed inset-y-0 left-0 hidden w-72 flex-col overflow-y-auto border-r border-[#e6e9e1] bg-white px-6 py-9 lg:flex">
          <AdminLink className="mb-8 self-start" />
          <StepNavigation />
          <div className="application-sidebar-image mt-10 min-h-56 rounded-xl" aria-hidden="true" />
          <p className="mt-4 text-xs leading-relaxed text-[#737b70]">
            A place to learn, create and grow.
          </p>
        </aside>
        <div className="lg:ml-72">
          <div className="relative border-b border-[#e8ebe4] bg-white">
            <AdminLink className="absolute left-4 top-1/2 -translate-y-1/2 lg:hidden" />
            <PageHeader />
          </div>
          <div className="mx-auto w-full max-w-5xl px-4 pb-12 pt-5 sm:px-8 lg:px-10 lg:pt-8">
            <div className="application-hero flex min-h-44 items-end overflow-hidden rounded-2xl px-6 py-7 sm:min-h-52 sm:px-9 sm:py-9">
              <div className="relative max-w-lg text-white">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#dfebd7]">Limpopo Chefs Academy</p>
                <p className="mt-2 font-serif text-3xl leading-tight sm:text-4xl">Your culinary journey starts here.</p>
              </div>
            </div>
            <div className="mt-5 rounded-xl border border-[#e6e9e1] bg-white p-5 shadow-sm lg:hidden">
              <StepNavigation />
            </div>
            <div className="application-content mx-auto mt-5 w-full max-w-3xl">{children}</div>
          </div>
        </div>
      </div>
    </AddApplyContextProvider>
  );
}