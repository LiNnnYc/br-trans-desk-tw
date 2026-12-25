---
slug: tls-handshake-and-certificate
title: "憑證被用在 HTTPS 連線的哪個步驟？介紹 TLS 交握流程、失敗原因與「裝了憑證會變慢嗎」疑問"
description: "以圖解說明 HTTPS 連線的四個步驟與 TLS 1.3 交握流程：憑證在哪個階段出場、瀏覽器會檢查哪些項目、連線交握傳了什麼東西；各階段失敗時的錯誤代碼與排除方向；OCSP、OCSP Stapling 與 CRL 在什麼時候介入；以及裝了憑證網站會不會變慢的問題。"
keywords: ["TLS Handshake", "OCSP Stapling", "HTTPS Performance"]
published: 2026-12-20
updated: 2026-12-22
---

<aside class="column-callout">
<p class="column-callout-title">閱讀須知</p>
<p>本文介紹憑證在連線中的角色與 TLS 交握的觀念，以目前主流的 TLS 1.3 為主、TLS 1.2 為輔，並把協定細節簡化到「看得懂發生什麼事」的程度；不提供各種伺服器軟體的逐步設定教學。</p>
</aside>

常常有人以為憑證是網域的附加功能：買了網域、設好 DNS，網站就會自動有「憑證」；或者反過來，被網站裝憑證這件事搞到雞飛狗跳，想問不裝行不行？

其實憑證跟網域、DNS 是不同的事，而且憑證只會用在連線建立的某個階段，從連線建立完成後到連線結束前都不會再用到。本文從 HTTPS 連線的完整流程講起，說明憑證在哪個步驟登場、TLS 交握時雙方交換了什麼、連線各個階段失敗時會有什麼錯誤，以及 OCSP、CRL 這些廢止檢查會在什麼時候介入；最後回答「裝了憑證會變慢嗎」的疑問。

## 一、憑證在連線的哪個步驟登場？

在瀏覽器網址列輸入 `https://www.example.com/` 之後，到網頁出現之前，大致會經過四個步驟：

![HTTPS 連線的四個步驟：一、DNS 查詢，把網域名稱換成 IP 位址，憑證不參與；二、TCP 連線，連線到伺服器的 443 埠，憑證不參與；三、TLS 交握，協商加密方式並算出加密金鑰、伺服器出示憑證、瀏覽器驗證身分，憑證被用在這個步驟；四、HTTP 傳輸，網址資源路徑、Cookie、表單與網頁內容全部都加密傳輸，憑證不再參與。憑證裝在執行 TLS 交握的網站伺服器、負載平衡器或 CDN 上，不是裝在 DNS 上；買網域不會自動變成 HTTPS 安全連線，需要另外申請憑證來安裝在伺服器上](../../assets/tech-column/tls-handshake-and-certificate/https-connection-overview.svg)

<small>圖：HTTPS 連線的四個步驟，憑證只用在第三步的 TLS 交握</small>

1. **DNS 查詢**：瀏覽器詢問 DNS 伺服器「`www.example.com` 的 IP 位址是多少」。DNS 只負責把網域名稱轉換成 IP 位址，跟加密沒有關係。
2. **TCP 連線**：瀏覽器連線到上一步得到的 IP 位址的 443 埠，建立一條連線。此時連線還沒有加密。
3. **TLS 交握**：瀏覽器和伺服器雙方協商要用哪個 TLS 版本與加密方式，並算出本次連線專用的對稱金鑰；之後伺服器會出示憑證，讓瀏覽器驗證伺服器的身分，驗證沒問題才會開始傳輸資料。**憑證只會用在這個步驟。**
4. **HTTP 傳輸**：瀏覽器送出要存取的資源網址、Cookie、表單等資料，伺服器回傳請求內容。這些資料都用第三步算出來的金鑰加密，憑證不再參與連線流程。

憑證是由公正的第三方（憑證機構，CA），經驗證程序，確認申請者實質控管這個網域後，所簽發的電子證明；證明「憑證中的公開金鑰，屬於這個網域的控管者」。伺服器裝上憑證，並持有相對應的私密金鑰，就能在連線時向瀏覽器證明自己的身分。

所以，憑證和網域的關係是這樣的：

- **憑證上記載了網域名稱**，CA 簽發前也必須驗證申請者確實控管這個網域（請參考〈[網域控管權驗證教學（1）](/tech-column-blog/domain-control-validation/)〉）。
- **但憑證是安裝在伺服器上的檔案**，不是 DNS 的一部分，也不會跟著網域一起「開通」。憑證要裝在「執行 TLS 交握」的機器上：可能是網站伺服器本身，也可能是伺服器前面的負載平衡器或 CDN。

常見的情況是：網站搬家到新主機、更改了 DNS 指向，卻忘了在新主機上安裝憑證；或者網站使用 CDN，瀏覽器實際連線的是 CDN 伺服器，所以看到的憑證是 CDN 上設定的憑證，而不是網站伺服器上的設定。要先確認「瀏覽器實際上是連線到哪一台機器、那台機器上裝了什麼憑證」後，再來判斷問題可能的原因。

## 二、TLS 1.3 交握的傳輸內容

TLS 1.3 是目前主流瀏覽器與伺服器優先使用的版本。一次完整的 TLS 1.3 交握內容如下：

