import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const config = window.EVENTORA_SUPABASE;
const $ = (selector) => document.querySelector(selector);
const pricingPanel = $("#pricingPanel");
const pricingMessage = $("#pricingMessage");
let pricingClient = null;

function pricingNotice(text, type = "") {
  pricingMessage.textContent = text;
  pricingMessage.className = "notice" + (type ? " " + type : "");
  pricingMessage.hidden = !text;
}

function toLocalInput(value) {
  if (!value) return "";
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function escapePriceText(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
}

function renderPriceRows(rows) {
  const body = $("#priceRows");
  if (!rows.length) {
    body.innerHTML = '<tr><td colspan="3" class="empty">No segment prices found.</td></tr>';
    return;
  }
  const names = { A: "School Division", B: "College Division" };
  const sorted = [...rows].sort((a,b) => a.segment.localeCompare(b.segment) || a.division.localeCompare(b.division));
  body.innerHTML = sorted.map(row => `<tr>
    <td>${escapePriceText(row.segment)}</td>
    <td>${names[row.division] || escapePriceText(row.division)}</td>
    <td>৳${Number(row.price).toLocaleString("en-BD")}</td>
  </tr>`).join("");
}

async function loadPricingSettings() {
  const [{ data: settings, error: settingsError }, { data: prices, error: pricesError }] = await Promise.all([
    pricingClient.from("eventora_settings").select("early_bird_deadline,early_bird_discount,early_bird_enabled").eq("id", 1).single(),
    pricingClient.from("eventora_registration_segment_prices").select("segment,division,price")
  ]);
  if (settingsError) throw settingsError;
  if (pricesError) throw pricesError;

  $("#earlyBirdDeadline").value = toLocalInput(settings.early_bird_deadline);
  $("#earlyBirdDiscount").textContent = Number(settings.early_bird_discount) + "%";
  $("#earlyBirdDiscountInput").value = Number(settings.early_bird_discount);
  $("#earlyBirdEnabled").checked = settings.early_bird_enabled === true;
  renderPriceRows(prices || []);
  const active = settings.early_bird_enabled === true && settings.early_bird_deadline && new Date() < new Date(settings.early_bird_deadline);
  $("#earlyBirdStatus").textContent = active ? "Active" : "Inactive";
  $("#earlyBirdStatus").className = "status-value " + (active ? "active" : "inactive");
}

async function savePricingSettings(event) {
  event.preventDefault();
  const button = $("#savePricing");
  const value = $("#earlyBirdDeadline").value;
  const discount = Number($("#earlyBirdDiscountInput").value);
  if (!Number.isFinite(discount) || discount < 0 || discount > 100) {
    pricingNotice("Enter a discount between 0 and 100 percent.", "warning");
    return;
  }
  if ($("#earlyBirdEnabled").checked && !value) {
    pricingNotice("Choose a future deadline to enable Early Bird.", "warning");
    return;
  }
  const deadline = value ? new Date(value) : null;
  if (value && Number.isNaN(deadline.getTime())) {
    pricingNotice("Please enter a valid date and time.", "error");
    return;
  }
  button.disabled = true;
  button.textContent = "Saving…";
  try {
    const { error } = await pricingClient.from("eventora_settings")
      .update({ early_bird_enabled: $("#earlyBirdEnabled").checked, early_bird_discount: discount, early_bird_deadline: deadline ? deadline.toISOString() : null, updated_at: new Date().toISOString() })
      .eq("id", 1);
    if (error) throw error;
    await loadPricingSettings();
    pricingNotice("Early Bird settings saved.");
  } catch (error) {
    pricingNotice("Could not save settings: " + error.message, "error");
  } finally {
    button.disabled = false;
    button.textContent = "Save Early Bird settings";
  }
}

async function clearPricingDeadline() {
  const button = $("#clearEarlyBird");
  button.disabled = true;
  try {
    const { error } = await pricingClient.from("eventora_settings")
      .update({ early_bird_enabled: false, early_bird_deadline: null, updated_at: new Date().toISOString() })
      .eq("id", 1);
    if (error) throw error;
    await loadPricingSettings();
    $("#earlyBirdEnabled").checked = false;
    pricingNotice("Early Bird is now OFF. You can enable it again at any time.");
  } catch (error) {
    pricingNotice("Could not clear deadline: " + error.message, "error");
  } finally {
    button.disabled = false;
  }
}

async function initPricingPanel() {
  if (!config?.url || !config?.publishableKey) return;
  pricingClient = createClient(config.url, config.publishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  const { data: { session }, error: sessionError } = await pricingClient.auth.getSession();
  if (sessionError || !session) return;

  // Reuse the same role checks already used by the main organizer dashboard.
  const { data: isAdmin, error: adminError } = await pricingClient.rpc("is_eventora_admin");
  if (adminError || isAdmin !== true) return;
  const { data: role, error: roleError } = await pricingClient.rpc("eventora_my_role");
  if (roleError || role !== "main_admin") return;

  pricingPanel.hidden = false;
  $("#earlyBirdForm").addEventListener("submit", savePricingSettings);
  $("#clearEarlyBird").addEventListener("click", clearPricingDeadline);
  try {
    await loadPricingSettings();
  } catch (error) {
    pricingNotice("Pricing settings are not ready. Run the pricing migration in Supabase SQL Editor. " + error.message, "error");
  }
}

initPricingPanel();