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
    title: "Agnibina – Inter-Wing Debate Competition 2026",
    category: "Debate",
    featured: true,
    date: "2026-12-13",
    dateEnd: "2026-12-14",
    time: "To be announced",
    venue: "MPSC Boys’ Wing campus · specific venue to be confirmed",
    address: "Mohammadpur Preparatory School & College, Boys’ Wing campus. The exact hall/room will be confirmed by the organisers.",
    fee: "৳50–৳1,050 depending on segment",
    capacity: null,
    deadline: null,
    eventStatus: "registration_open",
    summary: "A two-day inter-wing debate competition featuring Asian Parliamentary Debate, Baroari Debate and General Knowledge Quiz.",
    description: "Agnibina – Inter-Wing Debate Competition 2026 will take place on 13–14 December 2026 at Mohammadpur Preparatory School & College, Boys’ Wing. Participants can register for Asian Parliamentary Debate, Baroari Debate or the General Knowledge Quiz.",
    rules: [
      "Asian Parliamentary Debate: College students only; 8 team slots; ৳1,050 per team. Three preliminary rounds and a final. Constructive speech: 5 minutes; reply speech: 3 minutes.",
      "Baroari Debate: Class 5–12; ৳100 per debater. One round; each speech is 3 minutes.",
      "General Knowledge Quiz: Class 5–12; ৳50 per competitor. School students (Class 5–12) participate online; college students (Class 11–12) participate offline. 20 MCQs in one round."
    ]
  },
  // Only confirmed public event listings appear here. Add future events after their details are approved.
];

