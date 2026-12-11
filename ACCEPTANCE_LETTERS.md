# Acceptance letters

From the applications dashboard or an applicant's details page, choose **Send
Letter**, enter the confirmed four-digit intake year and student number, and
confirm the recipient.
The applicant receives a PDF, with copies to the admin, Polokwane and reception
addresses. A successful response means the mail server accepted the applicant's
address, not that the message was delivered. Any copies not accepted by the
server are reported.

The letter uses the applicant's saved name, ID, course, course duration, campus
and intake month, plus the year and student number entered by the admin. The
letter is signed by the admissions contact for the selected campus. Sending is blocked if
these saved details are missing or invalid. NQF levels are omitted until
verified. The cruise course
uses the 20-month duration shown on the application form. No other documents
are attached.

The PDF header uses the artwork in `public/img/letterhead-header.png`. Replace
that image if the academy's contact details or branding change.

Email uses the existing application email configuration: `SMTP_HOST`,
`SMTP_PORT`, `EMAIL_USER` and `EMAIL_PASS`. These must be configured on the
server running the application. This uses implicit TLS, as does the existing
submission mailer, but requires a valid server certificate. The dashboard's
existing email status refers to submission emails, not acceptance letters.
Acceptance-letter sends are not recorded or deduplicated.
The student number is included in the letter but is not saved to the application.

Run the focused checks with `node --test tests/acceptance-letters.test.cjs`.
