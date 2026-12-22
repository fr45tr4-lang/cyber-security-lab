"use strict";

/*
  Educational simulation only.
  GitHub Pages has no backend, so the functions below imitate decisions that
  a real server must make. All people, accounts, prices and secrets are fake.
*/

const STORAGE_KEY = "cyber-security-lab-progress-v1";
const challengeIds = ["ep1", "ep2", "ep3", "ep4", "ep5"];
const modes = Object.fromEntries(challengeIds.map((id) => [id, "vulnerable"]));
const flags = {
  ep4VulnerableTamper: false,
  ep4SecureRecalculation: false,
  ep5TrialTamper: false,
  ep5Idor: false,
  ep5SecureBlock: false,
  ep5PinCompared: false
};

let completed = loadProgress();

function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return new Set(Array.isArray(saved) ? saved.filter((id) => challengeIds.includes(id)) : []);
  } catch {
    return new Set();
  }
}

function saveProgress() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...completed]));
  } catch {
    // The lab still works if storage is unavailable.
  }
}

function updateProgress() {
  document.querySelector("#scoreValue").textContent = String(completed.size);
  document.querySelector("#progressBar").style.width = `${(completed.size / challengeIds.length) * 100}%`;

  challengeIds.forEach((id) => {
    const section = document.querySelector(`#${id}`);
    const badge = section.querySelector("[data-status]");
    const done = completed.has(id);
    section.classList.toggle("is-complete", done);
    badge.textContent = done ? "مكتمل" : "غير مكتمل";
  });
}

function completeChallenge(id) {
  if (!completed.has(id)) {
    completed.add(id);
    saveProgress();
    updateProgress();
  }
}

function setResult(element, message, type = "") {
  element.className = `result ${type}`.trim();
  element.textContent = message;
}

function setMode(challengeId, mode) {
  modes[challengeId] = mode;
  const section = document.querySelector(`#${challengeId}`);

  section.querySelectorAll(".mode-toggle [data-mode]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
  });

  section.querySelectorAll("[data-mode-copy]").forEach((copy) => {
    copy.hidden = copy.dataset.modeCopy !== mode;
  });

  if (challengeId === "ep3") renderProfileResponse();
  if (challengeId === "ep4") updatePostBody();
}

document.querySelectorAll(".challenge").forEach((section) => {
  const challengeId = section.dataset.challenge;
  section.querySelectorAll(".mode-toggle [data-mode]").forEach((button) => {
    button.addEventListener("click", () => setMode(challengeId, button.dataset.mode));
  });
});

document.querySelector("#resetProgress").addEventListener("click", () => {
  completed = new Set();
  Object.keys(flags).forEach((key) => { flags[key] = false; });
  try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
  updateProgress();

  const password = document.querySelector("#labPassword");
  password.type = "password";
  setResult(document.querySelector("#ep1Result"), "تم تصفير التقدم. جرّب كشف كلمة المرور الوهمية من Inspect مرة أخرى.");

  document.querySelector("#leakFieldButtons").querySelectorAll("button").forEach((button) => {
    button.classList.remove("found", "wrong");
    button.disabled = false;
  });
  foundLeaks.clear();
  updateLeakProgress();
  setResult(document.querySelector("#ep3Result"), "تم تصفير التقدم. ابدأ بفحص JSON من جديد.");

  requestWasRun = false;
  flowSteps.forEach((step) => step.classList.remove("active", "done"));
  setResult(document.querySelector("#ep2Result"), "اختر طلبًا لبدء الرحلة.");

  burgerQuantity.value = "2";
  payloadPrice.value = "120";
  updatePostBody();
  receiptTotal.textContent = "—";
  receiptNote.textContent = "بانتظار إرسال الطلب";
  setResult(document.querySelector("#ep4Result"), "تم تصفير التقدم. عدّل السعر ثم قارن بين الوضعين.");

  trialAddress.value = "plan=trial&days=7";
  accountIdInput.value = "1001";
  accountJson.textContent = JSON.stringify(fakeAccounts[sessionUserId], null, 2);
  pinGetSeen = false;
  pinPostSeen = false;
  historyLog.textContent = "—";
  accessLog.textContent = "—";
  setResult(document.querySelector("#trialResult"), "الخطة الحالية: Trial — 7 أيام.");
  setResult(document.querySelector("#accountResult"), "لم يُطلب سجل بعد.");
  setResult(document.querySelector("#pinResult"), "اختر طريقة الإرسال للمقارنة.");
});

/* ---------------- Episode 1: Inspect the login field ---------------- */
const passwordInput = document.querySelector("#labPassword");
const ep1Result = document.querySelector("#ep1Result");

