
const encoder = new TextEncoder();

function json(data, status = 200, headers = {}) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      ...headers
    }
  });
}

function hex(bytes) {
  return Array.from(new Uint8Array(bytes))
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
}

async function digest(value) {
  return hex(await crypto.subtle.digest(
    "SHA-256", encoder.encode(value)
  ));
}

async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2",
    salt: encoder.encode(salt),
    iterations: 100000,
    hash: "SHA-256"
  }, key, 256);

  return hex(bits);
}

function cookieToken(request) {
  return (request.headers.get("Cookie") || "")
    .match(/(?:^|;\s*)linen_session=([a-f0-9]{64})(?:;|$)/)?.[1];
}

async function currentUser(request, env) {
  const token = cookieToken(request);
  if (!token) return null;

  return env.DB.prepare(`
    SELECT u.id, u.name, u.email, u.role
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ?
    AND s.expires_at > ?
  `).bind(
    await digest(token),
    new Date().toISOString()
  ).first();
}

async function loginSession(env, userId, remember = true) {
  const token = hex(
    crypto.getRandomValues(new Uint8Array(32))
  );

  const expires = new Date(
    Date.now() + 7 * 86400000
  ).toISOString();

  await env.DB.prepare(`
    INSERT INTO sessions
    (token_hash, user_id, expires_at)
    VALUES (?, ?, ?)
  `).bind(
    await digest(token), userId, expires
  ).run();

  return `linen_session=${token}; Path=/; HttpOnly; Secure; SameSite=Strict${remember ? '; Max-Age=604800' : ''}`;
}
// Registration-phase intake evidence; this is not the electronic-signature ledger.
const INTAKE_DOCS = {
  "terms": {
    "version": "2026-12-25-01",
    "sha256": "e288446484121c474ced6ecf1f898bdd140ff3fa0e62508fa7cae10221a5a20f",
    "path": "/linen_terms.html"
  },
  "privacy": {
    "version": "2026-12-25-01",
    "sha256": "34b2cbf95ba9264c757460b5aa9d9e10855ecd2f6791262db2621a1732e6af84",
    "path": "/linen_privacy.html"
  },
  "contract-instructor": {
    "version": "2026-12-25-01",
    "sha256": "3635f6c1de153591be4d664b84141c4c62c88647e08e191dd1cc1a6b6f51c639",
    "path": "/linen_teacher_contract.html"
  }
};
function intakeDocMatches(input, kind) {
  const doc = INTAKE_DOCS[kind];
  return input?.version === doc.version && input?.sha256 === doc.sha256;
}
async function verifyIntakeAssets(env, url, kinds) {
  for (const kind of kinds) {
    const doc = INTAKE_DOCS[kind];
    let res = await env.ASSETS.fetch(new Request(new URL(doc.path, url.origin)));
    // Static assets may canonicalize /name.html to /name. Follow only that
    // exact same-origin alias via the binding (never an external URL).
    if ([301, 302, 307, 308].includes(res.status) && res.headers.has("Location")) {
      const target = new URL(res.headers.get("Location"), url.origin);
      if (target.origin !== url.origin || target.pathname !== doc.path.slice(0, -5) ||
          target.search || target.hash) throw new Error("intake_doc_redirect_mismatch");
      res = await env.ASSETS.fetch(new Request(target));
    }
    if (res.status !== 200 || hex(await crypto.subtle.digest("SHA-256", await res.arrayBuffer())) !== doc.sha256) {
      throw new Error("intake_doc_asset_mismatch");
    }
  }
}
function duplicateConstraint(error, column) {
  // D1 reports SQLite constraint failures; no other write error is downgraded.
  return String(error?.message || error).includes("UNIQUE constraint failed: " + column);
}
async function sendEmail(env, to, subject, html) {
  const response = await fetch(
    "https://api.resend.com/emails",
    {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM,
        to: [to],
        subject,
        html
      })
    }
  );

  if (!response.ok) {
    throw new Error("メール送信に失敗しました");
  }

  return await response.json();
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    try {

      // Registration-only release: all public lesson discovery and new booking are closed.
      // Keep prior-account login, instructor intake, and existing booking reads/cancels unchanged.
      if ((method === "GET" || method === "HEAD") &&
          ["/lessons", "/lessons/", "/lessons.html", "/booking", "/booking/", "/booking.html", "/instructor-profile", "/instructor-profile/", "/instructor-profile.html"].includes(path)) {
        // Own-profile edit is existing authenticated management, not public listing.
        if (["/instructor-profile", "/instructor-profile/", "/instructor-profile.html"].includes(path) &&
            url.searchParams.get("mode") === "edit" && !url.searchParams.has("id")) {
          return env.ASSETS.fetch(request);
        }
        const target = new URL("/preparing.html", url.origin);
        return new Response(null, {
          status: 302,
          headers: {"Location": target.href, "Cache-Control": "no-store"}
        });
      }
      if ((path === "/api/bookings" && method === "POST") ||
          ["/api/lessons", "/api/lesson-detail", "/api/availability", "/api/instructors", "/api/instructor-detail"].includes(path)) {
        return json({
          success: false,
          error: "レッスンの購入・月額・無料体験の申込みは準備中です。",
          state: "preparing"
        }, 503);
      }
      if (path === "/api/health") {
        await env.DB.prepare("SELECT 1").first();

        return json({
          success: true,
          app: "linen",
          database: "connected"
        });
      }

      if (!path.startsWith("/api/")) {
        return env.ASSETS.fetch(request);
      }

      if (method === "POST") {
        if (
          request.headers.get("Origin") !== url.origin ||
          !request.headers.get("Content-Type")
            ?.includes("application/json")
        ) {
          return json({
            error: "不正なリクエストです"
          }, 403);
        }
      }

      // 会員登録
      if (path === "/api/register" &&
          method === "POST") {

        const data = await request.json();

        if (data?.consent?.accepted !== true) {
          return json({error: "利用規約・プライバシーポリシーへの同意が必要です。画面を再読み込みしてください。"}, 400);
        }
        if (!intakeDocMatches(data.consent.terms, "terms") ||
            !intakeDocMatches(data.consent.privacy, "privacy")) {
          return json({error: "規約の版が変わりました。画面を再読み込みし、再確認してください。"}, 409);
        }

        const name = String(data.name || "").trim();
        const email = String(data.email || "")
          .trim().toLowerCase();
        const password = String(data.password || "");

        if (
          !name || name.length > 100 ||
          email.length > 254 ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
          password.length < 12 ||
          password.length > 128
        ) {
          return json({
            error: "入力内容を確認してください。パスワードは12文字以上です。"
          }, 400);
        }

        const salt = hex(
          crypto.getRandomValues(new Uint8Array(16))
        );

        const hash = await hashPassword(password, salt);

        await verifyIntakeAssets(env, url, ["terms", "privacy"]).catch(e => console.warn("linen-intake-doc", e.message));
        const terms = INTAKE_DOCS.terms;
        const privacy = INTAKE_DOCS.privacy;
        const token = hex(crypto.getRandomValues(new Uint8Array(32)));
        const tokenHash = await digest(token);
        const expires = new Date(Date.now() + 7 * 86400000).toISOString();

        try {
          // D1 batch is atomic; never leave an account or a session without both records.
          // No ON CONFLICT DO NOTHING: a duplicate account aborts the entire batch.
          await env.DB.batch([
            env.DB.prepare(`
              INSERT INTO users (name, email, password_hash, role)
              VALUES (?, ?, ?, 'customer')
            `).bind(name, email, salt + ":" + hash),
            env.DB.prepare(`
              INSERT INTO linen_intake_acknowledgements
                (user_id, kind, version, sha256, action, instructor_id)
              VALUES
                ((SELECT id FROM users WHERE email=?), 'terms', ?, ?, 'member_agreement', NULL),
                ((SELECT id FROM users WHERE email=?), 'privacy', ?, ?, 'member_agreement', NULL)
            `).bind(email, terms.version, terms.sha256, email, privacy.version, privacy.sha256),
            env.DB.prepare(`
              INSERT INTO sessions (token_hash, user_id, expires_at)
              VALUES (?, (SELECT id FROM users WHERE email=?), ?)
            `).bind(tokenHash, email, expires)
          ]);
        } catch (error) {
          if (duplicateConstraint(error, "users.email")) {
            return json({error: "この情報では登録できません"}, 409);
          }
          throw error;
        }

        const cookie = `linen_session=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=604800`;

        return json({
          success: true,
          message: "会員登録が完了しました"
        }, 201, {
          "Set-Cookie": cookie
        });
      }
// パスワード再設定メール
if (path === "/api/password/forgot" && method === "POST") {
  if (request.headers.get("Origin") !== url.origin) {
    return json({ error: "許可されていない操作です" }, 403);
  }

  const data = await request.json();
  const email = String(data.email || "").trim().toLowerCase();

  const message = "登録済みの場合、再設定メールが送信されます。";

  if (!email || email.length > 254) {
    return json({ success: true, message });
  }

  const user = await env.DB.prepare(
    "SELECT id, email FROM users WHERE email = ?"
  ).bind(email).first();

  if (user) {
    const token = hex(crypto.getRandomValues(new Uint8Array(32)));
    const tokenHash = await digest(token);
    const expires = new Date(Date.now() + 1800000).toISOString();

    const result = await env.DB.prepare(`
      INSERT INTO password_resets
      (token_hash, user_id, expires_at)
      SELECT ?, ?, ?
      WHERE NOT EXISTS (
        SELECT 1 FROM password_resets
        WHERE user_id = ?
        AND created_at > datetime('now', '-5 minutes')
      )
    `).bind(tokenHash, user.id, expires, user.id).run();

    if (result.meta.changes > 0) {
      const link = "https://linen-yoga.emikurekura.workers.dev/reset-password.html#" + token;

      try {
        await sendEmail(
          env,
          user.email,
          "linen｜パスワード再設定",
          `<h2>linen</h2>
          <p>パスワード再設定のお申し込みを受け付けました。</p>
          <p><a href="${link}">パスワードを再設定する</a></p>
          <p>有効期限は30分です。</p>
          <p>お心当たりがない場合は、このメールを破棄してください。</p>`
        );
      } catch {
        console.error("Password reset email failed");
      }
    }
  }

  return json({ success: true, message });
}

// 新しいパスワードの登録
if (path === "/api/password/reset" && method === "POST") {
  if (request.headers.get("Origin") !== url.origin) {
    return json({ error: "許可されていない操作です" }, 403);
  }

  const data = await request.json();
  const token = String(data.token || "");
  const password = String(data.password || "");

  if (password.length < 12 || password.length > 128) {
    return json({
      error: "パスワードは12〜128文字で入力してください"
    }, 400);
  }

  if (!/^[a-f0-9]{64}$/.test(token)) {
    return json({ error: "無効な再設定リンクです" }, 400);
  }

  const tokenHash = await digest(token);
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await hashPassword(password, salt);
  const now = new Date().toISOString();

  const validToken = `
    SELECT user_id FROM password_resets
    WHERE token_hash = ?
    AND used_at IS NULL
    AND expires_at > ?
  `;

  const results = await env.DB.batch([
    env.DB.prepare(`
      UPDATE users SET password_hash = ?
      WHERE id IN (${validToken})
    `).bind(salt + ":" + hash, tokenHash, now),

    env.DB.prepare(`
      DELETE FROM sessions
      WHERE user_id IN (${validToken})
    `).bind(tokenHash, now),

    env.DB.prepare(`
      UPDATE password_resets SET used_at = ?
      WHERE used_at IS NULL
      AND user_id IN (${validToken})
    `).bind(now, tokenHash, now)
  ]);

  if (!results[0].meta.changes) {
    return json({
      error: "リンクが無効、または有効期限切れです"
    }, 400);
  }

  return json({
    success: true,
    message: "パスワードを変更しました"
  });
}
      // ログイン
      if (path === "/api/login" &&
          method === "POST") {

        const data = await request.json();

        const email = String(data.email || "")
          .trim().toLowerCase();
        const password = String(data.password || "");

        if (email.length > 254 ||
            password.length > 128) {
          return json({
            error: "入力内容を確認してください"
          }, 400);
        }

        const user = await env.DB.prepare(`
          SELECT * FROM users WHERE email = ?
        `).bind(email).first();

        const [salt, stored] = (
          user?.password_hash ||
          "00000000000000000000000000000000:" +
          "0".repeat(64)
        ).split(":");

        const hash = await hashPassword(password, salt);

        const valid = crypto.subtle.timingSafeEqual(
          encoder.encode(hash),
          encoder.encode(stored)
        );

        if (!user || !valid) {
          return json({
            error: "メールアドレスまたはパスワードが違います"
          }, 401);
        }

        const cookie = await loginSession(
  env,
  user.id,
  user.role === "admin" ? data.remember === true : true
);

        return json({
          success: true,
          name: user.name,
          role: user.role
        }, 200, {
          "Set-Cookie": cookie
        });
      }

      // マイページ
      if (path === "/api/me" &&
          method === "GET") {

        const user = await currentUser(request, env);

        if (!user) {
          return json({
            error: "ログインしてください"
          }, 401);
        }

        return json({
          success: true,
          user
        });
      }

      // 管理者専用API
      if (path.startsWith("/api/admin/") &&
    path !== "/api/admin/instructors" &&
    path !== "/api/admin/instructors/review") {const admin = await currentUser(request, env);

        if (!admin) {
          return json({
            error: "ログインしてください"
          }, 401);
        }

        if (admin.role !== "admin") {
          return json({
            error: "管理者権限がありません"
          }, 403);
        }
// 管理者メール送信テスト
if (
  path === "/api/admin/test-email" &&
  method === "POST"
) {
  if (request.headers.get("Origin") !== url.origin) {
    return json({ error: "許可されていない操作です" }, 403);
  }

  try {
    await sendEmail(
      env,
      admin.email,
      "linen｜メール送信テスト",
      "<h2>linen</h2><p>メール送信テストに成功しました。</p>"
    );

    return json({
      success: true,
      message: "テストメールを送信しました"
    });
  } catch {
    return json({
      error: "メール送信に失敗しました"
    }, 500);
  }
}
        // ダッシュボード集計
        if (
          path === "/api/admin/dashboard" &&
          method === "GET"
        ) {

          const results = await env.DB.batch([

            env.DB.prepare(`
              SELECT COUNT(*) AS total
              FROM users
              WHERE role = 'customer'
            `),

            env.DB.prepare(`
              SELECT COUNT(*) AS total
              FROM instructors
            `),

            env.DB.prepare(`
              SELECT COUNT(*) AS total
              FROM bookings b
              JOIN schedules s
                ON s.id = b.schedule_id
              JOIN lessons l
                ON l.id = s.lesson_id
              WHERE b.status = 'confirmed'
                AND l.is_trial = 1
            `),

            env.DB.prepare(`
              SELECT COALESCE(SUM(amount), 0) AS total
              FROM payments
              WHERE status = 'paid'
              AND strftime(
                '%Y-%m', created_at, '+9 hours'
              ) = strftime(
                '%Y-%m', 'now', '+9 hours'
              )
            `)

          ]);

          return json({
            success: true,
            users: results[0].results[0].total,
            instructors: results[1].results[0].total,
            bookings: results[2].results[0].total,
            sales: results[3].results[0].total
          });
        }

        return json({
          error: "Not found"
        }, 404);
      }

// 講師プロフィール確認
if (
  url.pathname === "/api/instructor/me" &&
  request.method === "GET"
) {
  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください。"
    }, 401);
  }

  const instructor = await env.DB.prepare(
    "SELECT * FROM instructors WHERE user_id = ?"
  ).bind(user.id).first();

  return json({
    success: true,
    instructor: instructor || null
  });
}

