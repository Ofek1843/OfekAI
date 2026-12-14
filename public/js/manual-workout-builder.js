import { findExercise, setupExerciseAutocomplete } from "./exercise-autocomplete.js?v=20261213-basic-exercises-1";
import{auth,db}from"./firebase-config.js";import{addDoc,collection,serverTimestamp}from"https://www.gstatic.com/firebasejs/12.17.1/firebase-firestore.js";import{guardProtectedPage}from"./verification-gate.js";import{createWeeklyScheduleDays}from"./schedule-utils.js";
import { setupPlanSharing } from "./plan-sharing.js?v=20261212-workout-share-1";
const $=s=>document.querySelector(s),language=["en","he","es","fr","de","ar","zh"].includes(localStorage.getItem("ofek-ai-language"))?localStorage.getItem("ofek-ai-language"):"en",he=language==="he",esc=(v="")=>String(v).replace(/[&<>'"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"})[c]);let user;
let savedPlan;
const ui=he?{title:"יצירת תוכנית אימון בעצמך",intro:"כבר יש לך תוכנית? בנה אותה כאן כדי לקבל מעקב חי, זמני מנוחה, היסטוריה וגרפי התקדמות.",name:"שם התוכנית",days:"מספר אימונים בשבוע",addDay:"+ הוספת יום",save:"שמירת תוכנית",day:"אימון",duplicate:"שכפול יום",remove:"מחיקה",addExercise:"+ הוספת תרגיל",exercise:"תרגיל — אפשר לחפש באנגלית",suggestLabel:"הצעות תרגילים",equipment:"ציוד",sets:"סטים",reps:"חזרות יעד",rest:"מנוחה בשניות",saving:"שומר...",saved:"התוכנית נשמרה. אפשר לבחור אותה כתוכנית הפעילה.",limit:"ניתן לשמור עד 5 תוכניות.",invalid:"יש לתת שם לתוכנית ולהוסיף לפחות תרגיל אחד בכל יום.",error:"לא ניתן לשמור את התוכנית."}:{title:"Build your own workout plan",intro:"Already have a program? Rebuild it here to unlock live tracking, rest guidance, history and progress charts.",name:"Plan name",days:"Training days per week",addDay:"+ Add day",save:"Save plan",day:"Workout",duplicate:"Duplicate day",remove:"Remove",addExercise:"+ Add exercise",exercise:"Exercise — type to search",suggestLabel:"Exercise suggestions",equipment:"Equipment",sets:"Sets",reps:"Target reps",rest:"Rest seconds",saving:"Saving...",saved:"Plan saved. You can now make it your active plan.",limit:"You can save up to 5 plans.",invalid:"Name the plan and add at least one exercise to every day.",error:"Could not save the plan."};
function localize(){$("#shareSavedPlan").textContent=he?"שיתוף התוכנית":"Share plan";document.documentElement.lang=language;document.documentElement.dir=["he","ar"].includes(language)?"rtl":"ltr";[["pageTitle","title"],["pageIntro","intro"],["nameLabel","name"],["daysLabel","days"],["addDay","addDay"],["savePlan","save"]].forEach(([id,key])=>$("#"+id).textContent=ui[key])}
// RIR is the visible effort target; legacy reps remain only for schema compatibility.
function exerciseRow(data={}){return`<div class="exercise-row"><label>${ui.exercise}<input class="exercise-name" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="exerciseSuggest" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" value="${esc(data.name||"")}" placeholder="Leg extension"></label><label>${ui.equipment}<input class="equipment" value="${esc(data.equipment||"")}" placeholder="Machine"></label><label>${ui.sets}<input class="sets" type="number" min="1" max="20" value="${Number(data.sets)||3}"></label><label>RIR<input class="rir" maxlength="7" value="${esc(data.rir??"1-3")}"></label><label>${ui.rest}<input class="rest" type="number" min="15" max="600" value="${Number(data.restSeconds)||90}"></label><button class="remove-exercise" type="button">×</button></div>`}
function dayCard(data={}){const card=document.createElement("section");card.className="day-card";card.innerHTML=`<div class="day-head"><input class="day-name" maxlength="60" value="${esc(data.name||`${ui.day} ${$("#days").children.length+1}`)}"><button class="duplicate-day" type="button">${ui.duplicate}</button><button class="remove-day" type="button">${ui.remove}</button></div><div class="exercise-list">${(data.exercises?.length?data.exercises:[{}]).map(exerciseRow).join("")}</div><button class="add-exercise" type="button">${ui.addExercise}</button>`;return card}
function addDay(data){$("#days").append(dayCard(data));syncDays()}
function readExercise(row){const name=row.querySelector(".exercise-name").value.trim();const known=findExercise(name);return{name,demoName:known?.name||name,muscleGroup:known?.muscleGroup||"General",equipment:row.querySelector(".equipment").value.trim()||known?.equipment||"Other",sets:Number(row.querySelector(".sets").value)||3,reps:"8-12",restSeconds:Number(row.querySelector(".rest").value)||90,rir:row.querySelector(".rir").value.trim()||"1-3",notes:""}}
function readDay(card,index){return{day:index+1,name:card.querySelector(".day-name").value.trim()||`${ui.day} ${index+1}`,exercises:[...card.querySelectorAll(".exercise-row")].map(readExercise).filter(e=>e.name)}}
function syncDays(){$("#daysPerWeek").value=$("#days").children.length;[...$("#days").children].forEach((card,index)=>{if(!card.querySelector(".day-name").value.trim())card.querySelector(".day-name").value=`${ui.day} ${index+1}`})}
async function save() {
  const name = $("#planName").value.trim();
  const sessions = [...$("#days").children].map(readDay);
  if (!name || !sessions.length || sessions.some(session => !session.exercises.length)) {
    show(ui.invalid, true);
    return;
  }
  const button = $("#savePlan");
  button.disabled = true;
  button.textContent = ui.saving;
  const plan = {
    programName: name,
    daysPerWeek: sessions.length,
    durationWeeks: 8,
    goal: he ? "תוכנית אישית" : "Custom plan",
    sessions,
    weeklyScheduleDays: createWeeklyScheduleDays(sessions.length)
  };
  try {
    const ref = collection(db, "users", user.uid, "workoutPlans");
    await addDoc(ref, {
      name, active: false, source: "manual", plan,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp()
    });
    savedPlan = plan;
    $("#shareSavedPlan").hidden = false;
    show(ui.saved);
    button.textContent = "✓ " + ui.save;
  } catch (error) {
    show(ui.error, true);
    button.disabled = false;
    button.textContent = ui.save;
  }
}
function show(message,error=false){$("#status").textContent=message;$("#status").classList.toggle("error",error)}
$("#days").addEventListener("input",event=>{if(!event.target.classList.contains("exercise-name"))return;const known=findExercise(event.target.value);if(!known)return;const row=event.target.closest(".exercise-row");row.querySelector(".equipment").value=known.equipment;row.dataset.muscleGroup=known.muscleGroup});

setupPlanSharing($("#shareSavedPlan"), {
  type: "workout", getPlan: () => savedPlan, language, allowPrint: false
});
localize();for(let initialDay=0;initialDay<3;initialDay+=1)addDay();$("#addDay").addEventListener("click",()=>addDay());$("#days").addEventListener("click",event=>{const card=event.target.closest(".day-card");if(event.target.closest(".add-exercise"))card.querySelector(".exercise-list").insertAdjacentHTML("beforeend",exerciseRow());if(event.target.closest(".remove-exercise")){const rows=card.querySelectorAll(".exercise-row");if(rows.length>1)event.target.closest(".exercise-row").remove()}if(event.target.closest(".remove-day")&&$("#days").children.length>1){card.remove();syncDays()}if(event.target.closest(".duplicate-day")){const data=readDay(card,0);addDay({name:data.name+" · copy",exercises:data.exercises})}});$("#daysPerWeek").addEventListener("change",()=>{const target=Math.max(1,Math.min(7,Number($("#daysPerWeek").value)||1));while($("#days").children.length<target)addDay();while($("#days").children.length>target)$("#days").lastElementChild.remove();syncDays()});$("#savePlan").addEventListener("click",save);setupExerciseAutocomplete($("#days"), { inputSelector: ".exercise-name", label: ui.suggestLabel });guardProtectedPage({onAuthenticated:current=>{user=current}});
