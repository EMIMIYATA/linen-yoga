"use strict";

const $ = id => document.getElementById(id);

async function api(path, data) {
  const options = {
    method: data === undefined ? "GET" : "POST",
    credentials: "same-origin",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json"
    }
  };

  if (data !== undefined) {
    options.body = JSON.stringify(data);
  }

  const response = await fetch("/api/" + path, options);
  const result = await response.json();

  if (!response.ok) {
    const error = new Error(result.error || "処理に失敗しました");
    error.status = response.status;
    throw error;
  }

  return result;
}

function showLogin(message = "") {
  $("dashboard").hidden = true;
  $("loginPanel").hidden = false;
  $("loginMessage").textContent = message;
  $("password").value = "";
}

async function showDashboard(user) {
  if (user.role !== "admin") {
    showLogin("管理者権限がありません。");
    return;
  }

  $("loginPanel").hidden = true;
  $("dashboard").hidden = false;
  $("adminName").textContent = user.name + " 様";

  await loadDashboard();
}

async function loadDashboard() {
  try {
    const data = await api("admin/dashboard");

    $("userCount").textContent =
      Number(data.users || 0) + " 名";

    $("instructorCount").textContent =
      Number(data.instructors || 0) + " 名";

    $("bookingCount").textContent =
      Number(data.bookings || 0) + " 件";

    $("sales").textContent =
      "¥" + Number(data.sales || 0).toLocaleString("ja-JP");

    $("adminMessage").textContent = "";

  } catch (error) {
    if (error.status === 401 || error.status === 403) {
      showLogin("管理者としてログインしてください。");
      return;
    }

    $("adminMessage").textContent =
      "集計機能は準備中、または取得できません。";
  }
}

$("adminLogin").addEventListener("submit", async event => {
  event.preventDefault();

  const button = event.currentTarget.querySelector("button");
  button.disabled = true;

  $("loginMessage").textContent = "ログインしています…";

  try {
    await api("login", {
      email: $("email").value.trim(),
      password: $("password").value
    });

    const result = await api("me");

    if (result.user.role !== "admin") {
      await api("logout", {});
      showLogin("管理者権限がありません。");
      return;
    }

    $("password").value = "";
    await showDashboard(result.user);

  } catch (error) {
    showLogin(error.message);
  } finally {
    button.disabled = false;
  }
});

$("logoutButton").addEventListener("click", async () => {
  try {
    await api("logout", {});
    showLogin("ログアウトしました。");
  } catch (error) {
    $("adminMessage").textContent =
      "ログアウトに失敗しました。";
  }
});

async function initialize() {
  try {
    const result = await api("me");

    if (result.user.role === "admin") {
      await showDashboard(result.user);
    } else {
      showLogin();
    }
  } catch {
    showLogin();
  }
}

initialize();
