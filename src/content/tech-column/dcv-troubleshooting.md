---
slug: dcv-troubleshooting
title: "網域控管權驗證教學（4）：驗證失敗怎麼辦？CAA、SERVFAIL、DNSSEC 與多視角佐證的錯誤排解"
description: "網域控管權驗證一直不過？本文整理 HTTP 檔案驗證與 DNS TXT 驗證的常見失敗原因，並說明 CAA 紀錄阻擋簽發、SERVFAIL 與 DNSSEC 設定錯誤、多視角簽發佐證（MPIC）法定數量不足、DNS 逾時等錯誤的意義與處理方式。"
keywords: ["網域控管權驗證失敗", "CAA", "SERVFAIL", "DNSSEC", "MPIC"]
published: 2026-12-13
series: "網域控管權驗證教學"
series_order: 4
---

<aside class="column-callout">
<p class="column-callout-title">閱讀須知</p>
<p>本篇是「網域控管權驗證教學」系列的第 4 篇。每家 CA 回報錯誤的方式與文字表達各有不同，有的寄送英文通知信，有的顯示在申請單購買頁面。本文依錯誤的成因分類，請對照 CA 提供的錯誤訊息關鍵字找到對應的段落。</p>
</aside>

照著前幾篇教學設定 HTTP 驗證檔或 TXT 紀錄，CA 卻一直回報驗證失敗，或遲遲沒有核發憑證，該從哪裡查起？

## 一、先檢查這幾件事

不論使用哪一種驗證方法，請先確認：

- **驗證值是否為最新的**：如果曾經重新申請、修改申請單，或請 CA 重新產生驗證值，舊的驗證值就失效了，請改用最新的通知信內容。
- **驗證值是否過期**：驗證值都有使用期限（最長 30 天），過期就要請 CA 重新產生。
- **每個網域名稱都要完成驗證**：多網域憑證上的每一個網域名稱都要通過驗證；只要有一個沒過，整張憑證就無法核發。
- **讓 CA 知道您設定好了**：有些 CA 會自動定期檢查，有些要您在申請單頁面按下「驗證」或回信通知。

## 二、HTTP 檔案驗證常見的失敗原因

請先用[第 2 篇的自我檢測方法](/tech-column-blog/dcv-http-file/)，從公司外部網路瀏覽驗證檔，再依看到的結果對照下表：

| **看到的結果** | **常見原因** | **處理方式** |
| ---- | ---- | ---- |
| 404 找不到網頁 | 路徑或檔名錯誤（例如 `.txt.txt`）、放錯站台、80 與 443 各自使用不同的網站根目錄 | 對照[正確的驗證網址](/tech-column-blog/dcv-http-file/)做檢查；確認 http 或 https 兩個網址其中之一可以顯示驗證檔內容 |
| 403 禁止存取 | Nginx 封鎖隱藏目錄、檔案權限不足、WAF 阻擋 | 調整 `.well-known` 目錄／資料夾的權限、加上例外規則 |
| 有顯示網頁，但不是驗證值 | 網站程式攔截找不到的網址，改顯示首頁或自訂錯誤頁（狀態碼仍是 200）| 替 `/.well-known/pki-validation/` 設定例外 |
| 被導向登入頁或其他網址 | 網站設成強制登入、導向其他網域或自訂連接埠 | 替 `/.well-known/pki-validation/` 設定例外 |
| 連不上、逾時 | 防火牆沒開 80／443 或者只允許台灣 IP | 驗證期間要開放國外 IP 連線 |
| 時好時壞 | 負載平衡器後面有好幾台伺服器主機，只有其中一台放了驗證檔 | 每一台伺服器主機都要放驗證檔 |

最後一種情況特別容易忽略。網站如果架在負載平衡器後面，或用了依地區分流的 GeoDNS、多機房架構，CA 和世界各地的遠端網路視角可能會各自連到不同的伺服器。驗證檔案必須放在**每一台**對外提供服務的伺服器主機上。