function passwordWasRevealed() {
  if (passwordInput.type !== "text") return;
  setResult(
    ep1Result,
    "نجحت: ظهرت كلمة المرور الوهمية لأنك غيّرت طريقة عرض النسخة الموجودة في متصفحك. لم يتغير السيرفر ولم تُخترق قاعدة البيانات.",
    "success"
  );
  completeChallenge("ep1");
}

new MutationObserver(passwordWasRevealed).observe(passwordInput, {
  attributes: true,
  attributeFilter: ["type"]
});

document.querySelector("#simulateInspect").addEventListener("click", () => {
  passwordInput.type = "text";
  passwordWasRevealed();
});

document.querySelector("#fakeLoginForm").addEventListener("submit", (event) => {
  event.preventDefault();
  if (passwordInput.type === "text") {
    passwordWasRevealed();
  } else {
    setResult(
      ep1Result,
      "تسجيل الدخول التجريبي لا يرسل شيئًا لأي سيرفر. التحدي هو كشف القيمة الوهمية بتغيير type من password إلى text في Inspect.",
      "warning"
    );
  }
});

/* ---------------- Episode 2: Journey of a click ---------------- */
const requestEnvelope = document.querySelector("#requestEnvelope code");
const responseEnvelope = document.querySelector("#responseEnvelope code");
const ep2Result = document.querySelector("#ep2Result");
const flowSteps = [...document.querySelectorAll("#flowSteps li")];
let flowTimer = null;
let requestWasRun = false;

function splitPathAndQuery(fullPath) {
  const [path, query = ""] = fullPath.split("?");
  return { path: path || "/", query: query ? `?${query}` : "" };
}

function runRequest(fullPath, label) {
  const { path, query } = splitPathAndQuery(fullPath);
  document.querySelector("#urlPath").textContent = path;
  document.querySelector("#urlQuery").textContent = query;

  requestEnvelope.textContent = [
    `GET ${fullPath} HTTP/1.1`,
    "Host: lab.example",
    "Accept: text/html",
    "Cookie: session=FAKE_SESSION",
    "",
    "(no body for this GET)"
  ].join("\n");

  const responseBody = path === "/menu"
    ? "<h1>Fake menu</h1>"
    : path === "/profile"
      ? "<h1>Fake profile</h1>"
      : "<h1>Fake home page</h1>";

  responseEnvelope.textContent = [
    "HTTP/1.1 200 OK",
    "Content-Type: text/html",
    "",
    responseBody
  ].join("\n");

  flowSteps.forEach((step) => step.classList.remove("active", "done"));
  window.clearInterval(flowTimer);
  let index = 0;

  const advance = () => {
    if (index > 0) {
      flowSteps[index - 1].classList.remove("active");
      flowSteps[index - 1].classList.add("done");
    }
    if (index >= flowSteps.length) {
      window.clearInterval(flowTimer);
      requestWasRun = true;
      setResult(
        ep2Result,
        `اكتملت رحلة طلب ${label}: DNS حدد العنوان، المتصفح أرسل GET، السيرفر قرر، ثم عاد Response وعرضه المتصفح. اضغط زر الفهم لإنهاء التحدي.`,
        "success"
      );
      return;
    }
    flowSteps[index].classList.add("active");
    index += 1;
  };

  advance();
  flowTimer = window.setInterval(advance, 430);
}

document.querySelectorAll("[data-request-path]").forEach((button) => {
  button.addEventListener("click", () => {
    runRequest(button.dataset.requestPath, button.dataset.requestLabel);
  });
});

document.querySelector("#confirmNetwork").addEventListener("click", () => {
  if (!requestWasRun) {
    setResult(ep2Result, "شغّل طلب GET واحدًا أولًا، ثم قارن الظرف بما يظهر في Network.", "warning");
    return;
  }
  setResult(
    ep2Result,
    "صحيح: Network يعرض ما أرسله متصفحك وما وصله. الرؤية وحدها ليست اختراقًا؛ الخطر يبدأ عندما يثق السيرفر ببيانات قابلة للتعديل دون تحقق.",
    "success"
  );
  completeChallenge("ep2");
});

/* ---------------- Episode 3: Response leak + status codes ---------------- */
const vulnerableProfile = {
  id: 1001,
  displayName: "Endo Lab",
  avatarInitials: "E",
  email: "endo.lab@example.test",
  phone: "0100-000-1001",
  role: "student",
  balance: 250,
  internal_id: "usr_internal_7781",
  note: "Fake internal note: review account"
};
const secureProfile = {
  id: vulnerableProfile.id,
  displayName: vulnerableProfile.displayName,
  avatarInitials: vulnerableProfile.avatarInitials
};
const leakedFields = ["email", "phone", "role", "balance", "internal_id", "note"];
const foundLeaks = new Set();
const profileJson = document.querySelector("#profileJson");
const leakButtons = document.querySelector("#leakFieldButtons");
const leakProgress = document.querySelector("#leakProgress");
const ep3Result = document.querySelector("#ep3Result");

