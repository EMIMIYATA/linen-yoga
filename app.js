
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
    throw new Error(result.error || "処理に失敗しました");
  }

  return result;
}

function showAuth(register = false) {
  $("authPanel").hidden = false;
  $("memberPanel").hidden = true;
  $("loginForm").hidden = register;
  $("registerForm").hidden = !register;
  $("loginTab").classList.toggle("active", !register);
  $("registerTab").classList.toggle("active", register);
  $("message").textContent = "";
}

$("loginTab").onclick = () => showAuth(false);
$("registerTab").onclick = () => showAuth(true);

async function showMember() {
  const result = await api("me");
if (result.user.role === "admin") {
  location.replace("./admin.html");
  return;
}

const instructorCheck = await fetch(
  "/api/instructor/dashboard",
  {
    credentials: "same-origin",
    cache: "no-store"
  }
);

if (instructorCheck.ok) {
  location.replace("./instructor-dashboard.html");
  return;
}
  $("authPanel").hidden = true;
  $("memberPanel").hidden = false;
  $("memberName").textContent = result.user.name + " 様";
}

$("registerForm").onsubmit = async event => {
  event.preventDefault();

  const button = event.currentTarget.querySelector("button");
  button.disabled = true;

  $("message").textContent = "登録しています…";

  try {
    const consent = $("memberAgreement");
    if (!consent?.checked) throw new Error("規約・プライバシーポリシーへの同意が必要です。画面を再読み込みしてください。");
    await api("register", {
      consent: { accepted: true,
        terms: { version: consent.dataset.termsVersion, sha256: consent.dataset.termsSha },
        privacy: { version: consent.dataset.privacyVersion, sha256: consent.dataset.privacySha }
      },
      name: $("registerName").value.trim(),
      email: $("registerEmail").value.trim(),
      password: $("registerPassword").value
    });

    $("registerPassword").value = "";

    await showMember();

  } catch (error) {
    $("message").textContent = error.message;
  } finally {
    button.disabled = false;
  }
};

$("loginForm").onsubmit = async event => {
  event.preventDefault();

  const button = event.currentTarget.querySelector("button");
  button.disabled = true;

  $("message").textContent = "ログインしています…";

  try {
    await api("login", {
      email: $("loginEmail").value.trim(),
      password: $("loginPassword").value
    });

    $("loginPassword").value = "";

    await showMember();

  } catch (error) {
    $("message").textContent = error.message;
  } finally {
    button.disabled = false;
  }
};

$("logoutButton").onclick = async () => {
  try {
    await api("logout", {});
    showAuth(false);
  } catch (error) {
    $("memberMessage").textContent = error.message;
  }
};

showMember().catch(() => showAuth(false));
