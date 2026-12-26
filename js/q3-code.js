(function () {
  window.CTDL = window.CTDL || {};

  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function enableTabInTextarea(ta) {
    ta.addEventListener("keydown", (e) => {
      if (e.key === "Tab") {
        e.preventDefault();
        const start = ta.selectionStart;
        const end = ta.selectionEnd;
        ta.value = ta.value.substring(0, start) + "    " + ta.value.substring(end);
        ta.selectionStart = ta.selectionEnd = start + 4;
        ta.dispatchEvent(new Event("input"));
      }
    });
  }

  function renderRunResult(outBox, res, label) {
    outBox.classList.remove("hidden");
    if (res.apiUnavailable) {
      outBox.innerHTML = `<div class="alert alert-warn"><strong>Không kết nối được API biên dịch:</strong> ${escapeHtml(res.errorMessage)}<br/>Bạn có thể bấm <strong>⬇ Tải file .cpp tự test</strong> để chạy trên máy.</div>`;
      return;
    }

    const parts = Object.keys(res.byPart || {});
    const blocks = [];

    for (const p of parts) {
      const info = res.byPart[p];
      if (!info.compiled) {
        blocks.push(
          `<div class="alert alert-error"><strong>Lỗi biên dịch câu ${p}:</strong><pre class="err-pre">${escapeHtml(info.compileError)}</pre></div>`
        );
      }
    }

    if (res.cases && res.cases.length > 0) {
      const passCnt = res.cases.filter((c) => c.passed).length;
      const cls = passCnt === res.cases.length && !res.hasCompileError ? "alert-ok" : "alert-warn";
      blocks.push(`
        <div class="alert ${cls}"><strong>${escapeHtml(label)}: ${passCnt}/${res.cases.length} test công khai đạt</strong></div>
        <div class="test-list">
          ${res.cases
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
            .join("")}
        </div>
      `);
    }

    outBox.innerHTML = blocks.join("");
  }

  function renderQ3(container, q3Config, answer, options = {}) {
    const readOnly = Boolean(options.readOnly);
    const onChange = options.onChange || (() => {});
    const starter = q3Config.starter || { code3a: "", code3b: "", code3c: "" };

    const state = {
      code3a: answer.code3a !== undefined ? answer.code3a : starter.code3a,
      code3b: answer.code3b !== undefined ? answer.code3b : starter.code3b,
      code3c: answer.code3c !== undefined ? answer.code3c : starter.code3c
    };

    const emit = () => onChange({ ...state });

    const subDefs = [
      { key: "code3a", part: "3a", title: "Câu 3a: ThemKienHang", pts: "1.5 điểm", height: 220 },
      { key: "code3b", part: "3b", title: "Câu 3b: LietKeQuaTai", pts: "1.0 điểm", height: 180 },
      { key: "code3c", part: "3c", title: "Câu 3c: XuatKien", pts: "1.5 điểm", height: 260 }
    ];

    container.innerHTML = `
      <div class="question-header">
        <div class="card-header-flex">
          <div>
            <h2>Câu 3: Lập trình C++ <span class="badge badge-blue">4.0 điểm</span></h2>
            <p class="muted">Hoàn thiện 3 phương thức của lớp <code>KhoVanChuyen</code>.</p>
          </div>
          <div class="btn-group">
            <button type="button" id="btnRunQ3All" class="btn btn-primary btn-sm">▶ Chạy thử cả 3 câu</button>
            <button type="button" id="btnDlQ3" class="btn btn-sm">⬇ Tải file .cpp tự test</button>
          </div>
        </div>
      </div>

      <div class="card convention-card">
        <h3>Quy ước đề bài</h3>
        <ul class="convention-list">
          ${(q3Config.conventions || []).map((c) => `<li>${escapeHtml(c)}</li>`).join("")}
        </ul>
      </div>

      <div class="card">
        <details class="locked-details" open>
          <summary><strong>🔒 Khung chương trình đã cho (chỉ đọc)</strong></summary>
          <pre class="code-readonly"><code>${escapeHtml(q3Config.lockedHeader)}</code></pre>
        </details>
      </div>

      <div id="q3AllRunOutput" class="run-output hidden"></div>

      ${subDefs
        .map(
          (sd) => `
        <div class="card">
          <div class="card-header-flex">
            <h3>${sd.title} <span class="badge">${sd.pts}</span></h3>
            <div class="btn-group">
              <button type="button" class="btn btn-primary btn-sm btn-run-part" data-part="${sd.part}">▶ Chạy thử ${sd.part}</button>
              ${readOnly ? "" : `<button type="button" class="btn btn-sm btn-reset-part" data-key="${sd.key}">↺ Khôi phục</button>`}
            </div>
          </div>
          <div id="mount_${sd.key}" class="code-editor-box">
            <textarea id="ta_${sd.key}" class="code-textarea" style="min-height:${sd.height}px" spellcheck="false" ${readOnly ? "readonly" : ""}>${escapeHtml(state[sd.key])}</textarea>
          </div>
          <div id="out_${sd.part}" class="run-output hidden"></div>
        </div>
      `
        )
        .join("")}
    `;

    const editors = {};

    subDefs.forEach((sd) => {
      const ta = container.querySelector(`#ta_${sd.key}`);
      enableTabInTextarea(ta);
      ta.addEventListener("input", () => {
        state[sd.key] = ta.value;
        emit();
      });

      if (window.CTDL.mountMonaco) {
        window.CTDL.mountMonaco(container.querySelector(`#mount_${sd.key}`), {
          value: state[sd.key],
          language: "cpp",
          readOnly,
          height: sd.height,
          onChange: (val) => {
            state[sd.key] = val;
            emit();
          }
        }).then((ed) => {
          if (ed) editors[sd.key] = ed;
        });
      }
    });

    // Reset individual part
    container.querySelectorAll(".btn-reset-part").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.key;
        state[key] = starter[key] || "";
        if (editors[key]) editors[key].setValue(state[key]);
        else container.querySelector(`#ta_${key}`).value = state[key];
        emit();
      });
    });

    // Run single part (3a / 3b / 3c)
    container.querySelectorAll(".btn-run-part").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const part = btn.dataset.part;
        const outBox = container.querySelector(`#out_${part}`);
        btn.disabled = true;
        btn.textContent = "⏳ Đang chạy...";
        outBox.classList.remove("hidden");
        outBox.innerHTML = `<div class="muted">Đang biên dịch & chạy test công khai câu ${part}...</div>`;

        const res = await window.CTDL.CppRunner.runQ3(
          q3Config.lockedHeader,
          state,
          q3Config.testCases,
          false,
          null,
          [part]
        );

        btn.disabled = false;
        btn.textContent = `▶ Chạy thử ${part}`;
        renderRunResult(outBox, res, `Kết quả câu ${part}`);
      });
    });

    // Run all 3 parts
    const btnAll = container.querySelector("#btnRunQ3All");
    const outAll = container.querySelector("#q3AllRunOutput");
    btnAll.addEventListener("click", async () => {
      btnAll.disabled = true;
      btnAll.textContent = "⏳ Đang chạy cả 3 câu...";
      outAll.classList.remove("hidden");
      outAll.innerHTML = `<div class="card"><div class="muted" id="q3AllProg">Đang biên dịch & chạy test công khai...</div></div>`;

      const res = await window.CTDL.CppRunner.runQ3(
        q3Config.lockedHeader,
        state,
        q3Config.testCases,
        false,
        (msg) => {
          const p = outAll.querySelector("#q3AllProg");
          if (p) p.textContent = msg;
        }
      );

      btnAll.disabled = false;
      btnAll.textContent = "▶ Chạy thử cả 3 câu";
      renderRunResult(outAll, res, "Kết quả chạy thử cả 3 câu");
    });

    // Download self-test .cpp
    container.querySelector("#btnDlQ3").addEventListener("click", () => {
      const src = window.CTDL.CppRunner.buildQ3DownloadSource(
        q3Config.lockedHeader,
        state,
        q3Config.testCases
      );
      window.CTDL.CppRunner.downloadCppFile("kiem_tra_cau3.cpp", src);
    });
  }

  window.CTDL.renderQ3 = renderQ3;
})();
