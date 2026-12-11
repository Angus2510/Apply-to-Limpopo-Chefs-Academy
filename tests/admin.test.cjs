const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const { renderToStaticMarkup } = require("react-dom/server");

function load(relativePath, mocks = {}) {
  const filename = path.resolve(relativePath);
  const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  const originalRequire = loaded.require.bind(loaded);
  loaded.require = (name) => {
    if (Object.hasOwn(mocks, name)) return mocks[name];
    if (name === "@/components/admin-applications-table") {
      return load(String.raw`src\components\admin-applications-table.tsx`, mocks);
    }
    if (name === "@/components/send-acceptance-letter-button") {
      return { SendAcceptanceLetterButton: () => null };
    }
    return originalRequire(name);
  };
  loaded._compile(source, filename);
  return loaded.exports;
}

test("study details retain the selected accommodation when parsed", () => {
  const schemas = load(String.raw`src\schemas.ts`);
  const parsed = schemas.studyDetailsSchema.parse({
    campusChoice: "Mokopane",
    intake: "January",
    needAccommodation: true,
    accommodation: "Selected room",
  });
  assert.equal(parsed.accommodation, "Selected room");
  assert.equal(schemas.newApplyInitialValuesSchema.parse(parsed).accommodation, "Selected room");
});

test("submission saves all validated fields including referral and accommodation", async () => {
  const schemas = load(String.raw`src\schemas.ts`);
  let saved;
  const route = load(String.raw`src\app\api\finalSubmit\route.ts`, {
    "@/schemas": schemas,
    "@/lib/applications": {
      createApplication: async (id, token, data) => { saved = data; return { email_status: "pending" }; },
      updateApplication: async () => [{}],
    },
    "@/utils/formSubmission": { handleFinalSubmission: async () => {} },
  });
  const oldSecret = process.env.RECAPTCHA_SECRET_KEY;
  delete process.env.RECAPTCHA_SECRET_KEY;
  const form = {
    emailAddress: "student@example.com", studentName: "Student", studentSurname: "Example",
    dateOfBirth: "2000-01-01", phone: "123", whatsapp: "123", studentIdNumber: "123",
    studentGender: "Other", studentAddress: "Address", studentCity: "City",
    studentProvince: "Province", studentPostalCode: "1234", referralSource: "Other",
    referralSourceDetails: "A friend", guardianEmail: "guardian@example.com", guardianPhone: "123",
    guardianName: "Guardian", guardianSurname: "Example", guardianRelation: "Other",
    highestGrade: "12", passedYear: "2020", subjects: "Maths",
    campusChoice: "Mokopane", intake: "January", needAccommodation: true,
    accommodation: "Selected room",
  };
  try {
    const response = await route.POST(new Request("https://example.com/api/finalSubmit", {
      method: "POST",
      body: JSON.stringify({
        ...form, applicationId: "346b1493-1a34-4861-bb34-8d77800fe40b",
        accessToken: "c1226db7-af78-4158-bd52-4995e66ee5bd", paymentChoice: "later",
      }),
    }));
    assert.equal(response.status, 200);
    assert.deepEqual(saved, form);
  } finally {
    if (oldSecret === undefined) delete process.env.RECAPTCHA_SECRET_KEY;
    else process.env.RECAPTCHA_SECRET_KEY = oldSecret;
  }
});

