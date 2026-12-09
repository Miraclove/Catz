# Catz 圣诞信

中英首发文本、两个可独立使用的海报画板，以及同一只布偶猫的实拍图源。 [首发文案](launch-copy.md) · [图源和候选 SHA](sources.json)

| 画板 | 简体中文 | English |
| --- | --- | --- |
| 1200×630 | [可编辑横版](posters.html?format=landscape&lang=zh) · [WebP](exports/catz-invitation-1200x630-zh.webp) | [Editable landscape](posters.html?format=landscape&lang=en) · [WebP](exports/catz-invitation-1200x630-en.webp) |
| 1080×1920 | [可编辑竖版](posters.html?format=portrait&lang=zh) · [WebP](exports/catz-invitation-1080x1920-zh.webp) | [Editable portrait](posters.html?format=portrait&lang=en) · [WebP](exports/catz-invitation-1080x1920-en.webp) |

用浏览器打开 `posters.html` 可离线预览，文案、字号、图片摆位和背景可在 HTML/CSS 内编辑。把浏览器视口设为画板尺寸，再加上 `&export=1` 可保存原尺寸图片。雪夜窗景、布偶猫和闭盒是实际工坊的同一张运行截图，卡图来自两个样例收件人的实际下载。

两个语言版本共用 `christmas/`。审核时可用 `&activity=` 传入经 URL 编码的本地工坊地址，海报里的按钮会打开对应语言。四张 WebP 从原尺寸 PNG 导出，完整生成命令随 Run `run_d330ef797892` 的 `marketing/README.md` 保存。
