# Bảo vệ file PHP và các điểm truy cập nhạy cảm

Máy chủ: nginx (FlashPanel), site đứng sau Cloudflare. **nginx không đọc
`.htaccess`**, nên các file `.htaccess` trong repo chỉ có tác dụng ở bản chạy
local (Apache). Cấu hình nginx của site thuộc quyền root: thay đổi ở tầng máy
chủ phải làm qua FlashPanel hoặc nhờ nhà cung cấp.

## Đã có

- `wp-config.php` nằm ngoài thư mục web (`/home/lasanmarinecom/wp-config.php`).
- nginx chặn file ẩn (`.git`, `.env`, `.vite/…`).
- Mọi file PHP của theme và plugin tự viết đều mở đầu bằng
  `if ( ! defined( 'ABSPATH' ) ) exit;`: gọi thẳng chỉ ra trang trắng.
- Theme (`inc/security.php`):
  - REST API không liệt kê tài khoản cho khách chưa đăng nhập;
  - XML-RPC tắt hẳn (403);
  - không in phiên bản WordPress.
- `tools/` không được đưa lên web root; trên máy chủ nằm ở `~/lasan-tools`.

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
# Không bao giờ chạy PHP trong thư mục tải lên.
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

## 3. Trong WordPress (cần sửa `wp-config.php` trên máy chủ)

```php
define( 'DISALLOW_FILE_EDIT', true ); // tắt sửa file theme/plugin trong admin
```

## 4. Việc nên làm định kỳ

- Đổi mật khẩu SSH, cơ sở dữ liệu và tài khoản admin sau mỗi lần chia sẻ.
- Mua bản quyền ACF Pro và cài lại từ bản gốc (bản đang dùng là bản bẻ khoá).
- Cập nhật WordPress và plugin; xóa plugin không dùng.
