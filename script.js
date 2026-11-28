/* =========================================================
   EVENTORA · script.js

   PART 1 · CONTENT (edit this section to change events,
            categories, announcements and site settings)
   PART 2 · APPLICATION CODE (routing, search, filters,
            form validation). Usually no need to change it.
   ========================================================= */


/* ---------------------------------------------------------
   PART 1 · CONTENT
   --------------------------------------------------------- */

const SITE_CONFIG = {
  publicUrl: "",
  organizerName: "EVENTORA"
};

const ACTIVE_EVENT_ID = "inter-wing-collegiate-debate-championship";
const CATEGORIES = ["Debate", "Competitions", "Workshops", "Talks", "Community"];

// Only the Inter-Wing Championship is currently being prepared for registration.
// Dates are confirmed; time, venue details and registration deadline will be published later.
const EVENTS = [
  {
    id: ACTIVE_EVENT_ID,
    title: "The Inter-Wing Collegiate Debate Championship",
    category: "Debate",
    featured: true,
    date: "2026-12-13",
    dateEnd: "2026-12-14",
    time: "To be announced",
    venue: "MPSC Boys’ Wing campus · specific venue to be confirmed",
    address: "Mohammadpur Preparatory School & College, Boys’ Wing campus. The exact hall/room will be confirmed by the organisers.",
    fee: "See segment-wise fee schedule",
    capacity: null,
    deadline: null,
    eventStatus: "registration_open",
    summary: "A collegiate debate championship organised by the Bangla Version Boys and Bangla Version Girls debating wings of MPSC.",
    description: "The Inter-Wing Collegiate Debate Championship will take place on 13–14 December 2026. Further details, including the venue, schedule, rules and registration instructions, will be published here.",
    rules: [
      "The final event rules and eligibility criteria will be published before registration opens.",
      "Participants must follow the official schedule and instructions issued by the organisers."
    ]
  },
  // Only confirmed public event listings appear here. Add future events after their details are approved.
];

const ANNOUNCEMENTS = [
  {
    id: "a1",
    date: "2026-11-07",
    tag: "Event Update",
    title: "The Inter-Wing Collegiate Debate Championship is scheduled for 13–14 December 2026",
    body: "Registration is open. Participants can submit their details through EVENTORA."
  }
];


/* ---------------------------------------------------------
   PART 2 · APPLICATION CODE
   --------------------------------------------------------- */

/* ----- Small helpers ----- */
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

// Protects against accidental HTML injection when inserting text.
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));
}

// Parses YYYY-MM-DD as a local date (avoids timezone shifts).
function parseDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatDate(iso, options) {
  const opts = options || { weekday: "short", day: "numeric", month: "short", year: "numeric" };
  return parseDate(iso).toLocaleDateString(undefined, opts);
}

function startOfToday() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function daysUntil(iso) {
  return Math.ceil((parseDate(iso) - startOfToday()) / 86400000);
}

// Returns the registration status text and whether registration is open.
function eventStatus(ev) {
  if (ev.eventStatus === "under_construction") return { open: false, text: "Under Construction", label: "Under Construction" };
  if (ev.eventStatus === "registration_open") return { open: true, text: "Registration open", label: "Registration open" };
  if (ev.eventStatus === "registration_setup") return { open: false, text: "Registration opening soon", label: "Registration opening soon" };
  if (!ev.deadline) return { open: false, text: "Details to be announced", label: "Details to be announced" };
  const days = daysUntil(ev.deadline);
  if (days < 0) return { open: false, text: "Registration closed", label: "Registration closed" };
  if (days === 0) return { open: true, text: "Closes today", label: "Registration open" };
  if (days <= 7) return { open: true, text: `Closes in ${days} day${days === 1 ? "" : "s"}`, label: "Registration open" };
  return { open: true, text: `Closes ${formatDate(ev.deadline)}`, label: "Registration open" };
}

function displayEventDate(ev) {
  return ev.dateEnd
    ? `${formatDate(ev.date, { day: "numeric", month: "short" })} – ${formatDate(ev.dateEnd)}`
    : formatDate(ev.date);
}

function registerButton(ev, className) {
  const status = eventStatus(ev);
  if (ev.id !== ACTIVE_EVENT_ID || !status.open) {
    const label = ev.eventStatus === "under_construction" ? "Under Construction" : "Registration opening soon";
    return `<button class="${className}" type="button" disabled>${label}</button>`;
  }
  return `<a class="${className}" href="#register?event=${encodeURIComponent(ev.id)}">Register</a>`;
}

