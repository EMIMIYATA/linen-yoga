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
    password: $("password").value,
remember: $("rememberMe")?.checked === true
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
// 講師審査・管理機能

const instructorMenu = $("instructorsMenu");

instructorMenu.disabled = false;

instructorMenu.addEventListener("click", loadInstructors);

async function loadInstructors() {
  $("contentPanel").hidden = false;
  $("contentTitle").textContent = "講師登録・審査管理";

  const body = $("contentBody");
  body.textContent = "読み込み中…";

  try {
    const data = await api("admin/instructors");

    body.replaceChildren();

    if (!data.instructors.length) {
      body.textContent = "登録講師はまだいません。";
      return;
    }

    for (const item of data.instructors) {
      const card = document.createElement("div");

      card.style.cssText = `
        background:#fcfaf7;
        border:1px solid #ded8ce;
        border-radius:16px;
        padding:20px;
        margin:16px 0;
        color:#625b4f;
      `;

      const name = document.createElement("h3");
      name.textContent = item.display_name;
      card.appendChild(name);

      const status = document.createElement("p");

      status.textContent =
        Number(item.approved) === 1
          ? "承認済み"
          : Number(item.approved) === -1
          ? "否認"
          : "審査中";

      status.style.cssText = `
        color:#78866e;
        font-weight:bold;
      `;

      card.appendChild(status);

      const fields = [
        ["メールアドレス", item.email],
        ["保有資格", item.qualification],
        ["自己紹介・経歴", item.profile],
        ["写真URL", item.photo_url]
      ];

      for (const [label, value] of fields) {
        const heading = document.createElement("p");
        heading.textContent = label;
        heading.style.cssText =
          "font-size:12px;color:#958b7c;margin-bottom:5px;";

        const text = document.createElement("p");
        text.textContent = value || "未登録";
        text.style.cssText =
          "white-space:pre-wrap;overflow-wrap:anywhere;";

        card.append(heading, text);
      }

      if (Number(item.approved) === 0) {
        const actions = document.createElement("div");

        actions.style.cssText =
          "display:flex;gap:10px;margin-top:20px;";

        for (const action of ["approve", "reject"]) {
          const button = document.createElement("button");

          button.type = "button";

          button.textContent =
            action === "approve"
              ? "承認する"
              : "否認する";

          button.style.cssText = `
            flex:1;
            padding:13px;
            border:0;
            border-radius:10px;
            background:${
              action === "approve"
                ? "#929b87"
                : "#b49a91"
            };
            color:white;
            cursor:pointer;
          `;

          button.addEventListener("click", async () => {
            const label =
              action === "approve" ? "承認" : "否認";

            if (!confirm(
              item.display_name + "さんを" +
              label + "しますか？"
            )) return;

            const buttons =
              actions.querySelectorAll("button");

            buttons.forEach(b => b.disabled = true);

            try {
              const result = await api(
                "admin/instructors/review",
                {
                  id: item.id,
                  action: action
                }
              );

              alert(result.message);

              await loadInstructors();
              await loadDashboard();

            } catch (error) {
              alert(error.message);
              buttons.forEach(b => b.disabled = false);
            }
          });

          actions.appendChild(button);
        }

        card.appendChild(actions);
      }

      body.appendChild(card);
    }

  } catch (error) {
    body.textContent =
      "講師一覧を取得できませんでした。" +
      error.message;
  }
}
document.addEventListener("click", async (event) => {
  const button = event.target.closest("#testEmailButton");
  if (!button || button.disabled) return;

  const message = document.getElementById("testEmailMessage");

  button.disabled = true;
  button.textContent = "送信中…";

  try {
    const result = await api("admin/test-email", {});
    message.textContent = result.message;
    alert(result.message);
  } catch (error) {
    message.textContent = error.message;
    alert(error.message);
  } finally {
    button.disabled = false;
    button.textContent = "テストメールを送信する";
  }
});