// 講師登録申請
if (
  url.pathname === "/api/instructor/apply" &&
  request.method === "POST"
) {
  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください。"
    }, 401);
  }

  if (user.role !== "customer") {
    return json({
      error: "一般会員アカウントで申請してください。"
    }, 403);
  }

  if (
    request.headers.get("Origin") !== url.origin
  ) {
    return json({
      error: "不正なリクエストです。"
    }, 403);
  }

  const data = await request.json();

  if (data?.contract_read?.acknowledged !== true) {
    return json({error: "講師契約の内容をご確認ください。画面を再読み込みしてください。"}, 400);
  }
  if (!intakeDocMatches(data.contract_read, "contract-instructor")) {
    return json({error: "講師契約の版が変わりました。画面を再読み込みし、再確認してください。"}, 409);
  }

  const displayName =
    String(data.display_name || "").trim();

  const profile =
    String(data.profile || "").trim();

  const qualification =
    String(data.qualification || "").trim();

  const photoUrl =
    String(data.photo_url || "").trim();

  if (
    !displayName ||
    !profile ||
    displayName.length > 80 ||
    profile.length > 3000 ||
    qualification.length > 1000 ||
    photoUrl.length > 2048
  ) {
    return json({
      error: "入力内容をご確認ください。"
    }, 400);
  }

  if (photoUrl) {
    try {
      const photo = new URL(photoUrl);

      if (photo.protocol !== "https:") {
        throw new Error();
      }
    } catch {
      return json({
        error: "写真はHTTPSのURLを入力してください。"
      }, 400);
    }
  }

  await verifyIntakeAssets(env, url, ["contract-instructor"]).catch(e => console.warn("linen-intake-doc", e.message));
  const doc = INTAKE_DOCS["contract-instructor"];

  try {
    // A read acknowledgement is NOT agreement/signature or approval.
    await env.DB.batch([
      env.DB.prepare(`
        INSERT INTO instructors (
          user_id, display_name, profile, qualification, photo_url, approved, created_at
        ) VALUES (?, ?, ?, ?, ?, 0, ?)
      `).bind(user.id, displayName, profile, qualification, photoUrl, new Date().toISOString()),
      env.DB.prepare(`
        INSERT INTO linen_intake_acknowledgements
          (user_id, kind, version, sha256, action, instructor_id)
        VALUES (?, 'contract-instructor', ?, ?, 'instructor_read',
          (SELECT id FROM instructors WHERE user_id=?))
      `).bind(user.id, doc.version, doc.sha256, user.id)
    ]);
  } catch (error) {
    if (duplicateConstraint(error, "instructors.user_id")) {
      return json({error: "すでに講師登録されています。"}, 409);
    }
    throw error;
  }

  return json({
    success: true,
    message: "講師登録を受け付けました。"
  }, 201);
}
      // 管理者：講師一覧・審査
