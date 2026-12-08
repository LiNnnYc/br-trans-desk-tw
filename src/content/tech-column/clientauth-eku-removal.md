---
slug: clientauth-eku-removal
title: "公開信賴的 SSL/TLS 憑證將不再包含用戶端驗證，電子公文交換系統的憑證該怎麼辦？"
description: "介紹 clientAuth EKU 是什麼、為什麼新的 SSL/TLS 憑證將不再包含 clientAuth EKU，以及企業常用的電子公文交換系統（jAgent）該如何因應 SSL/TLS 憑證雙向驗證（mTLS）的問題。"
keywords: ["clientAuth EKU", "jAgent", "mTLS"]
published: 2026-12-07
---

依據 Google Chrome Root Program 政策（現行版本為 Chrome Root Program Policy v1.8），自 **2027 年 3 月 15 日**起，公開信賴憑證機構（Public CA）新簽發的 SSL/TLS 伺服器憑證，只能包含 Server Authentication（serverAuth，伺服器驗證）這一種擴充金鑰使用方法（Extended Key Usage，EKU），**不能再同時包含** Client Authentication（clientAuth，用戶端驗證）。

這項政策在台灣影響最大的，是透過 jAgent 伺服器（公文電子閘道）收發公文的第三方電子公文交換系統：以後將無法再使用市面上販售的公開信賴 SSL/TLS OV 憑證，與公文統合交換中心進行 mTLS（雙向驗證）並建立加密連線。

除了電子公文交換系統，其他「借用」公開信賴 SSL/TLS 伺服器憑證來做 mTLS 用戶端驗證的系統，也都可能受到影響。建議及早改用**私有憑證機構（Private CA）**簽發的專用憑證，例如 Server AP 憑證。

## 一、什麼是 Client Authentication（clientAuth，用戶端驗證）

clientAuth 是憑證 EKU（Extended Key Usage，擴充金鑰使用方法）欄位中，可以填入的金鑰適用目的（Key Purpose）之一，讓用戶端可以向伺服器端證明自己的身份。

EKU 位在憑證的擴充欄位（extensions）裡，下圖標示出它在 X.509 憑證結構中的位置：

![X.509 憑證結構樹狀圖：憑證由 tbsCertificate、signatureAlgorithm、signature 組成，tbsCertificate 下的 extensions 中有 extKeyUsage（擴充金鑰使用方法），其中列出 id-kp-serverAuth 與 id-kp-clientAuth](../../assets/tech-column/clientauth-eku-removal/x509-eku-location.svg)

<small>圖：擴充金鑰使用方法（EKU）在 X.509 憑證中的位置</small>

EKU 的作用是限定憑證可以用在哪些情境，憑證只能用於 EKU 欄位中列出的金鑰適用目的。

目前 CA/Browser Forum《TLS Baseline Requirements》（v2.3.2）對終端用戶憑證 EKU 的規定如下：

| **金鑰適用目的（Key Purpose）** | **OID** | **必要性** |
| ---- | ---- | -- |
| `id-kp-serverAuth` | 1.3.6.1.5.5.7.3.1 | **應（MUST）** |
| `id-kp-clientAuth` | 1.3.6.1.5.5.7.3.2 | **得（MAY）** |
| `id-kp-codeSigning` | 1.3.6.1.5.5.7.3.3 | **不得（MUST NOT）** |
| `id-kp-emailProtection` | 1.3.6.1.5.5.7.3.4 | **不得（MUST NOT）** |
| `id-kp-timeStamping` | 1.3.6.1.5.5.7.3.8 | **不得（MUST NOT）** |
| `id-kp-OCSPSigning` | 1.3.6.1.5.5.7.3.9 | **不得（MUST NOT）** |
| `anyExtendedKeyUsage` | 2.5.29.37.0 | **不得（MUST NOT）** |
| 預簽憑證簽章憑證 | 1.3.6.1.4.1.11129.2.4.4 | **不得（MUST NOT）** |
| 任何其他值 | - | **不建議（NOT RECOMMENDED）** |

