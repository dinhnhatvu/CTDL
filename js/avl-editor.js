(function () {
  window.CTDL = window.CTDL || {};

  const SVG_NS = "http://www.w3.org/2000/svg";
  const NODE_R = 24;

  function el(tag, attrs = {}, text = "") {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      node.setAttribute(k, String(v));
    }
    if (text !== "") node.textContent = text;
    return node;
  }

  class AvlTreeEditor {
    constructor(container, options = {}) {
      this.container = container;
      this.readOnly = Boolean(options.readOnly);
      this.onChange = options.onChange || (() => {});
      this.suggestedValue = options.suggestedValue ?? "";

      this.nodes = []; // { id, v, x, y }
      this.edges = []; // { id, parentId, childId, side: 'left'|'right' }
      this.nextId = 1;
      this.history = [];
      this.selectedNodeId = null;
      this.selectedEdgeId = null;

      // ViewBox transform (pan & zoom)
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;

      // Active pointer drag state
      this.dragState = null;

      this._buildDOM();
      this._bindEvents();
      this.render();
    }

    _buildDOM() {
      this.container.innerHTML = "";
      this.container.classList.add("avl-editor-root");

      const toolbar = document.createElement("div");
      toolbar.className = "avl-toolbar";
      toolbar.innerHTML = `
        <div class="avl-tray">
          <div class="avl-tray-node" title="Kéo ô tròn này thả vào vùng vẽ để thêm nút mới">
            <span class="avl-tray-circle" id="trayCircle">${this.suggestedValue !== "" ? this.suggestedValue : "+"}</span>
            <span class="avl-tray-label">Kéo nút vào đây</span>
          </div>
          <input type="number" class="avl-val-input" placeholder="Giá trị nút" value="${this.suggestedValue !== "" ? this.suggestedValue : ""}" />
          <button type="button" class="btn btn-sm btn-primary avl-btn-add">+ Thêm nút</button>
        </div>
        <div class="avl-actions">
          <button type="button" class="btn btn-sm avl-btn-edit" disabled>Sửa giá trị</button>
          <button type="button" class="btn btn-sm btn-danger-outline avl-btn-delete" disabled>Xóa chọn</button>
          <button type="button" class="btn btn-sm avl-btn-undo" disabled>Hoàn tác</button>
          <button type="button" class="btn btn-sm avl-btn-layout">Tự căn cây</button>
          <button type="button" class="btn btn-sm avl-btn-zoom-in" title="Phóng to">+</button>
          <button type="button" class="btn btn-sm avl-btn-zoom-out" title="Thu nhỏ">−</button>
          <button type="button" class="btn btn-sm avl-btn-reset-view" title="Căn giữa">100%</button>
          <button type="button" class="btn btn-sm btn-danger-outline avl-btn-clear">Xóa hết</button>
        </div>
      `;

      const hint = document.createElement("div");
      hint.className = "avl-hint";
      hint.innerHTML = `
        <span><strong>Mẹo vẽ nhanh:</strong> Kéo ô tròn từ khay (hoặc bấm <em>+ Thêm nút</em>) → Kéo từ chấm <span class="port-badge port-l">L</span> (con trái) hoặc <span class="port-badge port-r">R</span> (con phải) của nút cha sang nút con. Chạm đúp nút để sửa số; chọn nút/cạnh để xóa.</span>
      `;

      const alertBox = document.createElement("div");
      alertBox.className = "avl-toast hidden";

      const stageWrap = document.createElement("div");
      stageWrap.className = "avl-stage-wrap";

      const svg = el("svg", {
        class: "avl-svg",
        width: "100%",
        height: "360"
      });
      svg.innerHTML = `
        <defs>
          <marker id="avlArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748b"></path>
          </marker>
          <marker id="avlArrowSelected" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#dc2626"></path>
          </marker>
        </defs>
      `;
      const viewport = el("g", { class: "avl-viewport" });
      const edgesLayer = el("g", { class: "avl-edges-layer" });
      const tempEdgeLayer = el("g", { class: "avl-temp-edge-layer" });
      const nodesLayer = el("g", { class: "avl-nodes-layer" });
      viewport.appendChild(edgesLayer);
      viewport.appendChild(tempEdgeLayer);
      viewport.appendChild(nodesLayer);
      svg.appendChild(viewport);
      stageWrap.appendChild(svg);

      const footer = document.createElement("div");
      footer.className = "avl-footer";
      footer.innerHTML = `
        <span class="avl-status-summary">Cây rỗng</span>
        <code class="avl-notation-preview">-</code>
      `;

      this.container.appendChild(toolbar);
      this.container.appendChild(hint);
      this.container.appendChild(alertBox);
      this.container.appendChild(stageWrap);
      this.container.appendChild(footer);

      this.dom = {
        toolbar,
        trayNode: toolbar.querySelector(".avl-tray-node"),
        trayCircle: toolbar.querySelector(".avl-tray-circle"),
        valInput: toolbar.querySelector(".avl-val-input"),
        btnAdd: toolbar.querySelector(".avl-btn-add"),
        btnEdit: toolbar.querySelector(".avl-btn-edit"),
        btnDelete: toolbar.querySelector(".avl-btn-delete"),
        btnUndo: toolbar.querySelector(".avl-btn-undo"),
        btnLayout: toolbar.querySelector(".avl-btn-layout"),
        btnZoomIn: toolbar.querySelector(".avl-btn-zoom-in"),
        btnZoomOut: toolbar.querySelector(".avl-btn-zoom-out"),
        btnResetView: toolbar.querySelector(".avl-btn-reset-view"),
        btnClear: toolbar.querySelector(".avl-btn-clear"),
        alertBox,
        stageWrap,
        svg,
        viewport,
        edgesLayer,
        tempEdgeLayer,
        nodesLayer,
        summary: footer.querySelector(".avl-status-summary"),
        notation: footer.querySelector(".avl-notation-preview")
      };

      if (this.readOnly) {
        toolbar.querySelector(".avl-tray").style.display = "none";
        this.dom.btnEdit.style.display = "none";
        this.dom.btnDelete.style.display = "none";
        this.dom.btnUndo.style.display = "none";
        this.dom.btnClear.style.display = "none";
        hint.style.display = "none";
      }
    }

    setSuggestedValue(val) {
      this.suggestedValue = val;
      if (this.dom && this.dom.valInput) {
        this.dom.valInput.value = val !== "" && val !== null && val !== undefined ? val : "";
        this.dom.trayCircle.textContent = val !== "" && val !== null && val !== undefined ? val : "+";
      }
    }

    showAlert(msg, type = "error") {
      const box = this.dom.alertBox;
      box.textContent = msg;
      box.className = `avl-toast avl-toast-${type}`;
      clearTimeout(this._alertTimer);
      this._alertTimer = setTimeout(() => {
        box.classList.add("hidden");
      }, 3400);
    }

    _pushHistory() {
      this.history.push(
        JSON.stringify({
          nodes: this.nodes,
          edges: this.edges,
          nextId: this.nextId
        })
      );
      if (this.history.length > 40) this.history.shift();
      this.dom.btnUndo.disabled = this.history.length === 0;
    }

    undo() {
      if (this.readOnly || this.history.length === 0) return;
      const snap = JSON.parse(this.history.pop());
      this.nodes = snap.nodes;
      this.edges = snap.edges;
      this.nextId = snap.nextId;
      this.selectedNodeId = null;
      this.selectedEdgeId = null;
      this.dom.btnUndo.disabled = this.history.length === 0;
      this.render();
      this._emitChange();
    }

    _svgPointFromClient(clientX, clientY) {
      const rect = this.dom.svg.getBoundingClientRect();
      return {
        x: (clientX - rect.left - this.panX) / this.zoom,
        y: (clientY - rect.top - this.panY) / this.zoom
      };
    }

    _getInputValueOrPrompt() {
      const raw = this.dom.valInput.value.trim();
      if (raw !== "" && /^-?\d+$/.test(raw)) {
        return parseInt(raw, 10);
      }
      const entered = window.prompt("Nhập giá trị số nguyên cho nút mới:", this.suggestedValue || "");
      if (entered === null) return null;
      if (!/^-?\d+$/.test(entered.trim())) {
        this.showAlert("Giá trị nút phải là số nguyên.");
        return null;
      }
      return parseInt(entered.trim(), 10);
    }

    addNode(val, x, y) {
      if (this.readOnly) return null;
      this._pushHistory();
      const id = `n${this.nextId++}`;
      const node = { id, v: parseInt(val, 10), x: Math.round(x), y: Math.round(y) };
      this.nodes.push(node);
      this.selectedNodeId = id;
      this.selectedEdgeId = null;
      this.render();
      this._emitChange();
      return node;
    }

    _wouldCreateCycle(parentId, childId) {
      if (parentId === childId) return true;
      // Walk up from parentId to see if childId is an ancestor
      let cur = parentId;
      const visited = new Set();
      while (cur) {
        if (cur === childId) return true;
        if (visited.has(cur)) return true;
        visited.add(cur);
        const pe = this.edges.find((e) => e.childId === cur);
        cur = pe ? pe.parentId : null;
      }
      return false;
    }

    connectNodes(parentId, childId, side) {
      if (this.readOnly) return false;
      if (parentId === childId) {
        this.showAlert("Bị chặn: Không thể nối một nút với chính nó (tạo chu trình).");
        return false;
      }
      if (this._wouldCreateCycle(parentId, childId)) {
        this.showAlert("Bị chặn: Kết nối này tạo chu trình trong cây.");
        return false;
      }
      const existingParent = this.edges.find((e) => e.childId === childId);
      if (existingParent) {
        this.showAlert("Bị chặn: Một nút không được có hai cha. Hãy xóa cạnh cũ trước.");
        return false;
      }
      const existingSameSide = this.edges.find(
        (e) => e.parentId === parentId && e.side === side
      );
      if (existingSameSide) {
        const sideLabel = side === "left" ? "trái (L)" : "phải (R)";
        this.showAlert(`Bị chặn: Nút cha đã có con ${sideLabel}. Không thể gắn hai con cùng phía.`);
        return false;
      }

      this._pushHistory();
      this.edges.push({
        id: `e${this.nextId++}`,
        parentId,
        childId,
        side
      });
      this.render();
      this._emitChange();
      return true;
    }

    editSelectedNode() {
      if (this.readOnly || !this.selectedNodeId) return;
      const node = this.nodes.find((n) => n.id === this.selectedNodeId);
      if (!node) return;
      const entered = window.prompt("Sửa giá trị nút:", String(node.v));
      if (entered === null) return;
      if (!/^-?\d+$/.test(entered.trim())) {
        this.showAlert("Giá trị nút phải là số nguyên.");
        return;
      }
      this._pushHistory();
      node.v = parseInt(entered.trim(), 10);
      this.render();
      this._emitChange();
    }

    deleteSelected() {
      if (this.readOnly) return;
      if (this.selectedNodeId) {
        this._pushHistory();
        const nid = this.selectedNodeId;
        this.nodes = this.nodes.filter((n) => n.id !== nid);
        this.edges = this.edges.filter((e) => e.parentId !== nid && e.childId !== nid);
        this.selectedNodeId = null;
        this.render();
        this._emitChange();
      } else if (this.selectedEdgeId) {
        this._pushHistory();
        const eid = this.selectedEdgeId;
        this.edges = this.edges.filter((e) => e.id !== eid);
        this.selectedEdgeId = null;
        this.render();
        this._emitChange();
      }
    }

    clearAll() {
      if (this.readOnly || this.nodes.length === 0) return;
      this._pushHistory();
      this.nodes = [];
      this.edges = [];
      this.selectedNodeId = null;
      this.selectedEdgeId = null;
      this.render();
      this._emitChange();
    }

    getRootNodes() {
      const childIds = new Set(this.edges.map((e) => e.childId));
      return this.nodes.filter((n) => !childIds.has(n.id));
    }

    autoLayout(emit = false) {
      if (this.nodes.length === 0) return;
      const roots = this.getRootNodes();
      const width = this.dom.svg.getBoundingClientRect().width || 680;
      const levelGap = 78;
      let cursorX = 60;

      const assignCoords = (nodeId, depth) => {
        const node = this.nodes.find((n) => n.id === nodeId);
        if (!node) return null;
        const leftEdge = this.edges.find((e) => e.parentId === nodeId && e.side === "left");
        const rightEdge = this.edges.find((e) => e.parentId === nodeId && e.side === "right");

        let lx = null, rx = null;
        if (leftEdge) lx = assignCoords(leftEdge.childId, depth + 1);
        const myX = leftEdge && !rightEdge ? lx + 42 : cursorX;
        if (!leftEdge) cursorX += 64;
        else if (!rightEdge) cursorX = Math.max(cursorX, myX + 52);

        if (rightEdge) {
          if (!leftEdge) cursorX = Math.max(cursorX, myX + 42);
          rx = assignCoords(rightEdge.childId, depth + 1);
        }

        if (lx !== null && rx !== null) {
          node.x = (lx + rx) / 2;
        } else {
          node.x = myX;
        }
        node.y = 48 + depth * levelGap;
        return node.x;
      };

      roots.forEach((r, idx) => {
        if (idx > 0) cursorX += 70;
        assignCoords(r.id, 0);
      });

      // Center whole diagram horizontally in viewport
      const xs = this.nodes.map((n) => n.x);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const shiftX = width / 2 - (minX + maxX) / 2;
      this.nodes.forEach((n) => {
        n.x = Math.round(n.x + shiftX);
      });

      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
      this.render();
      if (emit) this._emitChange();
    }

    exportTreeJson() {
      if (this.nodes.length === 0) return null;
      const roots = this.getRootNodes();
      if (roots.length !== 1) {
        // Still allow exporting primary root with largest subtree, while status warns user
        if (roots.length === 0) return null;
      }
      const countSubtree = (nid, seen = new Set()) => {
        if (seen.has(nid)) return 0;
        seen.add(nid);
        const children = this.edges.filter((e) => e.parentId === nid);
        return 1 + children.reduce((s, e) => s + countSubtree(e.childId, seen), 0);
      };
      const mainRoot = roots.reduce((best, cur) =>
        countSubtree(cur.id) >= countSubtree(best.id) ? cur : best
      );

      const build = (nid, seen = new Set()) => {
        if (seen.has(nid)) return null;
        seen.add(nid);
        const node = this.nodes.find((n) => n.id === nid);
        if (!node) return null;
        const obj = { v: node.v };
        const le = this.edges.find((e) => e.parentId === nid && e.side === "left");
        const re = this.edges.find((e) => e.parentId === nid && e.side === "right");
        if (le) {
          const lObj = build(le.childId, seen);
          if (lObj) obj.left = lObj;
        }
        if (re) {
          const rObj = build(re.childId, seen);
          if (rObj) obj.right = rObj;
        }
        return obj;
      };
      return build(mainRoot.id);
    }

    setTree(treeJson, emit = false) {
      this.nodes = [];
      this.edges = [];
      this.history = [];
      this.selectedNodeId = null;
      this.selectedEdgeId = null;
      this.nextId = 1;

      const loadRec = (obj) => {
        if (!obj || obj.v === undefined || obj.v === null) return null;
        const id = `n${this.nextId++}`;
        this.nodes.push({ id, v: parseInt(obj.v, 10), x: 200, y: 60 });
        if (obj.left) {
          const lid = loadRec(obj.left);
          if (lid) this.edges.push({ id: `e${this.nextId++}`, parentId: id, childId: lid, side: "left" });
        }
        if (obj.right) {
          const rid = loadRec(obj.right);
          if (rid) this.edges.push({ id: `e${this.nextId++}`, parentId: id, childId: rid, side: "right" });
        }
        return id;
      };

      if (treeJson) {
        loadRec(treeJson);
        this.autoLayout(false);
      } else {
        this.render();
      }
      this.dom.btnUndo.disabled = true;
      if (emit) this._emitChange();
    }

    _emitChange() {
      const json = this.exportTreeJson();
      this.onChange(json);
    }

    _bindEvents() {
      const { dom } = this;

      dom.valInput.addEventListener("input", () => {
        const v = dom.valInput.value.trim();
        dom.trayCircle.textContent = v !== "" ? v : "+";
      });

      dom.btnAdd.addEventListener("click", () => {
        const val = this._getInputValueOrPrompt();
        if (val === null) return;
        const rect = dom.svg.getBoundingClientRect();
        const offset = (this.nodes.length % 6) * 22;
        const cx = (rect.width / 2 - this.panX) / this.zoom + offset - 40;
        const cy = (90 - this.panY) / this.zoom + (this.nodes.length % 4) * 18;
        this.addNode(val, cx, cy);
      });

      // Drag from tray onto SVG canvas (mouse & touch)
      dom.trayNode.addEventListener("pointerdown", (e) => {
        if (this.readOnly) return;
        e.preventDefault();
        const val = this._getInputValueOrPrompt();
        if (val === null) return;

        const ghost = document.createElement("div");
        ghost.className = "avl-drag-ghost";
        ghost.textContent = val;
        ghost.style.left = `${e.clientX}px`;
        ghost.style.top = `${e.clientY}px`;
        document.body.appendChild(ghost);

        const onMove = (me) => {
          ghost.style.left = `${me.clientX}px`;
          ghost.style.top = `${me.clientY}px`;
        };
        const onUp = (ue) => {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          ghost.remove();
          const rect = dom.svg.getBoundingClientRect();
          if (
            ue.clientX >= rect.left &&
            ue.clientX <= rect.right &&
            ue.clientY >= rect.top &&
            ue.clientY <= rect.bottom
          ) {
            const pt = this._svgPointFromClient(ue.clientX, ue.clientY);
            this.addNode(val, pt.x, pt.y);
          }
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
      });

      dom.btnEdit.addEventListener("click", () => this.editSelectedNode());
      dom.btnDelete.addEventListener("click", () => this.deleteSelected());
      dom.btnUndo.addEventListener("click", () => this.undo());
      dom.btnLayout.addEventListener("click", () => this.autoLayout(false));
      dom.btnClear.addEventListener("click", () => this.clearAll());

      dom.btnZoomIn.addEventListener("click", () => {
        this.zoom = Math.min(2.0, Math.round((this.zoom + 0.15) * 100) / 100);
        this._applyTransform();
      });
      dom.btnZoomOut.addEventListener("click", () => {
        this.zoom = Math.max(0.45, Math.round((this.zoom - 0.15) * 100) / 100);
        this._applyTransform();
      });
      dom.btnResetView.addEventListener("click", () => {
        this.zoom = 1;
        this.panX = 0;
        this.panY = 0;
        this._applyTransform();
      });

      // SVG background pan & deselect
      dom.svg.addEventListener("pointerdown", (e) => {
        if (e.target === dom.svg) {
          this.selectedNodeId = null;
          this.selectedEdgeId = null;
          this.render();
          this.dragState = {
            type: "pan",
            startX: e.clientX,
            startY: e.clientY,
            origPanX: this.panX,
            origPanY: this.panY
          };
          dom.svg.setPointerCapture(e.pointerId);
        }
      });

      dom.svg.addEventListener("pointermove", (e) => {
        if (!this.dragState) return;
        if (this.dragState.type === "pan") {
          this.panX = this.dragState.origPanX + (e.clientX - this.dragState.startX);
          this.panY = this.dragState.origPanY + (e.clientY - this.dragState.startY);
          this._applyTransform();
        } else if (this.dragState.type === "moveNode") {
          const pt = this._svgPointFromClient(e.clientX, e.clientY);
          const node = this.nodes.find((n) => n.id === this.dragState.nodeId);
          if (node) {
            node.x = Math.round(pt.x - this.dragState.offsetX);
            node.y = Math.round(pt.y - this.dragState.offsetY);
            this.render();
          }
        } else if (this.dragState.type === "connect") {
          const pt = this._svgPointFromClient(e.clientX, e.clientY);
          this._drawTempEdge(this.dragState.startX, this.dragState.startY, pt.x, pt.y, this.dragState.side);
        }
      });

      dom.svg.addEventListener("pointerup", (e) => {
        if (!this.dragState) return;
        const st = this.dragState;
        this.dragState = null;
        dom.tempEdgeLayer.innerHTML = "";

        if (st.type === "connect") {
          const pt = this._svgPointFromClient(e.clientX, e.clientY);
          const target = this.nodes.find(
            (n) => Math.hypot(n.x - pt.x, n.y - pt.y) <= NODE_R + 14
          );
          if (target) {
            this.connectNodes(st.parentId, target.id, st.side);
          }
        }
      });

      // Mouse wheel zoom
      dom.svg.addEventListener(
        "wheel",
        (e) => {
          if (!e.ctrlKey && Math.abs(e.deltaY) < 4) return;
          e.preventDefault();
          const factor = e.deltaY < 0 ? 1.08 : 0.92;
          this.zoom = Math.max(0.45, Math.min(2.0, this.zoom * factor));
          this._applyTransform();
        },
        { passive: false }
      );
    }

    _drawTempEdge(x1, y1, x2, y2, side) {
      this.dom.tempEdgeLayer.innerHTML = "";
      const line = el("line", {
        x1,
        y1,
        x2,
        y2,
        stroke: side === "left" ? "#2563eb" : "#ea580c",
        "stroke-width": 2.5,
        "stroke-dasharray": "6 4"
      });
      this.dom.tempEdgeLayer.appendChild(line);
    }

    _applyTransform() {
      this.dom.viewport.setAttribute(
        "transform",
        `translate(${this.panX}, ${this.panY}) scale(${this.zoom})`
      );
      this.dom.btnResetView.textContent = `${Math.round(this.zoom * 100)}%`;
    }

    render() {
      const { edgesLayer, nodesLayer } = this.dom;
      edgesLayer.innerHTML = "";
      nodesLayer.innerHTML = "";

      // Draw edges
      for (const edge of this.edges) {
        const p = this.nodes.find((n) => n.id === edge.parentId);
        const c = this.nodes.find((n) => n.id === edge.childId);
        if (!p || !c) continue;

        const dx = c.x - p.x;
        const dy = c.y - p.y;
        const dist = Math.hypot(dx, dy) || 1;
        const x1 = p.x + (dx / dist) * NODE_R;
        const y1 = p.y + (dy / dist) * NODE_R;
        const x2 = c.x - (dx / dist) * (NODE_R + 4);
        const y2 = c.y - (dy / dist) * (NODE_R + 4);

        const isSel = this.selectedEdgeId === edge.id;
        const g = el("g", { class: `avl-edge-group ${isSel ? "selected" : ""}` });

        // Wider invisible hit area for touch
        const hit = el("line", {
          x1, y1, x2, y2,
          stroke: "transparent",
          "stroke-width": 16,
          style: "cursor:pointer"
        });
        const vis = el("line", {
          x1, y1, x2, y2,
          stroke: isSel ? "#dc2626" : edge.side === "left" ? "#2563eb" : "#ea580c",
          "stroke-width": isSel ? 3 : 2.2,
          "marker-end": isSel ? "url(#avlArrowSelected)" : "url(#avlArrow)"
        });
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        const tagBg = el("circle", {
          cx: mx, cy: my, r: 9,
          fill: edge.side === "left" ? "#eff6ff" : "#fff7ed",
          stroke: edge.side === "left" ? "#2563eb" : "#ea580c",
          "stroke-width": 1.2
        });
        const tagTxt = el(
          "text",
          {
            x: mx,
            y: my + 3.5,
            "text-anchor": "middle",
            "font-size": 10,
            "font-weight": 700,
            fill: edge.side === "left" ? "#1d4ed8" : "#c2410c",
            style: "pointer-events:none"
          },
          edge.side === "left" ? "L" : "R"
        );

        g.appendChild(hit);
        g.appendChild(vis);
        g.appendChild(tagBg);
        g.appendChild(tagTxt);

        g.addEventListener("pointerdown", (e) => {
          e.stopPropagation();
          this.selectedEdgeId = edge.id;
          this.selectedNodeId = null;
          this.render();
        });
        edgesLayer.appendChild(g);
      }

      // Draw nodes
      for (const node of this.nodes) {
        const isSel = this.selectedNodeId === node.id;
        const g = el("g", {
          class: `avl-node-group ${isSel ? "selected" : ""}`,
          transform: `translate(${node.x}, ${node.y})`
        });

        const circle = el("circle", {
          cx: 0,
          cy: 0,
          r: NODE_R,
          class: "avl-node-circle"
        });
        const label = el(
          "text",
          {
            x: 0,
            y: 5,
            "text-anchor": "middle",
            class: "avl-node-text"
          },
          String(node.v)
        );
        g.appendChild(circle);
        g.appendChild(label);

        // Explicit Left (L) and Right (R) child connector ports
        if (!this.readOnly) {
          const ports = [
            { side: "left", cx: -17, cy: 20, txt: "L", cls: "avl-port-left" },
            { side: "right", cx: 17, cy: 20, txt: "R", cls: "avl-port-right" }
          ];
          for (const pt of ports) {
            const pg = el("g", { class: `avl-port ${pt.cls}`, style: "cursor:crosshair" });
            pg.appendChild(el("circle", { cx: pt.cx, cy: pt.cy, r: 9 }));
            pg.appendChild(
              el("text", { x: pt.cx, y: pt.cy + 3.5, "text-anchor": "middle", "font-size": 9, "font-weight": 700 }, pt.txt)
            );
            pg.addEventListener("pointerdown", (e) => {
              e.stopPropagation();
              this.dragState = {
                type: "connect",
                parentId: node.id,
                side: pt.side,
                startX: node.x + pt.cx,
                startY: node.y + pt.cy
              };
              this.dom.svg.setPointerCapture(e.pointerId);
            });
            g.appendChild(pg);
          }
        }

        // Move node or select
        circle.addEventListener("pointerdown", (e) => {
          e.stopPropagation();
          this.selectedNodeId = node.id;
          this.selectedEdgeId = null;
          this.render();
          if (!this.readOnly) {
            const pt = this._svgPointFromClient(e.clientX, e.clientY);
            this.dragState = {
              type: "moveNode",
              nodeId: node.id,
              offsetX: pt.x - node.x,
              offsetY: pt.y - node.y
            };
            this.dom.svg.setPointerCapture(e.pointerId);
          }
        });

        circle.addEventListener("dblclick", (e) => {
          e.stopPropagation();
          this.selectedNodeId = node.id;
          this.editSelectedNode();
        });

        nodesLayer.appendChild(g);
      }

      // Update toolbar buttons & footer summary
      this.dom.btnEdit.disabled = !this.selectedNodeId;
      this.dom.btnDelete.disabled = !this.selectedNodeId && !this.selectedEdgeId;
      this._applyTransform();

      const roots = this.getRootNodes();
      const exported = this.exportTreeJson();
      if (this.nodes.length === 0) {
        this.dom.summary.textContent = "Cây rỗng (0 nút)";
        this.dom.summary.className = "avl-status-summary";
        this.dom.notation.textContent = "-";
      } else if (roots.length > 1) {
        this.dom.summary.textContent = `Cảnh báo: Đang có ${roots.length} nút rời chưa nối vào cùng 1 cây (${this.nodes.length} nút)`;
        this.dom.summary.className = "avl-status-summary warn";
        this.dom.notation.textContent = window.CTDL.Grader.treeToNotation(exported);
      } else {
        this.dom.summary.textContent = `Hợp lệ: ${this.nodes.length} nút, ${this.edges.length} cạnh`;
        this.dom.summary.className = "avl-status-summary ok";
        this.dom.notation.textContent = window.CTDL.Grader.treeToNotation(exported);
      }
    }
  }

  window.CTDL.AvlTreeEditor = AvlTreeEditor;
})();
