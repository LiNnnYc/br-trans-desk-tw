---
slug: tls-on-the-mail
title: "電子郵件要裝什麼憑證，不裝憑證會被退信嗎？"
description: "介紹電子郵件的加密連線機制（SMTPS、STARTTLS、MTA-STS）與 S/MIME，釐清郵件被退信是否跟憑證有關，並說明郵件伺服器與 Microsoft Exchange 該買哪些網域的憑證。"
keywords: ["Mail Server", "STARTTLS", "S/MIME"]
published: 2026-12-09
updated: 2026-12-15
---

<aside class="column-callout">
<p class="column-callout-title">閱讀須知</p>
<p>本文只介紹電子郵件如何使用憑證建立加密連線的概念，不提供郵件伺服器的加密連線設定與憑證安裝教學。</p>
</aside>

常常會遇到這種情況：打開 Outlook，跳出像下圖這樣的警告視窗，說網站的安全性憑證有問題；接著又發現寄給客戶的信被退了回來，於是覺得一切都是憑證惹的禍。

![Outlook 跳出的「安全性警訊」視窗：主機名稱為 autodiscover 開頭，警告「這個安全性憑證是由您尚未信任的公司所發出」，但「安全性憑證日期有效」與「安全性憑證具有有效的名稱」兩項都打勾](../../assets/tech-column/tls-on-the-mail/outlook-autodiscover-warning.png)

<small>圖：Outlook 連線到自家郵件伺服器的 autodiscover 主機時跳出的安全性警訊（網域名稱已遮蔽）</small>

上面的視窗中，「日期有效」和「名稱有效」都打勾，只有「由您尚未信任的公司所發出」打叉，通常代表郵件伺服器使用的是自簽憑證，或是企業內部 CA 簽發的憑證，而不是公開信賴的憑證。影響的是 **Outlook 和自家郵件伺服器之間**的連線，跟信件被對方系統退回，是兩件不相干的事。

先說結論：**絕大多數的退信都跟憑證無關。**常見的退信原因，是對方郵件伺服器的垃圾郵件過濾（Spam Filter）或寄件者驗證政策（例如 SPF、DKIM、DMARC、反解）沒有通過。以下從電子郵件的寄送流程開始說明。

## 一、憑證被用在寄送電子郵件的哪個環節？

下圖是一封電子郵件從寄出到對方收信的簡化網路拓樸：

![電子郵件的網路拓樸：寄件者的信件收發軟體把信交給寄件者郵件伺服器（第 1 段），寄件者郵件伺服器向 DNS 查詢收件網域的 MX 記錄後，經過網際網路把信傳給收件者郵件伺服器（第 2 段），中間經過防火牆與垃圾郵件過濾；收件者再用信件收發軟體或 Webmail 讀信（第 3 段）](../../assets/tech-column/tls-on-the-mail/email-flow.svg)

<small>圖：電子郵件的寄送流程，以及可使用 TLS 加密連線的三個地方</small>

1. 寄件者用 Outlook 等信件收發軟體寫好信，登入自家的郵件伺服器，把信交給伺服器（SMTP 訊息提交，port 465 或 587）。
2. 寄件者郵件伺服器向 DNS 查詢收件者網域的 MX 記錄，找出負責收信的郵件伺服器，再經過網際網路把信件傳送過去（SMTP，port 25）。對方在收下信件前，會先經過防火牆與垃圾郵件過濾，檢查寄件來源的 IP、寄件者網域的驗證結果與信件內容。
3. 收件者用信件收發軟體（IMAP、POP3）或 Webmail（HTTPS），登入自家的郵件伺服器閱讀信件。

三個連線都可以使用 TLS 加密，憑證則由每一段連線的「被連線」郵件伺服器出示：

| **連線** | **常見協定與 port** | **出示憑證的一方** | **憑證有問題時的情況** |
| ---- | ---- | ---- | ---- |
| ① 寄件者 → 寄件者郵件伺服器 | SMTP 訊息提交（465／587） | 寄件者郵件伺服器 | 信件收發軟體會跳出警告，或者寄不出去 |
| ② 寄件者郵件伺服器 → 收件者郵件伺服器 | SMTP（25，STARTTLS） | 收件者郵件伺服器 | 大多數情況下信件會正常送達，因為郵件伺服器之間通常不會驗證對方憑證（例外見下方說明） |
| ③ 收件者郵件伺服器 → 收件者 | IMAP（993）、POP3（995）、Webmail（443） | 收件者郵件伺服器 | 收件者會無法讀取信件，但信件已經安全存放在收件者的郵件伺服器上 |

比較常見的憑證問題發生在第 ① 段和第 ③ 段。但第 ① 段的憑證如果有問題，**連信都寄不出去**，而不是被對方系統退信；第 ③ 段是對方的憑證有問題，但也只是對方暫時無法連上郵件伺服器讀取信件，信件本身已經送達。

第 ② 段伺服器之間的連線，大多採用「機會性加密」（Opportunistic TLS）機制：如果雙方都支援就加密，不支援就改用明文傳送；就算對方的憑證是自簽、過期或網域名稱不符，通常也會加密送出。

