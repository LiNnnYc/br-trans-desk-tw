---
slug: dcv-dns-txt
title: "網域控管權驗證教學（3）：DNS TXT 驗證，在 Cloudflare、AWS Route 53、GCP、Azure、HiNet、Windows DNS 新增 TXT 紀錄"
description: "DNS TXT 驗證的操作教學：網址中 FQDN、主機名稱與基礎網域名稱的差別、TXT 紀錄該設在哪個名稱、如何查出網域的 DNS 代管服務商，以及在 Cloudflare、AWS Route 53、Google Cloud DNS、Azure DNS、HiNet DNS 代管與 Windows Server DNS 新增 TXT 紀錄並自我檢測的步驟。"
keywords: ["DNS TXT 驗證", "TXT 紀錄", "Cloudflare", "Route 53", "nslookup"]
published: 2026-12-13
series: "網域控管權驗證教學"
series_order: 3
---

<aside class="column-callout">
<p class="column-callout-title">閱讀須知</p>
<p>本篇是「網域控管權驗證教學」系列的第 3 篇。還不確定該用哪一種驗證方法，請先看<a href="/tech-column-blog/domain-control-validation/">第 1 篇</a>。各 DNS 平台的操作畫面會隨改版而變動，本文的按鈕與欄位名稱僅供參考，請以平台的實際畫面為準。</p>
</aside>

DNS TXT 驗證是在網域的 DNS 新增一筆 TXT 紀錄，內容填入 CA 提供的驗證值，讓 CA 查詢比對。過程不需要動到網站本身，萬用網域憑證也能用，是最通用的驗證方法。唯一的門檻是：**您要能登入網域的 DNS 管理後台。**

## 一、網址的組成

設定 DNS 時一定會遇到「網域」「主機名稱」等術語，以下為網址術語的相關解說：

