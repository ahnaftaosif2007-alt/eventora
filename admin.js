import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const config = window.EVENTORA_SUPABASE;
const $ = (selector) => document.querySelector(selector);
const loginPanel = $("#loginPanel"), dashboard = $("#dashboard"), message = $("#message");
let supabase = null, records = [], currentRole = null, paymentSubmissions = [];
const selectedRegistrationIds = new Set();

function showMessage(text, type = "") {
  message.textContent = text;
  message.className = "notice" + (type ? " " + type : "");
  message.hidden = !text;
}
function showLoggedOut() { loginPanel.hidden = false; dashboard.hidden = true; $("#staffRequestPanel").hidden = true; }
function showDashboard(email) {
  loginPanel.hidden = true;
  $("#staffRequestPanel").hidden = true;
  dashboard.hidden = false;
  const roleNames = { main_admin: "Main Admin", payment_verifier: "Payment Verifier", staff: "General Staff" };
  $("#signedInAs").textContent = "Signed in as " + email + " · " + (roleNames[currentRole] || "Staff");
  const isMain = currentRole === "main_admin";
  $("#pricingPanel").hidden = !isMain;
  $("#quizAdminPanel").hidden = !isMain;
  $("#staffAccessPanel").hidden = !isMain;
  $("#paymentPanel").hidden = true;
  $("#paymentAuditPanel").hidden = true;
  $("#navEventSettings").hidden = !isMain;
  $("#navQuizControl").hidden = !isMain;
  $("#navAccessControl").hidden = !isMain;
  $("#recentlyDeletedToggle").hidden = !isMain;
  $("#recentlyDeletedPanel").hidden = true;
  $("#recentlyDeletedToggle").setAttribute("aria-expanded", "false");
}
async function isAdministrator() {
  const { data, error } = await supabase.rpc("is_eventora_admin");
  if (error) throw error;
  if (data !== true) return false;
  const { data: role, error: roleError } = await supabase.rpc("eventora_my_role");
  if (roleError) throw roleError;
  currentRole = role;
  return ["main_admin", "payment_verifier", "staff"].includes(role);
}
async function showStaffRequest(user) {
  loginPanel.hidden = true;
  dashboard.hidden = true;
  $("#staffRequestPanel").hidden = false;
  $("#staffRequestName").value = user.user_metadata?.full_name || "";
  const form = $("#staffRequestForm");
  const status = $("#staffRequestStatus");
  const { data, error } = await supabase.rpc("eventora_get_my_staff_application");
  if (error) throw error;
  if (data?.exists) {
    form.hidden = true;
    status.hidden = false;
    if (data.status === "pending") status.textContent = "Staff ID: " + data.staff_id + " · Your request is awaiting Main Admin review.";
    else if (data.status === "approved") status.textContent = "Staff ID: " + data.staff_id + " · Your previous request was approved, but this account currently has no active access. Contact Main Admin.";
    else status.textContent = "Staff ID: " + data.staff_id + " · Your request was not approved. Contact Main Admin if you need another review.";
  } else {
    form.hidden = false;
    status.hidden = true;
  }
}
async function guardSession() {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error) throw error;
  if (!session) { showLoggedOut(); return; }
  const { data: role, error: roleError } = await supabase.rpc("eventora_my_role");
  if (roleError) throw roleError;
  currentRole = role;
  if (!role) { await showStaffRequest(session.user); return; }
  if (!(await isAdministrator())) {
    await supabase.auth.signOut();
    showLoggedOut();
    showMessage("This account is not authorised for the organizer dashboard.", "error");
    return;
  }
  showDashboard(session.user.email || "Administrator");
  await loadRegistrations();
  await loadDiscussion();
  if (["main_admin", "payment_verifier"].includes(currentRole)) await loadPaymentQueue();
  if (currentRole === "main_admin") await loadQuizAdmin();
  if (currentRole === "main_admin") { await loadStaffRoles(); await loadStaffApplications(); await loadPaymentAudit(); }
}
function formatDate(value) {
  if (!value) return "—";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}