![TLS 1.3 完整交握內容：瀏覽器送出明文的 ClientHello 訊息（支援的版本與加密套件、臨時公鑰、SNI、ALPN、是否要附 OCSP 回應訊息）；伺服器回覆明文的 ServerHello 訊息（選定的版本與加密套件、伺服器的臨時公鑰），雙方以 ECDHE 演算法算出本連線使用的對稱金鑰，之後的連線全程加密；伺服器接著送出 EncryptedExtensions、Certificate（用戶憑證＋中繼憑證，有 OCSP Stapling 時附上 OCSP 回應訊息）、CertificateVerify（使用私密金鑰對交握內容簽章）、Finished 訊息；瀏覽器驗證憑證鏈、憑證有效期、網域名稱、廢止狀態、憑證透明度紀錄與 CertificateVerify 簽章，驗證通過後送出 Finished 訊息，接著傳送加密的 HTTP 請求與回應；伺服器也會另外送出 NewSessionTicket 供下次連線使用。交握程序只需要一次往返](../../assets/tech-column/tls-handshake-and-certificate/tls13-handshake.svg)

<small>圖：TLS 1.3 交握的完整流程（省略了部分非必要的訊息與欄位）</small>

| **訊息** | **方向** | **加密** | **內容** |
| ---- | ---- | ---- | ---- |
| `ClientHello` | 瀏覽器 → 伺服器 | 否 | 瀏覽器支援的 TLS 版本與加密套件、本次連線專用的瀏覽器臨時公鑰（`key_share`）、欲連線的網域名稱（SNI）、想使用的 HTTP 版本（ALPN），以及請求伺服器附上 OCSP 回應訊息（`status_request`） |
| `ServerHello` | 伺服器 → 瀏覽器 | 否 | 伺服器選擇的 TLS 版本與加密套件、伺服器的臨時公鑰。雙方都拿到對方的臨時公鑰後，各自用「自己的臨時私鑰」和「對方的臨時公鑰」，算出相同的對稱金鑰（交握金鑰），之後的訊息全程加密 |
| `EncryptedExtensions` | 伺服器 → 瀏覽器 | 是 | 伺服器選擇的 HTTP 版本等其他設定 |
| `Certificate` | 伺服器 → 瀏覽器 | 是 | **伺服器的憑證鏈**：用戶憑證在第一張，後面接中繼憑證；有 OCSP Stapling 時，OCSP 回應訊息也會附在此次傳輸中 |
| `CertificateVerify` | 伺服器 → 瀏覽器 | 是 | 伺服器使用憑證所對應的**私密金鑰**，對到目前為止雙方的交握內容進行簽章 |
| `Finished` | 雙向 | 是 | 整段交握內容的驗證碼（HMAC），確認交握過程沒有被竄改 |
| `NewSessionTicket` | 伺服器 → 瀏覽器 | 是 | 交握完成後才送出的「Ticket」，下次連線時可以用來縮短交握流程 |

伺服器在一次回覆中，就送出了 `ServerHello` 到 `Finished` 的所有訊息；瀏覽器驗證無誤後送出自己的 `Finished` 訊息，緊接著就能送出 HTTP 請求。所以 TLS 1.3 的交握只需要**一次網路往返**（1-RTT），也就是資料從瀏覽器送到伺服器、再從伺服器送回來，一去一回算一次。

### 憑證的公開金鑰，不直接拿來加密傳輸資料

一個常見的誤解是：「瀏覽器使用憑證附的公開金鑰，把資料加密後傳送給伺服器」。在 TLS 1.3 協定中並不是這樣：

- **加密傳輸用的金鑰**：是一把雙方都相同的「對稱金鑰」，用於本次連線的加密和解密。雙方會先各自產生一組臨時金鑰對（公鑰＋私鑰），在 `ClientHello` 與 `ServerHello` 訊息中把臨時公鑰送給對方，再用「自己的臨時私鑰」和「對方的臨時公鑰」，以 ECDHE（橢圓曲線 Diffie-Hellman）算出相同的對稱金鑰。臨時私鑰和對稱金鑰都不會在網路上傳送，所以旁人即使看到兩把臨時公鑰也算不出來。臨時金鑰每次連線都不同，用完即丟。
- **憑證的公開金鑰**：只用來驗證伺服器送來的 `CertificateVerify` 簽章。如果瀏覽器能用憑證的公鑰，成功驗證伺服器使用私鑰做的簽章，就代表伺服器確實持有這張憑證所對應的私密金鑰，而不是拿別人的憑證來冒充。憑證的公開金鑰只拿來驗證伺服器身分。

這樣設計的好處是：如果有人側錄加密連線的內容，即使日後偷到伺服器的私密金鑰，也無法解開過去側錄的內容，這種機制被稱為「前向保密」（Forward Secrecy）。早期的 TLS 版本（到 TLS 1.2 為止）還有一種 RSA 金鑰交換的方法：客戶端使用憑證的公開金鑰加密 Pre-Master Secret 金鑰後傳給伺服器，然後雙方再利用相同的 Pre-Master Secret 算出連線加密要用的對稱金鑰。攻擊者只要日後偷到伺服器的私密金鑰，就能解開憑證公鑰加密內容，獲得 Pre-Master Secret，進而算出對稱金鑰。所以此方法沒有前向保密機制，TLS 1.3 已移除了這個方法。

換句話說，**憑證在交握過程中只用來「證明身分」**：讓瀏覽器確認眼前這台伺服器，真的是由 `www.example.com` 網域的控管者所建立，而不是攔截連線的第三者。

### 瀏覽器收到憑證後，會檢查哪些項目？

收到 `Certificate` 與 `CertificateVerify` 訊息後，瀏覽器會做以下檢查，其中一項不通過就會中止連線：

