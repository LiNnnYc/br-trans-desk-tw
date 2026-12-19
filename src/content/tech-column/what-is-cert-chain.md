---
slug: what-is-cert-chain
title: "憑證鏈是什麼，不裝不行嗎？"
description: "CA 寄來的憑證為什麼不只一張？本文講解憑證鏈（Certificate Chain、Certification Path、Chain of trust）的機制：用戶憑證、中繼憑證與根憑證的簽章關係、根憑證如何被瀏覽器信賴、交互憑證與多條路徑，以及中繼憑證沒裝、根憑證要不要裝的影響。"
keywords: ["Chain of trust", "Certification Path", "Certificate Chain"]
published: 2026-12-19
---

<aside class="column-callout">
<p class="column-callout-title">閱讀須知</p>
<p>本文只介紹憑證鏈的觀念，不提供憑證鏈的安裝與設定教學。各種伺服器軟體的安裝方式，請參考 CA 或伺服器軟體的說明文件。</p>
</aside>

拿到新憑證時，您是否注意過，CA 給您的檔案裡不會只有一張憑證，而是兩張以上？其中一張是用戶（終端個體）憑證（或稱伺服器憑證），也就是您一定要安裝的網站憑證；另外幾張可能被稱為中繼憑證和根憑證，或者兩者合在一起被稱為「CA 憑證」。

除了一定要安裝才能用的用戶憑證，其他憑證是拿來做什麼的？需要安裝嗎？這就是本文的主題：什麼是憑證鏈。

![CA 寄來的憑證壓縮檔，解壓縮後有三個檔案：www_example_com.cer 是用戶（終端個體）憑證，一定要安裝才能用；intermediate.crt 是中繼憑證（也可能叫 ca-bundle.crt、chain.pem）；root.crt 是根憑證。中繼憑證與根憑證是否要安裝，是本文的主題](../../assets/tech-column/what-is-cert-chain/cert-files-zip.svg)

<small>圖：CA 寄來的憑證壓縮檔裡，通常有兩到三張憑證（檔名為示意，依 CA 而不同）</small>

## 一、憑證鏈是什麼？

憑證鏈的英文可能被稱為「Certificate Chain」、「Certification Path」（憑證路徑）或「Chain of trust」（信賴鏈）。規範網際網路 X.509 憑證格式的 RFC 5280 使用 Certification Path，一般技術文件和伺服器軟體則常見 Certificate Chain。

不論叫 Chain 還是 Path，目的都相同：把用戶（終端個體）憑證和信賴起源（trust anchor，通常以根憑證的形式呈現）連接在一起，讓瀏覽器和應用程式知道這張憑證是由自己信賴的 CA 簽發的。

憑證鏈的結構通常如下圖：

![憑證鏈的結構，由左到右是用戶（終端個體）憑證、中繼憑證、根憑證，每張憑證由 tbsCertificate、signatureAlgorithm（簽章演算法）、signatureValue（簽章值）三個部分組成。用戶憑證的簽章值由中繼憑證的私鑰產生，要使用中繼憑證的公開金鑰驗證；中繼憑證的簽章值由根憑證的私鑰產生，要使用根憑證的公開金鑰驗證；根憑證是自簽憑證，使用自己的公開金鑰驗證自己的簽章，它被信賴是因為存放在客戶端的本機信任庫中。每張憑證的簽發者名稱等於上一層憑證的主體名稱](../../assets/tech-column/what-is-cert-chain/cert-chain-structure.svg)

<small>圖：憑證鏈的結構，以及每一層憑證之間的簽章與驗證關係</small>

### 憑證由哪些部分組成？

每一張 X.509 憑證，不論是根憑證、中繼憑證還是用戶憑證，都是由三個部分組成：

| **欄位** | **內容** |
| ---- | ---- |
| `tbsCertificate` | 「To Be Signed」，也就是**要被簽章的憑證內容**，內容有序號、簽發者（Issuer）、有效期間、主體（Subject）、主體的公開金鑰，以及擴充欄位的金鑰用途、基本限制（是否為 CA）等資訊 |
| `signatureAlgorithm` | 簽發者使用的簽章演算法名稱，例如 `sha256WithRSAEncryption`、`ecdsa-with-SHA256` |
| `signatureValue` | 簽發者使用**自己的私密金鑰**對 `tbsCertificate` 計算出來的數位簽章 |

憑證之間靠兩件事串起來：

1. **名稱**：憑證資訊的「簽發者」名稱，等於上一層憑證的「主體」名稱。例如網站憑證的簽發者是 Example Issuing CA，就要去找主體是 Example Issuing CA 的那張中繼憑證。（實際上還會比對「授權金鑰識別碼（Authority Key Identifier，AKI）」與「主體金鑰識別碼（Subject Key Identifier，SKI）」這兩個擴充欄位，避免同名的憑證混淆。）
2. **簽章**：用上一層憑證中的**公開金鑰**，驗證憑證的 `signatureValue`。如果驗證成功，代表這張憑證確實是上一層 CA 所簽發的，而且內容沒有遭到竄改。