function formatTaka(value) {
  const amount = Number(value);
  return Number.isFinite(amount) ? "৳" + amount.toLocaleString("en-BD") : "—";
}
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));
}
function detailList(r) {
  const data = r.registration_data || {};
  const team = data.team || {};
  const lines = [
    ["School / College category", data.institutionType || r.division || "—"],
    ["WING", data.wing || r.institution || "—"],
    ["Phone Number", r.phone_number || data.phone || "—"],
    ["WhatsApp Number", data.whatsappNumber || "—"],
    ["Quiz participation", data.participationMode || "—"],
    ["Class", data.className ? "Class " + data.className : ""],
    ["Section", data.section],
    ["Student ID", data.studentId],
    ["Selected segments", (r.selected_segments || data.segments || []).join(", ") || "—"],
    ["AP team name", team.teamName],
    ["AP member 2", team.member2],
    ["AP member 2 institution", team.member2Institution],
    ["AP member 2 class", team.member2Class],
    ["AP member 2 section", team.member2Section],
    ["AP member 2 student ID", team.member2Id],
    ["AP member 3", team.member3],
    ["AP member 3 institution", team.member3Institution],
    ["AP member 3 class", team.member3Class],
    ["AP member 3 section", team.member3Section],
    ["AP member 3 student ID", team.member3Id],
    ["Mystery Case partner", team.mysteryMate]
  ].filter(([, value]) => value !== undefined && value !== null && value !== "");
  return lines.map(([label, value]) =>
    '<div class="registration-detail-line"><strong>' + escapeHtml(label) + ':</strong> ' + escapeHtml(value) + '</div>'
  ).join("");
}
function updateCounts(list) {
  $("#totalCount").textContent = list.length;
  $("#pendingCount").textContent = list.filter(r => r.status === "pending").length;
  $("#approvedCount").textContent = list.filter(r => r.status === "approved").length;
  $("#rejectedCount").textContent = list.filter(r => r.status === "rejected").length;
}
function renderRows() {
  const query = $("#search").value.trim().toLowerCase();
  const status = $("#statusFilter").value;
  const filtered = records.filter(r => {
    const segments = (r.selected_segments || []).join(" ");
    const haystack = [r.reference, r.participant_name, r.email, r.phone_number, (r.registration_data || {}).whatsappNumber, r.event_name, r.institution, r.team_name, r.division, segments].join(" ").toLowerCase();
    return (!query || haystack.includes(query)) && (status === "all" || r.status === status);
  });
  const tbody = $("#registrationRows");
  if (!filtered.length) {
    tbody.innerHTML = '<tr><td colspan="12" class="empty">No registration records found.</td></tr>';
  } else {
    tbody.innerHTML = filtered.map(r => `<tr>
      <td>${currentRole === "main_admin" ? '<input type="checkbox" class="record-select" data-record-select="' + escapeHtml(r.id) + '" aria-label="Select registration ' + escapeHtml(r.reference) + '" ' + (selectedRegistrationIds.has(r.id) ? "checked" : "") + '>' : "—"}</td>
      <td><strong>${escapeHtml(r.participant_name || "Name unavailable")}</strong><br><span class="muted">${escapeHtml(r.email)}</span><br><span class="muted">Phone: ${escapeHtml(r.phone_number || "Not provided")}</span><br><span class="muted">WhatsApp: ${escapeHtml((r.registration_data || {}).whatsappNumber || "Not provided")}</span></td>
      <td><strong>${escapeHtml(r.reference)}</strong></td>
      <td><strong>${escapeHtml(r.participant_id || "Not issued")}</strong><br><span class="muted">${r.checked_in_at ? "Checked in · " + escapeHtml(formatDate(r.checked_in_at)) : "Not checked in"}</span></td>
      <td><div class="event-name-stack"><strong>Agnibina</strong><span>Inter Wing</span><span>Debate Competition</span><span>2026</span></div></td>
      <td><strong>${escapeHtml((r.selected_segments || []).join(", ") || "—")}</strong><br><span class="muted">Division: ${escapeHtml(r.division || (r.registration_data || {}).institutionType || "—")}</span><br><span class="muted">Wing: ${escapeHtml(r.institution || (r.registration_data || {}).wing || "—")}</span></td>
      <td><details><summary>View details</summary><div class="registration-detail-box">${detailList(r)}</div></details></td>
      <td><strong>${formatTaka(r.total_payable)}</strong><br><span class="muted">Subtotal ${formatTaka(r.fee_subtotal)} · Discount ${formatTaka(r.discount_amount)}</span><br><span class="muted">${escapeHtml(r.discount_type || "none")}</span></td>
      <td>${escapeHtml(formatDate(r.created_at))}</td>
      <td><span class="pill ${escapeHtml(r.status)}">${escapeHtml(r.status)}</span>${r.decision_email_sent_at && r.decision_email_sent_status === r.status ? '<br><span class="muted">Decision email sent</span>' : ''}${currentRole === "main_admin" ? '<br><div class="row-actions"><select aria-label="New status" data-status-id="' + escapeHtml(r.id) + '"><option value="pending" ' + (r.status === "pending" ? "selected" : "") + '>Pending</option><option value="approved" ' + (r.status === "approved" ? "selected" : "") + '>Approved</option><option value="rejected" ' + (r.status === "rejected" ? "selected" : "") + '>Rejected</option></select><input class="reason-input" type="text" maxlength="500" placeholder="Reason if rejected" aria-label="Rejection reason" data-reason-id="' + escapeHtml(r.id) + '" value="' + escapeHtml(r.rejection_reason || "") + '"><button type="button" data-save-id="' + escapeHtml(r.id) + '">Save</button>' + '<button type="button" data-delete-id="' + escapeHtml(r.id) + '">Delete</button></div>' : ''}</td>
      <td><div class="contact-status-control"><select data-contact-status-id="${escapeHtml(r.id)}" aria-label="Contact status"><option value="contact_pending" ${(r.contact_status || "contact_pending") === "contact_pending" ? "selected" : ""}>Contact Pending</option><option value="contacted" ${r.contact_status === "contacted" ? "selected" : ""}>Contacted</option></select><button type="button" data-save-contact-id="${escapeHtml(r.id)}">Save</button></div></td>
      <td>${paymentCellForRegistration(r)}</td>
    </tr>`).join("");
  }
  $("#recordCount").textContent = `Showing ${filtered.length} of ${records.length} records`;
  updateBulkSelectionUI(filtered);
  updateCounts(records);
}
function canReviewPayments() {
  return ["main_admin", "payment_verifier"].includes(currentRole);
}
function paymentCellForRegistration(registration) {
  if (!canReviewPayments()) return "<span class='muted'>Payment details restricted</span>";
  const item = paymentSubmissions.find(p => p.registration_reference === registration.reference);
  if (!item) return "<span class='muted'>Not submitted</span>";
  const status = item.payment_status || "submitted";
  const label = status === "submitted" ? "Awaiting review" : status;
  const cls = status === "verified" ? "approved" : status === "rejected" ? "rejected" : "pending";
  const actions = status === "submitted"
    ? "<div class='payment-actions inline-payment-actions'><input type='text' maxlength='500' placeholder='Reason if rejecting' data-payment-note='" + escapeHtml(item.submission_id) + "'><button class='button primary' type='button' data-payment-decision='verified' data-payment-id='" + escapeHtml(item.submission_id) + "'>Verify</button><button class='button secondary' type='button' data-payment-decision='rejected' data-payment-id='" + escapeHtml(item.submission_id) + "'>Reject</button></div>"
    : "";
  return "<span class='pill " + cls + "'>" + escapeHtml(label) + "</span><br><strong>" + formatTaka(item.amount) + "</strong><br><span class='muted'>" + escapeHtml(item.payment_method || "Payment") + "</span>" +
    (item.transaction_reference ? "<br><code>" + escapeHtml(item.transaction_reference) + "</code>" : "") +
    (item.reviewer_note ? "<br><span class='muted'>" + escapeHtml(item.reviewer_note) + "</span>" : "") + actions;
}

