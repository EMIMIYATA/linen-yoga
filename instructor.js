"use strict";

const $ = id => document.getElementById(id);

async function api(path, data) {
  const response = await fetch("/api/" + path, {
    method: data === undefined ? "GET" : "POST",
    credentials: "same-origin",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json"
    },
    body: data === undefined
      ? undefined
      : JSON.stringify(data)
  });

  const result = await response.json();

  if (!response.ok) {
    const error = new Error(
      result.error || "処理に失敗しました。"
    );
    error.status = response.status;
    throw error;
  }

  return result;
}

function message(text) {
  $("message").textContent = text;
}

function lockForm(text) {
  $("applyButton").disabled = true;
  $("applyButton").textContent = text;
}

function showProfile(data) {
  $("displayName").value = data.display_name || "";
  $("qualification").value = data.qualification || "";
  $("profile").value = data.profile || "";
  $("photoUrl").value = data.photo_url || "";

  if (Number(data.approved) === 1) {
    lockForm("承認済み");
    message("講師登録が承認されました。");
  } else if (Number(data.approved) === -1) {
    lockForm("審査結果をご確認ください");
    message("運営事務局へお問い合わせください。");
  } else {
    lockForm("審査中");
    message("講師登録の申請を受け付けました。承認までお待ちください。");
  }

  $("instructorForm")
    .querySelectorAll("input, textarea")
    .forEach(element => {
      element.readOnly = true;
    });
}

async function initialize() {
  lockForm("確認中…");

  try {
    const account = await api("me");

    if (!account.user) {
      lockForm("ログインしてください");
      message("先に会員登録またはログインをしてください。");
      return;
    }

    if (account.user.role === "admin") {
      lockForm("講師用アカウントが必要です");
      message("管理者以外の会員アカウントで申請してください。");
      return;
    }

    const result = await api("instructor/me");

    if (result.instructor) {
      showProfile(result.instructor);
      return;
    }

    $("displayName").value = account.user.name || "";
    $("applyButton").disabled = false;
    $("applyButton").textContent = "講師登録を申請する";
    message("");

  } catch (error) {
    if (error.status === 401) {
      lockForm("ログインしてください");
      message("先に会員ページからログインしてください。");
    } else {
      lockForm("登録機能は準備中です");
      message("現在、講師登録機能を準備しています。");
    }
  }
}

$("instructorForm").addEventListener(
  "submit",
  async event => {
    event.preventDefault();

    lockForm("申請しています…");
    message("");

    try {
      const read = $("contractRead");
      if (!read?.checked) throw new Error("講師契約の内容をご確認ください。画面を再読み込みしてください。");
      await api("instructor/apply", {
        contract_read: { acknowledged: true,
          version: read.dataset.version, sha256: read.dataset.sha
        },
        display_name: $("displayName").value.trim(),
        qualification: $("qualification").value.trim(),
        profile: $("profile").value.trim(),
        photo_url: $("photoUrl").value.trim()
      });

      await initialize();

    } catch (error) {
      message(error.message);

      if (error.status === 409) {
        await initialize();
      } else if (
        error.status === 401 ||
        error.status === 403
      ) {
        lockForm("ログイン状態をご確認ください");
      } else {
        $("applyButton").disabled = false;
        $("applyButton").textContent =
          "講師登録を申請する";
      }
    }
  }
);

initialize();
