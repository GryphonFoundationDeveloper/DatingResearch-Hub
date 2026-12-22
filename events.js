
import { supabase } from "./supabase-client.js";

const $ = id => document.getElementById(id);

let events = [];
let locations = [];
let map = null;
let markerLayer = null;

let shown = new Date();
shown = new Date(shown.getFullYear(), shown.getMonth(), 1);

let selectedType = "all";

const dateFmt = (value, opts = {
  dateStyle: "full",
  timeStyle: "short"
}) => new Intl.DateTimeFormat(undefined, {
  ...opts,
  timeZone: undefined
}).format(new Date(value));

const filtered = () =>
  events.filter(e =>
    selectedType === "all" || e.event_type === selectedType
  );

// MAP INITIALIZATION

function initializeMap() {
  if (typeof L === "undefined") {
    $("mapMessage").textContent =
      "The map library could not load. Please refresh the page.";
    return;
  }

  map = L.map("eventsMap").setView(
    [48.75, -122.48],
    11
  );

  L.tileLayer(
    "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }
  ).addTo(map);

  markerLayer = L.layerGroup().addTo(map);
}

// LOAD VENUE RECORDS

async function loadLocations() {
  const ids = [
    ...new Set(
      events
        .map(e => e.location_id)
        .filter(Boolean)
    )
  ];

  if (!ids.length) {
    locations = [];
    return;
  }

  const { data, error } = await supabase
    .from("locations")
    .select("id, name, address, latitude, longitude")
    .in("id", ids);

  if (error) {
    console.error("Could not load event locations:", error);
    $("mapMessage").textContent =
      "Event venues could not be loaded. Please check location permissions.";
    locations = [];
    return;
  }

  locations = data || [];
}

// RENDER EVENT MAP

function renderMap() {
  if (!map || !markerLayer) return;

  markerLayer.clearLayers();

  const visibleEvents = filtered();
  const bounds = [];

  let mappedCount = 0;

  visibleEvents.forEach(event => {
    if (!event.location_id) return;

    const venue = locations.find(
      location => location.id === event.location_id
    );

    if (!venue) return;

    const lat = Number(venue.latitude);
    const lng = Number(venue.longitude);

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180
    ) {
      return;
    }

    const marker = L.marker([lat, lng]);

    const popup = document.createElement("div");

    const heading = document.createElement("strong");
    heading.textContent = event.title;

    const venueName = document.createElement("p");
    venueName.textContent = venue.name || event.venue_name || "";

    const address = document.createElement("p");
    address.textContent = venue.address || "";

    const date = document.createElement("p");
    date.textContent = dateFmt(event.starts_at);

    const link = document.createElement("a");
    link.href =
      `event.html?slug=${encodeURIComponent(event.slug)}`;
    link.textContent = "View event details";

    popup.append(
      heading,
      venueName,
      address,
      date,
      link
    );

    marker.bindPopup(popup);
    markerLayer.addLayer(marker);

    bounds.push([lat, lng]);
    mappedCount++;
  });

  if (bounds.length === 1) {
    map.setView(bounds[0], 14);
  } else if (bounds.length > 1) {
    map.fitBounds(bounds, { padding: [30, 30] });
  } else {
    map.setView([48.75, -122.48], 11);
  }

  $("mapMessage").textContent = mappedCount
    ? `${mappedCount} event venue${mappedCount === 1 ? "" : "s"} shown on the map.`
    : "No mapped venues are available for the selected events yet.";
}

// CALENDAR AND EVENT LIST