/* ----- DOM references ----- */
const views = $$("[data-view]");
const NAV_KEY = {
  home: "home",
  events: "events",
  event: "events",
  announcements: "announcements",
  about: "about",
  contact: "contact",
  id: "id",
  share: "share",
  payment: "payment",
  community: "community"
};
const ROUTE_TITLES = {
  home: "Home",
  events: "Events",
  event: "Event details",
  register: "Register",
  success: "Registration confirmation",
  announcements: "Updates",
  about: "About",
  contact: "Contact",
  id: "Digital ID preview",
  share: "QR code & link",
  payment: "Payment submission",
  community: "Registration status & community"
};
const VALID_ROUTES = Object.keys(ROUTE_TITLES);

const state = { q: "", category: "All", sort: "date" };


/* ----- Card and content templates ----- */
function eventCard(ev) {
  const status = eventStatus(ev);
  const detailHref = `#event/${encodeURIComponent(ev.id)}`;
  return `
    <article class="card">
      <div class="card-media" data-cat="${escapeHtml(ev.category)}">
        <span>${escapeHtml(ev.category)}</span>
        <em class="sample-badge">${escapeHtml(status.label)}</em>
      </div>
      <div class="card-body">
        <p class="card-meta">${escapeHtml(displayEventDate(ev))} · ${escapeHtml(ev.venue)}</p>
        <h3><a href="${detailHref}">${escapeHtml(ev.title)}</a></h3>
        <p>${escapeHtml(ev.summary)}</p>
        <p class="status ${status.open ? "open" : "closed"}">${escapeHtml(status.text)}</p>
      </div>
      <div class="card-actions">
        <a class="text-link" href="${detailHref}">View details</a>
        ${registerButton(ev, "btn btn-small btn-gold")}
      </div>
    </article>`;
}

function announcementItem(a) {
  return `
    <article class="announce">
      <time datetime="${escapeHtml(a.date)}">${escapeHtml(formatDate(a.date, { day: "numeric", month: "short", year: "numeric" }))}</time>
      <div>
        <span class="tag">${escapeHtml(a.tag)}</span>
        <h3>${escapeHtml(a.title)}</h3>
        <p>${escapeHtml(a.body)}</p>
      </div>
    </article>`;
}

/* ----- Home page ----- */
function renderHome() {
  renderHomeEventPreview();
  $("#homeAnnouncements").innerHTML = sortedAnnouncements().slice(0, 2).map(announcementItem).join("");
}

function renderHomeEventPreview() {
  const ev = EVENTS.find((item) => item.id === ACTIVE_EVENT_ID);
  const host = $("#homeEventPreview");
  if (!ev || !host) return;

  const segmentRows = [
    ["AP Debate", "Team of 3 · College Division", "৳1,050 / team"],
    ["Baroari Debate", "Individual · School & College", "৳100"],
    ["General Knowledge Quiz", "Individual · School & College", "৳50"]
  ];
  const segmentHtml = segmentRows.map(([name, format, fee]) => `
    <li class="home-segment-row">
      <span class="home-segment-name">${escapeHtml(name)}<small>${escapeHtml(format)}</small></span>
      <strong>${escapeHtml(fee)}</strong>
    </li>`).join("");

  host.innerHTML = `
    <article class="home-event-panel">
      <div class="home-event-main">
        <div class="home-event-topline">
          <span class="home-event-label">FEATURED EVENT</span>
          <span class="home-event-status">Registration open</span>
        </div>
        <h3>${escapeHtml(ev.title)}</h3>
        <p class="home-event-intro">A two-day collegiate competition bringing together participants for debate, quizzes and creative challenges.</p>
        <div class="home-event-facts">
          <div><span class="fact-icon" aria-hidden="true">▦</span><span><small>DATE</small><strong>13–14 December 2026</strong></span></div>
          <div><span class="fact-icon" aria-hidden="true">⌖</span><span><small>VENUE</small><strong>MPSC Boys’ Wing campus</strong><em>Exact hall / room to be confirmed</em></span></div>
          <div><span class="fact-icon" aria-hidden="true">৳</span><span><small>FEES</small><strong>৳50–৳1,050</strong><em>Depends on segment and division</em></span></div>
        </div>
        <div class="home-event-howto">
          <strong>How to participate</strong>
          <ol>
            <li>Choose your division: School (A) or College (B).</li>
            <li>Select one or more segments and check your combined fee.</li>
            <li>Complete the participant / team details in the registration form.</li>
          </ol>
        </div>
        <div class="home-event-discount"><strong>Early Bird:</strong> The active discount is applied automatically.</div>
        <div class="home-event-actions">
          <a class="btn btn-gold" href="#register">Explore segments &amp; register</a>
          <a class="btn btn-ghost" href="#event/${encodeURIComponent(ev.id)}">Full event information</a>
        </div>
        <p class="home-event-note">Fees shown are the base registration fees before any applicable discount. Registration is open. Submit the form to create your entry.</p>
      </div>
      <aside class="home-segment-list">
        <div class="home-segment-heading"><span>SEGMENT GUIDE</span><small>Base fee by division</small></div>
        <ul>${segmentHtml}</ul>
        <p class="home-segment-key">AP Debate is available only in the College Division (B).</p>
      </aside>
    </article>`;
}

