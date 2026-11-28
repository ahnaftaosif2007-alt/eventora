import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const config = window.EVENTORA_SUPABASE;
const $ = (selector) => document.querySelector(selector);
const loginPanel = $("#loginPanel"), dashboard = $("#dashboard"), message = $("#message");
let supabase = null, records = [], currentRole = null;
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
  $("#staffAccessPanel").hidden = !isMain;
  $("#paymentPanel").hidden = !["main_admin", "payment_verifier"].includes(currentRole);
  $("#paymentAuditPanel").hidden = !isMain;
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
    ["Division", r.division || data.division || "—"],
    ["Selected segments", (r.selected_segments || data.segments || []).join(", ") || "—"],
    ["AP team name", team.teamName],
    ["AP member 2", team.member2],
    ["AP member 2 institution", team.member2Institution],
    ["AP member 3", team.member3],
    ["AP member 3 institution", team.member3Institution]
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
    const haystack = [r.reference, r.participant_name, r.email, r.phone_number, r.event_name, r.institution, r.team_name, r.division, segments].join(" ").toLowerCase();
    return (!query || haystack.includes(query)) && (status === "all" || r.status === status);
  });
  const tbody = $("#registrationRows");
  if (!filtered.length) {
    tbody.innerHTML = '<tr><td colspan="12" class="empty">No registration records found.</td></tr>';
  } else {
    tbody.innerHTML = filtered.map(r => `<tr>
      <td>${currentRole === "main_admin" ? '<input type="checkbox" class="record-select" data-record-select="' + escapeHtml(r.id) + '" aria-label="Select registration ' + escapeHtml(r.reference) + '" ' + (selectedRegistrationIds.has(r.id) ? "checked" : "") + '>' : "—"}</td>
      <td><strong>${escapeHtml(r.reference)}</strong></td>
      <td><strong>${escapeHtml(r.participant_id || "Not issued")}</strong><br><span class="muted">${r.checked_in_at ? "Checked in · " + escapeHtml(formatDate(r.checked_in_at)) : "Not checked in"}</span><br><strong>${escapeHtml(r.participant_name || "Name unavailable")}</strong></td>
      <td><strong>${escapeHtml(r.participant_name || "Name unavailable")}</strong><br><span class="muted">${escapeHtml(r.email)}</span><br><span class="muted">${escapeHtml(r.phone_number || "Phone not provided")}</span></td>
      <td>${escapeHtml(r.event_name)}</td>
      <td>${escapeHtml(r.institution || "—")}</td>
      <td><strong>${escapeHtml(r.division || "—")}</strong><br><span class="muted">${escapeHtml((r.selected_segments || []).join(", ") || "—")}</span></td>
      <td><details><summary>View details</summary><div class="registration-detail-box">${detailList(r)}</div></details></td>
      <td><strong>${formatTaka(r.total_payable)}</strong><br><span class="muted">Subtotal ${formatTaka(r.fee_subtotal)} · Discount ${formatTaka(r.discount_amount)}</span><br><span class="muted">${escapeHtml(r.discount_type || "none")}</span></td>
      <td><span class="pill ${escapeHtml(r.drive_archive_status || "not_configured")}">${escapeHtml(r.drive_archive_status || "not_configured")}</span></td>
      <td>${escapeHtml(formatDate(r.created_at))}</td>
      <td><span class="pill ${escapeHtml(r.status)}">${escapeHtml(r.status)}</span>${r.decision_email_sent_at && r.decision_email_sent_status === r.status ? '<br><span class="muted">Decision email sent</span>' : ''}${currentRole === "main_admin" ? '<br><div class="row-actions"><select aria-label="New status" data-status-id="' + escapeHtml(r.id) + '"><option value="pending" ' + (r.status === "pending" ? "selected" : "") + '>Pending</option><option value="approved" ' + (r.status === "approved" ? "selected" : "") + '>Approved</option><option value="rejected" ' + (r.status === "rejected" ? "selected" : "") + '>Rejected</option></select><input class="reason-input" type="text" maxlength="500" placeholder="Reason if rejected" aria-label="Rejection reason" data-reason-id="' + escapeHtml(r.id) + '" value="' + escapeHtml(r.rejection_reason || "") + '"><button type="button" data-save-id="' + escapeHtml(r.id) + '">Save</button>' + (["approved","rejected"].includes(r.status) ? '<button type="button" data-send-email-id="' + escapeHtml(r.id) + '">Send Email</button>' : '') + '<button type="button" data-delete-id="' + escapeHtml(r.id) + '">Delete</button></div>' : ''}</td>
    </tr>`).join("");
  }
  $("#recordCount").textContent = `Showing ${filtered.length} of ${records.length} records`;
  updateBulkSelectionUI(filtered);
  updateCounts(records);
}
function canReviewPayments() {
  return ["main_admin", "payment_verifier"].includes(currentRole);
}
function renderPaymentQueue(items) {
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
  if (!body) return;
  body.innerHTML = '<tr><td colspan="8" class="empty">Loading payment queue…</td></tr>';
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
    if (currentRole === "main_admin") await loadPaymentAudit();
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
  if(!window.confirm("PERMANENTLY DELETE "+ids.length+" selected registration record(s)? Linked payment submissions, payment audit history, participant IDs and email logs will also be deleted. This cannot be undone."))return;
  const button=$("#bulkDeleteRecords");button.disabled=true;button.textContent="Deleting…";
  try {
    const {data,error}=await supabase.rpc("eventora_bulk_delete_registrations",{p_registration_ids:ids});if(error)throw error;
    if(!data?.success)throw new Error("Bulk deletion was not confirmed by the database.");
    selectedRegistrationIds.clear();showMessage(data.deleted_count+" registration record(s) permanently deleted.","success");
    await loadRegistrations();if(canReviewPayments())await loadPaymentQueue();await loadPaymentAudit();
  } catch(error){showMessage("Bulk delete failed: "+(error.message||"Please try again."),"error");button.disabled=false;button.textContent="Delete selected";}
}
async function loadRegistrations() {
  $("#registrationRows").innerHTML = '<tr><td colspan="12" class="empty">Loading records…</td></tr>';
  const columns = "id,reference,participant_id,checked_in_at,participant_name,email,phone_number,institution,event_name,team_name,status,rejection_reason,decision_email_sent_at,decision_email_sent_status,created_at,division,selected_segments,registration_data,membership_fee,fee_subtotal,discount_type,discount_rate,discount_amount,total_payable,drive_archive_status";
  const { data, error } = await supabase.from("registrations").select(columns).order("created_at", { ascending: false }).limit(500);
  if (error) {
    showMessage("Could not load registrations: " + error.message, "error");
    $("#registrationRows").innerHTML = '<tr><td colspan="12" class="empty">Unable to load records. Check the database setup and access policies.</td></tr>';
    return;
  }
  records = data || [];
  renderRows();
  showMessage(records.length ? "" : "Your dashboard is ready. No registrations have been added yet.");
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
  return '<article class="discussion-admin-item '+(root.is_hidden?'is-hidden':'')+'"><div class="comment-meta"><strong>'+escapeHtml(root.author_name)+'</strong><time>'+escapeHtml(formatDate(root.created_at))+'</time><span class="pill '+(root.is_hidden?'rejected':'approved')+'">'+(root.is_hidden?'Hidden':'Public')+'</span></div><p>'+escapeHtml(root.body)+'</p>'+
  replies.map(reply=>'<div class="discussion-admin-reply"><div class="comment-meta"><strong>'+escapeHtml(reply.author_name)+'</strong><time>'+escapeHtml(formatDate(reply.created_at))+'</time></div><p>'+escapeHtml(reply.body)+'</p></div>').join('')+
  '<div class="discussion-admin-actions"><input type="text" maxlength="1200" placeholder="Reply publicly to this comment…" data-discussion-reply-input="'+escapeHtml(root.id)+'"><button class="button primary" type="button" data-discussion-reply="'+escapeHtml(root.id)+'">Reply</button><button class="button secondary" type="button" data-discussion-hide="'+escapeHtml(root.id)+'" data-hidden="'+String(root.is_hidden)+'">'+(root.is_hidden?'Restore':'Hide')+'</button></div></article>';
 }).join('');
}
async function handleDiscussionClick(event) {
 const reply=event.target.closest("[data-discussion-reply]"),hide=event.target.closest("[data-discussion-hide]");
 if(reply){
  const id=reply.dataset.discussionReply,input=document.querySelector('[data-discussion-reply-input="'+CSS.escape(id)+'"]'),body=input?.value.trim();
  if(!body){showMessage("Write a reply first.","warning");input?.focus();return;}
  reply.disabled=true;
  try{const {data,error}=await supabase.functions.invoke("eventora-send-email",{body:{action:"post_comment",body,parent_id:id,honeypot:""}});if(error)throw error;if(data?.error)throw new Error(data.error);showMessage("Your public reply has been posted.","success");await loadDiscussion();}
  catch(error){showMessage("Reply failed: "+(error.message||"Please try again."),"error");reply.disabled=false;}
  return;
 }
 if(hide){
  hide.disabled=true;try{const hidden=hide.dataset.hidden==="true";const {error}=await supabase.from("eventora_public_comments").update({is_hidden:!hidden}).eq("id",hide.dataset.discussionHide);if(error)throw error;showMessage(hidden?"Comment restored.":"Comment hidden from the public.","success");await loadDiscussion();}
  catch(error){showMessage("Moderation failed: "+(error.message||"Please try again."),"error");hide.disabled=false;}
 }
}