瀏覽器從網站憑證開始，一層一層往上驗證，直到碰到自己信賴的根憑證為止。過程中還會檢查每張憑證是否在有效期間內、是否被廢止、中間的每一層是否都是 CA、網域名稱是否相符等條件，全部通過才算驗證成功。

### 根憑證是自簽憑證

根憑證的簽發者和主體是同一個名稱，簽章是用它自己的私密金鑰簽的，所以用它自己的公開金鑰就能驗證，這稱為**自簽憑證**。

要注意的是，自簽只能證明「這張憑證的內容沒有被改過」，不能證明「它值得信賴」，因為任何人都可以用電腦產生一張自簽憑證。根憑證之所以被信賴，是因為它**預先存放在作業系統或瀏覽器的根憑證信任庫中**（請見第三節）。

### TLS 交握時，憑證鏈怎麼送出？

在 TLS 交握中，伺服器會把**用戶憑證和中繼憑證**一起送給瀏覽器，瀏覽器再檢查憑證鏈最後能不能串鏈到自己根憑證信任庫中的某一張根憑證。

TLS 1.3 的規範（RFC 9846，2026 年取代 RFC 8446）規定，伺服器自己的憑證必須放在第一張，後面的每張憑證「**宜（SHOULD）**」直接認證前一張；而代表信賴起源的根憑證，在確定對方已經擁有的前提下「**得（MAY）**」省略不送。

## 二、為什麼要有中繼憑證？根憑證直接簽發不好嗎？

如果根憑證直接簽發網站憑證，讓憑證鏈中的憑證只剩兩張，結構上看起來比較簡單。但對 CA 來說，根憑證的私密金鑰是最重要的資產，不能每天拿出來用：

- **根憑證很難更換**：一張根憑證要植入全世界的作業系統、瀏覽器和各種裝置，需要花上好幾年的時間；萬一根憑證的私密金鑰外洩，就要把遭外洩的根憑證從所有裝置的信任庫中移除，而且這張根憑證底下簽發的所有憑證都會跟著失效。所以根憑證的私密金鑰通常會保存在硬體安全模組（HSM）中，離線存放在嚴格管制的機房裡。
- **規範要求人為操作**：依《TLS Baseline Requirements》[第 4.3.1.1 節](/server-cert-br/4-3-1-1/)，根憑證機構（Root CA）簽發憑證時，必須由經授權的人員明確下達直接指令；這代表根憑證機構不能像線上系統那樣自動、大量地簽發憑證。
- **規範限制根憑證的用途**：依[第 6.1.7 節](/server-cert-br/6-1-7/)，根憑證的私密金鑰只能簽發根憑證機構（Root CA）本身的自簽憑證、下屬憑證機構（中繼）憑證、交互憑證、CA 基礎設施用途的憑證（例如 CA 內部營運裝置的憑證），以及驗證 OCSP 回應訊息而使用的憑證，**不能直接簽發網站的用戶憑證**。

因此，CA 會用根憑證簽發少數幾張中繼憑證，再由中繼憑證所屬的線上自動系統，每天簽發大量的網站憑證。這樣的分層設計還有其他好處：

- **控制損害範圍**：如果其中一張中繼憑證出了問題，CA 只要廢止這張中繼憑證、改用新的中繼憑證簽發，根憑證仍然可以繼續使用，不必驚動全世界的信任庫。
- **依用途分開管理**：CA 可以依憑證種類（例如 DV、OV、EV）或金鑰演算法（RSA、ECC）使用不同的中繼憑證。Chrome 等瀏覽器的根憑證計畫則更進一步要求，申請植入的新根憑證必須是用來簽發 TLS 伺服器憑證的專門簽發階層（憑證鏈）。

一條完整的憑證鏈，常見的是「用戶憑證 → 中繼憑證 → 根憑證」三層，有些憑證鏈中間會有兩層以上的中繼憑證。

## 三、為什麼根憑證會被瀏覽器信賴？

瀏覽器和作業系統各自維護一份**根憑證信任庫**（Root Store），收錄了它們親自信賴的根憑證。主要的根憑證計畫（Root Program）有：

| **根憑證計畫** | **使用這份信任庫的軟體（舉例）** |
| ---- | ---- |
| Mozilla Root Program | Firefox，以及許多 Linux 發行版與開放原始碼軟體 |
| Chrome Root Program | Chrome（自 2022 年起陸續在各裝置平台改用自己的 Chrome Root Store） |
| Apple Root Certificate Program | macOS、iOS、Safari |
| Microsoft Trusted Root Program | Windows、Edge 及使用 Windows 憑證服務的程式 |

CA 要讓自己的根憑證被收錄，必須向應用程式的根憑證計畫個別提出申請，而且至少要做到：

