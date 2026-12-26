(function () {
  window.CTDL = window.CTDL || {};
  window.CTDL.EXAMS = window.CTDL.EXAMS || [];

  const Q1_SNIPPET = `void Sort(int a[], int n) {
    for (int i = 0; i < n - 1; i++) {
        for (int j = n - 1; j > i; j--) {
            if (a[i] > a[j]) {
                swap(a[i], a[j]);
            }
        }
    }
}`;

  const Q3_LOCKED_HEADER = `#include <iostream>
#include <iomanip>
#include <string>
using namespace std;

struct Date {
    int ngay;
    int thang;
    int nam;
};

struct KienHang {
    string maKien;
    string tenKhach;
    double khoiLuong;
    Date ngayGui;
};

struct Node {
    KienHang data;
    Node* pNext;
    Node(const KienHang& kh) : data(kh), pNext(nullptr) {}
};

class KhoVanChuyen {
private:
    Node* pHead;
    Node* pTail;

public:
    KhoVanChuyen() : pHead(nullptr), pTail(nullptr) {}
    ~KhoVanChuyen() {
        Node* p = pHead;
        while (p != nullptr) {
            Node* nxt = p->pNext;
            delete p;
            p = nxt;
        }
        pHead = pTail = nullptr;
    }

    bool ThemKienHang(const KienHang& kh);
    void LietKeQuaTai(double nguong) const;
    void XuatKien(int n);
};`;

  const Q3_STARTER = {
    code3a: `// a
bool KhoVanChuyen::ThemKienHang(const KienHang& kh) {
    
}`,
    code3b: `// b
void KhoVanChuyen::LietKeQuaTai(double nguong) const {
    
}`,
    code3c: `// c
void KhoVanChuyen::XuatKien(int n) {
    
}`
  };

  const Q3_DEMO_PERFECT = {
    code3a: `// a
bool KhoVanChuyen::ThemKienHang(const KienHang& kh) {
    Node* node = new Node(kh);
    if (!node) return false;
    if (pHead == nullptr) {
        pHead = pTail = node;
        return true;
    }
    if (kh.maKien < pHead->data.maKien) {
        node->pNext = pHead;
        pHead = node;
        return true;
    }
    Node* prev = pHead;
    while (prev->pNext != nullptr && prev->pNext->data.maKien <= kh.maKien) {
        prev = prev->pNext;
    }
    node->pNext = prev->pNext;
    prev->pNext = node;
    if (node->pNext == nullptr) {
        pTail = node;
    }
    return true;
}`,
    code3b: `// b
void KhoVanChuyen::LietKeQuaTai(double nguong) const {
    Node* p = pHead;
    while (p != nullptr) {
        if (p->data.khoiLuong > nguong) {
            const KienHang& kh = p->data;
            cout << kh.maKien << "|" << kh.tenKhach << "|" << kh.khoiLuong << "|"
                 << setw(2) << setfill('0') << kh.ngayGui.ngay << "/"
                 << setw(2) << setfill('0') << kh.ngayGui.thang << "/"
                 << setw(4) << setfill('0') << kh.ngayGui.nam << "\\n";
        }
        p = p->pNext;
    }
}`,
    code3c: `// c
static bool somHon(const Date& a, const Date& b) {
    if (a.nam != b.nam) return a.nam < b.nam;
    if (a.thang != b.thang) return a.thang < b.thang;
    return a.ngay < b.ngay;
}

void KhoVanChuyen::XuatKien(int n) {
    if (n <= 0) return;
    for (int step = 0; step < n && pHead != nullptr; step++) {
        Node* bestPrev = nullptr;
        Node* best = pHead;
        Node* prev = pHead;
        Node* cur = pHead->pNext;
        while (cur != nullptr) {
            if (somHon(cur->data.ngayGui, best->data.ngayGui)) {
                best = cur;
                bestPrev = prev;
            }
            prev = cur;
            cur = cur->pNext;
        }
        const KienHang& kh = best->data;
        cout << kh.maKien << "|" << kh.tenKhach << "|" << kh.khoiLuong << "|"
             << setw(2) << setfill('0') << kh.ngayGui.ngay << "/"
             << setw(2) << setfill('0') << kh.ngayGui.thang << "/"
             << setw(4) << setfill('0') << kh.ngayGui.nam << "\\n";
        if (bestPrev == nullptr) {
            pHead = best->pNext;
            if (pHead == nullptr) pTail = nullptr;
        } else {
            bestPrev->pNext = best->pNext;
            if (best == pTail) pTail = bestPrev;
        }
        delete best;
    }
}`
  };

  const Q3_DEMO_BUGGY_TAIL = {
    code3a: `// a
bool KhoVanChuyen::ThemKienHang(const KienHang& kh) {
    Node* node = new Node(kh);
    if (!pHead) {
        pHead = pTail = node;
        return true;
    }
    if (kh.maKien < pHead->data.maKien) {
        node->pNext = pHead;
        pHead = node;
        return true;
    }
    Node* prev = pHead;
    while (prev->pNext != nullptr && prev->pNext->data.maKien <= kh.maKien) {
        prev = prev->pNext;
    }
    node->pNext = prev->pNext;
    prev->pNext = node;
    return true;
}`,
    code3b: Q3_DEMO_PERFECT.code3b,
    code3c: `// c
static bool somHon(const Date& a, const Date& b) {
    if (a.nam != b.nam) return a.nam < b.nam;
    if (a.thang != b.thang) return a.thang < b.thang;
    return a.ngay < b.ngay;
}

void KhoVanChuyen::XuatKien(int n) {
    if (n <= 0) return;
    for (int step = 0; step < n && pHead != nullptr; step++) {
        Node* bestPrev = nullptr;
        Node* best = pHead;
        Node* prev = pHead;
        Node* cur = pHead->pNext;
        while (cur != nullptr) {
            if (somHon(cur->data.ngayGui, best->data.ngayGui)) {
                best = cur;
                bestPrev = prev;
            }
            prev = cur;
            cur = cur->pNext;
        }
        const KienHang& kh = best->data;
        cout << kh.maKien << "|" << kh.tenKhach << "|" << kh.khoiLuong << "|"
             << setw(2) << setfill('0') << kh.ngayGui.ngay << "/"
             << setw(2) << setfill('0') << kh.ngayGui.thang << "/"
             << setw(4) << setfill('0') << kh.ngayGui.nam << "\\n";
        if (bestPrev == nullptr) {
            pHead = best->pNext;
        } else {
            bestPrev->pNext = best->pNext;
        }
        delete best;
    }
}`
  };

  window.CTDL.EXAMS.push({
    id: "comp1016-de01",
    code: "COMP1016 — Đề 01",
    title: "Cấu trúc dữ liệu — Đề 01",
    semester: "HK1 2025–2026",
    // "open" = mở đề cho làm bài | "closed" = khóa đề trên trang chủ
    status: "open",
    durationMinutes: 90,
    maxScore: 10,
    description:
      "Gồm 3 câu: Câu 1 Sắp xếp (3đ), Câu 2 Cây AVL kéo thả (3đ), Câu 3 Lập trình C++ danh sách liên kết đơn (4đ).",

    q1: {
      maxPoints: 3.0,
      inputArray: [3, 59, 26, 52, 52, 95, 73, 70, 57],
      codeSnippet: Q1_SNIPPET,
      algorithm: "interchange_desc_j",
      acceptedNames: [
        "Interchange Sort",
        "Đổi chỗ trực tiếp",
        "Sắp xếp đổi chỗ trực tiếp",
        "Direct Interchange Sort"
      ],
      expectedOrder: "asc",
      expectedSteps: [
        [3, 59, 26, 52, 52, 95, 73, 70, 57],
        [3, 26, 52, 52, 57, 95, 73, 70, 59],
        [3, 26, 52, 52, 57, 95, 73, 70, 59],
        [3, 26, 52, 52, 57, 95, 73, 70, 59],
        [3, 26, 52, 52, 57, 95, 73, 70, 59],
        [3, 26, 52, 52, 57, 59, 73, 70, 95],
        [3, 26, 52, 52, 57, 59, 70, 73, 95],
        [3, 26, 52, 52, 57, 59, 70, 73, 95]
      ],
      // Cập nhật danh sách đáp án chấp nhận cho Câu 1c tại đây:
      // Hệ thống tự bỏ qua hoa/thường, dấu ':' và khoảng trắng quanh (, ), [, ], <, >
      acceptedAnswers1c: [
        "hàng 4 if (a[i] < a[j])",
        "dòng 4 if (a[i] < a[j])",
        "hàng 4 if (a[j] > a[i])",
        "dòng 4 if (a[j] > a[i])"
      ],
      demoAnswer1c: "hàng 4 if(a[i] < a[j])"
    },

    q2: {
      maxPoints: 3.0,
      insertSeq: [15, 20, 24, 10, 13, 7, 30, 36, 25, 42, 12, 5],
      deleteSeq: [20, 24]
    },

    q3: {
      maxPoints: 4.0,
      lockedHeader: Q3_LOCKED_HEADER,
      starter: Q3_STARTER,
      demoPerfect: Q3_DEMO_PERFECT,
      demoBuggyTail: Q3_DEMO_BUGGY_TAIL,
      conventions: [
        "ThemKienHang: cấp phát nút mới; trùng mã thì chèn sau các nút cùng mã.",
        "LietKeQuaTai: chỉ lấy khối lượng lớn hơn ngưỡng, theo thứ tự danh sách.",
        "XuatKien(n): in và xóa n kiện gửi sớm nhất, theo ngày tăng dần (so năm, tháng, ngày); trùng ngày thì theo thứ tự trong danh sách; n lớn hơn số kiện thì xuất hết; n ≤ 0 thì không làm gì.",
        "Mỗi kiện in một dòng: MaKien|TenKhach|KhoiLuong|dd/mm/yyyy."
      ],
      testCases: [
        // --- 3a: ThemKienHang (1.5đ) ---
        {
          id: "3a-1",
          subPart: "3a",
          name: "3a-1: Chèn vào danh sách rỗng & giá trị trả về",
          isHidden: false,
          input: {
            init: [],
            inserts: [
              { maKien: "KH05", tenKhach: "An", khoiLuong: 4.5, ngay: 10, thang: 5, nam: 2025 }
            ]
          },
          expected: {
            ret: [1],
            list: ["KH05:An"]
          }
        },
        {
          id: "3a-2",
          subPart: "3a",
          name: "3a-2: Chèn đầu, giữa, cuối theo mã kiện tăng dần",
          isHidden: false,
          input: {
            init: [
              { maKien: "KH03", tenKhach: "Binh", khoiLuong: 5, ngay: 1, thang: 6, nam: 2025 },
              { maKien: "KH07", tenKhach: "Cuong", khoiLuong: 8, ngay: 2, thang: 6, nam: 2025 }
            ],
            inserts: [
              { maKien: "KH01", tenKhach: "Dau", khoiLuong: 2, ngay: 3, thang: 6, nam: 2025 },
              { maKien: "KH05", tenKhach: "Giua", khoiLuong: 3, ngay: 4, thang: 6, nam: 2025 },
              { maKien: "KH09", tenKhach: "Cuoi", khoiLuong: 6, ngay: 5, thang: 6, nam: 2025 }
            ]
          },
          expected: {
            ret: [1, 1, 1],
            list: ["KH01:Dau", "KH03:Binh", "KH05:Giua", "KH07:Cuong", "KH09:Cuoi"]
          }
        },
        {
          id: "3a-3",
          subPart: "3a",
          name: "3a-3 (Ẩn): Trùng mã kiện phải chèn SAU các nút cùng mã",
          isHidden: true,
          input: {
            init: [
              { maKien: "KH02", tenKhach: "A1", khoiLuong: 2, ngay: 1, thang: 1, nam: 2025 },
              { maKien: "KH05", tenKhach: "B1", khoiLuong: 3, ngay: 2, thang: 1, nam: 2025 },
              { maKien: "KH05", tenKhach: "B2", khoiLuong: 4, ngay: 3, thang: 1, nam: 2025 },
              { maKien: "KH08", tenKhach: "C1", khoiLuong: 5, ngay: 4, thang: 1, nam: 2025 }
            ],
            inserts: [
              { maKien: "KH05", tenKhach: "B3", khoiLuong: 6, ngay: 5, thang: 1, nam: 2025 },
              { maKien: "KH08", tenKhach: "C2", khoiLuong: 7, ngay: 6, thang: 1, nam: 2025 }
            ]
          },
          expected: {
            ret: [1, 1],
            list: ["KH02:A1", "KH05:B1", "KH05:B2", "KH05:B3", "KH08:C1", "KH08:C2"]
          }
        },
        {
          id: "3a-4",
          subPart: "3a",
          name: "3a-4 (Ẩn): Chèn liên tiếp vào cuối danh sách (kiểm tra pTail)",
          isHidden: true,
          input: {
            init: [],
            inserts: [
              { maKien: "A1", tenKhach: "K1", khoiLuong: 1, ngay: 1, thang: 1, nam: 2025 },
              { maKien: "A2", tenKhach: "K2", khoiLuong: 2, ngay: 2, thang: 1, nam: 2025 },
              { maKien: "A3", tenKhach: "K3", khoiLuong: 3, ngay: 3, thang: 1, nam: 2025 }
            ]
          },
          expected: {
            ret: [1, 1, 1],
            list: ["A1:K1", "A2:K2", "A3:K3"]
          }
        },
        {
          id: "3a-5",
          subPart: "3a",
          name: "3a-5 (Ẩn): Trùng mã ở đầu & chèn nhỏ hơn đầu",
          isHidden: true,
          input: {
            init: [
              { maKien: "K1", tenKhach: "First1", khoiLuong: 1, ngay: 1, thang: 2, nam: 2025 }
            ],
            inserts: [
              { maKien: "K1", tenKhach: "First2", khoiLuong: 2, ngay: 2, thang: 2, nam: 2025 },
              { maKien: "K0", tenKhach: "Zero", khoiLuong: 3, ngay: 3, thang: 2, nam: 2025 }
            ]
          },
          expected: {
            ret: [1, 1],
            list: ["K0:Zero", "K1:First1", "K1:First2"]
          }
        },

        // --- 3b: LietKeQuaTai (1.0đ) ---
        {
          id: "3b-1",
          subPart: "3b",
          name: "3b-1: Danh sách rỗng",
          isHidden: false,
          input: { init: [], nguong: 10 },
          expected: { output: [], list: [] }
        },
        {
          id: "3b-2",
          subPart: "3b",
          name: "3b-2: Lọc > ngưỡng & không in kiện bằng ngưỡng",
          isHidden: false,
          input: {
            init: [
              { maKien: "KH01", tenKhach: "An", khoiLuong: 10, ngay: 5, thang: 3, nam: 2025 },
              { maKien: "KH02", tenKhach: "Binh", khoiLuong: 12.5, ngay: 9, thang: 11, nam: 2025 },
              { maKien: "KH03", tenKhach: "Chi", khoiLuong: 8.2, ngay: 1, thang: 1, nam: 2025 },
              { maKien: "KH04", tenKhach: "Dung", khoiLuong: 15, ngay: 20, thang: 4, nam: 2025 }
            ],
            nguong: 10
          },
          expected: {
            output: [
              "KH02|Binh|12.5|09/11/2025",
              "KH04|Dung|15|20/04/2025"
            ],
            list: ["KH01:An", "KH02:Binh", "KH03:Chi", "KH04:Dung"]
          }
        },
        {
          id: "3b-3",
          subPart: "3b",
          name: "3b-3 (Ẩn): Không có kiện nào quá tải",
          isHidden: true,
          input: {
            init: [
              { maKien: "KH01", tenKhach: "An", khoiLuong: 5, ngay: 1, thang: 1, nam: 2025 },
              { maKien: "KH02", tenKhach: "Binh", khoiLuong: 20, ngay: 2, thang: 1, nam: 2025 }
            ],
            nguong: 20
          },
          expected: {
            output: [],
            list: ["KH01:An", "KH02:Binh"]
          }
        },
        {
          id: "3b-4",
          subPart: "3b",
          name: "3b-4 (Ẩn): Tất cả kiện đều quá tải, giữ đúng thứ tự danh sách",
          isHidden: true,
          input: {
            init: [
              { maKien: "M3", tenKhach: "Hoa", khoiLuong: 7.5, ngay: 7, thang: 8, nam: 2024 },
              { maKien: "M1", tenKhach: "Lan", khoiLuong: 6.1, ngay: 15, thang: 2, nam: 2025 },
              { maKien: "M2", tenKhach: "Mai", khoiLuong: 9, ngay: 3, thang: 12, nam: 2023 }
            ],
            nguong: 6
          },
          expected: {
            output: [
              "M3|Hoa|7.5|07/08/2024",
              "M1|Lan|6.1|15/02/2025",
              "M2|Mai|9|03/12/2023"
            ],
            list: ["M3:Hoa", "M1:Lan", "M2:Mai"]
          }
        },

        // --- 3c: XuatKien(n) (1.5đ) ---
        {
          id: "3c-1",
          subPart: "3c",
          name: "3c-1: Xuất n kiện sớm nhất khác năm/tháng/ngày",
          isHidden: false,
          input: {
            init: [
              { maKien: "K1", tenKhach: "An", khoiLuong: 5, ngay: 10, thang: 5, nam: 2025 },
              { maKien: "K2", tenKhach: "Binh", khoiLuong: 6, ngay: 25, thang: 12, nam: 2024 },
              { maKien: "K3", tenKhach: "Chi", khoiLuong: 7, ngay: 2, thang: 5, nam: 2025 },
              { maKien: "K4", tenKhach: "Dung", khoiLuong: 8, ngay: 1, thang: 1, nam: 2026 }
            ],
            n: 2
          },
          expected: {
            output: [
              "K2|Binh|6|25/12/2024",
              "K3|Chi|7|02/05/2025"
            ],
            list: ["K1:An", "K4:Dung"]
          }
        },
        {
          id: "3c-2",
          subPart: "3c",
          name: "3c-2: Trùng ngày gửi -> theo thứ tự danh sách",
          isHidden: false,
          input: {
            init: [
              { maKien: "K1", tenKhach: "Mot", khoiLuong: 3, ngay: 15, thang: 8, nam: 2025 },
              { maKien: "K2", tenKhach: "Hai", khoiLuong: 4, ngay: 15, thang: 8, nam: 2025 },
              { maKien: "K3", tenKhach: "Ba", khoiLuong: 5, ngay: 15, thang: 8, nam: 2025 }
            ],
            n: 2
          },
          expected: {
            output: [
              "K1|Mot|3|15/08/2025",
              "K2|Hai|4|15/08/2025"
            ],
            list: ["K3:Ba"]
          }
        },
        {
          id: "3c-3",
          subPart: "3c",
          name: "3c-3 (Ẩn): Xóa đầu & xóa cuối (kiểm tra pHead, pTail)",
          isHidden: true,
          input: {
            init: [
              { maKien: "HEAD", tenKhach: "Dau", khoiLuong: 1, ngay: 1, thang: 1, nam: 2023 },
              { maKien: "MID", tenKhach: "Giua", khoiLuong: 2, ngay: 1, thang: 1, nam: 2025 },
              { maKien: "TAIL", tenKhach: "Cuoi", khoiLuong: 3, ngay: 2, thang: 1, nam: 2023 }
            ],
            n: 2
          },
          expected: {
            output: [
              "HEAD|Dau|1|01/01/2023",
              "TAIL|Cuoi|3|02/01/2023"
            ],
            list: ["MID:Giua"]
          }
        },
        {
          id: "3c-4",
          subPart: "3c",
          name: "3c-4 (Ẩn): n = 0 (không làm gì)",
          isHidden: true,
          input: {
            init: [
              { maKien: "K1", tenKhach: "An", khoiLuong: 5, ngay: 1, thang: 2, nam: 2025 }
            ],
            n: 0
          },
          expected: {
            output: [],
            list: ["K1:An"]
          }
        },
        {
          id: "3c-5",
          subPart: "3c",
          name: "3c-5 (Ẩn): n âm (không làm gì)",
          isHidden: true,
          input: {
            init: [
              { maKien: "K1", tenKhach: "An", khoiLuong: 5, ngay: 1, thang: 2, nam: 2025 }
            ],
            n: -3
          },
          expected: {
            output: [],
            list: ["K1:An"]
          }
        },
        {
          id: "3c-6",
          subPart: "3c",
          name: "3c-6 (Ẩn): n lớn hơn số kiện (xuất hết, pHead = pTail = nullptr)",
          isHidden: true,
          input: {
            init: [
              { maKien: "K1", tenKhach: "An", khoiLuong: 4, ngay: 10, thang: 3, nam: 2025 },
              { maKien: "K2", tenKhach: "Binh", khoiLuong: 5, ngay: 2, thang: 3, nam: 2025 }
            ],
            n: 10
          },
          expected: {
            output: [
              "K2|Binh|5|02/03/2025",
              "K1|An|4|10/03/2025"
            ],
            list: []
          }
        }
      ]
    }
  });
})();