function renderProfileResponse() {
  const data = modes.ep3 === "secure" ? secureProfile : vulnerableProfile;
  profileJson.textContent = JSON.stringify(data, null, 2);
  document.querySelector("#leakGame").hidden = modes.ep3 === "secure";

  if (modes.ep3 === "secure") {
    setResult(
      ep3Result,
      "الوضع الآمن: وصلت الحقول اللازمة لبطاقة الملف فقط. لا توجد بيانات زائدة يمكن كشفها من Response.",
      "success"
    );
  } else if (foundLeaks.size < leakedFields.length) {
    setResult(ep3Result, "الوضع الضعيف: الواجهة تخفي حقولًا، لكن JSON يحتويها. حدّد الحقول الستة الزائدة.");
  }
}

function updateLeakProgress() {
  leakProgress.textContent = `وجدت ${foundLeaks.size} من ${leakedFields.length} حقول مسربة.`;
}

Object.keys(vulnerableProfile).forEach((field) => {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = field;
  button.addEventListener("click", () => {
    if (leakedFields.includes(field)) {
      foundLeaks.add(field);
      button.classList.add("found");
      button.disabled = true;
      updateLeakProgress();

      if (foundLeaks.size === leakedFields.length) {
        setResult(
          ep3Result,
          "أحسنت: حددت كل التسريبات. الآن بدّل إلى Secure ولاحظ أن الحل حذف الحقول من الرد نفسه، لا إخفاؤها في الواجهة.",
          "success"
        );
        completeChallenge("ep3");
      } else {
        setResult(ep3Result, `صحيح: ${field} لا تحتاجه بطاقة الملف الشخصي. أكمل بقية الحقول.`, "success");
      }
    } else {
      button.classList.add("wrong");
      setResult(ep3Result, `${field} حقل تحتاجه الواجهة فعلًا، لذلك ليس تسريبًا في هذا المثال.`, "warning");
    }
  });
  leakButtons.append(button);
});

const statusResponses = {
  200: ["HTTP/1.1 200 OK", '{"displayName":"Endo Lab"}', "200 تعني نجاح الطلب."],
  403: ["HTTP/1.1 403 Forbidden", '{"error":"Forbidden"}', "403 تعني أن السيرفر فهم الطلب لكنه يرفض السماح به."],
  404: ["HTTP/1.1 404 Not Found", '{"error":"Not found"}', "404 تعني أن المورد المطلوب غير موجود أو لا يُكشف وجوده."],
  500: ["HTTP/1.1 500 Internal Server Error", '{"error":"Something went wrong"}', "500 تعني خطأ داخليًا؛ الرسالة العامة آمنة، والتفاصيل تُسجل داخليًا فقط."]
};

document.querySelectorAll("[data-status-code]").forEach((button) => {
  button.addEventListener("click", () => {
    const [statusLine, body, explanation] = statusResponses[button.dataset.statusCode];
    document.querySelector("#statusEnvelope code").textContent = [
      statusLine,
      "Content-Type: application/json",
      "",
      body
    ].join("\n");
    setResult(ep3Result, explanation, button.dataset.statusCode === "500" ? "warning" : "success");
  });
});

/* ---------------- Episode 4: POST payload and price tampering ---------------- */
const burgerQuantity = document.querySelector("#burgerQuantity");
const payloadPrice = document.querySelector("#payloadPrice");
const hiddenPrice = document.querySelector("#hiddenPrice");
const postBody = document.querySelector("#postBody code");
const ep4Result = document.querySelector("#ep4Result");
const receiptTotal = document.querySelector("#receiptTotal");
const receiptNote = document.querySelector("#receiptNote");
const OFFICIAL_BURGER_PRICE = 120;

function updatePostBody() {
  hiddenPrice.value = payloadPrice.value;
  postBody.textContent = `item=october-burger&quantity=${burgerQuantity.value || ""}&price=${payloadPrice.value || ""}`;
}

[burgerQuantity, payloadPrice].forEach((input) => input.addEventListener("input", updatePostBody));