所以，多數情況下不論憑證出了什麼問題，信件都會被送到對方的郵件伺服器。被退信，通常是對方設定了嚴格的垃圾郵件過濾或資安政策。

<aside class="column-callout">
<p class="column-callout-title">例外：真的會因為憑證或 TLS 發生問題而導致信件送不出去的情況</p>
<p><strong>如果對方啟用了 MTA-STS 的 enforce 模式（或 DANE）</strong>：這時寄件端的郵件伺服器會被要求嚴格檢查對方的憑證，如果對方的憑證無效就不送出信件。若重試一段時間後仍失敗，寄件者就會收到無法傳送信件的系統通知。這是<strong>對方（收件者）</strong>的憑證問題，需要請對方修正。反過來說，如果是您的網域啟用了 MTA-STS enforce 模式，一旦您的郵件伺服器憑證過期，Gmail 等支援 MTA-STS 的郵件服務會無法把信寄過來。</p>
<p><strong>寄件端的郵件伺服器完全不支援 TLS</strong>：Gmail 要求寄件者（寄信到 Gmail）使用 TLS 連線傳送信件，不符合的信件可能會被限制或者退回。不過這裡要求的是寄件端伺服器「能使用 TLS 連線」；在第 ② 段連線中，寄件端是發起連線的一方，不需要出示自己的憑證。</p>
</aside>

## 二、郵件的加密連線機制

電子郵件的協定（SMTP、IMAP、POP3）在誕生時都是使用明文傳輸，後來才加上 TLS 加密。加密的方式有兩種：Implicit TLS（隱式 TLS，俗稱 SMTPS）與 STARTTLS（又稱 Explicit TLS，顯式 TLS）。

### Implicit TLS（SMTPS）

用戶端一連上伺服器，**馬上**進行 TLS 交握（TLS handshake），交握完成後才開始傳送郵件協定的指令。整段連線從頭到尾都是加密的。

| **用途** | **port** |
| ---- | ---- |
| 寄信（SMTP 訊息提交，submissions） | 465 |
| 收信（IMAPS） | 993 |
| 收信（POP3S） | 995 |

「SMTPS」是業界俗稱。port 465 早年曾短暫被登記為 smtps，後來遭到廢止，但許多郵件軟體仍一直使用 port 465 做加密的 SMTP 訊息提交；直到 RFC 8314（2018 年）才正式把 port 465 指定為郵件加密的訊息提交（submissions）用途。

### STARTTLS（Explicit TLS）

用戶端先使用**明文**連上郵件伺服器，郵件伺服器對用戶端宣告自己的功能清單支援 STARTTLS 後，用戶端再送出 `STARTTLS` 指令，此時雙方才在同一條連線上「升級」成 TLS 加密連線。

| **用途** | **port** |
| ---- | ---- |
| 寄信（SMTP 訊息提交，submission） | 587 |
| 郵件伺服器之間的傳送（SMTP） | 25 |
| 收信（IMAP） | 143 |
| 收信（POP3） | 110 |

兩個郵件伺服器之間的 port 25 只能使用 STARTTLS，沒有 Implicit TLS 的選項。

### Implicit TLS 與 STARTTLS 的比較

| | **Implicit TLS（SMTPS）** | **STARTTLS（Explicit TLS）** |
| ---- | ---- | ---- |
| 何時開始加密 | 連線一建立就加密 | 先明文連線，再升級為加密連線 |
| 常用 port | 465、993、995 | 587、25、143、110 |
| 主要用途 | 信件收發軟體與郵件伺服器之間的連線 | 信件收發軟體與郵件伺服器之間的連線；兩個郵件伺服器之間的傳送（port 25） |
| 被攻擊者降級可能性 | 低：若無法建立 TLS 連線就不會繼續連線 | 稍高：攻擊者可以在明文階段移除郵件伺服器的 STARTTLS 宣告 |
| RFC 8314 的建議 | 信件收發軟體於連線時**優先使用** | 過渡期間與 Implicit TLS 並存 |

RFC 8314 也指出，兩者如果實作正確，安全性其實相差不大；但 Implicit TLS 的架構比較單純，所以建議信件收發軟體與郵件伺服器之間的連線優先使用 Implicit TLS。

### 降級機制

所謂「降級」，是指原本應該加密的連線，最後變成不加密，或是在無法確認對方身分的情況下繼續加密連線。

- **Implicit TLS**：協定本身沒有退回明文連線的機制，TLS 交握失敗就無法連線。但如果憑證驗證失敗，很多信件收發軟體會像本文開頭的截圖一樣跳出警告，讓使用者自己選擇要不要繼續（連線）。使用者若按下「是」，就等於接受了一張無法確認身分的憑證。
- **STARTTLS（信件收發軟體與郵件伺服器之間）**：有些信件收發軟體的加密設定是「自動」或「有支援就使用」。如果伺服器沒有宣告 STARTTLS，或者宣告在傳輸過程中被攻擊者移除，這類軟體可能會直接用明文繼續連線，帳號密碼和信件內容都會以明文傳送。
- **STARTTLS（郵件伺服器之間）**：如前所述，伺服器之間採用機會性加密機制，對方不支援就改用明文傳送，憑證有問題也照樣送出。這種加密機制能防止被動竊聽，但無法防禦冒充收件者郵件伺服器的中間人攻擊。MTA-STS 就是為了解決這個問題而提出的。

