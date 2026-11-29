import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(
  "https://neczswruycyoaszwbkql.supabase.co",
  "sb_publishable_NbvmvY7S7Ks-s9NYwa2EnQ_c6rjryY9",
  { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }
);
const $ = (selector) => document.querySelector(selector);
let currentUser = null;

function setStatus(message, isError = false) {
  const status = $("#commentStatus");
  status.textContent = message || "";
  status.classList.toggle("error", isError);
}
function displayName(user) {
  const meta = user?.user_metadata || {};
  return meta.full_name || meta.name || "Google user";
}
function isGoogleUser(user) {
  return user?.app_metadata?.provider === "google" ||
    (user?.identities || []).some(identity => identity.provider === "google");
}
function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function formatCommentDate(value) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}
function renderComments(rows) {
  const list = $("#publicCommentList");
  const roots = rows.filter(row => !row.parent_id).slice().reverse();
  $("#commentCount").textContent = rows.length + (rows.length === 1 ? " comment" : " comments");
  list.replaceChildren();
  if (!roots.length) {
    list.append(element("p", "comment-empty", "No comments yet. Start the conversation."));
    return;
  }
  roots.forEach(comment => {
    const card = element("article", "public-comment");
    const head = element("div", "public-comment-head");
    head.append(element("span", "comment-avatar", (comment.author_name || "G").trim().charAt(0).toUpperCase()));
    head.append(element("span", "public-comment-name", comment.author_name));
    if (comment.author_role === "staff") head.append(element("span", "public-comment-badge", "EVENTORA Team"));
    head.append(element("time", "public-comment-time", formatCommentDate(comment.created_at)));
    card.append(head, element("p", "public-comment-body", comment.body));
    const replies = rows.filter(row => row.parent_id === comment.id);
    if (replies.length) {
      const replyBox = element("div", "public-comment-replies");
      replies.forEach(reply => {
        const replyCard = element("article", "public-comment reply");
        const replyHead = element("div", "public-comment-head");
        replyHead.append(element("span", "public-comment-name", reply.author_name));
        if (reply.author_role === "staff") replyHead.append(element("span", "public-comment-badge", "EVENTORA Team"));
        replyHead.append(element("time", "public-comment-time", formatCommentDate(reply.created_at)));
        replyCard.append(replyHead, element("p", "public-comment-body", reply.body));
        replyBox.append(replyCard);
      });
      card.append(replyBox);
    }
    list.append(card);
  });
}
async function loadComments() {
  const list = $("#publicCommentList");
  const { data, error } = await supabase.from("eventora_public_comments")
    .select("id,parent_id,author_name,author_role,body,created_at")
    .eq("is_hidden", false).order("created_at", { ascending: true }).limit(300);
  if (error) {
    list.replaceChildren(element("p", "comment-empty", "The discussion could not be loaded right now."));
    setStatus("Could not load comments: " + error.message, true);
    return;
  }
  renderComments(data || []);
}
function updateAuthPanel(user) {
  currentUser = user && isGoogleUser(user) ? user : null;
  $("#commentAuth").hidden = !!currentUser;
  $("#commentSignedIn").hidden = !currentUser;
  if (currentUser) {
    const name = displayName(currentUser);
    $("#commentUserName").textContent = name;
    $("#commentAvatar").textContent = name.trim().charAt(0).toUpperCase() || "G";
  }
}
async function signInWithGoogle() {
  const button = $("#googleCommentSignIn");
  button.disabled = true;
  setStatus("Opening Google sign-in…");
  try {
    const redirectTo = window.location.origin + window.location.pathname;
    const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
    if (error) throw error;
  } catch (error) {
    setStatus("Google sign-in is not ready yet: " + error.message, true);
    button.disabled = false;
  }
}
async function postComment(event) {
  event.preventDefault();
  const input = $("#publicCommentInput");
  const button = event.submitter;
  const body = input.value.trim();
  if (body.length < 2) { setStatus("Please write at least 2 characters.", true); return; }
  button.disabled = true;
  setStatus("Posting your comment…");
  try {
    const { error } = await supabase.rpc("eventora_post_public_comment", {
      p_author_name: "",
      p_body: body,
      p_parent_id: null,
      p_honeypot: ""
    });
    if (error) throw error;
    input.value = "";
    setStatus("Your comment has been published.");
    await loadComments();
  } catch (error) {
    setStatus(error.message || "Could not post your comment.", true);
  } finally { button.disabled = false; }
}
async function init() {
  $("#googleCommentSignIn").addEventListener("click", signInWithGoogle);
  $("#publicCommentForm").addEventListener("submit", postComment);
  $("#commentSignOut").addEventListener("click", async () => {
    await supabase.auth.signOut();
    updateAuthPanel(null);
    setStatus("You have signed out.");
  });
  supabase.auth.onAuthStateChange((_event, session) => {
    updateAuthPanel(session?.user || null);
  });
  const { data: { session } } = await supabase.auth.getSession();
  updateAuthPanel(session?.user || null);
  await loadComments();
}
init();
