"use client";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { ApplyRoutes } from "@/types";
import { cn } from "@/lib/utils";

const steps = [
  {
    title: "Student Details",
    route: "step-one",
    link: ApplyRoutes.STUDENT_DETAILS,
  },
  {
    title: "Parent or Guardian Details",
    route: "step-two",
    link: ApplyRoutes.GUARDIAN_DETAILS,
  },
  {
    title: "Education Details",
    route: "step-three",
    link: ApplyRoutes.EDUCATION_DETAILS,
  },
  {
    title: "Study Details",
    route: "step-four",
    link: ApplyRoutes.STUDY_DETAILS,
  },

  { title: "Review", route: "review", link: ApplyRoutes.REVIEW_APPLICATION },
  { title: "Payment", route: "payment", link: ApplyRoutes.PAYMENT },
];

export default function StepNavigation() {
  const pathname = usePathname();

  return (
    <nav aria-label="Application steps" className="w-full">
      <div className="mb-4 lg:mb-6">
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#777068]">Your journey</p>
        <h2 className="mt-1 text-lg font-semibold text-[#252b23]">Application Steps</h2>
      </div>
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-1 lg:gap-1">
        {steps.map((step, i) => {
          const isCurrent = pathname.includes(step.route);
          return (
            <li key={step.link}>
              <Link
                href={step.link}
                aria-current={isCurrent ? "step" : undefined}
                className={cn(
                  "flex min-h-12 items-center gap-3 rounded-lg border-l-2 px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700",
                  isCurrent
                    ? "border-[#52783e] bg-[#edf3e9] text-[#274a27]"
                    : "border-transparent text-[#5d655b] hover:bg-[#f3f5ef] hover:text-[#274a27]"
                )}
              >
                <span
                  className={cn(
                    "w-6 shrink-0 text-xs font-bold tracking-wider",
                    isCurrent ? "text-[#52783e]" : "text-[#8b9287]"
                  )}
                >
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className={cn("leading-snug", isCurrent && "font-semibold")}>{step.title}</span>
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
