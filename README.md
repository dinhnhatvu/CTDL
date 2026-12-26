# Web Làm & Chấm bài Cấu trúc dữ liệu (COMP1016 — GitHub Pages)

Ứng dụng web tĩnh (HTML/CSS/JS thuần, không cần Backend hay Database) dùng để làm bài và chấm tự động môn Cấu trúc dữ liệu.

## 1. Bật / tắt nút "⚡ Test nhanh (Điền mẫu)..."
Mở file `data/config.js`:
```js
window.CTDL.SETTINGS = {
  enableQuickTest: false // false = ẩn/khóa, true = hiện lại để bạn tự test
};
```

## 2. Khóa / mở từng đề thi
Mở file đề tương ứng (ví dụ `data/de01.js`) và đổi thuộc tính `status`:
- `status: "open"` → mở đề cho sinh viên làm bài.
- `status: "closed"` → khóa đề trên trang chủ.

## 3. Thêm đề thi mới
Không cần sửa `q1-sort.js`, `q2-avl.js`, `q3-code.js` hay `grader.js`:
1. Nhân bản `data/de01.js` thành `data/de02.js`.
2. Đổi `id`, `code`, `title`, dãy số & đáp án Câu 1, `insertSeq`/`deleteSeq` Câu 2 (cây AVL tự sinh đáp án), và test Câu 3.
3. Mở `index.html` và thêm dòng `<script src="data/de02.js"></script>` ngay bên dưới `data/de01.js`.

## 4. Đưa lên GitHub Pages
1. Tạo repository mới trên GitHub và đẩy toàn bộ file bên trong thư mục này lên nhánh `main`.
2. Vào **Settings → Pages → Build and deployment**, chọn Branch `main` và thư mục `/ (root)` rồi bấm **Save**.
