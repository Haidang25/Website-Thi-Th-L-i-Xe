# Thi thử lý thuyết lái xe hạng B (dành cho CAND)

Website tĩnh viết bằng HTML, CSS và JavaScript thuần, không cần cài đặt hay biên dịch. Không phải trang chính thức của Bộ Công an.

Chạy thử trên máy: mở terminal trong thư mục này, chạy `python -m http.server 8000`, rồi vào http://localhost:8000.
Đưa lên mạng: tải cả thư mục lên bất kỳ dịch vụ web tĩnh nào (GitHub Pages, Netlify, Cloudflare Pages...).

- `data/cau-hoi-500.json`: 500 câu và đáp án lấy từ 4 file PowerPoint. `id` = 1000 + số câu. `answer` là vị trí đáp án, tính từ 0. `full` là câu có đề bài nằm trong hình.
- `data/ghi-chu-500.json`: ghi chú theo số câu. `loai`: `sai` (đáp án có vẻ sai), `luat` (luật đã đổi), `xem` (cần xem lại), `doi` (chi tiết đã đổi), `ten` (chỉ cũ tên luật). Ghi chú không ảnh hưởng đến cách chấm.
- `data/diem-liet-500.json`: số các câu điểm liệt (khóa của `cau`). Chọn bằng cách đối chiếu với bộ 600 câu, chưa phải danh sách chính thức. Có danh sách chính thức thì chỉ sửa file này.
- `data/quy-che.json`: số câu, thời gian, điểm đạt, tỷ lệ chủ đề, số câu điểm liệt mỗi đề (`liet`). Khi quy định đổi, chỉ sửa file này.
- `images/500/`: hình của các câu.
- `index.html`, `style.css`, `app.js`: giao diện và chấm điểm.
- `images/thumbnail.png`: ảnh hiện khi chia sẻ link. Đổi tên miền thì sửa các địa chỉ `og:` trong `index.html`.
