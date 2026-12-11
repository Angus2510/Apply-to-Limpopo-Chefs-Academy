"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Mail, Loader2 } from "lucide-react";

interface SendAcceptanceLetterButtonProps {
  applicationId: string;
  studentEmail?: string;
  courseName?: string;
  studentName?: string;
  campus?: string;
  intakeMonth?: string;
}

export function SendAcceptanceLetterButton({
  applicationId,
  studentEmail,
  courseName,
  studentName,
  campus,
  intakeMonth,
}: SendAcceptanceLetterButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [intakeYear, setIntakeYear] = useState("");
  const [studentNumber, setStudentNumber] = useState("");
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const handleSendLetter = async () => {
    if (!/^\d{4}$/.test(intakeYear) || Number(intakeYear) < 2000 || Number(intakeYear) > 2100) {
      setMessage({ type: "error", text: "Enter the four-digit intake year (2000-2100)." });
      return;
    }
    if (!studentNumber.trim() || /[\x00-\x1f\x7f]/.test(studentNumber)) {
      setMessage({ type: "error", text: "Enter a valid student number on one line." });
      return;
    }
    setIsLoading(true);
    setMessage(null);

    try {
      const response = await fetch("/api/send-acceptance-letter", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          applicationId,
          intakeYear: Number(intakeYear),
          studentNumber: studentNumber.trim(),
        }),
      });

      const data = await response.json();

      if (response.ok) {
        setMessage({
          type: "success",
          text: data.message || "Acceptance letter sent successfully!",
        });
        setIsOpen(false);
      } else {
        setMessage({
          type: "error",
          text: data.error || "Failed to send acceptance letter",
        });
      }
    } catch (error) {
      setMessage({
        type: "error",
        text: error instanceof Error ? error.message : "An error occurred",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <Button
        onClick={() => setIsOpen(true)}
        variant="outline"
        size="sm"
        className="gap-2"
        disabled={!studentEmail || isLoading}
        title={!studentEmail ? "Student email not available" : "Send acceptance letter"}
      >
        <Mail className="h-4 w-4" />
        {isLoading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Sending...
          </>
        ) : (
          "Send Letter"
        )}
      </Button>

      <AlertDialog open={isOpen} onOpenChange={(open) => {
        if (!isLoading) {
          setIsOpen(open);
          if (open) {
            setMessage(null);
            setIntakeYear("");
            setStudentNumber("");
          }
        }
      }}>
        <AlertDialogContent>
          <AlertDialogTitle>Send Acceptance Letter</AlertDialogTitle>
          <AlertDialogDescription className="space-y-2">
            <span className="block">
              Send the acceptance letter for <strong>{studentName || "this applicant"}</strong> to{" "}
              <strong>{studentEmail}</strong>?
            </span>
            {courseName && (
              <span className="block text-sm text-gray-600">Course: {courseName}</span>
            )}
            <span className="block text-sm text-gray-600">
              Campus: {campus || "Not provided"}; intake month: {intakeMonth || "Not provided"}
            </span>
            <span className="block text-sm text-gray-600">
              The PDF will also be copied to Admin@limpopochefs.co.za, polokwane@limpopochefs.co.za and reception@limpopochefs.co.za.
            </span>
          </AlertDialogDescription>
          <label className="grid gap-1 text-sm font-medium">
            Intake year
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={intakeYear}
              onChange={(event) => setIntakeYear(event.target.value)}
              placeholder="e.g. 2027"
              className="rounded border px-3 py-2"
              disabled={isLoading}
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Student number
            <input
              type="text"
              maxLength={80}
              value={studentNumber}
              onChange={(event) => setStudentNumber(event.target.value)}
              className="rounded border px-3 py-2"
              disabled={isLoading}
            />
          </label>
          {message?.type === "error" && (
            <p role="alert" className="rounded-md bg-red-50 p-2 text-sm text-red-800">{message.text}</p>
          )}
          <div className="flex justify-end gap-2">
            <AlertDialogCancel disabled={isLoading}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(event) => {
              event.preventDefault();
              void handleSendLetter();
            }} disabled={isLoading}>
              {isLoading ? "Sending..." : "Send"}
            </AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialog>

      {message && !isOpen && (
        <div
          role={message.type === "error" ? "alert" : "status"}
          className={`mt-2 rounded-md p-2 text-sm ${
            message.type === "success"
              ? "bg-green-50 text-green-800"
              : "bg-red-50 text-red-800"
          }`}
        >
          {message.text}
        </div>
      )}
    </>
  );
}
