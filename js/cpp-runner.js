(function () {
  window.CTDL = window.CTDL || {};

  const WANDBOX_COMPILE_URL = "https://wandbox.org/api/compile.json";
  const WANDBOX_LIST_URL = "https://wandbox.org/api/list.json";
  let cachedCompiler = "gcc-head";

  function escapeCppStr(s) {
    return String(s)
      .replace(/\\/g, "\\\\")
      .replace(/"/g, '\\"')
      .replace(/\n/g, "\\n")
      .replace(/\r/g, "");
  }

  function itemToCppInit(it) {
    return `KienHang{"${escapeCppStr(it.maKien)}", "${escapeCppStr(it.tenKhach)}", ${Number(it.khoiLuong)}, Date{${parseInt(it.ngay, 10)}, ${parseInt(it.thang, 10)}, ${parseInt(it.nam, 10)}}}`;
  }

  // Injects internal includes & friend class TestHarness silently at compile time
  function prepareCompileHeader(lockedHeader) {
    let hdr = String(lockedHeader || "");
    const extraIncludes = "#include <vector>\n#include <sstream>\n#include <algorithm>\n";
    if (!hdr.includes("<vector>")) {
      hdr = extraIncludes + hdr;
    }
    if (!hdr.includes("friend class TestHarness")) {
      hdr = hdr.replace(/(class\s+KhoVanChuyen\s*\{)/, "$1\n    friend class TestHarness;");
    }
    return hdr;
  }

  async function resolveWandboxCompiler() {
    try {
      const resp = await fetch(WANDBOX_LIST_URL);
      if (!resp.ok) return cachedCompiler;
      const list = await resp.json();
      const gccList = list.filter(
        (c) => c.language === "C++" && /^gcc-\d|^gcc-head/.test(c.name)
      );
      const preferred =
        gccList.find((c) => c.name === "gcc-head") ||
        gccList.find((c) => /^gcc-1[234]/.test(c.name)) ||
        gccList[0];
      if (preferred) cachedCompiler = preferred.name;
    } catch (_) {}
    return cachedCompiler;
  }

  async function compileAndRunWandbox(code, stdin = "") {
    const attempt = async (compilerName) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 18000);
      try {
        const resp = await fetch(WANDBOX_COMPILE_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            compiler: compilerName,
            code,
            stdin,
            options: "warning,gnu++17"
          }),
          signal: controller.signal
        });
        clearTimeout(timer);
        if (!resp.ok) {
          return { networkError: `HTTP ${resp.status} từ Wandbox API` };
        }
        return { data: await resp.json() };
      } catch (err) {
        clearTimeout(timer);
        return {
          networkError:
            err.name === "AbortError"
              ? "Quá thời gian chờ Wandbox API (18s)."
              : `Không kết nối được Wandbox API (${err.message}).`
        };
      }
    };

    let res = await attempt(cachedCompiler);
    if (res.networkError) {
      return {
        ok: false,
        apiUnavailable: true,
        compileError: "",
        errorMessage: res.networkError,
        stdout: "",
        stderr: ""
      };
    }

    if (res.data && res.data.error && /compiler/i.test(res.data.error)) {
      const nextComp = await resolveWandboxCompiler();
      res = await attempt(nextComp);
      if (res.networkError) {
        return {
          ok: false,
          apiUnavailable: true,
          compileError: "",
          errorMessage: res.networkError,
          stdout: "",
          stderr: ""
        };
      }
    }

    const d = res.data || {};
    const compErr = (d.compiler_error || "").trim();
    const progOut = d.program_output || "";
    const progErr = (d.program_error || "").trim();
    const status = String(d.status ?? "");
    const signal = d.signal || "";

    if (compErr && !progOut && status !== "0") {
      return {
        ok: false,
        apiUnavailable: false,
        compiled: false,
        compileError: compErr,
        stdout: "",
        stderr: progErr,
        exitStatus: status,
        signal
      };
    }

    return {
      ok: true,
      apiUnavailable: false,
      compiled: true,
      compileError: "",
      compilerWarning: compErr,
      stdout: progOut,
      stderr: progErr,
      exitStatus: status,
      signal
    };
  }

  // ==================== QUESTION 3 HARNESS ====================

  function buildQ3SourceForCases(lockedHeader, studentCode, cases, humanReadable = false) {
    const compileHeader = prepareCompileHeader(lockedHeader);
    const blocks = cases
      .map((tc, idx) => {
        const initVec = (tc.input.init || []).map(itemToCppInit).join(", ");
        let opCode = "";
        if (tc.subPart === "3a") {
          opCode = (tc.input.inserts || [])
            .map(
              (it) =>
                `        retVals.push_back(kho.ThemKienHang(${itemToCppInit(it)}) ? 1 : 0);`
            )
            .join("\n");
        } else if (tc.subPart === "3b") {
          opCode = `        kho.LietKeQuaTai(${Number(tc.input.nguong)});`;
        } else if (tc.subPart === "3c") {
          opCode = `        kho.XuatKien(${parseInt(tc.input.n, 10)});`;
        }

        if (humanReadable) {
          const expListStr = (tc.expected.list || []).join(";");
          const expOutStr = (tc.expected.output || []).join("\n");
          const expRetStr = (tc.expected.ret || []).join(",");
          return `    // Test ${tc.id}: ${escapeCppStr(tc.name)}
    {
        KhoVanChuyen kho;
        TestHarness::buildList(kho, {${initVec}});
        vector<int> retVals;
        ostringstream cap;
        auto* oldBuf = cout.rdbuf(cap.rdbuf());
${opCode}
        cout.rdbuf(oldBuf);
        TestHarness::reportHuman("${escapeCppStr(tc.id)}", "${escapeCppStr(tc.name)}", "${tc.subPart}", kho, cap.str(), retVals, "${escapeCppStr(expListStr)}", "${escapeCppStr(expOutStr)}", "${escapeCppStr(expRetStr)}", totalPass, totalTests);
    }`;
        }

        return `    {
        KhoVanChuyen kho;
        TestHarness::buildList(kho, {${initVec}});
        vector<int> retVals;
        ostringstream cap;
        auto* oldBuf = cout.rdbuf(cap.rdbuf());
${opCode}
        cout.rdbuf(oldBuf);
        TestHarness::dumpCase(${idx}, kho, cap.str(), retVals);
    }`;
      })
      .join("\n");

    const harnessClass = `
class TestHarness {
public:
    static void buildList(KhoVanChuyen& kho, const vector<KienHang>& items) {
        kho.pHead = kho.pTail = nullptr;
        for (const auto& kh : items) {
            Node* node = new Node(kh);
            if (!kho.pHead) {
                kho.pHead = kho.pTail = node;
            } else {
                kho.pTail->pNext = node;
                kho.pTail = node;
            }
        }
    }

    static void inspect(const KhoVanChuyen& kho, string& listOut, int& headOk, int& tailOk, int& tailNextNull) {
        if (kho.pHead == nullptr) {
            listOut = "";
            headOk = 1;
            tailOk = (kho.pTail == nullptr) ? 1 : 0;
            tailNextNull = 1;
            return;
        }
        vector<string> items;
        Node* p = kho.pHead;
        Node* last = nullptr;
        int limit = 2000;
        while (p != nullptr) {
            if (--limit < 0) {
                listOut = "CYCLE_DETECTED";
                headOk = 0; tailOk = 0; tailNextNull = 0;
                return;
            }
            items.push_back(p->data.maKien + ":" + p->data.tenKhach);
            last = p;
            p = p->pNext;
        }
        listOut.clear();
        for (size_t i = 0; i < items.size(); i++) {
            if (i) listOut += ";";
            listOut += items[i];
        }
        headOk = 1;
        tailOk = (kho.pTail == last) ? 1 : 0;
        tailNextNull = (kho.pTail != nullptr && kho.pTail->pNext == nullptr) ? 1 : 0;
    }

    static string trimLines(const string& raw) {
        stringstream ss(raw);
        string line, out;
        bool first = true;
        while (getline(ss, line)) {
            while (!line.empty() && (line.back() == '\\r' || line.back() == ' ' || line.back() == '\\t')) line.pop_back();
            size_t st = 0;
            while (st < line.size() && (line[st] == ' ' || line[st] == '\\t')) st++;
            line = line.substr(st);
            if (line.empty()) continue;
            if (!first) out += "||";
            out += line;
            first = false;
        }
        return out;
    }

    static void dumpCase(int idx, const KhoVanChuyen& kho, const string& captured, const vector<int>& retVals) {
        string listOut;
        int headOk = 0, tailOk = 0, tailNextNull = 0;
        inspect(kho, listOut, headOk, tailOk, tailNextNull);
        cout << "<<<CASE:" << idx << ">>>\\n";
        cout << "HEAD_OK:" << headOk << "\\n";
        cout << "TAIL_OK:" << tailOk << "\\n";
        cout << "TAIL_NEXT_NULL:" << tailNextNull << "\\n";
        cout << "LIST:" << listOut << "\\n";
        cout << "RET:";
        for (size_t i = 0; i < retVals.size(); i++) {
            if (i) cout << ",";
            cout << retVals[i];
        }
        cout << "\\n";
        cout << "OUT:" << trimLines(captured) << "\\n";
        cout << "<<<END>>>\\n";
    }

    static void reportHuman(
        const string& id, const string& name, const string& subPart,
        const KhoVanChuyen& kho, const string& captured, const vector<int>& retVals,
        const string& expList, const string& expOut, const string& expRet,
        int& totalPass, int& totalTests
    ) {
        totalTests++;
        string listOut;
        int headOk = 0, tailOk = 0, tailNextNull = 0;
        inspect(kho, listOut, headOk, tailOk, tailNextNull);
        string actualOut = trimLines(captured);
        string expOutNorm = trimLines(expOut);
        string retStr;
        for (size_t i = 0; i < retVals.size(); i++) {
            if (i) retStr += ",";
            retStr += to_string(retVals[i]);
        }
        vector<string> errs;
        if (!headOk) errs.push_back("pHead loi hoac co chu trinh");
        if (!tailOk) errs.push_back("pTail khong tro dung nut cuoi (hoac != nullptr khi rong)");
        if (!tailNextNull) errs.push_back("pTail->pNext != nullptr");
        if (listOut != expList) errs.push_back("Thu tu danh sach sai: [" + listOut + "] != [" + expList + "]");
        if (subPart == "3a" && retStr != expRet) errs.push_back("Gia tri tra ve sai: [" + retStr + "] != [" + expRet + "]");
        if ((subPart == "3b" || subPart == "3c") && actualOut != expOutNorm) errs.push_back("Output sai: [" + actualOut + "] != [" + expOutNorm + "]");

        if (errs.empty()) {
            totalPass++;
            cout << "[PASS] " << id << " - " << name << "\\n";
        } else {
            cout << "[FAIL] " << id << " - " << name << "\\n";
            for (const auto& e : errs) cout << "       -> " << e << "\\n";
        }
    }
};

int main() {
${humanReadable ? "    int totalPass = 0, totalTests = 0;\n" : ""}${blocks}
${humanReadable ? '    cout << "\\n=== TONG KET: " << totalPass << " / " << totalTests << " test dat ===\\n";\n' : ""}    return 0;
}
`;

    return `${compileHeader}\n\n${studentCode}\n${harnessClass}`;
  }

  function parseQ3Stdout(stdout) {
    const map = {};
    const regex = /<<<CASE:(\d+)>>>([\s\S]*?)<<<END>>>/g;
    let m;
    while ((m = regex.exec(stdout)) !== null) {
      const idx = parseInt(m[1], 10);
      const body = m[2];
      const obj = {};
      for (const line of body.split(/\r?\n/)) {
        const colon = line.indexOf(":");
        if (colon > 0) {
          obj[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
        }
      }
      map[idx] = obj;
    }
    return map;
  }

  function evaluateQ3Case(tc, meta) {
    if (!meta) {
      return {
        id: tc.id,
        subPart: tc.subPart,
        name: tc.name,
        isHidden: !!tc.isHidden,
        passed: false,
        message: "Chương trình gặp lỗi thực thi (crash/vòng lặp vô hạn) ở câu này.",
        output: []
      };
    }

    const reasons = [];
    if (meta.HEAD_OK !== "1") {
      reasons.push("pHead không hợp lệ hoặc danh sách có chu trình");
    }
    if (meta.TAIL_OK !== "1") {
      reasons.push("pTail không trỏ đúng nút cuối (hoặc không bằng nullptr khi danh sách rỗng)");
    }
    if (meta.TAIL_NEXT_NULL !== "1") {
      reasons.push("pTail->pNext không bằng nullptr");
    }

    const actualList = meta.LIST ? meta.LIST.split(";").filter(Boolean) : [];
    const expList = tc.expected.list || [];
    if (JSON.stringify(actualList) !== JSON.stringify(expList)) {
      reasons.push(`Thứ tự danh sách sai (thực tế: [${actualList.join(", ")}], kỳ vọng: [${expList.join(", ")}])`);
    }

    if (tc.subPart === "3a" && tc.expected.ret) {
      const actualRet = meta.RET ? meta.RET.split(",").map((x) => parseInt(x, 10)) : [];
      if (JSON.stringify(actualRet) !== JSON.stringify(tc.expected.ret)) {
        reasons.push(`Giá trị trả về ThemKienHang sai (thực tế: [${actualRet}], kỳ vọng: [${tc.expected.ret}])`);
      }
    }

    const actualOut = meta.OUT ? meta.OUT.split("||").filter(Boolean) : [];
    if ((tc.subPart === "3b" || tc.subPart === "3c") && tc.expected.output) {
      const expOut = tc.expected.output.map((s) => s.trim());
      if (JSON.stringify(actualOut) !== JSON.stringify(expOut)) {
        reasons.push(`Output sai (thực tế: [${actualOut.join(" / ")}], kỳ vọng: [${expOut.join(" / ")}])`);
      }
    }

    return {
      id: tc.id,
      subPart: tc.subPart,
      name: tc.name,
      isHidden: !!tc.isHidden,
      passed: reasons.length === 0,
      message: reasons.length === 0 ? "Đạt" : reasons.join("; "),
      output: actualOut
    };
  }

  function normalizePartsInput(studentCodeOrParts) {
    if (typeof studentCodeOrParts === "string") {
      return {
        "3a": studentCodeOrParts,
        "3b": studentCodeOrParts,
        "3c": studentCodeOrParts,
        combined: studentCodeOrParts,
        isSplit: false
      };
    }
    const obj = studentCodeOrParts || {};
    const c3a = obj.code3a || "";
    const c3b = obj.code3b || "";
    const c3c = obj.code3c || "";
    return {
      "3a": c3a,
      "3b": c3b,
      "3c": c3c,
      combined: [c3a, c3b, c3c].filter((x) => x.trim()).join("\n\n"),
      isSplit: true
    };
  }

  async function runSinglePart(lockedHeader, partsObj, part, allTestCases, includeHidden = false) {
    const partMax = { "3a": 1.5, "3b": 1.0, "3c": 1.5 };
    const pCases = allTestCases.filter(
      (tc) => tc.subPart === part && (includeHidden || !tc.isHidden)
    );
    const codePart = (partsObj[part] || "").trim();

    if (!codePart) {
      return {
        part,
        compiled: false,
        empty: true,
        apiUnavailable: false,
        compileError: `Chưa nhập mã nguồn cho câu ${part}.`,
        cases: [],
        passed: 0,
        total: pCases.length,
        score: 0,
        max: partMax[part] || 0
      };
    }

    const src = buildQ3SourceForCases(lockedHeader, codePart, pCases, false);
    let run = await compileAndRunWandbox(src);

    // Fallback: if single-part compile failed (e.g. helper function defined in another box), retry with combined code
    if (!run.apiUnavailable && !run.compiled && partsObj.isSplit && partsObj.combined !== codePart) {
      const combinedSrc = buildQ3SourceForCases(lockedHeader, partsObj.combined, pCases, false);
      const retry = await compileAndRunWandbox(combinedSrc);
      if (retry.compiled) {
        run = retry;
      }
    }

    if (run.apiUnavailable) {
      return {
        part,
        compiled: false,
        apiUnavailable: true,
        errorMessage: run.errorMessage,
        compileError: "",
        cases: [],
        passed: 0,
        total: pCases.length,
        score: 0,
        max: partMax[part] || 0
      };
    }

    if (!run.compiled) {
      return {
        part,
        compiled: false,
        apiUnavailable: false,
        compileError: run.compileError,
        cases: [],
        passed: 0,
        total: pCases.length,
        score: 0,
        max: partMax[part] || 0
      };
    }

    const parsed = parseQ3Stdout(run.stdout);
    const cases = pCases.map((tc, idx) => evaluateQ3Case(tc, parsed[idx]));
    const passed = cases.filter((c) => c.passed).length;
    const score =
      cases.length > 0
        ? Math.round((partMax[part] * (passed / cases.length)) * 100) / 100
        : 0;

    return {
      part,
      compiled: true,
      apiUnavailable: false,
      compileError: "",
      cases,
      passed,
      total: cases.length,
      score,
      max: partMax[part] || 0
    };
  }

  async function runQ3(lockedHeader, studentCodeOrParts, allTestCases, includeHidden = false, onProgress = null, onlyParts = null) {
    const partsObj = normalizePartsInput(studentCodeOrParts);
    const parts = onlyParts || ["3a", "3b", "3c"];
    const byPart = {};
    const allCases = [];
    let anyCompiled = false;
    let anyCompileError = false;
    let apiUnavailable = false;
    let errorMessage = "";
    const compileErrors = [];

    for (const part of parts) {
      if (onProgress) onProgress(`Đang biên dịch & chạy test câu ${part}...`);
      const pr = await runSinglePart(lockedHeader, partsObj, part, allTestCases, includeHidden);
      if (pr.apiUnavailable) {
        apiUnavailable = true;
        errorMessage = pr.errorMessage;
        break;
      }
      byPart[part] = {
        compiled: pr.compiled,
        compileError: pr.compileError,
        empty: Boolean(pr.empty),
        passed: pr.passed,
        total: pr.total,
        score: pr.score,
        max: pr.max
      };
      if (pr.compiled) {
        anyCompiled = true;
        allCases.push(...pr.cases);
      } else if (!pr.empty) {
        anyCompileError = true;
        compileErrors.push(`[Câu ${part}]\n${pr.compileError}`);
      }
    }

    return {
      compiled: anyCompiled,
      hasCompileError: anyCompileError,
      apiUnavailable,
      errorMessage,
      compileError: compileErrors.join("\n\n"),
      cases: allCases,
      byPart
    };
  }

  function downloadCppFile(filename, content) {
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  window.CTDL.CppRunner = {
    runQ3,
    prepareCompileHeader,
    buildQ3DownloadSource: (lockedHeader, studentCodeOrParts, cases) => {
      const partsObj = normalizePartsInput(studentCodeOrParts);
      return buildQ3SourceForCases(lockedHeader, partsObj.combined, cases, true);
    },
    downloadCppFile
  };
})();