async function handleTableClick(event) {
  if (currentRole !== "main_admin") return;
  const emailButton = event.target.closest("[data-send-email-id]");
  if (emailButton) {
    emailButton.disabled = true;
    try {
      const { data, error } = await supabase.functions.invoke("eventora-send-email", { body: { action: "decision_email", registration_id: emailButton.dataset.sendEmailId } });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      showMessage("Decision email sent successfully.", "success");
      await loadRegistrations();
    } catch (error) {
      showMessage("Email could not be sent: " + (error.message || "Check the email service configuration."), "error");
      emailButton.disabled = false;
    }
    return;
  }
  const deleteButton = event.target.closest("[data-delete-id]");
  if (deleteButton) {
    const id = deleteButton.dataset.deleteId;
    if (!window.confirm("Permanently delete this registration and its linked payment submission/audit history? This cannot be undone.")) return;
    deleteButton.disabled = true;
    try {
      const { data, error } = await supabase.rpc("eventora_delete_registration", { p_registration_id: id });
      if (error) throw error;
      showMessage("Registration " + data.reference + " deleted.", "success");
      await loadRegistrations();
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
  $("#paymentRows")?.addEventListener("click", handlePaymentReview);
  $("#refreshPayments")?.addEventListener("click", loadPaymentQueue);
  $("#refreshPaymentAudit")?.addEventListener("click", loadPaymentAudit);
  $("#staffRoleForm")?.addEventListener("submit", saveStaffRole);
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