- **憑證鏈與是否受信賴**：從用戶憑證開始，層層向上驗證簽章，最後要串鏈到瀏覽器或作業系統信任庫中的根憑證。
- **憑證有效期**：檢查的時間點要在憑證的有效期內。注意這裡使用的是**使用者電腦的時鐘**。
- **網域名稱**：網址列上的網域名稱，要符合憑證「主體別名」（SAN）欄位中的其中一個名稱（或者萬用字元名稱）。現代瀏覽器不看憑證主體中的一般名稱（CN）。
- **用途**：憑證的擴充金鑰使用方法（Extended Key Usage）須包含「伺服器驗證」（`serverAuth`）。
- **廢止狀態**：這張憑證有沒有被 CA 廢止（請見第五節）。
- **憑證透明度**：Chrome 與 Safari 等瀏覽器，要求公開信賴的憑證必須附上憑證透明度紀錄系統（CT Logs）發出的時戳證明（SCT）。常見的做法是 CA 在簽發前先將預簽憑證上傳至 CT Logs，再把取得的時戳證明放進憑證中。
- **伺服器的簽章**：`CertificateVerify` 的簽章（伺服器的私鑰簽章）要能用憑證的公開金鑰驗證成功。

### TLS 1.2 有什麼不同？

TLS 1.2 協定仍然被許多伺服器與舊裝置使用。它和 TLS 1.3 的主要差異如下：

| **項目** | **TLS 1.2** | **TLS 1.3** |
| ---- | ---- | ---- |
| 交握的往返次數 | 2 次 | 1 次 |
| 憑證是否被加密傳送 | 否，網路上的第三者看得到伺服器送出的憑證 | 是，於 `ServerHello` 之後的加密訊息傳送憑證 |
| 伺服器證明擁有私鑰的方式 | 使用私密金鑰簽署 `ServerKeyExchange` 中的金鑰交換參數（使用 ECDHE 算出對稱金鑰時） | 傳送 `CertificateVerify` 簽章訊息 |
| OCSP Stapling（裝訂）資訊放在哪個訊息傳送 | 獨立的 `CertificateStatus` 訊息 | 跟網站憑證一起附在 `Certificate` 訊息中 |
| 恢復先前協商的加密連線 | 使用 Session ID 或 Session Ticket | 使用 `NewSessionTicket` 傳輸訊息發放的 Ticket（PSK）恢復加密連線，可搭配 0-RTT 機制 |

![TLS 1.2 與 TLS 1.3 的網路往返次數比較。第一次連線：TLS 1.2 依序為 TCP 連線 1 次、TLS 交握 2 次、HTTP 傳輸 1 次，共 4 次往返，憑證以明文傳送；TLS 1.3 的 TLS 交握只要 1 次，共 3 次往返，憑證加密傳送。再次連線：TLS 1.2 使用 Session ID 或 Session Ticket 恢復連線，共 3 次往返；TLS 1.3 使用 Ticket 與 0-RTT，HTTP 請求跟著 ClientHello 一起送出，共 2 次往返；兩者都不必再送憑證](../../assets/tech-column/tls-handshake-and-certificate/tls12-vs-tls13.svg)

<small>圖：TLS 1.2 與 TLS 1.3 在第一次連線、再次連線時的往返次數比較</small>

至於更舊的 TLS 1.0 與 1.1 協定，主流瀏覽器已在 2020 年停用，伺服器也不應該再使用。

## 三、HTTPS 加密連線哪些看得到，哪些看不到？

「使用 HTTPS 加密連線，別人就完全看不到我在做什麼」的說法並不完全準確。能經手或監看網路流量的人（例如公司網管、公共 Wi-Fi 的管理者、電信業者），可以看到和看不到的內容如下：

| **項目** | **旁人看得到嗎？** | **說明** |
| ---- | ---- | ---- |
| 伺服器的 IP 位址與埠號 | 看得到 | 封包送達目的地的必要資訊，無法加密 |
| 網域名稱 | 通常看得到 | `ClientHello` 訊息中用來指定連線網站的 SNI 是明文；DNS 查詢若沒有加密也可藉由查詢內容得知。當網站伺服器與瀏覽器都支援 ECH（Encrypted Client Hello）加密時，SNI 內容才會被加密 |
| 伺服器的憑證 | TLS 1.2 看得到，TLS 1.3 看不到 | TLS 1.3 的 `Certificate` 訊息是加密的 |
| 網址的路徑與查詢字串 | 看不到 | 例如 `/account?id=123`，屬於 HTTP 請求的一部分，已加密 |
| Cookie、表單、帳號密碼 | 看不到 | 同上 |
| 網頁內容 | 看不到 | 但傳輸量與時間點可以被觀測 |

所以，HTTPS 加密連線保護的是「傳輸內容」與「在網站上的行為」，不會隱藏「連線到哪個網站」。

## 四、連線各階段的失敗會發生什麼事？

當使用者回報「網站打不開」時，首先要確認失敗是發生在哪個連線階段。不同階段的連線失敗，瀏覽器顯示的錯誤訊息也不同，**跟憑證有關的只有其中一個連線階段**：