來源：[CA/Browser Forum《TLS Baseline Requirements》第 7.1.2.7.10 節](/server-cert-br/7-1-2-7-10/)

可以看到，《TLS Baseline Requirements》至今仍把 `id-kp-clientAuth` 列為 **得（MAY）**。真正把它改成 **不得（MUST NOT）** 的，是 Google Chrome Root Program。凡是根憑證受 Chrome 信任的 CA，自 2027 年 3 月 15 日起，都只能簽發僅含 serverAuth EKU 的憑證。

<aside class="column-callout">
<p class="column-callout-title">Google Chrome Root Program 和 CA/Browser Forum《TLS Baseline Requirements》有什麼不同？</p>
<p>Google Chrome Root Program 是 CA 廠商想把自家根憑證放進 Chrome 根憑證信任庫（Chrome Root Store）時，必須遵守的規則；CA/Browser Forum《TLS Baseline Requirements》則是全世界 CA 簽發公開信賴憑證時的「參考」規範。</p>
<p>各瀏覽器廠商的 Root Program 通常會先要求 CA 簽發的憑證遵守《TLS Baseline Requirements》，再疊加自家更嚴格的規定。</p>
</aside>

## 二、只含 serverAuth EKU 的憑證，會有什麼影響？

正常使用的情況下──也就是憑證只拿來掛在網站上，讓訪客的瀏覽器建立 HTTPS 加密連線、不出現「你的連線不是私人連線」警告──完全沒有影響。

受影響的，是「順便」拿掛在網站上的憑證，向其他服務證明自己身分的用法，也就是所謂的 mTLS（雙向）驗證。例如本文的主角電子公文交換系統、某些用 mTLS 驗證使用者身分的 VPN，以及某些內部 API 的身分驗證。

### 電子公文交換系統為什麼會受影響？

企業用第三方公文系統收發政府公文時，公文系統本身不會直接連上政府端，而是先在企業內網把公文交給 jAgent 伺服器，再由 jAgent 代為和政府端的統合交換中心收發公文。jAgent 是國家發展委員會檔案管理局提供的公文交換程式，架設在企業端。

jAgent 和統合交換中心連線時採用 mTLS 雙向驗證，除了交換中心要出示自己的憑證，jAgent 也要出示一張憑證，證明「我是這家企業的 jAgent」。這張憑證必須包含 clientAuth 用途。過去很多企業直接拿公開信賴的 SSL/TLS 雙用途憑證來用；一旦舊憑證到期換發，新憑證不再包含 clientAuth，jAgent 就無法再用它完成驗證。

![電子公文交換系統的連線架構：第三方公文系統在企業內網連到 jAgent 伺服器，jAgent 再透過網際網路以 mTLS 連到統合交換中心；受 clientAuth EKU 移除影響的是 jAgent 與統合交換中心之間的這一段](../../assets/tech-column/clientauth-eku-removal/jagent-mtls-flow.svg)

<small>圖：電子公文交換系統的連線架構，以及 mTLS 驗證發生的位置</small>

公文本身的電子簽章與加密，使用的是工商憑證 IC 卡，和本文討論的 SSL/TLS 憑證是兩回事，不受這次政策影響。

## 三、禁止 serverAuth 與 clientAuth 雙用途憑證，對瀏覽器廠商有什麼好處？

1. **回歸憑證用途的最小權限原則**
 公開 SSL/TLS 憑證的核心任務是「證明伺服器身分」，讓訪客的瀏覽器能安全連線。如果同一張憑證還能「用來驗證用戶端身分」，就會超出公開信賴憑證體系（Web PKI）原本應承擔的責任範圍。

2. **降低憑證鏈被誤用或跨情境濫用的風險**
 把 serverAuth 與 clientAuth 分開，可以避免多用途憑證的憑證鏈被拿到其他情境誤用，衍生資安風險。這也符合業界近年朝「專用 PKI 階層（dedicated PKI hierarchies）」發展的整體趨勢。