## 三、DNS TXT 驗證的常見失敗原因

請先用[第 3 篇的自我檢測方法](/tech-column-blog/dcv-dns-txt/)，透過公開 DNS 查詢 TXT 紀錄：

- **查詢結果完全沒有驗證值**：
  - 改錯了後台：網域的 DNS 代管不是在您改的那家服務商，請查詢 NS 紀錄確認。
  - 名稱設錯：名稱欄位連網域也輸入進去了，變成 `www.example.com.example.com`；或設成 CA 不接受的名稱。
  - 改到僅供內部網路查詢的 DNS：CA 只能檢查網際網路上的公開 DNS。
- **有時查得到、有時查不到**：網域可能有好幾台名稱伺服器，彼此還沒同步。請等候同步完成，或者向 DNS 服務商確認。
- **驗證值不符合**：驗證值複製不完整、手動輸入出錯、前後多了空白，或者 TXT 內容值該加前後雙引號（例如 AWS Route 53 與 HiNet DNS 代管）卻沒有加上。
- **剛設定好還查不到**：DNS 變更需要時間生效。如果在新增紀錄之前，CA 或您已經查詢過網域名稱的 TXT 紀錄，「查無紀錄」的結果也會被快取一段時間，再多等一下就好。

## 四、CAA 紀錄不允許這家 CA 簽發

CAA（Certification Authority Authorization）紀錄是網域擁有者設在 DNS 裡的一份清單，列出**允許替這個網域簽發憑證的 CA**。依《TLS Baseline Requirements》[第 4.2.2.1 節](/server-cert-br/4-2-2-1/)，CA 簽發前必須檢查 CAA 紀錄，如果自己不在 CAA 清單內，就不能對該網域簽發憑證。

這種錯誤和 HTTP 驗證檔、TXT 紀錄是否設定正確無關。常見的情況是以前向 A 家 CA 購買憑證，當時設定了只允許 A 家簽發憑證的 CAA 紀錄，這次改向 B 家 CA 購買憑證，就被擋下來了。

![CAA 紀錄阻擋簽發的示意圖：example.com 的 CAA 紀錄是 0 issue "a-ca.example"，只允許 A 家 CA；B 家 CA 簽發前查詢 CAA，發現清單裡沒有自己的 b-ca.example，拒絕簽發。修正方式一是新增 0 issue "b-ca.example"，兩家都允許；修正方式二是刪除所有 CAA 紀錄，任何 CA 都可以簽發](../../assets/tech-column/dcv-troubleshooting/caa-check.svg)

<small>圖：CAA 紀錄如何擋下憑證申請，以及兩種修正方式（a-ca.example、b-ca.example 為示意用的名稱）</small>

先查詢網域目前的 CAA 紀錄：

```bash
nslookup -q=caa example.com 8.8.8.8
```

或在線上 Dig 工具選擇 CAA 類型。CAA 紀錄會套用上層網域的設定，例如 `www.example.com` 自己沒有 CAA 紀錄時，CA 會改看 `example.com` 的 CAA 紀錄。所以即使是申請子網域的憑證，也要檢查上層網域的 CAA 紀錄。

修正方式有兩種，擇一即可：

1. **新增一筆允許本次申請 CA 的 CAA 紀錄**，原本的紀錄可以保留。在 DNS 後台新增紀錄時，依下表填寫（欄位名稱依平台而不同）：

| **欄位** | **設定值** |
| ---- | ---- |
| 類型 | CAA |
| 名稱 | `@` 或留白（網域本身） |
| 旗標（Flag） | 0 |
| 標籤（Tag） | `issue` |
| 值（Value） | 本次申請的 CA 的簽發者網域名稱 |

2. **刪除所有 CAA 紀錄**：網域沒有任何 CAA 紀錄時，任何 CA 都可以對該網域簽發憑證。不過當初會設定 CAA 紀錄可能跟資安政策有關，刪除前請先詢問資安人員或者當初設定的人。