function renderPaymentQueue(items) {
  paymentSubmissions = items || [];
  renderRows();
  const body = $("#paymentRows");
  if (!body) return;
  if (!items.length) {
    body.innerHTML = '<tr><td colspan="8" class="empty">No payment submissions yet.</td></tr>';
    $("#paymentRecordCount").textContent = "0 payment submissions";
    return;
  }
  body.innerHTML = items.map(item => {
    const pending = item.payment_status === "submitted";
    const actions = pending
      ? '<div class="payment-actions"><input type="text" maxlength="500" placeholder="Reason required if rejecting" aria-label="Review note" data-payment-note="' + escapeHtml(item.submission_id) + '"><button class="button primary" type="button" data-payment-decision="verified" data-payment-id="' + escapeHtml(item.submission_id) + '">Verify</button><button class="button secondary" type="button" data-payment-decision="rejected" data-payment-id="' + escapeHtml(item.submission_id) + '">Reject</button></div>'
      : '<span class="pill ' + (item.payment_status === "verified" ? "approved" : "rejected") + '">' + escapeHtml(item.payment_status) + '</span>';
    return '<tr><td><strong>' + escapeHtml(item.registration_reference) + '</strong><br><span class="muted">' + escapeHtml(item.participant_name) + '</span></td>' +
      '<td>' + escapeHtml(item.event_name) + '</td><td>' + escapeHtml(item.payment_method) + (item.participant_note ? '<br><span class="muted">' + escapeHtml(item.participant_note) + '</span>' : "") + '</td>' +
      '<td><code>' + escapeHtml(item.transaction_reference || "No transaction reference (cash / physical)") + '</code></td>' +
      '<td><strong>' + formatTaka(item.amount) + '</strong><br><span class="muted">Expected ' + formatTaka(item.total_payable) + '</span></td>' +
      '<td>' + escapeHtml(formatDate(item.submitted_at)) + '</td><td>' + escapeHtml(item.reviewer_note || "—") + '</td><td>' + actions + '</td></tr>';
  }).join("");
  $("#paymentRecordCount").textContent = items.length + " payment submission(s)";
}
async function loadPaymentQueue() {
  if (!canReviewPayments()) return;
  const body = $("#paymentRows");
  if (body) body.innerHTML = '<tr><td colspan="8" class="empty">Loading payment queue…</td></tr>';
  const { data, error } = await supabase.rpc("eventora_get_payment_queue");
  if (error) {
    body.innerHTML = '<tr><td colspan="8" class="empty">Unable to load payment queue.</td></tr>';
    showMessage("Could not load payment queue: " + error.message, "error");
    return;
  }
  renderPaymentQueue(data || []);
}
async function handlePaymentReview(event) {
  const button = event.target.closest("[data-payment-decision]");
  if (!button || !canReviewPayments()) return;
  const decision = button.dataset.paymentDecision;
  const id = button.dataset.paymentId;
  const noteInput = document.querySelector('[data-payment-note="' + CSS.escape(id) + '"]');
  const note = noteInput?.value.trim() || null;
  if (decision === "rejected" && !note) {
    showMessage("Add a short reason before rejecting a payment.", "warning");
    noteInput?.focus();
    return;
  }
  if (!window.confirm("Confirm payment " + decision + "?")) return;
  button.disabled = true;
  const rowActions = button.closest(".payment-actions");
  rowActions?.querySelectorAll("button").forEach((control) => { control.disabled = true; });
  try {
    const { error } = await supabase.rpc("eventora_review_payment", {
      p_submission_id: id,
      p_decision: decision,
      p_note: note
    });
    if (error) throw error;
    showMessage("Payment marked as " + decision + ".", "success");
    await loadPaymentQueue();
    await loadRegistrations();
  } catch (error) {
    showMessage("Payment review failed: " + (error.message || "Network error. Please try again."), "error");
    rowActions?.querySelectorAll("button").forEach((control) => { control.disabled = false; });
  }
}
async function loadPaymentAudit() {
  if (currentRole !== "main_admin") return;
  const body = $("#paymentAuditRows");
  if (!body) return;
  body.innerHTML = '<tr><td colspan="5" class="empty">Loading audit log…</td></tr>';
  const { data, error } = await supabase.from("eventora_payment_audit")
    .select("id,submission_id,actor_user_id,action,note,created_at")
    .order("created_at", { ascending: false }).limit(200);
  if (error) {
    body.innerHTML = '<tr><td colspan="5" class="empty">Unable to load audit log.</td></tr>';
    showMessage("Could not load payment audit log: " + error.message, "error");
    return;
  }
  const items = data || [];
  body.innerHTML = items.length ? items.map(item =>
    '<tr><td><span class="pill ' + (item.action === "verified" ? "approved" : item.action === "rejected" ? "rejected" : "pending") + '">' + escapeHtml(item.action) + '</span></td>' +
    '<td><code>' + escapeHtml(item.submission_id) + '</code></td>' +
    '<td><code>' + escapeHtml(item.actor_user_id || "Participant / system") + '</code></td>' +
    '<td>' + escapeHtml(item.note || "—") + '</td><td>' + escapeHtml(formatDate(item.created_at)) + '</td></tr>'
  ).join("") : '<tr><td colspan="5" class="empty">No payment audit entries yet.</td></tr>';
  $("#paymentAuditCount").textContent = items.length + " audit entr" + (items.length === 1 ? "y" : "ies") + " (latest 200)";
}
function updateBulkSelectionUI(filteredRecords) {
  const panel = $("#bulkActions"); if (!panel) return;
  panel.hidden = currentRole !== "main_admin"; if (currentRole !== "main_admin") return;
  const visibleIds = filteredRecords.map(r => r.id), selectedVisible = visibleIds.filter(id => selectedRegistrationIds.has(id)).length;
  const master = $("#selectAllRecords");
  if (master) { master.checked = visibleIds.length > 0 && selectedVisible === visibleIds.length; master.indeterminate = selectedVisible > 0 && selectedVisible < visibleIds.length; master.disabled = visibleIds.length === 0; }
  $("#selectedRecordCount").textContent = selectedRegistrationIds.size + " selected";
  $("#bulkDeleteRecords").disabled = selectedRegistrationIds.size === 0;
}
function handleRecordSelectionChange(event) {
  const checkbox = event.target.closest("[data-record-select]"); if (!checkbox || currentRole !== "main_admin") return;
  if (checkbox.checked) selectedRegistrationIds.add(checkbox.dataset.recordSelect); else selectedRegistrationIds.delete(checkbox.dataset.recordSelect);
  renderRows();
}
function handleSelectAllRecords(event) {
  if (currentRole !== "main_admin") return;
  const query = $("#search").value.trim().toLowerCase(), status = $("#statusFilter").value;
  const visible = records.filter(r => { const segments=(r.selected_segments||[]).join(" "); const haystack=[r.reference,r.participant_name,r.email,r.phone_number,r.event_name,r.institution,r.team_name,r.division,segments].join(" ").toLowerCase(); return (!query||haystack.includes(query))&&(status==="all"||r.status===status); });
  visible.forEach(r => event.target.checked ? selectedRegistrationIds.add(r.id) : selectedRegistrationIds.delete(r.id)); renderRows();
}
async function handleBulkDelete() {
  if (currentRole !== "main_admin") return;
  const ids=Array.from(selectedRegistrationIds); if(!ids.length)return;
  if(!window.confirm("Move "+ids.length+" selected registration record(s) to Recently Deleted? You can restore them later."))return;
  const button=$("#bulkDeleteRecords");button.disabled=true;button.textContent="Deleting…";
  try {
    const {data,error}=await supabase.rpc("eventora_bulk_delete_registrations",{p_registration_ids:ids});if(error)throw error;
    if(!data?.success)throw new Error("Bulk deletion was not confirmed by the database.");
    selectedRegistrationIds.clear();showMessage(data.deleted_count+" registration record(s) deleted.","success");
    await loadRegistrations();if(!$("#recentlyDeletedPanel").hidden)await loadTrash();if(canReviewPayments())await loadPaymentQueue();await loadPaymentAudit();
  } catch(error){showMessage("Bulk delete failed: "+(error.message||"Please try again."),"error");button.disabled=false;button.textContent="Delete selected";}
}
async function loadRegistrations() {
  $("#registrationRows").innerHTML = '<tr><td colspan="13" class="empty">Loading records…</td></tr>';
  const columns = "id,reference,participant_id,checked_in_at,participant_name,email,phone_number,institution,event_name,team_name,status,rejection_reason,decision_email_sent_at,decision_email_sent_status,created_at,division,selected_segments,registration_data,membership_fee,fee_subtotal,discount_type,discount_rate,discount_amount,total_payable,contact_status";
  const { data, error } = await supabase.from("registrations").select(columns).eq("is_test", false).is("deleted_at", null).order("created_at", { ascending: false }).limit(500);
  if (error) {
    showMessage("Could not load registrations: " + error.message, "error");
    $("#registrationRows").innerHTML = '<tr><td colspan="13" class="empty">Unable to load records. Check the database setup and access policies.</td></tr>';
    return;
  }
  records = data || [];
  renderRows();
  showMessage(records.length ? "" : "Your dashboard is ready. No registrations have been added yet.");
}

