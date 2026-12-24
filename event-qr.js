
import { supabase } from "./supabase-client.js";

// QR library loaded from a CDN.
import QRCode from "https://esm.sh/qrcode@1.5.4";

const $ = id => document.getElementById(id);

let user = null;
let role = null;
let events = [];
let selectedEvent = null;

let refreshInterval = null;
let countdownInterval = null;
let tokenExpiresAt = null;
let generatingToken = false;

// --------------------------------------------------
// MESSAGES
// --------------------------------------------------

function managerMessage(message, isError = false) {
  $("managerMessage").textContent = message;
  $("managerMessage").classList.toggle("error", isError);
}

function qrMessage(message, isError = false) {
  $("qrMessage").textContent = message;
  $("qrMessage").classList.toggle("error", isError);
}

// --------------------------------------------------
// CLEANUP
// --------------------------------------------------

function stopTimers() {
  if (refreshInterval) {
    clearInterval(refreshInterval);
    refreshInterval = null;
  }

  if (countdownInterval) {
    clearInterval(countdownInterval);
    countdownInterval = null;
  }
}

function clearQr() {
  stopTimers();
  tokenExpiresAt = null;

  $("qrCode").replaceChildren();

  $("qrCode").textContent =
    "QR code unavailable";

  $("countdown").textContent =
    "Waiting for QR code…";
}

// --------------------------------------------------
// SESSION
// --------------------------------------------------

async function showSession() {
  const {
    data: { session }
  } = await supabase.auth.getSession();

  user = session?.user || null;

  if (!user) {
    $("loginCard").classList.remove("hidden");
    $("manager").classList.add("hidden");
    $("qrCard").classList.add("hidden");
    $("signOut").classList.add("hidden");
    return;
  }

  const { data: admin, error } = await supabase
    .from("event_admins")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !admin ||
      !["primary", "secondary"].includes(admin.role)) {

    await supabase.auth.signOut();

    $("loginMessage").textContent =
      "This account is not authorized to access the QR display.";

    return;
  }

  role = admin.role;

  $("loginCard").classList.add("hidden");
  $("manager").classList.remove("hidden");
  $("signOut").classList.remove("hidden");

  $("roleLabel").textContent =
    role === "primary"
      ? "Primary administrator — all event QR controls."
      : "Secondary reviewer — QR display for your assigned event only.";

  $("activateSession").classList.toggle(
    "hidden",
    role !== "primary"
  );

  $("deactivateSession").classList.toggle(
    "hidden",
    role !== "primary"
  );

  await loadEvents();
}

// --------------------------------------------------
// LOAD AUTHORIZED EVENTS
// --------------------------------------------------

async function loadEvents() {
  managerMessage("Loading authorized events…");

  const { data, error } = await supabase.rpc(
    "get_venue_qr_accessible_events"
  );

  if (error) {
    managerMessage(
      "Could not load events: " + error.message,
      true
    );
    return;
  }

  events = Array.isArray(data) ? data : [];

  const select = $("eventSelect");

  select.replaceChildren(
    new Option("Choose an event", "")
  );

  for (const event of events) {
    const option = new Option(
      event.event_title,
      event.event_id
    );

    select.add(option);
  }

  if (!events.length) {
    managerMessage(
      "No events are currently assigned or available."
    );
  } else {
    managerMessage(
      "Select an event to manage its QR display."
    );
  }
}

// --------------------------------------------------
// SELECT EVENT
// --------------------------------------------------

$("eventSelect").addEventListener("change", () => {
  stopTimers();

  selectedEvent = events.find(
    event => event.event_id === $("eventSelect").value
  ) || null;

  clearQr();

  $("qrCard").classList.add("hidden");

  const hasEvent = Boolean(selectedEvent);

  $("sessionControls").classList.toggle(
    "hidden",
    !hasEvent
  );

  $("showQr").classList.toggle(
    "hidden",
    !hasEvent
  );

  if (hasEvent) {
    managerMessage(
      "Selected: " + selectedEvent.event_title
    );
  }
});

// --------------------------------------------------
// ACTIVATE SESSION — PRIMARY ONLY
// --------------------------------------------------

$("activateSession").addEventListener(
  "click",
  async () => {
    if (role !== "primary" || !selectedEvent) {
      return;
    }

    managerMessage("Activating QR session…");

    const { error } = await supabase.rpc(
      "activate_venue_qr_session",
      {
        p_event_id: selectedEvent.event_id
      }
    );

    if (error) {
      managerMessage(
        "Could not activate session: " + error.message,
        true
      );
      return;
    }

    managerMessage(
      "QR session activated. You can now display its QR code."
    );
  }
);

// --------------------------------------------------
// DEACTIVATE SESSION — PRIMARY ONLY
// --------------------------------------------------

