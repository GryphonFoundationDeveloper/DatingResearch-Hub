import { supabase } from "./supabase-client.js";
const root=document.getElementById("eventDetail");
const slug=new URLSearchParams(location.search).get("slug");
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
if(!slug){root.textContent="No event was specified.";throw new Error("Missing event slug");}
const {data:e,error}=await supabase.from("events").select("*").eq("slug",slug).eq("status","published").maybeSingle();
if(error||!e){root.textContent="This event could not be found or is no longer available."; }
else{
 document.title=`${e.title} | DatingResearch`;root.replaceChildren();
 if(e.image_path){const img=el("img");img.className="event-detail-hero";img.src=supabase.storage.from("event-posters").getPublicUrl(e.image_path).data.publicUrl;img.alt=`Poster for ${e.title}`;root.append(img);}
 root.append(el("p",String(e.event_type||"EVENT").replaceAll("-"," ").toUpperCase(),"eyebrow"));
 root.append(el("h1",e.title));if(e.description)root.append(el("p",e.description));
 const grid=el("div",undefined,"event-meta-grid");
 const fmt=(v)=>new Intl.DateTimeFormat(undefined,{dateStyle:"full",timeStyle:"short"}).format(new Date(v));
 const items=[["When",fmt(e.starts_at)+(e.ends_at?" – "+new Intl.DateTimeFormat(undefined,{timeStyle:"short"}).format(new Date(e.ends_at)):"")],["Where",[e.venue_name,e.address,e.city,e.region,e.country].filter(Boolean).join(", ")||"Location details coming soon"],["Price",e.price_label||"See event details"],["Age",e.age_requirement||"See event details"]];
 items.forEach(([k,v])=>{const box=el("div",undefined,"event-meta-item");box.append(el("strong",k),el("span",v));grid.append(box);});root.append(grid);
 if(e.accessibility)root.append(el("p","Accessibility: "+e.accessibility));
 if(e.online_url){const a=el("a","Join online");a.href=e.online_url;a.target="_blank";a.rel="noopener noreferrer";root.append(a);}
 if(e.registration_url){const a=el("a","Registration / more information");a.href=e.registration_url;a.target="_blank";a.rel="noopener noreferrer";a.className="admin-button";root.append(a);}
}