![連線各階段失敗時的常見原因與 Chrome 錯誤代碼：一、DNS 查詢失敗（ERR_NAME_NOT_RESOLVED），與憑證無關；二、TCP 連線失敗（ERR_CONNECTION_REFUSED、ERR_CONNECTION_TIMED_OUT），與憑證無關；三、TLS 交握中的 TLS 協商失敗（ERR_SSL_VERSION_OR_CIPHER_MISMATCH、ERR_SSL_PROTOCOL_ERROR），屬於伺服器的 TLS 設定問題；四、TLS 交握中的憑證驗證失敗（NET::ERR_CERT_DATE_INVALID、COMMON_NAME_INVALID、AUTHORITY_INVALID、REVOKED），會出現「你的連線不是私人連線」警告頁，與憑證有關；五、加密傳輸階段的混合內容或網站程式錯誤，多半與憑證無關](../../assets/tech-column/tls-handshake-and-certificate/handshake-failure-points.svg)

<small>圖：連線在各階段失敗時，Chrome 顯示的錯誤代碼（使用同核心的 Edge 也相同，其他瀏覽器的顯示訊息則略有不同）</small>

### TLS 交握之前就連線失敗：跟憑證無關

- **DNS 查詢失敗**（`ERR_NAME_NOT_RESOLVED`）：網域（網站）沒有設定 DNS 的 A/AAAA 紀錄、DNS 設定錯誤，或者網域到期了。
- **TCP 連線失敗**（`ERR_CONNECTION_REFUSED`、`ERR_CONNECTION_TIMED_OUT`）：伺服器沒有開啟 443 埠、防火牆擋住了，或伺服器沒有回應。

這兩種情況連 TLS 交握都還沒開始，憑證連出場的機會都沒有，所以換憑證也不會有改善。

### TLS 協商失敗：伺服器設定問題

- **`ERR_SSL_VERSION_OR_CIPHER_MISMATCH`**：瀏覽器與伺服器找不到雙方都支援的 TLS 版本或加密套件。常見於只支援 TLS 1.0／1.1 的老舊伺服器或設備。若伺服器沒有套用連線網域的 SSL／TLS 設定，也可能出現這個錯誤。
- **`ERR_SSL_PROTOCOL_ERROR`**：伺服器的回應不符合 TLS 協定，例如 443 埠上跑的其實是沒有加密的 HTTP 或其他服務，或者伺服器的 TLS 設定有誤。

這一類錯誤發生在 TLS 交握的 `ClientHello`／`ServerHello` 訊息階段，需要從伺服器的 TLS 版本、加密套件與憑證繫結等設定著手。

### 憑證驗證失敗：「你的連線不是私人連線」

憑證被送到瀏覽器，瀏覽器驗證卻沒有通過時，Chrome 就會顯示「你的連線不是私人連線」警告頁，Firefox 也會顯示類似的安全性風險警告頁。頁面上的錯誤代碼會告訴您是哪一項檢查失敗：

| **Chrome／Edge** | **Firefox** | **意思** | **常見原因** |
| ---- | ---- | ---- | ---- |
| `NET::ERR_CERT_DATE_INVALID` | `SEC_ERROR_EXPIRED_CERTIFICATE` | 不在憑證有效期內 | 憑證過期、新憑證安裝了但還沒生效（例如忘了重新啟動服務）、**使用者電腦的時鐘錯誤** |
| `NET::ERR_CERT_COMMON_NAME_INVALID` | `SSL_ERROR_BAD_CERT_DOMAIN` | 網域名稱不符 | 使用者連線到 `example.com`，伺服器卻送出只記載 `www.example.com` 的憑證；同一台伺服器有多個網站，但沒有設定 SNI 伺服器名稱指示，送錯了憑證 |
| `NET::ERR_CERT_AUTHORITY_INVALID` | `SEC_ERROR_UNKNOWN_ISSUER` | 不受信任 | 自簽憑證或企業內部 CA 簽發的憑證、伺服器少裝了中繼憑證、**防毒軟體或公司 Proxy 攔截並替換了憑證** |
| `NET::ERR_CERT_REVOKED` | `SEC_ERROR_REVOKED_CERTIFICATE` | 憑證已被廢止 | CA 已廢止這張憑證，例如金鑰外洩／遭破解或申請人要求廢止 |

錯誤排除的小技巧：

- **只有特定使用者出錯**時，先懷疑客戶端：電腦時鐘不準、防毒軟體的「HTTPS 掃描」或公司網路的 TLS 檢查替換了憑證（此時憑證的簽發者會是防毒軟體或公司的名稱）、裝置太舊而憑證信任庫裡沒有新的根憑證。
- **只有手機或應用程式出錯、電腦版瀏覽器卻正常**時，先懷疑中繼憑證是否沒裝，請參考〈[憑證鏈是什麼，不裝不行嗎？](/tech-column-blog/what-is-cert-chain/)〉第七節。
- 網站如果啟用了 HSTS（HTTP Strict Transport Security）連線，瀏覽器在憑證錯誤時**不會提供「繼續前往」的選項**，使用者會完全無法進入網站。

### 伺服器要求客戶端出示憑證時

有些系統（例如電子公文、網路銀行的企業端）在交握時，還會要求**客戶端**也出示憑證，這被稱為雙向 TLS（mTLS）。此時伺服器會在交握中多送一個 `CertificateRequest`，瀏覽器或應用程式要送出自己的憑證並簽章；客戶端憑證不符合 mTLS 要求時，Chrome 會顯示 `ERR_BAD_SSL_CLIENT_AUTH_CERT`。相關的案例請參考〈[公開信賴的 SSL/TLS 憑證將不再包含用戶端驗證，電子公文交換系統的憑證該怎麼辦？](/tech-column-blog/clientauth-eku-removal/)〉。

### TLS 交握失敗時，伺服器那邊看得到什麼？