function sortedAnnouncements() {
  return ANNOUNCEMENTS.slice().sort((a, b) => b.date.localeCompare(a.date));
}

function renderAnnouncements() {
  $("#announcementList").innerHTML = sortedAnnouncements().map(announcementItem).join("");
}

/* ----- Events page: chips, search, filter, sort ----- */
function buildChips() {
  const all = ["All", ...CATEGORIES];
  $("#chipList").innerHTML = all
    .map((c) => `<button type="button" class="chip" data-cat="${escapeHtml(c)}" aria-pressed="${state.category === c}">${escapeHtml(c)}</button>`)
    .join("");
}

function renderEvents() {
  const q = state.q.toLowerCase();

  let list = EVENTS.filter((ev) => {
    const inCategory = state.category === "All" || ev.category === state.category;
    const haystack = [ev.title, ev.summary, ev.description, ev.venue, ev.category].join(" ").toLowerCase();
    return inCategory && (!q || haystack.includes(q));
  });

  list = list.slice().sort((a, b) => {
    if (state.sort === "title") return a.title.localeCompare(b.title);
    if (state.sort === "deadline") {
      const deadlineA = a.deadline || "9999-12-31";
      const deadlineB = b.deadline || "9999-12-31";
      return deadlineA.localeCompare(deadlineB) || a.date.localeCompare(b.date);
    }
    return a.date.localeCompare(b.date);
  });

  $("#eventGrid").innerHTML = list.map(eventCard).join("");
  const count = list.length;
  const suffix = state.q ? ` for "${state.q}"` : "";
  $("#resultsCount").textContent = `${count} ${count === 1 ? "event" : "events"} found${suffix}`;
  $("#emptyState").hidden = count !== 0;
}

/* ----- Event detail page ----- */
function renderDetail(id) {
  const box = $("#eventDetail");
  const ev = EVENTS.find((e) => e.id === id);

  if (!ev) {
    box.innerHTML = `
      <div class="empty">
        <h2>Event not found</h2>
        <p>This event may have been removed, or the link is incorrect.</p>
        <a class="btn btn-navy" href="#events">Back to events</a>
      </div>`;
    return;
  }

  const status = eventStatus(ev);
  const paragraphs = ev.description
    .split(/\n\s*\n/)
    .map((p) => `<p>${escapeHtml(p.trim())}</p>`)
    .join("");
  const rules = ev.rules.map((r) => `<li>${escapeHtml(r)}</li>`).join("");

  box.innerHTML = `
    <a class="back-link text-link" href="#events">? Back to events</a>
    <article class="detail">
      <header class="detail-head">
        <span class="sample-badge sample-tag">${escapeHtml(status.label)}</span>
        <p class="eyebrow">${escapeHtml(ev.category)}</p>
        <h1>${escapeHtml(ev.title)}</h1>
        <p>${escapeHtml(ev.summary)}</p>
      </header>

      <div class="detail-body">
        <ul class="facts">
          <li><span>Date</span><strong>${escapeHtml(displayEventDate(ev))}</strong></li>
          <li><span>Time</span><strong>${escapeHtml(ev.time)}</strong></li>
          <li><span>Venue</span><strong>${escapeHtml(ev.venue)}</strong></li>
          <li><span>Fee</span><strong>${escapeHtml(ev.fee)}</strong></li>
          ${ev.capacity ? `<li><span>Capacity</span><strong>${ev.capacity} places</strong></li>` : ""}
        </ul>

        <div class="deadline-box">
          <strong>Event status:</strong>
          <span class="status ${status.open ? "open" : "closed"}">${escapeHtml(status.text)}</span>
        </div>

        <h2>About this event</h2>
        ${paragraphs}

        ${rules ? `<h2>Rules &amp; eligibility</h2><ol class="rules">${rules}</ol>` : ""}

        <p class="note">Address: ${escapeHtml(ev.address)}</p>

        <div class="detail-actions">
          ${registerButton(ev, "btn btn-gold")}
          <a class="btn btn-ghost" href="#events">Browse more events</a>
        </div>
      </div>
    </article>`;
}

