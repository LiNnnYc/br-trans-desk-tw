---
slug: dcv-http-file
title: "網域控管權驗證教學（2）：HTTP 檔案驗證，在 IIS、Apache、Nginx 置放 /.well-known/pki-validation 驗證檔案"
description: "HTTP 檔案驗證的操作教學：如何建立驗證檔案、驗證檔案的正確置放網址，以及在 Microsoft IIS、Apache、Nginx 建立 /.well-known/pki-validation 目錄的步驟；另說明重新導向、CDN、WAF 的注意事項，以及用手機行動網路自我檢測的方法。"
keywords: ["HTTP 檔案驗證", "pki-validation", "IIS", "Apache", "Nginx"]
published: 2026-12-13
series: "網域控管權驗證教學"
series_order: 2
---

<aside class="column-callout">
<p class="column-callout-title">閱讀須知</p>
<p>本篇是「網域控管權驗證教學」系列的第 2 篇。還不確定該用 HTTP 檔案驗證還是 DNS TXT 驗證，請先看<a href="/tech-column-blog/domain-control-validation/">第 1 篇</a>。萬用網域憑證（<code>*.example.com</code>）不能使用 HTTP 檔案驗證，請改看<a href="/tech-column-blog/dcv-dns-txt/">第 3 篇</a>。</p>
</aside>

HTTP 檔案驗證的原理很簡單：把 CA 提供的驗證值存成一個文字檔，置放到網站上 CA 指定的路徑位置，讓 CA 的爬網程式能經由網路存取檔案內容。困難的地方在於每個網站的架設環境都不太一樣，檔案即使放在對的位置，還是有可能會被防火牆、重新導向或網站程式擋下來。

開始之前，請先確認您擁有網站伺服器的檔案存取權限：網站可能架在公司機房的實體主機，也有可能在雲端虛擬主機（例如 AWS EC2、Azure VM）或虛擬主機商的後台。不知道網站放在哪裡、也沒有權限的話，請把 CA 的驗證通知信轉交給網站維護廠商處理。

## 一、準備驗證檔

*註：有些 CA 會直接提供驗證檔，讓申請者上傳到網站指定路徑即可，不需要使用記事本複製貼上驗證值。若您申請的 CA 屬於這種方式，請跳過這個步驟。*

1. 開啟記事本（或任何純文字編輯器），從 CA 的驗證通知信**複製**驗證值，完整貼上。不要自己打字：驗證值裡的英文小寫 l、大寫 I、數字 1，以及英文 O 和數字 0 很容易看錯。
2. 依 CA 指定的**檔名**存檔。檔名各家 CA 不同，請以通知信為準。如果 CA 指定的檔名沒有副檔名，存檔類型要選「所有檔案」，否則記事本會自動補上 `.txt`。
3. 確認檔案名稱正確。Windows 檔案總管預設會隱藏副檔名，如果在檔案總管重新命名時輸入 `xxx.txt`，實際檔名會變成 `xxx.txt.txt`，CA 的爬網程式就會找不到檔案。請在 Windows 檔案總管的「檢視」選單勾選「副檔名」（Windows 11 的步驟為「檢視 → 顯示 → 副檔名」），再檢查驗證檔的檔名一次。

驗證檔案的內容只要有驗證值就好，不需要加任何 HTML 標籤。

## 二、驗證檔要放在哪裡？

依《TLS Baseline Requirements》[第 3.2.2.4.18 節](/server-cert-br/3-2-2-4-18/)，驗證檔必須置放在申請憑證的網域名稱底下的 `/.well-known/pki-validation/` 目錄／資料夾，CA 爬網程式會使用下列網址存取檔案內容：

```text
http://申請的FQDN/.well-known/pki-validation/驗證檔的檔名
https://申請的FQDN/.well-known/pki-validation/驗證檔的檔名
```

這裡「申請的FQDN」，是申請單上的網域名稱（例如 `www.example.com`）。換句話說，要在網站的**根目錄**（Document Root，網址「`/`」所對應到的資料夾）底下，建立 `.well-known` 資料夾，裡面再建立 `pki-validation` 資料夾，最後把驗證檔案放進去。

