---
slug: what-is-tls-br
title: "CA/Browser Forum《TLS Baseline Requirements》是什麼，為什麼對全世界的公開信賴憑證這麼重要？"
description: "介紹 CA/Browser Forum 制定的《TLS Baseline Requirements》規範了哪些內容、為什麼所有公開信賴 SSL/TLS 憑證都必須遵守，以及 CA/Browser Forum 這個組織的運作方式與重要大事記。"
keywords: ["TLS Baseline Requirements", "CA/Browser Forum", "基本要求"]
published: 2026-12-08
---

《TLS Baseline Requirements》（業界常簡稱 TLS BRs）的正式名稱為《Baseline Requirements for the Issuance and Management of Publicly-Trusted TLS Server Certificates》（公開信賴 TLS 伺服器憑證簽發與管理之基本要求），是由 CA/Browser Forum 制定的憑證簽發與管理規範。本站譯為《基本要求》，也是本站最主要的翻譯項目。

《TLS Baseline Requirements》描述所有受主流瀏覽器（如 Chrome、Safari、Edge、Firefox）及作業系統信任的憑證機構（CA），在簽發、驗證、管理與廢止公開信賴 SSL/TLS 憑證時必須遵守的最低安全門檻。文件中使用「應（MUST）」、「不得（MUST NOT）」、「得（MAY）」等 [RFC 2119](https://datatracker.ietf.org/doc/html/rfc2119) 關鍵字區分每項要求的強制程度，但它只訂下最低標準，許多細節仍交由 CA 在自己的憑證政策（CP）與憑證實務作業基準（CPS）中自行規定，所以部分內容帶有解釋空間。

值得一提的是，《TLS Baseline Requirements》本身並不具強制力。它在[第 1.1 節](/server-cert-br/1-1/)就寫明：除非作為信賴憑證者的應用軟體供應商採納並強制執行這些規定，否則這些要求對憑證機構（CA）並不具強制性。實際上，瀏覽器與作業系統廠商（Apple、Google、Microsoft、Mozilla 等）都要求 CA 必須先遵守《TLS Baseline Requirements》規定，才能申請將 CA 根憑證植入廠商的根憑證信任庫。指標性大廠的指定使用也讓《TLS Baseline Requirements》成為全世界公開信賴 CA 都必須遵守的規範。

## 《TLS Baseline Requirements》主要規範的內容

- **網域控管權驗證（Domain Control Validation，DCV）**：明定 CA 可以使用哪些驗證方法（例如 DNS TXT 記錄、網站特定路徑的 HTTP 檔案，或寄信到特定管理員信箱），確認申請者確實擁有該網域的控管權，杜絕憑證冒領。自 2025 年 3 月 15 日起，CA 還必須從多個不同的網路位置佐證驗證結果（多視角簽發佐證，Multi-Perspective Issuance Corroboration），降低單一網路路徑遭劫持而誤發憑證的風險。（[第 3.2.2.4 節](/server-cert-br/3-2-2-4/)、[第 3.2.2.9 節](/server-cert-br/3-2-2-9/)）

- **憑證剖繪**：明定各種憑證剖繪需要有哪些欄位，以及各欄位可以使用哪些值。（[第 7.1 節](/server-cert-br/7-1/)）

- **加密演算法與金鑰強度**：淘汰不安全的雜湊演算法與過短的金鑰（例如全面停用 SHA-1、要求 RSA 金鑰長度至少 2048 位元），並規範可以使用的橢圓曲線密碼學（ECC）規格。（[第 6.1.5 節](/server-cert-br/6-1-5/)、[第 7.1.3 節](/server-cert-br/7-1-3/)）

- **憑證有效期與驗證資料重複使用期限**：限制憑證有效期的最大天數，以及網域驗證結果可以重複使用的期限。依 2025 年通過的 SC-081v3 投票案，憑證最大效期自 2026 年 3 月 15 日起為 200 天，2027 年 3 月 15 日起為 100 天，2029 年 3 月 15 日起縮短為 47 天；網域驗證結果的重複使用期限最終也會縮短至 10 天，迫使 CA 與用戶提高更新頻率、走向自動化。（[第 6.3.2 節](/server-cert-br/6-3-2/)、[第 4.2.1 節](/server-cert-br/4-2-1/)）

- **憑證廢止**：規定 CA 在得知私鑰外洩、憑證未依規定簽發等情形時，必須視情況在 24 小時或 5 天內廢止憑證，並透過憑證廢止清冊（CRL）公布廢止狀態。自 2024 年 3 月 15 日起，CRL 為必要項目，OCSP 則改為選用。（[第 4.9.1.1 節](/server-cert-br/4-9-1-1/)）

- **年度外部稽核**：要求公開信賴 CA 每年接受 WebTrust（由會計師事務所執行）或 ETSI（由符合性評鑑機構執行）等獨立第三方的稽核，確認內部系統與作業程序符合《TLS Baseline Requirements》的要求。（[第 8 節](/server-cert-br/8/)）

## 為什麼《TLS Baseline Requirements》如此重要？

1. **建立公開金鑰基礎建設（Web PKI）的「木桶理論」防線**：
 現代瀏覽器預設內建了數十至上百個根憑證（Root CA）。只要其中任何一家 CA 遭到駭客入侵或審驗鬆散，駭客就能為任何網站（如銀行或政府機關）取得看似合法的冒用憑證，發動中間人攻擊（MITM）。《TLS Baseline Requirements》確保每一家 CA 都具備同等級的最低安全防禦力，不讓單一弱點摧毀整個網際網路的信賴基礎。

2. **強制推動密碼學現代化**：
 若沒有強制標準，舊型伺服器與部分 CA 往往會因相容性考量而延遲升級。《TLS Baseline Requirements》透過明確的淘汰時程（Sunset Dates），強制業界同步汰除過時的加密技術，大幅縮短駭客利用舊漏洞破解加密的空窗期。

3. **從「人治」走向「制度化與可監督」**：
 過去憑證核發高度依賴人工審驗，容易發生人為疏失或社交工程詐騙。《TLS Baseline Requirements》透過標準化的網域驗證方法、強制的 CAA 記錄檢查（網域擁有者可以在 DNS 中指定哪些 CA 能為自己的網域簽發憑證）以及多視角簽發佐證，壓縮人為疏失與冒用的空間。再加上 Chrome、Apple 等瀏覽器廠商在各自的政策中，要求憑證必須上傳到憑證透明度（Certificate Transparency，CT）記錄系統中，任何異常簽發的憑證都能被網域擁有者與安全研究人員即時發現。

4. **維持瀏覽器根憑證庫（Root Store）的權威性**：
 各大瀏覽器廠商（Apple、Google、Microsoft、Mozilla）皆將遵守《TLS Baseline Requirements》作為 CA 憑證植入其根憑證庫的先決條件。若 CA 違反《TLS Baseline Requirements》且未在期限內改善，將面臨被瀏覽器移除信任（Distrust）的嚴重制裁，這賦予了《TLS Baseline Requirements》極高的實質約束力。

## 如何閱讀《TLS Baseline Requirements》？

目前《TLS Baseline Requirements》採用 RFC 3647 規定的章節架構撰寫，而各 CA 的憑證政策（CP）與憑證實務作業基準（CPS）也必須依照 RFC 3647 架構撰寫（[第 2.2 節](/server-cert-br/2-2/)）。因此讀起來，很像是在提醒 CA：撰寫 CP/CPS 的每個章節時，至少要符合哪些要求。由於它只訂下最低標準，在部分章節甚至是空白或「不作規定」（no stipulation），所以在規定上會留下不少解釋空間。

《TLS Baseline Requirements》列出的方法也不一定每項都要實行。例如網域控管權驗證列出了多種方法，CA 不必把每一種方法都提供給憑證申請者使用；但只要 CA 採用其中某個方法，就必須嚴格遵守《TLS Baseline Requirements》對該方法的規定（實作上可以更加嚴格，但不能比《TLS Baseline Requirements》的規定寬鬆）。

## 憑證使用者需要閱讀《TLS Baseline Requirements》嗎？

一般來說不需要全部讀完。跟憑證使用者（用戶）直接相關的文件，是 CA 的憑證政策（CP）、憑證實務作業基準（CPS），以及申請憑證時同意的用戶協議（Subscriber Agreement）；用戶的權利義務、CA 的責任範圍等，都寫在上述的文件中。

《TLS Baseline Requirements》是寫給 CA 看的規範文件，不會直接處理消費者權益問題。不過，像是憑證有效期為什麼越來越短、為什麼 CA 要在期限內廢止憑證、為什麼要重新驗證網域等問題，CA 的依據通常都來自《TLS Baseline Requirements》。遇到這類問題時，可以參考本站的[快速參考](/quick-reference/)。

## CA/Browser Forum 是什麼組織？

CA/Browser Forum（簡稱 CA/B Forum）是由全世界憑證機構（Certification Authority，CA）與網頁瀏覽器、作業系統等應用軟體供應商（如 Google、Apple、Microsoft、Mozilla）共同組成的自願性產業組織，宗旨為在公開金鑰基礎建設（PKI）領域中制定統一的安全規範與驗證標準，確保使用者瀏覽網站或傳輸敏感資料時的網路安全。

除了制定規範標準外，成員也會討論《TLS Baseline Requirements》等規範需要更新或修正的內容，並透過投票案（Ballot）表決通過。

目前 CA/Browser Forum 有以下工作小組，分別制定特定領域的規範標準：

- **Server Certificate Working Group（SCWG）**：負責維護《TLS Baseline Requirements》（TLS 憑證基本要求）與《EV Guidelines》（EV 憑證指引），是組織中最為核心的小組。
- **Code Signing Certificate Working Group**：制定程式碼簽章憑證（Code Signing Certificate）的安全與管理標準。
- **S/MIME Certificate Working Group**：制定用於電子郵件簽章與加密的 S/MIME 憑證標準。
- **Network Security Working Group**：負責制定網路與憑證系統安全要求（Network and Certificate System Security Requirements），要求 CA 強化內部系統與網路的安全防護。這個小組在 2021 年由原本隸屬 SCWG 的 Network Security Subcommittee 改制而成。

### CA/Browser Forum 大事記

| 時間 | 事件 |
|---|---|
| **2005 年** | **CA/Browser Forum 正式成立**：由憑證機構與瀏覽器廠商共同發起成立，旨在解決當時 SSL/TLS 憑證驗證標準不一、假冒網站充斥的問題，並著手制定更為嚴格的驗證標準。 |
| **2007 年** | **發布 EV 憑證指引**：正式發布《EV Certificate Guidelines》（EVGs，EV 憑證指引），建立更嚴格的組織身分驗證標準，早期瀏覽器甚至會配合 EV 憑證將網址列顯示為綠色。 |
| **2011 年 11 月**<br>（2012 年 7 月 1 日生效） | **通過《Baseline Requirements》**：通過第一版 Baseline Requirements，針對公開信賴 TLS 憑證的簽發與管理，制定全世界一致的最低安全門檻，也就是現在《TLS Baseline Requirements》的前身。 |
| **2017 年 3 月**<br>（2018 年 3 月 1 日生效） | **縮短 TLS 憑證最大有效期至 825 天**：為了降低私鑰遭破解風險及加速加密演算法升級，通過 Ballot 193 投票案，將 SSL/TLS 憑證的最大有效期由 39 個月（約 1185 天）縮短至 825 天（約 27 個月）。 |
| **2018 年 7 月** | **組織治理改革，改為工作小組分工制**：Ballot 206 投票案生效，修訂組織章程（Bylaws）與智慧財產權政策。組織成立工作小組分別制定所屬領域的規範，奠定目前 SCWG、S/MIME 等工作小組分工運作的架構。 |
| **2020 年** | **憑證有效期進一步縮短至 398 天（約 1 年）**：Google 在 2019 年提出將憑證有效期縮短為 1 年的 SC22 投票案，但未獲通過。2020 年 2 月，Apple 在 CA/Browser Forum 會議上宣布，自 2020 年 9 月 1 日起簽發、有效期超過 398 天的新憑證將不受 Apple 平台信任，Google 與 Mozilla 隨後跟進；同年 SC31 投票案將 398 天上限正式寫入《TLS Baseline Requirements》。 |
| **2020 年** | **設立 S/MIME 工作小組**：成立 S/MIME Certificate Working Group，將標準制定範圍擴展至電子郵件加密與數位簽章憑證。 |
| **2023 年** | **通過 S/MIME 基本要求**：正式發表 S/MIME 憑證的 Baseline Requirements，補上長期以來電子郵件安全憑證缺乏統一驗證標準的空白。 |
| **2023 年 4 月**<br>（2023 年 9 月 15 日生效） | **憑證剖繪全面改版（v2.0.0）**：通過 SC-062 投票案，全面改寫《TLS Baseline Requirements》第 7 章的憑證剖繪規定，逐一明定各類憑證每個欄位的內容，版本號也從 1.x 進入 2.0.0。 |
| **2024 年 8 月** | **強制多視角簽發佐證**：通過 SC-067 投票案，要求 CA 從多個網路位置佐證網域驗證與 CAA 檢查的結果，自 2025 年 3 月 15 日起分階段強制實施。 |
| **2025 年 4 月** | **通過提案 SC-081v3：分階段縮短憑證效期至 47 天**：通過歷史性的 SC-081v3 投票案，啟動 TLS 憑證有效期大幅縮短的多年過渡計畫（2026 年 200 天、2027 年 100 天、2029 年 47 天），推動企業全面朝自動化憑證更新（如 ACME）邁進。 |

## 參考資料

- [CA/Browser Forum《TLS Baseline Requirements》（本站翻譯）](/server-cert-br/)
- [CA/Browser Forum：Working Groups](https://cabforum.org/working-groups/)
- [CA/Browser Forum：Ballot 193 – 825-day Certificate Lifetimes](https://cabforum.org/2017/03/17/ballot-193-825-day-certificate-lifetimes/)
- [CA/Browser Forum：Bylaws 歷史版本](https://cabforum.org/about/bylaws-history/)
- [CA/Browser Forum：Ballot FORUM-17 – Creation of Network Security Working Group](https://cabforum.org/2021/12/28/ballot-forum-17-creation-of-network-security-working-group/)
- [CA/Browser Forum：Ballot SC-081v3 – Introduce Schedule of Reducing Validity and Data Reuse Periods](https://cabforum.org/2025/04/11/ballot-sc081v3-introduce-schedule-of-reducing-validity-and-data-reuse-periods/)
- [Entrust：Apple Announces 398-day Maximum Certificate Lifetime（2020/02）](https://www.entrust.com/blog/2020/02/apple-announces-398-day-maximum-certificate-lifetime)