if (
  url.pathname === "/api/admin/instructors" ||
  url.pathname === "/api/admin/instructors/review"
) {
  const user = await currentUser(request, env);

  if (!user || user.role !== "admin") {
    return json({
      error: "管理者権限が必要です。"
    }, 403);
  }

  // 講師一覧の取得
  if (
    url.pathname === "/api/admin/instructors" &&
    request.method === "GET"
  ) {
    const result = await env.DB.prepare(`
      SELECT
        instructors.*,
        users.email
      FROM instructors
      JOIN users
        ON users.id = instructors.user_id
      ORDER BY instructors.created_at DESC
    `).all();

    return json({
      success: true,
      instructors: result.results
    });
  }

  // 講師の承認・否認
  if (
    url.pathname === "/api/admin/instructors/review" &&
    request.method === "POST"
  ) {
    if (
      request.headers.get("Origin") !== url.origin
    ) {
      return json({
        error: "不正なリクエストです。"
      }, 403);
    }

    let data;

    try {
      data = await request.json();
    } catch {
      return json({
        error: "入力内容が正しくありません。"
      }, 400);
    }

    const id = Number(data?.id);
    const action = data?.action;

    if (
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      !["approve", "reject"].includes(action)
    ) {
      return json({
        error: "入力内容をご確認ください。"
      }, 400);
    }

    const approved =
      action === "approve" ? 1 : -1;

    const result = await env.DB.prepare(`
      UPDATE instructors
      SET approved = ?
      WHERE id = ? AND approved = 0
    `).bind(approved, id).run();

    if (!result.meta.changes) {
      return json({
        error: "審査対象がないか、審査済みです。"
      }, 409);
    }

    return json({
      success: true,
      message: approved === 1
        ? "講師を承認しました。"
        : "講師を否認しました。"
    });
  }

  return json({
    error: "対応していない操作です。"
  }, 405);
}// 講師専用マイページ
if (
  path === "/api/instructor/dashboard" &&
  method === "GET"
) {
  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  const instructor = await env.DB.prepare(`
    SELECT *
    FROM instructors
    WHERE user_id = ?
    AND approved = 1
  `).bind(user.id).first();

  if (!instructor) {
    return json({
      error: "承認済みの講師のみ利用できます"
    }, 403);
  }

  return json({
    success: true,
    name: instructor.display_name || user.name,
    approved: true
  });
}    // 講師専用レッスン管理
if (path === "/api/instructor/lessons") {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  const instructor = await env.DB.prepare(`
    SELECT id FROM instructors
    WHERE user_id = ?
    AND approved = 1
  `).bind(user.id).first();

  if (!instructor) {
    return json({
      error: "承認済みの講師のみ利用できます"
    }, 403);
  }

  // 自分のレッスン一覧
  if (method === "GET") {

    const result = await env.DB.prepare(`
      SELECT lessons.*
      FROM lessons
      WHERE instructor_id = ?
      ORDER BY id DESC
    `).bind(instructor.id).all();

    return json({
      success: true,
      lessons: result.results
    });
  }

  // 新しいレッスンの登録
  if (method === "POST") {

    if (request.headers.get("Origin") !== url.origin) {
      return json({
        error: "不正なリクエストです"
      }, 403);
    }

    let data;

    try {
      data = await request.json();
    } catch {
      return json({
        error: "入力内容が正しくありません"
      }, 400);
    }

    const title = String(data?.title || "").trim();
    const description = String(data?.description || "").trim();
    const lessonType = String(data?.lesson_type || "");
    const duration = Number(data?.duration);
    const isTrial = data?.is_trial === true ? 1 : 0;
    const price = isTrial ? 0 : Number(data?.price);

    const types = [
      "personal",
      "group",
      "diet",
      "monthly"
    ];

    if (
      !title ||
      title.length > 100 ||
      description.length > 3000 ||
      !types.includes(lessonType) ||
      !Number.isInteger(duration) ||
      duration < 10 ||
      duration > 180 ||
      !Number.isInteger(price) ||
      price < 0 ||
      price > 1000000
    ) {
      return json({
        error: "入力内容をご確認ください"
      }, 400);
    }

    const result = await env.DB.prepare(`
      INSERT INTO lessons (
        instructor_id,
        title,
        description,
        lesson_type,
        duration,
        price,
        is_trial,
        active
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, 0)
    `).bind(
      instructor.id,
      title,
      description,
      lessonType,
      duration,
      price,
      isTrial
    ).run();

    return json({
      success: true,
      message: "レッスンを登録しました",
      lesson_id: result.meta.last_row_id
    }, 201);
  }

  return json({
    error: "対応していない操作です"
  }, 405);
}
     // 講師専用スケジュール管理
