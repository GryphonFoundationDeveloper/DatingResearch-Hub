import { supabase } from "./supabase-client.js";
const $ = (id) => document.getElementById(id);
let events = [];
let shown = new Date(); shown = new Date(shown.getFullYear(), shown.getMonth(), 1);
let selectedType = "all";
const dateFmt = (value, opts={ dateStyle:"full", timeStyle:"short" }) => new Intl.DateTimeFormat(undefined,{...opts,timeZone:undefined}).format(new Date(value));
const filtered = () => events.filter(e => selectedType === "all" || e.event_type === selectedType);
function render() {
  const year=shown.getFullYear(), month=shown.getMonth();
  $("monthLabel").textContent=shown.toLocaleDateString(undefined,{month:"long",year:"numeric"});
  $("eventMonth").value=`${year}-${String(month+1).padStart(2,"0")}`;
  const grid=$("calendarGrid"); grid.replaceChildren();
  const first=new Date(year,month,1).getDay(), days=new Date(year,month+1,0).getDate();
  const prevDays=new Date(year,month,0).getDate(), count=Math.ceil((first+days)/7)*7;
  const todays=new Date();
  for(let i=0;i<count;i++){
    const cell=document.createElement("div"); cell.className="day";
    let d, inMonth=true;
    if(i<first){d=prevDays-first+i+1;inMonth=false;}
    else if(i>=first+days){d=i-first-days+1;inMonth=false;}
    else d=i-first+1;
    if(!inMonth) cell.classList.add("muted");
    if(inMonth&&year===todays.getFullYear()&&month===todays.getMonth()&&d===todays.getDate())cell.classList.add("today");
    const num=document.createElement("span");num.className="day-number";num.textContent=d;cell.append(num);
    if(inMonth){
      const dayEvents=filtered().filter(e=>{const dt=new Date(e.starts_at);return dt.getFullYear()===year&&dt.getMonth()===month&&dt.getDate()===d;});
      dayEvents.forEach(e=>{const a=document.createElement("a");a.className="event-chip";a.href=`event.html?slug=${encodeURIComponent(e.slug)}`;a.textContent=e.title;cell.append(a);});
    }
    grid.append(cell);
  }
  const monthEvents=filtered().filter(e=>{const d=new Date(e.starts_at);return d.getFullYear()===year&&d.getMonth()===month;});
  $("calendarEmpty").hidden=monthEvents.length>0;
  const list=$("eventList");list.replaceChildren();
  const upcoming=filtered().sort((a,b)=>new Date(a.starts_at)-new Date(b.starts_at));
  $("listEmpty").hidden=upcoming.length>0;
  upcoming.forEach(e=>{
    const card=document.createElement("article");card.className="event-list-card";
    if(e.image_path){const img=document.createElement("img");img.src=supabase.storage.from("event-posters").getPublicUrl(e.image_path).data.publicUrl;img.alt=`Poster for ${e.title}`;card.append(img);}
    else {const spacer=document.createElement("div");card.append(spacer);}
    const body=document.createElement("div"),h=document.createElement("h3"),p=document.createElement("p"),loc=document.createElement("p"),a=document.createElement("a");
    h.textContent=e.title;p.textContent=dateFmt(e.starts_at);loc.textContent=[e.venue_name,e.city,e.region].filter(Boolean).join(" · ")||"Location details coming soon";
    a.href=`event.html?slug=${encodeURIComponent(e.slug)}`;a.textContent="View event details";body.append(h,p,loc,a);card.append(body);list.append(card);
  });
  $("eventsMessage").textContent=events.length?`${events.length} published event${events.length===1?"":"s"} available.`:"No published events yet. Please check back soon.";
}
async function load(){const {data,error}=await supabase.from("events").select("*").eq("status","published").order("starts_at");if(error){$("eventsMessage").textContent="Events could not be loaded right now. Please try again later.";console.error(error);return;}events=data||[];render();}
$("previousMonth").addEventListener("click",()=>{shown=new Date(shown.getFullYear(),shown.getMonth()-1,1);render();});
$("nextMonth").addEventListener("click",()=>{shown=new Date(shown.getFullYear(),shown.getMonth()+1,1);render();});
$("eventMonth").addEventListener("change",e=>{if(!e.target.value)return;const [y,m]=e.target.value.split("-").map(Number);shown=new Date(y,m-1,1);render();});
$("eventType").addEventListener("change",e=>{selectedType=e.target.value;render();});
$("calendarView").addEventListener("click",()=>{$("calendarPanel").style.display="block";$("listPanel").style.display="none";$("calendarView").setAttribute("aria-pressed","true");$("listView").setAttribute("aria-pressed","false");});
$("listView").addEventListener("click",()=>{$("calendarPanel").style.display="none";$("listPanel").style.display="block";$("calendarView").setAttribute("aria-pressed","false");$("listView").setAttribute("aria-pressed","true");});
await load();
