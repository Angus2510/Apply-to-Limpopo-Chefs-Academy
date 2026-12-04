"use client";
import React, { useEffect } from "react";
import { useAddApplyContext } from "@/contexts/applyContext";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { getInvalidApplicationStep } from "@/schemas";

export default function SummaryPage() {
  const { newApplyData, dataLoaded } = useAddApplyContext();
  const router = useRouter();

  useEffect(() => {
    if (sessionStorage.getItem("applicationSubmitted") === "true") {
      router.replace("/apply/payment");
    }
  }, [router]);

  const handleContinue = () => {
    const missingStep = getInvalidApplicationStep(newApplyData);
    if (missingStep) {
      router.push(`/apply/${missingStep}`);
    } else {
      router.push("/apply/payment");
    }
  };

  const handleEdit = (step: string) => {
    router.push(`/apply/${step}`);
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-between">
      <Card className="w-full max-w-3xl mx-auto mt-4">
        <CardContent className="p-6 md:p-8">
          <h2 className="text-2xl font-bold mb-4">Summary</h2>
          <div className="grid gap-4">
            <div>
              <h3 className="font-semibold">Student Details</h3>
              <p>Name: {newApplyData?.studentName || ""}</p>
              <p>Surname: {newApplyData?.studentSurname || ""}</p>
              <p>Date of Birth: {newApplyData?.dateOfBirth || ""}</p>
              <p>ID Number: {newApplyData?.studentIdNumber || ""}</p>
              <p>Email: {newApplyData?.emailAddress || ""}</p>
              <p>Phone: {newApplyData?.phone || ""}</p>
              <p>WhatsApp Number: {newApplyData?.whatsapp || ""}</p>
              <p>Gender: {newApplyData?.studentGender || ""}</p>
              <p>Residential Address: {newApplyData?.studentAddress || ""}</p>
              <p>City: {newApplyData?.studentCity || ""}</p>
              <p>Province: {newApplyData?.studentProvince || ""}</p>
              <p>Postal Code: {newApplyData?.studentPostalCode || ""}</p>
              <p>
                Where did you hear about us?:{" "}
                {newApplyData?.referralSource || ""}
              </p>
              {newApplyData?.referralSource === "Other" && (
                <p>
                  Other source: {newApplyData?.referralSourceDetails || ""}
                </p>
              )}
              <Button onClick={() => handleEdit("step-one")}>Edit</Button>
            </div>
            <div>
              <h3 className="font-semibold">Guardian Details</h3>
              <p>Email: {newApplyData?.guardianEmail || ""}</p>
              <p>Phone: {newApplyData?.guardianPhone || ""}</p>
              <p>Name: {newApplyData?.guardianName || ""}</p>
              <p>Surname: {newApplyData?.guardianSurname || ""}</p>
              <p>Relation: {newApplyData?.guardianRelation || ""}</p>
              <Button onClick={() => handleEdit("step-two")}>Edit</Button>
            </div>
            <div>
              <h3 className="font-semibold">Study Details</h3>
              <p>
                Attending School: {newApplyData?.attendingSchool ? "Yes" : "No"}
              </p>
              <p>Highest Grade: {newApplyData?.highestGrade || ""}</p>
              <p>Year Passed: {newApplyData?.passedYear || ""}</p>
              <p>Subjects: {newApplyData?.subjects || ""}</p>
              <Button onClick={() => handleEdit("step-three")}>Edit</Button>
            </div>

            <div>
              <h3 className="font-semibold">Course and Campus</h3>
              <p>Choice of Course: {newApplyData?.choiceOfCourse || ""}</p>
              <p>Campus Choice: {newApplyData?.campusChoice || ""}</p>

              <p>
                Need Accommodation:{" "}
                {newApplyData?.needAccommodation ? "Yes" : "No"}
              </p>
              {newApplyData?.needAccommodation && (
                <div>
                  <p>
                    Accommodation Option:{" "}
                    {newApplyData?.needAccommodation
                      ? newApplyData?.accommodation
                      : "Not selected"}
                  </p>
                </div>
              )}
              <Button onClick={() => handleEdit("step-four")}>Edit</Button>
            </div>
          </div>

          <div className="mt-6">
            <Button disabled={!dataLoaded} onClick={handleContinue}>
              Continue to payment
            </Button>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
