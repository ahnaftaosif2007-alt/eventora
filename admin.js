import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const config = window.EVENTORA_SUPABASE;
const $ = (selector) => document.querySelector(selector);
const loginPanel = $("#loginPanel"), dashboard = $("#dashboard"), message = $("#message");
let supabase = null, records = [], publicComments = [];
function showMessage(text, type = "") { message.textContent=text; message.className="notice"+(type?" "+type:""); message.hidden=!text; }
function showLoggedOut(){loginPanel.hidden=false;dashboard.hidden=true;}
function showDashboard(email){loginPanel.hidden=true;dashboard.hidden=false;$("#signedInAs").textContent="Signed in as "+email;}
async function isAdministrator(){const {data,error}=await supabase.rpc("is_eventora_admin");if(error)throw error;return data===true;}
async function guardSession(){
  const {data:{session},error}=await supabase.auth.getSession();if(error)throw error;
  if(!session){showLoggedOut();return;}
  if(!(await isAdministrator())){await supabase.auth.signOut();showLoggedOut();showMessage("This account is not authorised for the organizer dashboard.","error");return;}
  showDashboard(session.user.email||"Administrator");await loadRegistrations();await loadPublicComments();
}
function formatDate(value){if(!value)return "—";return new Intl.DateTimeFormat(undefined,{dateStyle:"medium",timeStyle:"short"}).format(new Date(value));}
function escapeHtml(value){return String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));}
function updateCounts(list){$("#totalCount").textContent=list.length;$("#pendingCount").textContent=list.filter(r=>r.status==="pending").length;$("#approvedCount").textContent=list.filter(r=>r.status==="approved").length;$("#rejectedCount").textContent=list.filter(r=>r.status==="rejected").length;}
function renderRows(){
  const query=$("#search").value.trim().toLowerCase(),status=$("#statusFilter").value;
  const filtered=records.filter(r=>{const haystack=[r.reference,r.participant_name,r.email,r.event_name,r.institution,r.team_name].join(" ").toLowerCase();return(!query||haystack.includes(query))&&(status==="all"||r.status===status);});
  const tbody=$("#registrationRows");
  if(!filtered.length)tbody.innerHTML='<tr><td colspan="7" class="empty">No registration records found.</td></tr>';
  else tbody.innerHTML=filtered.map(r=>`<tr>
    <td><strong>${escapeHtml(r.reference)}</strong></td>
    <td>${escapeHtml(r.participant_name)}<br><span class="muted">${escapeHtml(r.email)}</span></td>
    <td>${escapeHtml(r.event_name)}</td><td>${escapeHtml(r.institution||"—")}</td>
    <td>${escapeHtml(formatDate(r.created_at))}</td><td><span class="pill ${escapeHtml(r.status)}">${escapeHtml(r.status)}</span></td>
    <td><div class="row-actions"><select aria-label="New status for ${escapeHtml(r.reference)}" data-status-id="${escapeHtml(r.id)}">
      <option value="pending" ${r.status==="pending"?"selected":""}>Pending</option><option value="approved" ${r.status==="approved"?"selected":""}>Approved</option><option value="rejected" ${r.status==="rejected"?"selected":""}>Rejected</option>
    </select><button type="button" data-save-id="${escapeHtml(r.id)}">Save</button></div></td></tr>`).join("");
  $("#recordCount").textContent=`Showing ${filtered.length} of ${records.length} records`;updateCounts(records);
}
async function loadRegistrations(){
  $("#registrationRows").innerHTML='<tr><td colspan="7" class="empty">Loading records…</td></tr>';
  const {data,error}=await supabase.from("registrations").select("id,reference,participant_name,email,institution,event_name,team_name,status,created_at").order("created_at",{ascending:false}).limit(500);
  if(error){showMessage("Could not load registrations: "+error.message,"error");$("#registrationRows").innerHTML='<tr><td colspan="7" class="empty">Unable to load records. Check the database setup and access policies.</td></tr>';return;}
  records=data||[];renderRows();showMessage(records.length?"":"Your dashboard is ready. No registrations have been added yet.");
}
async function handleLogin(event){
  event.preventDefault();const button=event.submitter;button.disabled=true;button.textContent="Signing in…";showMessage("");
  try{const {error}=await supabase.auth.signInWithPassword({email:$("#email").value.trim(),password:$("#password").value});if(error)throw error;await guardSession();}
  catch(error){showMessage(error.message||"Sign-in failed.","error");}
  finally{button.disabled=false;button.textContent="Sign in securely";}
}
async function handleTableClick(event){
  const button=event.target.closest("[data-save-id]");if(!button)return;
  const id=button.dataset.saveId,select=document.querySelector(`[data-status-id="${CSS.escape(id)}"]`);if(!select)return;button.disabled=true;
  try{const {error}=await supabase.from("registrations").update({status:select.value}).eq("id",id);if(error)throw error;showMessage("Registration status updated.");await loadRegistrations();}
  catch(error){showMessage("Update failed: "+error.message,"error");}finally{button.disabled=false;}
}