async function loadTrash() {
  if (currentRole !== "main_admin") return;
  const body = $("#trashRows");
  if (!body) return;
  body.innerHTML = '<tr><td colspan="5" class="empty">Loading Recently Deleted…</td></tr>';
  const { data, error } = await supabase.from("registrations")
    .select("id,reference,participant_name,email,status,deleted_at")
    .eq("is_test", false)
    .not("deleted_at", "is", null)
    .order("deleted_at", { ascending: false }).limit(500);
  if (error) {
    body.innerHTML = '<tr><td colspan="5" class="empty">Could not load Recently Deleted.</td></tr>';
    showMessage("Could not load Recently Deleted: " + error.message, "error");
    return;
  }
  const items = data || [];
  body.innerHTML = items.length ? items.map(item =>
    '<tr><td><strong>' + escapeHtml(item.reference) + '</strong></td>' +
    '<td>' + escapeHtml(item.participant_name) + '<br><span class="muted">' + escapeHtml(item.email) + '</span></td>' +
    '<td><span class="pill ' + escapeHtml(item.status) + '">' + escapeHtml(item.status) + '</span></td>' +
    '<td>' + escapeHtml(formatDate(item.deleted_at)) + '</td>' +
    '<td><div class="trash-actions"><button class="button secondary" type="button" data-restore-registration="' + escapeHtml(item.id) + '">Restore</button>' +
    '<button class="button danger" type="button" data-permanent-delete-registration="' + escapeHtml(item.id) + '">Delete permanently</button></div></td></tr>'
  ).join("") : '<tr><td colspan="5" class="empty">Recently Deleted is empty.</td></tr>';
  $("#trashRecordCount").textContent = items.length + " deleted registration record(s)";
}
async function handleTrashClick(event) {
  if (currentRole !== "main_admin") return;
  const restore = event.target.closest("[data-restore-registration]");
  const remove = event.target.closest("[data-permanent-delete-registration]");
  if (restore) {
    restore.disabled = true;
    try {
      const { data, error } = await supabase.rpc("eventora_restore_registration", { p_registration_id: restore.dataset.restoreRegistration });
      if (error) throw error;
      showMessage("Registration " + data.reference + " restored.", "success");
      await loadTrash(); await loadRegistrations();
    } catch (error) {
      showMessage("Restore failed: " + (error.message || "Please try again."), "error");
      restore.disabled = false;
    }
    return;
  }
  if (remove) {
    if (!window.confirm("PERMANENTLY DELETE this registration, its payment submissions and audit history, Participant IDs and email logs? This cannot be undone.")) return;
    remove.disabled = true;
    try {
      const { data, error } = await supabase.rpc("eventora_permanently_delete_registration", { p_registration_id: remove.dataset.permanentDeleteRegistration });
      if (error) throw error;
      showMessage("Registration " + data.reference + " permanently deleted.", "success");
      await loadTrash(); await loadRegistrations();
      if (canReviewPayments()) await loadPaymentQueue();
      if (currentRole === "main_admin") await loadPaymentAudit();
    } catch (error) {
      showMessage("Permanent deletion failed: " + (error.message || "Please try again."), "error");
      remove.disabled = false;
    }
  }
}