### MTA-STS（SMTP MTA Strict Transport Security）

MTA-STS（RFC 8461）讓**收件者網域**可以對外宣告：「寄信給我的時候，一定要用 TLS 加密，而且我的郵件伺服器憑證必須有效」，要注意的是，MTA-STS 本身並不是一種加密方式，兩個伺服器之間的實際加密仍然是 STARTTLS；MTA-STS 是一份規定寄件端「不准降級」的政策。

收件者網域要提供兩樣東西：

1. **DNS TXT 記錄**：在 `_mta-sts.<網域>` 宣告自己有 MTA-STS 政策，例如 `v=STSv1; id=20261209`。政策內容改變時，要一併更新 `id` 的值。
2. **政策檔案**：存放在 `https://mta-sts.<網域>/.well-known/mta-sts.txt`，檔案內容記載使用的模式（mode）、允許的 MX 主機名稱（mx）與政策有效時間（max_age）。

![MTA-STS 的運作流程：寄件者郵件伺服器先向 DNS 查詢 MX 與 _mta-sts 記錄，再以 HTTPS 從指定的 mta-sts 子網域下載政策檔案，最後以 STARTTLS 連線到收件者郵件伺服器並驗證憑證；驗證失敗時依政策的 mode 處理](../../assets/tech-column/tls-on-the-mail/mta-sts-flow.svg)

<small>圖：MTA-STS 的運作流程</small>

寄件端的郵件伺服器從政策檔案取得內容後，會檢查收件者郵件伺服器的憑證是否符合下列條件：

- 憑證由寄件端信任的根憑證 CA 所簽發（也就是公開信賴憑證，自簽憑證不會通過）。
- 憑證尚未過期。
- 憑證上的名稱符合 MX 主機名稱，且該主機名稱符合政策中 `mx` 欄位列出的名稱（可以使用 `*.example.com` 這種萬用字元網域，但僅限 `*` 所在的那一層子網域）。

政策的模式有三種：

| **mode** | **驗證失敗時，寄件端的處理方式** |
| ---- | ---- |
| `enforce` | 不送出信件。失敗會被視為暫時性失敗，寄件端會持續重試，失敗到一定次數或時間後才會退信給寄件者 |
| `testing` | 照常送出，並可透過 TLS-RPT（RFC 8460）把失敗情形回報給收件者網域 |
| `none` | 視同沒有 MTA-STS 政策，用來取消收件者網域宣告的 MTA-STS |

Gmail 從 2019 年起、Microsoft Exchange Online 從 2022 年起，寄出信件時都會遵循收件者網域的 MTA-STS 政策。

#### MTA-STS 的降級機制

MTA-STS 的保護也是有妥協空間，以下幾種情況仍會退回機會性加密：

- **testing 模式**：只回報、不阻擋，信件照樣送出。
- **首次寄信或無法取得政策時**：如果寄件端從來沒有取得對方的政策（或者快取記錄已經過期），而本次連線又無法下載政策檔案，就只能當作對方沒有 MTA-STS，改用機會性加密送出信件。攻擊者如果剛好在這個時候攔截寄件端的政策查詢，就能達到加密降級的效果。這也是為什麼政策檔案的 `max_age` 建議設久一點，讓寄件端把政策快取記錄保留久一點。

<aside class="column-callout">
<p class="column-callout-title">另一種做法：DANE</p>
<p>DANE（RFC 7672）是另一種防止郵件伺服器之間的傳送被降級的機制，它把郵件伺服器憑證的資訊放在 DNS 的 TLSA 記錄中，並用 DNSSEC 保護，所以沒有「首次寄信」的弱點，但網域必須先啟用 DNSSEC。目前 Microsoft Exchange Online 也已經支援 DANE。</p>
</aside>

## 三、所以 Gmail 為什麼要退我的信？為什麼 Gmail 會收不到我的信？

Gmail 自 **2024 年 2 月 1 日**起對所有寄信到 Gmail 的寄件者實施「寄件者規範」（Email sender guidelines），並自 **2025 年 11 月**起加強執行：不符合規範的信件，可能會被暫時拒收、永久退回，或者被丟進收件者的垃圾郵件匣。

**所有寄件者**都必須符合：

1. 於寄件者網域設定 SPF 或 DKIM 驗證。
2. 寄件者網域或寄件 IP 要有有效的正向與反向 DNS 記錄（被稱為「反解」，也就是 PTR 記錄）。
3. 使用 TLS 連線傳送信件。
4. 寄件者網域在 Gmail Postmaster Tools 中被回報為垃圾郵件的比例要低於 0.3%。
5. 信件格式符合網際網路訊息格式標準 RFC 5322。
6. 不得冒用 Gmail 的寄件者（From:）標頭。