/* ----- Event-specific registration preview ----- */
const SEGMENT_FEES = {
  "AP Debate": { B: 1050 },
  "Baroari Debate": { A: 100, B: 100 },
  "General Knowledge Quiz": { A: 50, B: 50 }
};
// Temporary prototype switch. In the live registration system this will be read from Admin Dashboard settings.
const EARLY_BIRD_ACTIVE = false; // Retained only as a fallback; live status is loaded from Supabase.
const EARLY_BIRD_DISCOUNT_RATE = 0.20;

const SUPABASE_CONFIG = window.EVENTORA_SUPABASE || {};
const PUBLIC_REGISTRATION_ENABLED = true; // Live-only registration; no mode switch.
let liveSegmentFees = null;
let liveEarlyBirdDiscountRate = EARLY_BIRD_DISCOUNT_RATE;
let liveEarlyBirdActive = false;
let lastRegistration = null;

async function supabaseRequest(path, options = {}) {
  if (!SUPABASE_CONFIG.url || !SUPABASE_CONFIG.publishableKey) throw new Error("Registration service is not configured.");
  const response = await fetch(SUPABASE_CONFIG.url.replace(/\/$/, "") + path, {
    ...options,
    headers: { apikey: SUPABASE_CONFIG.publishableKey, Authorization: "Bearer " + SUPABASE_CONFIG.publishableKey, "Content-Type": "application/json", ...(options.headers || {}) }
  });
  const raw = await response.text();
  let data;
  try { data = raw ? JSON.parse(raw) : null; } catch (_) { data = raw; }
  if (!response.ok) throw new Error((data && (data.message || data.details || data.hint)) || "Registration request failed.");
  return data;
}

async function loadLivePricing() {
  try {
    const [prices, pricing] = await Promise.all([
      supabaseRequest("/rest/v1/eventora_registration_segment_prices?select=segment,division,price&order=segment.asc"),
      supabaseRequest("/rest/v1/rpc/get_eventora_public_pricing", { method: "POST", body: "{}" })
    ]);
    const mapped = {};
    (Array.isArray(prices) ? prices : []).forEach((row) => {
      if (!mapped[row.segment]) mapped[row.segment] = {};
      mapped[row.segment][row.division] = Number(row.price);
    });
    if (!Object.keys(mapped).length) throw new Error("No segment prices are configured.");
    liveSegmentFees = mapped;
    if (!pricing || typeof pricing !== "object") throw new Error("Registration pricing settings are unavailable.");
    liveEarlyBirdDiscountRate = Number(pricing.early_bird_discount) / 100;
    if (!Number.isFinite(liveEarlyBirdDiscountRate) || liveEarlyBirdDiscountRate < 0 || liveEarlyBirdDiscountRate > 1) throw new Error("Registration pricing settings are invalid.");
    liveEarlyBirdActive = pricing.early_bird_active === true;
    updateFeePreview();
    const note = $("#discountPreview");
    if (note) note.textContent = liveEarlyBirdActive
      ? `The ${Math.round(liveEarlyBirdDiscountRate * 100)}% Early Bird Discount applies to your registration total.`
      : "No discount is currently active.";
  } catch (error) {
    console.error("EVENTORA pricing:", error);
    const note = $("#discountPreview");
    if (note) note.textContent = "Live prices could not be loaded. Registration submission is paused; please refresh later.";
  }
}

function currentSegmentFees() { return liveSegmentFees || SEGMENT_FEES; }

function populateEventOptions() {
  // Only the Inter-Wing Championship is being prepared for registration.
}

