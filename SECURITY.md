# Bảo vệ file PHP và các điểm truy cập nhạy cảm

Máy chủ: nginx (FlashPanel), site đứng sau Cloudflare. **nginx không đọc
`.htaccess`**, nên các file `.htaccess` trong repo chỉ có tác dụng ở bản chạy
local (Apache). Cấu hình nginx của site thuộc quyền root: thay đổi ở tầng máy
chủ phải làm qua FlashPanel hoặc nhờ nhà cung cấp.

## Đã có

- `wp-config.php` (trong web root) có quyền 640 và bị nginx chặn (403);
  trong đó đã có `DISALLOW_FILE_EDIT`, nên không sửa được file theme/plugin
  từ trang quản trị.
- nginx chặn file ẩn (`.git`, `.env`, `.vite/…`) và gửi sẵn
  `X-Content-Type-Options`, `X-Frame-Options`.
- **Không PHP nào chạy được trong `wp-content/uploads`:**
  - file `wp-content/uploads/.user.ini` (quyền 444) đặt
    `auto_prepend_file = /home/lasanmarinecom/php-deny.php`;
  - script này trả 403 trước khi bất kỳ file PHP nào trong uploads kịp chạy;
  - PHP-FPM đọc lại `.user.ini` sau tối đa 5 phút.
  Đã thử ngày 09/12/2026: một file test in ra "RUN" trước khi bật, sau khi
  bật nhận 403.
- Đã xóa `readme.html`, `license.txt`, `wp-config-sample.php`.
  **Mỗi lần cập nhật WordPress sẽ chép lại ba file này**, nên cần xóa lại.
- Mọi file PHP của theme và plugin tự viết đều mở đầu bằng
  `if ( ! defined( 'ABSPATH' ) ) exit;`: gọi thẳng chỉ ra trang trắng.
- Theme (`inc/security.php`):
  - REST API không liệt kê tài khoản cho khách chưa đăng nhập;
  - XML-RPC tắt hẳn (403);
  - không in phiên bản WordPress;
  - đăng nhập sai 2 lần thì địa chỉ IP đó bị chặn đăng nhập 1 giờ, và thông báo lỗi
    không cho biết tên đăng nhập có tồn tại hay không (nginx lấy IP thật của
    khách qua header của Cloudflare);
  - gửi `Referrer-Policy` và `Permissions-Policy`.
- `tools/` không được đưa lên web root; trên máy chủ nằm ở `~/lasan-tools`.

## Gỡ chặn đăng nhập

Bị chặn nhầm (ví dụ cả văn phòng dùng chung một IP), có hai cách:
- chờ hết 1 giờ;
- hoặc chạy lệnh sau qua SSH để xóa mọi lượt chặn:

```sh
cd ~/lasanmarine.com && php -r '$_SERVER["HTTP_HOST"]="lasanmarine.com";require "wp-load.php";global $wpdb;$wpdb->query("DELETE FROM $wpdb->options WHERE option_name LIKE \"%_transient%lm_login_%\"");echo "ok\n";'
```

## 1. Cloudflare: chặn gọi thẳng file PHP (anh/chị tự thêm)

Security → WAF → Custom rules → Create rule. Đặt tên **Chặn gọi thẳng PHP**,
chọn **Edit expression**, dán biểu thức dưới đây, rồi chọn Action **Block**:

```
(ends_with(http.request.uri.path, ".php")
  and not starts_with(http.request.uri.path, "/wp-admin/")
  and not http.request.uri.path in {
    "/index.php" "/wp-login.php" "/wp-cron.php" "/wp-comments-post.php"
    "/wp-includes/js/tinymce/wp-tinymce.php" "/adminer.php"
  })
or (starts_with(http.request.uri.path, "/wp-content/uploads/") and http.request.uri.path contains ".php")
or http.request.uri.path in {"/xmlrpc.php" "/readme.html" "/license.txt" "/wp-config.php"}
```

Rule thứ hai, đặt tên **Adminer chỉ cho IP công ty**, Action **Block**. Thay
`1.2.3.4` bằng IP văn phòng (xem tại https://ifconfig.me):

```
http.request.uri.path eq "/adminer.php" and not ip.src in {1.2.3.4}
```

Lưu ý: Cloudflare chỉ chặn được những yêu cầu đi qua Cloudflare. Ai biết IP
gốc của máy chủ vẫn gọi thẳng được, vì vậy bước 2 vẫn cần.

## 2. nginx (nhờ nhà cung cấp, hoặc mục cấu hình nginx tùy chỉnh trong FlashPanel)

Thêm vào khối `server` của lasanmarine.com, **trước** `location ~ \.php$`:

```nginx
# Không bao giờ chạy PHP trong thư mục tải lên (đã chặn bằng .user.ini; đây là lớp thứ hai).
location ~* ^/wp-content/uploads/.*\.(php|phtml|phar)$ { deny all; }
# PHP của theme/plugin/lõi không được gọi thẳng. Trình soạn thảo cổ điển cần
# wp-tinymce.php: khớp chính xác (=) luôn được ưu tiên hơn khớp regex.
location = /wp-includes/js/tinymce/wp-tinymce.php {
    include fastcgi_params;
    fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name;
    fastcgi_pass unix:/var/run/php/php8.3-fpm-lasanmarinecom.sock;
}
location ~* ^/wp-includes/.*\.php$ { deny all; }
location ~* ^/wp-content/(themes|plugins)/.*\.php$ { deny all; }
location = /xmlrpc.php { deny all; }
location ~* ^/(readme\.html|license\.txt)$ { deny all; }
# Chỉ nhận yêu cầu đi qua Cloudflare (danh sách IP: https://www.cloudflare.com/ips/).
```

## 3. Việc nên làm định kỳ

- Đổi mật khẩu SSH, cơ sở dữ liệu và tài khoản admin sau mỗi lần chia sẻ.
- Mua bản quyền ACF Pro và cài lại từ bản gốc (bản đang dùng là bản bẻ khoá).
- Cập nhật WordPress và plugin; xóa plugin không dùng.