async function handlePasswordRecovery() {
  const email = $("#email").value.trim();
  if (!email) {
    showMessage("Enter your account email first, then choose Forgot password.", "warning");
    $("#email").focus();
    return;
  }
  const button = $("#forgotPassword");
  button.disabled = true;
  showMessage("Sending a secure password reset email…");
  try {
    const redirectTo = new URL("reset-password.html", window.location.href).toString();
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) throw error;
    showMessage("If the account is registered, a password reset email has been sent. Open the newest email and follow its link.", "success");
  } catch (error) {
    showMessage(error.message || "Could not send the password reset email.", "error");
  } finally {
    button.disabled = false;
  }
}
async function handleLogin(event) {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  button.textContent = "Signing in…";
  showMessage("");
  try {
    const { error } = await supabase.auth.signInWithPassword({ email: $("#email").value.trim(), password: $("#password").value });
    if (error) throw error;
    await guardSession();
  } catch (error) {
    showMessage(error.message || "Sign-in failed.", "error");
  } finally {
    button.disabled = false;
    button.textContent = "Sign in securely";
  }
}
function showRoleMessage(text, type = "") {
  const el = $("#staffRoleMessage");
  if (!el) return;
  el.textContent = text;
  el.className = "notice" + (type ? " " + type : "");
  el.hidden = !text;
}
async function handleStaffSignup(event) {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  showMessage("");
  try {
    const { data, error } = await supabase.auth.signUp({
      email: $("#signupEmail").value.trim(),
      password: $("#signupPassword").value,
      options: {
        data: { full_name: $("#signupName").value.trim() },
        emailRedirectTo: new URL("admin.html", window.location.href).toString()
      }
    });
    if (error) throw error;
    if (data.session) {
      showMessage("Account created. Submit the staff access request below.", "success");
      await guardSession();
    } else {
      $("#staffOtpEmail").value = $("#signupEmail").value.trim();
      $("#staffOtpForm").hidden = false;
      showMessage("Account created. Enter the verification code sent to your email.", "success");
    }
    $("#staffSignupForm").reset();
  } catch (error) {
    showMessage(error.message || "Could not create the staff account.", "error");
  } finally {
    button.disabled = false;
  }
}
async function handleStaffOtp(event) {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  try {
    const { error } = await supabase.auth.verifyOtp({
      email: $("#staffOtpEmail").value.trim(),
      token: $("#staffOtpCode").value.trim(),
      type: "email"
    });
    if (error) throw error;
    $("#staffOtpForm").hidden = true;
    showMessage("Email verified. Submit your Staff ID request below.", "success");
    await guardSession();
  } catch (error) {
    showMessage(error.message || "Email verification failed. Check the code and try again.", "error");
  } finally {
    button.disabled = false;
  }
}
async function handleStaffRequest(event) {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  try {
    const { data, error } = await supabase.rpc("eventora_request_staff_access", {
      p_full_name: $("#staffRequestName").value.trim()
    });
    if (error) throw error;
    $("#staffRequestForm").hidden = true;
    const status = $("#staffRequestStatus");
    status.hidden = false;
    status.textContent = "Staff ID: " + data.staff_id + " · Request submitted. Main Admin approval is pending.";
  } catch (error) {
    showMessage(error.message || "Could not submit the staff access request.", "error");
  } finally {
    button.disabled = false;
  }
}
async function loadStaffApplications() {
  const body = $("#staffApplicationRows");
  if (!body) return;
  const { data, error } = await supabase.rpc("eventora_get_staff_applications");
  if (error) {
    body.innerHTML = '<tr><td colspan="4" class="empty">Could not load staff applications.</td></tr>';
    showRoleMessage(error.message, "error");
    return;
  }
  const items = data || [];
  body.innerHTML = items.length ? items.map(item => {
    const actions = item.status === "pending"
      ? '<div class="payment-actions"><button class="button primary" type="button" data-staff-application="' + escapeHtml(item.application_id) + '" data-staff-decision="staff">Approve Staff</button><button class="button secondary" type="button" data-staff-decision="payment_verifier" data-staff-application="' + escapeHtml(item.application_id) + '">Approve Verifier</button><button class="button secondary" type="button" data-staff-decision="rejected" data-staff-application="' + escapeHtml(item.application_id) + '">Reject</button></div>'
      : '<span class="pill">' + escapeHtml(item.status) + '</span>';
    return '<tr><td><strong>' + escapeHtml(item.staff_id) + '</strong></td><td>' + escapeHtml(item.full_name) + '<br><span class="muted">' + escapeHtml(item.email) + '</span></td><td>' + escapeHtml(formatDate(item.created_at)) + '</td><td>' + actions + '</td></tr>';
  }).join("") : '<tr><td colspan="4" class="empty">No staff applications yet.</td></tr>';
}
async function handleStaffApplicationClick(event) {
  const button = event.target.closest("[data-staff-application]");
  if (!button || currentRole !== "main_admin") return;
  const decision = button.dataset.staffDecision;
  const role = decision === "rejected" ? null : decision;
  const note = decision === "rejected" ? (window.prompt("Optional reason for rejection:") || null) : null;
  if (!window.confirm(decision === "rejected" ? "Reject this staff request?" : "Approve this staff member as " + (role === "staff" ? "General Staff" : "Payment Verifier") + "?")) return;
  button.disabled = true;
  try {
    const { error } = await supabase.rpc("eventora_review_staff_application", {
      p_application_id: button.dataset.staffApplication,
      p_decision: decision === "rejected" ? "rejected" : "approved",
      p_role: role,
      p_note: note
    });
    if (error) throw error;
    showRoleMessage("Staff application updated.");
    await loadStaffApplications();
    await loadStaffRoles();
  } catch (error) {
    showRoleMessage(error.message || "Could not review staff application.", "error");
    button.disabled = false;
  }
}
async function loadStaffRoles() {
  const body = $("#staffRoleRows");
  if (!body) return;
  const { data, error } = await supabase.from("eventora_user_roles")
    .select("user_id,role,active,created_at").order("created_at", { ascending: true });
  if (error) {
    body.innerHTML = '<tr><td colspan="3" class="empty">Could not load staff roles.</td></tr>';
    showRoleMessage("Could not load staff access: " + error.message, "error");
    return;
  }
  const rows = (data || []).filter(item => item.role !== "main_admin");
  body.innerHTML = rows.length ? rows.map(item =>
    '<tr><td><code>' + escapeHtml(item.user_id) + '</code></td><td>' +
    escapeHtml(item.role.replaceAll("_", " ")) + '</td><td><span class="pill ' +
    (item.active ? "approved" : "rejected") + '">' + (item.active ? "Active" : "Disabled") +
    '</span></td></tr>').join("") :
    '<tr><td colspan="3" class="empty">No staff accounts assigned yet.</td></tr>';
}
async function saveStaffRole(event) {
  event.preventDefault();
  const button = $("#saveStaffRole");
  button.disabled = true;
  showRoleMessage("");
  try {
    const { error } = await supabase.rpc("eventora_assign_role", {
      p_user_id: $("#staffUserId").value.trim(),
      p_role: $("#staffRole").value
    });
    if (error) throw error;
    showRoleMessage("Staff access updated.");
    $("#staffUserId").value = "";
    await loadStaffRoles();
  } catch (error) {
    showRoleMessage(error.message || "Could not update staff access.", "error");
  } finally {
    button.disabled = false;
  }
}