function prepareRegister() {
  const form = $("#registerForm");
  if (!form) return;
  $("#formError").hidden = true;
  $("#formError").textContent = "";
  form.querySelectorAll("[aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
  updateRegistrationFields();
}

function setFieldsetActive(id, active) {
  const fieldset = document.getElementById(id);
  fieldset.hidden = !active;
  fieldset.disabled = !active;
}

function selectedSegments() {
  return $$('input[name="segments"]:checked').map((input) => input.value);
}

function updateRegistrationFields() {
  const division = $("#fDivision").value;
  const apOption = $('input[name="segments"][value="AP Debate"]');
  apOption.disabled = division !== "B";
  if (division !== "B") apOption.checked = false;
  const isAP = selectedSegments().includes("AP Debate");
  setFieldsetActive("apTeamFields", isAP);
  if (isAP) {
    $("#participantHeading").textContent = "AP Debate team contact · Member 1";
    $("#participantHelp").textContent = "Enter the first member's details. Add the other two team members below. AP Debate is available only in the College Division.";
  } else {
    $("#participantHeading").textContent = "Participant details";
    $("#participantHelp").textContent = "These details apply to all selected individual segments.";
  }
  updateFeePreview();
}

function roundTaka(amount) {
  return Math.floor(amount + 0.5);
}

function formatTaka(amount) {
  return "৳" + amount.toLocaleString("en-BD");
}

function updateFeePreview() {
  const division = $("#fDivision").value;
  const selected = selectedSegments();
  const rowsBox = $("#feeRows");
  const feeLine = $("#feePreview");
  if (!division || selected.length === 0) {
    feeLine.textContent = !division ? "Choose a division and at least one segment to see your total." : "Choose at least one segment to see your total.";
    rowsBox.innerHTML = "";
    return;
  }
  const rows = [];
  let segmentSubtotal = 0;
  selected.forEach((segment) => {
    const base = currentSegmentFees()[segment]?.[division];
    if (typeof base !== "number") return;
    segmentSubtotal += base;
    rows.push({ segment, base });
  });
  if (rows.length !== selected.length) {
    feeLine.textContent = "One or more selected segments are unavailable for this division.";
    rowsBox.innerHTML = "";
    return;
  }
  const subtotal = segmentSubtotal;
  const discountRate = liveEarlyBirdActive ? liveEarlyBirdDiscountRate : 0;
  const discountTotal = roundTaka(subtotal * discountRate);
  const totalPayable = subtotal - discountTotal;
  const rowsHtml = rows.map((row) => `<div class="fee-row"><span>${escapeHtml(row.segment)}</span><strong>${formatTaka(row.base)}</strong></div>`).join("");
  rowsBox.innerHTML = `
    <p class="price-line">${rows.length} selected segment${rows.length === 1 ? "" : "s"}</p>
    ${rowsHtml}
    <div class="fee-total-row"><span>Subtotal</span><strong>${formatTaka(subtotal)}</strong></div>
    <div class="fee-total-row fee-savings"><span>${liveEarlyBirdActive ? `Early Bird discount (${Math.round(liveEarlyBirdDiscountRate * 100)}%)` : "No discount"}</span><strong>−${formatTaka(discountTotal)}</strong></div>
    <div class="fee-grand-total"><span>Total payable</span><strong>${formatTaka(totalPayable)}</strong></div>`;
  feeLine.textContent = "";
}
function setupRegistrationForm() {
  const form = $("#registerForm");
  if (!form) return;
  form.addEventListener("change", (e) => {
    if (["division","segments"].includes(e.target.name)) updateRegistrationFields();
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const errorBox = $("#formError");
    const button = form.querySelector('button[type="submit"]');
    errorBox.hidden = true;
    if (!PUBLIC_REGISTRATION_ENABLED) {
      errorBox.textContent = "Registration has not officially opened yet. Please wait for the organisers’ announcement.";
      errorBox.hidden = false;
      return;
    }
    const division = $("#fDivision");
    const segments = selectedSegments();
    division.setCustomValidity(segments.includes("AP Debate") && division.value !== "B" ? "AP Debate is available only in the College Division." : "");
    if (!segments.length) {
      errorBox.textContent = "Please select at least one segment.";
      errorBox.hidden = false;
      $('input[name="segments"]').focus();
      return;
    }
    const invalid = Array.from(form.elements).find((el) => el.willValidate && !el.checkValidity());
    if (invalid) {
      errorBox.textContent = invalid.validationMessage || "Please complete the required fields.";
      errorBox.hidden = false;
      invalid.focus();
      return;
    }
    if (!liveSegmentFees) {
      errorBox.textContent = "Live prices are unavailable. Registration is paused; refresh and try again later.";
      errorBox.hidden = false;
      return;
    }
    const team = {};
    ["teamName","member2","member2Institution","member3","member3Institution"].forEach((key) => {
      const field = form.elements.namedItem(key);
      if (field && !field.disabled) team[key] = field.value.trim();
    });
    const payload = {
      name: $("#fName").value.trim(),
      email: $("#fEmail").value.trim(),
      phone: $("#fPhone").value.trim(),
      institution: $("#fInstitution").value.trim(),
      division: division.value,
      segments,
      team,
      consent: $("#fConsent").checked
    };
    button.disabled = true;
    button.textContent = "Submitting…";
    try {
      const result = await supabaseRequest("/rest/v1/rpc/submit_eventora_registration", {
        method: "POST",
        body: JSON.stringify({ p_payload: payload })
      });
      if (!result || result.success !== true || !result.reference) throw new Error("No valid confirmation was returned by the server.");
      const ev = EVENTS.find((item) => item.id === ACTIVE_EVENT_ID);
      lastRegistration = {
        name: payload.name,
        eventTitle: ev ? ev.title : "The Inter-Wing Collegiate Debate Championship",
        eventDate: ev ? displayEventDate(ev) : "13–14 December 2026",
        segments,
        fee: formatTaka(Number(result.total_payable)),
        ref: result.reference,
        email: payload.email,
        phone: payload.phone,
        emailSent: false
      };
      try {
        await supabaseRequest("/functions/v1/eventora-send-email", { method: "POST", body: JSON.stringify({ action: "registration_confirmation", reference: result.reference, email: payload.email }) });
        lastRegistration.emailSent = true;
      } catch (mailError) { console.warn("EVENTORA confirmation email:", mailError); }
      form.reset();
      prepareRegister();
      location.hash = "#success";
    } catch (error) {
      console.error("EVENTORA registration:", error);
      errorBox.textContent = error.message || "Registration could not be submitted. Please try again.";
      errorBox.hidden = false;
    } finally {
      button.disabled = false;
      button.textContent = "Submit registration";
    }
  });
}

function renderSuccess() {
  if (!lastRegistration) return;
  $("#successName").textContent = lastRegistration.name;
  $("#successRef").textContent = lastRegistration.ref;
  $("#successEvent").textContent = lastRegistration.eventTitle;
  $("#successDate").textContent = lastRegistration.eventDate;
  $("#successSegments").textContent = lastRegistration.segments.join(", ");
  $("#successFee").textContent = lastRegistration.fee;
  if ($("#paymentReference")) $("#paymentReference").value = lastRegistration.ref;
  if ($("#paymentEmail")) $("#paymentEmail").value = lastRegistration.email;
  const notice = $("#successEmailNotice");
  if (notice) notice.textContent = lastRegistration.emailSent ? "A registration confirmation email has been sent to " + lastRegistration.email + "." : "Your registration is saved. The confirmation email could not be sent yet; keep your Reference ID and check your status here later.";
}


function statusLabel(status){return ({pending:"Pending review",approved:"Approved",rejected:"Rejected"})[status]||status;}
async function lookupRegistrationStatus(event){
 event.preventDefault();const box=$("#statusLookupResult"),button=event.submitter;box.hidden=false;box.className="status-result";box.textContent="Checking your registration…";button.disabled=true;
 try{
  const result=await supabaseRequest("/rest/v1/rpc/eventora_get_public_registration_status",{method:"POST",body:JSON.stringify({p_reference:$("#statusReference").value.trim(),p_email:$("#statusEmail").value.trim()})});
  if(!result?.found){box.textContent="No matching registration was found. Check your Reference ID and registered email address.";box.classList.add("status-not-found");return;}
  let html='<strong>'+escapeHtml(statusLabel(result.status))+'</strong><p>Reference: '+escapeHtml(result.reference)+'</p><p>Event: '+escapeHtml(result.event_name)+'</p>';
  if(result.status==="rejected"&&result.rejection_reason)html+='<p><strong>Reason:</strong> '+escapeHtml(result.rejection_reason)+'</p>';
  if(result.status==="approved"&&result.participant_id)html+='<p><strong>Participant ID:</strong> '+escapeHtml(result.participant_id)+'</p>';
  if(result.status==="pending")html+='<p>Your registration is awaiting organiser review. Please check again later.</p>';
  box.innerHTML=html;box.classList.add("status-"+result.status);
 }catch(error){box.textContent=error.message||"Could not check your status. Please try again.";box.classList.add("status-not-found");}
 finally{button.disabled=false;}
}
function renderPublicComments(items){
 const host=$("#publicCommentsList");if(!host)return;const roots=items.filter(x=>!x.parent_id);
 if(!roots.length){host.innerHTML='<p class="muted">No comments yet. Start the discussion with a question.</p>';return;}
 host.innerHTML=roots.map(root=>{
  const replies=items.filter(x=>x.parent_id===root.id);
  const identity=(item)=>'<div class="comment-meta"><strong>'+escapeHtml(item.author_name)+(item.author_role==="staff"?' <span class="team-label">EVENTORA TEAM</span>':'')+'</strong>'+(item.participant_id?'<span class="comment-participant-id">'+escapeHtml(item.participant_id)+'</span>':'')+'<time>'+escapeHtml(new Date(item.created_at).toLocaleString())+'</time></div>';
  return '<article class="public-comment">'+identity(root)+'<p>'+escapeHtml(root.body)+'</p><button type="button" class="comment-reply-action" data-community-reply="'+escapeHtml(root.id)+'">Reply</button>'+
   (replies.length?'<div class="comment-replies">'+replies.map(reply=>'<article class="public-reply">'+identity(reply)+'<p>'+escapeHtml(reply.body)+'</p></article>').join("")+'</div>':'')+'</article>';
 }).join("");
}
async function loadPublicComments(){
 const host=$("#publicCommentsList");if(!host)return;host.innerHTML='<p class="muted">Loading discussion…</p>';
 try{const items=await supabaseRequest("/rest/v1/eventora_public_comments?select=id,parent_id,author_name,author_role,participant_id,body,created_at&order=created_at.asc&limit=400");renderPublicComments(Array.isArray(items)?items:[]);}
 catch(error){host.innerHTML='<p class="muted">The discussion is temporarily unavailable. Please refresh later.</p>';console.error("EVENTORA discussion:",error);}
}
async function postPublicComment(event){
 event.preventDefault();const form=event.currentTarget,button=event.submitter,message=$("#publicCommentMessage");message.hidden=true;button.disabled=true;
 try{
  await supabaseRequest("/functions/v1/eventora-send-email",{method:"POST",body:JSON.stringify({action:"post_comment",registration_reference:$("#communityReference").value.trim(),registration_email:$("#communityEmail").value.trim(),participant_id:$("#communityParticipantId").value.trim(),body:$("#publicCommentBody").value.trim(),parent_id:$("#communityParentId").value||null,honeypot:$("#commentWebsite").value})});
  const wasReply=Boolean($("#communityParentId").value);form.reset();$("#publicCommentBody").placeholder="Write your question or comment…";message.textContent=wasReply?"Your reply has been posted publicly.":"Your comment has been posted publicly.";message.hidden=false;await loadPublicComments();
 }catch(error){message.textContent=error.message||"Could not post your comment.";message.hidden=false;}
 finally{button.disabled=false;}
}
function setupCommunity(){
 $("#statusLookupForm")?.addEventListener("submit",lookupRegistrationStatus);
 $("#publicCommentForm")?.addEventListener("submit",postPublicComment);
 $("#refreshPublicComments")?.addEventListener("click",loadPublicComments);
}

function setupPaymentClaimForm() {
  const form = $("#paymentClaimForm");
  if (!form) return;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const errorBox = $("#paymentClaimError");
    const resultBox = $("#paymentClaimResult");
    const button = form.querySelector('button[type="submit"]');
    errorBox.hidden = true;
    resultBox.hidden = true;
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }
    button.disabled = true;
    button.textContent = "Submitting…";
    try {
      const result = await supabaseRequest("/rest/v1/rpc/eventora_submit_payment_claim", {
        method: "POST",
        body: JSON.stringify({
          p_reference: $("#paymentReference").value.trim(),
          p_email: $("#paymentEmail").value.trim(),
          p_payment_method: $("#paymentMethod").value,
          p_transaction_reference: $("#paymentTransaction").value.trim() || null,
          p_participant_note: $("#paymentNote").value.trim() || null
        })
      });
      if (!result || result.success !== true) throw new Error("Payment details could not be recorded.");
      resultBox.textContent = "Payment details submitted for " + result.reference + ". Recorded amount: " + formatTaka(Number(result.amount)) + ".";
      resultBox.hidden = false;
      form.reset();
    } catch (error) {
      errorBox.textContent = error.message || "Could not submit payment details. Please check the reference and email.";
      errorBox.hidden = false;
    } finally {
      button.disabled = false;
      button.textContent = "Submit payment details";
    }
  });
}

