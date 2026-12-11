import { calculateMetabolism } from './metabolism-domain.mjs';
import { guardProtectedPage } from './verification-gate.js';

const copy={
 en:{title:'Metabolism calculator (BMR)',intro:'Estimate your energy use at rest. Optionally add activity to estimate daily expenditure.',back:'← Back to dashboard',form:'Your measurements',age:'Age',height:'Height (cm)',weight:'Weight (kg)',coefficient:'Equation coefficient',choose:'Choose explicitly',male:'Male coefficient',female:'Female coefficient',help:'This is a physiological equation input, not gender identity.',activity:'Activity level (optional)',none:'BMR only',levels:['Sedentary','Lightly active','Moderately active','Very active','Extremely active'],button:'Calculate BMR',result:'Your estimate',empty:'Enter your measurements to see the estimate.',bmr:'Energy at rest (BMR)',bmrHelp:'This estimates resting energy use. It is not your daily food target.',tdee:'Daily expenditure (TDEE)',tdeeHelp:'Includes your selected activity level. Actual needs can differ.',unit:'kcal per day',note:'For adults 18+. An estimate, not a measurement or an individual eating recommendation.',method:'How is this calculated?',methodHelp:'Uses the rounded Mifflin–St Jeor equation, as in the existing FuelPhysique calculation. Activity is used only for the daily expenditure estimate.',source:'Original study',error:'Check your measurements and choose an equation coefficient.',done:'Estimate calculated.'},
 he:{title:'חישוב חילוף חומרים (BMR)',intro:'אומדן הקלוריות שהגוף צורך במנוחה. אפשר להוסיף רמת פעילות להערכת ההוצאה היומית.',back:'חזרה ללוח הבקרה',form:'הנתונים שלך',age:'גיל',height:'גובה (ס״מ)',weight:'משקל (ק״ג)',coefficient:'מקדם הנוסחה',choose:'יש לבחור במפורש',male:'מקדם זכרי',female:'מקדם נקבי',help:'זהו נתון פיזיולוגי לנוסחת החישוב, ולא הגדרה של זהות מגדרית.',activity:'רמת פעילות (אופציונלי)',none:'חישוב BMR בלבד',levels:['יושבני','פעילות קלה','פעילות בינונית','פעילות גבוהה','פעילות גבוהה מאוד'],button:'חישוב BMR',result:'האומדן שלך',empty:'יש להזין נתונים כדי לראות את האומדן.',bmr:'צריכת אנרגיה במנוחה (BMR)',bmrHelp:'זהו אומדן לצריכה במנוחה, ולא יעד הקלוריות היומי לאכילה.',tdee:'הוצאה יומית משוערת (TDEE)',tdeeHelp:'כוללת את רמת הפעילות שנבחרה. הצרכים בפועל יכולים להשתנות.',unit:'קלוריות ליום',note:'למבוגרים בני 18 ומעלה. זהו אומדן, לא מדידה או המלצה אישית לכמות האכילה.',method:'איך מחושב האומדן?',methodHelp:'לפי נוסחת Mifflin–St Jeor המעוגלת, כמו בחישוב הקיים באתר. רמת הפעילות משמשת רק לחישוב ההוצאה היומית.',source:'המחקר המקורי',error:'יש לבדוק את הנתונים ולבחור מקדם לנוסחה.',done:'האומדן חושב.'}
};
let language='en';try{language=localStorage.getItem('ofek-ai-language')||'en';}catch{}
const t=copy[language]||copy.en,$=s=>document.querySelector(s),form=$('#metabolismForm');
document.documentElement.lang=copy[language]?language:'en';document.documentElement.dir=language==='he'?'rtl':'ltr';document.title=t.title+' · FuelPhysique';
for(const [id,key] of Object.entries({pageTitle:'title',pageIntro:'intro',backLink:'back',formTitle:'form',ageLabel:'age',heightLabel:'height',weightLabel:'weight',coefficientLabel:'coefficient',chooseCoefficient:'choose',maleOption:'male',femaleOption:'female',coefficientHelp:'help',activityLabel:'activity',noActivity:'none',calculateButton:'button',resultTitle:'result',emptyResult:'empty',bmrTitle:'bmr',bmrDescription:'bmrHelp',tdeeTitle:'tdee',tdeeDescription:'tdeeHelp',bmrUnit:'unit',tdeeUnit:'unit',estimateNote:'note',methodTitle:'method',methodText:'methodHelp',methodSource:'source'}))$('#'+id).textContent=t[key];
['Sedentary','Light','Moderate','High','VeryHigh'].forEach((id,i)=>$('#activity'+id).textContent=t.levels[i]);
function invalidate(){ $('#calculationResult').hidden=true;$('#dailyResult').hidden=true;$('#bmrValue').textContent='';$('#tdeeValue').textContent='';$('#emptyResult').hidden=false;$('#calculationStatus').textContent=''; }
form.addEventListener('input',invalidate);form.addEventListener('change',invalidate);
form.addEventListener('submit',event=>{
 event.preventDefault();invalidate();if(!form.reportValidity())return;
 try{
  const result=calculateMetabolism(Object.fromEntries(new FormData(form)));
  const number=new Intl.NumberFormat(copy[language]?language:'en');
  $('#bmrValue').textContent=number.format(result.bmr);$('#calculationResult').hidden=false;$('#emptyResult').hidden=true;
  if(result.tdee!==null){$('#tdeeValue').textContent=number.format(result.tdee);$('#dailyResult').hidden=false;}
  $('#calculationStatus').textContent=t.done;
  if(window.matchMedia('(max-width:760px)').matches) document.querySelector('.result-card').scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth',block:'start'});
 }catch{$('#calculationStatus').textContent=t.error;}
});
guardProtectedPage({onAuthenticated:()=>{}});