if (path === "/api/instructor/schedules") {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  const instructor = await env.DB.prepare(`
    SELECT id FROM instructors
    WHERE user_id = ?
    AND approved = 1
  `).bind(user.id).first();

  if (!instructor) {
    return json({
      error: "承認済みの講師のみ利用できます"
    }, 403);
  }

  // スケジュール一覧
  if (method === "GET") {

    const result = await env.DB.prepare(`
      SELECT schedules.*,
        lessons.title,
        lessons.duration,
        lessons.lesson_type
      FROM schedules
      JOIN lessons
        ON schedules.lesson_id = lessons.id
      WHERE lessons.instructor_id = ?
      ORDER BY schedules.start_at ASC
    `).bind(instructor.id).all();

    return json({
      success: true,
      schedules: result.results
    });
  }

  // 開催日時の登録
  if (method === "POST") {

    if (request.headers.get("Origin") !== url.origin) {
      return json({
        error: "不正なリクエストです"
      }, 403);
    }

    let data;

    try {
      data = await request.json();
    } catch {
      return json({
        error: "入力内容が正しくありません"
      }, 400);
    }

    const lessonId = Number(data?.lesson_id);
    const startAt = String(data?.start_at || "");
    const capacity = Number(data?.capacity);
    const meetingUrl = String(
      data?.meeting_url || ""
    ).trim();

    if (
      !Number.isInteger(lessonId) ||
      lessonId < 1 ||
      !/(Z|[+-]\d{2}:\d{2})$/.test(startAt) ||
      !Number.isFinite(Date.parse(startAt)) ||
      Date.parse(startAt) <= Date.now() ||
      !Number.isInteger(capacity) ||
      capacity < 1 ||
      capacity > 100
    ) {
      return json({
        error: "開催日時・定員をご確認ください"
      }, 400);
    }

    if (meetingUrl) {
      try {
        const meeting = new URL(meetingUrl);

        if (
          meeting.protocol !== "https:" ||
          meeting.username ||
          meeting.password ||
          meetingUrl.length > 2000
        ) {
          throw new Error();
        }

      } catch {
        return json({
          error: "正しいHTTPSのURLを入力してください"
        }, 400);
      }
    }

    // 自分のレッスンか確認
    const lesson = await env.DB.prepare(`
      SELECT id, duration, lesson_type
      FROM lessons
      WHERE id = ?
      AND instructor_id = ?
    `).bind(
      lessonId,
      instructor.id
    ).first();

    if (!lesson) {
      return json({
        error: "レッスンが見つかりません"
      }, 404);
    }

    if (
      lesson.lesson_type === "personal" &&
      capacity !== 1
    ) {
      return json({
        error: "パーソナルレッスンの定員は1名です"
      }, 400);
    }

    const start = new Date(startAt);
    const end = new Date(
      start.getTime() +
      Number(lesson.duration) * 60000
    );

    // 開催時間の重複を防止
    const result = await env.DB.prepare(`
      INSERT INTO schedules (
        lesson_id,
        start_at,
        capacity,
        meeting_url,
        status
      )
      SELECT ?, ?, ?, ?, 'available'
      WHERE NOT EXISTS (
        SELECT 1
        FROM schedules s
        JOIN lessons l
          ON s.lesson_id = l.id
        WHERE l.instructor_id = ?
        AND s.status != 'cancelled'
        AND julianday(s.start_at) < julianday(?)
        AND (
          julianday(s.start_at)
          + l.duration / 1440.0
        ) > julianday(?)
      )
    `).bind(
      lessonId,
      start.toISOString(),
      capacity,
      meetingUrl || null,
      instructor.id,
      end.toISOString(),
      start.toISOString()
    ).run();

    if (result.meta.changes === 0) {
      return json({
        error: "同じ時間帯に別のレッスンがあります"
      }, 409);
    }

    return json({
      success: true,
      message: "スケジュールを登録しました",
      schedule_id: result.meta.last_row_id
    }, 201);
  }

  return json({
    error: "対応していない操作です"
  }, 405);
}
     // 講師専用レッスン編集・公開管理