TLS 交握失敗時，發現問題的那一方通常會送出一個 TLS「警告」（alert）訊息說明原因，然後直接中斷連線，**網站通常不會收到 HTTP 請求**。所以：

- **網站的存取紀錄（access log）不會有這次連線**。客戶回報說網站「打不開」，但網站 log 卻查不到任何紀錄，就有可能是 TLS 交握失敗。
- Windows Server（IIS）上，TLS 交握失敗會記錄在「事件檢視器」→「Windows 記錄」→「系統」中，來源為 **Schannel** 的事件，常見的有：
  - **36874**：客戶端要求的 TLS 版本或加密套件，伺服器都不支援。
  - **36887**：收到客戶端送來的嚴重警告（fatal alert），訊息中的數字就是警告代碼，例如 `48`（unknown_ca，客戶端不信賴憑證簽發者）、`46`（certificate_unknown）、`42`（bad_certificate）。
  - **36888**：伺服器自己產生了嚴重警告（fatal alert），也就是由伺服器這一端中止 TLS 交握程序。

  不過，網路上的探測掃描程式也會不斷嘗試各種舊協定的連線，讓伺服器的連線日誌大量產生這類事件，請搭配發生時間與客戶回報的資訊進行判讀，不要馬上認定憑證有問題。
- 要直接觀察伺服器的 TLS 交握過程，可以使用 `openssl s_client -connect www.example.com:443 -servername www.example.com` 模擬連線，失敗時會顯示錯誤原因。

### TLS 交握成功後，網址列還是顯示「不安全」

TLS 交握成功之後的問題，多半與憑證無關。最常見的是網頁有**混合內容**（Mixed Content）：在 HTTPS 網頁裡用 `http://` 載入了圖片、程式或 CSS 檔案，瀏覽器會封鎖這類 `http://` 資源內容，或者在網址列顯示警告。解決方法是把網頁中的資源網址改用 `https://` 連線，而不是更換憑證。

## 五、OCSP、OCSP Stapling 與 CRL，在哪個階段介入？

憑證在有效期間內，也可能因為私密金鑰外洩／遭破解、憑證資料有誤等原因被 CA 廢止。客戶端要知道一張憑證有沒有被廢止，有以下幾種檢查方式；這些檢查都發生在**TLS 交握「驗證憑證」這一步**，或者在連線之前的背景作業中：

![四種廢止檢查方式的時間點：一、瀏覽器內建憑證廢止清單（Chrome、Edge 的 CRLSet，Firefox 的 CRLite）：瀏覽器廠商收集各 CA 發布的 CRL 並定期推送到客戶端，瀏覽器在驗證憑證時只查詢瀏覽器儲存的廢止清單，不增加連線時間、不洩漏造訪紀錄；二、OCSP Stapling：伺服器事先向 CA 取得 OCSP 回應訊息並暫存起來，交握時跟憑證一起附在 Certificate 訊息中，瀏覽器只要驗證 CA 的簽章，不必另外連線；三、客戶端自己查詢 OCSP：驗證憑證時先暫停並連到 CA 的 OCSP 伺服器詢問這張憑證的廢止狀態，多一次連線，CA 也會知道使用者造訪了哪個網站，目前主流瀏覽器大多已不再這樣做；四、客戶端下載 CRL：CA 定期發布 CRL，驗證憑證時下載或讀取快取紀錄中的 CRL 比對序號，第一次下載會比較慢，網址被擋住時會等到逾時，常見於 Windows 上的應用程式](../../assets/tech-column/tls-handshake-and-certificate/revocation-check-timing.svg)

<small>圖：四種廢止檢查方式，分別在連線前後的哪個時間點運作</small>

### 傳統的兩種方式：CRL 與 OCSP

- **[憑證廢止清冊](/glossary/certificate-revocation-list/)（CRL）**：CA 會定期發布 CRL 檔案，檔案內記載已廢止憑證的序號清單。CRL 檔案的下載網址被列在憑證的「CRL 發佈點」欄位。客戶端程式在驗證憑證時會下載這份清單檔案（或使用快取紀錄），檢查憑證的序號有沒有列在裡面。
- **[線上憑證狀態協定](/glossary/online-certificate-status-protocol/)（OCSP）**：客戶端在驗證憑證時，先暫停下來連到 CA 的 OCSP 伺服器，並詢問「這一張」憑證的廢止狀態，得到 OCSP 回應訊息後再繼續進行 TLS 交握程序。OCSP 伺服器的網址被列在憑證的「授權資訊存取」（AIA）欄位。

這兩種方式都會讓客戶端在 TLS 交握過程中**多一次對外連線**，如果 CA 的伺服器回應緩慢或者連不上時，TLS 交握程序就會跟著變慢。此外，OCSP 查詢會讓 CA 知道「有人正在造訪這個網站」，會有隱私上的疑慮。而且多數客戶端採取「軟性失敗」（soft-fail）機制：查不到憑證的廢止狀態就當作沒問題、繼續連線，所以攻擊者只要擋住 OCSP 查詢，檢查就形同虛設。

### OCSP Stapling（OCSP 裝訂）：由伺服器代為查詢憑證廢止狀態

[OCSP Stapling](/glossary/ocsp-stapling/) 把查詢的工作改由伺服器負責：

