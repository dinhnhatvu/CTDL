(function () {
  window.CTDL = window.CTDL || {};

  const STORAGE_PREFIX = "ctdl_exam_v2_";
  const PROFILE_KEY = "ctdl_student_profile_v1";

  let activeExam = null;
  let activeSession = null;
  let activeTab = "q1";
  let timerHandle = null;
  let monacoLoadPromise = null;

  function isQuickTestEnabled() {
    return Boolean(window.CTDL && window.CTDL.SETTINGS && window.CTDL.SETTINGS.enableQuickTest === true);
  }

  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function loadMonacoOnce() {
    if (monacoLoadPromise) return monacoLoadPromise;
    monacoLoadPromise = new Promise((resolve) => {
      if (window.monaco && window.monaco.editor) {
        resolve(window.monaco);
        return;
      }
      const script = document.createElement("script");
      script.src = "https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.47.0/min/vs/loader.min.js";
      const timeout = setTimeout(() => resolve(null), 5000);
      script.onload = () => {
        if (!window.require) {
          clearTimeout(timeout);
          resolve(null);
          return;
        }
        window.require.config({
          paths: { vs: "https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.47.0/min/vs" }
        });
        window.require(
          ["vs/editor/editor.main"],
          () => {
            clearTimeout(timeout);
            resolve(window.monaco || null);
          },
          () => {
            clearTimeout(timeout);
            resolve(null);
          }
        );
      };
      script.onerror = () => {
        clearTimeout(timeout);
        resolve(null);
      };
      document.head.appendChild(script);
    });
    return monacoLoadPromise;
  }

  window.CTDL.mountMonaco = async function (mountEl, opts) {
    const monaco = await loadMonacoOnce();
    if (!monaco || !mountEl || !document.body.contains(mountEl)) return null;
    mountEl.innerHTML = "";
    const div = document.createElement("div");
    div.style.height = `${opts.height || 240}px`;
    div.style.width = "100%";
    mountEl.appendChild(div);
    const ed = monaco.editor.create(div, {
      value: opts.value || "",
      language: opts.language || "cpp",
      theme: "vs",
      readOnly: Boolean(opts.readOnly),
      minimap: { enabled: false },
      fontSize: 13.5,
      lineNumbers: "on",
      automaticLayout: true,
      scrollBeyondLastLine: false,
      tabSize: 4
    });
    ed.onDidChangeModelContent(() => {
      if (opts.onChange) opts.onChange(ed.getValue());
    });
    return ed;
  };

  function getProfile() {
    try {
      return JSON.parse(localStorage.getItem(PROFILE_KEY)) || { name: "", mssv: "" };
    } catch (_) {
      return { name: "", mssv: "" };
    }
  }

  function saveProfile(p) {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
  }

  function loadSession(examId) {
    try {
      const raw = localStorage.getItem(STORAGE_PREFIX + examId);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function saveSession(examId, session) {
    session.lastSavedAt = new Date().toISOString();
    localStorage.setItem(STORAGE_PREFIX + examId, JSON.stringify(session));
  }

  function clearSession(examId) {
    localStorage.removeItem(STORAGE_PREFIX + examId);
  }

  function createFreshSession(exam) {
    return {
      examId: exam.id,
      status: "in_progress",
      startedAt: Date.now(),
      durationSec: (exam.durationMinutes || 90) * 60,
      submittedAt: null,
      lastSavedAt: new Date().toISOString(),
      answers: { q1: {}, q2: {}, q3: {} },
      tabStatus: { q1: "not_started", q2: "not_started", q3: "not_started" },
      grading: null
    };
  }

  function getRemainingSec(session) {
    if (!session || session.status !== "in_progress") return 0;
    const elapsed = Math.floor((Date.now() - session.startedAt) / 1000);
    return Math.max(0, session.durationSec - elapsed);
  }

  function formatMMSS(totalSec) {
    const s = Math.max(0, totalSec);
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  }

  function formatTimeHHMMSS(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    return d.toLocaleTimeString("vi-VN", { hour12: false });
  }

  function computeTabStatus(qKey, ans) {
    if (!ans || Object.keys(ans).length === 0) return "not_started";
    if (qKey === "q1") {
      const hasName = Boolean((ans.algorithmName || "").trim());
      const hasOrder = Boolean(ans.order);
      const hasStep =
        Array.isArray(ans.steps) &&
        ans.steps.some((r) => Array.isArray(r) && r.some((c) => String(c).trim() !== ""));
      const has1c = Boolean((ans.answer1c || "").trim());
      return hasName || hasOrder || hasStep || has1c ? "saved" : "not_started";
    }
    if (qKey === "q2") {
      const has2a = Array.isArray(ans.steps2a) && ans.steps2a.some((s) => s && s.tree);
      const has2b = Array.isArray(ans.steps2b) && ans.steps2b.some((s) => s && s.tree);
      const has2c = Boolean((ans.postorder2c || "").trim());
      return has2a || has2b || has2c ? "saved" : "not_started";
    }
    if (qKey === "q3") {
      const hasAny =
        Boolean((ans.code3a || "").trim()) ||
        Boolean((ans.code3b || "").trim()) ||
        Boolean((ans.code3c || "").trim());
      return hasAny ? "saved" : "not_started";
    }
    return "in_progress";
  }

  function statusBadgeHtml(st) {
    if (st === "saved") return `<span class="tab-pill tab-pill-saved">Đã lưu</span>`;
    if (st === "in_progress") return `<span class="tab-pill tab-pill-progress">Đang làm</span>`;
    return `<span class="tab-pill tab-pill-empty">Chưa làm</span>`;
  }

  function stopTimer() {
    if (timerHandle) {
      clearInterval(timerHandle);
      timerHandle = null;
    }
  }

  function renderHome() {
    stopTimer();
    activeExam = null;
    activeSession = null;

    const app = document.getElementById("app");
    const profile = getProfile();
    const exams = window.CTDL.EXAMS || [];

    app.innerHTML = `
      <header class="top-nav">
        <div class="container top-nav-inner">
          <div class="brand">
            <span class="brand-logo">CTDL</span>
            <div>
              <div class="brand-title">Hệ thống Làm & Chấm bài Cấu trúc dữ liệu</div>
              <div class="brand-sub">Web tĩnh GitHub Pages — Tự chấm Sắp xếp, Cây AVL và C++ (Wandbox API)</div>
            </div>
          </div>
        </div>
      </header>

      <main class="container home-main">
        <section class="card profile-bar">
          <div class="profile-bar-text">
            <h3>Thông tin sinh viên (tùy chọn)</h3>
            <p class="muted">Lưu trên trình duyệt để điền khi xuất CSV kết quả.</p>
          </div>
          <div class="profile-inputs">
            <input id="profMssv" class="input" placeholder="MSSV (VD: 51.01.104.001)" value="${escapeHtml(profile.mssv)}" />
            <input id="profName" class="input" placeholder="Họ và tên" value="${escapeHtml(profile.name)}" />
          </div>
        </section>

        <section>
          <div class="section-heading">
            <h2>Danh sách đề thi</h2>
            <span class="muted">Tự lưu sau mỗi thao tác, tải lại trang không mất bài</span>
          </div>
          <div class="exam-cards-row">
            ${exams
              .map((ex) => {
                const sess = loadSession(ex.id);
                const isLocked = ex.status === "closed";
                let stLabel = isLocked ? "🔒 Đang khóa" : "Chưa làm";
                let stClass = isLocked ? "badge-gray" : "badge-gray";
                let btnLabel = isLocked ? "Đề đang khóa" : "Bắt đầu làm bài";
                let scoreLine = "";

                if (sess) {
                  if (sess.status === "in_progress") {
                    stLabel = `Đang làm (còn ${formatMMSS(getRemainingSec(sess))})`;
                    stClass = "badge-amber";
                    btnLabel = "Tiếp tục làm bài";
                  } else {
                    stLabel = sess.status === "auto_submitted" ? "Đã tự nộp (hết giờ)" : "Đã nộp bài";
                    stClass = "badge-green";
                    btnLabel = "Xem bài & Kết quả";
                    if (sess.grading) {
                      scoreLine = `<div class="exam-card-score">Điểm: <strong>${sess.grading.total.toFixed(2)} / ${ex.maxScore}</strong></div>`;
                    }
                  }
                }

                return `
                  <article class="exam-card">
                    <div class="exam-card-top">
                      <span class="badge badge-blue">${escapeHtml(ex.semester)}</span>
                      <span class="badge ${stClass}">${stLabel}</span>
                    </div>
                    <h3 class="exam-card-title">${escapeHtml(ex.code)}</h3>
                    <p class="exam-card-desc">${escapeHtml(ex.description)}</p>
                    <div class="exam-card-meta">
                      <span>⏱ ${ex.durationMinutes} phút</span>
                      <span>🎯 Thang ${ex.maxScore} điểm</span>
                      <span>📑 3 câu (Sắp xếp • AVL • C++)</span>
                    </div>
                    ${scoreLine}
                    <div class="exam-card-actions">
                      <button type="button" class="btn btn-primary btn-open-exam" data-id="${ex.id}" ${isLocked && (!sess || sess.status === "in_progress") ? "disabled" : ""}>${btnLabel}</button>
                      ${
                        sess
                          ? `<button type="button" class="btn btn-danger-outline btn-reset-exam" data-id="${ex.id}">Làm lại</button>`
                          : ""
                      }
                    </div>
                  </article>
                `;
              })
              .join("")}
          </div>
        </section>
      </main>
    `;

    const pMssv = app.querySelector("#profMssv");
    const pName = app.querySelector("#profName");
    const syncProfile = () => saveProfile({ mssv: pMssv.value.trim(), name: pName.value.trim() });
    pMssv.addEventListener("input", syncProfile);
    pName.addEventListener("input", syncProfile);

    app.querySelectorAll(".btn-open-exam").forEach((btn) => {
      btn.addEventListener("click", () => {
        const exam = exams.find((e) => e.id === btn.dataset.id);
        if (exam) openExam(exam);
      });
    });

    app.querySelectorAll(".btn-reset-exam").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!window.confirm("Xóa toàn bộ bài làm đã lưu của đề này và làm lại từ đầu?")) return;
        clearSession(btn.dataset.id);
        renderHome();
      });
    });
  }

  function openExam(exam) {
    let sess = loadSession(exam.id);
    if (exam.status === "closed" && (!sess || sess.status === "in_progress")) {
      window.alert("Đề thi này hiện đang khóa.");
      return;
    }
    activeExam = exam;
    if (!sess) {
      sess = createFreshSession(exam);
      saveSession(exam.id, sess);
    }
    activeSession = sess;
    activeTab = sess.status === "in_progress" ? "q1" : "result";

    if (sess.status === "in_progress" && getRemainingSec(sess) <= 0) {
      renderExamShell();
      performSubmit(true);
      return;
    }

    renderExamShell();
    startExamTimer();
  }

  function startExamTimer() {
    stopTimer();
    if (!activeSession || activeSession.status !== "in_progress") return;

    const tick = () => {
      const rem = getRemainingSec(activeSession);
      const clock = document.getElementById("examTimer");
      if (clock) {
        clock.textContent = formatMMSS(rem);
        clock.classList.toggle("timer-warn", rem <= 300);
      }
      if (rem <= 0) {
        stopTimer();
        performSubmit(true);
      }
    };
    tick();
    timerHandle = setInterval(tick, 1000);
  }

  function renderExamShell() {
    const app = document.getElementById("app");
    const isSubmitted = activeSession.status !== "in_progress";

    app.innerHTML = `
      <header class="exam-topbar">
        <div class="container exam-topbar-inner">
          <div class="exam-topbar-left">
            <button type="button" id="btnBackHome" class="btn btn-sm">← Trang chủ</button>
            <div>
              <div class="exam-top-title">${escapeHtml(activeExam.code)}</div>
              <div class="exam-top-sub" id="saveIndicator">Đã lưu lúc ${formatTimeHHMMSS(activeSession.lastSavedAt)}</div>
            </div>
          </div>

          <div class="exam-topbar-right">
            ${
              !isSubmitted
                ? `
              ${
                isQuickTestEnabled()
                  ? `<div class="demo-dropdown">
                <select id="demoFillSelect" class="input input-sm" title="Công cụ hỗ trợ test nhanh bộ chấm">
                  <option value="">⚡ Test nhanh (Điền mẫu)...</option>
                  <option value="perfect_right">Mẫu trọn 10đ (AVL thế mạng phải)</option>
                  <option value="perfect_left">Mẫu trọn 10đ (AVL thế mạng trái)</option>
                  <option value="buggy_tail">Mẫu Câu 3 quên cập nhật pTail</option>
                </select>
              </div>`
                  : ""
              }
              <div class="timer-box">
                <span class="timer-label">Còn lại</span>
                <strong id="examTimer">${formatMMSS(getRemainingSec(activeSession))}</strong>
              </div>
              <button type="button" id="btnOpenSubmit" class="btn btn-danger">Nộp bài</button>
            `
                : `
              <span class="badge badge-green">Đã nộp — Tổng: ${activeSession.grading ? activeSession.grading.total.toFixed(2) : "—"} / ${activeExam.maxScore}đ</span>
              <button type="button" id="btnExportCsv" class="btn btn-sm btn-primary">⬇ Xuất CSV điểm</button>
              <button type="button" id="btnRedoExam" class="btn btn-sm">↺ Làm lại</button>
            `
            }
          </div>
        </div>
      </header>

      <div class="tabs-bar">
        <div class="container tabs-inner" id="examTabs"></div>
      </div>

      <main class="container exam-body" id="examTabContent"></main>

      <div id="submitModal" class="modal-backdrop hidden">
        <div class="modal-box">
          <h3>Xác nhận nộp bài?</h3>
          <p>Sau khi nộp bài, hệ thống sẽ chấm tự động cả 3 câu (biên dịch & chạy tất cả test công khai và test ẩn cho Câu 3) và khóa chỉnh sửa.</p>
          <div id="submitSummaryList" class="submit-summary-list"></div>
          <div class="modal-actions">
            <button type="button" id="btnCancelSubmit" class="btn">Quay lại làm tiếp</button>
            <button type="button" id="btnConfirmSubmit" class="btn btn-danger">Xác nhận Nộp bài</button>
          </div>
        </div>
      </div>

      <div id="gradingOverlay" class="modal-backdrop hidden">
        <div class="modal-box center-box">
          <div class="spinner"></div>
          <h3>Đang chấm bài tự động...</h3>
          <p id="gradingProgressText" class="muted">Đang chấm Câu 1 & Câu 2...</p>
        </div>
      </div>
    `;

    document.getElementById("btnBackHome").addEventListener("click", renderHome);

    if (!isSubmitted) {
      document.getElementById("btnOpenSubmit").addEventListener("click", openSubmitModal);
      document.getElementById("btnCancelSubmit").addEventListener("click", () => {
        document.getElementById("submitModal").classList.add("hidden");
      });
      document.getElementById("btnConfirmSubmit").addEventListener("click", () => {
        document.getElementById("submitModal").classList.add("hidden");
        performSubmit(false);
      });

      const demoSel = document.getElementById("demoFillSelect");
      if (demoSel) {
        demoSel.addEventListener("change", () => {
          if (!demoSel.value) return;
          applyDemoPreset(demoSel.value);
          demoSel.value = "";
        });
      }
    } else {
      document.getElementById("btnExportCsv").addEventListener("click", exportResultCsv);
      document.getElementById("btnRedoExam").addEventListener("click", () => {
        if (!window.confirm("Làm lại đề này từ đầu?")) return;
        clearSession(activeExam.id);
        openExam(activeExam);
      });
    }

    renderTabsBar();
    renderActiveTab();
  }

  function renderTabsBar() {
    const tabsEl = document.getElementById("examTabs");
    if (!tabsEl) return;
    const isSubmitted = activeSession.status !== "in_progress";
    const tabs = [
      { key: "q1", label: "Câu 1: Sắp xếp (3đ)", status: activeSession.tabStatus.q1 },
      { key: "q2", label: "Câu 2: Cây AVL (3đ)", status: activeSession.tabStatus.q2 },
      { key: "q3", label: "Câu 3: Lập trình C++ (4đ)", status: activeSession.tabStatus.q3 }
    ];
    if (isSubmitted) {
      tabs.unshift({ key: "result", label: "📊 Kết quả chấm bài", status: null });
    }

    tabsEl.innerHTML = tabs
      .map(
        (t) => `
      <button type="button" class="tab-btn ${activeTab === t.key ? "active" : ""}" data-tab="${t.key}">
        <span>${t.label}</span>
        ${t.status ? statusBadgeHtml(t.status) : ""}
      </button>
    `
      )
      .join("");

    tabsEl.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeTab = btn.dataset.tab;
        renderTabsBar();
        renderActiveTab();
      });
    });
  }

  function handleAnswerChange(qKey, newAns) {
    if (!activeSession || activeSession.status !== "in_progress") return;
    activeSession.answers[qKey] = newAns;
    activeSession.tabStatus[qKey] = computeTabStatus(qKey, newAns);
    saveSession(activeExam.id, activeSession);

    const ind = document.getElementById("saveIndicator");
    if (ind) ind.textContent = `Đã tự lưu lúc ${formatTimeHHMMSS(activeSession.lastSavedAt)}`;
    renderTabsBar();
  }

  function renderActiveTab() {
    const body = document.getElementById("examTabContent");
    if (!body) return;
    const readOnly = activeSession.status !== "in_progress";

    if (activeTab === "result") {
      renderResultTab(body);
      return;
    }

    if (!readOnly && activeSession.tabStatus[activeTab] === "not_started") {
      activeSession.tabStatus[activeTab] = "in_progress";
      saveSession(activeExam.id, activeSession);
      renderTabsBar();
    }

    if (activeTab === "q1") {
      window.CTDL.renderQ1(body, activeExam.q1, activeSession.answers.q1 || {}, {
        readOnly,
        onChange: (val) => handleAnswerChange("q1", val)
      });
    } else if (activeTab === "q2") {
      window.CTDL.renderQ2(body, activeExam.q2, activeSession.answers.q2 || {}, {
        readOnly,
        onChange: (val) => handleAnswerChange("q2", val)
      });
    } else if (activeTab === "q3") {
      window.CTDL.renderQ3(body, activeExam.q3, activeSession.answers.q3 || {}, {
        readOnly,
        onChange: (val) => handleAnswerChange("q3", val)
      });
    }
  }

  function openSubmitModal() {
    const summary = document.getElementById("submitSummaryList");
    const items = [
      ["Câu 1: Sắp xếp", activeSession.tabStatus.q1],
      ["Câu 2: Cây AVL", activeSession.tabStatus.q2],
      ["Câu 3: Lập trình C++", activeSession.tabStatus.q3]
    ];
    summary.innerHTML = items
      .map(([name, st]) => `<div class="summary-row"><span>${name}</span>${statusBadgeHtml(st)}</div>`)
      .join("");
    document.getElementById("submitModal").classList.remove("hidden");
  }

  async function performSubmit(isAuto) {
    stopTimer();
    const overlay = document.getElementById("gradingOverlay");
    const progText = document.getElementById("gradingProgressText");
    if (overlay) overlay.classList.remove("hidden");
    const setProg = (msg) => {
      if (progText) progText.textContent = msg;
    };

    try {
      setProg("Đang chấm Câu 1 (Sắp xếp) và Câu 2 (Cây AVL)...");
      const r1 = window.CTDL.Grader.gradeQ1(activeExam.q1, activeSession.answers.q1);
      const r2 = window.CTDL.Grader.gradeQ2(activeExam.q2, activeSession.answers.q2);

      setProg("Đang biên dịch & chấm độc lập Câu 3a, 3b, 3c...");
      const r3 = await window.CTDL.Grader.gradeQ3(activeExam.q3, activeSession.answers.q3, setProg);

      const total = Math.round((r1.score + r2.score + r3.score) * 100) / 100;
      activeSession.status = isAuto ? "auto_submitted" : "submitted";
      activeSession.submittedAt = new Date().toISOString();
      activeSession.grading = {
        total,
        maxScore: activeExam.maxScore,
        q1: r1,
        q2: r2,
        q3: r3,
        gradedAt: new Date().toISOString()
      };
      saveSession(activeExam.id, activeSession);
    } finally {
      if (overlay) overlay.classList.add("hidden");
    }

    activeTab = "result";
    renderExamShell();
  }

  function applyDemoPreset(preset) {
    const q1 = activeExam.q1;
    const q2 = activeExam.q2;
    const q3 = activeExam.q3;
    const avlSol = window.CTDL.Grader.generateAvlSolution(q2.insertSeq, q2.deleteSeq);
    const useLeft = preset === "perfect_left";

    activeSession.answers.q1 = {
      algorithmName: "Đổi chỗ trực tiếp",
      order: "asc",
      steps: (q1.expectedSteps || window.CTDL.Grader.simulateSortSteps(q1.inputArray, q1.algorithm, q1.expectedOrder)).map((row) => row.map(String)),
      answer1c: q1.demoAnswer1c
    };

    activeSession.answers.q2 = {
      steps2a: avlSol.steps2a.map((s) => ({
        tree: s.tree,
        imbalanced: s.imbalanced,
        imbNode: s.imbNode !== null ? String(s.imbNode) : "",
        imbType: s.imbType
      })),
      steps2b: avlSol.steps2b.map((s) => ({
        tree: useLeft ? s.left.tree : s.right.tree
      })),
      postorder2c: (useLeft ? avlSol.postorder2c.left : avlSol.postorder2c.right).join(" ")
    };

    const q3Preset = preset === "buggy_tail" ? q3.demoBuggyTail : q3.demoPerfect;
    activeSession.answers.q3 = { ...q3Preset };

    activeSession.tabStatus = { q1: "saved", q2: "saved", q3: "saved" };
    saveSession(activeExam.id, activeSession);
    renderTabsBar();
    renderActiveTab();
  }

  function renderResultTab(container) {
    const g = activeSession.grading;
    if (!g) {
      container.innerHTML = `<div class="card">Chưa có dữ liệu chấm bài.</div>`;
      return;
    }

    const r1 = g.q1;
    const r2 = g.q2;
    const r3 = g.q3;

    let q3Html = "";
    if (r3.detail.apiUnavailable) {
      q3Html = `<div class="alert alert-warn">Không kết nối được Wandbox API lúc nộp bài (${escapeHtml(r3.detail.errorMessage)}). Bạn có thể tải file .cpp ở tab Câu 3 để chạy toàn bộ 15 test cục bộ.</div>`;
    } else {
      const partChips = ["3a", "3b", "3c"]
        .map((p) => {
          const info = (r3.detail.byPart && r3.detail.byPart[p]) || { score: 0, max: 0, passed: 0, total: 0 };
          const tag = !info.compiled && !info.empty ? " (Lỗi biên dịch)" : ` (${info.passed}/${info.total} test)`;
          return `<div class="sub-chip"><strong>${p}:</strong> ${info.score} / ${info.max}đ${tag}</div>`;
        })
        .join("");

      const errHtml = r3.detail.hasCompileError
        ? `<div class="alert alert-error"><strong>Lỗi biên dịch (đánh dấu cần chấm tay):</strong><pre class="err-pre">${escapeHtml(r3.detail.compileError)}</pre></div>`
        : "";

      const casesHtml =
        r3.detail.cases && r3.detail.cases.length > 0
          ? `<div class="test-list">${r3.detail.cases
              .map(
                (c) => `
              <div class="test-item ${c.passed ? "pass" : "fail"}">
                <span class="test-badge">${c.passed ? "✓ Đạt" : "✗ Sai"}</span>
                <div>
                  <strong>${escapeHtml(c.name)}</strong>
                  <div class="muted">${escapeHtml(c.message)}</div>
                </div>
              </div>`
              )
              .join("")}</div>`
          : "";

      q3Html = `<div class="score-subgrid">${partChips}</div>${errHtml}${casesHtml}`;
    }

    container.innerHTML = `
      <div class="card result-hero">
        <div>
          <div class="muted">${escapeHtml(activeExam.code)} • ${activeSession.status === "auto_submitted" ? "Tự động nộp khi hết giờ" : "Đã nộp bài"}</div>
          <h2>Tổng điểm: <span class="total-score-num">${g.total.toFixed(2)}</span> / ${g.maxScore}</h2>
        </div>
        <div class="score-cards-3">
          <div class="mini-score"><span>Câu 1 (Sắp xếp)</span><strong>${r1.score.toFixed(2)} / 3.0</strong></div>
          <div class="mini-score"><span>Câu 2 (Cây AVL)</span><strong>${r2.score.toFixed(2)} / 3.0</strong></div>
          <div class="mini-score"><span>Câu 3 (C++)</span><strong>${r3.score.toFixed(2)} / 4.0</strong></div>
        </div>
      </div>

      <div class="card">
        <h3>Chi tiết Câu 1: Sắp xếp — ${r1.score.toFixed(2)} / 3.0 điểm</h3>
        <div class="score-subgrid">
          <div class="sub-chip"><strong>1a:</strong> ${r1.detail.q1a.score} / 0.5đ (Tên: ${r1.detail.q1a.nameOk ? "✓" : "✗"}, Thứ tự: ${r1.detail.q1a.orderOk ? "✓" : "✗"})</div>
          <div class="sub-chip"><strong>1b:</strong> ${r1.detail.q1b.score} / 2.0đ (${r1.detail.q1b.correctRows}/${r1.detail.q1b.totalRows} hàng đúng)</div>
          <div class="sub-chip"><strong>1c:</strong> ${r1.detail.q1c.score} / 0.5đ (${r1.detail.q1c.passed ? "✓ Đạt" : "✗ Sai"})</div>
        </div>
        <p class="muted" style="margin:6px 0 10px;">
          <strong>Bài làm 1c:</strong> <code>${escapeHtml(r1.detail.q1c.student || "(trống)")}</code>
          &nbsp;|&nbsp;
          <strong>Đáp án mẫu:</strong> <code>${escapeHtml((r1.detail.q1c.expected || [])[0] || "")}</code>
        </p>
        <details class="result-details">
          <summary>Xem đối chiếu từng hàng Câu 1b</summary>
          <div class="table-scroll">
            <table class="result-table">
              <thead><tr><th>Vòng i</th><th>Bài làm</th><th>Đáp án</th><th>Kết quả</th></tr></thead>
              <tbody>
                ${r1.detail.q1b.rows
                  .map(
                    (row) => `
                  <tr class="${row.passed ? "row-pass" : "row-fail"}">
                    <td>i = ${row.i}</td>
                    <td><code>${escapeHtml((row.student || []).join(" "))}</code></td>
                    <td><code>${row.expected.join(" ")}</code></td>
                    <td>${row.passed ? "✓ Đạt" : "✗ Sai"}</td>
                  </tr>`
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </details>
      </div>

      <div class="card">
        <h3>Chi tiết Câu 2: Cây AVL — ${r2.score.toFixed(2)} / 3.0 điểm</h3>
        <div class="score-subgrid">
          <div class="sub-chip"><strong>2a (12 bước thêm):</strong> ${r2.detail.q2a.score} / 2.0đ</div>
          <div class="sub-chip"><strong>2b (Xóa 20, xóa 24):</strong> ${r2.detail.q2b.score} / 0.5đ ${r2.detail.q2b.chosenStrategy ? `(${r2.detail.q2b.chosenStrategy === "right" ? "Thế mạng phải" : "Thế mạng trái"})` : ""}</div>
          <div class="sub-chip"><strong>2c (Post-order):</strong> ${r2.detail.q2c.score} / 0.5đ (${r2.detail.q2c.passed ? "✓ Đạt" : "✗ Sai"} — ${r2.detail.q2c.mode})</div>
        </div>

        <details class="result-details">
          <summary>Xem đối chiếu 12 bước 2a, 2 bước xóa 2b và Post-order 2c</summary>
          <div class="table-scroll">
            <table class="result-table">
              <thead><tr><th>Bước</th><th>Mất cân bằng (SV / Chuẩn)</th><th>Cây sinh viên</th><th>Cây đáp án</th><th>Điểm</th></tr></thead>
              <tbody>
                ${r2.detail.q2a.steps
                  .map(
                    (s) => `
                  <tr class="${s.treeOk && s.imbOk ? "row-pass" : "row-fail"}">
                    <td>B${s.step}: +${s.value}${s.usedStudentBase ? ' <span class="badge badge-amber">Theo cây SV</span>' : ""}</td>
                    <td>${escapeHtml(s.studentImb)} / <strong>${escapeHtml(s.expectedImb)}</strong></td>
                    <td><code>${escapeHtml(s.studentNotation)}</code></td>
                    <td><code>${escapeHtml(s.expectedNotation)}</code></td>
                    <td>${s.score.toFixed(2)}</td>
                  </tr>`
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
          <div class="table-scroll" style="margin-top:12px;">
            <table class="result-table">
              <thead><tr><th>2b — Xóa</th><th>Cây sinh viên</th><th>Thế mạng phải</th><th>Thế mạng trái</th><th>Kết quả</th></tr></thead>
              <tbody>
                ${r2.detail.q2b.steps
                  .map(
                    (s) => `
                  <tr class="${s.passed ? "row-pass" : "row-fail"}">
                    <td>Xóa ${s.deleted}</td>
                    <td><code>${escapeHtml(s.studentNotation)}</code></td>
                    <td><code>${escapeHtml(s.expectedRight)}</code></td>
                    <td><code>${escapeHtml(s.expectedLeft)}</code></td>
                    <td>${s.passed ? `✓ (${s.score}đ)` : "✗ (0đ)"}</td>
                  </tr>`
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
          <p style="margin-top:10px;">
            <strong>2c Post-order sinh viên:</strong> <code>${r2.detail.q2c.student ? r2.detail.q2c.student.join(" ") : "(trống)"}</code><br/>
            <strong>Đáp án chấp nhận (${escapeHtml(r2.detail.q2c.mode)}):</strong> ${r2.detail.q2c.expected.map((e) => `<code>${e.join(" ")}</code>`).join(" hoặc ")}
          </p>
        </details>
      </div>

      <div class="card">
        <h3>Chi tiết Câu 3: Lập trình C++ — ${r3.score.toFixed(2)} / 4.0 điểm</h3>
        ${q3Html}
      </div>
    `;
  }

  function exportResultCsv() {
    const g = activeSession.grading;
    if (!g) return;
    const p = getProfile();
    const header = ["MSSV", "HoTen", "MaDe", "Cau1", "Cau2", "Cau3", "TongDiem", "ThoiGianNop"];
    const row = [
      p.mssv || "",
      p.name || "",
      activeExam.code,
      g.q1.score.toFixed(2),
      g.q2.score.toFixed(2),
      g.q3.score.toFixed(2),
      g.total.toFixed(2),
      activeSession.submittedAt || ""
    ];
    const esc = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const csv = "\ufeff" + header.map(esc).join(",") + "\n" + row.map(esc).join(",") + "\n";
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ket_qua_${activeExam.id}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  document.addEventListener("DOMContentLoaded", renderHome);
})();