**每天寄給 Gmail 帳號超過 5,000 封信的大量寄件者**，還要再加上：

- SPF **和** DKIM 都要設定，並設定 DMARC（政策可以是 `p=none`）。
- 寄件者（From:）的網域必須與 SPF 或 DKIM 設定的網域一致。
- 行銷與訂閱類信件必須支援一鍵取消訂閱。

被 Gmail 退回的信件，退信通知裡通常會附上錯誤碼與原因說明，可以先從錯誤碼判斷問題出在哪裡：

| **錯誤碼** | **意思** |
| ---- | ---- |
| `5.7.26` | 信件未通過寄件者驗證（SPF、DKIM 等） |
| `4.7.23`／`5.7.25` | 寄件 IP 沒有反解（PTR）記錄，或反解的主機名稱在正向查詢後對不到同一個 IP |
| `4.7.29`／`5.7.29` | 信件不是透過 TLS 連線傳送 |

錯誤碼以 4 開頭通常是暫時性錯誤（服務被限制，稍後會重試），以 5 開頭是永久性錯誤（直接退信）。在上面的表格可以看到，和 TLS 有關的只有最後一項，而且它要求的是寄件伺服器需要使用 TLS 連線，不是要求寄件端購買憑證。

另外，如果對方沒有收到信、您也沒有收到退信通知，這代表信件可能被丟進了對方的垃圾郵件匣，而不是被退回。

Microsoft 的 Outlook.com（含 Hotmail、Live.com）也有類似規定：自 2025 年 5 月 5 日起，每天寄給 Outlook.com 帳號超過 5,000 封信的寄件者網域，必須通過 SPF、DKIM 與 DMARC，不符合的信件會先被丟進垃圾郵件匣，之後可能以 `550 5.7.515` 錯誤碼退回。

## 四、怎麼讓 Gmail（或有嚴格資安政策的郵件伺服器）不會退信？

以下兩項設定是 Gmail 對所有寄件者的基本要求，也是自架郵件伺服器的企業最常遺漏的地方。

### 設定 SPF

SPF（Sender Policy Framework，RFC 7208）是在寄件者網域的 DNS 加上一筆 TXT 記錄，列出「哪些 IP 或郵件服務可以代表這個網域寄信」。收件端收到信時，會檢查寄件來源的 IP 有沒有在這份清單裡。

```text
example.com.  IN  TXT  "v=spf1 ip4:203.0.113.25 include:_spf.google.com ~all"
```

這筆記錄的意思是：IP 203.0.113.25 的郵件伺服器，以及 Google 的郵件服務，可以代表 example.com 寄信；其他來源的寄出信件被視為可疑（`~all`）。

SPF 記錄裡常見的項目：

| **項目** | **意思** | **範例** |
| ---- | ---- | ---- |
| `ip4` | 允許指定的 IPv4 位址或網段 | `ip4:203.0.113.25`、`ip4:203.0.113.24/29` |
| `ip6` | 允許指定的 IPv6 位址或網段 | `ip6:2001:db8::25` |
| `a` | 允許某個主機名稱在 DNS 的 A／AAAA 記錄所指向的 IP | `a:mail.example.com` |
| `mx` | 允許這個網域在 DNS 的 MX 記錄所指向的郵件伺服器 IP | `mx` |
| `include` | 引用另一個網域公布的 SPF 清單，通常用來授權郵件服務商的寄件伺服器 | `include:_spf.google.com` |

在設定上要注意：

- 把**所有**會用這個網域寄信的來源（地址）都列進去，例如自家郵件伺服器、電子報平台、客服系統、ERP 的通知信等，若忘記填寫，寄出的信就會驗證失敗。
- 一個 DNS 網域只能有**一筆** SPF 記錄，有多個來源時要合併在同一筆 SPF 記錄裡。
- `include` 等需要查詢 DNS 的項目，總數不能超過 10 個。
- 結尾的 `~all`（軟性失敗）與 `-all`（直接失敗）代表不在清單內的來源要如何處理。

#### include 依實際使用的郵件服務填寫

`include` 的意思是「把某個郵件服務商公布的寄件伺服器清單，整份納入自己的 SPF」。範例中的 `include:_spf.google.com` 只適用於使用 Google Workspace 收發公司網域信件的企業，並不是「寄信給 Gmail 就要加」的設定。不論收件端是哪一家，SPF 檢查的都是**寄件**的伺服器有沒有被授權。

常見郵件服務的 `include` 寫法：

| **使用的郵件服務** | **SPF 要加入的項目** |
| ---- | ---- |
| Google Workspace | `include:_spf.google.com` |
| Microsoft 365（Exchange Online） | `include:spf.protection.outlook.com` |
| 自架郵件伺服器 | 不用 `include`，改用 `ip4`／`ip6` 列出對外寄信的 IP |
| 其他郵件服務（例如 ISP 的企業信箱、電子報平台、客服系統） | 依該服務商說明文件提供的寫法 |