![HTTP 檔案驗證的正確網址與常見錯誤。正確：https://申請的FQDN/.well-known/pki-validation/驗證檔的檔名。錯誤一：驗證檔的路徑多了一層目錄（/portal），.well-known 必須緊接在網域名稱根目錄 / 後面；錯誤二：使用 8443 等自訂連接埠；錯誤三：申請 example.com，卻放在 www.example.com；錯誤四：檔名多了一個 .txt](../../assets/tech-column/dcv-http-file/http-file-path.svg)

<small>圖：HTTP 檔案驗證的正確網址與常見錯誤</small>

特別注意：

- **多網域憑證的每個網域名稱都要能存取驗證檔。** HTTP 檔案驗證規定不能往上層網域找驗證檔，申請 `example.com` 和 `www.example.com` 兩個網域名稱，兩個網址都要能讀到驗證檔。
- **只能使用 80 或 443 連接埠。** 網站設在 `:8443` 這類自訂連接埠，CA 的爬網程式不會去讀。
- **CA 必須收到 HTTP 2xx 的成功回應。** 回應 404、403，或者被導向登入頁，都會失敗。

## 三、Microsoft IIS（Windows Server）

### 步驟 1：開啟網站根目錄

開啟「IIS 管理員」，在左側「連線」窗格展開「站台」，在要申請憑證的站台上按滑鼠右鍵，點選「瀏覽」，就會用檔案總管開啟這個站台的網站根目錄（預設站台路徑是 `C:\inetpub\wwwroot`）。

![IIS 管理員示意圖：在左側「站台」底下的 Default Web Site 上按滑鼠右鍵，在選單中點「瀏覽」，開啟網站根目錄](../../assets/tech-column/dcv-http-file/iis-explore-site.svg)

<small>圖：在 IIS 管理員的站台上按右鍵，點「瀏覽」開啟網站根目錄</small>

伺服器上有好幾個站台時，請先確認是哪一個站台的「繫結」包含申請的網域名稱，不要放錯站台。

### 步驟 2：建立資料夾

在網站根目錄新增 `.well-known` 資料夾，再於 `.well-known` 資料夾裡新增 `pki-validation` 資料夾。

如果檔案總管不能讓您建立以 `.`（句點）開頭的資料夾，可以改用命令提示字元：

1. 在開始功能表搜尋「命令提示字元」，按右鍵點選「以系統管理員身分執行」。
2. 輸入下列指令（預設為 `C:\inetpub\wwwroot`，請依自身情況換成實際網站的根目錄）：

```bat
cd /d C:\inetpub\wwwroot
mkdir .well-known\pki-validation
```

![命令提示字元示意圖：輸入 cd /d C:\inetpub\wwwroot 切換到網站根目錄，再輸入 mkdir .well-known\pki-validation 一次建立兩層資料夾；右側是完成後的資料夾結構，wwwroot 底下有 .well-known，裡面是 pki-validation，驗證檔置放在 pki-validation 裡](../../assets/tech-column/dcv-http-file/iis-cmd-mkdir.svg)

<small>圖：使用命令提示字元一次建立兩層資料夾</small>

### 步驟 3：置放驗證檔

把準備好的驗證檔案複製到 `pki-validation` 資料夾下。完整路徑是：

```text
網站根目錄\.well-known\pki-validation\驗證檔的檔名
```

IIS 新增靜態檔案不需要重新啟動站台，置放好檔案後就可以直接進行第七節的自我檢測。

<aside class="column-callout">
<p class="column-callout-title">若驗證檔案沒有副檔名時</p>
<p>IIS 只會顯示列在 MIME 類型中的檔案格式，沒有副檔名的檔案會回應 404 錯誤。多數 CA 指定的驗證檔為 <code>.txt</code> 格式，所以不受影響；如果 CA 指定的驗證檔沒有副檔名，需要在 <code>pki-validation</code> 資料夾的「MIME 類型」功能新增副檔名 <code>.</code>（句點）對應 <code>text/plain</code>。</p>
</aside>

## 四、Apache（Linux）

### 步驟 1：找到網站根目錄

Apache 的設定檔位置依作業系統而不同，常見的有：

```text
/etc/httpd/conf/httpd.conf          （RHEL、Rocky Linux、AlmaLinux 等）
/etc/httpd/conf.d/*.conf
/etc/apache2/sites-enabled/*.conf   （Debian、Ubuntu）
```

Windows 上的 XAMPP 則通常在 `xampp\apache\conf\extra\httpd-vhosts.conf`。

在設定檔中找到申請憑證的網站所對應的 `<VirtualHost>` 區塊，確認 `ServerName` 或 `ServerAlias` 是申請的網域名稱，`DocumentRoot` 後面的路徑就是網站根目錄：

```apache
<VirtualHost *:80>
    ServerName example.com
    ServerAlias www.example.com
    DocumentRoot /var/www/example.com
</VirtualHost>
```

網站同時有 80 與 443 兩個 `<VirtualHost>` 時，請確認兩邊的 `DocumentRoot` 是同一個資料夾，或兩邊都放驗證檔。

### 步驟 2：建立資料夾並置放驗證檔

```bash
# /var/www/example.com 請換成實際的網站根目錄
# 驗證檔案請換成 CA 指定的驗證檔檔名；驗證檔案假設已在使用者家目錄
cd /var/www/example.com
sudo mkdir -p .well-known/pki-validation
sudo cp ~/驗證檔案 .well-known/pki-validation/
```

### 步驟 3：確認 Apache 能存取驗證檔

Apache 要有權限存取這些資料夾與檔案：

```bash
# 以下指令為變更資料夾與驗證檔案的存取權限
sudo chmod 755 .well-known .well-known/pki-validation
sudo chmod 644 .well-known/pki-validation/驗證檔案
```

如果只是新增檔案，不需要重新啟動 Apache。如果您有修改設定檔，請先用 `sudo apachectl configtest` 檢查語法，再執行 `sudo systemctl reload apache2` 重新載入設定（RHEL 系列為 `sudo systemctl reload httpd`）。

## 五、Nginx（Linux）

### 步驟 1：找到網站根目錄

Nginx 的主設定檔通常是 `/etc/nginx/nginx.conf`，個別網站的設定則常放在 `/etc/nginx/conf.d/` 或 `/etc/nginx/sites-enabled/`。找到 `server_name` 後面有包含申請網域名稱的 `server` 區塊，`root` 後面的路徑就是網站根目錄：

```nginx
server {
    listen 80;
    server_name example.com www.example.com;
    root /var/www/example.com;
}
```

### 步驟 2：建立資料夾並置放驗證檔

步驟與 Apache 相同：

```bash
# /var/www/example.com 請換成實際的網站根目錄
# 驗證檔案請換成 CA 指定的驗證檔檔名；驗證檔案假設已在使用者家目錄
cd /var/www/example.com
sudo mkdir -p .well-known/pki-validation
sudo cp ~/驗證檔案 .well-known/pki-validation/

# 變更資料夾與驗證檔案的存取權限
sudo chmod 755 .well-known .well-known/pki-validation
sudo chmod 644 .well-known/pki-validation/驗證檔名
```

### 步驟 3：確認 Nginx 沒有封鎖 .well-known

許多 Nginx 範本會使用下面這條規則，封鎖所有以 `.` 開頭的隱藏檔案與目錄（例如 `.git`、`.env`），驗證檔使用的 `.well-known` 資料夾也會一起被擋下，回應 403 錯誤：

```nginx
location ~ /\. {
    deny all;
}
```

請在同一個 `server` 區塊加上 `.well-known` 的例外規則：

```nginx
server {
    listen 80;
    server_name example.com www.example.com;
    root /var/www/example.com;

    # 新增：.well-known 的例外規則
    location ^~ /.well-known/ {
        allow all;
    }

    # 原本就有的封鎖規則，不用刪除
    location ~ /\. {
        deny all;
    }
}
```

`^~` 的意思是：網址開頭符合 `/.well-known/` 時，Nginx 就直接採用這個區塊，**不要再比對**其他以 `~` 開頭的規則（正規表示式規則）。所以這條例外規則放在封鎖規則的前面或後面都有效。

改完設定後，先檢查語法，再重新載入設定：

```bash
sudo nginx -t
sudo systemctl reload nginx
```

## 六、重新導向、CDN 與 WAF 的注意事項

即使驗證檔案放對了位置，還是有可能因為網站的其他設定而失敗：

- **重新導向**：很多網站會把 `http://` 自動導向 `https://`。依[第 3.2.2.4.18 節](/server-cert-br/3-2-2-4-18/)，CA 可以跟隨重新導向，但重新導向必須是 HTTP 301、302、307 或 308 狀態碼，而且導向的網址也要是 http 或 https、使用 80 或 443 連接埠；用 JavaScript 或 `<meta>` 標籤做的跳轉不算數。CA 的爬網程式也不一定支援重新導向，最保險的做法是讓驗證檔的網址直接回應 200 狀態碼。
- **網站程式攔截所有網址**：有些網站程式（例如單頁式應用程式 SPA，或自訂了全站錯誤頁）不論網址是什麼，找不到檔案時不回應 404 錯誤，而是直接顯示首頁或錯誤頁，狀態碼還是 200。這時 CA 爬網程式讀到的是 HTML 而不是驗證值，一樣會失敗。請替 `/.well-known/pki-validation/` 設定例外，讓網站伺服器可直接顯示驗證檔案。
- **CDN 快取**：網站前面有 CDN 時，如果在放驗證檔之前就有人讀過這個網址，CDN 可能快取了 404 的結果。放好檔案後，請清除 CDN 中這個路徑的快取。
- **WAF 與地區封鎖**：CA 會從世界各地的遠端網路視角存取驗證檔（[多視角簽發佐證](/tech-column-blog/domain-control-validation/#四驗證期間要開放國外-ip-連線)），WAF 或防火牆只允許台灣 IP 時，驗證就會失敗。驗證期間請至少對 `/.well-known/pki-validation/` 開放國外 IP 連線。

## 七、自我檢測

設定完成後，請從**公司外部**檢查驗證檔案能不能顯示。公司內部網路可能有不同的 DNS 解析或防火牆規則，在公司裡看得到，不代表 CA 爬網程式也看得到。最簡單的方法是用手機的行動網路測試：

![用手機自我檢測 HTTP 驗證檔的三個步驟：一、關掉 Wi-Fi，只用行動網路；二、在手機瀏覽器輸入 https://申請的FQDN/.well-known/pki-validation/驗證檔的檔名；三、畫面只顯示驗證值這一行純文字就代表成功，出現 404、403、登入頁面、網站首頁或連不上，就是設定有問題](../../assets/tech-column/dcv-http-file/http-self-check.svg)

<small>圖：用手機行動網路檢查驗證檔</small>

如果熟悉指令列，也可以在公司外部的電腦用 `curl` 檢查，`-i` 會一併顯示 HTTP 狀態碼：

```bash
curl -i http://www.example.com/.well-known/pki-validation/驗證檔的檔名
```

看到 `HTTP/1.1 200 OK`（或 `HTTP/2 200`），而且內容為驗證值，代表設定成功。如果回應的是 301 或 302 等重新導向狀態碼，請確認導向的目標網址也能讀到同一個檔案。若把參數 `-i` 改成 `-iL`，curl 會自動顯示重新導向後的內容。

自我檢測成功，就可以通知 CA 進行驗證（有些 CA 會定期檢查）。如果 CA 還是回報驗證失敗，請參考[第 4 篇](/tech-column-blog/dcv-troubleshooting/)的常見原因。憑證核發後，驗證檔就可以刪除。

## 重點整理

- 驗證檔放在網站根目錄 `.well-known/pki-validation/` 底下，驗證檔案的檔名與內容以 CA 通知信為準，內容儘量使用複製貼上以避免打字錯誤。
- 小心 Windows 隱藏副檔名造成的 `.txt.txt`。
- 多網域憑證的每個網域名稱都要能讀到驗證檔；只能走 80 或 443 連接埠。
- Nginx 常見的「封鎖隱藏目錄」規則會擋下 `.well-known`，請加上 `location ^~ /.well-known/` 例外。
- 用手機行動網路或公司外部的電腦自我檢測，畫面只有顯示驗證值的一行字才算成功。

## 參考資料

- [CA/Browser Forum《TLS Baseline Requirements》第 1.6.1 節（本站翻譯）](/server-cert-br/1-6-1/)
- [CA/Browser Forum《TLS Baseline Requirements》第 3.2.2.4 節（本站翻譯）](/server-cert-br/3-2-2-4/)
- [CA/Browser Forum《TLS Baseline Requirements》第 3.2.2.4.18 節（本站翻譯）](/server-cert-br/3-2-2-4-18/)
- [nginx documentation：location directive](https://nginx.org/en/docs/http/ngx_http_core_module.html#location)
- [Apache HTTP Server documentation：DocumentRoot directive](https://httpd.apache.org/docs/2.4/mod/core.html#documentroot)