3. **簡化憑證規格，降低驗證的複雜度**
 憑證欄位的組合變少，CA 與瀏覽器端的驗證邏輯就更單純，也減少因欄位組合過多而衍生的相容性與安全性問題。

4. **瀏覽器本來就用不到 clientAuth**
 主流瀏覽器在驗證網站憑證時，本來就不會檢查憑證中的 clientAuth EKU，所以移除它對一般網站瀏覽（HTTPS）幾乎沒有影響。真正需要處理的，是原本「借用」公開 SSL/TLS 憑證做用戶端驗證（mTLS）的特殊應用。

## 四、Google Chrome Root Program 限制 CA 只能簽發 serverAuth EKU 的發展歷程

| 時間 | 事件 |
|---|---|
| **2022 年 6 月 1 日** | Chrome Root Program Policy v1.1 生效。預告自 2022 年 9 月 1 日起，Chrome 根憑證信任庫只受理「專門用來簽發 TLS 憑證」的 PKI 階層申請加入；當時的「專用」仍允許簽發 serverAuth + clientAuth 雙用途憑證，並表示會在未來版本提出淘汰多用途根憑證的計畫。 |
| **2022 年 9 月 1 日** | v1.2 生效，上述規定開始實施：此後才加入 Chrome 根憑證信任庫的根憑證，於整個 PKI 階層只能簽發 TLS 憑證（僅含 serverAuth，或 serverAuth + clientAuth），不得再簽發 S/MIME、程式碼簽章等其他用途的憑證。在此之前已收錄的根憑證暫不受此限制。 |
| **2025 年 2 月 15 日** | v1.6 生效，首次定義「專用於 TLS 伺服器驗證」的 PKI 階層，並訂出淘汰時程：新申請加入的 PKI 階層（根憑證）自 2025 年 6 月 15 日起、已收錄的根憑證自 2026 年 6 月 15 日起，於 CCADB 新揭露的中繼憑證只能含 serverAuth；2026 年 6 月 15 日起簽發的終端用戶憑證，也只能含 serverAuth。 |
| **2025 年 6 月 15 日** | 申請加入 Chrome 根憑證信任庫的新 PKI 階層，此後於 CCADB 揭露的中繼憑證只能含 serverAuth，不得再含 clientAuth。 |
| **2025 年下半年起** | 各大公開 CA 陸續調整。例如 DigiCert 自 2025 年 10 月 1 日起，公開 SSL/TLS 憑證預設不再包含 clientAuth（申請時仍可指定），並預計在 2027 年 3 月 1 日完全移除這個選項；Let's Encrypt 則已在 2026 年 7 月停止提供含 clientAuth 的憑證。 |
| **2026 年 2 月 5 日** | 現行的 v1.8 生效，把終端用戶憑證只能含 serverAuth 的期限，從 2026 年 6 月 15 日延後到 2027 年 3 月 15 日。 |
| **2026 年 6 月 15 日** | 已收錄於 Chrome 根憑證信任庫的根憑證，之後於 CCADB 揭露的新中繼憑證只能含 serverAuth。Chrome 同時開始淘汰違反規定的多用途 PKI 階層（發現違規後 90 天生效）。 |
| **2027 年 3 月 15 日（最後期限）** | 依 Chrome Root Program Policy v1.8 第 1.3.2 節，自此日起新簽發的終端用戶憑證只能含 `id-kp-serverAuth`，不得再含 `id-kp-clientAuth`。在此日期前簽發的憑證，效期內仍可正常使用，但到期換發的新憑證將不會再有 clientAuth EKU。 |

## 五、台灣國內 CA 廠商的應對

目前國內有兩家 CA 廠商：中華電信和 TWCA（臺灣網路認證股份有限公司）。

### 中華電信