- **遵守 CA/Browser Forum 的《TLS Baseline Requirements》**，以及根憑證計畫自己的政策。
- **通過稽核**：由合格的稽核業者依 WebTrust 或 ETSI 標準，每年對 CA 做稽核，並公開稽核報告。
- **公開揭露資訊**：在 CCADB（Common CA Database）登錄根憑證、所有的中繼憑證、憑證政策（CP）與憑證實務作業基準（CPS）等文件。
- **通過審查與公開討論**：應用程式的根憑證計畫會審查 CA 的申請文件，並在公開論壇上讓社群檢視與提問，整個流程常常要花上一年以上。

被收錄之後也不是一勞永逸。CA 發生錯誤時必須公開提出事件報告，如果違規情節嚴重、或者沒有妥善處理，應用程式的根憑證計畫可以把 CA 的根憑證從信任庫移除，或者不再信賴之後簽發的憑證。這就是「公開信賴」的由來：依《TLS Baseline Requirements》[第 1.6.1 節](/server-cert-br/1-6-1/)的定義，[公開信賴憑證](/glossary/publicly-trusted-certificate/)是因為它的根憑證以信賴起源的形式，配發在廣泛使用的應用軟體中，所以受到信賴的憑證。

相對地，企業可以自己建立內部 CA，透過群組原則（GPO）等方式把內部根憑證安裝到員工的電腦／裝置，但內部 CA 簽發的憑證只會在企業內部的電腦／裝置上被信賴，公司外部的瀏覽器和手機仍然不會信賴它。

## 四、有些憑證鏈不只三張，還有「交互憑證」，這是怎麼一回事呢？

新的根憑證要植入應用程式的信任庫需要花上不少時間，而且就算被植入了，世界上還有大量不再更新的舊手機、舊作業系統和嵌入式裝置，它們的信任庫裡永遠不會有這張新根憑證。

為了讓新根憑證簽發的憑證能向下相容舊裝置，常見的做法是請一個**已經被廣泛信賴的舊根憑證**，替新的根憑證簽發一張憑證。這張憑證的主體名稱和公開金鑰與新根憑證完全相同，只是簽發者換成了舊根憑證，新的根憑證變成舊根憑證的下屬（中繼）憑證，憑證鏈的信賴起源也源自舊根憑證，這就是[交互憑證](/glossary/cross-certificate/)（Cross-Certificate，也常被稱為 Cross-Signed 憑證）。

![交互憑證讓同一張用戶憑證擁有兩條路徑。路徑 1 共三張：用戶憑證、中繼憑證、新根憑證，適用於本機信任庫已收錄 New Root 的新裝置。路徑 2 共四張：用戶憑證、中繼憑證、由舊根憑證簽發的交互憑證、舊根憑證，適用於本機信任庫只有舊根憑證的舊裝置。交互憑證與新根憑證的主體與公鑰相同；新、舊根憑證都存放在裝置的本機信任庫，不是由伺服器送出](../../assets/tech-column/what-is-cert-chain/cross-sign-paths.svg)

<small>圖：交互憑證讓同一張用戶憑證可以使用兩條憑證鏈路徑（New Root、Old Root 為示意用的名稱）</small>

因為交互憑證和新根憑證的公開金鑰相同，中繼憑證上的簽章用同一把公開金鑰就能驗證，所以中繼憑證上面可以接新的根憑證，也可以接交互憑證：

- **新裝置**：本機信任庫裡已經有新根憑證，走路徑 1 就可以驗證成功。
- **舊裝置**：本機信任庫裡只有舊根憑證，必須經過交互憑證，走路徑 2 才能串鏈到舊根憑證。

常見需要交互憑證的情況有：

- **新成立的 CA 或新的根憑證**：新根憑證被應用程式的信任庫收錄後，到大多數裝置的本機信任庫都有新根憑證之前，先借用舊根憑證的信賴相容舊裝置。最有名的例子是 Let's Encrypt 的根憑證 ISRG Root X1 剛推出時，使用 IdenTrust 的 DST Root CA X3 替 ISRG Root X1 的中繼憑證簽發交互憑證，才能在當時的瀏覽器上使用。Google 當初在成立自己的 CA（Google Trust Services）時，也是使用 GlobalSign 的既有根憑證簽發交互憑證，加速 Google 根憑證的普及速度。
- **替換根憑證**：舊根憑證快到期，或者金鑰更換演算法、配合根憑證計畫的新規定而啟用新根憑證時，使用交互憑證讓新舊兩條路徑並存一段時間。

要不要安裝交互憑證，取決於使用者是否有使用舊裝置的需求，以及新憑證鏈的普及率。CA 交付給用戶的「中繼憑證」或「CA 憑證」檔案中，可能就已經包含交互憑證了，請依 CA 的說明安裝。

## 五、如果一張憑證有好幾條憑證鏈路徑，它們會打架嗎？

憑證鏈包含交互憑證時，同一張用戶憑證可能會有好幾條路徑，至於會不會出問題，取決於**伺服器實際送出了哪些憑證**，以及**客戶端怎麼選擇憑證鏈路徑**。

