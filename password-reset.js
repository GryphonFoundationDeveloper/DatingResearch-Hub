import { supabase } from "./supabase-client.js";

const form = document.getElementById("resetForm");
const message = document.getElementById("resetMessage");
const button = document.getElementById("resetButton");

const { data: { session } } = await supabase.auth.getSession();

if (!session) {
  form.hidden = true;
  message.textContent = "This password-reset link is missing, expired, or has already been used. Return to administrator sign in and request a new link.";
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const password = document.getElementById("newPassword").value;
  const confirmation = document.getElementById("confirmPassword").value;

  if (password.length < 8) {
    message.textContent = "Use a password with at least 8 characters.";
    return;
  }
  if (password !== confirmation) {
    message.textContent = "The passwords do not match.";
    return;
  }

  button.disabled = true;
  message.textContent = "Updating your password…";
  const { error } = await supabase.auth.updateUser({ password });

  if (error) {
    message.textContent = "Password could not be updated: " + error.message;
    button.disabled = false;
    return;
  }

  message.textContent = "Your password has been updated. You can now return to administrator sign in.";
  form.hidden = true;
});