if (path === "/api/instructor/lesson-manage") {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  const instructor = await env.DB.prepare(`
    SELECT id FROM instructors
    WHERE user_id = ?
    AND approved = 1
  `).bind(user.id).first();

  if (!instructor) {
    return json({
      error: "承認済みの講師のみ利用できます"
    }, 403);
  }

  if (method !== "POST") {
    return json({
      error: "対応していない操作です"
    }, 405);
  }

  if (request.headers.get("Origin") !== url.origin) {
    return json({
      error: "不正なリクエストです"
    }, 403);
  }

  let data;

  try {
    data = await request.json();
  } catch {
    return json({
      error: "入力内容が正しくありません"
    }, 400);
  }

  const lessonId = Number(data?.lesson_id);
  const action = String(data?.action || "");

  if (!Number.isInteger(lessonId) || lessonId < 1) {
    return json({
      error: "レッスンを選択してください"
    }, 400);
  }

  const lesson = await env.DB.prepare(`
    SELECT * FROM lessons
    WHERE id = ?
    AND instructor_id = ?
  `).bind(
    lessonId,
    instructor.id
  ).first();

  if (!lesson) {
    return json({
      error: "レッスンが見つかりません"
    }, 404);
  }

  // レッスンを公開する
  if (action === "publish") {

    const schedule = await env.DB.prepare(`
      SELECT id FROM schedules
      WHERE lesson_id = ?
      AND status = 'available'
      AND julianday(start_at) > julianday('now')
      LIMIT 1
    `).bind(lessonId).first();

    if (!schedule) {
      return json({
        error: "先に開催スケジュールを登録してください"
      }, 400);
    }

    await env.DB.prepare(`
      UPDATE lessons
      SET active = 1
      WHERE id = ?
      AND instructor_id = ?
    `).bind(
      lessonId,
      instructor.id
    ).run();

    return json({
      success: true,
      message: "公開設定に変更しました"
    });
  }

  // 非公開・掲載停止
  if (
    action === "unpublish" ||
    action === "archive"
  ) {

    await env.DB.prepare(`
      UPDATE lessons
      SET active = 0
      WHERE id = ?
      AND instructor_id = ?
    `).bind(
      lessonId,
      instructor.id
    ).run();

    return json({
      success: true,
      message: "レッスンを非公開にしました"
    });
  }

  // レッスン内容を編集
  if (action === "edit") {

    const title = String(
      data?.title || ""
    ).trim();

    const description = String(
      data?.description || ""
    ).trim();

    const isTrial =
      data?.is_trial === true ? 1 : 0;

    const price =
      isTrial ? 0 : Number(data?.price);

    if (
      !title ||
      title.length > 100 ||
      description.length > 3000 ||
      !Number.isInteger(price) ||
      price < 0 ||
      price > 1000000
    ) {
      return json({
        error: "入力内容をご確認ください"
      }, 400);
    }

    // 公開中のレッスンは先に非公開にする
    if (Number(lesson.active) === 1) {
      return json({
        error: "編集する前に非公開にしてください"
      }, 409);
    }

    // 開催枠がある場合は料金変更を制限
    const schedule = await env.DB.prepare(`
      SELECT id FROM schedules
      WHERE lesson_id = ?
      LIMIT 1
    `).bind(lessonId).first();

    if (
      schedule &&
      (
        Number(lesson.price) !== price ||
        Number(lesson.is_trial) !== isTrial
      )
    ) {
      return json({
        error: "開催枠が登録済みのため、料金変更には新しいレッスンを作成してください"
      }, 409);
    }

    await env.DB.prepare(`
      UPDATE lessons
      SET title = ?,
          description = ?,
          price = ?,
          is_trial = ?
      WHERE id = ?
      AND instructor_id = ?
    `).bind(
      title,
      description,
      price,
      isTrial,
      lessonId,
      instructor.id
    ).run();

    return json({
      success: true,
      message: "レッスンを更新しました"
    });
  }

  return json({
    error: "操作内容が正しくありません"
  }, 400);
}
     // お客様向けレッスン検索
if (
  path === "/api/lessons" &&
  method === "GET"
) {

  const keyword = (
    url.searchParams.get("q") || ""
  ).trim().slice(0, 100);

  const category =
    url.searchParams.get("category") || "all";

  const categories = [
    "all",
    "trial",
    "personal",
    "group",
    "diet",
    "monthly"
  ];

  if (!categories.includes(category)) {
    return json({
      error: "カテゴリーが正しくありません"
    }, 400);
  }

  const conditions = [
    "l.active = 1",
    "i.approved = 1",
    "s.status = 'available'",
    "julianday(s.start_at) > julianday('now')"
  ];

  const values = [];

  if (category === "trial") {

    conditions.push("l.is_trial = 1");

  } else if (category !== "all") {

    conditions.push("l.lesson_type = ?");
    values.push(category);

  }

  if (keyword) {

    conditions.push(`
      (
        l.title LIKE ?
        OR l.description LIKE ?
        OR i.display_name LIKE ?
        OR i.profile LIKE ?
      )
    `);

    const search = "%" + keyword + "%";

    values.push(
      search,
      search,
      search,
      search
    );

  }

  const result = await env.DB.prepare(`
    SELECT
      l.id,
      l.title,
      l.description,
      l.lesson_type,
      l.duration,
      l.price,
      l.is_trial,
      i.id AS instructor_id,
      i.display_name AS instructor_name,
      i.photo_url AS instructor_photo,
      MIN(s.start_at) AS next_start_at
    FROM lessons l
    JOIN instructors i
      ON l.instructor_id = i.id
    JOIN schedules s
      ON s.lesson_id = l.id
    WHERE ${conditions.join(" AND ")}
    GROUP BY l.id
    ORDER BY next_start_at ASC
    LIMIT 100
  `).bind(...values).all();

  return json({
    success: true,
    lessons: result.results
  });

}


// お客様向けレッスン詳細
if (
  path === "/api/lesson-detail" &&
  method === "GET"
) {

  const lessonId = Number(
    url.searchParams.get("id")
  );

  if (
    !Number.isInteger(lessonId) ||
    lessonId < 1
  ) {
    return json({
      error: "レッスンを選択してください"
    }, 400);
  }

  const lesson = await env.DB.prepare(`
    SELECT
      l.id,
      l.title,
      l.description,
      l.lesson_type,
      l.duration,
      l.price,
      l.is_trial,
      i.id AS instructor_id,
      i.display_name AS instructor_name,
      i.profile AS instructor_profile,
      i.qualification,
      i.photo_url AS instructor_photo
    FROM lessons l
    JOIN instructors i
      ON l.instructor_id = i.id
    WHERE l.id = ?
    AND l.active = 1
    AND i.approved = 1
  `).bind(lessonId).first();

  if (!lesson) {
    return json({
      error: "公開中のレッスンが見つかりません"
    }, 404);
  }

  const result = await env.DB.prepare(`
    SELECT
      id,
      lesson_id,
      start_at,
      capacity,
      status
    FROM schedules
    WHERE lesson_id = ?
    AND status = 'available'
    AND julianday(start_at) > julianday('now')
    ORDER BY start_at ASC
    LIMIT 100
  `).bind(lessonId).all();

  return json({
    success: true,
    lesson: lesson,
    schedules: result.results
  });

}
     // お客様の予約受付