async function loadDiscussion() {
 const host=$("#discussionAdminList");if(!host||!supabase)return;host.innerHTML='<p class="muted">Loading public discussion…</p>';
 const {data,error}=await supabase.from("eventora_public_comments").select("id,parent_id,author_name,author_role,body,is_hidden,created_at").order("created_at",{ascending:true}).limit(400);
 if(error){host.innerHTML='<p class="muted">Could not load discussion: '+escapeHtml(error.message)+'</p>';return;}
 const items=data||[],roots=items.filter(x=>!x.parent_id);
 if(!roots.length){host.innerHTML='<p class="muted">No public comments yet.</p>';return;}
 host.innerHTML=roots.map(root=>{
  const replies=items.filter(x=>x.parent_id===root.id);
  return '<article class="discussion-admin-item '+(root.is_hidden?'is-hidden':'')+'"><div class="comment-meta"><strong>'+escapeHtml(root.author_name)+'</strong>'+'<time>'+escapeHtml(formatDate(root.created_at))+'</time><span class="pill '+(root.is_hidden?'rejected':'approved')+'">'+(root.is_hidden?'Hidden':'Public')+'</span></div><p>'+escapeHtml(root.body)+'</p>'+
  replies.map(reply=>'<div class="discussion-admin-reply"><div class="comment-meta"><strong>'+escapeHtml(reply.author_name)+'</strong>'+'<time>'+escapeHtml(formatDate(reply.created_at))+'</time></div><p>'+escapeHtml(reply.body)+'</p><button class="button danger" type="button" data-discussion-delete="'+escapeHtml(reply.id)+'">Delete reply</button></div>').join('')+
  '<div class="discussion-admin-actions"><input type="text" maxlength="1200" placeholder="Reply publicly to this comment…" data-discussion-reply-input="'+escapeHtml(root.id)+'"><button class="button primary" type="button" data-discussion-reply="'+escapeHtml(root.id)+'">Reply</button><button class="button secondary" type="button" data-discussion-hide="'+escapeHtml(root.id)+'" data-hidden="'+String(root.is_hidden)+'">'+(root.is_hidden?'Restore':'Hide')+'</button><button class="button danger" type="button" data-discussion-delete="'+escapeHtml(root.id)+'">Delete</button></div></article>';
 }).join('');
}
async function handleDiscussionClick(event) {
 const reply=event.target.closest("[data-discussion-reply]"),hide=event.target.closest("[data-discussion-hide]"),del=event.target.closest("[data-discussion-delete]");
 if(reply){
  const id=reply.dataset.discussionReply,input=document.querySelector('[data-discussion-reply-input="'+CSS.escape(id)+'"]'),body=input?.value.trim();
  if(!body){showMessage("Write a reply first.","warning");input?.focus();return;}
  reply.disabled=true;
  try{const {data,error}=await supabase.functions.invoke("eventora-send-email",{body:{action:"post_comment",body,parent_id:id,honeypot:""}});if(error)throw error;if(data?.error)throw new Error(data.error);showMessage("Your public reply has been posted.","success");await loadDiscussion();}
  catch(error){showMessage("Reply failed: "+(error.message||"Please try again."),"error");reply.disabled=false;}
  return;
 }
 if(del){
  if(!window.confirm("Permanently delete this comment and all its replies?")) return;
  del.disabled=true;
  try{const {data,error}=await supabase.from("eventora_public_comments").delete().eq("id",del.dataset.discussionDelete).select("id");if(error)throw error;if(!Array.isArray(data)||data.length===0)throw new Error("No comment was deleted. Your account may not have permission, or the comment is already gone. Refresh the discussion and try again.");showMessage("Comment and its replies deleted.","success");await loadDiscussion();}
  catch(error){showMessage("Comment deletion failed: "+(error.message||"Please try again."),"error");del.disabled=false;}
  return;
 }
 if(hide){
  hide.disabled=true;try{const hidden=hide.dataset.hidden==="true";const {error}=await supabase.from("eventora_public_comments").update({is_hidden:!hidden}).eq("id",hide.dataset.discussionHide);if(error)throw error;showMessage(hidden?"Comment restored.":"Comment hidden from the public.","success");await loadDiscussion();}
  catch(error){showMessage("Moderation failed: "+(error.message||"Please try again."),"error");hide.disabled=false;}
 }
}

async function handleTableClick(event) {
  if (event.target.closest("[data-payment-decision]")) { await handlePaymentReview(event); return; }
  const contactButton = event.target.closest("[data-save-contact-id]");
  if (contactButton) {
    const id = contactButton.dataset.saveContactId;
    const select = document.querySelector('[data-contact-status-id="' + CSS.escape(id) + '"]');
    if (!select) return;
    contactButton.disabled = true;
    try {
      const { error } = await supabase.rpc("eventora_set_contact_status", { p_registration_id: id, p_contact_status: select.value });
      if (error) throw error;
      showMessage("Contact status updated.", "success");
      await loadRegistrations();
    } catch (error) {
      showMessage("Could not update contact status: " + (error.message || "Please try again."), "error");
      contactButton.disabled = false;
    }
    return;
  }
  if (currentRole !== "main_admin") return;
  const deleteButton = event.target.closest("[data-delete-id]");
  if (deleteButton) {
    const id = deleteButton.dataset.deleteId;
    if (!window.confirm("Move this registration to Recently Deleted? You can restore it later.")) return;
    deleteButton.disabled = true;
    try {
      const { data, error } = await supabase.rpc("eventora_delete_registration", { p_registration_id: id });
      if (error) throw error;
      showMessage("Registration " + data.reference + " deleted.", "success");
      await loadRegistrations(); if (!$("#recentlyDeletedPanel").hidden) await loadTrash();
      if (canReviewPayments()) await loadPaymentQueue();
      if (currentRole === "main_admin") await loadPaymentAudit();
    } catch (error) {
      showMessage("Delete failed: " + (error.message || "Please try again."), "error");
      deleteButton.disabled = false;
    }
    return;
  }
  const button = event.target.closest("[data-save-id]");
  if (!button) return;
  const id = button.dataset.saveId;
  const select = document.querySelector(`[data-status-id="${CSS.escape(id)}"]`);
  if (!select) return;
  button.disabled = true;
  const reasonInput = document.querySelector('[data-reason-id="' + CSS.escape(id) + '"]');
  const reason = reasonInput?.value.trim() || null;
  if (select.value === "rejected" && !reason) {
    showMessage("Write a rejection reason before rejecting this registration.", "warning");
    reasonInput?.focus(); button.disabled = false; return;
  }
  try {
    const { error } = await supabase.from("registrations").update({
      status: select.value, rejection_reason: select.value === "rejected" ? reason : null,
      decision_email_sent_at: null, decision_email_sent_status: null
    }).eq("id", id);
    if (error) throw error;
    showMessage("Registration status updated.");
    await loadRegistrations();
  } catch (error) {
    showMessage("Update failed: " + error.message, "error");
  } finally {
    button.disabled = false;
  }
}

