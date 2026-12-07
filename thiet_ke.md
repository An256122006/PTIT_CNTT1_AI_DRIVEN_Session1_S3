# Thiết kế script kiểm tra trước khi giao việc (`truoc_khi_giao.js`)

## 1. Cách dùng

```text
node truoc_khi_giao.js [thư mục]
```

- Nếu bỏ trống `[thư mục]`, script dùng thư mục hiện tại (`process.cwd()`).
- Mã thoát `0`: repo đủ điều kiện để giao việc cho agent.
- Mã thoát `1`: repo chưa đạt ít nhất một điều kiện (hoặc thư mục không hợp lệ).

## 2. Các điều kiện kiểm tra và lý do

| # | Điều kiện | Cách kiểm | Lý do | Chặn hay nhắc? |
|---|---|---|---|---|
| 1 | Thư mục tồn tại và là gốc một repo git | `fs.statSync` + `git rev-parse --is-inside-work-tree` và đối chiếu `git rev-parse --show-toplevel` | Nếu chưa có git thì không có lịch sử để theo dõi diff hay quay lui (`git restore`) khi agent sửa hỏng | Chặn (exit `1`) |
| 2 | Có ít nhất 1 commit (`HEAD` tồn tại) | `git rev-parse --verify HEAD` | Không có commit gốc thì chưa có mốc an toàn để `git restore` hoặc `git diff` | Chặn (exit `1`) |
| 3 | Working tree sạch | `git status --short` trả rỗng | Nếu còn code đang sửa dở chưa commit, `git restore` khi quay lui có thể làm mất luôn phần người dùng vừa viết (như bài C4) | Chặn (exit `1`) |
| 4 | Có ít nhất 1 test và không test nào lỗi | Chạy `npm test`, đọc số `tests`, `pass`, `fail` từ đầu ra TAP (`#`) hoặc spec (`ℹ`) và kiểm tra mã thoát | Đảm bảo bộ test vốn đang xanh trước khi giao việc; tránh trường hợp không có test nào chạy hoặc test đã lỗi sẵn từ trước | Chặn (exit `1`) |
| 5 | Có tệp/thư mục bị `.gitignore` bỏ qua | `git status --short --ignored` tìm các dòng bắt đầu bằng `!! ` | Dữ liệu ngoài git (như `data/`, `logs/`) không được git cứu nếu mất/hỏng, cần nhắc người dùng sao lưu hoặc chọn chế độ duyệt thận trọng | Nhắc tên, không chặn |
| 6 | Không làm thay đổi repo | Chỉ dùng các lệnh đọc (`rev-parse`, `status`, `npm test`) | Bản thân bước kiểm tra phải an toàn, không tạo tệp tạm hay sửa trạng thái git | Bắt buộc |

## 3. Các tình huống đã tự thử và kết quả thực tế

| # | Tình huống thử | Mã thoát | Kết quả đầu ra |
|---|---|---|---|
| 1 | Thư mục không phải repo git | `1` | `CHƯA ĐƯỢC GIAO VIỆC: - Thư mục không phải là một repo git.` |
| 2 | Repo mới `git init`, chưa có commit nào | `1` | `CHƯA ĐƯỢC GIAO VIỆC:` báo chưa có commit, working tree chưa sạch, `npm test` không chạy được ít nhất 1 test |
| 3 | Repo có thay đổi chưa commit (`P2/P2/todo-p2`) | `1` | Nhắc (không chặn) `data/, logs/` bị bỏ qua; chặn với lý do `Working tree chưa sạch (git status --short còn thay đổi chưa commit).` |
| 4 | Repo sạch nhưng `npm test` chạy 0 test | `1` | `CHƯA ĐƯỢC GIAO VIỆC: - npm test không chạy được ít nhất 1 test.` |
| 5 | Repo sạch nhưng có 1 test lỗi (`3/4 pass`) | `1` | `CHƯA ĐƯỢC GIAO VIỆC: - npm test có 1 test lỗi (tests: 4, pass: 3, fail: 1).` |
| 6 | Repo sạch, 4/4 test qua, có `data/` và `logs/` trong `.gitignore` (chạy không đối số trong `cwd`) | `0` | `Nhắc nhở (không chặn): có mục bị .gitignore bỏ qua (nằm ngoài git): data/, logs/` và `ĐƯỢC GIAO VIỆC (tests: 4, pass: 4, fail: 0).` |
| 7 | Repo sạch hoàn toàn, 4/4 test qua (`C4/C4/todo-c4`) | `0` | `ĐƯỢC GIAO VIỆC (tests: 4, pass: 4, fail: 0).` |