1. **連線之前**：伺服器會定期向 CA 的 OCSP 伺服器取得「自己這張憑證」的廢止狀態回應訊息，並暫存起來。OCSP 回應訊息附有 CA 的簽章與有效期限，伺服器無法竄改。
2. **TLS 交握時**：瀏覽器在 `ClientHello` 訊息中以 `status_request` 表示「請附上 OCSP 回應訊息」，伺服器就會把暫存的 OCSP 回應訊息附在 `Certificate` 訊息中（TLS 1.2 是獨立的 `CertificateStatus` 訊息），跟憑證一起回傳給瀏覽器。
3. **驗證憑證時**：瀏覽器只要驗證 OCSP 回應訊息上 CA 的簽章與有效期限，不必另外連線。

IIS 在一般的 HTTPS 繫結上，預設就會自動執行 OCSP Stapling；但繫結若勾選了「需要伺服器名稱指示」（SNI）或使用集中式憑證存放區，則預設不啟用，需要另外修改登錄檔（EnableOcspStaplingForSni）才能使用。Nginx（`ssl_stapling`）、Apache（`SSLUseStapling`）則需要手動啟用。不過，OCSP Stapling 有一個前提：**憑證需要記載 OCSP 伺服器的網址**。這也是近年改變最大的地方。

### 現況：OCSP 逐漸退場，瀏覽器改用內建的廢止清單

- **規範上**：CA/Browser Forum 於 2023 年通過 SC-063 投票案，決定自 2024 年 3 月 15 日起，CA 必須發布 CRL，OCSP 則改為選擇性提供。目前《TLS Baseline Requirements》[第 4.10.2 節](/server-cert-br/4-10-2/)要求 CA 營運「CRL 及其選擇提供的 OCSP 功能」，於[第 4.9.7 節](/server-cert-br/4-9-7/)規定 CRL 的發布頻率，而用戶憑證 AIA 欄位中列出 OCSP 網址的強制性為「**得（MAY）**」（[第 7.1.2.7.7 節](/server-cert-br/7-1-2-7-7/)）。
- **CA 的動作**：Let's Encrypt 於 2025 年 5 月起不再於新憑證中加入 OCSP 網址，並於 2025 年 8 月 6 日關閉 OCSP 服務，改為只發布 CRL 檔案。其他 CA 是否繼續提供 OCSP 查詢，依各家而定。
- **瀏覽器的動作**：
  - **Chrome、Edge**：平時不會在連線時查詢 OCSP 或 CRL，而是使用 **CRLSet**：由 Google 收集各 CA 的 CRL，整理後在背景定期推送至使用者的瀏覽器。
  - **Firefox**：自 Firefox 137 起在桌面版啟用 **CRLite**，把所有公開信賴憑證的廢止狀態壓縮成很小的資料，定期在背景更新；Firefox 142 起，驗證 DV 憑證時不再查詢 OCSP 伺服器。
  - **Safari／Apple 裝置**：同樣由 Apple 彙整各 CA 的憑證廢止資訊，定期推送到裝置上。

也就是說，對主流瀏覽器而言，**憑證廢止檢查已經變成「查詢本機儲存的廢止清單」**，於 TLS 交握的驗證步驟中完成，而且幾乎不增加連線時間。如果憑證沒有記載 OCSP 網址，伺服器自然也無法做 OCSP Stapling；Nginx 可能會在設定 OCSP Stapling 時出現 `"ssl_stapling" ignored, no OCSP responder URL in the certificate` 的警告，此時把 `ssl_stapling` 設定拿掉即可，不影響瀏覽器上的憑證廢止檢查。

### 瀏覽器以外的程式，仍可能進行線上檢查

瀏覽器以外的客戶端程式就不一定了。例如 Windows 上許多應用程式使用作業系統的憑證驗證功能，會在驗證時連到憑證的 CRL 或 OCSP 網址下載廢止資訊；Windows 內建的 `curl.exe` 預設也會做廢止檢查。如果這類程式所在的網路**擋住了 CA 的 CRL 下載網址或 OCSP 伺服器網址**，就可能出現「連線要等好幾秒」甚至「無法檢查憑證廢止狀態」的錯誤。企業內部的伺服器要呼叫外部 API 時，記得在防火牆開放憑證所列的 CRL 與 OCSP 網址。

### 怎麼確認自己的憑證和伺服器？

- **憑證有沒有 OCSP 與 CRL 網址**：在 Windows 上點兩下憑證檔，於「詳細資料」頁籤查看「授權資訊存取」與「CRL 發佈點」；或者用 openssl 指令：

  ```bash
  openssl x509 -in server.cer -noout -ocsp_uri
  openssl x509 -in server.cer -noout -ext crlDistributionPoints
  ```

  如果第一行沒有輸出，代表憑證裡沒有 OCSP 網址。

- **伺服器是否提供 OCSP Stapling 功能**：

  ```bash
  openssl s_client -connect www.example.com:443 -servername www.example.com -status </dev/null
  ```

  如果輸出中出現 `OCSP Response Status: successful` 與 `Cert Status: good`，代表伺服器有附上 OCSP 回應訊息；如果出現 `OCSP response: no response sent`，代表沒有。

  *於 Windows 命令提示字元中操作，請把上面指令的 `</dev/null` 改成 `< NUL`。*

## 六、裝了憑證，網站會變慢嗎？

使用 HTTPS 加密連線，一定會多一點執行成本，但在現代軟硬體的進步下，通常會感覺不出來；如果網站連線真的有明顯變慢，多半是設定上的因素，而不是憑證本身。

### 多出來的執行成本在哪裡？