### 客戶端：新版本會自己找憑證鏈路徑，舊版本會照單全收

目前主流的瀏覽器在建立憑證鏈時，會嘗試多條可能的路徑，其中一條無法驗證（例如交互憑證已經過期），就改用另一條路徑。

但舊版或者驗證邏輯比較簡單的客戶端，可能會照著伺服器送來的憑證順序一路往上驗證，碰到過期的交互憑證就直接判定失敗，即使客戶端自己的信任庫裡有另一條可用的路徑。2021 年 9 月 30 日 DST Root CA X3 到期時，就有不少使用舊版 OpenSSL 的系統，因為伺服器送出的憑證鏈會串鏈到已過期的 DST Root CA X3 根憑證，而無法正常連線至使用 Let's Encrypt 憑證的網站。

### IIS 伺服器無法讓管理者決定憑證鏈路徑

Apache、Nginx 等伺服器軟體，會照著管理者設定的憑證鏈檔案內容送出憑證，要送哪幾張憑證由管理者決定。

IIS 則不同：Windows 會從本機的憑證存放區自動建立憑證鏈，再把根憑證以外的整條鏈傳送給客戶端。當憑證鏈存在好幾條路徑時，Windows 會依照下列順序挑出一條憑證鏈：

1. **先比較憑證的品質分數**：檢查憑證簽章是否正確、是否串鏈到伺服器主機所信任的根憑證、是否符合憑證的基本限制、是否被廢止等。憑證路徑能提供的資訊越完整、錯誤越少，分數就會越高。
2. **分數相同，再比較憑證的日期資訊**：從用戶憑證的上一層中繼憑證開始，逐層比較同一層憑證，IIS 會選擇生效日期（NotBefore）比較晚的憑證作為路徑；如果生效日期也相同，則選擇到期日（NotAfter）比較晚的憑證作為路徑。
3. **日期也完全相同，才會選擇憑證路徑最短的那一條**。

Microsoft 有些說明文件會把路徑選定規則簡化成「分數相同就選最短的路徑」，其實中間還有一道比較憑證日期的關卡。實際上常見的情況是：伺服器的「受信任的根憑證授權單位」裡已經有新根憑證，Windows 通常會選擇比較短的路徑（憑證數量最少的），即使管理者把交互憑證匯入了「中繼憑證授權單位」，也不會被 IIS 選擇作為憑證鏈。結果就是伺服器主機無法送出交互憑證，舊裝置無法正常連上網站。

另外，IIS 上的所有網站（站台）共用同一台伺服器主機的憑證存放區，路徑的選擇會同時影響這台伺服器上的每一個網站。如果需要在 IIS 上送出包含交互憑證的憑證鏈，請依 CA 提供的 Windows 設定說明處理。

### 同時有兩條交互憑證路徑時，IIS 會選哪一條？

假設中繼憑證上面同時有兩張交互憑證：一張由舊根憑證 A 簽發，另一張由舊根憑證 B 簽發，兩條路徑一樣長。依照上述的規則：

- **伺服器主機只信任其中一張舊根憑證**：例如伺服器的「受信任的根憑證授權單位」裡只有 A 根憑證，沒有 B 根憑證。使用 B 根憑證簽發的交互憑證無法讓憑證鏈串鏈至伺服器主機信任的根憑證，導致 B 根憑證的路徑品質分數較低，此時 Windows 就會選擇 A 根憑證的路徑。
- **A、B 兩張舊根憑證都被伺服器主機信任**：如果兩條憑證鏈的路徑品質分數都相同，Windows 會開始比較兩張交互憑證的日期資訊，選擇**生效日期比較晚**（也就是比較晚簽發）的交互憑證，作為憑證鏈路徑。

要注意的是，Windows 是依照**伺服器主機**的本機信任庫中的憑證與憑證日期來選擇路徑，不會考慮客戶端的信任庫裡有哪些根憑證，所以 IIS 送出的憑證鏈路徑，不一定是客戶端需要的那一條。例如伺服器選了 B 根憑證的路徑，但客戶端的舊裝置只信任 A 根憑證，客戶端裝置的連線就會出現「連線不安全」的警告。

如果要讓 IIS 送出指定的路徑，Microsoft 建議的做法是讓欲指定的憑證鏈成為該伺服器主機上**唯一的有效路徑**，例如不要在伺服器上留下不需要的交互憑證。調整方式請依 CA 的說明操作，設定完成後，再使用第六節介紹的工具確認 IIS 實際送出的憑證鏈內容。

### 簽發交互憑證的舊根憑證過期了，憑證鏈還能用嗎？

憑證鏈上的每張憑證都有自己的憑證有效期，所以要分兩種情況來看：

