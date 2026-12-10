const test = require("node:test");
const assert = require("node:assert/strict");
const { createHmac } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

function loadRoute(relativePath, database, mocks = {}) {
  const filename = path.resolve(relativePath);
  const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const route = new Module(filename, module);
  route.filename = filename;
  route.paths = Module._nodeModulePaths(path.dirname(filename));
  const originalRequire = route.require.bind(route);
  route.require = (name) => {
    if (name === "@/lib/applications") return { APPLICATION_FEE_CENTS: 35000, ...database };
    if (Object.hasOwn(mocks, name)) return mocks[name];
    return originalRequire(name);
  };
  route._compile(source, filename);
  return route.exports;
}

const applicationId = "346b1493-1a34-4861-bb34-8d77800fe40b";
const accessToken = "c1226db7-af78-4158-bd52-4995e66ee5bd";

test("Supabase requests support secret keys and legacy service-role keys", async () => {
  const database = loadRoute(String.raw`src\lib\applications.ts`, {});
  const oldFetch = global.fetch;
  const oldUrl = process.env.SUPABASE_URL;
  const oldSecret = process.env.SUPABASE_SECRET_KEY;
  const oldLegacy = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const requests = [];
  process.env.SUPABASE_URL = "https://example.supabase.co";
  global.fetch = async (url, options) => {
    requests.push(options);
    return Response.json([{}]);
  };
  try {
    process.env.SUPABASE_SECRET_KEY = "sb_secret_test";
    await database.createApplication(applicationId, accessToken, {}, "later");
    assert.equal(requests[0].headers.apikey, "sb_secret_test");
    assert.equal(requests[0].headers.Authorization, undefined);
    delete process.env.SUPABASE_SECRET_KEY;
    process.env.SUPABASE_SERVICE_ROLE_KEY = "legacy-jwt";
    await database.createApplication(applicationId, accessToken, {}, "now");
    assert.equal(requests[1].headers.apikey, "legacy-jwt");
    assert.equal(requests[1].headers.Authorization, "Bearer legacy-jwt");
  } finally {
    global.fetch = oldFetch;
    for (const [name, value] of Object.entries({
      SUPABASE_URL: oldUrl,
      SUPABASE_SECRET_KEY: oldSecret,
      SUPABASE_SERVICE_ROLE_KEY: oldLegacy,
    })) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

test("checkout charges R350 server-side and saves its ID before redirecting", async () => {
  const updates = [];
  const route = loadRoute(String.raw`src\app\api\payment\route.ts`, {
    findApplication: async () => ({ payment_status: "unpaid", yoco_redirect_url: null }),
    updateApplication: async (filter, values) => { updates.push({ filter, values }); return [values]; },
  });
  const oldFetch = global.fetch;
  const oldEnv = { ...process.env };
  process.env.YOCO_SECRET_KEY = "sk_test_example";
  process.env.YOCO_WEBHOOK_SECRET = "whsec_example";
  process.env.APP_URL = "https://example.com";
  let checkoutRequest;
  global.fetch = async (url, options) => {
    checkoutRequest = { url, ...options };
    return Response.json({ id: "ch_123", redirectUrl: "https://c.yoco.com/checkout/123", amount: 35000, currency: "ZAR" });
  };
  try {
    const response = await route.POST(new Request("https://example.com/api/payment", {
      method: "POST",
      body: JSON.stringify({ applicationId, accessToken, action: "now", amount: 1 }),
    }));
    assert.equal(response.status, 200);
    assert.equal(JSON.parse(checkoutRequest.body).amount, 35000);
    assert.match(checkoutRequest.headers["Idempotency-Key"], /^[0-9a-f]{64}$/);
    assert.equal(updates[0].values.payment_choice, "now");
    assert.equal(updates[1].values.yoco_checkout_id, "ch_123");
    assert.equal(updates[1].values.payment_status, "pending");
    assert.equal((await response.json()).redirectUrl, "https://c.yoco.com/checkout/123");
  } finally {
    global.fetch = oldFetch;
    process.env = oldEnv;
  }
});

test("status confirms a completed checkout directly with Yoco without a webhook", async () => {
  const updates = [];
  const route = loadRoute(String.raw`src\app\api\payment\route.ts`, {
    findApplication: async () => ({ payment_status: "pending", email_status: "sent", yoco_checkout_id: "ch_123" }),
    updateApplication: async (filter, values) => { updates.push(values); return [values]; },
  });
  const oldFetch = global.fetch;
  const oldKey = process.env.YOCO_SECRET_KEY;
  process.env.YOCO_SECRET_KEY = "sk_test_example";
  global.fetch = async () => Response.json({ status: "completed", paymentId: "p_1", amount: 35000, currency: "ZAR" });
  try {
    const response = await route.POST(new Request("https://example.com/api/payment", {
      method: "POST",
      body: JSON.stringify({ applicationId, accessToken, action: "status" }),
    }));
    assert.equal((await response.json()).paymentStatus, "paid");
    assert.equal(updates[0].yoco_payment_id, "p_1");
  } finally {
    global.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.YOCO_SECRET_KEY;
    else process.env.YOCO_SECRET_KEY = oldKey;
  }
});

test("pay later does not overwrite payment status", async () => {
  let update;
  const route = loadRoute(String.raw`src\app\api\payment\route.ts`, {
    findApplication: async () => ({ payment_status: "pending" }),
    updateApplication: async (filter, values) => { update = values; return [values]; },
  });
  const response = await route.POST(new Request("https://example.com/api/payment", {
    method: "POST",
    body: JSON.stringify({ applicationId, accessToken, action: "later" }),
  }));
  assert.equal(response.status, 200);
  assert.deepEqual(update, { payment_choice: "later" });
});

test("a saved checkout is reused and paid applications cannot start another checkout", async () => {
  let application = { payment_status: "pending", yoco_redirect_url: "https://c.yoco.com/checkout/123" };
  const route = loadRoute(String.raw`src\app\api\payment\route.ts`, {
    findApplication: async () => application,
    updateApplication: async () => [application],
  });
  const request = () => new Request("https://example.com/api/payment", {
    method: "POST",
    body: JSON.stringify({ applicationId, accessToken, action: "now" }),
  });
  const response = await route.POST(request());
  assert.equal((await response.json()).redirectUrl, application.yoco_redirect_url);
  application = { ...application, payment_status: "paid" };
  assert.equal((await route.POST(request())).status, 409);
});

test("submission requires a payment choice and saves the choice with the application", async () => {
  const savedChoices = [];
  const validSchema = { safeParse: (data) => ({ success: true, data }) };
  const route = loadRoute(String.raw`src\app\api\finalSubmit\route.ts`, {
    createApplication: async (id, token, data, choice) => {
      savedChoices.push(choice);
      return { email_status: "pending" };
    },
    updateApplication: async () => [{}],
  }, {
    "@/schemas": {
      newApplyInitialValuesSchema: validSchema,
      stepOneSchema: validSchema,
      guardianFormSchema: validSchema,
      educationFormSchema: validSchema,
      studyDetailsSchema: validSchema,
    },
    "@/utils/formSubmission": { handleFinalSubmission: async () => {} },
  });
  const oldSecret = process.env.RECAPTCHA_SECRET_KEY;
  delete process.env.RECAPTCHA_SECRET_KEY;
  const request = (paymentChoice) => new Request("https://example.com/api/finalSubmit", {
    method: "POST",
    body: JSON.stringify({ applicationId, accessToken, paymentChoice }),
  });
  try {
    assert.equal((await route.POST(request(undefined))).status, 400);
    assert.deepEqual(savedChoices, []);
    assert.equal((await route.POST(request("now"))).status, 200);
    assert.equal((await route.POST(request("later"))).status, 200);
    assert.deepEqual(savedChoices, ["now", "later"]);
  } finally {
    if (oldSecret === undefined) delete process.env.RECAPTCHA_SECRET_KEY;
    else process.env.RECAPTCHA_SECRET_KEY = oldSecret;
  }
});

test("webhook requires a valid signature and confirms only matching successful payments", async () => {
  const updates = [];
  const route = loadRoute(String.raw`src\app\api\yoco\webhook\route.ts`, {
    updateApplication: async (filter, values) => { updates.push({ filter, values }); return [values]; },
  });
  const oldEnv = { ...process.env };
  const key = Buffer.from("test-webhook-secret");
  process.env.YOCO_WEBHOOK_SECRET = `whsec_${key.toString("base64")}`;
  process.env.YOCO_SECRET_KEY = "sk_test_example";
  const body = JSON.stringify({
    type: "payment.succeeded",
    payload: { id: "pay_123", amount: 35000, currency: "ZAR", status: "succeeded", mode: "test", metadata: { checkoutId: "ch_123" } },
  });
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac("sha256", key).update(`evt_123.${timestamp}.${body}`).digest("base64");
  const request = (sig, time = timestamp) => new Request("https://example.com/api/yoco/webhook", {
    method: "POST",
    headers: { "webhook-id": "evt_123", "webhook-timestamp": time, "webhook-signature": sig },
    body,
  });
  try {
    assert.equal((await route.POST(request("v1,invalid"))).status, 401);
    assert.equal((await route.POST(request(`v1,${signature}`, "1"))).status, 400);
    assert.equal(updates.length, 0);
    assert.equal((await route.POST(request(`v1,${signature}`))).status, 204);
    assert.equal(updates[0].filter.yoco_checkout_id, "eq.ch_123");
    assert.equal(updates[0].values.payment_status, "paid");
  } finally {
    process.env = oldEnv;
  }
});