![以 https://www.example.com.tw/path/... 為例：www.example.com.tw 是完全吻合網域名稱（FQDN），也就是申請憑證時填的網域名稱；www 是主機名稱，也有人稱為子網域；example.com.tw 是基礎網域名稱，俗稱主／根／裸網域，向網域註冊商購買的網域就是這一段。在 DNS 後台的 example.com.tw 網域新增紀錄時，名稱填 www 代表 www.example.com.tw，填 @ 或留白代表 example.com.tw 本身；多數平台會自動在後面補上網域名稱，不需要輸入 example.com.tw 這一段](../../assets/tech-column/dcv-dns-txt/url-anatomy.svg)

<small>圖：網址中的 FQDN、主機名稱與基礎網域名稱</small>

- **完全吻合網域名稱（FQDN）**：例如 `www.example.com.tw`，就是申請憑證時填的網域名稱。
- **基礎網域名稱**（Base Domain Name）：例如 `example.com.tw`，也就是向網域註冊商註冊（買網域）的那一段，一般俗稱「主網域」、「根網域」、「裸網域」。在 DNS 管理後台，通常一個基礎網域就是一個「區域」（zone，也譯為「領域」）。
- **主機名稱**：FQDN 最左邊的部分，例如 `www`，也有人稱為子網域。

在 DNS 後台新增紀錄時，「名稱」欄位通常只要填主機名稱，平台就會在後面自動補上區域名稱。如果在名稱欄位填了 `www.example.com.tw`，有些平台會自動變成 `www.example.com.tw.example.com.tw`，CA 就會查不到這筆紀錄。

## 二、TXT 紀錄要設在哪個主機名稱底下？

請**以 CA 通知信的指示為準**。依《TLS Baseline Requirements》[第 3.2.2.4.7 節](/server-cert-br/3-2-2-4-7/)與[第 3.2.2.4 節](/server-cert-br/3-2-2-4/)，DNS TXT 驗證可以設在下列名稱，CA 會在通知信中說明它接受哪些種類：

- **申請的 FQDN 本身**：例如申請 `www.example.com`，就設在 `www.example.com` 底下（名稱欄位填 `www`）。
- **上層網域**：例如申請 `www.example.com`，設在 `example.com`（名稱欄位填 `@` 或留白）。跟 HTTP 檔案驗證不同，CA 查詢 DNS 可以一路往上層網域尋找，最多到基礎網域名稱。萬用網域憑證 `*.example.com` 的 TXT 紀錄也是設在基礎網域 `example.com`。
- **前面加上 `_` 開頭的標籤**：有些 CA 會指定在申請的網域名稱前加上一段 `_` 開頭的標籤（實際名稱以 CA 指定為準），避免和網域原有的紀錄混在一起。

多數 CA 允許將驗證值設在基礎網域名稱，這時一筆 TXT 紀錄就能涵蓋同一個基礎網域底下的所有網域名稱，對多網域憑證或萬用網域憑證的驗證特別方便。

<aside class="column-callout">
<p class="column-callout-title">申請的網域名稱已經設了 CNAME 怎麼辦？</p>
<p>依 DNS 的規則，設了 CNAME 的網域名稱不能再新增其他紀錄。例如 <code>www.example.com</code> 是指向 CDN 的 CNAME，就不能在 <code>www.example.com</code> 新增 TXT 紀錄。這時候可以把 TXT 紀錄改設在上層的 <code>example.com</code>（CA 允許時）。有些 CA 指定 <code>_</code> 開頭名稱的 TXT 驗證，就不會受到 CNAME 紀錄影響。依《TLS Baseline Requirements》第 3.2.2.4 節，CA 也可以順著 CNAME 到指向的目標檢查 TXT 紀錄，但那通常是 CDN 或者雲端主機業者的網域，沒辦法讓您在那裡新增 TXT 紀錄。</p>
</aside>

## 三、查出網域的 DNS 由誰代管

*註：如果您很清楚申請憑證的網站 DNS 代管是哪家廠商，可以跳過此步驟。*

網站的伺服器主機、網域註冊商與 DNS 代管，可能是三家不同的廠商：

- 網站架在雲端主機，不代表 DNS 也在同一個雲端平台；
- 向某家廠商註冊網域，不代表 DNS 一定由這家廠商代管。

例：本網站 `brdesk.tw` 的網域是向中華電信購買，DNS 使用 Cloudflare 提供的代管服務，主機則是使用雲端的 GitHub Pages 架站服務。

如果不清楚網站的 DNS 代管在哪裡，可以藉由查詢**名稱伺服器**（Name Server，NS 紀錄）獲得 DNS 代管廠商的資訊。在 Windows 的命令提示字元或 macOS／Linux 的終端機輸入：

```bash
nslookup -q=ns example.com
```

也可以用網頁版的 Dig 工具（例如 Google Admin Toolbox Dig），名稱輸入 `example.com`，紀錄類型選 NS。根據查詢結果出現的名稱伺服器網址，就能判斷出網站使用哪家 DNS 代管服務商：

| **名稱伺服器網址包含** | **DNS 代管服務** |
| ---- | ---- |
| `cloudflare.com` | Cloudflare |
| `awsdns` | AWS Route 53 |
| `googledomains.com`（例如 `ns-cloud-a1.googledomains.com`） | Google Cloud DNS |
| `azure-dns` | Microsoft Azure DNS |
| `hinet.net` | HiNet DNS 代管 |

如果查到的是網域註冊商或雲端主機商的名稱伺服器，就到該廠商的會員後台尋找「DNS 管理」頁面。知道是哪家 DNS 代管服務商後，還要知道 DNS 管理後台的登入帳號，如果一時想不起來，可以詢問當初購買網域或架設網站的同事、廠商。

<aside class="column-callout">
<p class="column-callout-title">只服務公司內部的 DNS 伺服器無法用來做 TXT 驗證</p>
<p>很多公司的 Windows Server 也會跑 DNS 服務，但要注意的是該 DNS 服務是僅提供公司內部查詢（例如 Active Directory 網域），還是也提供外部 DNS 查詢。CA 查詢的是網際網路上的公開 DNS，若在內部 DNS 新增 TXT 紀錄，CA 可能會查詢不到驗證值。</p>
</aside>

## 四、新增 TXT 紀錄的共通步驟

各家 DNS 平台的畫面不同，但步驟大同小異：

![在 DNS 管理後台新增 TXT 紀錄的示意畫面：一、登入 DNS 管理後台；二、在左側選單進入 DNS 設定；三、選擇要設定的網域，第二與第三步的順序可能相反；四、點擊紀錄清單上方的「新增紀錄」，清單中原有的 TXT 紀錄（例如 SPF）不要修改或刪除；五、類型選 TXT；六、填入名稱、TTL 與內容，名稱填 @ 或留白代表網域本身，TTL 保持預設，內容完整貼上 CA 通知信裡的驗證值；七、儲存後等待生效](../../assets/tech-column/dcv-dns-txt/dns-txt-steps.svg)

<small>圖：在 DNS 管理後台新增 TXT 紀錄的共通步驟</small>

設定時請注意：

- **不要動到原有的 TXT 紀錄。** DNS 通常會有其他已存在的 TXT 紀錄，例如郵件寄件者驗證用的 SPF（`v=spf1` 開頭）或 Google Search Console 的驗證碼。同一個網域名稱底下可以同時有好幾筆 TXT 紀錄，請**新增**一筆，不要把原本的紀錄改掉或刪除，否則可能會造成公司的郵件被退信。
- **驗證值盡量用複製貼上**，前後不要多出空白或者換行。
- **是否要加雙引號**：DNS 的 TXT 內容在技術上是用英文雙引號包起來的字串。多數平台會自動處理，不用自己加，但少數平台（例如下方的 AWS Route 53 與 HiNet DNS 代管）會要求手動加上雙引號，請依照各平台的指示設定。

## 五、各平台的設定方式

### Cloudflare

1. 登入 Cloudflare 後台。
2. 於左側選單 Domains 底下的 Overview 選擇申請憑證的網域名稱。
3. 點選左側選單 DNS 底下的「Records」。
4. 點擊「Add record」。
5. 依下表填寫內容後，點擊「Save」。

| **欄位** | **設定值** |
| ---- | ---- |
| Type | TXT |
| Name | `@`（網域本身），或 CA 指定的主機名稱 |
| Content | CA 提供的驗證值 |
| TTL | Auto |
| Comment（Record Attributes）| 留白 |

TXT 紀錄只用於查詢，沒有 Proxy（橘色雲朵）開關，不需要另外設定。

### AWS Route 53

1. 登入 AWS 管理主控台（AWS Management Console），進入「Route 53」服務。
2. 點選左側選單的「Hosted zones」，選擇申請憑證的網域。
3. 點擊「Create record」，依下表填寫內容後，點擊「Create records」。

| **欄位** | **設定值** |
| ---- | ---- |
| Record name | 留白（網域本身），或 CA 指定的主機名稱 |
| Record type | TXT |
| Alias | No |
| Value | `"CA 提供的驗證值"`（前後要加上英文雙引號） |
| TTL | 保持預設 |
| Routing policy | Simple routing |

如果出現錯誤、無法建立紀錄，通常是因為同一個網域名稱底下已經有其他筆 TXT 紀錄了。Route 53 在同一個網域名稱底下，每種 DNS 紀錄類型只能有一筆「紀錄集合」，多筆相同類型的紀錄要放在同一個紀錄集合裡。請改成：

1. 勾選已經存在的 TXT 紀錄，點擊「Edit record」。
2. 在 Value 欄位的最後換行，在新的一行貼上驗證值（同樣前後加上雙引號），**原本的內容保留不動**。
3. 點擊「Save」。

### Google Cloud DNS

1. 登入 Google Cloud 控制台，在上方搜尋欄輸入「Cloud DNS」並進入該服務。
2. 在區域清單中點選申請憑證的網域所屬區域名稱（Zone name）。
3. 點擊「Add standard」（或「Add record set」），依下表填寫內容後，點擊「Create」。

| **欄位** | **設定值** |
| ---- | ---- |
| DNS Name | 留白（網域本身），或 CA 指定的主機名稱 |
| Resource record type | TXT |
| TTL | 保持預設 |
| TXT data | CA 提供的驗證值 |

### Microsoft Azure DNS

1. 登入 Azure 入口網站（Azure Portal），在上方搜尋欄輸入「DNS 區域」（DNS zones）並進入該服務。
2. 點選申請憑證的網域名稱（DNS zone），進入 Overview 頁面。
3. 點選「紀錄集」（Recordsets），再點擊「新增」（Add），依下表填寫內容後，點擊「確定」（OK）或「新增」（Add）。

| **欄位** | **設定值** |
| ---- | ---- |
| 名稱（Name）| `@` 或留白（網域本身），或 CA 指定的主機名稱 |
| 類型（Type）| TXT |
| TTL | 保持預設 |
| 值（Value） | CA 提供的驗證值 |

### HiNet DNS 代管

1. 登入 HiNet 域名註冊控制台。
2. 找到「HiNet DNS 代管」，點擊後方的「更新 DNS 紀錄」。
3. 閱讀 DNS 代管申請條款（租用契約）後，點擊「同意」。
4. 於「DNS 代管－上層 NS確認」頁面下方，點擊「前往代管設定頁面」。
5. 點擊「新加一列」，在空白的紀錄列填入下表的資訊。
6. 點擊「儲存」，並在確認視窗中點擊「確認」。

| **欄位** | **設定值** |
| ---- | ---- |
| Ldata（主機名稱） | 留白（網域本身），或 CA 指定的主機名稱 |
| TTL | 保持預設 |
| 紀錄類型 | TXT |
| Rdata（宣告內容） | `"CA 提供的驗證值"` |

HiNet DNS 代管系統要求 TXT 內容值前後必須**手動加上英文雙引號**，請勿遺漏。

### Windows Server DNS

只有當 Windows Server 作為網域對外公開的名稱伺服器時，才能在這裡設定（見第三節的提醒）。

1. 開啟「DNS 管理員」（`dnsmgmt.msc`）。
2. 展開左側的「正向對應區域」（Forward Lookup Zones），選取申請憑證的網域。
3. 在右側空白處按滑鼠右鍵，選擇「其他新紀錄」（Other New Records）。
4. 選擇「文字 (TXT)」，點擊「建立紀錄」。
5. 「紀錄名稱」留白代表主／根網域，或填入 CA 指定的主機名稱；「文字」貼上 CA 提供的驗證值。
6. 點擊「確定」。

## 六、自我檢測

儲存後，用公開的 DNS 查詢工具確認 TXT 紀錄是否生效：

![檢查 TXT 紀錄的兩種方式：左側是線上 Dig 工具，名稱輸入 example.com、紀錄類型選 TXT，查詢結果出現剛剛設定的驗證值就代表成功，同一個網域名稱可能有好幾筆 TXT 紀錄；右側是命令提示字元輸入 nslookup -q=txt example.com 8.8.8.8，指定用公開 DNS 查詢](../../assets/tech-column/dcv-dns-txt/dns-self-check.svg)

<small>圖：用線上 Dig 工具或 nslookup 檢查 TXT 紀錄</small>

- **線上 Dig 工具**：例如 Google Admin Toolbox Dig，名稱輸入 TXT 紀錄所在的網域名稱（例如 `example.com`），紀錄類型選 TXT。
- **nslookup**（Windows 命令提示字元、macOS／Linux 終端機）：

```bash
nslookup -q=txt example.com 8.8.8.8
```

最後的 `8.8.8.8` 是指定用 Google 的公開 DNS 查詢，避免查到公司內部 DNS 的結果。熟悉 Linux 的話，也可以用 `dig TXT example.com @8.8.8.8 +short`。

查詢結果出現剛剛設定的驗證值，就代表設定成功，可以通知 CA 進行驗證。

**查不到怎麼辦？** DNS 的變更需要時間生效，常見情況為幾分鐘到一小時，取決於 DNS 代管服務商的同步速度。如果過了一段時間還是查不到，請檢查主機名稱是否有設錯（例如不小心輸入完整的網域名稱），或者搞錯網域的 DNS 代管服務商。仍然無法解決的話，請參考[第 4 篇](/tech-column-blog/dcv-troubleshooting/)的常見原因。

憑證核發後，這筆驗證用的 TXT 紀錄就可以刪除，不影響已經核發的憑證。刪除時請做好確認，只刪本次驗證新增的那一筆 TXT 紀錄。

## 重點整理

- 先用 NS 紀錄查出申請憑證的網域 DNS 由誰代管，再找出該 DNS 代管服務商的後台帳密。
- TXT 紀錄設在哪個主機名稱以 CA 通知信為準；多數 CA 接受設在基礎網域名稱下，一筆就能涵蓋所有子網域。
- 名稱欄位通常只填主機名稱，`@` 或留白代表主／根網域，不要在主機名稱重複輸入網域名稱。
- **新增**一筆 TXT 紀錄，不要改掉 SPF 等已存在的 TXT 紀錄。
- 使用公開 DNS（例如 `8.8.8.8`）自我檢測，若成功查到驗證值再通知 CA 已完成設定。

## 參考資料

- [CA/Browser Forum《TLS Baseline Requirements》第 3.2.2.4 節（本站翻譯）](/server-cert-br/3-2-2-4/)
- [CA/Browser Forum《TLS Baseline Requirements》第 3.2.2.4.7 節（本站翻譯）](/server-cert-br/3-2-2-4-7/)
- [Cloudflare Docs：Manage DNS records](https://developers.cloudflare.com/dns/manage-dns-records/how-to/create-dns-records/)
- [AWS Documentation：Supported DNS record types（TXT record type）](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/ResourceRecordTypes.html#TXTFormat)
- [Google Admin Toolbox Dig](https://toolbox.googleapps.com/apps/dig/)
