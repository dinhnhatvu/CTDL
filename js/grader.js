(function () {
  window.CTDL = window.CTDL || {};

  function normalizeText(str) {
    if (!str) return "";
    return String(str)
      .normalize("NFC")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");
  }

  // Smart normalizer for Q1c short code-line answers like "hàng 4 if(a[i] < a[j])"
  function normalizeQ1cAnswer(str) {
    if (!str) return "";
    let s = String(str).normalize("NFC").trim().toLowerCase();
    // Remove optional ':' or '-' or '->' after line number
    s = s.replace(/(hàng|dòng|line)\s*(\d+)\s*(:|->|-)?\s*/g, "$1 $2 ");
    // Strip spaces around C++ punctuation & comparison operators
    s = s.replace(/\s*([()[\]{}<>=!;,:])\s*/g, "$1");
    // Strip trailing semicolon or opening brace if student typed it
    s = s.replace(/[;{]+$/g, "");
    s = s.replace(/\s+/g, " ").trim();
    return s;
  }

  // ==================== QUESTION 1 GRADER ====================

  function simulateSortSteps(arr, algorithm = "interchange_desc_j", order = "asc") {
    const a = arr.map((x) => parseInt(x, 10));
    const n = a.length;
    if (n <= 1) return [];
    const asc = order !== "desc";
    const outOfOrder = (l, r) => (asc ? l > r : l < r);
    const steps = [];

    if (algorithm === "interchange_asc_j") {
      for (let i = 0; i < n - 1; i++) {
        for (let j = i + 1; j < n; j++) {
          if (outOfOrder(a[i], a[j])) [a[i], a[j]] = [a[j], a[i]];
        }
        steps.push([...a]);
      }
    } else {
      for (let i = 0; i < n - 1; i++) {
        for (let j = n - 1; j > i; j--) {
          if (outOfOrder(a[i], a[j])) [a[i], a[j]] = [a[j], a[i]];
        }
        steps.push([...a]);
      }
    }
    return steps;
  }

  function gradeQ1(q1Config, studentAns) {
    const ans = studentAns || {};

    // 1a: 0.5đ (0.25 name + 0.25 order)
    const accepted = (q1Config.acceptedNames || []).map(normalizeText);
    const stuName = normalizeText(ans.algorithmName || "");
    const nameOk = Boolean(stuName && accepted.includes(stuName));

    const expOrder = normalizeText(q1Config.expectedOrder || "asc");
    const stuOrder = normalizeText(ans.order || "");
    const aliases = {
      asc: ["asc", "tang", "tăng", "tăng dần", "tang dan"],
      desc: ["desc", "giam", "giảm", "giảm dần", "giam dan"]
    };
    const orderOk = (aliases[expOrder] || [expOrder]).includes(stuOrder);
    const score1a = (nameOk ? 0.25 : 0) + (orderOk ? 0.25 : 0);

    // 1b: 2.0đ divided equally across n-1 rows
    const expectedSteps =
      q1Config.expectedSteps ||
      simulateSortSteps(q1Config.inputArray, q1Config.algorithm, q1Config.expectedOrder);
    const stuSteps = Array.isArray(ans.steps) ? ans.steps : [];
    let correctRows = 0;
    const rows = expectedSteps.map((expRow, idx) => {
      const raw = Array.isArray(stuSteps[idx]) ? stuSteps[idx] : [];
      let ok = false;
      if (raw.length === expRow.length) {
        ok = expRow.every((v, cIdx) => {
          const cell = String(raw[cIdx] ?? "").trim();
          return cell !== "" && /^-?\d+$/.test(cell) && parseInt(cell, 10) === v;
        });
      }
      if (ok) correctRows++;
      return { i: idx, passed: ok, student: raw, expected: expRow };
    });
    const score1b =
      expectedSteps.length > 0
        ? Math.round((2.0 * (correctRows / expectedSteps.length)) * 100) / 100
        : 0;

    // 1c: 0.5đ short answer matching normalized acceptedAnswers1c
    const raw1c = String(ans.answer1c || "").trim();
    const normStu1c = normalizeQ1cAnswer(raw1c);
    const accepted1cRaw = q1Config.acceptedAnswers1c || [];
    const accepted1cNorm = accepted1cRaw.map(normalizeQ1cAnswer);
    const ok1c = Boolean(normStu1c && accepted1cNorm.includes(normStu1c));
    const score1c = ok1c ? 0.5 : 0;

    const total = Math.round((score1a + score1b + score1c) * 100) / 100;
    return {
      score: total,
      maxScore: 3.0,
      needsManualReview: false,
      detail: {
        q1a: { score: score1a, max: 0.5, nameOk, orderOk },
        q1b: { score: score1b, max: 2.0, correctRows, totalRows: expectedSteps.length, rows },
        q1c: {
          score: score1c,
          max: 0.5,
          passed: ok1c,
          student: raw1c,
          expected: accepted1cRaw
        }
      }
    };
  }

  // ==================== QUESTION 2: AVL ENGINE & GRADER ====================

  function cleanTree(node) {
    if (!node || typeof node !== "object" || node.v === undefined || node.v === null) return null;
    const v = parseInt(node.v, 10);
    if (Number.isNaN(v)) return null;
    const out = { v };
    const l = cleanTree(node.left);
    const r = cleanTree(node.right);
    if (l) out.left = l;
    if (r) out.right = r;
    return out;
  }

  function cloneTree(node) {
    return node ? JSON.parse(JSON.stringify(node)) : null;
  }

  function treeEqual(t1, t2) {
    const c1 = cleanTree(t1);
    const c2 = cleanTree(t2);
    if (!c1 && !c2) return true;
    if (!c1 || !c2) return false;
    return c1.v === c2.v && treeEqual(c1.left, c2.left) && treeEqual(c1.right, c2.right);
  }

  function treeHeight(n) {
    if (!n) return 0;
    return 1 + Math.max(treeHeight(n.left), treeHeight(n.right));
  }

  function balanceFactor(n) {
    if (!n) return 0;
    return treeHeight(n.left) - treeHeight(n.right);
  }

  function rotateRight(y) {
    const x = y.left;
    const t2 = x.right || null;
    x.right = y;
    if (t2) y.left = t2;
    else delete y.left;
    return x;
  }

  function rotateLeft(x) {
    const y = x.right;
    const t2 = y.left || null;
    y.left = x;
    if (t2) x.right = t2;
    else delete x.right;
    return y;
  }

  function avlInsertRec(node, key, log) {
    if (!node) return { v: key };
    if (key < node.v) node.left = avlInsertRec(node.left, key, log);
    else if (key > node.v) node.right = avlInsertRec(node.right, key, log);
    else return node;

    const bf = balanceFactor(node);
    if (bf > 1) {
      if (balanceFactor(node.left) >= 0) {
        log.push({ node: node.v, type: "LL" });
        return rotateRight(node);
      } else {
        log.push({ node: node.v, type: "LR" });
        node.left = rotateLeft(node.left);
        return rotateRight(node);
      }
    }
    if (bf < -1) {
      if (balanceFactor(node.right) <= 0) {
        log.push({ node: node.v, type: "RR" });
        return rotateLeft(node);
      } else {
        log.push({ node: node.v, type: "RL" });
        node.right = rotateRight(node.right);
        return rotateLeft(node);
      }
    }
    return node;
  }

  function avlInsertStep(tree, key) {
    const log = [];
    const res = cleanTree(avlInsertRec(cloneTree(cleanTree(tree)), parseInt(key, 10), log));
    return {
      tree: res,
      imbalanced: log.length > 0,
      imbNode: log.length > 0 ? log[0].node : null,
      imbType: log.length > 0 ? log[0].type : ""
    };
  }

  function avlDeleteRec(node, key, mode, log) {
    if (!node) return null;
    if (key < node.v) {
      const r = avlDeleteRec(node.left, key, mode, log);
      if (r) node.left = r;
      else delete node.left;
    } else if (key > node.v) {
      const r = avlDeleteRec(node.right, key, mode, log);
      if (r) node.right = r;
      else delete node.right;
    } else {
      if (!node.left) return node.right || null;
      if (!node.right) return node.left || null;
      if (mode === "right") {
        let succ = node.right;
        while (succ.left) succ = succ.left;
        node.v = succ.v;
        const r = avlDeleteRec(node.right, succ.v, mode, log);
        if (r) node.right = r;
        else delete node.right;
      } else {
        let pred = node.left;
        while (pred.right) pred = pred.right;
        node.v = pred.v;
        const r = avlDeleteRec(node.left, pred.v, mode, log);
        if (r) node.left = r;
        else delete node.left;
      }
    }

    const bf = balanceFactor(node);
    if (bf > 1) {
      if (balanceFactor(node.left) >= 0) {
        log.push({ node: node.v, type: "LL" });
        return rotateRight(node);
      } else {
        log.push({ node: node.v, type: "LR" });
        node.left = rotateLeft(node.left);
        return rotateRight(node);
      }
    }
    if (bf < -1) {
      if (balanceFactor(node.right) <= 0) {
        log.push({ node: node.v, type: "RR" });
        return rotateLeft(node);
      } else {
        log.push({ node: node.v, type: "RL" });
        node.right = rotateRight(node.right);
        return rotateLeft(node);
      }
    }
    return node;
  }

  function avlDeleteStep(tree, key, mode = "right") {
    const log = [];
    const res = cleanTree(avlDeleteRec(cloneTree(cleanTree(tree)), parseInt(key, 10), mode, log));
    return {
      tree: res,
      imbalanced: log.length > 0,
      imbNode: log.length > 0 ? log[0].node : null,
      imbType: log.length > 0 ? log[0].type : ""
    };
  }

  function postorderList(node) {
    const c = cleanTree(node);
    const out = [];
    const dfs = (n) => {
      if (!n) return;
      dfs(n.left);
      dfs(n.right);
      out.push(n.v);
    };
    dfs(c);
    return out;
  }

  function treeToNotation(node) {
    const c = cleanTree(node);
    if (!c) return "-";
    if (!c.left && !c.right) return String(c.v);
    return `${c.v}(${treeToNotation(c.left)},${treeToNotation(c.right)})`;
  }

  function isValidBstWithValues(tree, expectedSet) {
    const c = cleanTree(tree);
    if (expectedSet.size === 0) return c === null;
    if (!c) return false;
    const seen = [];
    const check = (n, low, high) => {
      if (!n) return true;
      if (low !== null && n.v <= low) return false;
      if (high !== null && n.v >= high) return false;
      seen.push(n.v);
      return check(n.left, low, n.v) && check(n.right, n.v, high);
    };
    if (!check(c, null, null)) return false;
    if (seen.length !== expectedSet.size) return false;
    return seen.every((v) => expectedSet.has(v));
  }

  function generateAvlSolution(insertSeq, deleteSeq) {
    const steps2a = [];
    let cur = null;
    for (const val of insertSeq) {
      const r = avlInsertStep(cur, val);
      cur = r.tree;
      steps2a.push({
        value: val,
        tree: cur,
        imbalanced: r.imbalanced,
        imbNode: r.imbNode,
        imbType: r.imbType,
        notation: treeToNotation(cur)
      });
    }
    const steps2b = [];
    let curR = cloneTree(cur);
    let curL = cloneTree(cur);
    for (const dval of deleteSeq) {
      const rr = avlDeleteStep(curR, dval, "right");
      const rl = avlDeleteStep(curL, dval, "left");
      curR = rr.tree;
      curL = rl.tree;
      steps2b.push({
        value: dval,
        right: { ...rr, notation: treeToNotation(curR) },
        left: { ...rl, notation: treeToNotation(curL) }
      });
    }
    return {
      steps2a,
      steps2b,
      postorder2c: {
        right: postorderList(curR),
        left: postorderList(curL)
      }
    };
  }

  function gradeQ2(q2Config, studentAns) {
    const ans = studentAns || {};
    const insertSeq = q2Config.insertSeq || [];
    const deleteSeq = q2Config.deleteSeq || [];

    const stu2a = Array.isArray(ans.steps2a) ? ans.steps2a : [];
    const step2aMax = insertSeq.length > 0 ? 2.0 / insertSeq.length : 0;
    let score2a = 0;
    const details2a = [];

    let stdTree = null;
    let prevStudentTree = null;
    const insertedSet = new Set();

    for (let idx = 0; idx < insertSeq.length; idx++) {
      const val = insertSeq[idx];
      const stuStep = stu2a[idx] || {};
      const stuTree = cleanTree(stuStep.tree);

      let baseTree;
      let usedStudentBase = false;
      if (idx === 0) {
        baseTree = null;
      } else if (isValidBstWithValues(prevStudentTree, insertedSet)) {
        baseTree = prevStudentTree;
        usedStudentBase = !treeEqual(prevStudentTree, stdTree);
      } else {
        baseTree = stdTree;
      }

      const exp = avlInsertStep(baseTree, val);
      const treeOk = treeEqual(stuTree, exp.tree);

      const stuImb = Boolean(stuStep.imbalanced);
      const stuNode =
        stuStep.imbNode !== undefined && stuStep.imbNode !== null && String(stuStep.imbNode).trim() !== ""
          ? parseInt(stuStep.imbNode, 10)
          : null;
      const stuType = String(stuStep.imbType || "").trim().toUpperCase();

      const imbOk = !exp.imbalanced
        ? !stuImb
        : stuImb && stuNode === exp.imbNode && stuType === exp.imbType;

      let pts = 0;
      if (treeOk && imbOk) pts = step2aMax;
      else if (treeOk) pts = step2aMax * 0.7;
      else if (imbOk && stuTree !== null) pts = step2aMax * 0.3;

      score2a += pts;
      details2a.push({
        step: idx + 1,
        value: val,
        treeOk,
        imbOk,
        usedStudentBase,
        score: Math.round(pts * 1000) / 1000,
        max: Math.round(step2aMax * 1000) / 1000,
        expectedNotation: treeToNotation(exp.tree),
        expectedImb: exp.imbalanced ? `${exp.imbNode}: ${exp.imbType}` : "—",
        studentNotation: treeToNotation(stuTree),
        studentImb: stuImb ? `${stuNode ?? "?"}: ${stuType || "?"}` : "—"
      });

      stdTree = avlInsertStep(stdTree, val).tree;
      insertedSet.add(val);
      prevStudentTree = stuTree;
    }

    const stu2b = Array.isArray(ans.steps2b) ? ans.steps2b : [];
    const step2bMax = deleteSeq.length > 0 ? 0.5 / deleteSeq.length : 0;
    let score2b = 0;
    const details2b = [];

    const remainingSet = new Set(insertSeq);
    let stdDelR = cloneTree(stdTree);
    let stdDelL = cloneTree(stdTree);
    let prevDelStudent = prevStudentTree;
    let chosenStrategy = null;
    let lastExpR = stdDelR;
    let lastExpL = stdDelL;

    for (let dIdx = 0; dIdx < deleteSeq.length; dIdx++) {
      const dVal = deleteSeq[dIdx];
      const stuStep = stu2b[dIdx] || {};
      const stuTree = cleanTree(stuStep.tree);

      let baseR, baseL, usedStudentBase = false;
      if (isValidBstWithValues(prevDelStudent, remainingSet)) {
        baseR = prevDelStudent;
        baseL = prevDelStudent;
        usedStudentBase = !(treeEqual(prevDelStudent, stdDelR) || treeEqual(prevDelStudent, stdDelL));
      } else {
        baseR = stdDelR;
        baseL = stdDelL;
      }

      const expR = avlDeleteStep(baseR, dVal, "right").tree;
      const expL = avlDeleteStep(baseL, dVal, "left").tree;
      const matchR = treeEqual(stuTree, expR);
      const matchL = treeEqual(stuTree, expL);
      const passed = matchR || matchL;

      let matchedStrategy = null;
      if (matchR && !matchL) {
        matchedStrategy = "right";
        chosenStrategy = "right";
      } else if (matchL && !matchR) {
        matchedStrategy = "left";
        chosenStrategy = "left";
      } else if (matchR && matchL) {
        matchedStrategy = "both";
      }

      const pts = passed ? step2bMax : 0;
      score2b += pts;

      details2b.push({
        step: dIdx + 1,
        deleted: dVal,
        passed,
        matchedStrategy,
        usedStudentBase,
        score: Math.round(pts * 1000) / 1000,
        max: Math.round(step2bMax * 1000) / 1000,
        expectedRight: treeToNotation(expR),
        expectedLeft: treeToNotation(expL),
        studentNotation: treeToNotation(stuTree)
      });

      lastExpR = expR;
      lastExpL = expL;
      stdDelR = avlDeleteStep(stdDelR, dVal, "right").tree;
      stdDelL = avlDeleteStep(stdDelL, dVal, "left").tree;
      remainingSet.delete(dVal);
      prevDelStudent = stuTree;
    }

    const rawPost = String(ans.postorder2c || "").trim();
    const stuPost = rawPost
      ? (rawPost.match(/-?\d+/g) || []).map((x) => parseInt(x, 10))
      : null;

    const postR = postorderList(lastExpR);
    const postL = postorderList(lastExpL);
    let acceptedPosts;
    let postMode;

    if (chosenStrategy === "right") {
      acceptedPosts = [postR];
      postMode = "Thế mạng phải";
    } else if (chosenStrategy === "left") {
      acceptedPosts = [postL];
      postMode = "Thế mạng trái";
    } else if (isValidBstWithValues(prevDelStudent, remainingSet)) {
      acceptedPosts = [postorderList(prevDelStudent)];
      postMode = "Theo cây BST của sinh viên";
    } else {
      acceptedPosts = [postR, postL];
      postMode = "Thế mạng phải hoặc trái";
    }

    const postOk =
      stuPost !== null &&
      acceptedPosts.some((arr) => JSON.stringify(arr) === JSON.stringify(stuPost));
    const score2c = postOk ? 0.5 : 0;

    const total = Math.round((score2a + score2b + score2c) * 100) / 100;
    return {
      score: total,
      maxScore: 3.0,
      needsManualReview: false,
      detail: {
        q2a: { score: Math.round(score2a * 100) / 100, max: 2.0, steps: details2a },
        q2b: { score: Math.round(score2b * 100) / 100, max: 0.5, chosenStrategy, steps: details2b },
        q2c: {
          score: score2c,
          max: 0.5,
          passed: postOk,
          mode: postMode,
          student: stuPost,
          expected: acceptedPosts
        }
      }
    };
  }

  // ==================== QUESTION 3 GRADER ====================

  async function gradeQ3(q3Config, studentAns, onProgress = null) {
    const ans = studentAns || {};
    const partsInput = {
      code3a: ans.code3a || "",
      code3b: ans.code3b || "",
      code3c: ans.code3c || ""
    };

    const res = await window.CTDL.CppRunner.runQ3(
      q3Config.lockedHeader,
      partsInput,
      q3Config.testCases,
      true,
      onProgress
    );

    if (res.apiUnavailable) {
      return {
        score: 0,
        maxScore: 4.0,
        needsManualReview: true,
        detail: res
      };
    }

    const total = Object.values(res.byPart || {}).reduce((sum, p) => sum + (p.score || 0), 0);
    return {
      score: Math.round(total * 100) / 100,
      maxScore: 4.0,
      needsManualReview: Boolean(res.hasCompileError),
      detail: res
    };
  }

  window.CTDL.Grader = {
    normalizeText,
    normalizeQ1cAnswer,
    simulateSortSteps,
    cleanTree,
    cloneTree,
    treeEqual,
    treeToNotation,
    postorderList,
    generateAvlSolution,
    gradeQ1,
    gradeQ2,
    gradeQ3
  };
})();
