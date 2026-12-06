---
slug: "tech-column-online"
title: "「技術專欄」上線：第一篇談 clientAuth EKU 移除與電子公文憑證"
date: 2026-12-07
category: "站務公告"
summary: "新增技術專欄，收錄憑證與 Web PKI 的實務文章。第一篇說明公開信賴的 SSL/TLS 憑證將不再包含用戶端驗證，以及電子公文交換系統（jAgent）的憑證該如何因應。"
tags: ["技術專欄", "clientAuth EKU"]
---

本站新增[技術專欄](/tech-column-blog/)，收錄憑證與 Web PKI 的實務文章，說明政策異動會造成什麼影響、該怎麼因應。

第一篇文章：[公開信賴的 SSL/TLS 憑證將不再包含用戶端驗證，電子公文交換系統的憑證該怎麼辦？](/tech-column-blog/clientauth-eku-removal/)

依 Google Chrome Root Program 政策，自 2027 年 3 月 15 日起，公開信賴的 SSL/TLS 憑證只能包含伺服器驗證（serverAuth）用途。過去借用網站憑證與公文統合交換中心進行 mTLS 驗證的電子公文交換系統（jAgent），屆時需要改用專用的憑證。文章整理了：

- clientAuth EKU 是什麼，以及它在憑證中的位置
- Chrome Root Program 限制 clientAuth 的發展歷程
- 國內 CA 廠商的因應做法
- 如何辨識手上的憑證是否包含 clientAuth，以及電子公文交換系統的憑證該怎麼處理
