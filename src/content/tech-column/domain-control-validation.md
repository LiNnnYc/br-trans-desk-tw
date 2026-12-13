---
slug: domain-control-validation
title: "網域控管權驗證教學（1）：什麼是網域控管權驗證？HTTP 檔案驗證和 DNS TXT 驗證如何選擇"
description: "申請 SSL/TLS 憑證前，CA 一定會要求完成網域控管權驗證（DCV）。本文說明為什麼要做驗證、HTTP 檔案驗證與 DNS TXT 驗證的差別和適用情境、email 驗證為什麼正在退場，以及多視角簽發佐證（MPIC）為什麼要求驗證期間開放國外 IP 連線。"
keywords: ["網域控管權驗證", "DCV", "HTTP 檔案驗證", "DNS TXT 驗證", "MPIC"]
published: 2026-12-13
series: "網域控管權驗證教學"
series_order: 1
---

<aside class="column-callout">
<p class="column-callout-title">閱讀須知</p>
<p>「網域控管權驗證教學」系列共四篇：本篇解說觀念與方法怎麼選，第 2 篇與第 3 篇分別是 HTTP 檔案驗證與 DNS TXT 驗證的操作教學，第 4 篇整理驗證失敗的常見原因。本系列寫給實際操作的資訊人員、網站維護廠商與承辦人，適用人工填寫申請單購買憑證的情況；如果您的網站已經使用 ACME 自動更新憑證，網域控管權驗證通常由 ACME 用戶端程式自動完成。</p>
</aside>

送出憑證申請單之後，CA 寄來一封信，寫了一堆您看不懂的話，內容好像要您「在網站放一個檔案」或「在 DNS 新增一筆 TXT 紀錄」，否則不會核發憑證。這就是**網域控管權驗證**（Domain Control Validation，DCV），也是整個憑證申請流程中最常卡關的一步。

## 一、為什麼申請憑證要驗證網域控管權？

SSL/TLS 憑證是用來向瀏覽器證明「這個網站真的是 `www.example.com`」。如果 CA 不確認申請者能實質控管這個網域，則任何人都可以冒用別人的網域申請憑證，進而：

- 架設以假亂真的冒名網站，而瀏覽器網址列照樣顯示安全連線；
- 發動中間人攻擊（Man-in-the-Middle Attack），攔截使用者與網站之間的加密連線；
- 竊取使用者的帳號密碼或個人資料。

所以，CA/Browser Forum《TLS Baseline Requirements》[第 3.2.2.4 節](/server-cert-br/3-2-2-4/)規定，CA 簽發憑證前，必須要用該節列出的方法，逐一確認申請者對憑證上的**每一個網域名稱**都有控管權。不論是 DV、OV 還是 EV 憑證，都要通過這一關，全世界 CA 都一樣。

## 二、網域控管權驗證在憑證申請流程的哪一步？

一般的憑證購買流程是：產製 CSR → 在 CA 網站填寫申請單 → **網域控管權驗證** → 組織身分查驗（只有 OV／EV 憑證才有）→ 核發憑證。完整流程可以參考〈[憑證到期通知信寄來了怎麼辦，非技術人員也能購買憑證的詳細教學](/tech-column-blog/how-to-renew-cert-contract/)〉。有些 CA 會讓網域控管權驗證和組織身分查驗同時進行，兩者都完成後才核發憑證。

送出申請單後，CA 通常會寄出一封網域控管權驗證通知信（也可能是在 CA 網站的申請單頁面顯示），內容大致包括：

- **申請的網域名稱**：也就是要驗證的對象，例如 `www.example.com`。多網域憑證會列出好幾個。
- **驗證值**：一串 CA 產生的亂數字串（《TLS Baseline Requirements》稱為「隨機值」，Random Value）。每一張申請單都不一樣，不能拿上一次申請的驗證值來用。
- **驗證方法與設定方式**：例如驗證檔要用什麼檔名、放在哪個路徑，或 TXT 紀錄要設在哪個網域名稱底下。