function adminCommentMessage(text,type=""){const box=$("#commentsAdminMessage");box.textContent=text;box.className="notice"+(type?" "+type:"");box.hidden=!text;}
function renderPublicComments(){
  const box=$("#commentsAdminList");
  const roots=publicComments.filter(c=>!c.parent_id);
  if(!roots.length){box.innerHTML='<p class="empty">No public comments yet.</p>';return;}
  box.innerHTML=roots.slice().reverse().map(c=>{
    const replies=publicComments.filter(r=>r.parent_id===c.id);
    const replyHtml=replies.map(r=>'<article class="admin-reply"><div class="admin-comment-head"><strong>'+escapeHtml(r.author_name)+'</strong><span class="pill approved">EVENTORA reply</span><time>'+escapeHtml(formatDate(r.created_at))+'</time></div><p class="admin-comment-body">'+escapeHtml(r.body)+'</p><div class="admin-comment-actions"><button class="danger" type="button" data-hide-comment="'+escapeHtml(r.id)+'">'+(r.is_hidden?'Hidden':'Hide reply')+'</button></div></article>').join("");
    return '<article class="admin-comment'+(c.is_hidden?' is-hidden':'')+'"><div class="admin-comment-head"><strong>'+escapeHtml(c.author_name)+'</strong><span class="pill '+(c.author_role==="staff"?'approved':'pending')+'">'+(c.author_role==="staff"?'EVENTORA Team':'Public')+'</span><time>'+escapeHtml(formatDate(c.created_at))+'</time></div><p class="admin-comment-body">'+escapeHtml(c.body)+'</p><div class="admin-comment-actions"><button class="danger" type="button" data-hide-comment="'+escapeHtml(c.id)+'">'+(c.is_hidden?'Hidden':'Hide comment')+'</button></div>'+replyHtml+(c.is_hidden?'':'<form class="admin-reply-form" data-comment-reply="'+escapeHtml(c.id)+'"><label>Reply as EVENTORA Team</label><textarea maxlength="1200" required placeholder="Write an official reply…"></textarea><button type="submit">Post reply</button></form>')+'</article>';
  }).join("");
}
async function loadPublicComments(){
  const box=$("#commentsAdminList");
  if(!box)return;
  box.innerHTML='<p class="empty">Loading comments…</p>';
  const {data,error}=await supabase.from("eventora_public_comments").select("id,parent_id,author_name,author_role,body,is_hidden,created_at").order("created_at",{ascending:true}).limit(500);
  if(error){box.innerHTML='<p class="empty">Could not load comments. Check comment permissions.</p>';adminCommentMessage("Could not load public comments: "+error.message,"error");return;}
  publicComments=data||[];renderPublicComments();
}
async function handlePublicCommentAction(event){
  const hideButton=event.target.closest("[data-hide-comment]");
  if(!hideButton)return;
  hideButton.disabled=true;
  try{
    const {error}=await supabase.from("eventora_public_comments").update({is_hidden:true}).eq("id",hideButton.dataset.hideComment);
    if(error)throw error;
    adminCommentMessage("Comment hidden from the public discussion.");
    await loadPublicComments();
  }catch(error){adminCommentMessage("Could not hide comment: "+error.message,"error");}
  finally{hideButton.disabled=false;}
}
async function handlePublicReply(event){
  const form=event.target.closest("form[data-comment-reply]");
  if(!form)return;
  event.preventDefault();
  const button=form.querySelector("button[type=submit]"),body=form.querySelector("textarea").value.trim();
  if(body.length<2)return;
  button.disabled=true;
  try{
    const {error}=await supabase.rpc("eventora_post_public_comment",{p_author_name:"",p_body:body,p_parent_id:form.dataset.commentReply,p_honeypot:""});
    if(error)throw error;
    adminCommentMessage("Your reply has been published.");
    await loadPublicComments();
  }catch(error){adminCommentMessage("Could not post reply: "+error.message,"error");}
  finally{button.disabled=false;}
}

async function init(){
  if(!config?.url||!config?.publishableKey){$("#configNotice").hidden=false;$("#loginForm").addEventListener("submit",e=>{e.preventDefault();showMessage("Add your Supabase project URL and publishable key first.","warning");});return;}
  supabase=createClient(config.url,config.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  $("#loginForm").addEventListener("submit",handleLogin);
  $("#signOut").addEventListener("click",async()=>{await supabase.auth.signOut();showLoggedOut();showMessage("You have signed out.");});
  $("#refresh").addEventListener("click",loadRegistrations);$("#refreshComments").addEventListener("click",loadPublicComments);$("#commentsAdminList").addEventListener("click",handlePublicCommentAction);$("#commentsAdminList").addEventListener("submit",handlePublicReply);$("#search").addEventListener("input",renderRows);$("#statusFilter").addEventListener("change",renderRows);$("#registrationRows").addEventListener("click",handleTableClick);
  supabase.auth.onAuthStateChange((_event,session)=>{if(!session)showLoggedOut();});
  try{await guardSession();}catch(error){showLoggedOut();showMessage(error.message||"Could not verify this session.","error");}
}
init();