Google 在 2025 年 5 月底宣布，自 Chrome 139 版起，不再信任中華電信 ePKI 與 HiPKI 兩個根憑證在 2025 年 7 月 31 日之後簽發的 SSL/TLS 憑證（在此之前簽發的憑證不受影響）。此後中華電信暫停受理新的憑證申請。不過根據巷子裏的傳聞，續約客戶仍然可以繼續購買新憑證（不接受新客戶申請），只是憑證鏈的根憑證改成 GlobalSign（GlobalSign 同時也是 Google 自家憑證簽發服務 Google Trust Services 的交互憑證簽發者）。

如果中華電信改用 GlobalSign 的憑證鏈（正確來說，是中華電信成為 GlobalSign 的下屬 CA），那應該也會跟著 GlobalSign 嚴格執行 Chrome Root Program 的新政策，所以也別指望中華電信會趕在 Chrome Root Program 的期限前，販售 serverAuth + clientAuth 雙用途的憑證。

目前也沒有中華電信推出僅含 clientAuth EKU 單一用途憑證的消息。

### TWCA

TWCA 是目前台灣唯一還在公開販售 SSL/TLS 憑證的本土 CA 廠商，在因應 clientAuth EKU 移除政策上也比較積極，發布的相關公告最多。

除了配合 Chrome Root Program 更新憑證鏈、只簽發僅含 serverAuth EKU 的憑證之外，TWCA 也販售僅含 clientAuth EKU 的 AP 憑證供客戶選擇。

依 TWCA 2026 年 4 月 15 日的公告：自 2026 年 5 月 4 日起，TWCA 的 SSL/TLS 憑證改用新的憑證鏈（TWCA CYBER Root CA），新憑證鏈不再支援 clientAuth；過渡期延長到 2027 年 2 月 28 日，在此之前申請時提出需求，仍可取得同時具備伺服器驗證與用戶端驗證的憑證。2027 年 3 月 1 日之後仍需要用戶端驗證的客戶，則請改購 AP 憑證。

以下為 TWCA 的相關公告：