沒有在使用的郵件服務不要加進去。加了不會讓信比較容易被收到，反而授權該郵件服務商的寄件伺服器以您的網域名義寄信（同一家服務商的其他用戶也共用這批伺服器），還會用掉 SPF 的 DNS 查詢次數額度（最多 10 次）。服務商的寫法偶爾會調整，請以服務商最新的文件為準。

#### 郵件伺服器有兩個以上的 IP 要怎麼設定？

在同一筆 SPF 記錄裡，把每個對外寄信的 IP 各寫一個 `ip4`（IPv6 用 `ip6`），用空白隔開：

```text
example.com.  IN  TXT  "v=spf1 ip4:203.0.113.25 ip4:198.51.100.10 ~all"
```

如果 IP 是連續的一段，可以用 CIDR 網段表示，例如 `ip4:203.0.113.24/29` 代表 203.0.113.24～203.0.113.31 共 8 個 IP。同時使用自架郵件伺服器與雲端郵件服務時，各項目並列在同一筆記錄裡即可：

```text
example.com.  IN  TXT  "v=spf1 ip4:203.0.113.25 ip4:198.51.100.10 include:spf.protection.outlook.com ~all"
```

設定時要注意：

- 要填的是郵件伺服器在網際網路的**對外公開 IP**。伺服器如果在 NAT 或防火牆後面，請填防火牆的對外 IP，不是伺服器的內部 IP（例如 192.168.x.x）。
- `ip4`、`ip6` 不需要查詢 DNS，不佔用 10 次的 DSN 查詢額度；`a`、`mx`、`include` 才會。IP 很多時用網段寫法，會比列出一堆 `a` 更不容易超過上限。
- 每個寄件 IP 都要另外設定反解（PTR 記錄），請參考下一節。

### 設定反解（PTR 記錄）

Gmail 要求寄件 IP 必須要有反解記錄，而且要「正反解一致」：用 IP 反查得到的主機名稱，拿來正向查詢時要對回同一個 IP。

```text
203.0.113.25          → PTR 記錄 → mail.example.com
mail.example.com      → A 記錄 → 203.0.113.25
```

反解的 PTR 記錄不是在一般的正向解析 DNS 做設定，而是由 **IP 位址的擁有者** 向業者申請反解功能，才能在業者提供的 DNS 後台設定 PTR 記錄。如果郵件伺服器使用的是 ISP 提供的固定 IP，就要向 ISP 業者申請反解；雲端主機通常可以在管理介面中自行設定業者配發的 IP 要對應到那台主機名稱。浮動 IP 一般來說無法設定反解，也很容易被各大郵件服務視為垃圾郵件來源，不適合用來架設對外寄信的郵件伺服器。

### DKIM 與 DMARC

DKIM 與 DMARC 已經是大型郵件服務對大量寄件者的必要條件，Gmail 也建議所有寄件者都設定。因為屬於進階設定，這裡只簡單說明原理：

- **DKIM**（DomainKeys Identified Mail，RFC 6376）：寄件端的郵件伺服器使用私鑰對信件簽章，並把相對應的公鑰公布在寄件者網域的 DNS 上。收件端用這把公鑰驗證簽章，就能確認信件確實是由該網域寄出、傳送過程中是否被竄改。DKIM 一樣使用公開金鑰密碼學，但公鑰直接放在 DNS，**不需要向 CA 購買憑證**。
- **DMARC**（RFC 7489）：網域擁有者在 DNS 上宣告「寄件者（From:）網域的信件如果沒有通過 SPF 或 DKIM 驗證，收件端應該怎麼處理」，可以是不處理（`none`）、丟進垃圾郵件匣（`quarantine`）或直接拒收（`reject`），還可以要求收件端定期回報驗證結果。DMARC 的重點在於要求 SPF 或 DKIM 驗證的網域，必須和收件者看到的寄件者網域一致，讓冒名寄信更難得逞。

## 五、如果要為電子郵件的加密連線買憑證，要買什麼憑證？

郵件伺服器加密連線用的憑證，就是一般的 SSL/TLS 伺服器憑證。關鍵在於：**憑證上的名稱，必須和信件收發軟體實際連線的郵件伺服器主機名稱一致**，而不是電子郵件地址的網域。

例如信箱是 `user@example.com`，但 Outlook 裡設定的郵件伺服器是 `mail.example.com`，憑證上就要有 `mail.example.com`；`example.com` 裸網域反而不一定需要。

### 至少要涵蓋哪些主機名稱？

先盤點郵件使用者實際上會連線的主機名稱：

