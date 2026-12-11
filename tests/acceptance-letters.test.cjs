const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const { PDFDocument, PDFName } = require("pdf-lib");

function load(relativePath, mocks = {}) {
  const filename = path.resolve(relativePath);
  const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText;
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  const originalRequire = loaded.require.bind(loaded);
  loaded.require = (name) => Object.hasOwn(mocks, name) ? mocks[name] : originalRequire(name);
  loaded._compile(source, filename);
  return loaded.exports;
}

const schemas = load(String.raw`src\schemas.ts`);
const applicant = {
  emailAddress: "student@example.com", studentName: "Test", studentSurname: "Applicant",
  studentIdNumber: "123", campusChoice: "Polokwane", intake: "January",
  choiceOfCourse: "International Cruise Ship Culinary Program Diploma: Food Preparation & Culinary Arts - 20 Months",
};

test("letters use the selected course, campus, intake and explicit year without invented claims", () => {
  const lines = [];
  const images = [];
  const cells = [];
  class FakeDocument {
    page = { width: 595.28, height: 841.89 };
    image(...args) { images.push(args); return this; }
    fontSize() { return this; }
    font() { return this; }
    moveDown() { return this; }
    text(value, x, y, options) { lines.push({ value, x, y, options }); return this; }
    heightOfString(value, options) { return Math.ceil(value.length * 5 / options.width) * 12; }
    save() { return this; }
    restore() { return this; }
    lineWidth() { return this; }
    strokeColor() { return this; }
    fillColor() { return this; }
    rect(...args) { cells.push(args); return this; }
    fillAndStroke() { return this; }
    stroke() { return this; }
    addPage() { this.y = 50; return this; }
  }
  const letters = load(String.raw`src\lib\acceptance-letters.ts`, {
    "@/schemas": schemas, pdfkit: FakeDocument,
  });
  for (const choiceOfCourse of schemas.newApplyInitialValuesSchema.shape.choiceOfCourse.unwrap().options) {
    lines.length = 0;
    images.length = 0;
    cells.length = 0;
    const data = letters.acceptanceApplicantSchema.parse({ ...applicant, choiceOfCourse });
    letters.generateAcceptanceLetter(data, 2027);
    assert.equal(images.length, 1);
    assert.equal(images[0][0], path.join(process.cwd(), "public", "img", "logo.png"));
    assert.equal(images[0][1] + images[0][3].fit[0] / 2, 595.28 / 2);
    const text = lines.map((line) => line.value).join("\n");
    const [programme, duration] = choiceOfCourse.split(" - ");
    assert.ok(text.includes(programme));
    assert.ok(text.includes(duration));
    assert.ok(text.includes("Polokwane"));
    assert.ok(text.includes("January 2027"));
    assert.ok(text.includes("To be confirmed"));
    assert.doesNotMatch(text, /NQF|enclosed|deadline|reception@gmail/);
    const email = lines.find((line) => line.value === "info@limpopochefs.co.za");
    const mokopane = lines.find((line) => line.value === "Mokopane Campus (Head Office)");
    const polokwane = lines.find((line) => line.value === "22 Hans van Rensburg Street, Polokwane, 0699");
    assert.ok(email.x < images[0][1]);
    assert.ok(mokopane.x >= images[0][1] + images[0][3].fit[0]);
    assert.ok(polokwane.x === mokopane.x);
    assert.ok(text.includes("WhatsApp: 066 008 6821"));
    assert.ok(text.includes("www.limpopochefs.co.za"));
    assert.ok(text.includes("82 Rabe Street, Mokopane, 0600"));
    assert.ok(text.includes("Tel: 015 491 1226"));
    assert.ok(text.includes("Tel: 015 292 0102"));
    assert.equal(cells.length, 10);
    const programmeLabel = lines.find((line) => line.value === "Programme");
    const programmeValue = lines.find((line) => line.value === programme);
    assert.equal(programmeLabel.y, programmeValue.y);
    assert.ok(programmeLabel.x < programmeValue.x);
  }
  lines.length = 0;
  letters.generateAcceptanceLetter(letters.acceptanceApplicantSchema.parse(applicant), 2027, "2027-01-15");
  assert.ok(lines.some((line) => line.value === "15/01/2027"));
  assert.ok(!lines.some((line) => line.value === "To be confirmed"));
});