![從建立新連線到接收到第一個網頁回應的網路往返次數：不加密的 HTTP 需要 2 次；HTTPS 搭配 TLS 1.2 需要 4 次；HTTPS 搭配 TLS 1.3 需要 3 次；TLS 1.3 恢復連線且伺服器啟用 0-RTT 機制時需要 2 次；HTTP/3（QUIC）協定把傳輸連線與 TLS 合併成一次，共 2 次。一次網路往返的花費時間取決於伺服器的實體位置，連線到國內約數毫秒到數十毫秒，連線到國外可能超過 100 毫秒；已建立好的連線設定可重複使用，TLS 交握只會在建立新連線時發生](../../assets/tech-column/tls-handshake-and-certificate/handshake-round-trips.svg)

<small>圖：建立一條新連線，到收到第一個網頁回應需要的網路往返次數</small>

- **與伺服器之間的網路往返**：這是連線主要的執行成本。TLS 1.3 的交握比不加密的 HTTP 多一次往返，TLS 1.2 則多兩次。連線到國內的伺服器，一次往返通常只有數毫秒到數十毫秒。
- **只在首次建立連線時發生**：瀏覽器會重複使用已建立的連線（keep-alive），HTTP/2 還能在同一條連線上同時傳很多檔案，所以不是每張圖片、每個頁面都要重新跑交握程序。再次造訪網站時，還可以用上次拿到的 Ticket 恢復連線，省去驗證憑證與簽章的工作。
- **運算與流量**：現代 CPU 都有內建 AES 加密的硬體加速功能，讓加解密的負擔變小。Google 在 2010 年將 Gmail 全面改用 HTTPS 後公開表示，TLS 只占前端伺服器不到 1% 的 CPU 負載、每條連線用不到 10 KB 的記憶體，網路流量也增加不到 2%。憑證鏈通常只有數 KB，而且每條連線只須送一次憑證做驗證。
- **HTTPS 反而會更快**：主流瀏覽器只在 HTTPS 連線上支援 HTTP/2 與 HTTP/3 協定，這兩者的傳送效率都比 HTTP/1.1 還高（因為 HTTP/1.1 使用的技術比較舊）。換句話說，不裝憑證，就無法使用高效能的現代協定。

### 真的變慢時，常見的原因

1. **漏裝中繼憑證**：電腦版瀏覽器會自己依 AIA 網址下載中繼憑證來補齊憑證鏈，等於交握過程中又多了一次對外下載；而手機 App 與應用程式則會直接顯示連線失敗。請參考〈[憑證鏈是什麼，不裝不行嗎？](/tech-column-blog/what-is-cert-chain/)〉。
2. **伺服器沒有支援 TLS 1.3**：只支援 TLS 1.2 時，每次建立新連線都要多一次網路往返。Windows Server 2022 以後（含 2022）的 IIS、近年版本的 Nginx 與 Apache 都支援 TLS 1.3；Windows Server 2019 以前的 IIS 則不支援，最高只到 TLS 1.2。
3. **沒有重複使用已建立的連線**：伺服器或負載平衡器關閉了 keep-alive，或者連線逾時設得太短，每個 HTTP 請求都要重新建立連線與 TLS 交握。
4. **無法恢復已建立的連線**：當網站有多台伺服器做負載平衡，伺服器之間也設定成不共用工作階段快取或 Ticket 金鑰；這時使用者如果在下一次連線被分配到別台伺服器的話，就會無法恢復已建立的連線，只能重新執行完整的 TLS 交握。可以從 SSL Labs 檢測報告中的「Session resumption」一項做確認。
5. **轉址太多次**：例如 `http://example.com` → `https://example.com` → `https://www.example.com`，每一次轉址都可能要建立新的連線。建議一次就轉到最終網址，並考慮啟用 HSTS，讓瀏覽器之後直接使用 HTTPS 連線。
6. **憑證鏈送太多**：多送了根憑證或用不到的中繼憑證，會讓 `Certificate` 訊息變大；超過 TCP 初始連線一次能送的量（約 14 KB）時，就要多等一次往返。ECC 憑證的金鑰與簽章比 RSA 小，伺服器做簽章的速度也比較快。
7. **客戶端線上檢查憑證廢止狀態被擋住**：如第五節所述，Windows 上的應用程式可能會因為連不到 CRL 或 OCSP 網址而等到逾時。
8. **客戶端的防毒軟體或公司 Proxy**：它們會攔截並重新加密 HTTPS 連線，額外的處理時間也會被算在「網站變慢」上。

### 怎麼量測 TLS 交握花了多少時間？

- **瀏覽器的開發人員工具**：先關閉所有無痕視窗，再開啟一個新的無痕視窗，按 F12 切到 Network 分頁後，才輸入網址連線。點選網頁本身的請求（如果有兩個同名的請求，請選第二個），在 Timing 的「Connection start」中，可以看到 `Initial connection`（建立連線，包含 TCP 連線與 TLS 交握）與其中的 `SSL`（TLS 交握）各花了多少時間。這兩項只有在建立新連線時才會出現；如果是重新整理網頁，瀏覽器會重複使用已建立的連線，就看不到這兩項，這也代表沒有重新進行 TLS 交握。

  ![Chrome 開發人員工具的 Network 分頁，標示三個重點：一、在左側清單點選網頁的請求 tls.brdesk.tw；二、切換到 Timing 頁籤；三、在 Connection start 區塊查看 Initial connection 為 120.31 ms，是 TCP 連線加上 TLS 交握的時間，其中 SSL 為 63.78 ms，是 TLS 交握的時間。整個請求共花費 204.57 ms](../../assets/tech-column/tls-handshake-and-certificate/devtools-timing-ssl.png)

  <small>圖：以本站首頁為例，在 Chrome 開發人員工具查看 TLS 交握時間。清單中有兩個同名的請求時，第一個是瀏覽器把 `http://` 自動改成 `https://` 的轉址，請點選第二個</small>

