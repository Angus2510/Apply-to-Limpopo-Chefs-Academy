import PDFDocument from "pdfkit";
import path from "path";
import { z } from "zod";
import { newApplyInitialValuesSchema } from "@/schemas";

export const acceptanceLetterSchema = z.object({
  applicationId: z.string().uuid(),
  intakeYear: z.number().int().min(2000).max(2100),
  commencementDate: z.string().date().optional(),
});

export const acceptanceApplicantSchema = z.object({
  emailAddress: z.string().email(),
  studentName: z.string().trim().min(1),
  studentSurname: z.string().trim().min(1),
  studentIdNumber: z.string().trim().min(1),
  choiceOfCourse: newApplyInitialValuesSchema.shape.choiceOfCourse.unwrap(),
  campusChoice: z.enum(["Mokopane", "Polokwane"]),
  intake: z.enum(["January", "July"]),
});

export type AcceptanceApplicant = z.infer<typeof acceptanceApplicantSchema>;

export function generateAcceptanceLetter(
  applicant: AcceptanceApplicant,
  intakeYear: number,
  commencementDate?: string,
): PDFDocument {
  const course = applicant.choiceOfCourse.match(/^(.+) - (\d+ (?:Months|Years))$/i);
  if (!course) throw new Error("Course duration is not available");

  const [, programme, duration] = course;
  const intake = `${applicant.intake} ${intakeYear}`;
  const doc = new PDFDocument({
    size: "A4",
    margins: { top: 50, bottom: 50, left: 50, right: 50 },
  });

  const logoWidth = 180;
  const logoHeight = 90;
  doc.image(
    path.join(process.cwd(), "public", "img", "logo.png"),
    (doc.page.width - logoWidth) / 2,
    50,
    { fit: [logoWidth, logoHeight], align: "center" },
  );
  const headerWidth = (doc.page.width - 100 - logoWidth) / 2 - 8;
  const rightHeaderX = doc.page.width - 50 - headerWidth;
  doc.font("Helvetica").fontSize(7.5).fillColor("#666666");
  doc.text("info@limpopochefs.co.za", 50, 56, { width: headerWidth });
  doc.text("WhatsApp: 066 008 6821", 50, 74, { width: headerWidth });
  doc.text("www.limpopochefs.co.za", 50, 92, { width: headerWidth });
  doc.fillColor("#a44db4").font("Helvetica-Bold");
  doc.text("Mokopane Campus (Head Office)", rightHeaderX, 50, { width: headerWidth });
  doc.fillColor("#666666").font("Helvetica");
  doc.text("82 Rabe Street, Mokopane, 0600", rightHeaderX, 62, { width: headerWidth });
  doc.text("Tel: 015 491 1226", rightHeaderX, 73, { width: headerWidth });
  doc.fillColor("#a44db4").font("Helvetica-Bold");
  doc.text("Polokwane Campus", rightHeaderX, 91, { width: headerWidth });
  doc.fillColor("#666666").font("Helvetica");
  doc.text("22 Hans van Rensburg Street, Polokwane, 0699", rightHeaderX, 103, { width: headerWidth });
  doc.text("Tel: 015 292 0102", rightHeaderX, 124, { width: headerWidth });
  doc.fillColor("#000000");
  doc.x = 50;
  doc.y = 50 + logoHeight + 10;

  doc.fontSize(11).text(new Date().toLocaleDateString("en-ZA", {
    timeZone: "Africa/Johannesburg",
  }), { align: "right" });
  doc.moveDown(1.5);
  doc.fontSize(12).font("Helvetica-Bold").text(`RE: LETTER OF ACCEPTANCE - ${programme}`, { underline: true });
  doc.moveDown(1.5);
  doc.fontSize(11).font("Helvetica");
  doc.text(`Name & Surname: ${applicant.studentName} ${applicant.studentSurname}`);
  doc.text(`ID Number: ${applicant.studentIdNumber}`);
  doc.moveDown(1.5);
  doc.text(
    `Congratulations! We are delighted to inform you that your application has been successful, and you have been accepted into ${programme} at Limpopo Chefs Academy for the ${intake} intake.`,
  );
  doc.moveDown(1.5);
  doc.font("Helvetica-Bold").text("Your acceptance details are as follows:");
  doc.moveDown(0.5);
  const left = 50;
  const tableWidth = doc.page.width - 100;
  const labelWidth = tableWidth / 3;
  const valueWidth = tableWidth - labelWidth;
  const padding = 11;
  const rows = [
    ["Programme", programme],
    ["Campus", applicant.campusChoice],
    ["Duration", duration],
    ["Intake", intake],
    ["Commencement date", commencementDate ? commencementDate.split("-").reverse().join("/") : "To be confirmed"],
  ];
  for (const [label, value] of rows) {
    const labelHeight = doc.font("Helvetica-Bold").heightOfString(label, { width: labelWidth - padding * 2 });
    const valueHeight = doc.font("Helvetica").heightOfString(value, { width: valueWidth - padding * 2 });
    const rowHeight = Math.max(labelHeight, valueHeight) + padding * 2;
    if (doc.y + rowHeight > doc.page.height - 50) doc.addPage();
    const top = doc.y;
    doc.save().lineWidth(0.5).strokeColor("#c6ceca").fillColor("#e7efeb")
      .rect(left, top, labelWidth, rowHeight).fillAndStroke()
      .rect(left + labelWidth, top, valueWidth, rowHeight).stroke().restore();
    doc.font("Helvetica-Bold").text(label, left + padding, top + padding, { width: labelWidth - padding * 2 });
    doc.font("Helvetica").text(value, left + labelWidth + padding, top + padding, { width: valueWidth - padding * 2 });
    doc.y = top + rowHeight;
  }
  doc.x = left;
  doc.moveDown(1.5);
  doc.text(
    "We look forward to welcoming you and wish you every success in your culinary journey. Should you have any questions, please contact the Admissions Department.",
  );
  doc.moveDown(3.5);
  doc.text("Yours sincerely,");
  doc.moveDown(3.5);
  doc.text("Thandi Wendy Lekalakala");
  doc.text("Student Support Officer");

  return doc;
}