- **交互憑證本身過期了**：經過這張交互憑證的憑證鏈路徑一定會驗證失敗。
- **舊根憑證過期了，但交互憑證還沒過期**：這時要看客戶端程式會不會檢查根憑證的到期日。RFC 5280 規範的路徑驗證只把信賴起源（根憑證）當成「名稱＋公開金鑰」來使用，規範也允許在實作時，自行決定是否使用根憑證「主體名稱」和「公開金鑰」以外的其他欄位資訊，包括憑證到期日。舊版 Android 會刻意不檢查根憑證到期日，所以根憑證過期仍然可以驗證成功；OpenSSL 等許多客戶端程式則會檢查根憑證到期日，所以根憑證過期會驗證失敗。

![舊根憑證到期後的憑證鏈：原本的舊路徑排成一直線，依序是用戶憑證、中繼憑證、由 Old Root 簽發的交互憑證、存放在裝置本機信任庫但已到期的舊根憑證，只信任舊根憑證的舊裝置會驗證失敗，不檢查根憑證到期日的裝置（例如舊版 Android）例外；中繼憑證另外分岔出一條新路徑，直接串鏈到已收錄在裝置本機信任庫中的新根憑證，大多數裝置驗證憑證鏈時會改走新路徑，網站仍可正常使用](../../assets/tech-column/what-is-cert-chain/old-root-expired.svg)

<small>圖：舊根憑證到期後，大多數裝置會改走新根憑證的路徑（New Root、Old Root 為示意用的名稱）</small>

依客戶端的憑證信任庫內容不同，憑證鏈驗證結果也會不同：

| **客戶端的信任庫** | **碰到根憑證過期的憑證鏈** |
| ---- | ---- |
| 信任庫已收錄新根憑證，而且會自己選擇路徑（目前主流的瀏覽器） | 改走有新根憑證的憑證鏈路徑，不受影響 |
| 信任庫只有舊根憑證 | 大多數會驗證失敗；不檢查根憑證到期日的裝置（例如舊版 Android）仍然可以使用 |
| 新、舊根憑證都有，但程式照著伺服器送來的憑證依序驗證（例如客戶端的 OpenSSL 1.0.x） | 驗證舊根憑證簽發的交互憑證時，就會驗證失敗 |

Let's Encrypt 的案例：IdenTrust 的根憑證 DST Root CA X3 在 2021 年 9 月 30 日到期，但 Let's Encrypt 卻請 IdenTrust 用 DST Root CA X3 簽發一張有效期到 2024 年 9 月 30 日、比 DST Root CA X3 本身還長的交互憑證。若裝置的本機信任庫已收錄 Let's Encrypt 的新根憑證 ISRG Root X1，會改走新根憑證的短路徑；舊版 Android 因為不檢查根憑證的到期日，所以這張有效的交互憑證讓舊 Android 多了 3 年可以正常連線的時間；使用 OpenSSL 1.0.x 的客戶端系統，即使已經信賴新根憑證 ISRG Root X1，也會因為伺服器送出舊根憑證的長路徑而驗證失敗。Let's Encrypt 從 2024 年 2 月起不再預設提供過期的舊根憑證長路徑，6 月起才完全停止提供，而 DST Root CA X3 所簽發的交互憑證也在 2024 年 9 月 30 日到期。

所以，舊根憑證或交互憑證到期後，伺服器主機就不應該再送出那張交互憑證：Apache、Nginx 伺服器要管理者手動從憑證鏈檔案中移除交互憑證；IIS 則要把交互憑證從「中繼憑證授權單位」移除，避免 Windows 繼續選擇舊根憑證路徑。實際做法請依 CA 公告的新憑證鏈處理。

## 六、怎麼觀察憑證鏈？

### 瀏覽器的憑證檢視器：看到的不一定是伺服器送的

在瀏覽器網址列點開網站資訊、檢視憑證，可以看到「憑證階層」或「憑證路徑」。不過這裡顯示的是**瀏覽器自己建立的路徑**，顯示的中繼憑證可能是客戶端瀏覽器之前快取的憑證檔案，或者瀏覽器自己跑去下載中繼憑證補齊憑證鏈（請見第七節），**不能用來判斷伺服器有沒有正確安裝中繼憑證**。要檢查伺服器實際送出了什麼憑證，請使用下列的工具。

### 使用 openssl 指令查看

在 Linux、macOS 的終端機中執行：

```bash
openssl s_client -connect www.example.com:443 -servername www.example.com < /dev/null
```

Windows 命令提示字元中執行：

```bash
openssl s_client -connect www.example.com:443 -servername www.example.com < NUL
```

Windows PowerShell 中執行：

```bash
"Q" | openssl s_client -connect www.example.com:443 -servername www.example.com
```

*註：-servername 為伺服器上的站台名稱，若欲查詢的目標伺服器只有一個站台（網站），可以省略這個參數。*

輸出內容中的 `Certificate chain` 區塊，就是伺服器實際送出的憑證鏈（以下為示意）：