test("admin database queries paginate and never select the access token", async () => {
  const database = load(String.raw`src\lib\applications.ts`);
  const oldFetch = global.fetch;
  const oldUrl = process.env.SUPABASE_URL;
  const oldKey = process.env.SUPABASE_SECRET_KEY;
  const requests = [];
  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "sb_secret_test";
  global.fetch = async (url, options) => { requests.push({ url, options }); return Response.json([]); };
  try {
    await database.listAdminApplications(2, "Polokwane");
    await database.findAdminApplication("346b1493-1a34-4861-bb34-8d77800fe40b");
    await database.getReferralCounts("Polokwane");
    await database.listAdminApplications(1);
    await database.getReferralCounts();
    const list = new URL(requests[0].url);
    assert.equal(list.searchParams.get("limit"), "26");
    assert.equal(list.searchParams.get("offset"), "25");
    assert.equal(list.searchParams.get("application_data->>campusChoice"), "eq.Polokwane");
    assert.ok(!list.searchParams.get("select").includes("access_token_hash"));
    assert.ok(!new URL(requests[1].url).searchParams.get("select").includes("access_token_hash"));
    const filteredCounts = new URL(requests[2].url);
    assert.equal(filteredCounts.pathname, "/rest/v1/applications");
    assert.equal(filteredCounts.searchParams.get("select"), "id,referral_source:application_data->>referralSource");
    assert.equal(filteredCounts.searchParams.get("application_data->>campusChoice"), "eq.Polokwane");
    assert.equal(new URL(requests[3].url).searchParams.has("application_data->>campusChoice"), false);
    assert.equal(new URL(requests[4].url).searchParams.has("application_data->>campusChoice"), false);
  } finally {
    global.fetch = oldFetch;
    if (oldUrl === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = oldUrl;
    if (oldKey === undefined) delete process.env.SUPABASE_SECRET_KEY; else process.env.SUPABASE_SECRET_KEY = oldKey;
  }
});

test("referral counts include every batch and respect the saved campus", async () => {
  const database = load(String.raw`src\lib\applications.ts`);
  const oldFetch = global.fetch;
  const oldUrl = process.env.SUPABASE_URL;
  const oldKey = process.env.SUPABASE_SECRET_KEY;
  const rows = [
    { id: "00000000-0000-0000-0000-000000000001", campus: "Mokopane", referral_source: " Google " },
    { id: "00000000-0000-0000-0000-000000000002", campus: "Polokwane", referral_source: "Friend" },
    { id: "00000000-0000-0000-0000-000000000003", campus: "Mokopane", referral_source: null },
    { id: "00000000-0000-0000-0000-000000000004", campus: "Mokopane", referral_source: "Google" },
    { id: "00000000-0000-0000-0000-000000000005", campus: null, referral_source: " " },
  ];
  const requests = [];
  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "sb_secret_test";
  global.fetch = async (url) => {
    const query = new URL(url).searchParams;
    requests.push(query);
    const campus = query.get("application_data->>campusChoice")?.slice(3);
    const after = query.get("id")?.slice(3);
    return Response.json(rows.filter((row) =>
      (!campus || row.campus === campus) && (!after || row.id > after),
    ).slice(0, 2).map(({ id, referral_source }) => ({ id, referral_source })));
  };
  try {
    assert.deepEqual(await database.getReferralCounts("Mokopane"), [
      { source: "Google", application_count: 2 },
      { source: "Not provided", application_count: 1 },
    ]);
    assert.equal(requests[1].get("id"), "gt.00000000-0000-0000-0000-000000000003");
    assert.deepEqual(await database.getReferralCounts(), [
      { source: "Google", application_count: 2 },
      { source: "Not provided", application_count: 2 },
      { source: "Friend", application_count: 1 },
    ]);
  } finally {
    global.fetch = oldFetch;
    if (oldUrl === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = oldUrl;
    if (oldKey === undefined) delete process.env.SUPABASE_SECRET_KEY; else process.env.SUPABASE_SECRET_KEY = oldKey;
  }
});

test("dashboard and details reject unauthenticated access before reading data", async () => {
  let reads = 0;
  const mocks = {
    "@/lib/adminAccess": { checkAdminAccess: async () => ({ status: "login" }) },
    "next/navigation": { redirect: () => { throw new Error("redirect"); }, notFound: () => { throw new Error("not found"); } },
    "@/lib/applications": {
      listAdminApplications: async () => { reads++; },
      getReferralCounts: async () => { reads++; },
      findAdminApplication: async () => { reads++; },
    },
  };
  const dashboard = load(String.raw`src\app\applications\dashboard\page.tsx`, mocks).default;
  const details = load(String.raw`src\app\applications\dashboard\[id]\page.tsx`, mocks).default;
  await assert.rejects(dashboard({ searchParams: {} }), /redirect/);
  await assert.rejects(details({ params: { id: "346b1493-1a34-4861-bb34-8d77800fe40b" } }), /redirect/);
  assert.equal(reads, 0);
});

test("authenticated dashboard shows referral totals and paginated applications", async () => {
  const application = {
    id: "346b1493-1a34-4861-bb34-8d77800fe40b",
    created_at: "2026-12-01T10:00:00Z",
    application_data: { studentName: "Example", studentSurname: "Applicant", referralSource: "Google", campusChoice: "Polokwane" },
    payment_status: "paid", email_status: "sent",
  };
  let page, listCampus, countCampus;
  const dashboard = load(String.raw`src\app\applications\dashboard\page.tsx`, {
    "@/lib/adminAccess": { checkAdminAccess: async () => ({ status: "ok" }) },
    "@/lib/applications": {
      ADMIN_PAGE_SIZE: 25,
      listAdminApplications: async (value, campus) => { page = value; listCampus = campus; return Array(26).fill(application); },
      getReferralCounts: async (campus) => {
        countCampus = campus;
        return [
          { source: "Google", application_count: 7 },
          { source: "Not provided", application_count: 2 },
        ];
      },
    },
  }).default;
  const html = renderToStaticMarkup(await dashboard({ searchParams: { page: "2", campus: "Polokwane" } }));
  assert.equal(page, 2);
  assert.equal(listCampus, "Polokwane");
  assert.equal(countCampus, "Polokwane");
  assert.match(html, /Submitted applications: 9/);
  assert.match(html, /Google/);
  assert.match(html, /Not provided/);
  assert.match(html, /Example Applicant/);
  assert.match(html, /href="\/apply"[^>]*>Back to application site/);
  assert.match(html, /Polokwane campus: counts/);
  assert.match(html, /dashboard\?page=3&amp;campus=Polokwane/);
  assert.match(html, /dashboard\?page=1&amp;campus=Polokwane/);
  assert.match(html, /dashboard\/346b1493-1a34-4861-bb34-8d77800fe40b\?page=2&amp;campus=Polokwane/);
  const allHtml = renderToStaticMarkup(await dashboard({ searchParams: {} }));
  assert.equal(listCampus, undefined);
  assert.equal(countCampus, undefined);
  assert.match(allHtml, /All campuses: counts/);
  const invalidHtml = renderToStaticMarkup(await dashboard({ searchParams: { campus: "Other" } }));
  assert.match(invalidHtml, /Invalid campus filter/);
});

test("application details display form values and reject invalid IDs", async () => {
  let reads = 0;
  const details = load(String.raw`src\app\applications\dashboard\[id]\page.tsx`, {
    "@/lib/adminAccess": { checkAdminAccess: async () => ({ status: "ok" }) },
    "next/navigation": { notFound: () => { throw new Error("not found"); } },
    "@/lib/applications": {
      findAdminApplication: async (id) => {
        reads++;
        return {
          id, created_at: "2026-12-01T10:00:00Z", payment_choice: "later",
          payment_status: "unpaid", email_status: "sent", yoco_checkout_id: null,
          yoco_payment_id: null, paid_at: null,
          application_data: { referralSource: "Other", referralSourceDetails: "Friend", hasCriminalRecord: false },
        };
      },
    },
  }).default;
  await assert.rejects(details({ params: { id: "invalid" } }), /not found/);
  assert.equal(reads, 0);
  const html = renderToStaticMarkup(await details({
    params: { id: "346b1493-1a34-4861-bb34-8d77800fe40b" },
    searchParams: { page: "2", campus: "Mokopane" },
  }));
  assert.match(html, /dashboard\?page=2&amp;campus=Mokopane/);
  assert.match(html, /Referral Source Details/);
  assert.match(html, /Friend/);
  assert.match(html, /Has Criminal Record/);
  assert.match(html, />No</);
});

test("missing admin configuration shows a message instead of crashing", async () => {
  const names = ["NEXTAUTH_SECRET", "NEXTAUTH_URL", "LOGIN_EMAIL", "LOGIN_PASSWORD"];
  const old = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  let sessionChecks = 0;
  const { checkAdminAccess } = load(String.raw`src\lib\adminAccess.ts`, {
    "next-auth": { getServerSession: async () => { sessionChecks++; throw new Error("NO_SECRET"); } },
    "@/app/api/auth/[...nextauth]/options": { options: {} },
  });
  const dashboard = load(String.raw`src\app\applications\dashboard\page.tsx`, {
    "@/lib/adminAccess": { checkAdminAccess },
    "next/navigation": { redirect: () => { throw new Error("redirect"); } },
    "@/lib/applications": { ADMIN_PAGE_SIZE: 25 },
  }).default;
  names.forEach((name) => delete process.env[name]);
  try {
    const html = renderToStaticMarkup(await dashboard({ searchParams: {} }));
    assert.match(html, /NEXTAUTH_SECRET/);
    assert.match(html, /Back to application site/);
    assert.equal(sessionChecks, 0);
    names.forEach((name) => { process.env[name] = "set"; });
    assert.equal((await checkAdminAccess()).status, "error");
    assert.equal(sessionChecks, 1);
  } finally {
    for (const name of names) {
      if (old[name] === undefined) delete process.env[name]; else process.env[name] = old[name];
    }
  }
});

test("credentials cannot authenticate when admin configuration is missing", async () => {
  const oldEmail = process.env.LOGIN_EMAIL;
  const oldPassword = process.env.LOGIN_PASSWORD;
  delete process.env.LOGIN_EMAIL;
  delete process.env.LOGIN_PASSWORD;
  try {
    const { options } = load(String.raw`src\app\api\auth\[...nextauth]\options.ts`);
    assert.equal(await options.providers[0].authorize(undefined), null);
  } finally {
    if (oldEmail === undefined) delete process.env.LOGIN_EMAIL; else process.env.LOGIN_EMAIL = oldEmail;
    if (oldPassword === undefined) delete process.env.LOGIN_PASSWORD; else process.env.LOGIN_PASSWORD = oldPassword;
  }
});