/* ----- QR and share page ----- */
function shareUrl() {
  if (SITE_CONFIG.publicUrl) return SITE_CONFIG.publicUrl;
  if (location.protocol.startsWith("http")) return location.origin + location.pathname;
  return "https://your-username.github.io/eventora/";
}

function renderShare() {
  $("#publicUrlText").textContent = shareUrl();
}

function setupShare() {
  const qrImg = $("#qrImg");
  const showQr = () => {
    qrImg.hidden = false;
    $("#qrFallback").hidden = true;
  };
  qrImg.addEventListener("load", showQr);
  // If the image was already loaded before this script ran, show it now.
  if (qrImg.complete && qrImg.naturalWidth > 0) showQr();

  $("#copyLink").addEventListener("click", async () => {
    const status = $("#copyStatus");
    try {
      await navigator.clipboard.writeText(shareUrl());
      status.textContent = "Link copied to your clipboard.";
    } catch (err) {
      status.textContent = "Copying is not available here. Select the link above and copy it manually.";
    }
  });
}

/* ----- Router: shows one view at a time based on the URL hash ----- */
function getRoute() {
  const raw = location.hash.replace(/^#/, "");
  const [pathPart, queryPart = ""] = raw.split("?");
  const [name, param = ""] = pathPart.split("/");
  let decodedParam = "";
  try {
    decodedParam = decodeURIComponent(param);
  } catch (err) {
    decodedParam = "";
  }
  return {
    name: VALID_ROUTES.includes(name) ? name : "home",
    param: decodedParam,
    query: new URLSearchParams(queryPart)
  };
}

function render() {
  const route = getRoute();

  // Success is only valid right after a demo submission.
  if (route.name === "success" && !lastRegistration) {
    location.hash = "#register";
    return;
  }

  views.forEach((view) => {
    view.hidden = view.dataset.view !== route.name;
  });

  const navKey = NAV_KEY[route.name];
  $$("[data-nav]").forEach((link) => {
    const active = link.dataset.nav === navKey;
    link.classList.toggle("active", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });

  if (route.name === "home") renderHome();
  if (route.name === "events") renderEvents();
  if (route.name === "event") renderDetail(route.param);
  if (route.name === "register") prepareRegister(route.query.get("event"));
  if (route.name === "success") renderSuccess();
  if (route.name === "share") renderShare();
  if (route.name === "community") loadPublicComments();

  document.title = `${ROUTE_TITLES[route.name]} · EVENTORA`;
  closeMenu();
  window.scrollTo(0, 0);
  $("#main").focus({ preventScroll: true });
}

/* ----- Mobile navigation ----- */
const navToggle = $("#navToggle");
const primaryNav = $("#primaryNav");

function closeMenu() {
  primaryNav.classList.remove("open");
  navToggle.setAttribute("aria-expanded", "false");
  navToggle.setAttribute("aria-label", "Open menu");
}

function setupNav() {
  navToggle.addEventListener("click", () => {
    const open = primaryNav.classList.toggle("open");
    navToggle.setAttribute("aria-expanded", String(open));
    navToggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && primaryNav.classList.contains("open")) {
      closeMenu();
      navToggle.focus();
    }
  });
}

/* ----- Events page listeners ----- */
function setupEventsPage() {
  $("#searchInput").addEventListener("input", (e) => {
    state.q = e.target.value.trim();
    renderEvents();
  });

  $("#sortSelect").addEventListener("change", (e) => {
    state.sort = e.target.value;
    renderEvents();
  });

  $("#chipList").addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    state.category = chip.dataset.cat;
    buildChips();
    renderEvents();
  });

  $("#resetFilters").addEventListener("click", () => {
    state.q = "";
    state.category = "All";
    state.sort = "date";
    $("#searchInput").value = "";
    $("#sortSelect").value = "date";
    buildChips();
    renderEvents();
  });

  $("#filterForm").addEventListener("submit", (e) => e.preventDefault());
}

/* ----- Start the application ----- */
function init() {
  // Keep page routing available even if an optional widget fails to initialise.
  const safely = (label, task) => {
    try { task(); }
    catch (error) { console.error("EVENTORA " + label + ":", error); }
  };

  safely("event statistics", () => {
    $("#statEvents").textContent = EVENTS.length;
    $("#statCategories").textContent = CATEGORIES.length;
    $("#year").textContent = new Date().getFullYear();
  });
  safely("event filters", buildChips);
  safely("event options", populateEventOptions);
  safely("announcements", renderAnnouncements);
  safely("navigation menu", setupNav);
  safely("events page", setupEventsPage);
  safely("registration form", setupRegistrationForm);
  safely("payment claim form", setupPaymentClaimForm);
  safely("community tools", setupCommunity);
  safely("share tools", setupShare);

  // Native hash links plus delegated routing make every navigation link reliable.
  document.addEventListener("click", (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;
    const target = link.getAttribute("href");
    if (!target || target === "#") return;
    event.preventDefault();
    if (location.hash === target) render();
    else location.hash = target;
  });

  window.addEventListener("hashchange", render);
  safely("initial page render", render);
  loadLivePricing();
}

init();