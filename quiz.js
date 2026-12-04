import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const config=window.EVENTORA_SUPABASE;
const supabase=config?.url&&config?.publishableKey?createClient(config.url,config.publishableKey):null;
const $=s=>document.querySelector(s);
const state={reference:"",email:"",attemptId:null,endsAt:null,examStartsAt:null,examDuration:0,lobbyTimerId:null,questions:[],index:0,answers:{},timerId:null,submitting:false,failedSaves:new Set()};
function notice(message){const el=$("#notice");el.textContent=message;el.hidden=!message;}
function show(id){["entryPanel","readyPanel","examPanel","finishedPanel"].forEach(x=>$("#"+x).hidden=x!==id);}
function fmt(value){return value?new Date(value).toLocaleString():"—";}
function formatDhakaDateTime(value){
 if(!value)return "—";
 return new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Dhaka",day:"numeric",month:"long",year:"numeric",hour:"numeric",minute:"2-digit",hour12:true}).format(new Date(value));
}
function buildParticipantInstructions(data){
 const start=formatDhakaDateTime(data.starts_at),end=formatDhakaDateTime(data.ends_at);
 const duration=Number(data.duration_minutes)||0,questionCount=Number(data.question_count)||0;
 let instructions=String(data.instructions||"").trim();
 const scheduleSentence="The quiz portal is open from "+start+" until "+end+" (Bangladesh time).";
 const durationSentence="Once you start the examination, you will have "+duration+" minutes to complete all "+questionCount+" multiple-choice questions.";
 if(/The quiz portal is open from .*?\(Bangladesh time\)\./i.test(instructions)){
  instructions=instructions.replace(/The quiz portal is open from .*?\(Bangladesh time\)\./i,scheduleSentence);
 }else{
  instructions=scheduleSentence+(instructions?"\n\n"+instructions:"");
 }
 if(/Once you start the examination, you will have .*? multiple-choice questions\./i.test(instructions)){
  instructions=instructions.replace(/Once you start the examination, you will have .*? multiple-choice questions\./i,durationSentence);
 }else{
  instructions+="\n"+durationSentence;
 }
 return instructions;
}
function statusMessage(data){
 const messages={not_found:"No active GK Quiz registration matched those details.",awaiting_approval:"Your registration is still awaiting approval. Please check again later.",payment_not_verified:"Your payment has not been verified yet. Please contact the organisers if you have already paid.",not_scheduled:"The organisers have not published the exam schedule yet.",upcoming:"The Quiz Portal preparation room opens 10 minutes before the examination. Please return during the check-in period.",closed:"The exam window has closed.",submitted:"Your exam has already been submitted."};
 return messages[data.status]||"Your exam access is not available right now.";
}
$("#entryForm").addEventListener("submit",async e=>{
 e.preventDefault();notice("");
 if(!supabase){notice("The exam portal is not configured. Please contact the organisers.");return;}
 state.reference=$("#reference").value.trim().toUpperCase();state.email=$("#email").value.trim().toLowerCase();
 const button=e.currentTarget.querySelector("button");button.disabled=true;button.textContent="Checking…";
 try{
  const {data,error}=await supabase.rpc("eventora_quiz_portal",{p_reference:state.reference,p_email:state.email});
  if(error)throw error;
  if(["lobby","ready","in_progress"].includes(data.status)){
   $("#welcomeName").textContent="Welcome, "+(data.participant_name||"participant");
   $("#durationText").textContent=data.duration_minutes+" minutes";$("#questionCount").textContent=data.question_count+" questions";
   $("#startsText").textContent=fmt(data.starts_at);$("#endsText").textContent=fmt(data.ends_at);$("#instructions").textContent=buildParticipantInstructions(data);
   state.examStartsAt=data.starts_at;state.examDuration=Number(data.duration_minutes)||0;
   if(state.lobbyTimerId)clearInterval(state.lobbyTimerId);
   show("readyPanel");
   const startButton=$("#startExam");
   if(data.status==="in_progress"){
    notice("You have an existing attempt. Continue it to resume your saved answers.");
    $("#lobbyStatus").textContent="Your saved attempt is ready to resume.";
    startButton.disabled=false;startButton.textContent="Resume examination";
   }else if(data.status==="lobby"){
    notice("");
    startButton.disabled=true;startButton.textContent="Examination starts at "+new Date(data.starts_at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"});
    startLobbyCountdown();
   }else{
    notice("");
    $("#lobbyStatus").textContent="The examination is now open. Start when you are ready.";
    startButton.disabled=false;startButton.textContent="Start examination";
   }
  }else if(data.status==="submitted"){show("finishedPanel");$("#finishMessage").textContent=data.results_published&&data.score!==null?"Your score: "+data.score:"Results will be announced by the organisers.";}
  else{notice(statusMessage(data));}
 }catch(err){notice(err.message||"Could not verify exam access. Try again.");}
 finally{button.disabled=false;button.textContent="Check exam access";}
});
function startLobbyCountdown(){
 const update=()=>{
  const left=Math.max(0,Math.ceil((new Date(state.examStartsAt).getTime()-Date.now())/1000));
  if(left<=0){
   clearInterval(state.lobbyTimerId);state.lobbyTimerId=null;
   $("#lobbyStatus").textContent="The examination is now open. You may start the "+state.examDuration+"-minute quiz.";
   $("#startExam").disabled=false;$("#startExam").textContent="Start examination";return;
  }
  const mm=String(Math.floor(left/60)).padStart(2,"0"),ss=String(left%60).padStart(2,"0");
  $("#lobbyStatus").textContent="The portal check-in is open. The examination begins in "+mm+":"+ss+". Keep this page open.";
 };
 update();state.lobbyTimerId=setInterval(update,1000);
}
$("#startExam").addEventListener("click",async()=>{
 const button=$("#startExam");if(button.disabled)return;button.disabled=true;notice("");
 try{
  const {data,error}=await supabase.rpc("eventora_quiz_start",{p_reference:state.reference,p_email:state.email});
  if(error)throw error;
  state.attemptId=data.attempt_id;state.endsAt=data.ends_at;state.questions=data.questions||[];
  if(!state.questions.length)throw new Error("The organisers have not added any active questions yet.");
  state.answers={};state.questions.forEach((q,i)=>{if(q.selected_option!==null&&q.selected_option!==undefined)state.answers[q.id]=q.selected_option;});
  state.index=0;renderExam();show("examPanel");startTimer();
 }catch(err){notice(err.message||"Could not start the exam.");}
 finally{button.disabled=false;}
});
function renderExam(){
 const q=state.questions[state.index];$("#questionNumber").textContent="QUESTION "+(state.index+1)+" OF "+state.questions.length;
 $("#questionText").textContent=q.question_text;$("#progressText").textContent="Question "+(state.index+1)+" of "+state.questions.length;
 $("#options").innerHTML=(q.options||[]).map((option,i)=>'<label class="option"><input type="radio" name="answer" value="'+i+'" '+(state.answers[q.id]===i?"checked":"")+'><span>'+escapeHtml(option)+'</span></label>').join("");
 $("#options").querySelectorAll("input").forEach(input=>input.addEventListener("change",()=>saveAnswer(q.id,Number(input.value))));
 $("#questionNav").innerHTML=state.questions.map((item,i)=>'<button type="button" data-index="'+i+'" class="'+(i===state.index?"active ":"")+(state.answers[item.id]!==undefined?"answered":"")+'">'+(i+1)+'</button>').join("");
 $("#questionNav").querySelectorAll("button").forEach(b=>b.addEventListener("click",()=>{state.index=Number(b.dataset.index);renderExam();}));
 $("#previousQuestion").disabled=state.index===0;$("#nextQuestion").disabled=state.index===state.questions.length-1;
 $("#answeredText").textContent=Object.keys(state.answers).length+" of "+state.questions.length+" answered";
}
function escapeHtml(value){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
let saveChain=Promise.resolve();
function saveAnswer(questionId,selected){
 state.answers[questionId]=selected;$("#saveStatus").textContent="Saving…";renderExam();
 saveChain=saveChain.then(async()=>{
  const {error}=await supabase.rpc("eventora_quiz_save_answer",{p_reference:state.reference,p_email:state.email,p_attempt_id:state.attemptId,p_question_id:questionId,p_selected_option:selected});
  if(error)throw error;state.failedSaves.delete(questionId);$("#saveStatus").textContent=state.failedSaves.size?"Some answers still need saving":"All changes saved";
 }).catch(err=>{state.failedSaves.add(questionId);$("#saveStatus").textContent="Save failed — "+(err.message||"retry by selecting again");});
}
$("#previousQuestion").addEventListener("click",()=>{if(state.index>0){state.index--;renderExam();}});
$("#nextQuestion").addEventListener("click",()=>{if(state.index<state.questions.length-1){state.index++;renderExam();}});
function startTimer(){if(state.timerId)clearInterval(state.timerId);tick();state.timerId=setInterval(tick,1000);}
function tick(){const left=Math.max(0,Math.floor((new Date(state.endsAt).getTime()-Date.now())/1000));$("#timer").textContent=String(Math.floor(left/60)).padStart(2,"0")+":"+String(left%60).padStart(2,"0");if(left<=0)finishExam(true);}
async function finishExam(auto=false){
 if(state.submitting)return;state.submitting=true;clearInterval(state.timerId);$("#submitExam").disabled=true;
 await saveChain;
 if(state.failedSaves.size && !auto){state.submitting=false;$("#submitExam").disabled=false;notice("At least one answer could not be saved. Re-select that answer while the exam is open, then submit again.");return;}
 try{
  const {error}=await supabase.rpc("eventora_quiz_submit",{p_reference:state.reference,p_email:state.email,p_attempt_id:state.attemptId});
  if(error)throw error;
  show("finishedPanel");$("#finishMessage").textContent=auto?"Time is over. Your saved answers have been submitted.":"Your response has been recorded. Results will be announced by the organisers.";
 }catch(err){state.submitting=false;notice(err.message||"Submission failed. Your saved answers remain on the server.");}
}
$("#submitExam").addEventListener("click",()=>{if(confirm("Submit your exam now? You cannot change answers after submission."))finishExam(false);});
window.addEventListener("beforeunload",e=>{if(!$("#examPanel").hidden&&!state.submitting){e.preventDefault();e.returnValue="";}});