每家 CA 的「簽發者網域名稱」不同，CA 必須寫在它的憑證政策（CP）或憑證實務作業基準（CPS）第 4.2 節，例如 Let's Encrypt 是 `letsencrypt.org`。如果不確定怎麼設定的話，請直接詢問 CA。

申請**萬用網域憑證**時還需要注意 `issuewild` 標籤，如果已存在的 CAA 紀錄有 `issuewild` 標籤，萬用網域憑證只會看有 `issuewild` 標籤的 CAA 紀錄，這時要新增的 CAA 紀錄是：

| **欄位** | **設定值** |
| ---- | ---- |
| 類型 | CAA |
| 名稱 | `@` 或留白（網域本身） |
| 旗標（Flag） | 0 |
| 標籤（Tag） | `issuewild` |
| 值（Value） | 本次申請的 CA 的簽發者網域名稱 |

## 五、SERVFAIL：DNS 查詢失敗

SERVFAIL 是 DNS 查詢失敗的回應，代表 CA 的 DNS 解析器無法從您的名稱伺服器取得可信的回覆。常見原因有：

- **DNSSEC 設定錯誤**：這是近年興起的常見原因。例如網域換了新的 DNS 代管服務商，網域註冊商那邊還留著舊服務商的 DS 紀錄；或者 DNSSEC 簽章過期。只要 DNSSEC 驗證失敗，查詢結果就會是 SERVFAIL。
- **名稱伺服器故障或無法連線**：DNS 名稱伺服器已經停用，或者其中一台沒有回應。
- **名稱伺服器設定不一致**：忘記在網域註冊商後台，把 NS（DNS 主機）改成實際使用的 DNS 代管服務商的名稱伺服器。

2026 年 3 月 15 日起，《TLS Baseline Requirements》[第 3.2.2.4 節](/server-cert-br/3-2-2-4/)要求 CA 在網域控管權驗證與 CAA 檢查的 DNS 查詢中執行 DNSSEC 驗證，而且依[第 4.2.2.2.5 節](/server-cert-br/4-2-2-2-5/)，DNSSEC 驗證錯誤（例如 SERVFAIL）**不得**被當成允許簽發。以前有些 CA 做控管權驗證時不一定會檢查 DNSSEC，現在強制規定檢查後，設定錯誤的問題就容易浮現出來。但 CA 的程式在自動檢查 DNSSEC 也會有誤判的情況，若碰到網站的 DNS 明明沒有設定 DNSSEC，CA 卻通知控管權驗證卡在 DNSSEC 的情況，建議使用下列工具做自我檢測，並把檢測結果傳給 CA，請 CA 重新驗證或協助確認。

您可以用下列工具檢查 DNSSEC 是否正常：