if (
  path === "/api/bookings" &&
  method === "POST"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  if (user.role !== "customer") {
    return json({
      error: "お客様アカウントで予約してください"
    }, 403);
  }

  if (request.headers.get("Origin") !== url.origin) {
    return json({
      error: "不正なリクエストです"
    }, 403);
  }

  let body;

  try {
    body = await request.json();
  } catch {
    return json({
      error: "予約情報が正しくありません"
    }, 400);
  }

  const scheduleId = Number(body?.schedule_id);

  if (
    !Number.isInteger(scheduleId) ||
    scheduleId < 1
  ) {
    return json({
      error: "開催日時を選択してください"
    }, 400);
  }

  const schedule = await env.DB.prepare(`
    SELECT
      s.id,
      s.start_at,
      s.capacity,
      s.status,
      l.title,
      l.price,
      l.is_trial,
      l.lesson_type,
      l.active,
      i.approved
    FROM schedules s
    JOIN lessons l ON l.id = s.lesson_id
    JOIN instructors i ON i.id = l.instructor_id
    WHERE s.id = ?
  `).bind(scheduleId).first();

  if (
    !schedule ||
    schedule.active !== 1 ||
    schedule.approved !== 1 ||
    schedule.status !== "available" ||
    new Date(schedule.start_at).getTime() <= Date.now()
  ) {
    return json({
      error: "現在予約できないレッスンです"
    }, 400);
  }

  if (
    schedule.price !== 0 ||
    schedule.is_trial !== 1 ||
    schedule.lesson_type === "monthly"
  ) {
    return json({
      error: "有料・月額レッスンの予約は準備中です"
    }, 400);
  }

  const result = await env.DB.prepare(`
    INSERT INTO bookings (
      user_id,
      schedule_id,
      status
    )
    SELECT ?, s.id, 'confirmed'
    FROM schedules s
    JOIN lessons l ON l.id = s.lesson_id
    JOIN instructors i ON i.id = l.instructor_id
    WHERE s.id = ?
    AND s.status = 'available'
    AND l.active = 1
    AND i.approved = 1
    AND l.price = 0
    AND l.is_trial = 1
    AND l.lesson_type <> 'monthly'
    AND julianday(s.start_at) > julianday('now')

    AND (
      SELECT COUNT(*)
      FROM bookings b
      WHERE b.schedule_id = s.id
      AND b.status = 'confirmed'
    ) < s.capacity

    AND NOT EXISTS (
      SELECT 1
      FROM bookings b
      JOIN schedules bs
        ON bs.id = b.schedule_id
      JOIN lessons bl
        ON bl.id = bs.lesson_id
      WHERE b.user_id = ?
      AND b.status = 'confirmed'
      AND (
        b.schedule_id = s.id
        OR (
          julianday(bs.start_at) <
          julianday(s.start_at)
          + l.duration / 1440.0

          AND julianday(bs.start_at)
          + bl.duration / 1440.0
          > julianday(s.start_at)
        )
      )
    )
  `).bind(
    user.id,
    scheduleId,
    user.id
  ).run();

  if (!result.meta.changes) {
    return json({
      error: "満席、重複予約、または受付終了のため予約できません"
    }, 409);
  }

  return json({
    success: true,
    booking_id: result.meta.last_row_id,
    message: "予約が完了しました"
  }, 201);

}


// お客様の予約一覧
if (
  path === "/api/bookings" &&
  method === "GET"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  const result = await env.DB.prepare(`
    SELECT
      b.id,
      b.status,
      b.created_at,
      s.start_at,
      s.id AS schedule_id,
      l.title,
      l.duration,
      l.lesson_type,
      l.price,
      l.is_trial,
      i.display_name AS instructor_name
    FROM bookings b
    JOIN schedules s
      ON s.id = b.schedule_id
    JOIN lessons l
      ON l.id = s.lesson_id
    JOIN instructors i
      ON i.id = l.instructor_id
    WHERE b.user_id = ?
    ORDER BY s.start_at DESC
  `).bind(user.id).all();

  return json({
    success: true,
    bookings: result.results
  });

}


// 無料体験の予約キャンセル
if (
  path === "/api/bookings/cancel" &&
  method === "POST"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  if (request.headers.get("Origin") !== url.origin) {
    return json({
      error: "不正なリクエストです"
    }, 403);
  }

  let body;

  try {
    body = await request.json();
  } catch {
    return json({
      error: "予約情報が正しくありません"
    }, 400);
  }

  const bookingId = Number(body?.booking_id);

  if (
    !Number.isInteger(bookingId) ||
    bookingId < 1
  ) {
    return json({
      error: "予約番号が正しくありません"
    }, 400);
  }

  const result = await env.DB.prepare(`
    UPDATE bookings
    SET status = 'cancelled'
    WHERE id = ?
    AND user_id = ?
    AND status = 'confirmed'
    AND schedule_id IN (
      SELECT s.id
      FROM schedules s
      JOIN lessons l ON l.id = s.lesson_id
      WHERE julianday(s.start_at) > julianday('now')
      AND l.price = 0
      AND l.is_trial = 1
    )
  `).bind(
    bookingId,
    user.id
  ).run();

  if (!result.meta.changes) {
    return json({
      error: "キャンセルできない予約です"
    }, 400);
  }

  return json({
    success: true,
    message: "予約をキャンセルしました"
  });

}


// 開催日時ごとの残席数
if (
  path === "/api/availability" &&
  method === "GET"
) {

  const lessonId = Number(
    url.searchParams.get("lesson_id")
  );

  if (
    !Number.isInteger(lessonId) ||
    lessonId < 1
  ) {
    return json({
      error: "レッスンを選択してください"
    }, 400);
  }

  const result = await env.DB.prepare(`
    SELECT
      s.id,
      s.start_at,
      s.capacity,
      COUNT(b.id) AS booked,
      MAX(
        0,
        s.capacity - COUNT(b.id)
      ) AS remaining
    FROM schedules s
    JOIN lessons l ON l.id = s.lesson_id
    JOIN instructors i ON i.id = l.instructor_id
    LEFT JOIN bookings b
      ON b.schedule_id = s.id
      AND b.status = 'confirmed'
    WHERE s.lesson_id = ?
    AND s.status = 'available'
    AND l.active = 1
    AND i.approved = 1
    AND julianday(s.start_at) > julianday('now')
    GROUP BY s.id
    ORDER BY s.start_at ASC
    LIMIT 100
  `).bind(lessonId).all();

  return json({
    success: true,
    schedules: result.results
  });

}
     // お客様の予約一覧