| **用途** | **常見的主機名稱** | **說明** |
| ---- | ---- | ---- |
| 信件收發軟體寄信（SMTP 訊息提交，465／587） | `smtp.example.com` 或 `mail.example.com` | 信件收發軟體中設定的「外寄伺服器」 |
| 信件收發軟體收信（IMAP 993、POP3 995） | `imap.example.com`、`pop.example.com` 或 `mail.example.com` | 信件收發軟體中設定的「內送伺服器」 |
| Webmail／Outlook 網頁版（HTTPS 443） | `webmail.example.com` 或 `mail.example.com` | 瀏覽器檢查最嚴格，名稱不符一定會出現「你的連線不是私人連線」的警告 |
| 接收外部來信（MX，port 25） | `mx.example.com` 或 `mail.example.com` | 伺服器之間的連線通常不驗證憑證，但要啟用 MTA-STS 就必須是公開信賴的憑證 |
| 自動設定 | `autodiscover.example.com` | Outlook 自動設定帳號時使用，詳見下一節 Exchange 的說明 |

如果所有服務都統一使用同一個名稱（例如都用 `mail.example.com`），一張單網域憑證就足夠了。但實務上，使用者的環境往往很多樣：有些人的 Outlook 是幾年前按照舊版官方文件設定的 `pop.example.com`，有些人用手機內建的郵件 App，有些人只用 Outlook 網頁版。這時最妥當的做法，是把所有使用者**實際使用**的主機名稱都列進一張多網域憑證（SAN 憑證），而不是為了省錢，請使用者修改信箱設定。

選購憑證時還要注意：

- **DV、OV 憑證都可以**：兩者的加密強度沒有差異，信件收發軟體也不會顯示憑證上的組織名稱，依公司的採購政策選擇即可。
- **內部名稱不能放進公開信賴的憑證**：像 `exchange01`、`mail.company.local` 這類只在內部網路使用的名稱，《TLS Baseline Requirements》禁止 CA 簽發含有這類名稱的憑證（[第 4.2.2 節](/server-cert-br/4-2-2/)）。內部使用者應該透過 DNS 設定，使用 `mail.example.com` 這類對外名稱連線。
- **憑證有效期越來越短**：依照《TLS Baseline Requirements》，2026 年 3 月 15 日起簽發的憑證有效期最長 200 天，2027 年 3 月 15 日起縮短為 100 天，2029 年 3 月 15 日起再縮短為 47 天（[第 6.3.2 節](/server-cert-br/6-3-2/)）。郵件伺服器的憑證通常是人工安裝，而且 SMTP、IMAP、Webmail 可能還要分別套用，建議及早規劃 ACME 憑證自動化更新。

### 進階：MTA-STS 要買什麼憑證？

如果要為自己的網域啟用 MTA-STS，還需要以下兩個網域名稱的憑證：

1. **政策檔網站的憑證**：`mta-sts.example.com`，供寄件端以 HTTPS 下載政策檔案使用。政策檔網站不一定要架在郵件伺服器上，可以架在任何提供 HTTPS 連線的伺服器主機上。
2. **MX 主機的憑證**：例如 `mx.example.com`，名稱必須和 MX 記錄、政策檔案中的 `mx` 欄位相符。

如果收信服務是交給 Google Workspace、Microsoft 365 等雲端業者，MX 主機的憑證由業者負責，自己只需要準備 `mta-sts.example.com` 這一個名稱的憑證。

另外要特別留意：啟用 MTA-STS enforce 模式之後，只要 MX 主機的憑證過期或名稱不符，支援 MTA-STS 的寄件端就會無法寄信給您。建議先以 testing 模式觀察一段時間，並確實做好憑證更新的管理。

### 如果要替 Microsoft Exchange 購買憑證，至少要買哪些網域的多網域憑證才夠用？

以下以企業自行架設的 Exchange Server（2016、2019、Subscription Edition）為前提。如果使用的是雲端版 Exchange Online（Microsoft 365），雲端 Exchange 服務的憑證由 Microsoft 管理，不需要自己購買。

Exchange 安裝時會自動產生一張名為「Microsoft Exchange」的自簽憑證，供伺服器內部使用。這張憑證不受用戶端信任，如果沒有另外安裝公開信賴的憑證，Outlook 就會跳出本文開頭的那種警告。Microsoft 官方文件建議「主機名稱越少越好」，以降低憑證管理的複雜度，也不需要把每台 Exchange 伺服器的主機名稱都放進憑證。

依使用環境，從少到多可以分成以下幾種情況：

| **情境** | **憑證需要的名稱** | **名稱數量** |
| ---- | ---- | ---- |
| 最精簡：所有服務都使用同一個網域名稱，Autodiscover 改用 DNS SRV 記錄 | `mail.example.com` | 1 |
| Microsoft 官方範例：一個郵件網域名稱 + Autodiscover | `mail.example.com`（郵件伺服器主機名稱）、`autodiscover.example.com` | 2 |
| 有多個郵件網域（例如 example.com 與 example.com.tw） | `mail.example.com`（郵件伺服器主機名稱），以及每個郵件網域各一個 `autodiscover.<郵件網域>` | 1 + 郵件網域數 |
| 依服務分開的主機名稱（例如 POP、IMAP、SMTP 各自獨立） | 郵件伺服器主機名稱再加上 `smtp.example.com`、`imap.example.com` 等實際使用的服務主機名稱 | 依實際使用的數量而定 |