test("generates a real PDF with the selected course", async () => {
  const letters = load(String.raw`src\lib\acceptance-letters.ts`, { "@/schemas": schemas });
  const doc = letters.generateAcceptanceLetter(letters.acceptanceApplicantSchema.parse(applicant), 2027);
  assert.ok(doc.y > 680 && doc.y < doc.page.height - 50);
  const chunks = [];
  doc.on("data", (chunk) => chunks.push(chunk));
  const done = new Promise((resolve, reject) => {
    doc.on("end", resolve);
    doc.on("error", reject);
  });
  doc.end();
  await done;
  const pdf = Buffer.concat(chunks);
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  const parsed = await PDFDocument.load(pdf);
  assert.equal(parsed.getPageCount(), 1);
  assert.ok(parsed.getPage(0).node.Resources().has(PDFName.of("XObject")));
});

test("sending requires a valid year and applicant, and reports rejected student recipients", async () => {
  const letters = load(String.raw`src\lib\acceptance-letters.ts`, { "@/schemas": schemas });
  let application = { application_data: applicant };
  let accepted = ["student@example.com"];
  let sent = 0;
  let mail;
  let generatedDate;
  const route = load(String.raw`src\app\api\send-acceptance-letter\route.ts`, {
    "@/lib/acceptance-letters": {
      ...letters,
      generateAcceptanceLetter: (data, year, date) => {
        generatedDate = date;
        return letters.generateAcceptanceLetter(data, year, date);
      },
    },
    "@/lib/adminAccess": { checkAdminAccess: async () => ({ status: "ok" }) },
    "@/lib/applications": { findAdminApplication: async () => application },
    nodemailer: { createTransport: () => ({ sendMail: async (value) => { sent++; mail = value; return { accepted }; } }) },
  });
  const names = ["SMTP_HOST", "SMTP_PORT", "EMAIL_USER", "EMAIL_PASS"];
  const old = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  Object.assign(process.env, { SMTP_HOST: "smtp.example.com", SMTP_PORT: "465", EMAIL_USER: "sender@example.com", EMAIL_PASS: "test" });
  const send = (payload) => route.POST(new Request("http://localhost/api/send-acceptance-letter", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload),
  }));
  const id = "346b1493-1a34-4861-bb34-8d77800fe40b";
  try {
    const invalidYear = await send({ applicationId: id });
    assert.equal(invalidYear.status, 400);
    assert.match((await invalidYear.json()).error, /intake year/);
    const invalidDate = await send({ applicationId: id, intakeYear: 2027, commencementDate: "2027-02-29" });
    assert.equal(invalidDate.status, 400);
    assert.match((await invalidDate.json()).error, /commencement date/);
    assert.equal(sent, 0);
    const response = await send({ applicationId: id, intakeYear: 2027, commencementDate: "2027-01-15" });
    assert.equal(response.status, 200);
    assert.equal(generatedDate, "2027-01-15");
    assert.match((await response.json()).message, /admin copy was not accepted/);
    assert.equal(sent, 1);
    assert.equal(mail.to, applicant.emailAddress);
    assert.equal(mail.attachments[0].content.subarray(0, 5).toString(), "%PDF-");
    application = { application_data: { ...applicant, campusChoice: undefined, intake: "February" } };
    const invalidApplicant = await send({ applicationId: id, intakeYear: 2027 });
    assert.equal(invalidApplicant.status, 400);
    assert.equal((await invalidApplicant.json()).error, "Cannot send: missing or invalid campus, intake month. Check the application details.");
    assert.equal(sent, 1);
    application = { application_data: applicant };
    accepted = ["admin@example.com"];
    assert.equal((await send({ applicationId: id, intakeYear: 2027 })).status, 502);
  } finally {
    for (const name of names) {
      if (old[name] === undefined) delete process.env[name]; else process.env[name] = old[name];
    }
  }
});