if (
  path === "/api/my-bookings" &&
  method === "GET"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  const result = await env.DB.prepare(`
    SELECT
      b.id,
      b.status,
      b.created_at,
      s.start_at,
      l.title,
      l.lesson_type,
      l.duration,
      l.price,
      l.is_trial,
      i.display_name AS instructor_name,
      CASE
        WHEN b.status = 'confirmed'
        AND julianday(s.start_at) > julianday('now')
        THEN 1
        ELSE 0
      END AS can_cancel,
      CASE
        WHEN b.status = 'confirmed'
        AND julianday('now') >=
          julianday(s.start_at, '-15 minutes')
        AND julianday('now') <
          julianday(s.start_at, '+' || l.duration || ' minutes')
        THEN s.meeting_url
        ELSE NULL
      END AS meeting_url
    FROM bookings b
    JOIN schedules s
      ON s.id = b.schedule_id
    JOIN lessons l
      ON l.id = s.lesson_id
    JOIN instructors i
      ON i.id = l.instructor_id
    WHERE b.user_id = ?
    ORDER BY s.start_at DESC
  `).bind(user.id).all();

  return json({
    success: true,
    bookings: result.results
  });

}


// お客様の予約キャンセル
if (
  path === "/api/my-bookings/cancel" &&
  method === "POST"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  if (
    request.headers.get("Origin") !== url.origin
  ) {
    return json({
      error: "不正なリクエストです"
    }, 403);
  }

  let data;

  try {
    data = await request.json();
  } catch {
    return json({
      error: "入力内容が正しくありません"
    }, 400);
  }

  const bookingId = Number(data?.booking_id);

  if (
    !Number.isSafeInteger(bookingId) ||
    bookingId < 1
  ) {
    return json({
      error: "予約番号が正しくありません"
    }, 400);
  }

  const result = await env.DB.prepare(`
    UPDATE bookings
    SET status = 'cancelled'
    WHERE id = ?
      AND user_id = ?
      AND status = 'confirmed'
      AND EXISTS (
        SELECT 1
        FROM schedules s
        JOIN lessons l
          ON l.id = s.lesson_id
        WHERE s.id = bookings.schedule_id
          AND julianday(s.start_at) >
              julianday('now')
          AND l.price = 0
          AND l.is_trial = 1
          AND l.lesson_type <> 'monthly'
      )
  `).bind(
    bookingId,
    user.id
  ).run();

  if (!result.meta.changes) {
    return json({
      error: "この予約はキャンセルできません"
    }, 409);
  }

  return json({
    success: true,
    message: "予約をキャンセルしました"
  });

}
      // 講師側の予約一覧
if (
  path === "/api/instructor/bookings" &&
  method === "GET"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  const instructor = await env.DB.prepare(`
    SELECT id FROM instructors
    WHERE user_id = ? AND approved = 1
  `).bind(user.id).first();

  if (!instructor) {
    return json({
      error: "承認済みの講師のみ利用できます"
    }, 403);
  }

  const result = await env.DB.prepare(`
    SELECT
      b.id AS booking_id,
      b.status,
      b.created_at,
      u.name AS customer_name,
      s.id AS schedule_id,
      s.start_at,
      s.capacity,
      s.meeting_url,
      l.id AS lesson_id,
      l.title,
      l.lesson_type,
      l.duration,
      l.price,
      l.is_trial,

      (
        SELECT COUNT(*)
        FROM bookings b2
        WHERE b2.schedule_id = s.id
        AND b2.status IN ('confirmed','completed')
      ) AS booked_count,

      CASE
        WHEN b.status = 'confirmed'
        AND julianday('now') >= julianday(
          s.start_at,
          '+' || l.duration || ' minutes'
        )
        THEN 1 ELSE 0
      END AS can_complete

    FROM bookings b

    JOIN users u
      ON u.id = b.user_id

    JOIN schedules s
      ON s.id = b.schedule_id

    JOIN lessons l
      ON l.id = s.lesson_id

    WHERE l.instructor_id = ?

    ORDER BY s.start_at DESC, b.id DESC

  `).bind(instructor.id).all();

  return json({
    success: true,
    bookings: result.results
  });

}


// 講師によるオンライン参加URLの登録
if (
  path === "/api/instructor/meeting-url" &&
  method === "POST"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  if (request.headers.get("Origin") !== url.origin) {
    return json({
      error: "不正なリクエストです"
    }, 403);
  }

  const instructor = await env.DB.prepare(`
    SELECT id FROM instructors
    WHERE user_id = ? AND approved = 1
  `).bind(user.id).first();

  if (!instructor) {
    return json({
      error: "講師権限がありません"
    }, 403);
  }

  let data;

  try {
    data = await request.json();
  } catch {
    return json({
      error: "入力内容が正しくありません"
    }, 400);
  }

  const scheduleId = Number(data?.schedule_id);

  if (
    !Number.isSafeInteger(scheduleId) ||
    scheduleId < 1
  ) {
    return json({
      error: "スケジュールが正しくありません"
    }, 400);
  }

  const meetingUrl = String(
    data?.meeting_url ?? ""
  ).trim();

  try {

    const parsed = new URL(meetingUrl);

    if (
      parsed.protocol !== "https:" ||
      parsed.username ||
      parsed.password ||
      meetingUrl.length > 2000
    ) {
      throw new Error("Invalid URL");
    }

  } catch {

    return json({
      error: "httpsから始まる正しいURLを入力してください"
    }, 400);

  }

  const result = await env.DB.prepare(`
    UPDATE schedules
    SET meeting_url = ?

    WHERE id = ?
    AND status = 'available'

    AND EXISTS (
      SELECT 1 FROM lessons l
      WHERE l.id = schedules.lesson_id
      AND l.instructor_id = ?

      AND julianday('now') < julianday(
        schedules.start_at,
        '+' || l.duration || ' minutes'
      )
    )

  `).bind(
    meetingUrl,
    scheduleId,
    instructor.id
  ).run();

  if (!result.meta.changes) {
    return json({
      error: "このスケジュールは変更できません"
    }, 409);
  }

  return json({
    success: true,
    message: "参加URLを保存しました"
  });

}


// 講師によるレッスン完了処理
if (
  path === "/api/instructor/booking-complete" &&
  method === "POST"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  if (request.headers.get("Origin") !== url.origin) {
    return json({
      error: "不正なリクエストです"
    }, 403);
  }

  const instructor = await env.DB.prepare(`
    SELECT id FROM instructors
    WHERE user_id = ? AND approved = 1
  `).bind(user.id).first();

  if (!instructor) {
    return json({
      error: "講師権限がありません"
    }, 403);
  }

  let data;

  try {
    data = await request.json();
  } catch {
    return json({
      error: "入力内容が正しくありません"
    }, 400);
  }

  const bookingId = Number(data?.booking_id);

  if (
    !Number.isSafeInteger(bookingId) ||
    bookingId < 1
  ) {
    return json({
      error: "予約番号が正しくありません"
    }, 400);
  }

  const result = await env.DB.prepare(`
    UPDATE bookings

    SET status = 'completed'

    WHERE id = ?
    AND status = 'confirmed'

    AND EXISTS (

      SELECT 1

      FROM schedules s

      JOIN lessons l
        ON l.id = s.lesson_id

      WHERE s.id = bookings.schedule_id

      AND l.instructor_id = ?

      AND julianday('now') >= julianday(
        s.start_at,
        '+' || l.duration || ' minutes'
      )

    )

  `).bind(
    bookingId,
    instructor.id
  ).run();

  if (!result.meta.changes) {

    return json({
      error: "この予約はまだ完了処理できません"
    }, 409);

  }

  return json({
    success: true,
    message: "レッスンを完了しました"
  });

}
      // 通知一覧・未読件数の取得