```text
Certificate chain
 0 s:CN=www.example.com
   i:C=TW, O=Example CA, CN=Example Issuing CA
   a:PKEY: rsaEncryption, 2048 (bit); sigalg: RSA-SHA256
   v:NotBefore: Dec  1 00:00:00 2026 GMT; NotAfter: Jun 18 23:59:59 2027 GMT
 1 s:C=TW, O=Example CA, CN=Example Issuing CA
   i:C=TW, O=Example CA, CN=Example Root CA
   a:PKEY: rsaEncryption, 4096 (bit); sigalg: RSA-SHA256
   v:NotBefore: Jan  1 00:00:00 2025 GMT; NotAfter: Dec 31 23:59:59 2034 GMT
---
（中略）
Verify return code: 0 (ok)
```

觀察重點：

- **編號**：`0` 是用戶憑證，`1` 以後的編號是伺服器跟著送出的中繼憑證。如果只有 `0`，代表伺服器沒有送出中繼憑證。
- **`s:` 與 `i:`**：分別代表主體（subject）與簽發者（issuer）。正常情況下，每張憑證的 `i:` 會等於下一張憑證的 `s:`。
- **`Verify return code`**：`0 (ok)` 代表驗證成功。下列兩項為常見的錯誤：
  - `21 (unable to verify the first certificate)`：伺服器只送出用戶憑證，沒有送出中繼憑證（或者送錯了中繼憑證），這是**伺服器端**要修正的問題。
  - `20 (unable to get local issuer certificate)`：伺服器有送出中繼憑證，但**執行指令的這台電腦**找不到對應的根憑證。最常見的原因是 openssl 沒有設定預設的根憑證清單，例如在 Windows 上另外安裝的 openssl 通常沒有附根憑證清單，查詢任何網站都會出現這個錯誤，不代表伺服器有問題。

openssl 不會自動下載缺少的中繼憑證，所以很適合用來模擬「嚴格客戶端」檢查憑證鏈的情境。如果在指令尾端多加上 `-showcerts` 參數，還會列出每張憑證的完整 PEM 內容。

