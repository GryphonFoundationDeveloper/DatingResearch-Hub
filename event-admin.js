import { supabase } from "./supabase-client.js";
const $=id=>document.getElementById(id);
let user=null, role=null, currentImagePath=null, editingStatus="draft", previewObjectUrl=null;
const say=(message)=>$("adminMessage").textContent=message;
const slugify=s=>s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,180);
const toLocal=v=>{if(!v)return"";const d=new Date(v);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,16);};
function clearPosterPreview(){
if(previewObjectUrl){URL.revokeObjectURL(previewObjectUrl);previewObjectUrl=null;}
$("poster").value="";
$("posterPreview").removeAttribute("src");
$("posterPreview").hidden=true;
$("posterPreview").style.display="none";
currentImagePath=null;
}
function reset(){ $("eventForm").reset();$("eventId").value="";editingStatus="draft";$("formHeading").textContent="Create a new event";clearPosterPreview();$("timezone").value="America/Los_Angeles";$("city").value="Bellingham";$("region").value="Washington";$("country").value="United States"; }
function fill(e){editingStatus=e.status;$("eventId").value=e.id;$("title").value=e.title;$("slug").value=e.slug;$("eventType").value=e.event_type;$("description").value=e.description||"";$("startsAt").value=toLocal(e.starts_at);$("endsAt").value=toLocal(e.ends_at);$("timezone").value=e.timezone||"America/Los_Angeles";$("venueName").value=e.venue_name||"";$("address").value=e.address||"";$("city").value=e.city||"";$("region").value=e.region||"";$("country").value=e.country||"United States";$("onlineUrl").value=e.online_url||"";$("registrationUrl").value=e.registration_url||"";$("priceLabel").value=e.price_label||"";$("ageRequirement").value=e.age_requirement||"";$("accessibility").value=e.accessibility||"";currentImagePath=e.image_path||null;if(currentImagePath){$("posterPreview").src=supabase.storage.from("event-posters").getPublicUrl(currentImagePath).data.publicUrl;$("posterPreview").hidden=false;$("posterPreview").style.display="block";}else{$("posterPreview").hidden=true;$("posterPreview").style.display="none";}$("formHeading").textContent="Edit event";window.scrollTo({top:$("eventForm").getBoundingClientRect().top+scrollY-30,behavior:"smooth"});}
async function loadEvents(){const {data,error}=await supabase.from("events").select("*").order("starts_at",{ascending:true});if(error){say(error.message);return;}const root=$("eventRows");root.replaceChildren();if(!data.length){root.textContent="No events yet.";return;}data.forEach(e=>{const row=document.createElement("div");row.className="admin-event-row";const info=document.createElement("div"),title=document.createElement("strong"),sub=document.createElement("small");title.textContent=e.title;sub.textContent=`${e.status.toUpperCase()} · ${new Date(e.starts_at).toLocaleString()}`;info.append(title,sub);const actions=document.createElement("div");const edit=document.createElement("button");edit.className="admin-button secondary";edit.textContent="Edit";edit.type="button";edit.onclick=()=>fill(e);actions.append(edit);
if(role==="primary" && e.status==="published"){
const unpublish=document.createElement("button");
unpublish.className="admin-button secondary";
unpublish.style.marginLeft="8px";
unpublish.textContent="Unpublish";
unpublish.type="button";
unpublish.onclick=async()=>{
if(!confirm(`Unpublish “${e.title}”? It will remain saved as a draft and disappear from the public events page.`))return;
const {error}=await supabase.from("events").update({status:"draft",updated_by:user.id}).eq("id",e.id);
if(error){say("Could not unpublish event: "+error.message);return;}
say("Event unpublished and saved as a draft.");
await loadEvents();
};
actions.append(unpublish);
}
if(role==="primary"){const del=document.createElement("button");del.className="admin-button";del.style.marginLeft="8px";del.textContent="Delete";del.type="button";del.onclick=async()=>{
if(!confirm(`Delete “${e.title}”? This cannot be undone.`))return;
const {error}=await supabase.from("events").delete().eq("id",e.id);
if(error){say("Could not delete event: "+error.message);return;}
if($("eventId").value===e.id)reset();
if(e.image_path){
const {error:storageError}=await supabase.storage.from("event-posters").remove([e.image_path]);
if(storageError){say("Event deleted, but its poster could not be removed from Storage: "+storageError.message);await loadEvents();return;}
}
say(e.image_path?"Event and its poster deleted.":"Event deleted.");
await loadEvents();
};actions.append(del);}row.append(info,actions);root.append(row);});}
async function showSession(){const {data:{session}}=await supabase.auth.getSession();user=session?.user||null;if(!user){$("loginCard").hidden=false;$("manager").hidden=true;return;}const {data:admin,error}=await supabase.from("event_admins").select("role").eq("user_id",user.id).maybeSingle();if(error||!admin){await supabase.auth.signOut();$("loginMessage").textContent="This account is not authorized to manage events.";return;}role=admin.role;$("loginCard").hidden=true;$("manager").hidden=false;$("roleLabel").textContent=role==="primary"?"Primary administrator — full event controls":"Secondary administrator — can create/edit drafts and upload posters; publishing and deletion are reserved for the primary administrator."; $("publishEvent").hidden=role!=="primary";await loadEvents();}
$("loginForm").addEventListener("submit",async e=>{e.preventDefault();$("loginMessage").textContent="Signing in…";const {error}=await supabase.auth.signInWithPassword({email:$("email").value,password:$("password").value});if(error){$("loginMessage").textContent=error.message;return;}await showSession();});
$("signOut").addEventListener("click",async()=>{await supabase.auth.signOut();role=null;user=null;reset();await showSession();});
$("title").addEventListener("input",()=>{if(!$("eventId").value)$("slug").value=slugify($("title").value);});
$("poster").addEventListener("change",()=>{const file=$("poster").files[0];if(previewObjectUrl){URL.revokeObjectURL(previewObjectUrl);previewObjectUrl=null;}if(!file){$("posterPreview").removeAttribute("src");$("posterPreview").hidden=true;$("posterPreview").style.display="none";return;}if(!file.type.startsWith("image/")||file.size>10*1024*1024){say("Choose an image under 10 MB.");$("poster").value="";$("posterPreview").removeAttribute("src");$("posterPreview").hidden=true;$("posterPreview").style.display="none";return;}previewObjectUrl=URL.createObjectURL(file);$("posterPreview").src=previewObjectUrl;$("posterPreview").hidden=false;$("posterPreview").style.display="block";});
function formData(status){const val=id=>$(id).value.trim();return {slug:slugify(val("slug")),title:val("title"),event_type:val("eventType"),description:val("description"),starts_at:new Date(val("startsAt")).toISOString(),ends_at:val("endsAt")?new Date(val("endsAt")).toISOString():null,timezone:val("timezone"),venue_name:val("venueName")||null,address:val("address")||null,city:val("city")||null,region:val("region")||null,country:val("country")||"United States",online_url:val("onlineUrl")||null,registration_url:val("registrationUrl")||null,price_label:val("priceLabel")||null,age_requirement:val("ageRequirement")||null,accessibility:val("accessibility")||null,status,updated_by:user.id};}
async function save(status){if(!user||!role)return;const effectiveStatus=(role==="secondary" && $("eventId").value) ? editingStatus : status;const payload=formData(effectiveStatus);if(!payload.title||!payload.slug||!payload.starts_at){say("Please complete the title, slug, and start date/time.");return;}if(payload.ends_at&&new Date(payload.ends_at)<new Date(payload.starts_at)){say("The end time must be after the start time.");return;}
 const file=$("poster").files[0];if(file){const safe=file.name.toLowerCase().replace(/[^a-z0-9._-]+/g,"-");const path=`${user.id}/${crypto.randomUUID()}-${safe}`;say("Uploading poster…");const {error}=await supabase.storage.from("event-posters").upload(path,file,{upsert:false,contentType:file.type});if(error){say("Poster upload failed: "+error.message);return;}payload.image_path=path;}else if(currentImagePath)payload.image_path=currentImagePath;
 let result;if($("eventId").value){result=await supabase.from("events").update(payload).eq("id",$("eventId").value);}else{payload.created_by=user.id;result=await supabase.from("events").insert(payload);}
 if(result.error){say(result.error.message);return;}say(status==="published"?"Event published.":"Draft saved.");reset();await loadEvents();}
$("eventForm").addEventListener("submit",async e=>{e.preventDefault();await save("draft");});
$("publishEvent").addEventListener("click",async()=>{if(role!=="primary")return;await save("published");});
$("cancelEdit").addEventListener("click",reset);
await showSession();