if (
  path === "/api/notifications" &&
  method === "GET"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  const result = await env.DB.prepare(`
    SELECT
      id,
      booking_id,
      type,
      title,
      message,
      is_read,
      created_at
    FROM notifications
    WHERE user_id = ?
    ORDER BY id DESC
    LIMIT 100
  `).bind(user.id).all();

  const unread = await env.DB.prepare(`
    SELECT COUNT(*) AS count
    FROM notifications
    WHERE user_id = ?
    AND is_read = 0
  `).bind(user.id).first();

  return json({
    success: true,
    notifications: result.results,
    unread_count: Number(unread?.count || 0)
  });

}


// 通知を個別に既読にする
if (
  path === "/api/notifications/read" &&
  method === "POST"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  if (
    request.headers.get("Origin") !== url.origin
  ) {
    return json({
      error: "不正なリクエストです"
    }, 403);
  }

  let data;

  try {

    data = await request.json();

  } catch {

    return json({
      error: "入力内容が正しくありません"
    }, 400);

  }

  const notificationId = Number(
    data?.notification_id
  );

  if (
    !Number.isSafeInteger(notificationId) ||
    notificationId < 1
  ) {

    return json({
      error: "通知番号が正しくありません"
    }, 400);

  }

  const result = await env.DB.prepare(`
    UPDATE notifications
    SET is_read = 1
    WHERE id = ?
    AND user_id = ?
  `).bind(
    notificationId,
    user.id
  ).run();

  if (!result.meta.changes) {

    return json({
      error: "通知が見つかりません"
    }, 404);

  }

  return json({
    success: true,
    message: "既読にしました"
  });

}


// すべての通知を既読にする
if (
  path === "/api/notifications/read-all" &&
  method === "POST"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  if (
    request.headers.get("Origin") !== url.origin
  ) {

    return json({
      error: "不正なリクエストです"
    }, 403);

  }

  await env.DB.prepare(`
    UPDATE notifications
    SET is_read = 1
    WHERE user_id = ?
    AND is_read = 0
  `).bind(user.id).run();

  return json({
    success: true,
    message: "すべて既読にしました"
  });

}
      // 講師プロフィール取得・編集
if (
  path === "/api/instructor/profile" &&
  (method === "GET" || method === "POST")
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  const instructor = await env.DB.prepare(`
    SELECT
      id,
      display_name,
      profile,
      qualification,
      photo_url,
      specialties
    FROM instructors
    WHERE user_id = ?
    AND approved = 1
  `).bind(user.id).first();

  if (!instructor) {
    return json({
      error: "承認済みの講師専用です"
    }, 403);
  }

  if (method === "GET") {

    return json({
      success: true,
      instructor
    });

  }

  if (
    request.headers.get("Origin") !== url.origin
  ) {
    return json({
      error: "不正なリクエストです"
    }, 403);
  }

  let data;

  try {
    data = await request.json();
  } catch {
    return json({
      error: "入力内容が正しくありません"
    }, 400);
  }

  const displayName = String(
    data?.display_name || ""
  ).trim();

  const profile = String(
    data?.profile || ""
  ).trim();

  const qualification = String(
    data?.qualification || ""
  ).trim();

  const specialties = String(
    data?.specialties || ""
  ).trim();

  const photoUrl = String(
    data?.photo_url || ""
  ).trim();

  if (
    !displayName ||
    displayName.length > 80 ||
    profile.length > 3000 ||
    qualification.length > 1000 ||
    specialties.length > 500 ||
    photoUrl.length > 2000
  ) {

    return json({
      error: "入力内容または文字数を確認してください"
    }, 400);

  }

  if (photoUrl) {

    try {

      const photo = new URL(photoUrl);

      if (
        photo.protocol !== "https:" ||
        photo.username ||
        photo.password
      ) {
        throw new Error();
      }

    } catch {

      return json({
        error: "写真はHTTPSの画像URLを入力してください"
      }, 400);

    }

  }

  const result = await env.DB.prepare(`
    UPDATE instructors
    SET
      display_name = ?,
      profile = ?,
      qualification = ?,
      specialties = ?,
      photo_url = ?
    WHERE id = ?
    AND user_id = ?
    AND approved = 1
  `).bind(
    displayName,
    profile,
    qualification,
    specialties,
    photoUrl,
    instructor.id,
    user.id
  ).run();

  if (!result.meta.changes) {
    return json({
      error: "プロフィールを更新できませんでした"
    }, 409);
  }

  return json({
    success: true,
    message: "プロフィールを保存しました"
  });

}


// お客様向け講師一覧
if (
  path === "/api/instructors" &&
  method === "GET"
) {

  const result = await env.DB.prepare(`
    SELECT
      i.id,
      i.display_name,
      i.profile,
      i.qualification,
      i.specialties,
      i.photo_url,

      (
        SELECT COUNT(*)
        FROM lessons l
        WHERE l.instructor_id = i.id
        AND l.active = 1
      ) AS lesson_count

    FROM instructors i
    WHERE i.approved = 1
    ORDER BY i.id DESC
    LIMIT 100
  `).all();

  return json({
    success: true,
    instructors: result.results
  });

}


// お客様向け講師詳細
if (
  path === "/api/instructor-detail" &&
  method === "GET"
) {

  const instructorId = Number(
    url.searchParams.get("id")
  );

  if (
    !Number.isSafeInteger(instructorId) ||
    instructorId < 1
  ) {

    return json({
      error: "講師番号が正しくありません"
    }, 400);

  }

  const instructor = await env.DB.prepare(`
    SELECT
      id,
      display_name,
      profile,
      qualification,
      specialties,
      photo_url
    FROM instructors
    WHERE id = ?
    AND approved = 1
  `).bind(instructorId).first();

  if (!instructor) {

    return json({
      error: "講師が見つかりません"
    }, 404);

  }

  const lessons = await env.DB.prepare(`
    SELECT
      id,
      title,
      description,
      lesson_type,
      duration,
      price,
      is_trial
    FROM lessons
    WHERE instructor_id = ?
    AND active = 1
    ORDER BY id DESC
  `).bind(instructorId).all();

  return json({
    success: true,
    instructor,
    lessons: lessons.results
  });

}
      // ログアウト
      if (path === "/api/logout" &&
          method === "POST") {

        const token = cookieToken(request);

        if (token) {
          await env.DB.prepare(`
            DELETE FROM sessions
            WHERE token_hash = ?
          `).bind(await digest(token)).run();
        }

        return json({
          success: true
        }, 200, {
          "Set-Cookie":
            "linen_session=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0"
        });
      }

      return json({
        error: "Not found"
      }, 404);

    } catch (error) {
      console.error(error);

      return json({
        success: false,
        error: "処理に失敗しました"
      }, 500);
    }
  }
};