驗證值都有使用期限。以 HTTP 檔案驗證為例，依[第 3.2.2.4.18 節](/server-cert-br/3-2-2-4-18/)，驗證值自產生起**最長只能用 30 天**；DNS TXT 驗證的期限規定略有不同（[第 3.2.2.4.7 節](/server-cert-br/3-2-2-4-7/)），實際期限請以 CA 通知信為準。拖太久沒設定，驗證值過期，就要請 CA 重新產生一組。

## 三、HTTP 檔案驗證和 DNS TXT 驗證

各家 CA 最常提供的是以下兩種方法，**只要完成其中一種即可**：

![網域控管權驗證的兩種常見方法：CA 在通知信中提供驗證值；方法一 HTTP 檔案驗證，把驗證值存成 CA 指定檔名的文字檔（有些 CA 會直接給檔案，讓申請者不需要手動複製貼上），放到網站的 /.well-known/pki-validation/ 目錄／資料夾下，讓 CA 連線存取驗證值；方法二 DNS TXT 驗證，在 DNS 管理後台新增一筆內容（RDATA）為驗證值的 TXT 紀錄，讓 CA 能夠查詢。CA 讀到的驗證值與發給申請者的驗證值相符，就能通過驗證](../../assets/tech-column/domain-control-validation/dcv-two-methods.svg)

<small>圖：HTTP 檔案驗證與 DNS TXT 驗證的運作方式</small>

- **HTTP 檔案驗證**（[第 3.2.2.4.18 節](/server-cert-br/3-2-2-4-18/)「經約定之網站變更 v2」）：把驗證值存成 CA 指定檔名的文字檔（有些 CA 會直接給檔案，讓申請者不需要手動複製貼上），放到網站的 `/.well-known/pki-validation/` 目錄／資料夾下。CA 會用 `http://` 或 `https://` 連到申請的網域名稱，存取驗證檔案，確認內容是否包含指定的驗證值。
- **DNS TXT 驗證**（[第 3.2.2.4.7 節](/server-cert-br/3-2-2-4-7/)「DNS 變更」）：在網域的 DNS 管理後台新增一筆 TXT 紀錄，內容（RDATA）填入驗證值。CA 會查詢這個網域的 TXT 紀錄，確認是否會出現指定的驗證值。

兩種方法的差別如下：

| | **HTTP 檔案驗證** | **DNS TXT 驗證** |
| ---- | ---- | ---- |
| 需要的權限 | 能把檔案上傳到網站（網站伺服器或主機後台） | 能登入網域的 DNS 管理後台 |
| 萬用網域憑證（`*.example.com`） | 不能用 | 可以用 |
| 多網域憑證 | 每個網域名稱都要能存取驗證檔 | 網域名稱屬於同一個基礎網域時，多數 CA 允許只在上層網域設定一筆 TXT 紀錄 |
| 網站還沒上線 | 不能用（CA 連不到網站） | 可以用 |
| 連接埠限制 | 只能透過 80（http）或 443（https） | 無 |

### 什麼情況適合 HTTP 檔案驗證？

網站架構單純、只申請一兩個網域名稱，而且您可以直接把檔案上傳到網站伺服器時，HTTP 檔案驗證通常會比較簡便。下列情況**不適合** HTTP 檔案驗證：

- 申請的是萬用網域憑證。依[第 3.2.2.4 節](/server-cert-br/3-2-2-4/)的對照表，萬用網域名稱不能用這個方法驗證。
- 不知道怎麼把檔案上傳到網站，或者網站是由別人代管、無法自行上傳檔案。
- 網站把所有不公開、不存在、內部錯誤的網址都導向首頁、登入頁或自訂錯誤頁，而您不知道怎麼替驗證檔的路徑設定例外。
- 網站只開放 80、443 以外的連接埠（例如 `https://www.example.com:8443/`）。
- 網站的防火牆或 WAF 只允許台灣 IP 連線，而且驗證期間無法開放（見下方第四節）。

### 什麼情況適合 DNS TXT 驗證？

- 申請萬用網域憑證。
- 多網域憑證中的網域名稱都屬於同一個基礎網域（例如 `www.example.com`、`shop.example.com`、`mail.example.com`），CA 允許時只要在 `example.com` 設定一筆 TXT 紀錄。
- 網站還沒上線，或網站在 CDN、WAF 後面，不方便放檔案。