各情境的說明：

- **mail.example.com**：Outlook、Outlook 網頁版（OWA）、Exchange ActiveSync（手機）、Exchange Web Services 等大部分連線都使用這個網域名稱（網域名稱可以自訂，請依實際情況填寫憑證申請）。
- **autodiscover.example.com**：Outlook 在自動設定帳號（只打信箱地址和密碼就能新增帳戶）時會連線到這個名稱。Outlook 尋找 Autodiscover 的順序中，會先嘗試 `https://example.com/autodiscover/autodiscover.xml`，再嘗試 `https://autodiscover.example.com/autodiscover/autodiscover.xml`，接著才是 HTTP 重新導向與 DNS SRV 記錄。
- **使用 SRV 記錄取代 autodiscover 名稱**：在 DNS 設定 `_autodiscover._tcp.example.com` 的 SRV 記錄指向 `mail.example.com`，就可以少一個名稱。缺點是 Outlook 會先嘗試上一項的方式才會改用 SRV 記錄，過程中可能會跳出詢問是否允許該伺服器設定帳號的視窗，對使用者不夠直覺。
- **多個郵件網域**：每個網域的 Autodiscover 名稱都不同，例如 `autodiscover.example.com` 和 `autodiscover.example.com.tw` 無法用同一個萬用字元涵蓋，這種情況必須使用多網域憑證。

為什麼不建議直接買一張萬用憑證（`*.example.com`）解決所有問題？

- **涵蓋範圍有限**：萬用字元只能涵蓋同一層的子網域，`*.example.com` 無法涵蓋 `autodiscover.example.com.tw` 這類基礎網域不一樣的郵件網域名稱。
- **容易受到私鑰外洩的影響**：萬用憑證的私鑰通常也裝在公司官網等其他伺服器上，任何一台伺服器的私鑰外洩，所有子網域都會受影響，而且每次更新憑證時，要更換的伺服器也比較多。

## 六、那麼 S/MIME 是什麼？

前面介紹的 TLS 加密，保護的是**每一段連線**：信件在傳輸過程中是加密的，但抵達到每一台郵件伺服器後就會失去加密保護、以原文存放，經手郵件伺服器的管理者都可以看得到信件內容。

S/MIME（Secure/Multipurpose Internet Mail Extensions，RFC 8551）則是直接對**信件本身**簽章與加密，信件從寄件者的電腦到收件者的電腦全程受到保護，中途經過的郵件伺服器都無法讀取或竄改內容。S/MIME 提供兩種功能：使用數位簽章證明寄件者身分，以及寄信時加密郵件。

![S/MIME 的數位簽章與加密：數位簽章是寄件者用自己的私鑰簽章，收件者用寄件者憑證裡的公鑰驗證；加密是寄件者用收件者憑證裡的公鑰加密，收件者用自己的私鑰解密](../../assets/tech-column/tls-on-the-mail/smime-sign-encrypt.svg)

<small>圖：S/MIME 的數位簽章與加密功能解說</small>

- **數位簽章**：寄件者使用**自己的私鑰**對信件簽章，並把自己的憑證附在信中；收件者用**寄件者憑證裡附的公鑰**驗證簽章，就能確認這封信確實是寄件者本人寄出、內容是否被竄改。簽章本身不會把信件加密。
- **加密**：寄件者用**收件者的公鑰**加密信件，只有持有相對應私鑰的收件者才能解密。所以要寄加密信件給對方之前，必須先取得對方的 S/MIME 憑證，最常見的方法是請對方先寄一封有數位簽章的信給您。

### S/MIME 憑證和 SSL/TLS 憑證有什麼不同？

| | **SSL/TLS 憑證** | **S/MIME 憑證** |
| ---- | ---- | ---- |
| 保護的對象 | 連線（傳輸過程中） | 信件本身（簽章與加密） |
| 憑證上的名稱 | 主機名稱（例如 `mail.example.com`） | 電子郵件地址（例如 `user@example.com`） |
| 擴充金鑰使用方法（EKU） | 伺服器驗證（`id-kp-serverAuth`） | 安全電子郵件（`id-kp-emailProtection`） |
| 安裝位置 | 郵件伺服器、網站伺服器 | 每一位使用者的電腦或信件收發軟體 |
| CA/Browser Forum 規範 | 《TLS Baseline Requirements》 | 《S/MIME Baseline Requirements》（2023 年 9 月 1 日生效） |
| 憑證種類（驗證型式） | DV、OV、EV | Mailbox-validated、Organization-validated、Sponsor-validated、Individual-validated |

為什麼不能拿 SSL/TLS 憑證來簽章信件？因為 SSL/TLS 憑證上的名稱是主機名稱，不是電子郵件地址，而且《TLS Baseline Requirements》明文規定，SSL/TLS 伺服器憑證**不得**包含 `id-kp-emailProtection` 這個 EKU（[第 7.1.2.7.10 節](/server-cert-br/7-1-2-7-10/)）。要對信件簽章或加密，就必須另外購買 S/MIME 憑證。

