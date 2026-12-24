
import { supabase } from "./supabase-client.js";

const loginCard = document.getElementById("loginCard");
const profileCard = document.getElementById("profileCard");
const loginForm = document.getElementById("loginForm");
const loginMessage = document.getElementById("loginMessage");
const profileMessage = document.getElementById("profileMessage");
const signInButton = document.getElementById("signInButton");

const nicknameElement = document.getElementById("profileNickname");
const emailElement = document.getElementById("profileEmail");
const avatarElement = document.getElementById("profileAvatar");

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

async function loadProfile(user) {
  loginCard.hidden = true;
  profileCard.hidden = false;

  profileMessage.textContent = "Loading your latest profile…";
  nicknameElement.textContent = "Loading…";
  emailElement.textContent = user.email || "";

  clearAvatar();

  // Retrieve the signed-in member's profile.
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("nickname, avatar_path")
    .eq("id", user.id)
    .maybeSingle();

  if (error) {
    nicknameElement.textContent = "Profile unavailable";
    profileMessage.textContent =
      "We couldn't load your profile: " + error.message;
    return;
  }

  if (!profile) {
    nicknameElement.textContent = "Profile not set up yet";
    profileMessage.textContent =
      "No public profile was found. Open the iOS app, save your profile, and refresh this page.";
    return;
  }

  nicknameElement.textContent =
    profile.nickname?.trim() || "Nickname not set";

  // Download the profile photo from Supabase Storage.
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
      profileMessage.textContent =
        "Your nickname loaded, but your photo could not be displayed. Check your Storage permissions.";
      return;
    }
  }

  profileMessage.textContent = profile.avatar_path
    ? "Your profile is up to date."
    : "Your nickname loaded. No profile photo is currently saved.";
}

// Member sign-in.
loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  signInButton.disabled = true;
  loginMessage.textContent = "Signing in…";

  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password
  });

  signInButton.disabled = false;

  if (error) {
    loginMessage.textContent = "Sign in failed: " + error.message;
    return;
  }

  await loadProfile(data.user);
});

// Member sign-out.
document.getElementById("signOutButton")
  .addEventListener("click", async () => {
    profileMessage.textContent = "Signing out…";

    const { error } = await supabase.auth.signOut();

    if (error) {
      profileMessage.textContent =
        "Sign out failed: " + error.message;
      return;
    }

    showSignedOut("You have signed out.");
  });

// Refresh profile information from Supabase.
document.getElementById("refreshProfileButton")
  .addEventListener("click", async () => {
    const { data: { user } } = await supabase.auth.getUser();

    if (user) {
      await loadProfile(user);
    } else {
      showSignedOut("Please sign in to view your profile.");
    }
  });

// Restore an existing sign-in when the member returns.
const { data: { session } } = await supabase.auth.getSession();

if (session?.user) {
  await loadProfile(session.user);
}
