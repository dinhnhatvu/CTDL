(function () {
  window.CTDL = window.CTDL || {};

  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderQ2(container, q2Config, answer, options = {}) {
    const readOnly = Boolean(options.readOnly);
    const onChange = options.onChange || (() => {});
    const insertSeq = q2Config.insertSeq || [];
    const deleteSeq = q2Config.deleteSeq || [];

    const state = {
      steps2a: insertSeq.map((_, i) => {
        const s = (answer.steps2a && answer.steps2a[i]) || {};
        return {
          tree: s.tree || null,
          imbalanced: Boolean(s.imbalanced),
          imbNode: s.imbNode !== undefined && s.imbNode !== null ? String(s.imbNode) : "",
          imbType: s.imbType || ""
        };
      }),
      steps2b: deleteSeq.map((_, i) => {
        const s = (answer.steps2b && answer.steps2b[i]) || {};
        return { tree: s.tree || null };
      }),
      postorder2c: answer.postorder2c || ""
    };

    let activeSection = "2a"; // '2a' | '2b'
    let activeStepIdx = 0;
    let editor = null;

    const emit = () => onChange(JSON.parse(JSON.stringify(state)));

    container.innerHTML = `
      <div class="question-header">
        <div>
          <h2>Câu 2: Cây AVL <span class="badge badge-blue">3.0 điểm</span></h2>
          <p class="muted">Vẽ cây AVL sau mỗi bước thêm/xóa bằng trình kéo thả và xác định dãy Post-order.</p>
        </div>
      </div>

      <div class="card">
        <div class="q2-seq-bar">
          <div>
            <span class="field-label">2a. Dãy thêm lần lượt (${insertSeq.length} bước — 2.0đ):</span>
            <div class="seq-pills">${insertSeq.map((v, i) => `<span class="seq-pill"><strong>${i + 1}.</strong> ${v}</span>`).join("")}</div>
          </div>
          <div>
            <span class="field-label">2b. Dãy xóa lần lượt (${deleteSeq.length} bước — 0.5đ):</span>
            <div class="seq-pills">${deleteSeq.map((v) => `<span class="seq-pill seq-pill-del">Xóa ${v}</span>`).join("")}</div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="q2-step-selector">
          <div class="step-group">
            <span class="step-group-label">2a — Thêm khóa:</span>
            <div id="q2aStepBtns" class="step-btn-row"></div>
          </div>
          <div class="step-group">
            <span class="step-group-label">2b — Xóa khóa:</span>
            <div id="q2bStepBtns" class="step-btn-row"></div>
          </div>
        </div>

        <div class="q2-active-header">
          <div>
            <h3 id="q2StepTitle">Bước 1</h3>
            <p id="q2StepDesc" class="hint-text"></p>
          </div>
          ${
            readOnly
              ? ""
              : `<button type="button" id="btnCopyPrevTree" class="btn btn-sm btn-secondary">📋 Chép cây bước trước</button>`
          }
        </div>

        <div id="q2ImbPanel" class="q2-imb-panel">
          <label class="checkbox-label">
            <input type="checkbox" id="q2ImbCheck" ${readOnly ? "disabled" : ""} />
            <span>Có xảy ra mất cân bằng ở bước này</span>
          </label>
          <div id="q2ImbFields" class="q2-imb-fields">
            <label>Nút mất cân bằng:
              <input type="number" id="q2ImbNode" class="input input-sm" placeholder="VD: 15" ${readOnly ? "disabled" : ""} />
            </label>
            <label>Loại mất cân bằng:
              <select id="q2ImbType" class="input input-sm" ${readOnly ? "disabled" : ""}>
                <option value="">-- Chọn --</option>
                <option value="LL">LL</option>
                <option value="LR">LR</option>
                <option value="RL">RL</option>
                <option value="RR">RR</option>
              </select>
            </label>
          </div>
        </div>

        <div id="q2TreeCanvas"></div>

        <div class="q2-step-nav">
          <button type="button" id="btnPrevStep" class="btn btn-sm">← Bước trước</button>
          <button type="button" id="btnNextStep" class="btn btn-sm btn-primary">Bước tiếp theo →</button>
        </div>
      </div>

      <div class="card">
        <h3>2c. Duyệt cây cuối cùng theo thứ tự Post-order (LRN) <span class="badge">0.5 điểm</span></h3>
        <p class="hint-text">Nhập các giá trị cách nhau bởi dấu cách. Hệ thống chấp nhận cả 2 cách <strong>thế mạng phải</strong> và <strong>thế mạng trái</strong> ở câu 2b, và sẽ chấm câu 2c khớp theo cách bạn đã chọn.</p>
        <input id="q2Postorder" type="text" class="input" placeholder="Ví dụ: 5 7 12 15 13 10 30 42 36 25" value="${escapeHtml(state.postorder2c)}" ${readOnly ? "disabled" : ""} />
      </div>
    `;

    const step2aBtns = container.querySelector("#q2aStepBtns");
    const step2bBtns = container.querySelector("#q2bStepBtns");
    const stepTitle = container.querySelector("#q2StepTitle");
    const stepDesc = container.querySelector("#q2StepDesc");
    const btnCopyPrev = container.querySelector("#btnCopyPrevTree");
    const imbPanel = container.querySelector("#q2ImbPanel");
    const imbCheck = container.querySelector("#q2ImbCheck");
    const imbFields = container.querySelector("#q2ImbFields");
    const imbNode = container.querySelector("#q2ImbNode");
    const imbType = container.querySelector("#q2ImbType");
    const treeMount = container.querySelector("#q2TreeCanvas");
    const btnPrev = container.querySelector("#btnPrevStep");
    const btnNext = container.querySelector("#btnNextStep");
    const postInput = container.querySelector("#q2Postorder");

    editor = new window.CTDL.AvlTreeEditor(treeMount, {
      readOnly,
      onChange: (treeJson) => {
        if (activeSection === "2a") {
          state.steps2a[activeStepIdx].tree = treeJson;
        } else {
          state.steps2b[activeStepIdx].tree = treeJson;
        }
        renderStepButtons();
        emit();
      }
    });

    function renderStepButtons() {
      step2aBtns.innerHTML = insertSeq
        .map((v, i) => {
          const done = Boolean(state.steps2a[i].tree);
          const active = activeSection === "2a" && activeStepIdx === i;
          return `<button type="button" class="step-pill-btn ${active ? "active" : ""} ${done ? "done" : ""}" data-sec="2a" data-idx="${i}">B${i + 1}: +${v}</button>`;
        })
        .join("");

      step2bBtns.innerHTML = deleteSeq
        .map((v, i) => {
          const done = Boolean(state.steps2b[i].tree);
          const active = activeSection === "2b" && activeStepIdx === i;
          return `<button type="button" class="step-pill-btn step-pill-btn-del ${active ? "active" : ""} ${done ? "done" : ""}" data-sec="2b" data-idx="${i}">Xóa ${v}</button>`;
        })
        .join("");

      container.querySelectorAll(".step-pill-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          loadStep(btn.dataset.sec, parseInt(btn.dataset.idx, 10));
        });
      });
    }

    function updateImbVisibility() {
      imbFields.style.display = imbCheck.checked ? "flex" : "none";
    }

    function loadStep(section, idx) {
      activeSection = section;
      activeStepIdx = idx;

      if (section === "2a") {
        const val = insertSeq[idx];
        const s = state.steps2a[idx];
        stepTitle.textContent = `2a — Bước ${idx + 1}/${insertSeq.length}: Thêm nút ${val}`;
        stepDesc.textContent = `Vẽ cây AVL sau khi thêm ${val} và đã cân bằng (nếu mất cân bằng).`;
        imbPanel.style.display = "flex";
        imbCheck.checked = s.imbalanced;
        imbNode.value = s.imbNode;
        imbType.value = s.imbType;
        updateImbVisibility();
        if (btnCopyPrev) {
          btnCopyPrev.disabled = idx === 0;
          btnCopyPrev.textContent = "📋 Chép cây bước trước";
        }
        editor.setSuggestedValue(val);
        editor.setTree(s.tree, false);
      } else {
        const dVal = deleteSeq[idx];
        const s = state.steps2b[idx];
        stepTitle.textContent = `2b — Xóa nút ${dVal}`;
        stepDesc.textContent =
          idx === 0
            ? `Vẽ cây AVL sau khi xóa ${dVal} từ cây kết quả bước cuối 2a. (Nếu nút có 2 con, chấp nhận cả thế mạng trái và thế mạng phải).`
            : `Vẽ cây AVL sau khi xóa tiếp ${dVal}. (Chấp nhận cả thế mạng trái và thế mạng phải).`;
        imbPanel.style.display = "none";
        if (btnCopyPrev) {
          btnCopyPrev.disabled = false;
          btnCopyPrev.textContent =
            idx === 0 ? "📋 Chép cây cuối 2a" : "📋 Chép cây bước xóa trước";
        }
        editor.setSuggestedValue("");
        editor.setTree(s.tree, false);
      }

      const flatIdx = section === "2a" ? idx : insertSeq.length + idx;
      const totalFlat = insertSeq.length + deleteSeq.length;
      btnPrev.disabled = flatIdx === 0;
      btnNext.disabled = flatIdx >= totalFlat - 1;
      renderStepButtons();
    }

    imbCheck.addEventListener("change", () => {
      if (activeSection !== "2a") return;
      state.steps2a[activeStepIdx].imbalanced = imbCheck.checked;
      if (!imbCheck.checked) {
        state.steps2a[activeStepIdx].imbNode = "";
        state.steps2a[activeStepIdx].imbType = "";
        imbNode.value = "";
        imbType.value = "";
      }
      updateImbVisibility();
      emit();
    });

    imbNode.addEventListener("input", () => {
      if (activeSection !== "2a") return;
      state.steps2a[activeStepIdx].imbNode = imbNode.value;
      emit();
    });

    imbType.addEventListener("change", () => {
      if (activeSection !== "2a") return;
      state.steps2a[activeStepIdx].imbType = imbType.value;
      emit();
    });

    if (btnCopyPrev) {
      btnCopyPrev.addEventListener("click", () => {
        let prevTree = null;
        if (activeSection === "2a" && activeStepIdx > 0) {
          prevTree = state.steps2a[activeStepIdx - 1].tree;
        } else if (activeSection === "2b") {
          prevTree =
            activeStepIdx === 0
              ? state.steps2a[insertSeq.length - 1]?.tree
              : state.steps2b[activeStepIdx - 1]?.tree;
        }
        if (!prevTree) {
          editor.showAlert("Bước trước hiện chưa có cây nào để sao chép.", "warn");
          return;
        }
        const cloned = window.CTDL.Grader.cloneTree(prevTree);
        editor.setTree(cloned, true);
      });
    }

    btnPrev.addEventListener("click", () => {
      const flatIdx = activeSection === "2a" ? activeStepIdx : insertSeq.length + activeStepIdx;
      if (flatIdx <= 0) return;
      const prev = flatIdx - 1;
      if (prev < insertSeq.length) loadStep("2a", prev);
      else loadStep("2b", prev - insertSeq.length);
    });

    btnNext.addEventListener("click", () => {
      const flatIdx = activeSection === "2a" ? activeStepIdx : insertSeq.length + activeStepIdx;
      const next = flatIdx + 1;
      if (next < insertSeq.length) loadStep("2a", next);
      else if (next < insertSeq.length + deleteSeq.length) loadStep("2b", next - insertSeq.length);
    });

    postInput.addEventListener("input", () => {
      state.postorder2c = postInput.value;
      emit();
    });

    loadStep("2a", 0);
  }

  window.CTDL.renderQ2 = renderQ2;
})();