需要購買 S/MIME 憑證的情境，例如：

- 要讓收件者確認信件真的是寄件者本人寄出，防範冒名的詐騙或釣魚信件。
- 信件內容需要保密，而且不希望經手的郵件伺服器（包括雙方公司自己的郵件伺服器）看得到內容。

不過，S/MIME 需要寄件者與收件者雙方的信件收發軟體都支援才能使用。桌面版 Outlook、Apple Mail、Thunderbird 都支援 S/MIME；Gmail 則只有部分 Google Workspace 版本（例如 Enterprise Plus 與教育版）才能使用，個人 Gmail 帳號無法使用。

## 重點整理

- 信件收發軟體跳出的憑證警告，影響的是使用者與**自家**郵件伺服器之間的連線，跟對方退信是兩回事。
- 郵件伺服器之間的連線大多是機會性加密，憑證有問題也會正常傳送信件；只有對方啟用 MTA-STS enforce 或 DANE 時，**對方**的憑證問題才會讓信件送不出去。
- 被 Gmail 等大型郵件服務退信，常見原因是 SPF、DKIM、DMARC 或反解（PTR）沒有設定好，先檢查退信通知裡的錯誤碼確認退信原因。
- 郵件伺服器的憑證，網域要涵蓋信件收發軟體與 Webmail **實際連線的主機名稱**；Exchange 憑證的網域至少要涵蓋 `mail`（或自訂的郵件伺服器主機名稱）與 `autodiscover` 兩個名稱（或用 SRV 記錄省下 `autodiscover`）。
- 要對信件本體簽章或加密，需要的是 S/MIME 憑證，而不是 SSL/TLS 憑證。

## 參考資料

- [RFC 8314：Cleartext Considered Obsolete: Use of TLS for Email Submission and Access](https://www.rfc-editor.org/rfc/rfc8314.html)
- [RFC 3207：SMTP Service Extension for Secure SMTP over TLS（STARTTLS）](https://www.rfc-editor.org/rfc/rfc3207.html)
- [RFC 8461：SMTP MTA Strict Transport Security（MTA-STS）](https://www.rfc-editor.org/rfc/rfc8461.html)
- [RFC 8460：SMTP TLS Reporting（TLS-RPT）](https://www.rfc-editor.org/rfc/rfc8460.html)
- [RFC 7672：SMTP Security via Opportunistic DANE TLS](https://www.rfc-editor.org/rfc/rfc7672.html)
- [RFC 7208：Sender Policy Framework（SPF）](https://www.rfc-editor.org/rfc/rfc7208.html)
- [RFC 6376：DomainKeys Identified Mail（DKIM）Signatures](https://www.rfc-editor.org/rfc/rfc6376.html)
- [RFC 7489：Domain-based Message Authentication, Reporting, and Conformance（DMARC）](https://www.rfc-editor.org/rfc/rfc7489.html)
- [RFC 8551：Secure/Multipurpose Internet Mail Extensions（S/MIME）Version 4.0](https://www.rfc-editor.org/rfc/rfc8551.html)
- [Google：Email sender guidelines](https://support.google.com/a/answer/81126)
- [Google：Email sender guidelines FAQ](https://support.google.com/a/answer/14229414)
- [Google Security Blog：Gmail making email more secure with MTA-STS standard（2019/04）](https://security.googleblog.com/2019/04/gmail-making-email-more-secure-with-mta.html)
- [Microsoft：Fix NDR error "550 5.7.515" in Outlook.com](https://support.microsoft.com/en-us/outlook/fix-ndr-error-550-5-7-515-in-outlook-com)
- [Microsoft Learn：Digital certificates and encryption in Exchange Server](https://learn.microsoft.com/en-us/exchange/architecture/client-access/certificates)
- [Microsoft Learn：Autodiscover service in Exchange Server](https://learn.microsoft.com/en-us/exchange/architecture/client-access/autodiscover)
- [Microsoft Learn：Enhancing mail flow with MTA-STS](https://learn.microsoft.com/en-us/purview/enhancing-mail-flow-with-mta-sts)
- [Microsoft Tech Community：Introducing MTA-STS for Exchange Online（2022/02）](https://techcommunity.microsoft.com/blog/exchange/introducing-mta-sts-for-exchange-online/3106386)
- [CA/Browser Forum：S/MIME Baseline Requirements](https://cabforum.org/working-groups/smime/requirements/)
- [Google Workspace：Turn on hosted S/MIME for message encryption](https://support.google.com/a/answer/6374496)
- [CA/Browser Forum《TLS Baseline Requirements》第 4.2.2 節（本站翻譯）](/server-cert-br/4-2-2/)
- [CA/Browser Forum《TLS Baseline Requirements》第 6.3.2 節（本站翻譯）](/server-cert-br/6-3-2/)
- [CA/Browser Forum《TLS Baseline Requirements》第 7.1.2.7.10 節（本站翻譯）](/server-cert-br/7-1-2-7-10/)