- [重要通知─配合國際規範 TWCA SSL / TLS 憑證調整重要通知](https://www.twca.com.tw/news_detail/04f741de-2258-431d-be3a-992268cd5d72)（2025/12/02）
- [重要通知-2026.05.04起，TLS/SSL憑證鏈更新](https://www.twca.com.tw/news_detail/ad2496ee-39cf-4d74-b44a-410470f99570)（2026/04/15）
- [重要通知：TLS/SSL 憑證鏈更新](https://twiddemo.twca.com.tw/acme/cyber-clientauth-gtls.html)（2026/05/04 起）
- [重要通知：TLS/SSL 憑證鏈更新](https://twiddemo.twca.com.tw/acme/replace_cert.html)（2026/11/01 起）

### 僅含 clientAuth EKU 的 AP 憑證，和以前的雙用途 SSL/TLS 憑證有什麼不同？

最大的不同在於：以前的雙用途憑證是公開信賴的 SSL/TLS 憑證，不只可以掛在網站上，也能拿來做電子公文交換系統的 mTLS 雙向驗證，等於一張憑證兩種用途。但 AP 憑證不是公開信賴的憑證，掛在網站上會出現「你的連線不是私人連線」的警告。

換句話說，以前是買一張憑證就能同時搞定網站和電子公文，現在每種用途都要各買一張，也就是要購買**兩張**憑證，才能同時滿足網站和電子公文的需求。如果只有電子公文的需求，改買僅含 clientAuth EKU 用途的 AP 憑證即可。

## 六、如何辨識雙用途憑證和僅含 serverAuth EKU 的單一用途憑證

在 Windows 上，點兩下憑證檔（.cer 或 .crt）開啟後，切換到「詳細資料」分頁，點選「增強金鑰使用方法」欄位，下方就會列出這張憑證的用途。

下圖是同時包含 serverAuth 與 clientAuth 的雙用途 SSL/TLS 憑證，用途列出「伺服器驗證」和「用戶端驗證」兩項：

![Windows 憑證檢視器的「詳細資料」分頁，「增強金鑰使用方法」欄位列出伺服器驗證（1.3.6.1.5.5.7.3.1）與用戶端驗證（1.3.6.1.5.5.7.3.2）](../../assets/tech-column/clientauth-eku-removal/windows-eku-server-and-client.png)

<small>圖：雙用途憑證（serverAuth + clientAuth）</small>

下圖是僅含 serverAuth EKU 的單一用途憑證，用途只剩「伺服器驗證」一項：

![Windows 憑證檢視器的「詳細資料」分頁，「增強金鑰使用方法」欄位只列出伺服器驗證（1.3.6.1.5.5.7.3.1）](../../assets/tech-column/clientauth-eku-removal/windows-eku-server-only.png)

<small>圖：僅含 serverAuth 的單一用途憑證</small>

在 Linux、macOS，或已安裝 OpenSSL 的 Windows 上，也可以用 OpenSSL 檢視憑證是否包含 clientAuth EKU：

```bash
openssl x509 -in 欲查看的憑證.cer -noout -text | grep -A 1 "Extended Key Usage"
```

雙用途憑證的輸出會同時出現 `TLS Web Server Authentication` 與 `TLS Web Client Authentication`：

```text
X509v3 Extended Key Usage:
    TLS Web Server Authentication, TLS Web Client Authentication
```

僅含 serverAuth 的憑證，則只會出現 `TLS Web Server Authentication`：

```text
X509v3 Extended Key Usage:
    TLS Web Server Authentication
```

## 七、所以電子公文交換系統的憑證要怎麼辦？

如前所述，需要另外購買僅含 clientAuth EKU 的專用憑證，供電子公文交換系統的 jAgent 伺服器使用。

目前台灣國內似乎只有 TWCA 提供相關產品，名稱是「AP 伺服器數位憑證」：

[TWCA - AP 伺服器數位憑證申請](https://online.twca.com.tw/RegServer/form.htm?type=AP&mode=APAPPLY)

如果還有其他國內廠商提供類似產品，也歡迎[聯絡本站](/contact/)，我們可以把相關產品資訊列在上面，供訪客參考。

### 在處理電子公文交換系統憑證時，建議依下列順序著手：

1. **確認 jAgent 目前使用的憑證**：用第六節的方法檢查它的 EKU 是否包含用戶端驗證，並記下到期日期。
2. **評估過渡期**：如果是 TWCA 的客戶，2027 年 2 月 28 日前換發時仍可申請雙用途憑證。但依照《TLS Baseline Requirements》規定，2026 年 3 月 15 日起簽發的 SSL/TLS 憑證效期最長只有 200 天，雙用途憑證最多也只能再撐幾個月，不能當作長期解決方法。
3. **改用 AP 憑證**：及早購買 AP 憑證，並和公文系統廠商安排 jAgent 的憑證更換時程，避免舊憑證到期時公文收發中斷。


## 參考資料

- [Chrome Root Program Policy（現行版本 v1.8）](https://googlechrome.github.io/chromerootprogram/crp/policy)
- [Chrome Root Program Policy 歷史版本](https://googlechrome.github.io/chromerootprogram/crp/policy-archive)
- [Google Security Blog：Sustaining Digital Certificate Security – Upcoming Changes to the Chrome Root Store（2025/05）](https://security.googleblog.com/2025/05/sustaining-digital-certificate-security-chrome-root-store-changes.html)
- [DigiCert：Sunsetting Client Authentication EKU from DigiCert public TLS certificates](https://knowledge.digicert.com/alerts/sunsetting-client-authentication-eku-from-digicert-public-tls-certificates)
- [Let's Encrypt：Ending TLS Client Authentication Certificate Support in 2026](https://letsencrypt.org/2025/05/14/ending-tls-client-authentication/)
- [CA/Browser Forum《TLS Baseline Requirements》第 7.1.2.7.10 節（本站翻譯）](/server-cert-br/7-1-2-7-10/)
