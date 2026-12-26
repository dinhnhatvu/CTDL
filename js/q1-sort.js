(function () {
  window.CTDL = window.CTDL || {};

  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderNumberedCode(snippet) {
    const lines = String(snippet || "").split("\n");
    return lines
      .map(
        (line, idx) =>
          `<div class="code-line"><span class="line-no">${idx + 1}</span><span class="line-txt">${escapeHtml(line) || " "}</span></div>`
      )
      .join("");
  }

  function renderQ1(container, q1Config, answer, options = {}) {
    const readOnly = Boolean(options.readOnly);
    const onChange = options.onChange || (() => {});
    const arr = q1Config.inputArray || [];
    const numRows = Math.max(0, arr.length - 1);

    const state = {
      algorithmName: answer.algorithmName || "",
      order: answer.order || "",
      steps: Array.from({ length: numRows }, (_, r) => {
        const saved = Array.isArray(answer.steps && answer.steps[r]) ? answer.steps[r] : [];
        return Array.from({ length: arr.length }, (_, c) => (saved[c] !== undefined ? String(saved[c]) : ""));
      }),
      answer1c: answer.answer1c || ""
    };

    const emit = () => onChange(JSON.parse(JSON.stringify(state)));

    container.innerHTML = `
      <div class="question-header">
        <div>
          <h2>Câu 1: Sắp xếp <span class="badge badge-blue">3.0 điểm</span></h2>
          <p class="muted">Cho đoạn chương trình C++ và dãy số đầu vào bên dưới. Hoàn thành các mục 1a, 1b, 1c.</p>
        </div>
      </div>

      <div class="card">
        <h3>Đề bài — Đoạn mã & Dãy đầu vào</h3>
        <div class="q1-prompt-grid">
          <div>
            <div class="field-label">Đoạn hàm sắp xếp C++ (có đánh số hàng)</div>
            <div class="code-readonly code-numbered">${renderNumberedCode(q1Config.codeSnippet)}</div>
          </div>
          <div>
            <div class="field-label">Dãy số đầu vào (n = ${arr.length})</div>
            <div class="array-chips">
              ${arr.map((v, idx) => `<div class="array-chip"><span class="chip-idx">[${idx}]</span><strong>${v}</strong></div>`).join("")}
            </div>
            <p class="hint-text">Mỗi hàng trong bảng 1b ứng với trạng thái dãy sau khi kết thúc <strong>1 vòng lặp <code>i</code></strong> (từ <code>i = 0</code> đến <code>i = ${numRows - 1}</code>), kể cả khi dãy không đổi.</p>
          </div>
        </div>
      </div>

      <div class="card">
        <h3>1a. Xác định thuật toán và thứ tự sắp xếp <span class="badge">0.5 điểm</span></h3>
        <div class="form-row-2">
          <div class="form-group">
            <label for="q1AlgoName">Tên thuật toán (0.25đ)</label>
            <input id="q1AlgoName" type="text" class="input" placeholder="Ví dụ: Interchange Sort hoặc Đổi chỗ trực tiếp" value="${escapeHtml(state.algorithmName)}" ${readOnly ? "disabled" : ""} />
          </div>
          <div class="form-group">
            <label for="q1Order">Thứ tự sắp xếp (0.25đ)</label>
            <select id="q1Order" class="input" ${readOnly ? "disabled" : ""}>
              <option value="">-- Chọn thứ tự --</option>
              <option value="asc" ${state.order === "asc" ? "selected" : ""}>Tăng dần</option>
              <option value="desc" ${state.order === "desc" ? "selected" : ""}>Giảm dần</option>
            </select>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header-flex">
          <h3>1b. Mô phỏng từng bước sắp xếp <span class="badge">2.0 điểm (${numRows} hàng)</span></h3>
          <span class="hint-text">Điểm chia đều cho từng hàng (mỗi hàng ${(2.0 / Math.max(1, numRows)).toFixed(2)}đ)</span>
        </div>
        <div class="table-scroll">
          <table class="sort-table">
            <thead>
              <tr>
                <th>Vòng <code>i</code></th>
                ${arr.map((_, c) => `<th>a[${c}]</th>`).join("")}
                ${readOnly ? "" : "<th>Thao tác</th>"}
              </tr>
              <tr class="init-row">
                <td><strong>Ban đầu</strong></td>
                ${arr.map((v) => `<td><span class="init-val">${v}</span></td>`).join("")}
                ${readOnly ? "" : `<td class="muted">Dãy gốc</td>`}
              </tr>
            </thead>
            <tbody id="q1StepsBody"></tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <h3>1c. Sửa đoạn chương trình để sắp xếp giảm dần <span class="badge">0.5 điểm</span></h3>
        <p class="hint-text">Ghi số hàng cần sửa và câu lệnh sau khi sửa (ví dụ: <code>hàng 4 if(a[i] &lt; a[j])</code>).</p>
        <input id="q1cAnswer" type="text" class="input code-inline-input" placeholder="Ví dụ: hàng 4 if(a[i] < a[j])" value="${escapeHtml(state.answer1c)}" ${readOnly ? "disabled" : ""} />
      </div>
    `;

    // Bind 1a
    const algoInput = container.querySelector("#q1AlgoName");
    const orderSelect = container.querySelector("#q1Order");
    algoInput.addEventListener("input", () => {
      state.algorithmName = algoInput.value;
      emit();
    });
    orderSelect.addEventListener("change", () => {
      state.order = orderSelect.value;
      emit();
    });

    // Build 1b rows
    const tbody = container.querySelector("#q1StepsBody");
    const renderRows = () => {
      tbody.innerHTML = "";
      for (let r = 0; r < numRows; r++) {
        const tr = document.createElement("tr");
        let html = `<td><strong>i = ${r}</strong></td>`;
        for (let c = 0; c < arr.length; c++) {
          html += `<td><input type="text" inputmode="numeric" class="step-cell" data-r="${r}" data-c="${c}" value="${escapeHtml(state.steps[r][c])}" ${readOnly ? "disabled" : ""} /></td>`;
        }
        if (!readOnly) {
          html += `<td><button type="button" class="btn btn-xs btn-copy-row" data-r="${r}">${r === 0 ? "Chép dãy đầu" : "Chép hàng trước"}</button></td>`;
        }
        tr.innerHTML = html;
        tbody.appendChild(tr);
      }

      tbody.querySelectorAll(".step-cell").forEach((inp) => {
        inp.addEventListener("input", () => {
          const r = parseInt(inp.dataset.r, 10);
          const c = parseInt(inp.dataset.c, 10);
          state.steps[r][c] = inp.value;
          emit();
        });
      });

      tbody.querySelectorAll(".btn-copy-row").forEach((btn) => {
        btn.addEventListener("click", () => {
          const r = parseInt(btn.dataset.r, 10);
          const srcRow = r === 0 ? arr.map(String) : [...state.steps[r - 1]];
          state.steps[r] = srcRow;
          renderRows();
          emit();
        });
      });
    };
    renderRows();

    // Bind 1c
    const inp1c = container.querySelector("#q1cAnswer");
    inp1c.addEventListener("input", () => {
      state.answer1c = inp1c.value;
      emit();
    });
  }

  window.CTDL.renderQ1 = renderQ1;
})();