DNS TXT 驗證不需要動到網站本身，比較單純，**前提是要能登入 DNS 管理後台**。如果不知道網域的 DNS 由哪家服務商代管、後台帳號在誰手上，這個方法就卡住了；第 3 篇會說明怎麼查詢 DNS 代管服務商。

<aside class="column-callout">
<p class="column-callout-title">為什麼越來越少 CA 提供 email 驗證？</p>
<p>以前常見的做法之一是 CA 寄一封含驗證值的 email 給網域的聯絡人，點擊信中的連結就能完成驗證。現在這類方法正陸續退場：</p>
<ul>
<li><strong>寄給 WHOIS 查到的網域聯絡人</strong>（<a href="/server-cert-br/3-2-2-4-2/">第 3.2.2.4.2 節</a>）：2025 年 7 月 15 日起已不得使用。何況多數網域都開啟了 WHOIS 隱私保護，根本查不到聯絡人的 email。</li>
<li><strong>寄給 admin@、administrator@、webmaster@、hostmaster@、postmaster@ 這五種地址</strong>（<a href="/server-cert-br/3-2-2-4-4/">第 3.2.2.4.4 節</a>），以及寄給 DNS TXT 或 CAA 紀錄中登記的聯絡人（<a href="/server-cert-br/3-2-2-4-14/">第 3.2.2.4.14 節</a>、<a href="/server-cert-br/3-2-2-4-13/">第 3.2.2.4.13 節</a>）：2026 年 3 月 15 日起「不宜」使用，2028 年 3 月 15 日起不得使用。</li>
</ul>
<p>如果您過去都用 email 完成驗證，建議現在就改用 HTTP 檔案驗證或 DNS TXT 驗證。</p>
</aside>

## 四、驗證期間要開放國外 IP 連線

2025 年 3 月 15 日起，《TLS Baseline Requirements》[第 3.2.2.9 節](/server-cert-br/3-2-2-9/)要求 CA 執行**多視角簽發佐證**（Multi-Perspective Issuance Corroboration，MPIC）。CA 除了從自己的主要網路視角檢查驗證檔或 TXT 紀錄，還要從分散在世界各地、彼此相距至少 500 公里的**遠端網路視角**重複同樣的檢查。這是為了防範有人利用邊界閘道協定（Border Gateway Protocol，BGP）路由劫持，讓 CA 在某一個地點看到假的驗證結果而誤發憑證。

![多視角簽發佐證的示意圖：CA 的主要網路視角讀到驗證值，但位於日本、歐洲、美國的遠端網路視角被只開放台灣 IP 的防火牆擋下，讀不到驗證值。遠端網路視角有 2 到 5 個時最多容許 1 個不一致，6 個以上最多容許 2 個，超過就無法簽發](../../assets/tech-column/domain-control-validation/mpic-perspectives.svg)

<small>圖：只開放台灣 IP 的防火牆，會讓國外的遠端網路視角讀不到驗證值</small>

遠端網路視角不需要每一個都檢查成功，但容許失敗的數量很少：遠端網路視角有 2～5 個時，最多只能有 1 個結果不一致；6 個以上時，最多 2 個。如果您的網站防火牆、WAF 或 DNS 伺服器只開放台灣 IP，國外的遠端網路視角幾乎全數失敗，驗證就不會成立。

因此，**驗證期間請不要封鎖國外 IP**：

- 採用 HTTP 檔案驗證時，至少要讓國外 IP 能存取 `/.well-known/pki-validation/` 底下的驗證檔。
- 採用 DNS TXT 驗證時，網域的 DNS 伺服器要能讓全世界查詢。

各家 CA 的遠端網路視角在哪裡、用哪些 IP，不一定會公開，也可能隨時變更。如果資安政策不允許對國外開放網站，DNS TXT 驗證通常是比較容易的選擇，因為多數網域使用的 DNS 代管服務，大多對全世界提供查詢。採用自架 DNS 伺服器的政府機關、學校或企業，就需要注意是否有封鎖國外 IP 查詢的情況。

