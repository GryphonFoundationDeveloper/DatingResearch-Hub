
import { supabase } from "./supabase-client.js";

const $ = (id) => document.getElementById(id);

const loginCard = $("loginCard");
const profileCard = $("profileCard");
const loginForm = $("loginForm");
const loginMessage = $("loginMessage");
const profileMessage = $("profileMessage");
const signInButton = $("signInButton");

const avatarElement = $("profileAvatar");

let currentAvatarUrl = null;

function clearAvatar() {
  if (currentAvatarUrl) {
    URL.revokeObjectURL(currentAvatarUrl);
    currentAvatarUrl = null;
  }

  avatarElement.removeAttribute("src");
  avatarElement.hidden = true;
}

function showSignedOut(message = "") {
  loginCard.hidden = false;
  profileCard.hidden = true;
  loginMessage.textContent = message;
  clearAvatar();
}

function displayList(element, values) {
  element.replaceChildren();

  if (!Array.isArray(values) || values.length === 0) {
    const empty = document.createElement("span");
    empty.textContent = "None listed.";
    element.appendChild(empty);
    return;
  }

  values.forEach((value) => {
    const tag = document.createElement("span");
    tag.className = "profile-tag";
    tag.textContent = value;
    element.appendChild(tag);
  });
}

async function loadProfile(user) {
  loginCard.hidden = true;
  profileCard.hidden = false;

  profileMessage.textContent = "Loading your latest profile…";

  $("profileNickname").textContent = "Loading…";
  $("profileEmail").textContent = user.email || "";

  $("profileBio").textContent = "Not provided.";
  $("profileDiscoverability").textContent = "Loading…";

  $("ageSection").hidden = true;
  $("pronounsSection").hidden = true;

  clearAvatar();

  // Retrieve the public profile fields saved by the iOS app.
  const { data: profile, error } = await supabase
    .from("profiles")
    .select(`
      nickname,
      bio,
      interests,
      relationship_goals,
      is_discoverable,
      avatar_path,
      pronouns,
      show_age,
      show_pronouns
    `)
    .eq("id", user.id)
    .maybeSingle();

  if (error) {
    $("profileNickname").textContent = "Profile unavailable";
    profileMessage.textContent =
      "We couldn't load your profile: " + error.message;
    return;
  }

  if (!profile) {
    $("profileNickname").textContent = "Profile not set up yet";
    profileMessage.textContent =
      "No profile was found. Open the iOS app, save your profile, and refresh this page.";
    return;
  }

  // Nickname and biography.
  $("profileNickname").textContent =
    profile.nickname?.trim() || "Nickname not set";

  $("profileBio").textContent =
    profile.bio?.trim() || "No biography has been added yet.";

  // Interests and relationship goals.
  displayList(
    $("profileInterests"),
    profile.interests
  );

  displayList(
    $("profileGoals"),
    profile.relationship_goals
  );

  // Discoverability.
  $("profileDiscoverability").textContent =
    profile.is_discoverable
      ? "Discoverable"
      : "Not currently discoverable";

  // Pronouns are only displayed when the member has enabled them.
  if (profile.show_pronouns && profile.pronouns?.trim()) {
    $("profilePronouns").textContent = profile.pronouns;
    $("pronounsSection").hidden = false;
  }

  // Age is only requested when the member has enabled age display.
  if (profile.show_age) {
    try {
      const { data: ages, error: ageError } = await supabase
        .rpc("get_public_profile_ages", {
          p_user_ids: [user.id]
        });

      if (!ageError && Array.isArray(ages) && ages.length > 0) {
        $("profileAge").textContent = `${ages[0].age} years old`;
        $("ageSection").hidden = false;
      }
    } catch (error) {
      console.warn("Public age could not be loaded:", error);
    }
  }

  // Retrieve the thumbnail through authenticated Storage access.
  if (profile.avatar_path) {
    const { data: photo, error: photoError } =
      await supabase.storage
        .from("profile-photos")
        .download(profile.avatar_path);

    if (!photoError && photo) {
      currentAvatarUrl = URL.createObjectURL(photo);
      avatarElement.src = currentAvatarUrl;
      avatarElement.hidden = false;
    } else {
      console.warn("Profile photo unavailable:", photoError);
    }
  }

  profileMessage.textContent =
    "Your profile information has been loaded from Supabase.";
}

// Sign in.
loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  signInButton.disabled = true;
  loginMessage.textContent = "Signing in…";

  const email = $("email").value.trim();
  const password = $("password").value;

  const { data, error } =
    await supabase.auth.signInWithPassword({
      email,
      password
    });

  signInButton.disabled = false;

  if (error) {
    loginMessage.textContent =
      "Sign in failed: " + error.message;
    return;
  }

  await loadProfile(data.user);
});

// Sign out.
$("signOutButton").addEventListener("click", async () => {
  profileMessage.textContent = "Signing out…";

  const { error } = await supabase.auth.signOut();

  if (error) {
    profileMessage.textContent =
      "Sign out failed: " + error.message;
    return;
  }

  showSignedOut("You have signed out.");
});

// Refresh.
$("refreshProfileButton").addEventListener("click", async () => {
  profileMessage.textContent = "Refreshing…";

  const { data: { user }, error } =
    await supabase.auth.getUser();

  if (error || !user) {
    showSignedOut("Please sign in to view your profile.");
    return;
  }

  await loadProfile(user);
});

// Restore an existing session when the member returns.
const { data: { session } } =
  await supabase.auth.getSession();

if (session?.user) {
  await loadProfile(session.user);
}