如果 return code 出現 `20`，可以加上 `-CAfile` 參數指定一份根憑證清單檔案，再查詢一次。根憑證清單可以使用 curl 網站整理的 Mozilla 根憑證清單 [cacert.pem](https://curl.se/docs/caextract.html)：

```bash
openssl s_client -connect www.example.com:443 -servername www.example.com -CAfile cacert.pem < /dev/null
```

*Windows 請比照前面的寫法，將 `< /dev/null` 改成 `< NUL`，或者在 PowerShell 改用 `"Q" | openssl …` 的寫法。*

若根憑證清單太舊，或缺少新根憑證時，在使用時也會出現 Verify return code: `20`。就算不指定根憑證清單檔案，只要查看 `Certificate chain` 區塊有沒有 `1` 以後的憑證，也能判斷伺服器有沒有送出中繼憑證。

### 使用 Qualys SSL Labs SSL Server Test 查看

[SSL Server Test](https://www.ssllabs.com/ssltest/) 是最詳細的線上檢測工具。輸入欲檢測的網站網址後（建議勾選「Do not show the results on the boards」再做檢測，讓檢測結果不會被公開展示），等待幾分鐘後就能看到報告。和憑證鏈有關的項目有：

- **Additional Certificates (if supplied)**：伺服器除了用戶憑證以外，還送出了哪些憑證。
- **Chain issues**：憑證鏈的問題摘要。`None` 代表沒問題；`Incomplete` 代表缺少中繼憑證；`Contains anchor` 代表伺服器連根憑證都送出了（請見第八節）；`Extra certs` 代表送出了用不到的多餘憑證；`Incorrect order` 代表順序不對。
- **Certification Paths**：SSL Labs 依 Mozilla、Apple、Android、Java、Windows 等信任庫，分別列出可以建立的路徑。

有交互憑證的網站，在 Certification Paths 會看到 `Path #1`、`Path #2` 等好幾條路徑，這就是第四節所說的多條憑證鏈路徑。每條路徑裡的每一張憑證旁邊都會標示來源：

| **來源標示** | **意義** |
| ---- | ---- |
| `Sent by server` | 這張憑證是伺服器送出的 |
| `Extra download` | 伺服器沒有送出這張憑證，是 SSL Labs 依憑證的 AIA 網址自己下載的 |
| `In trust store` | 這張根憑證已植入 Mozilla、Apple、Android 等根憑證信任庫中 |

確認憑證鏈路徑時，重點是**每個平台的信任庫至少要有一條路徑，由 `Sent by server` 的憑證一路接到 `In trust store` 的根憑證**。如果某條路徑中的憑證需要 `Extra download` 才能完成，代表伺服器少送了那張憑證，不會自動下載中繼憑證的客戶端走這條路徑就會驗證失敗。此外，如果網站有多個 IP（例如負載平衡），SSL Labs 也會分別檢測每一個 IP，請逐一確認每台伺服器（IP）的檢測結果。

### 使用 SSL Shopper SSL Checker 查看

[SSL Checker](https://www.sslshopper.com/ssl-checker.html) 的檢測只需要幾秒鐘，結果會由上而下畫出一條憑證鏈：最上面是網站的用戶憑證，往下依序是中繼憑證和根憑證，每張都列出一般名稱（Common name）、憑證有效期與簽發者。如果伺服器沒有送出中繼憑證，憑證鏈會顯示斷鏈的符號，並提示憑證不是在所有瀏覽器都被信賴、可能需要安裝中繼憑證。

SSL Checker 只會顯示一條憑證鏈路徑，適合快速確認「中繼憑證有沒有裝」；要分析交互憑證與多條憑證鏈路徑，還是要看 SSL Labs 的報告。

## 七、中繼憑證不裝會怎樣？

如果伺服器只送出用戶憑證，則客戶端手上就只會有網站憑證和自己的根憑證信任庫。這會讓憑證鏈中間缺了一段，客戶端也無法建立通往根憑證的憑證鏈路徑，出現「憑證不受信任」的錯誤，例如 Chrome 的 `NET::ERR_CERT_AUTHORITY_INVALID`，或 Firefox 的 `SEC_ERROR_UNKNOWN_ISSUER`。

但麻煩的是，這個錯誤**不一定在每個裝置上都會發生**：

![伺服器如果漏裝中繼憑證、只送出用戶憑證時：電腦版的 Chrome、Edge、Safari 等瀏覽器會試圖讀取用戶憑證的 AIA 欄位，依 caIssuers 網址從 CA 的網站下載中繼憑證，補齊憑證鏈，讓網頁恢復正常；Android App 與 App 內嵌的網頁、呼叫 API 的客戶端程式、部分手機瀏覽器與舊版系統不會自動補鏈，讓客戶端無法將網站憑證串鏈至根憑證而連線失敗](../../assets/tech-column/what-is-cert-chain/aia-fetch.svg)

<small>圖：漏裝中繼憑證時，有的客戶端程式會自動補齊憑證鏈，有的會直接顯示錯誤</small>

- **電腦版瀏覽器通常會自己補鏈**：用戶憑證中有一個「[憑證機構資訊存取](/glossary/authority-information-access/)」（Authority Information Access，AIA）擴充欄位，其中的 caIssuers 項目記載了簽發者憑證的下載網址（《TLS Baseline Requirements》[第 7.1.2.7.7 節](/server-cert-br/7-1-2-7-7/)建議 CA 填寫）。Windows、macOS 上的 Chrome、Edge 與 Safari，發現缺少中繼憑證時，會依這個網址下載憑證回來補齊憑證鏈，這被稱為 AIA 補鏈（AIA fetching）。此外，瀏覽器也可能快取儲存之前瀏覽其他網站時拿到的同一張中繼憑證。
- **Firefox 使用預先下載的憑證清單補鏈**：Firefox 不做 AIA 補鏈，而是預先下載各家 CA 在 CCADB 公開揭露的中繼憑證清單檔案，效果類似上一項。
- **手機和程式不一定會自動補鏈**：Android 原生系統本身不做 AIA 補鏈，App 和 App 內嵌的網頁會直接顯示錯誤；手機瀏覽器會不會補鏈則依品牌與版本而定。此外，curl、Java、Python 等程式，以及金流、API 串接等由其他伺服器程式發起的連線，通常也不會自動補鏈。

不裝中繼憑證的結果就是：網站管理者在自己的環境測試一切正常，但客戶的手機卻打不開，或者合作廠商的系統串接 API 時出現憑證錯誤。所以**中繼憑證一定要裝**，不要依賴客戶端幫您補鏈。安裝完成後，請使用第六節介紹的工具確認伺服器確實送出了中繼憑證。

## 八、根憑證要不要裝在憑證鏈中？

**伺服器送出的憑證鏈不需要包含根憑證**：原因很簡單，客戶端的根憑證信任庫裡本來就該要有這張根憑證，才能代表客戶端信賴這條憑證鏈所簽發的憑證。如果客戶端的信任庫沒有用戶憑證的根憑證，即使伺服器送了含有根憑證的憑證鏈，客戶端也不會因此信賴這張憑證，連線一樣會失敗。所以伺服器送根憑證出去，不會讓驗證比較容易成功，只會讓每一次 TLS 交握時多傳一張憑證佔掉傳輸及運算容量，SSL Labs 也會把多送出的根憑證標示為 `Contains anchor`。

不過「根憑證要不要裝」在 IIS 和其他伺服器軟體上的意義會不太一樣：

- **Apache、Nginx、負載平衡器等（非 IIS）**：管理者設定的憑證鏈檔案內容，就是伺服器實際送出的內容。所以憑證鏈檔案裡只要依序放入用戶憑證、中繼憑證和交互憑證（或者在獨立的中繼憑證檔依序放入，依軟體設定而定），**不要放入根憑證**。如果 CA 給的「CA 憑證」組合包檔案裡同時包含中繼憑證與根憑證，請先確認要不要把檔案中的根憑證移除。
- **IIS（Windows）**：管理者無法直接指定要送出哪些憑證，Windows 會用本機憑證存放區中的憑證自己組合憑證鏈。中繼憑證和交互憑證要匯入本機憑證管理工具（certlm.msc）的「中繼憑證授權單位」，根憑證則要匯入「受信任的根憑證授權單位」；Windows 在組合憑證鏈時，從用戶憑證到根憑證的所有憑證，都需要存放在本機「憑證存放區」中，才能正確組合憑證鏈。但**根憑證本身不會被 IIS 送給客戶端**。公開信賴 CA 的根憑證通常已內建在 Windows 中，或者經由 Windows Update 自動補上。

另外，「安裝根憑證」真正有用的地方是在**客戶端**安裝根憑證：如果網站使用的是企業內部 CA 所簽發的憑證，就需要把內部根憑證安裝到員工電腦的根憑證信任庫中，而不是放進伺服器送出來的憑證鏈。而這也是公開信賴 CA 最有價值的地方——網站管理者不需要花費工夫在每台連線的客戶端一一安裝根憑證，應用程式的廠商會使用自己的更新管道更新客戶端的憑證信任庫。

## 重點整理

- 憑證鏈是把網站的用戶憑證，經由中繼憑證，串鏈至瀏覽器信賴根憑證的一連串憑證組合；每張憑證都用上一層憑證的公開金鑰驗證簽章。
- 根憑證是自簽憑證，它被信賴是因為通過應用程式的根憑證計畫審核，才被收錄進應用程式的憑證信任庫，而不是因為憑證自己對自己簽章。
- CA 在實務上無法使用根憑證直接簽發網站憑證，所以一定會有中繼憑證。
- 交互憑證讓舊裝置也能信賴新的根憑證，但也會產生多條路徑。IIS 會依伺服器本機的憑證信任庫與憑證上的日期資訊自動選擇憑證鏈路徑，讓送出的憑證鏈不一定是客戶端能使用的憑證鏈。
- 舊根憑證或交互憑證到期後，信賴新根憑證的裝置會改走新根憑證路徑，但只信任舊根憑證的舊裝置大多會連不上；伺服器也應該停止送出過期的交互憑證。
- 中繼憑證一定要安裝。電腦版瀏覽器可能會使用 AIA 自動補鏈，但手機 App 與串接 API 的程式通常不會自動補鏈，不要只用自己的環境測試憑證鏈。
- 伺服器送出的憑證鏈不需要包含根憑證；IIS 的根憑證需要匯入 Windows 的憑證信任庫中，是為了讓 Windows 有資料建立正確憑證鏈，根憑證不會在連線中送出去。

## 參考資料

- [RFC 5280：Internet X.509 Public Key Infrastructure Certificate and Certificate Revocation List (CRL) Profile](https://www.rfc-editor.org/rfc/rfc5280.html)
- [RFC 9846：The Transport Layer Security (TLS) Protocol Version 1.3](https://www.rfc-editor.org/rfc/rfc9846.html)
- [Chrome Root Program Policy](https://googlechrome.github.io/chromerootprogram/)
- [Mozilla Root Store Policy](https://www.mozilla.org/en-US/about/governance/policies/security-group/certs/policy/)
- [Mozilla Security Blog：Preloading Intermediate CA Certificates into Firefox](https://blog.mozilla.org/security/2020/11/13/preloading-intermediate-ca-certificates-into-firefox/)
- [Microsoft Learn：Configure intermediate certificates on a computer that's running IIS for server authentication](https://learn.microsoft.com/en-us/troubleshoot/developer/webapps/iis/www-authentication-authorization/configure-intermediate-certificates)
- [Microsoft Learn：Certificate validation fails when a certificate has multiple trusted certification paths to root CAs](https://learn.microsoft.com/en-us/troubleshoot/windows-server/windows-security/secured-website-certificate-validation-fails)
- [Microsoft PKI Blog：Certificate Path Validation in Bridge CA and Cross-Certification Environments](https://learn.microsoft.com/en-us/archive/blogs/pki/certificate-path-validation-in-bridge-ca-and-cross-certification-environments)
- [DigiCert：Windows intermediate certificate troubleshooting](https://knowledge.digicert.com/tutorials/windows-intermediate-certificate-troubleshooting)
- [Let's Encrypt：DST Root CA X3 Expiration (September 2021)](https://letsencrypt.org/docs/dst-root-ca-x3-expiration-september-2021/)
- [Let's Encrypt：Extending Android Device Compatibility for Let's Encrypt Certificates](https://letsencrypt.org/2020/12/21/extending-android-compatibility/)
- [Let's Encrypt：Shortening the Let's Encrypt Chain of Trust](https://letsencrypt.org/2023/07/10/cross-sign-expiration/)
- [Qualys SSL Labs：SSL Server Test](https://www.ssllabs.com/ssltest/)
- [SSL Shopper：SSL Checker](https://www.sslshopper.com/ssl-checker.html)