document.querySelector("#burgerForm").addEventListener("submit", (event) => {
  event.preventDefault();
  updatePostBody();

  const quantity = Number(burgerQuantity.value);
  const clientPrice = Number(payloadPrice.value);

  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
    receiptTotal.textContent = "مرفوض";
    receiptNote.textContent = "الكمية يجب أن تكون عددًا صحيحًا من 1 إلى 10";
    setResult(ep4Result, "رفض الطلب: التحقق من الكمية جزء من حماية السيرفر، خصوصًا في الوضع الآمن.", "danger");
    return;
  }

  if (modes.ep4 === "vulnerable") {
    if (!Number.isFinite(clientPrice) || clientPrice < 0) {
      setResult(ep4Result, "أدخل سعرًا رقميًا في Payload للتجربة.", "warning");
      return;
    }
    const total = quantity * clientPrice;
    receiptTotal.textContent = `${total} جنيهًا`;
    receiptNote.textContent = `حُسب من سعر العميل: ${quantity} × ${clientPrice}`;

    if (clientPrice < OFFICIAL_BURGER_PRICE) {
      flags.ep4VulnerableTamper = true;
      setResult(
        ep4Result,
        "نجح التلاعب: السيرفر الضعيف قبل سعر العميل. الآن بدّل إلى Secure وأرسل Payload نفسه لترى إعادة الحساب.",
        "danger"
      );
    } else {
      setResult(ep4Result, "قبل السيرفر الضعيف السعر المرسل. جرّب تغيير price إلى 1 لإظهار الخلل.", "warning");
    }
  } else {
    const total = quantity * OFFICIAL_BURGER_PRICE;
    receiptTotal.textContent = `${total} جنيهًا`;
    receiptNote.textContent = `حُسب من قاعدة البيانات: ${quantity} × ${OFFICIAL_BURGER_PRICE}، وتم تجاهل price=${clientPrice}`;

    if (clientPrice < OFFICIAL_BURGER_PRICE) {
      flags.ep4SecureRecalculation = true;
      setResult(
        ep4Result,
        "تم إحباط التلاعب: تجاهل السيرفر الآمن سعر العميل وأعاد حساب الإجمالي من السعر الرسمي.",
        "success"
      );
    } else {
      setResult(ep4Result, "السيرفر الآمن أعاد الحساب من قاعدة البيانات. جرّب price=1 لتتأكد أنه سيتجاهله.", "success");
    }
  }

  if (flags.ep4VulnerableTamper && flags.ep4SecureRecalculation) {
    completeChallenge("ep4");
  }
});

/* ---------------- Episode 5: Trial tampering, IDOR and PIN ---------------- */
const trialAddress = document.querySelector("#trialAddress");
const trialResult = document.querySelector("#trialResult");
const accountIdInput = document.querySelector("#accountId");
const accountJson = document.querySelector("#accountJson");
const accountResult = document.querySelector("#accountResult");
const pinResult = document.querySelector("#pinResult");
const historyLog = document.querySelector("#historyLog");
const accessLog = document.querySelector("#accessLog");

const fakeEntitlement = { plan: "trial", days: 7 };
const sessionUserId = 1001;
const fakeAccounts = {
  1001: { id: 1001, owner: "Endo Lab", plan: "trial", balance: 250 },
  1002: { id: 1002, owner: "Fake User Two", plan: "vip", balance: 900 },
  1003: { id: 1003, owner: "Fake User Three", plan: "trial", balance: 75 }
};

function maybeCompleteEpisode5() {
  if ((flags.ep5TrialTamper || flags.ep5Idor) && flags.ep5SecureBlock && flags.ep5PinCompared) {
    completeChallenge("ep5");
  }
}

document.querySelector("#tamperTrial").addEventListener("click", () => {
  trialAddress.value = "plan=vip&days=365";
  setResult(trialResult, "تم تعديل Query. اضغط «فتح الرابط» في الوضع الضعيف، ثم قارن بالوضع الآمن.", "warning");
});

document.querySelector("#trialForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const params = new URLSearchParams(trialAddress.value.trim().replace(/^\?/, ""));
  const requestedPlan = (params.get("plan") || "trial").toLowerCase();
  const requestedDays = Number(params.get("days") || 7);
  const tampered = requestedPlan !== fakeEntitlement.plan || requestedDays !== fakeEntitlement.days;

  if (modes.ep5 === "vulnerable") {
    if (tampered) flags.ep5TrialTamper = true;
    setResult(
      trialResult,
      tampered
        ? `نجح التلاعب: فعّل السيرفر الضعيف خطة ${requestedPlan} لمدة ${requestedDays} يومًا لمجرد أنها مكتوبة في الرابط.`
        : "فعّل السيرفر الضعيف خطة Trial لمدة 7 أيام كما هو متوقع.",
      tampered ? "danger" : "success"
    );
  } else {
    if (tampered) flags.ep5SecureBlock = true;
    setResult(
      trialResult,
      tampered
        ? "رفض السيرفر الآمن الترقية: الاستحقاق الحقيقي في قاعدة البيانات هو Trial لمدة 7 أيام، وقيم الرابط لا تغيّره."
        : "قبل السيرفر الآمن خطة Trial لمدة 7 أيام لأنها تطابق الاستحقاق الحقيقي.",
      tampered ? "success" : "success"
    );
  }
  maybeCompleteEpisode5();
});