const ANNOUNCEMENTS = [
  {
    id: "a1",
    date: "2026-11-07",
    tag: "Event Update",
    title: "Agnibina – Inter-Wing Debate Competition 2026 registration is open",
    body: "Registration is open for AP Debate, Baroari Debate and General Knowledge Quiz. Check the segment details and eligibility before submitting."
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
  loadPublicComments();
}

function renderHomeEventPreview() {
  const ev = EVENTS.find((item) => item.id === ACTIVE_EVENT_ID);
  const host = $("#homeEventPreview");
  if (!ev || !host) return;
  const segmentRows = [
    ["Asian Parliamentary Debate", "College students only · 8 team slots", "৳1,050 / team"],
    ["Baroari Debate", "Class 5–12 · 3-minute speech", "৳100 / debater"],
    ["General Knowledge Quiz", "School: online · College XI–XII: offline", "৳50 / competitor"]
  ];
  const segmentHtml = segmentRows.map(([name, format, fee]) => `
    <li class="home-segment-row"><span class="home-segment-name">${escapeHtml(name)}<small>${escapeHtml(format)}</small></span><strong>${escapeHtml(fee)}</strong></li>`).join("");
  host.innerHTML = `
    <article class="home-event-panel"><div class="home-event-main">
      <div class="home-event-topline"><span class="home-event-label">FEATURED EVENT</span><span class="home-event-status">Registration open</span></div>
      <h3>${escapeHtml(ev.title)}</h3><p class="home-event-intro">A two-day inter-wing debate competition featuring three segments for school and college students.</p>
      <div class="home-event-facts"><div><span class="fact-icon" aria-hidden="true">▦</span><span><small>DATE</small><strong>13–14 December 2026</strong></span></div><div><span class="fact-icon" aria-hidden="true">⌖</span><span><small>VENUE</small><strong>MPSC Boys’ Wing campus</strong><em>Exact hall / room to be confirmed</em></span></div><div><span class="fact-icon" aria-hidden="true">৳</span><span><small>FEES</small><strong>৳50–৳1,050</strong><em>Fixed segment-wise registration fees · no discounts</em></span></div></div>
      <div class="home-event-howto"><strong>How to participate</strong><ol><li>Choose one segment.</li><li>Enter your institution type and class to confirm eligibility.</li><li>Complete the form. Separate registrations are required for separate segments.</li></ol></div>
      <div class="home-event-actions"><a class="btn btn-gold" href="#register">Explore segments &amp; register</a><a class="btn btn-ghost" href="#event/${encodeURIComponent(ev.id)}">Full event information</a></div>
      <p class="home-event-note">Payment details are submitted separately and verified manually by the organisers.</p>
    </div><aside class="home-segment-list"><div class="home-segment-heading"><span>SEGMENT GUIDE</span><small>Fixed registration fees</small></div><ul>${segmentHtml}</ul><p class="home-segment-key">AP Debate: 3 preliminary rounds + final; constructive 5 min, reply 3 min. Baroari: one round, 3 min speech. GK Quiz: 20 MCQs, one round. Prizes: AP champion, runner-up and debater of the tournament; GK top three scorers.</p></aside></article>`;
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
const SUPABASE_CONFIG = window.EVENTORA_SUPABASE || {};
const PUBLIC_REGISTRATION_ENABLED = true;
let liveSegmentFees = null;
let apSlotsRemaining = 8;
let lastRegistration = null;

function formatTaka(amount) {
  return "৳" + Number(amount).toLocaleString("en-BD");
}

async function supabaseRequest(path, options = {}) {
  if (!SUPABASE_CONFIG.url || !SUPABASE_CONFIG.publishableKey) throw new Error("The registration service is not configured.");
  const response = await fetch(SUPABASE_CONFIG.url + path, {
    ...options,
    headers: {
      apikey: SUPABASE_CONFIG.publishableKey,
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  const raw = await response.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = raw; }
  if (!response.ok) {
    const message = data && (data.message || data.error_description || data.error) || "Request failed (" + response.status + ").";
    throw new Error(message);
  }
  return data;
}

async function loadLivePricing() {
  const feeLine = $("#feePreview");
  try {
    const [prices, slots] = await Promise.all([
      supabaseRequest("/rest/v1/rpc/eventora_get_agnibina_pricing", { method: "POST", body: "{}" }),
      supabaseRequest("/rest/v1/rpc/eventora_ap_slots_remaining", { method: "POST", body: "{}" })
    ]);
    liveSegmentFees = {};
    (prices || []).forEach(row => {
      liveSegmentFees[row.segment] ||= {};
      liveSegmentFees[row.segment][row.division] = Number(row.price);
    });
    apSlotsRemaining = Number(slots);
    $("#apSlotsRemaining").textContent = apSlotsRemaining + " of 8 AP team slots remaining.";
    updateRegistrationFields();
  } catch (error) {
    liveSegmentFees = null;
    if (feeLine) feeLine.textContent = "Live fee schedule is unavailable. Registration is temporarily paused; please try again later.";
    $("#apSlotsRemaining").textContent = "AP slot information is temporarily unavailable.";
    console.error("EVENTORA live pricing:", error);
  }
}

function prepareRegister() {
  const form = $("#registerForm");
  if (!form) return;
  $("#formError").hidden = true;
  $("#formError").textContent = "";
  form.querySelectorAll("[aria-invalid]").forEach(el => el.removeAttribute("aria-invalid"));
  updateRegistrationFields();
}

function setFieldsetActive(id, active) {
  const fieldset = document.getElementById(id);
  fieldset.hidden = !active;
  fieldset.disabled = !active;
}

function selectedSegments() {
  return $$('input[name="segments"]:checked').map(input => input.value);
}

function updateRegistrationFields() {
  const segments = selectedSegments();
  const institutionType = $("#fInstitutionType")?.value || "";
  const classValue = $("#fClass")?.value || "";
  const isCollegeSenior = institutionType === "COLLEGE" && ["11","12"].includes(classValue);
  const apOption = $('input[name="segments"][value="Asian Parliamentary Debate"]');
  if (apOption) apOption.disabled = !isCollegeSenior || apSlotsRemaining <= 0;
  if (apOption?.disabled) apOption.checked = false;

  const selected = selectedSegments();
  const hasAP = selected.includes("Asian Parliamentary Debate");
  const hasQuiz = selected.includes("General Knowledge Quiz");
  setFieldsetActive("apTeamFields", hasAP);

  const mode = hasQuiz ? (institutionType === "SCHOOL" ? "online" : institutionType === "COLLEGE" ? "offline" : "") : "";
  $("#fParticipationMode").value = mode;
  const modeNote = $("#participationModeNote");
  if (modeNote) {
    modeNote.textContent = hasQuiz
      ? (mode === "online" ? "Your school-student quiz registration will be recorded as online." : mode === "offline" ? "Your college-student quiz registration will be recorded as offline." : "Choose your institution type. School students participate online; college students (Class 11–12) participate offline.")
      : "For the General Knowledge Quiz, school students (Class 5–12) participate online and college students (Class 11–12) participate offline.";
  }
  const note = $("#segmentHelp");
  if (note) {
    if (hasAP) note.textContent = "AP Debate is for college students in Class 11–12 only. Complete the three-member team details below.";
    else if (hasQuiz) note.textContent = "GK Quiz: 20 MCQs in one round. School students participate online; college students in Class 11–12 participate offline.";
    else if (selected.includes("Baroari Debate")) note.textContent = "Baroari Debate is open to Class 5–12. One round; each speech is 3 minutes.";
    else note.textContent = "You may select one or more segments. Fees are added together.";
  }
  updateFeePreview();
}

function updateFeePreview() {
  const segments = selectedSegments();
  const institutionType = $("#fInstitutionType")?.value || "";
  const rowsBox = $("#feeRows");
  const feeLine = $("#feePreview");
  if (!segments.length || !institutionType || !liveSegmentFees) {
    feeLine.textContent = !segments.length ? "Choose at least one segment to see your total." : !institutionType ? "Choose your institution type to see the fee." : "Live fee schedule is unavailable.";
    rowsBox.innerHTML = "";
    return;
  }
  const rows = segments.map(segment => ({ segment, price: liveSegmentFees[segment]?.[institutionType] }));
  if (rows.some(row => typeof row.price !== "number")) {
    feeLine.textContent = "One or more selected segments are unavailable for the selected participant category.";
    rowsBox.innerHTML = "";
    return;
  }
  const total = rows.reduce((sum,row) => sum + row.price,0);
  feeLine.textContent = "";
  rowsBox.innerHTML = rows.map(row => '<div class="fee-row"><span>' + escapeHtml(row.segment) + '</span><strong>' + formatTaka(row.price) + '</strong></div>').join("") +
    '<div class="fee-grand-total"><span>Total registration fee</span><strong>' + formatTaka(total) + '</strong></div>';
}

function setupRegistrationForm() {
  const form = $("#registerForm");
  if (!form) return;
  form.addEventListener("change", event => {
    if (["segments","institutionType","className"].includes(event.target.name)) updateRegistrationFields();
  });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const errorBox = $("#formError");
    const button = form.querySelector('button[type="submit"]');
    errorBox.hidden = true;
    if (!PUBLIC_REGISTRATION_ENABLED) {
      errorBox.textContent = "Registration is currently closed. Please follow the official event updates.";
      errorBox.hidden = false;
      return;
    }
    const segments = selectedSegments();
    const institutionType = $("#fInstitutionType").value;
    const classValue = $("#fClass").value;
    const mode = $("#fParticipationMode").value;
    if (!segments.length) {
      errorBox.textContent = "Choose at least one competition segment.";
      errorBox.hidden = false;
      $('input[name="segments"]').focus();
      return;
    }
    if (segments.includes("Asian Parliamentary Debate") && !(institutionType === "COLLEGE" && ["11","12"].includes(classValue))) {
      errorBox.textContent = "Asian Parliamentary Debate is for college students in Class 11–12 only.";
      errorBox.hidden = false;
      return;
    }
    if (segments.includes("General Knowledge Quiz") && institutionType === "COLLEGE" && !["11","12"].includes(classValue)) {
      errorBox.textContent = "The offline General Knowledge Quiz is for college students in Class 11–12 only.";
      errorBox.hidden = false;
      return;
    }
    const invalid = Array.from(form.elements).find(el => el.willValidate && !el.checkValidity());
    if (invalid) {
      errorBox.textContent = invalid.validationMessage || "Please complete the required fields.";
      errorBox.hidden = false;
      invalid.focus();
      return;
    }
    if (!liveSegmentFees) {
      errorBox.textContent = "Live fees are unavailable. Registration is paused; refresh and try again later.";
      errorBox.hidden = false;
      return;
    }
    const team = {};
    ["teamName","member2","member2Institution","member2Class","member2Section","member2Id","member3","member3Institution","member3Class","member3Section","member3Id"].forEach(key => {
      const field = form.elements.namedItem(key);
      if (field && !field.disabled) team[key] = field.value.trim();
    });
    const payload = {
      name: $("#fName").value.trim(),
      email: $("#fEmail").value.trim(),
      phone: $("#fPhone").value.trim(),
      institution: $("#fInstitution").value.trim(),
      institutionType,
      division: institutionType,
      className: classValue,
      participationMode: mode,
      section: $("#fSection").value.trim(),
      studentId: $("#fStudentId").value.trim(),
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
      const ev = EVENTS.find(item => item.id === ACTIVE_EVENT_ID);
      lastRegistration = {
        name: payload.name,
        eventTitle: ev ? ev.title : "Agnibina – Inter-Wing Debate Competition 2026",
        eventDate: ev ? displayEventDate(ev) : "13–14 December 2026",
        segments,
        fee: formatTaka(Number(result.total_payable)),
        ref: result.reference,
        email: payload.email
      };
      form.reset();
      prepareRegister();
      await loadLivePricing();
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
  if (notice) notice.textContent = "Your registration is saved. Keep your Reference ID and registered email to check your status later.";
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
 const host=$("#publicCommentsList");if(!host)return;
 const roots=items.filter(x=>!x.parent_id).slice().reverse();
 if(!roots.length){host.innerHTML='<p class="muted">No comments yet. Start the discussion with a question.</p>';return;}
 host.innerHTML=roots.map(root=>{
  const replies=items.filter(x=>x.parent_id===root.id);
  const identity=(item)=>'<div class="comment-meta"><strong>'+escapeHtml(item.author_name)+(item.author_role==="staff"?' <span class="team-label">EVENTORA TEAM</span>':'')+'</strong><time>'+escapeHtml(new Date(item.created_at).toLocaleString())+'</time></div>';
  return '<article class="public-comment">'+identity(root)+'<p>'+escapeHtml(root.body)+'</p>'+
   (replies.length?'<div class="comment-replies">'+replies.map(reply=>'<article class="public-reply">'+identity(reply)+'<p>'+escapeHtml(reply.body)+'</p></article>').join("")+'</div>':'')+'</article>';
 }).join("");
}
async function loadPublicComments(triggerButton=null){
 const host=$("#publicCommentsList");if(!host)return;
 const originalLabel=triggerButton?.textContent||"Refresh";
 if(triggerButton){triggerButton.disabled=true;triggerButton.textContent="Refreshing…";}
 host.innerHTML='<p class="muted">Loading discussion…</p>';
 try{
  const items=await supabaseRequest("/rest/v1/eventora_public_comments?select=id,parent_id,author_name,author_role,body,created_at&order=created_at.asc&limit=400");
  renderPublicComments(Array.isArray(items)?items:[]);
 }catch(error){
  host.innerHTML='<p class="muted">Could not load discussion. Please try again.</p>';
  console.error("EVENTORA discussion:",error);
 }finally{
  if(triggerButton){triggerButton.disabled=false;triggerButton.textContent=originalLabel;}
 }
}
function setupCommunity(){
 $("#statusLookupForm")?.addEventListener("submit",lookupRegistrationStatus);
 // Delegation remains active even if the discussion section is rerendered.
 const refreshButton=$("#refreshPublicComments");
 if(refreshButton) refreshButton.addEventListener("click",(event)=>{
  event.preventDefault();
  loadPublicComments(refreshButton);
 });
 window.addEventListener("eventora:refresh-discussion",()=>loadPublicComments());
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
  if (route.name === "home" || route.name === "community") loadPublicComments();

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
  // Event selector population was removed when registration became segment-based.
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