- **curl 指令**：

  ```bash
  curl -o /dev/null -s -w "DNS 查詢：%{time_namelookup}\nTCP 連線：%{time_connect}\nTLS 交握完成：%{time_appconnect}\n第一個位元組：%{time_starttransfer}\n總計：%{time_total}\n" https://www.example.com/
  ```

  Windows 10 以後的版本已內建 curl，在命令提示字元或 PowerShell 中請改用以下指令：

  ```bash
  curl.exe -o NUL -s -w "DNS: %{time_namelookup}\nTCP: %{time_connect}\nTLS: %{time_appconnect}\nFirst byte: %{time_starttransfer}\nTotal: %{time_total}\n" https://www.example.com/
  ```

  每一項都是「從連線開始到該階段完成」的累計秒數，所以 TLS 交握本身花費的時間，是「TLS 交握完成」減去「TCP 連線」（Windows 版指令則是 `TLS` 減去 `TCP`）。如果交握只占總時間的一小部分，慢的就是伺服器產生網頁的速度或網頁本身，而不是憑證。

<aside class="column-callout">
<p class="column-callout-title">快速總結「裝了憑證網站變慢」疑問</p>
<p>憑證只在建立連線時用來證明網站的身分，傳送網頁資料時並不會使用到憑證；建立加密連線所增加的時間成本，在新版的 TLS 1.3 中通常只有一次網路往返，而且建立完成的連線可以重複使用。若感覺明顯變慢，建議先確認伺服器是否已安裝中繼憑證、是否支援 TLS 1.3，以及是否有過多的轉址，並用瀏覽器的開發人員工具確認連線時間在哪個階段花費最多。</p>
</aside>

## 重點整理

- 憑證不是網域或 DNS 的附加功能，而是安裝在網站伺服器、負載平衡器或 CDN 上的檔案，只在 TLS 交握時發揮作用。
- TLS 1.3 交握只需要一次往返；憑證放在加密的 `Certificate` 訊息中送出，之後伺服器再用私鑰對交握內容簽章，放在 `CertificateVerify` 訊息中送出，讓瀏覽器驗證身分。加密資料用的金鑰是雙方使用 ECDHE 臨時算出來的，並不是使用憑證的公開金鑰。
- 連線失敗時，先看錯誤代碼判斷連線在哪階段失敗：DNS、TCP 階段的錯誤跟憑證無關；`ERR_SSL_VERSION_OR_CIPHER_MISMATCH` 是伺服器的 TLS 設定問題；`NET::ERR_CERT_` 開頭的錯誤才是憑證驗證失敗。
- TLS 交握失敗時不會送出 HTTP 請求，伺服器的網站存取紀錄會查不到失敗記錄；IIS 可查看事件檢視器中的 Schannel 事件。
- 憑證廢止檢查發生在 TLS 交握中的「驗證憑證」這一步。主流瀏覽器已改用 CRLSet、CRLite 等內建清單，大多不再線上查詢 OCSP；OCSP 已改為選擇性，若憑證沒有 OCSP 網址，伺服器也無法進行 OCSP Stapling。
- 裝了憑證通常感覺不出來變慢；真的變慢時，先檢查是否有漏裝中繼憑證、伺服器是否支援 TLS 1.3 連線、TLS 連線是否能重複使用或恢復先前狀態，以及有沒有過多的轉址。

## 參考資料

- [RFC 9846：The Transport Layer Security (TLS) Protocol Version 1.3](https://www.rfc-editor.org/rfc/rfc9846.html)
- [RFC 5246：The Transport Layer Security (TLS) Protocol Version 1.2](https://www.rfc-editor.org/rfc/rfc5246.html)
- [CA/Browser Forum《TLS Baseline Requirements》第 4.9.7 節（本站翻譯）](/server-cert-br/4-9-7/)
- [CA/Browser Forum《TLS Baseline Requirements》第 4.10.2 節（本站翻譯）](/server-cert-br/4-10-2/)
- [CA/Browser Forum《TLS Baseline Requirements》第 7.1.2.7.7 節（本站翻譯）](/server-cert-br/7-1-2-7-7/)
- [CA/Browser Forum：Ballot SC-063 v4: Make OCSP Optional, Require CRLs, and Incentivize Automation](https://cabforum.org/2023/07/14/ballot-sc063v4-make-ocsp-optional-require-crls-and-incentivize-automation/)
- [Let's Encrypt：OCSP Service Has Reached End of Life](https://letsencrypt.org/2025/08/06/ocsp-service-has-reached-end-of-life/)
- [The Chromium Projects：CRLSets](https://www.chromium.org/Home/chromium-security/crlsets/)
- [Mozilla Hacks：CRLite: Fast, private, and comprehensive certificate revocation checking in Firefox](https://hacks.mozilla.org/2025/08/crlite-fast-private-and-comprehensive-certificate-revocation-checking-in-firefox/)
- [ImperialViolet：Overclocking SSL](https://www.imperialviolet.org/2010/06/25/overclocking-ssl.html)
- [Is TLS Fast Yet?](https://istlsfastyet.com/)
- [Microsoft Learn：TLS/SSL alert protocol and the alert codes](https://learn.microsoft.com/en-us/archive/blogs/kaushal/ssltls-alert-protocol-the-alert-codes)
- [nginx：Module ngx_http_ssl_module](https://nginx.org/en/docs/http/ngx_http_ssl_module.html)