function render() {
  const year = shown.getFullYear();
  const month = shown.getMonth();

  $("monthLabel").textContent =
    shown.toLocaleDateString(undefined, {
      month: "long",
      year: "numeric"
    });

  $("eventMonth").value =
    `${year}-${String(month + 1).padStart(2, "0")}`;

  const grid = $("calendarGrid");
  grid.replaceChildren();

  const first = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();
  const prevDays = new Date(year, month, 0).getDate();

  const count = Math.ceil((first + days) / 7) * 7;
  const todays = new Date();

  for (let i = 0; i < count; i++) {
    const cell = document.createElement("div");
    cell.className = "day";

    let d;
    let inMonth = true;

    if (i < first) {
      d = prevDays - first + i + 1;
      inMonth = false;
    } else if (i >= first + days) {
      d = i - first - days + 1;
      inMonth = false;
    } else {
      d = i - first + 1;
    }

    if (!inMonth) cell.classList.add("muted");

    if (
      inMonth &&
      year === todays.getFullYear() &&
      month === todays.getMonth() &&
      d === todays.getDate()
    ) {
      cell.classList.add("today");
    }

    const num = document.createElement("span");
    num.className = "day-number";
    num.textContent = d;

    cell.append(num);

    if (inMonth) {
      const dayEvents = filtered().filter(e => {
        const dt = new Date(e.starts_at);

        return (
          dt.getFullYear() === year &&
          dt.getMonth() === month &&
          dt.getDate() === d
        );
      });

      dayEvents.forEach(e => {
        const a = document.createElement("a");

        a.className = "event-chip";
        a.href =
          `event.html?slug=${encodeURIComponent(e.slug)}`;
        a.textContent = e.title;

        cell.append(a);
      });
    }

    grid.append(cell);
  }

  const monthEvents = filtered().filter(e => {
    const d = new Date(e.starts_at);

    return (
      d.getFullYear() === year &&
      d.getMonth() === month
    );
  });

  $("calendarEmpty").hidden = monthEvents.length > 0;

  const list = $("eventList");
  list.replaceChildren();

  const upcoming = filtered().sort(
    (a, b) =>
      new Date(a.starts_at) - new Date(b.starts_at)
  );

  $("listEmpty").hidden = upcoming.length > 0;

  upcoming.forEach(e => {
    const card = document.createElement("article");
    card.className = "event-list-card";

    if (e.image_path) {
      const img = document.createElement("img");

      img.src = supabase.storage
        .from("event-posters")
        .getPublicUrl(e.image_path).data.publicUrl;

      img.alt = `Poster for ${e.title}`;
      card.append(img);
    } else {
      const spacer = document.createElement("div");
      card.append(spacer);
    }

    const body = document.createElement("div");
    const h = document.createElement("h3");
    const p = document.createElement("p");
    const loc = document.createElement("p");
    const a = document.createElement("a");

    h.textContent = e.title;
    p.textContent = dateFmt(e.starts_at);

    const venue = locations.find(
      location => location.id === e.location_id
    );

    loc.textContent = [
      venue?.name || e.venue_name,
      venue?.address || e.address,
      e.city,
      e.region
    ].filter(Boolean).join(" · ") ||
      "Location details coming soon";

    a.href =
      `event.html?slug=${encodeURIComponent(e.slug)}`;

    a.textContent = "View event details";

    body.append(h, p, loc, a);
    card.append(body);
    list.append(card);
  });

  $("eventsMessage").textContent = events.length
    ? `${events.length} published event${events.length === 1 ? "" : "s"} available.`
    : "No published events yet. Please check back soon.";

  renderMap();
}

// LOAD EVENTS AND LOCATIONS

async function load() {
  const { data, error } = await supabase
    .from("events")
    .select("*")
    .eq("status", "published")
    .order("starts_at");

  if (error) {
    $("eventsMessage").textContent =
      "Events could not be loaded right now. Please try again later.";

    console.error(error);
    return;
  }

  events = data || [];

  await loadLocations();

  render();
}

// CONTROLS

$("previousMonth").addEventListener("click", () => {
  shown = new Date(
    shown.getFullYear(),
    shown.getMonth() - 1,
    1
  );

  render();
});

$("nextMonth").addEventListener("click", () => {
  shown = new Date(
    shown.getFullYear(),
    shown.getMonth() + 1,
    1
  );

  render();
});

$("eventMonth").addEventListener("change", e => {
  if (!e.target.value) return;

  const [y, m] = e.target.value.split("-").map(Number);

  shown = new Date(y, m - 1, 1);

  render();
});

$("eventType").addEventListener("change", e => {
  selectedType = e.target.value;
  render();
});

$("calendarView").addEventListener("click", () => {
  $("calendarPanel").style.display = "block";
  $("listPanel").style.display = "none";

  $("calendarView").setAttribute("aria-pressed", "true");
  $("listView").setAttribute("aria-pressed", "false");
});

$("listView").addEventListener("click", () => {
  $("calendarPanel").style.display = "none";
  $("listPanel").style.display = "block";

  $("calendarView").setAttribute("aria-pressed", "false");
  $("listView").setAttribute("aria-pressed", "true");
});

// START

initializeMap();
await load();