- [DNSViz](https://dnsviz.net/)
- [Verisign DNSSEC Debugger](https://dnssec-debugger.verisignlabs.com/)

如果您不打算使用 DNSSEC，最徹底的修正方式是到網域註冊商的後台移除 DS 紀錄。如果要繼續使用 DNSSEC 保護的話，請 DNS 代管服務商協助修正 DNSSEC 簽章。

## 六、多視角佐證失敗：法定數量不足

如果 CA 的錯誤訊息出現 quorum、corroboration、perspective 等字眼，代表 CA 的主要網路視角驗證成功，但於世界各地的遠端網路視角中，無法存取或者讀到結果不一致的數量太多，沒有達到《TLS Baseline Requirements》[第 3.2.2.9 節](/server-cert-br/3-2-2-9/)的法定數量要求。原理請參考[第 1 篇](/tech-column-blog/domain-control-validation/)。

常見原因：

- 網站防火牆、WAF 或 DNS 伺服器只允許台灣 IP，國外的遠端網路視角檢查被擋下。
- 網站或 DNS 依地區回應有不同的結果（GeoDNS、CDN、多機房），某些地區的鏡像伺服器可能沒有驗證檔案，或者還沒同步。
- DNS 名稱伺服器之間還沒有同步，各地查到的 TXT 紀錄不一樣。

請確認驗證期間全世界都能讀到同樣的驗證檔或 TXT 紀錄。如果無法對國外開放網站，可以改用 DNS TXT 驗證（前提是 DNS 沒有限制國外查詢）。

您可以用下列工具檢查 DNS TXT 於全世界各地的查詢是否都回覆一致的結果：

- [DNS Checker](https://dnschecker.org/)
- [whatsmydns.net](https://www.whatsmydns.net/)
- [NsLookup.io - DNS propagation checker](https://www.nslookup.io/dns-propagation-checker/)

## 七、DNS 逾時：名稱伺服器沒有回應

逾時（timeout）代表 CA 送出 DNS 查詢後，名稱伺服器在時間內沒有回應。請確認：

- 名稱伺服器是否正常運作；
- 防火牆是否封鎖來自國外的 DNS 查詢。DNS 使用 **UDP 與 TCP 的 53 連接埠**，兩者都要開放；DNSSEC 的回應內容比較多，常常需要改用 TCP 傳送；
- DNS 服務是否設定了固定時間內的查詢頻率限制，把 CA 的查詢擋掉了。

如果 DNS 是自己架設的，可以考慮改用專業的 DNS 代管服務；若是由服務商代管，請聯絡服務商協助排除。

## 八、都檢查過了還是不行

請聯絡 CA 或購買憑證的經銷商，並提供下列資訊，可以大幅縮短處理時間：

- 申請單號與申請的網域名稱；
- 使用的驗證方法；
- 自我檢測的結果（例如手機讀取驗證檔的截圖，或 `nslookup` 的查詢結果）與檢測的時間；
- CA 回報的錯誤訊息原文。

聯絡 CA 時，請使用 CA 官方網站上的聯絡方式，不要直接回覆來路不明的信件，以免遇上冒充 CA 的釣魚信。

## 重點整理

- 先確認驗證值是最新、沒過期的，而且每個網域名稱都完成驗證。
- HTTP 檔案驗證失敗，先從公司外部瀏覽驗證檔，再依 404、403、顯示網頁但不是驗證值等錯誤結果進行相對應的修正；負載平衡器後面的每一台伺服器都要放驗證檔。
- DNS TXT 驗證失敗，先確認 TXT 紀錄值是新增在實際使用的 DNS 代管服務商，以及名稱欄位是否有設錯。
- CAA 紀錄沒有列出本次申請的 CA，就無法簽發憑證；新增一筆 `issue` 紀錄即可。
- 2026 年 3 月 15 日起 CA 必須執行 DNSSEC 驗證，DNSSEC 設定錯誤造成的 SERVFAIL 一定會讓驗證失敗。
- 多視角佐證失敗，多半是只允許台灣 IP，或全世界各地看到的結果不一致。

## 參考資料

- [CA/Browser Forum《TLS Baseline Requirements》第 3.2.2.4 節（本站翻譯）](/server-cert-br/3-2-2-4/)
- [CA/Browser Forum《TLS Baseline Requirements》第 3.2.2.9 節（本站翻譯）](/server-cert-br/3-2-2-9/)
- [CA/Browser Forum《TLS Baseline Requirements》第 4.2.2.1 節（本站翻譯）](/server-cert-br/4-2-2-1/)
- [CA/Browser Forum《TLS Baseline Requirements》第 4.2.2.2.5 節（本站翻譯）](/server-cert-br/4-2-2-2-5/)
- [RFC 8659：DNS Certification Authority Authorization (CAA) Resource Record](https://datatracker.ietf.org/doc/html/rfc8659)
- [Let's Encrypt：Certificate Authority Authorization (CAA)](https://letsencrypt.org/docs/caa/)
- [DNSViz](https://dnsviz.net/)