$("deactivateSession").addEventListener(
  "click",
  async () => {
    if (role !== "primary" || !selectedEvent) {
      return;
    }

    const confirmed = confirm(
      "Deactivate the QR session for this event?"
    );

    if (!confirmed) return;

    stopTimers();

    const { data, error } = await supabase.rpc(
      "deactivate_venue_qr_session",
      {
        p_event_id: selectedEvent.event_id
      }
    );

    if (error) {
      managerMessage(
        "Could not deactivate session: " + error.message,
        true
      );
      return;
    }

    clearQr();

    $("qrCard").classList.add("hidden");

    managerMessage(
      data
        ? "QR session deactivated."
        : "No QR session was found for this event."
    );
  }
);

// --------------------------------------------------
// DISPLAY QR
// --------------------------------------------------

$("showQr").addEventListener("click", async () => {
  if (!selectedEvent) return;

  $("qrCard").classList.remove("hidden");

  $("eventTitle").textContent =
    selectedEvent.event_title;

  await generateQrToken();

  if (tokenExpiresAt) {
    startTimers();
  }
});

// --------------------------------------------------
// GENERATE TOKEN
// --------------------------------------------------

async function generateQrToken() {
  if (!selectedEvent || generatingToken) return;

  generatingToken = true;

  qrMessage("Generating secure QR code…");

  try {
    const { data, error } = await supabase.rpc(
      "generate_venue_qr_token",
      {
        p_event_id: selectedEvent.event_id
      }
    );

    if (error) throw error;

    if (!Array.isArray(data) || !data.length) {
      throw new Error(
        "The server did not return a QR token."
      );
    }

    const result = data[0];

    if (!result.qr_token || !result.expires_at) {
      throw new Error(
        "The QR token response was incomplete."
      );
    }

    const payload = JSON.stringify({
      event_id: selectedEvent.event_id,
      token: result.qr_token
    });

    const qrElement = document.createElement("canvas");

    await QRCode.toCanvas(qrElement, payload, {
      width: 380,
      margin: 2,
      errorCorrectionLevel: "M"
    });

    // Only replace the visible QR after generation succeeds.
    $("qrCode").replaceChildren(qrElement);

    tokenExpiresAt = new Date(
      result.expires_at
    ).getTime();

    $("eventStatus").textContent =
      "QR session active";

    qrMessage("QR code ready.");

    updateCountdown();

  } catch (error) {
    tokenExpiresAt = null;

    $("qrCode").textContent =
      "QR code unavailable";

    $("countdown").textContent =
      "Unable to generate QR code.";

    qrMessage(error.message, true);

    stopTimers();

  } finally {
    generatingToken = false;
  }
}

// --------------------------------------------------
// COUNTDOWN
// --------------------------------------------------

function updateCountdown() {
  if (!tokenExpiresAt) return;

  const remaining = Math.max(
    0,
    Math.ceil(
      (tokenExpiresAt - Date.now()) / 1000
    )
  );

  $("countdown").textContent =
    `QR code refreshes in ${remaining} seconds`;

  if (remaining <= 0) {
    $("countdown").textContent =
      "Refreshing QR code…";
  }
}

// --------------------------------------------------
// AUTOMATIC REFRESH
// --------------------------------------------------

function startTimers() {
  stopTimers();

  countdownInterval = setInterval(
    updateCountdown,
    1000
  );

  // Refresh before the 60-second server expiry.
  refreshInterval = setInterval(
    generateQrToken,
    50000
  );
}

// --------------------------------------------------
// MANUAL REFRESH
// --------------------------------------------------

$("refreshQr").addEventListener("click", async () => {
  if (!selectedEvent) return;

  await generateQrToken();
});

// --------------------------------------------------
// BACK TO EVENT LIST
// --------------------------------------------------

$("backToEvents").addEventListener("click", () => {
  clearQr();

  $("qrCard").classList.add("hidden");

  managerMessage(
    "Select an event to continue."
  );
});

// --------------------------------------------------
// LOGIN
// --------------------------------------------------

$("loginForm").addEventListener(
  "submit",
  async event => {
    event.preventDefault();

    $("loginMessage").textContent =
      "Signing in…";

    const { error } = await supabase.auth.signInWithPassword({
      email: $("email").value.trim(),
      password: $("password").value
    });

    if (error) {
      $("loginMessage").textContent =
        error.message;
      return;
    }

    await showSession();
  }
);

// --------------------------------------------------
// SIGN OUT
// --------------------------------------------------

$("signOut").addEventListener("click", async () => {
  stopTimers();

  await supabase.auth.signOut();

  user = null;
  role = null;
  selectedEvent = null;
  events = [];

  clearQr();

  $("manager").classList.add("hidden");
  $("qrCard").classList.add("hidden");

  await showSession();
});

// --------------------------------------------------
// INITIALIZE
// --------------------------------------------------

await showSession();
