import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const config = window.EVENTORA_SUPABASE;
const supabase = createClient(config.url, config.publishableKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});
const $ = (selector) => document.querySelector(selector);

function isGoogleUser(user) {
  return user?.app_metadata?.provider === "google" ||
    (user?.identities || []).some(identity => identity.provider === "google");
}
function googleName(user) {
  const metadata = user?.user_metadata || {};
  return metadata.full_name || metadata.name || metadata.user_name || "Google user";
}
function showMessage(message, isError = false) {
  const box = $("#publicCommentMessage");
  if (!box) return;
  box.textContent = message || "";
  box.hidden = !message;
  box.classList.toggle("status-not-found", isError);
}
function updateComposer(user) {
  const googleUser = user && isGoogleUser(user) ? user : null;
  $("#commentAuthPanel").hidden = !!googleUser;
  $("#commentComposer").hidden = !googleUser;
  if (googleUser) $("#commentSignedInName").textContent = googleName(googleUser);
}
async function signIn() {
  const button = $("#googleCommentSignIn");
  button.disabled = true;
  try {
    const redirectTo = window.location.origin + window.location.pathname;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo }
    });
    if (error) throw error;
  } catch (error) {
    showMessage("Google sign-in is unavailable: " + (error.message || "Please try again."), true);
    button.disabled = false;
  }
}
async function submitComment(event) {
  event.preventDefault();
  const button = $("#publicCommentSubmit");
  const body = $("#publicCommentBody").value.trim();
  if (body.length < 2 || body.length > 1200) {
    showMessage("Write a comment between 2 and 1,200 characters.", true);
    return;
  }
  button.disabled = true;
  showMessage("Posting your comment…");
  try {
    const { data, error } = await supabase.functions.invoke("eventora-send-email", {
      body: { action: "post_comment", body, parent_id: null, honeypot: $("#commentWebsite").value }
    });
    if (error) throw error;
    if (data?.error) throw new Error(data.error);
    $("#publicCommentBody").value = "";
    showMessage("Your comment has been published.");
    window.dispatchEvent(new Event("eventora:refresh-discussion"));
  } catch (error) {
    let message = error.message || "Could not post your comment.";
    // Supabase FunctionsHttpError keeps the Edge Function response in error.context.
    try {
      const response = error.context;
      if (response && typeof response.json === "function") {
        const payload = await response.clone().json();
        if (payload?.error) message = payload.error;
      }
    } catch { /* retain the original error message */ }
    showMessage(message, true);
  } finally {
    button.disabled = false;
  }
}
async function init() {
  $("#googleCommentSignIn")?.addEventListener("click", signIn);
  $("#publicCommentForm")?.addEventListener("submit", submitComment);
  $("#googleCommentSignOut")?.addEventListener("click", async () => {
    await supabase.auth.signOut();
    updateComposer(null);
    showMessage("You have signed out.");
  });
  supabase.auth.onAuthStateChange((_event, session) => updateComposer(session?.user || null));
  const { data: { session } } = await supabase.auth.getSession();
  updateComposer(session?.user || null);
}
init();