<aside class="column-callout">
<p class="column-callout-title">HTTP 檔案驗證只能使用 80 與 443 連接埠</p>
<p>依<a href="/server-cert-br/3-2-2-4-18/">第 3.2.2.4.18 節</a>，CA 必須以 http 或 https 協定、透過「授權連接埠」存取驗證檔。<a href="/server-cert-br/1-6-1/">第 1.6.1 節</a>定義的授權連接埠有 80、443、25、22 四個，搭配 http／https 時實際可用的就是 <strong>80（http）與 443（https）</strong>。網站如果只開在 8080、8443 等連接埠，就不能使用 HTTP 檔案驗證。</p>
</aside>

## 五、驗證完成之後

憑證核發後，驗證檔案和 TXT 紀錄都可以刪除，不影響已經核發的憑證。

驗證程序也不必每次重來。依[第 4.2.1 節](/server-cert-br/4-2-1/)，CA 可以在一定期限內沿用網域控管權的驗證結果，但期限正逐步縮短：

| **憑證簽發時間** | **網域驗證結果最長可沿用** |
| ---- | ---- |
| 2026 年 3 月 15 日起 | 200 天 |
| 2027 年 3 月 15 日起 | 100 天 |
| 2029 年 3 月 15 日起 | 10 天 |

是否沿用、怎麼沿用，依各 CA 的規定而定。可以預期的是，往後幾乎每次換發憑證都要重新驗證一次，這也是越來越多網站改用 ACME 自動處理驗證與換發的原因。

<aside class="column-callout">
<p class="column-callout-title">ACME 也是同樣的驗證方法</p>
<p>ACME 用戶端（例如 Certbot）自動申請憑證時，背後做的也是網域控管權驗證：http-01 是在 <code>/.well-known/acme-challenge/</code> 置放檔案（<a href="/server-cert-br/3-2-2-4-19/">第 3.2.2.4.19 節</a>），dns-01 是新增 <code>_acme-challenge</code> 開頭的 TXT 紀錄（<a href="/server-cert-br/3-2-2-4-7/">第 3.2.2.4.7 節</a>）。所以本系列文章提到的連接埠、國外 IP、CAA 等注意事項，同樣適用於 ACME。</p>
</aside>

## 重點整理

- 申請任何 SSL/TLS 憑證，CA 都必須確認您能實質控管憑證上的每一個網域名稱。
- 最常見的兩種方法是 **HTTP 檔案驗證**與 **DNS TXT 驗證**，擇一完成即可；萬用網域憑證只能用 DNS TXT 驗證。
- CA 提供的驗證值有使用期限（常見是 30 天），每張申請單都不同，一收到通知信就盡快處理。
- email 驗證正在退場，建議改用 HTTP 檔案驗證或 DNS TXT 驗證。
- 驗證期間不要封鎖國外 IP；HTTP 檔案驗證只能走 80 或 443 連接埠。

## 參考資料

- [CA/Browser Forum《TLS Baseline Requirements》第 1.6.1 節（本站翻譯）](/server-cert-br/1-6-1/)
- [CA/Browser Forum《TLS Baseline Requirements》第 3.2.2.4 節（本站翻譯）](/server-cert-br/3-2-2-4/)
- [CA/Browser Forum《TLS Baseline Requirements》第 3.2.2.4.2 節（本站翻譯）](/server-cert-br/3-2-2-4-2/)
- [CA/Browser Forum《TLS Baseline Requirements》第 3.2.2.4.4 節（本站翻譯）](/server-cert-br/3-2-2-4-4/)
- [CA/Browser Forum《TLS Baseline Requirements》第 3.2.2.4.7 節（本站翻譯）](/server-cert-br/3-2-2-4-7/)
- [CA/Browser Forum《TLS Baseline Requirements》第 3.2.2.4.18 節（本站翻譯）](/server-cert-br/3-2-2-4-18/)
- [CA/Browser Forum《TLS Baseline Requirements》第 3.2.2.4.19 節（本站翻譯）](/server-cert-br/3-2-2-4-19/)
- [CA/Browser Forum《TLS Baseline Requirements》第 3.2.2.9 節（本站翻譯）](/server-cert-br/3-2-2-9/)
- [CA/Browser Forum《TLS Baseline Requirements》第 4.2.1 節（本站翻譯）](/server-cert-br/4-2-1/)