function toLocalDateTime(value) {
  if (!value) return "";
  const d = new Date(value);
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0,16);
}
async function loadQuizAdmin() {
  if (currentRole !== "main_admin") return;
  const {data:settings,error:settingsError}=await supabase.from("eventora_quiz_settings").select("*").eq("id",1).maybeSingle();
  if(settingsError) { showMessage("Could not load quiz settings: "+settingsError.message,"error"); return; }
  if(settings){
    $("#quizEnabled").checked=settings.is_enabled;
    $("#quizStartsAt").value=toLocalDateTime(settings.starts_at);
    $("#quizEndsAt").value=toLocalDateTime(settings.ends_at);
    $("#quizDuration").value=settings.duration_minutes;
    $("#quizInstructions").value=settings.instructions||"";
    $("#quizResultsPublished").checked=settings.results_published;
  }
  await loadQuizQuestions();
  await loadQuizResults();
}
async function loadQuizQuestions(){
  const body=$("#quizQuestionRows");if(!body)return;
  const [{data,error},{count:attemptCount},{data:quizSettings}]=await Promise.all([
    supabase.from("eventora_quiz_questions").select("id,question_text,options,correct_option,points,sort_order,is_active").order("sort_order").order("created_at"),
    supabase.from("eventora_quiz_attempts").select("id",{count:"exact",head:true}),
    supabase.from("eventora_quiz_settings").select("is_enabled").eq("id",1).maybeSingle()
  ]);
  if(error){body.innerHTML='<tr><td colspan="6" class="empty">Unable to load questions.</td></tr>';showMessage("Question bank: "+error.message,"error");return;}
  const locked=(attemptCount||0)>0||quizSettings?.is_enabled;
  $("#quizQuestionCount").textContent="("+data.length+" / 10 questions)"+(locked?" · locked":"");
  body.innerHTML=data.length?data.map((q,i)=>'<tr><td>'+(i+1)+'</td><td>'+escapeHtml(q.question_text)+'</td><td>'+q.options.map((o,j)=>'<div><strong>'+"ABCD"[j]+(j===q.correct_option?" ✓":"")+':</strong> '+escapeHtml(o)+'</div>').join("")+'</td><td>'+escapeHtml(q.points)+'</td><td><input type="checkbox" data-quiz-toggle="'+q.id+'" '+(q.is_active?"checked":"")+(locked?" disabled":"")+' aria-label="Question active"></td><td><button class="button danger" type="button" data-quiz-delete="'+q.id+'"'+(locked?" disabled":"")+'>Delete</button></td></tr>').join(""):'<tr><td colspan="6" class="empty">No questions added yet.</td></tr>';
}
async function saveQuizSettings(event){
 event.preventDefault();if(currentRole!=="main_admin")return;
 const start=$("#quizStartsAt").value?new Date($("#quizStartsAt").value).toISOString():null;
 const end=$("#quizEndsAt").value?new Date($("#quizEndsAt").value).toISOString():null;
 const duration=Number($("#quizDuration").value);
 if($("#quizEnabled").checked&&(!start||!end||new Date(end)<=new Date(start))){showMessage("Set a valid exam start and closing time before enabling access.","warning");return;}
 if(!Number.isInteger(duration)||duration<5||duration>180){showMessage("Exam duration must be 5–180 minutes.","warning");return;}
 const {count,error:countError}=await supabase.from("eventora_quiz_questions").select("id",{count:"exact",head:true}).eq("is_active",true);
 if(countError){showMessage(countError.message,"error");return;}
 if($("#quizEnabled").checked&&count!==10){showMessage("Add exactly 10 active MCQs before enabling the exam. Current active questions: "+count,"warning");return;}
 const payload={id:1,is_enabled:$("#quizEnabled").checked,starts_at:start,ends_at:end,duration_minutes:duration,instructions:$("#quizInstructions").value.trim(),results_published:$("#quizResultsPublished").checked,updated_at:new Date().toISOString()};
 const {error}=await supabase.from("eventora_quiz_settings").upsert(payload,{onConflict:"id"});
 if(error){showMessage("Could not save quiz settings: "+error.message,"error");return;}
 $("#quizSettingsStatus").textContent="Settings saved. "+(payload.is_enabled?"Exam access is enabled.":"Exam access is disabled.");
 showMessage("GK Quiz settings saved.","success");
}
async function addQuizQuestion(event){
 event.preventDefault();if(currentRole!=="main_admin")return;
 const [{count:attemptCount},{data:quizSettings}]=await Promise.all([supabase.from("eventora_quiz_attempts").select("id",{count:"exact",head:true}),supabase.from("eventora_quiz_settings").select("is_enabled").eq("id",1).maybeSingle()]);
 if((attemptCount||0)>0||quizSettings?.is_enabled){showMessage("Question bank is locked after exam publication or the first attempt.","warning");return;}
 const options=[0,1,2,3].map(i=>$("#quizOption"+i).value.trim());
 const payload={question_text:$("#quizQuestionText").value.trim(),options,correct_option:Number($("#quizCorrectOption").value),points:Number($("#quizQuestionPoints").value),sort_order:Number($("#quizQuestionOrder").value),is_active:true};
 const {error}=await supabase.from("eventora_quiz_questions").insert(payload);
 if(error){showMessage("Could not add question: "+error.message,"error");return;}
 event.currentTarget.reset();$("#quizQuestionPoints").value="1";$("#quizQuestionOrder").value=String(document.querySelectorAll("#quizQuestionRows tr").length+1);
 showMessage("Question added.","success");await loadQuizQuestions();
}
async function handleQuizQuestionAction(event){
 if(currentRole!=="main_admin")return;
 const [{count:attemptCount},{data:quizSettings}]=await Promise.all([supabase.from("eventora_quiz_attempts").select("id",{count:"exact",head:true}),supabase.from("eventora_quiz_settings").select("is_enabled").eq("id",1).maybeSingle()]);
 if((attemptCount||0)>0||quizSettings?.is_enabled){showMessage("Question bank is locked after exam publication or the first attempt.","warning");await loadQuizQuestions();return;}
 const del=event.target.closest("[data-quiz-delete]");
 if(del){if(!confirm("Delete this question? Existing answers for this question will also be removed."))return;const {error}=await supabase.from("eventora_quiz_questions").delete().eq("id",del.dataset.quizDelete);if(error){showMessage(error.message,"error");return;}await loadQuizQuestions();return;}
 const toggle=event.target.closest("[data-quiz-toggle]");
 if(toggle && event.type==="change"){const {error}=await supabase.from("eventora_quiz_questions").update({is_active:toggle.checked,updated_at:new Date().toISOString()}).eq("id",toggle.dataset.quizToggle);if(error){showMessage(error.message,"error");toggle.checked=!toggle.checked;return;}await loadQuizQuestions();}
}
async function loadQuizResults(){
 if(currentRole!=="main_admin")return;
 const {error:finalizeError}=await supabase.rpc("eventora_quiz_finalize_expired");
 if(finalizeError){showMessage("Could not finalize expired attempts: "+finalizeError.message,"error");return;}
 const body=$("#quizResultRows");if(!body)return;
 const {data:attempts,error}=await supabase.from("eventora_quiz_attempts").select("id,registration_id,started_at,ends_at,submitted_at,status,score").order("score",{ascending:false,nullsFirst:false}).order("submitted_at",{ascending:true});
 if(error){body.innerHTML='<tr><td colspan="8" class="empty">Unable to load results.</td></tr>';showMessage("Quiz results: "+error.message,"error");return;}
 if(!attempts.length){body.innerHTML='<tr><td colspan="8" class="empty">No exam attempts yet.</td></tr>';return;}
 const ids=[...new Set(attempts.map(a=>a.registration_id))];
 const {data:regs,error:regError}=await supabase.from("registrations").select("id,reference,participant_name,email,institution,division").in("id",ids);
 if(regError){showMessage("Could not load participant names for results: "+regError.message,"error");return;}
 const byId=new Map((regs||[]).map(r=>[r.id,r]));
 const ranked=attempts.map(a=>({...a,reg:byId.get(a.registration_id)})).sort((a,b)=>(Number(b.score??-1)-Number(a.score??-1))||new Date(a.submitted_at||a.started_at)-new Date(b.submitted_at||b.started_at));
 body.innerHTML=ranked.map((a,i)=>'<tr><td>'+(a.status==="submitted"?i+1:"—")+'</td><td>'+escapeHtml(a.reg?.participant_name||"Unknown")+'<br><span class="muted">'+escapeHtml(a.reg?.email||"")+'</span></td><td>'+escapeHtml(a.reg?.reference||"")+'</td><td>'+escapeHtml(a.reg?.institution||"")+' · '+escapeHtml(a.reg?.division||"")+'</td><td>'+escapeHtml(formatDate(a.started_at))+'</td><td>'+escapeHtml(formatDate(a.submitted_at))+'</td><td><strong>'+(a.score===null?"—":escapeHtml(a.score))+'</strong></td><td>'+escapeHtml(a.status)+'</td></tr>').join("");
}

