---
slug: "tech-column-dcv-series"
title: "技術專欄新系列：網域控管權驗證教學（1）～（4）"
date: 2026-12-15
category: "站務公告"
summary: "技術專欄新增「網域控管權驗證教學」系列文章，共 4 篇，從驗證方法的選擇、HTTP 檔案驗證與 DNS TXT 驗證的操作步驟，到驗證失敗的錯誤排解。"
tags: ["技術專欄", "網域控管權驗證"]
---

[技術專欄](/tech-column-blog/)新增「網域控管權驗證教學」系列文章。申請 SSL/TLS 憑證時，CA 一定會要求完成網域控管權驗證，這個系列一共 4 篇，帶您一步一步完成驗證：

1. [什麼是網域控管權驗證？HTTP 檔案驗證和 DNS TXT 驗證如何選擇](/tech-column-blog/domain-control-validation/)：為什麼要做驗證、兩種驗證方法的差別與適用情境，以及驗證期間為什麼要開放國外 IP 連線。
2. [HTTP 檔案驗證，在 IIS、Apache、Nginx 置放 /.well-known/pki-validation 驗證檔案](/tech-column-blog/dcv-http-file/)：驗證檔要放在哪裡、各種網站伺服器的操作步驟，以及重新導向、CDN 與 WAF 的注意事項。
3. [DNS TXT 驗證，在 Cloudflare、AWS Route 53、GCP、Azure、HiNet、Windows DNS 新增 TXT 紀錄](/tech-column-blog/dcv-dns-txt/)：TXT 紀錄的名稱該怎麼填、如何查出網域的 DNS 代管服務商，以及各平台的設定步驟。
4. [驗證失敗怎麼辦？CAA、SERVFAIL、DNSSEC 與多視角佐證的錯誤排解](/tech-column-blog/dcv-troubleshooting/)：整理常見的驗證失敗原因與處理方式。
