import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import nodemailer from "nodemailer";
import { readFile } from "fs/promises";
import path from "path";
import { NewApplyInitialValuesType } from "@/schemas";

// Extend jsPDF type to include lastAutoTable
declare module "jspdf" {
  interface jsPDF {
    lastAutoTable: {
      finalY: number;
    };
  }
}

export const handleFinalSubmission = async (
  data: NewApplyInitialValuesType,
): Promise<void> => {
  try {
    console.log("Generating PDF...");
    const pdfBuffer = await generatePDF(data);

    console.log("Sending emails...");
    await sendEmail(pdfBuffer, data);

    console.log("All operations completed successfully");
  } catch (error) {
    console.error("Error during final submission:", error);
    throw error;
  }
};

const generatePDF = async (
  data: NewApplyInitialValuesType,
): Promise<Buffer> => {
  try {
    const doc = new jsPDF();
    const margin = 10;

    // Helper function to draw a section with autoTable
    const drawSection = (
      title: string,
      content: Record<string, string | boolean>,
      startY: number,
    ) => {
      doc.setFontSize(16).setTextColor(40, 40, 40).text(title, margin, startY);
      const rows = Object.entries(content).map(([key, value]) => [
        key,
        typeof value === "boolean" ? (value ? "Yes" : "No") : value,
      ]);
      autoTable(doc, {
        body: rows,
        startY: startY + 10,
        margin: { left: margin, right: margin },
        theme: "grid",
        styles: { fontSize: 12, cellPadding: 4 },
        didDrawPage: (dataArg) => {
          if (
            dataArg.cursor &&
            dataArg.cursor.y > doc.internal.pageSize.height - 20
          ) {
            doc.addPage();
          }
        },
      });

      return doc.lastAutoTable.finalY || startY + 10;
    };

    // Add header
    const logo = await readFile(
      path.join(process.cwd(), "public", "img", "logo.png"),
    );
    const logoProperties = doc.getImageProperties(logo);
    const logoWidth = 75;
    const logoHeight = (logoWidth * logoProperties.height) / logoProperties.width;
    const pageWidth = doc.internal.pageSize.getWidth();
    doc.addImage(
      logo,
      "PNG",
      (pageWidth - logoWidth) / 2,
      10,
      logoWidth,
      logoHeight,
      undefined,
      "FAST",
    );
    const titleY = 10 + logoHeight + 10;
    doc
      .setFontSize(20)
      .setTextColor(40, 40, 40)
      .text("Application Form", pageWidth / 2, titleY, { align: "center" });

    // Draw sections
    let yPos = titleY + 20;
    yPos = drawSection(
      "Student Details",
      {
        Name: data.studentName || "",
        Surname: data.studentSurname || "",
        "Date of Birth": data.dateOfBirth || "",
        "ID Number": data.studentIdNumber || "",
        Email: data.emailAddress || "",
        Phone: data.phone || "",
        "Whatsapp Number": data.whatsapp || "",
        Gender: data.studentGender || "",
        Address: data.studentAddress || "",
        City: data.studentCity || "",
        Province: data.studentProvince || "",
        "Postal Code": data.studentPostalCode || "",
        "Where did you hear about us": data.referralSource || "",
        ...(data.referralSource === "Other"
          ? { "Other source": data.referralSourceDetails || "" }
          : {}),
      },
      yPos,
    );

    yPos = drawSection(
      "Guardian Details",
      {
        Email: data.guardianEmail || "",
        Phone: data.guardianPhone || "",
        Name: data.guardianName || "",
        Surname: data.guardianSurname || "",
        Relation: data.guardianRelation || "",
      },
      yPos + 10,
    );

    yPos = drawSection(
      "Study Details",
      {
        "Attending School": data.attendingSchool ? "Yes" : "No",
        "Highest Grade": data.highestGrade || "",
        "Year Passed": data.passedYear || "",
        Subjects: data.subjects || "",
      },
      yPos + 10,
    );

    yPos = drawSection(
      "Course and Campus",
      {
        "Choice of Course": data.choiceOfCourse || "",
        "Campus Choice": data.campusChoice || "",
        "Need Accommodation": data.needAccommodation ? "Yes" : "No",
        "Accommodation Option": data.accommodation || "",
      },
      yPos + 10,
    );

    const pdfBuffer = doc.output("arraybuffer");
    return Buffer.from(pdfBuffer);
  } catch (error) {
    console.error("Error generating PDF:", error);
    throw new Error("Failed to generate PDF");
  }
};

const sendEmail = async (
  pdfBuffer: Buffer,
  data: NewApplyInitialValuesType,
) => {
  try {
    const smtpHost = process.env.SMTP_HOST;
    const smtpPort = process.env.SMTP_PORT;
    const emailUser = process.env.EMAIL_USER;
    const emailPass = process.env.EMAIL_PASS;

    if (!smtpHost || !smtpPort || !emailUser || !emailPass) {
      console.warn(
        "SMTP is not configured. Skipping email delivery and keeping the submission flow alive.",
      );
      return;
    }

    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: Number(smtpPort),
      secure: true,
      auth: {
        user: emailUser,
        pass: emailPass,
      },
      tls: {
        // Add this configuration to accept self-signed certificates
        rejectUnauthorized: false,
      },
    });

    // Define campus emails
    const campusEmails = {
      Mokopane: "reception@limpopochefs.co.za",
      Polokwane: "polokwane@limpopochefs.co.za",
    };

    // Choose the campus email based on the submitted form data
    const campusEmail = campusEmails[data.campusChoice || "Mokopane"];
    console.log(`Sending email to campus: ${campusEmail}`);

    // Mail options for the campus email
    const mailOptionsCampus = {
      from: emailUser,
      to: campusEmail,
      subject: `Application Form for ${data.studentName} ${data.studentSurname}`,
      text: `Application form submitted by ${data.studentName} ${data.studentSurname}.\n\nWhere did you hear about us: ${data.referralSource || ""}${data.referralSource === "Other" ? ` - ${data.referralSourceDetails || ""}` : ""}\n\nAttached is the application PDF.`,
      attachments: [
        {
          filename: `${data.studentName} ${data.studentSurname}.pdf`,
          content: pdfBuffer,
          contentType: "application/pdf",
        },
      ],
    };

    // Send email to campus
    const infoCampus = await transporter.sendMail(mailOptionsCampus);
    console.log("Campus email sent successfully:", infoCampus.messageId);

    const mailOptionsStudent = {
      from: emailUser,
      to: data.emailAddress, // Send to the student's email address
      subject: `Your Application Submission - ${data.studentName} ${data.studentSurname}`,
      text: `Dear ${data.studentName},\n\nThank you for submitting your application to Limpopo Chefs Academy. We have successfully received your application, and our team will review it shortly.\n\nWhere did you hear about us: ${data.referralSource || ""}${data.referralSource === "Other" ? ` - ${data.referralSourceDetails || ""}` : ""}\n\nAttached is a copy of your application form for your reference.\n\nBest regards,\nLimpopo Chefs Academy\n\n---\nThis is an automated message, please do not reply to this email.`,
      attachments: [
        {
          filename: `${data.studentName} ${data.studentSurname}.pdf`,
          content: pdfBuffer,
          contentType: "application/pdf",
        },
      ],
    };

    // Send email to the student
    const infoStudent = await transporter.sendMail(mailOptionsStudent);
    console.log("Student email sent successfully:", infoStudent.messageId);
  } catch (error) {
    console.error("Error sending email:", error);
    throw new Error("Failed to send email");
  }
};