async function init() {
  if (!config?.url || !config?.publishableKey) {
    $("#configNotice").hidden = false;
    $("#loginForm").addEventListener("submit", e => {
      e.preventDefault();
      showMessage("Add your Supabase project URL and publishable key first.", "warning");
    });
    return;
  }
  supabase = createClient(config.url, config.publishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  $("#loginForm").addEventListener("submit", handleLogin);
  $("#forgotPassword")?.addEventListener("click", handlePasswordRecovery);
  $("#signOut").addEventListener("click", async () => {
    await supabase.auth.signOut();
    showLoggedOut();
    showMessage("You have signed out.");
  });
  $("#refresh").addEventListener("click", loadRegistrations);
  $("#search").addEventListener("input", renderRows);
  $("#statusFilter").addEventListener("change", renderRows);
  $("#registrationRows").addEventListener("click", handleTableClick);
  $("#registrationRows").addEventListener("change", handleRecordSelectionChange);
  $("#selectAllRecords")?.addEventListener("change", handleSelectAllRecords);
  $("#bulkDeleteRecords")?.addEventListener("click", handleBulkDelete);
  $("#discussionAdminList")?.addEventListener("click", handleDiscussionClick);
  $("#refreshDiscussion")?.addEventListener("click", loadDiscussion);
  const openTrash = () => {
    if (currentRole !== "main_admin") return;
    $("#recentlyDeletedPanel").hidden = false;
    $("#recentlyDeletedToggle").setAttribute("aria-expanded", "true");
    loadTrash();
    $("#closeTrash")?.focus();
  };
  const closeTrash = () => {
    $("#recentlyDeletedPanel").hidden = true;
    $("#recentlyDeletedToggle").setAttribute("aria-expanded", "false");
    $("#recentlyDeletedToggle")?.focus();
  };
  $("#recentlyDeletedToggle")?.addEventListener("click", openTrash);
  $("#closeTrash")?.addEventListener("click", closeTrash);
  $("#recentlyDeletedPanel")?.addEventListener("click", event => {
    if (event.target === $("#recentlyDeletedPanel")) closeTrash();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !$("#recentlyDeletedPanel").hidden) closeTrash();
  });
  $("#refreshTrash")?.addEventListener("click", loadTrash);
  $("#trashRows")?.addEventListener("click", handleTrashClick);
  $("#paymentRows")?.addEventListener("click", handlePaymentReview);
  $("#refreshPayments")?.addEventListener("click", loadPaymentQueue);
  $("#refreshPaymentAudit")?.addEventListener("click", loadPaymentAudit);
  document.querySelectorAll("[data-dashboard-jump]").forEach(link => link.addEventListener("click", event => { event.preventDefault(); const target = document.querySelector(link.getAttribute("href")); if (target) { target.scrollIntoView({ behavior: "smooth", block: "start" }); $("#dashboardSectionsMenu").open = false; } }));
  $("#quizSettingsForm")?.addEventListener("submit", saveQuizSettings);
  $("#quizQuestionForm")?.addEventListener("submit", addQuizQuestion);
  $("#quizQuestionRows")?.addEventListener("click", handleQuizQuestionAction);
  $("#quizQuestionRows")?.addEventListener("change", handleQuizQuestionAction);
  $("#refreshQuizResults")?.addEventListener("click", loadQuizResults);
  $("#staffRoleForm")?.addEventListener("submit", saveStaffRole);
  if (window.location.hash === "#staff-signup") {
    const signup = $("#staffSignupDetails");
    if (signup) {
      signup.open = true;
      signup.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }
  $("#staffSignupForm")?.addEventListener("submit", handleStaffSignup);
  $("#staffOtpForm")?.addEventListener("submit", handleStaffOtp);
  $("#staffRequestForm")?.addEventListener("submit", handleStaffRequest);
  $("#staffApplicationRows")?.addEventListener("click", handleStaffApplicationClick);
  $("#staffRequestSignOut")?.addEventListener("click", async () => { await supabase.auth.signOut(); showLoggedOut(); showMessage("You have signed out."); });
  supabase.auth.onAuthStateChange((_event, session) => { if (!session) showLoggedOut(); });
  try { await guardSession(); }
  catch (error) { showLoggedOut(); showMessage(error.message || "Could not verify this session.", "error"); }
}
init();