document.querySelector("#accountForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const requestedId = Number(accountIdInput.value);
  const account = fakeAccounts[requestedId];

  if (!account) {
    accountJson.textContent = JSON.stringify({ error: "Not found" }, null, 2);
    setResult(accountResult, "404: لا يوجد حساب وهمي بهذا المعرف في المختبر.", "warning");
    return;
  }

  if (modes.ep5 === "vulnerable") {
    accountJson.textContent = JSON.stringify(account, null, 2);
    if (requestedId !== sessionUserId) {
      flags.ep5Idor = true;
      setResult(
        accountResult,
        `IDOR: جلستك تملك 1001، لكن السيرفر الضعيف عرض حساب ${requestedId} لمجرد تغيير الرقم. بدّل إلى Secure وكرر الطلب.`,
        "danger"
      );
    } else {
      setResult(accountResult, "هذا حسابك الوهمي، لذلك عرضه طبيعي. جرّب 1002 لإظهار IDOR.", "success");
    }
  } else if (requestedId !== sessionUserId) {
    flags.ep5SecureBlock = true;
    accountJson.textContent = JSON.stringify({ error: "Forbidden" }, null, 2);
    setResult(
      accountResult,
      "403 Forbidden: السيرفر الآمن تحقق من الملكية ولم يرسل أي بيانات من حساب المستخدم الآخر.",
      "success"
    );
  } else {
    accountJson.textContent = JSON.stringify(account, null, 2);
    setResult(accountResult, "200 OK: الحساب يخص جلستك الوهمية، لذلك سمح السيرفر بعرضه.", "success");
  }
  maybeCompleteEpisode5();
});

let pinGetSeen = false;
let pinPostSeen = false;

function updatePinComparison() {
  if (pinGetSeen && pinPostSeen) {
    flags.ep5PinCompared = true;
    setResult(
      pinResult,
      "اكتملت المقارنة: GET وضع PIN الوهمي في الرابط والسجلات، بينما POST أبقاه خارج الرابط. ما زال HTTPS والتحقق على السيرفر ضروريين.",
      "success"
    );
    maybeCompleteEpisode5();
  }
}

document.querySelector("#pinGet").addEventListener("click", () => {
  pinGetSeen = true;
  historyLog.textContent = "lab.example/verify?pin=9941";
  accessLog.textContent = 'GET /verify?pin=9941 HTTP/1.1" 200';
  setResult(
    pinResult,
    "ظهر PIN الوهمي في عنوان الصفحة، لذلك قد يبقى في History وسجلات الوصول وروابط الإحالة. لا ترسل الأسرار في Query.",
    "danger"
  );
  updatePinComparison();
});

document.querySelector("#pinPost").addEventListener("click", () => {
  pinPostSeen = true;
  historyLog.textContent = "lab.example/verify";
  accessLog.textContent = 'POST /verify HTTP/1.1" 200';
  setResult(
    pinResult,
    "لم يظهر PIN في الرابط أو سجل الوصول الأساسي؛ سافر داخل POST body. هذا لا يعني الاستغناء عن HTTPS أو التحقق والحد من المحاولات.",
    "success"
  );
  updatePinComparison();
});

/* Parse optional demo query parameters safely without changing the real URL. */
function applyInitialQueryParams() {
  const params = new URLSearchParams(window.location.search);
  const plan = params.get("plan");
  const days = params.get("days");
  const id = params.get("id");

  if (plan || days) {
    trialAddress.value = `plan=${encodeURIComponent(plan || "trial")}&days=${encodeURIComponent(days || "7")}`;
  }
  if (id && fakeAccounts[Number(id)]) {
    accountIdInput.value = id;
  }
  // A pin parameter is intentionally ignored here; the lab never needs a real secret.
}

/* Initial render */
challengeIds.forEach((id) => setMode(id, "vulnerable"));
accountJson.textContent = JSON.stringify(fakeAccounts[sessionUserId], null, 2);
updatePostBody();
updateLeakProgress();
applyInitialQueryParams();
updateProgress();
