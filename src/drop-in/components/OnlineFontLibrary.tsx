"use client";
/**
 * 在线字体馆 · 第 39 轮（2026-11-29）融合进「可变字体游乐场」
 * ============================================================
 * 【来源】用户提供的单页「全集收录 · Google 系统字体 & 中文艺术/可变字体
 *   展示馆」，42 项在线可直接体验字体：Google 系统 6 / 中文非黑体可变 6 /
 *   优雅宋韵·楷意·篆书·诗意衬线 16 / 潮流创意·像素·立体·书法 14。
 *   原文存档：docs/reference/online-fonts/gallery-source.html（数据清单存档版，
 *   交互脚本已精简为数据 + 函数占位；逐卡渲染逻辑移植到本组件）。
 * 【与本文件宿主 VariableFontPlayground 的分工】
 *   原实验室：本地内置 google/fonts ofl 原文件 + 本地子集，fvar 逐轴实测，
 *             管「多轴精确调校」；
 *   本馆：CDN 在线字体，管「广覆盖 + 一眼挑字体」，两者共用 #typography
 *         section 与 M3 主题，不复制对方数据。
 * 【取舍（均为主动决策，非平台限制）】
 *   1. 不下载字体二进制：ZeoSeven 为公益中文分片 CDN、Google Fonts 为在线
 *      CSS，且 42 款全量体积过大；字体 CSS 按当前分组懒注入（module-level
 *      Set 去重），避免首屏 30+ 条并发。
 *   2. 滑块一律 AospExpressiveSlider（全站禁止原生 range 默认圆点）。
 *   3. data 里的 `type` 字段是移植时补的渲染分类键，原清单无此字段；
 *      其余 group/name/en/family/badge/badgeType/url/extraCss/note 逐项照录。
 *   4. Google Sans Flex / Roboto Flex 此处是「CDN 在线版」，与实验室的
 *      本地 fvar 实测版轴范围不同（如 CDN opsz 6..144 vs 本地 1..144），
 *      不混用、不互相覆盖。
 */
import React, { useEffect, useMemo, useState } from 'react';
import { M3ThemeTokens } from '../aosp/dynamicColor';
import { AospExpressiveSlider } from './AospExpressiveSlider';

export interface OnlineFontItem {
  group: string;
  name: string;
  en: string;
  family: string;
  badge: string;
  badgeType?: string;
  url: string;
  extraCss?: string;
  note: string;
  type?: string;
}

export const ONLINE_GROUPS: { id: string; title: string; desc: string }[] = [
  {
    "id": "google",
    "title": "一、Google 新一代系统字体（含 Android 16/17 / Pixel / ChromeOS）",
    "desc": "涵盖 Google Sans Text 弯曲\"2\"、6 轴 Google Sans Flex、Roboto Flex 等"
  },
  {
    "id": "cn-vf",
    "title": "二、非黑体中文可变字体（Variable Fonts）",
    "desc": "突破黑体限制，可在网页平滑调节字重的宋体与圆体"
  },
  {
    "id": "graceful",
    "title": "三、漂亮优雅 · 宋韵 / 楷意 / 篆书 / 诗意衬线（16 款）",
    "desc": "适合书卷气海报、诗词长卷、设计专题与精致排版"
  },
  {
    "id": "creative",
    "title": "四、潮流创意 · 朋克 / 像素 / 书法 / 3D 镂空（14 款）",
    "desc": "极具视觉冲击力的冷门美术标题字体"
  }
];

/** 42 项在线字体（逐项照录，见文件头来源说明） */
export const ONLINE_FONTS: OnlineFontItem[] = [
  {
    "group": "google",
    "name": "Google Sans Text (opsz = 17)",
    "en": "Google Sans · 2025 开源合并正文版",
    "family": "\"Google Sans\", sans-serif",
    "badge": "系统正文 · 弯曲\"2\"",
    "badgeType": "vf",
    "url": "https://fonts.googleapis.com/css2?family=Google+Sans:ital,opsz,wght@0,17..18,400..700;1,17..18,400..700&display=swap",
    "extraCss": "font-optical-sizing: none; font-variation-settings: \"opsz\" 17;",
    "note": "数字 2 与 7 斜笔画微弯，大写 G 带竖钩；Pixel / Gboard 系统正文字体",
    "type": "latin-text"
  },
  {
    "group": "google",
    "name": "Google Sans (opsz = 18)",
    "en": "Google Sans · 标题展示版",
    "family": "\"Google Sans\", sans-serif",
    "badge": "系统标题 · 笔直\"2\"",
    "badgeType": "vf",
    "url": "https://fonts.googleapis.com/css2?family=Google+Sans:ital,opsz,wght@0,17..18,400..700;1,17..18,400..700&display=swap",
    "extraCss": "font-optical-sizing: none; font-variation-settings: \"opsz\" 18;",
    "note": "纯几何直斜线\"2\"，已替代 Roboto 成为 ChromeOS 默认系统字体 · OFL-1.1",
    "type": "latin-display"
  },
  {
    "group": "google",
    "name": "Google Sans Flex",
    "en": "6 轴全能可变系统字体",
    "family": "\"Google Sans Flex\", sans-serif",
    "badge": "6 轴可变",
    "badgeType": "vf",
    "url": "https://fonts.googleapis.com/css2?family=Google+Sans+Flex:opsz,slnt,wdth,wght,GRAD,ROND@6..144,-10..0,25..151,1..1000,0..100,0..100&display=swap",
    "note": "支持字重/字宽/圆角(ROND)/倾斜(slnt)/GRAD/opsz，Pixel 圆润样式核心",
    "type": "gs-flex"
  },
  {
    "group": "google",
    "name": "Roboto Flex",
    "en": "AOSP / Wear OS 新一代可变系统字体",
    "family": "\"Roboto Flex\", sans-serif",
    "badge": "12 轴可变",
    "badgeType": "vf",
    "url": "https://fonts.googleapis.com/css2?family=Roboto+Flex:wdth,wght,GRAD@25..151,100..1000,-200..150&display=swap",
    "note": "Material 3 Expressive & Gemini 客户端逐步替代传统静态 Roboto 的系统字体",
    "type": "roboto-flex"
  },
  {
    "group": "google",
    "name": "Google Sans Code",
    "en": "Gemini / Android Studio 等宽开发字体",
    "family": "\"Google Sans Code\", monospace",
    "badge": "2025 等宽",
    "badgeType": "",
    "url": "https://fonts.googleapis.com/css2?family=Google+Sans+Code:ital,wght@0,300..800;1,300..800&display=swap",
    "note": "区分 0O / 1lI，300~800 字重，专用于代码与终端展示 · OFL-1.1",
    "type": "code"
  },
  {
    "group": "google",
    "name": "Noto 3D Emoji",
    "en": "2026 Pixel 11 / Android 17 系统 3D 表情",
    "family": "system-ui",
    "badge": "~220MB 位图字体",
    "badgeType": "warn",
    "url": "https://github.com/googlefonts/noto-emoji/releases",
    "note": "体积过大不走 @font-face 全量加载；下方展示官方 gstatic 3D PNG 示例与预览站链接",
    "type": "emoji"
  },
  {
    "group": "cn-vf",
    "name": "文渊圆体 SC",
    "en": "WenYuan Rounded SC VF",
    "family": "\"WenYuan Rounded SC VF\", sans-serif",
    "badge": "6 字重可变圆体",
    "badgeType": "vf",
    "url": "https://fontsapi.zeoseven.com/414/main/result.css",
    "note": "简体国标优化，搭配 Google Sans Flex 圆角绝配",
    "type": "vf-cn"
  },
  {
    "group": "cn-vf",
    "name": "文渊宋体 SC",
    "en": "WenYuan Serif SC VF",
    "family": "\"WenYuan Serif SC VF\", serif",
    "badge": "可变宋体",
    "badgeType": "vf",
    "url": "https://fontsapi.zeoseven.com/415/main/result.css",
    "note": "大陆国标字形优化版可变宋体，支持平滑字重过渡",
    "type": "vf-cn"
  },
  {
    "group": "cn-vf",
    "name": "昭源宋体",
    "en": "Chiron Sung HK VF",
    "family": "\"Chiron Sung HK VF\", serif",
    "badge": "可变宋体",
    "badgeType": "vf",
    "url": "https://fontsapi.zeoseven.com/546/main/result.css",
    "note": "面向现代屏幕阅读优化的清晰可变宋体",
    "type": "vf-cn"
  },
  {
    "group": "cn-vf",
    "name": "思源宋体 Variable",
    "en": "Noto Serif CJK VF",
    "family": "\"Noto Serif CJK\", serif",
    "badge": "7 字重可变宋体",
    "badgeType": "vf",
    "url": "https://fontsapi.zeoseven.com/285/main/result.css",
    "note": "超全大字库，由 ZSFT 按字符智能切片实现网页端秒开",
    "type": "vf-cn"
  },
  {
    "group": "cn-vf",
    "name": "昭源环方",
    "en": "Chiron GoRound TC VF",
    "family": "\"Chiron GoRound TC VF\", sans-serif",
    "badge": "10 字重可变圆体",
    "badgeType": "vf",
    "url": "https://fontsapi.zeoseven.com/545/main/result.css",
    "note": "现代高圆角环方造型，字重跨度极大",
    "type": "vf-cn"
  },
  {
    "group": "cn-vf",
    "name": "致一圆体（传承形）",
    "en": "致一圓體_傳承形",
    "family": "\"致一圓體_傳承形\", sans-serif",
    "badge": "2 字重可变圆体",
    "badgeType": "vf",
    "url": "https://fontsapi.zeoseven.com/835/main/result.css",
    "note": "带有传统汉字写法的复古温润圆体",
    "type": "vf-cn"
  },
  {
    "group": "graceful",
    "name": "朱雀仿宋",
    "en": "Zhuque Fangsong",
    "family": "\"Zhuque Fangsong (technical preview)\", serif",
    "badge": "宋韵仿宋 · OFL",
    "badgeType": "",
    "url": "https://fontsapi.zeoseven.com/7/main/result.css",
    "note": "璇玑造字出品，瘦硬俊逸、国风仿宋标杆 · 简体全",
    "type": "static-cn"
  },
  {
    "group": "graceful",
    "name": "京华老宋体",
    "en": "KingHwaOldSong",
    "family": "\"KingHwaOldSong\", serif",
    "badge": "民国老铅字",
    "badgeType": "",
    "url": "https://fontsapi.zeoseven.com/309/main/result.css",
    "note": "源自60年代老字典铅字，书卷气极浓 · 简体全",
    "type": "static-cn"
  },
  {
    "group": "graceful",
    "name": "猫啃网风雅宋",
    "en": "MaoKenWangFengYaSong",
    "family": "\"MaoKenWangFengYaSong\", serif",
    "badge": "清冷雅宋 · OFL",
    "badgeType": "",
    "url": "https://fontsapi.zeoseven.com/175/main/result.css",
    "note": "纤细舒展、横细竖挺 · 适合轻奢杂志导语 · 简体全",
    "type": "static-cn"
  },
  {
    "group": "graceful",
    "name": "汇文仿宋",
    "en": "Huiwen-Fangsong",
    "family": "\"Huiwen-Fangsong\", serif",
    "badge": "旧版诗集风",
    "badgeType": "",
    "url": "https://fontsapi.zeoseven.com/440/main/result.css",
    "note": "修长温润的民国书信与诗集质感 · 免费商用",
    "type": "static-cn"
  },
  {
    "group": "graceful",
    "name": "屏显臻宋",
    "en": "Clear Han Serif",
    "family": "\"Clear Han Serif\", serif",
    "badge": "屏幕清秀宋体",
    "badgeType": "",
    "url": "https://fontsapi.zeoseven.com/79/main/result.css",
    "note": "针对高清屏幕优化的清亮典雅阅读宋体",
    "type": "static-cn"
  },
  {
    "group": "graceful",
    "name": "源古宋体",
    "en": "YuanGuSong-TGC Book",
    "family": "\"YuanGuSong-TGC Book\", serif",
    "badge": "传承明朝 · OFL",
    "badgeType": "",
    "url": "https://fontsapi.zeoseven.com/612/main/result.css",
    "note": "传统汉字骨架与刀刻明朝体角饰",
    "type": "static-cn"
  },
  {
    "group": "graceful",
    "name": "霞鹜文楷",
    "en": "LXGW WenKai",
    "family": "\"LXGW WenKai\", cursive",
    "badge": "文艺楷体 · OFL",
    "badgeType": "",
    "url": "https://fontsapi.zeoseven.com/292/main/result.css",
    "note": "融合 Klee One 的温婉硬笔楷体，口碑极佳 · 简体全",
    "type": "static-cn"
  },
  {
    "group": "graceful",
    "name": "霞鹜臻楷",
    "en": "LXGW ZhenKai GB",
    "family": "\"LXGW ZhenKai GB\", cursive",
    "badge": "硬笔书信 · OFL",
    "badgeType": "",
    "url": "https://fontsapi.zeoseven.com/2/main/result.css",
    "note": "起收笔更偏传统钢笔/楷书提按顿挫 · 简体全",
    "type": "static-cn"
  },
  {
    "group": "graceful",
    "name": "沐瑶软笔手写体",
    "en": "Muyao-Softbrush",
    "family": "\"Muyao-Softbrush\", cursive",
    "badge": "细软毛笔",
    "badgeType": "",
    "url": "https://fontsapi.zeoseven.com/122/main/result.css",
    "note": "纤细柔和、治愈系手账与明信片字体 · 免费商用",
    "type": "static-cn"
  },
  {
    "group": "graceful",
    "name": "清松手写体 1",
    "en": "JasonHandwriting1",
    "family": "\"JasonHandwriting1\", cursive",
    "badge": "自然钢笔手迹",
    "badgeType": "",
    "url": "https://fontsapi.zeoseven.com/253/main/result.css",
    "note": "真实手写随性字迹，清爽不矫揉 · 免费商用",
    "type": "static-cn"
  },
  {
    "group": "graceful",
    "name": "宋骨黑体",
    "en": "宋骨黑圆体 · OFL",
    "family": "\"宋骨黑体Medium\", sans-serif",
    "badge": "宋黑融合",
    "badgeType": "",
    "url": "https://fontsapi.zeoseven.com/2174/main/result.css",
    "note": "黑体之骨 + 宋体喇叭口转角之韵 · 2026 新晋字库",
    "type": "static-cn"
  },
  {
    "group": "graceful",
    "name": "霞鹜篆书",
    "en": "LXGW Seal · OFL",
    "family": "\"LXGW Seal\", serif",
    "badge": "古典小篆",
    "badgeType": "",
    "url": "https://fontsapi.zeoseven.com/2424/main.woff2",
    "note": "罕见的在线可用开源篆书字体，适合印章与落款",
    "type": "static-cn"
  },
  {
    "group": "graceful",
    "name": "Kaisei Decol",
    "en": "Google Fonts · 水滴饰角",
    "family": "\"Kaisei Decol\", serif",
    "badge": "日系短句",
    "badgeType": "warn",
    "url": "https://fonts.googleapis.com/css2?family=Kaisei+Decol:wght@400;500;700&display=swap",
    "note": "笔画末端带花瓣水滴装饰，复古华丽（少数字会回退）",
    "type": "static-cn"
  },
  {
    "group": "graceful",
    "name": "Shippori Mincho",
    "en": "Google Fonts · 文学明朝",
    "family": "\"Shippori Mincho\", serif",
    "badge": "日系短句",
    "badgeType": "warn",
    "url": "https://fonts.googleapis.com/css2?family=Shippori+Mincho:wght@400;500;700&display=swap",
    "note": "宛如日本文学小说内页的秀美明朝体（少数字会回退）",
    "type": "static-cn"
  },
  {
    "group": "graceful",
    "name": "Yuji Syuku",
    "en": "Google Fonts · 书法行楷",
    "family": "\"Yuji Syuku\", serif",
    "badge": "日系短句 · OFL",
    "badgeType": "warn",
    "url": "https://fonts.googleapis.com/css2?family=Yuji+Syuku&display=swap",
    "note": "沉稳文雅、静水流深的书法家手书风格",
    "type": "static-cn"
  },
  {
    "group": "graceful",
    "name": "Hina Mincho",
    "en": "Google Fonts · 古典细衬线",
    "family": "\"Hina Mincho\", serif",
    "badge": "日系短句",
    "badgeType": "warn",
    "url": "https://fonts.googleapis.com/css2?family=Hina+Mincho&display=swap",
    "note": "略带娇俏古风的小众纤细明朝体",
    "type": "static-cn"
  },
  {
    "group": "creative",
    "name": "铁蒺藜体",
    "en": "Tiejili SC · OFL",
    "family": "\"Tiejili SC\", sans-serif",
    "badge": "尖锐朋克",
    "badgeType": "",
    "url": "https://fontsapi.zeoseven.com/100/main/result.css",
    "note": "末端带棘刺倒角，游戏与潮流摇滚标题利器 · 简体全",
    "type": "static-cn"
  },
  {
    "group": "creative",
    "name": "得意黑",
    "en": "Smiley Sans · OFL",
    "family": "\"Smiley Sans Oblique\", sans-serif",
    "badge": "窄斜潮牌",
    "badgeType": "",
    "url": "https://fontsapi.zeoseven.com/92/main/result.css",
    "note": "窄长右斜、几何与人文弧度兼备 · 简体全",
    "type": "static-cn"
  },
  {
    "group": "creative",
    "name": "极影毁片圆",
    "en": "胶片破坏圆体 · OFL",
    "family": "\"极影毁片圆Medium\", sans-serif",
    "badge": "手绘胶片",
    "badgeType": "",
    "url": "https://fontsapi.zeoseven.com/190/main/result.css",
    "note": "带微小手绘抖动与老胶片颗粒感的圆体 · 简体全",
    "type": "static-cn"
  },
  {
    "group": "creative",
    "name": "汇文明朝体",
    "en": "Huiwen-mincho",
    "family": "\"Huiwen-mincho\", serif",
    "badge": "民国旧书刊",
    "badgeType": "",
    "url": "https://fontsapi.zeoseven.com/256/main/result.css",
    "note": "老铅印油墨浸润质感 · 简体全",
    "type": "static-cn"
  },
  {
    "group": "creative",
    "name": "汇文港黑",
    "en": "Huiwen-HKHei",
    "family": "\"Huiwen-HKHei\", sans-serif",
    "badge": "港风老招牌",
    "badgeType": "",
    "url": "https://fontsapi.zeoseven.com/439/main/result.css",
    "note": "上世纪香港霓虹灯牌与复古杂志厚重黑体 · 简体全",
    "type": "static-cn"
  },
  {
    "group": "creative",
    "name": "上图东观体",
    "en": "STDongGuanTi",
    "family": "\"STDongGuanTi\", serif",
    "badge": "禁商用 · 古籍雕版",
    "badgeType": "warn",
    "url": "https://fontsapi.zeoseven.com/488/main/result.css",
    "note": "上海图书馆古籍刻本风 · 仅限非盈利/个人展示",
    "type": "static-cn"
  },
  {
    "group": "creative",
    "name": "金字社统方体",
    "en": "JinzisheTongfang · OFL",
    "family": "\"JinzisheTongfang\", monospace",
    "badge": "像素点阵",
    "badgeType": "",
    "url": "https://fontsapi.zeoseven.com/1/main/result.css",
    "note": "简繁日全覆盖像素方块科技体 · 简体全",
    "type": "static-cn"
  },
  {
    "group": "creative",
    "name": "临海隶书",
    "en": "临海体",
    "family": "\"临海体\", serif",
    "badge": "汉隶古风",
    "badgeType": "",
    "url": "https://fontsapi.zeoseven.com/229/main/result.css",
    "note": "舒展宽博、蚕头燕尾 · 免费商用 · 简体全",
    "type": "static-cn"
  },
  {
    "group": "creative",
    "name": "钟齐流江毛草",
    "en": "Liu Jian Mao Cao · OFL",
    "family": "\"Liu Jian Mao Cao\", cursive",
    "badge": "飞白草书",
    "badgeType": "",
    "url": "https://fonts.googleapis.com/css2?family=Liu+Jian+Mao+Cao&display=swap",
    "note": "狂放奔逸、飞白笔触强烈 · Google Fonts 收录",
    "type": "static-cn"
  },
  {
    "group": "creative",
    "name": "有字库龙藏体",
    "en": "Long Cang · OFL",
    "family": "\"Long Cang\", cursive",
    "badge": "潇洒行草",
    "badgeType": "",
    "url": "https://fonts.googleapis.com/css2?family=Long+Cang&display=swap",
    "note": "兼具行书流畅与辨识度 · Google Fonts 收录",
    "type": "static-cn"
  },
  {
    "group": "creative",
    "name": "霞鹜漫黑",
    "en": "LXGW Marker Gothic",
    "family": "\"LXGW Marker Gothic\", sans-serif",
    "badge": "马克笔手写",
    "badgeType": "",
    "url": "https://fonts.googleapis.com/css2?family=LXGW+Marker+Gothic&display=swap",
    "note": "粗头马克笔手写漫画黑体（部分偏传统字形）",
    "type": "static-cn"
  },
  {
    "group": "creative",
    "name": "Rampart One",
    "en": "Google Fonts · 3D 立体",
    "family": "\"Rampart One\", sans-serif",
    "badge": "日系短句 · 3D",
    "badgeType": "warn",
    "url": "https://fonts.googleapis.com/css2?family=Rampart+One&display=swap",
    "note": "字形自带双层矢量 3D 阴影轮廓，潮玩感十足",
    "type": "static-cn"
  },
  {
    "group": "creative",
    "name": "Train One",
    "en": "Google Fonts · 双线镂空",
    "family": "\"Train One\", sans-serif",
    "badge": "日系短句 · 镂空",
    "badgeType": "warn",
    "url": "https://fonts.googleapis.com/css2?family=Train+One&display=swap",
    "note": "内外双线勾勒出的空心大字，极具艺术展海报感",
    "type": "static-cn"
  },
  {
    "group": "creative",
    "name": "DotGothic16",
    "en": "Google Fonts · 16px 点阵",
    "family": "\"DotGothic16\", monospace",
    "badge": "日系短句 · 像素",
    "badgeType": "warn",
    "url": "https://fonts.googleapis.com/css2?family=DotGothic16&display=swap",
    "note": "还原老式掌机与电子屏幕 16×16 点阵美学",
    "type": "static-cn"
  }
];

const FONT_CSS_INJECTED = new Set<string>();
const isFontCss = (u: string) =>
  u.startsWith('https://fonts.googleapis.com/css2') || u.startsWith('https://fontsapi.zeoseven.com/');

/** 按当前可见卡片注入字体 CSS；woff2 走 @font-face，其余走 <link rel=stylesheet> */
function ensureFontCss(urls: string[]): void {
  urls.forEach((u) => {
    if (FONT_CSS_INJECTED.has(u)) return;
    FONT_CSS_INJECTED.add(u);
    if (u.endsWith('.woff2')) {
      const st = document.createElement('style');
      st.textContent =
        '@font-face{font-family:"LXGW Seal";src:url("' + u +
        '") format("woff2");font-style:normal;font-weight:400;font-display:swap;}';
      document.head.appendChild(st);
      return;
    }
    if (!isFontCss(u)) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = u;
    document.head.appendChild(link);
  });
}

const CODE_SAMPLE = 'const ok = (o0, l1I) => o0 !== l1I && "2026"; // 0O 1lI != ===';

export interface OnlineFontLibraryProps {
  theme: M3ThemeTokens;
}

export const OnlineFontLibrary: React.FC<OnlineFontLibraryProps> = ({ theme }) => {
  const [cat, setCat] = useState<string>('all');
  const [query, setQuery] = useState<string>('');
  const [text, setText] = useState<string>('山中何事，松花酿酒，春水煎茶。2026 & 27 AaBbGg');
  const [size, setSize] = useState<number>(28);
  const [wght, setWght] = useState<number>(400);
  const [mixFlex, setMixFlex] = useState<boolean>(true);
  const [toast, setToast] = useState<string>('');
  const [axes, setAxes] = useState<Record<string, Record<string, number>>>({
    'gs-flex': { wght: 500, rond: 80, wdth: 100, slnt: 0 },
    'roboto-flex': { wght: 500, wdth: 100, grad: 0 },
  });

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ONLINE_FONTS.filter((f) => {
      if (cat !== 'all' && f.group !== cat) return false;
      if (!q) return true;
      return [f.name, f.en, f.badge, f.note].some((v) => (v || '').toLowerCase().includes(q));
    });
  }, [cat, query]);

  useEffect(() => {
    ensureFontCss(visible.map((f) => f.url));
  }, [visible]);

  const setAxis = (key: string, axis: string, v: number) =>
    setAxes((p) => ({ ...p, [key]: { ...p[key], [axis]: v } }));

  const stackOf = (f: OnlineFontItem) =>
    f.group === 'google' || !mixFlex ? f.family : '"Google Sans Flex", ' + f.family;

  const previewStyle = (f: OnlineFontItem): React.CSSProperties => {
    const base: React.CSSProperties = {
      fontFamily: stackOf(f),
      fontSynthesis: 'none',
      fontOpticalSizing: 'none',
    };
    if (f.type === 'code') {
      return { ...base, fontSize: '15.5px', fontWeight: Math.min(800, Math.max(300, wght)) };
    }
    const s: React.CSSProperties = { ...base, fontSize: size + 'px' };
    if (f.type === 'latin-text' || f.type === 'latin-display') {
      s.fontWeight = Math.min(700, Math.max(400, wght));
      s.fontVariationSettings = f.type === 'latin-text' ? '"opsz" 17' : '"opsz" 18';
    } else if (f.type === 'gs-flex') {
      const a = axes['gs-flex'];
      s.fontWeight = a.wght;
      s.fontVariationSettings = '"ROND" ' + a.rond + ', "wdth" ' + a.wdth + ', "slnt" ' + a.slnt + ', "opsz" 48';
    } else if (f.type === 'roboto-flex') {
      const a = axes['roboto-flex'];
      s.fontWeight = a.wght;
      s.fontVariationSettings = '"wdth" ' + a.wdth + ', "GRAD" ' + a.grad;
    } else {
      s.fontWeight = wght;
    }
    return s;
  };

  const copyCss = (f: OnlineFontItem) => {
    const importLine = f.url.endsWith('.woff2')
      ? '@font-face {\n  font-family: ' + f.family.split(',')[0] + ';\n  src: url("' + f.url + '") format("woff2");\n}'
      : '@import url("' + f.url + '");';
    const extra = f.extraCss ? '\n  ' + f.extraCss : '';
    const snippet = f.type === 'emoji'
      ? f.url
      : importLine + '\n\n.my-text {\n  font-family: ' + stackOf(f) + ';' + extra + '\n}';
    const clip = navigator.clipboard;
    if (!clip) return;
    clip.writeText(snippet).then(() => {
      setToast('已复制「' + f.name + '」的 CSS 引入代码');
      window.setTimeout(() => setToast(''), 2000);
    }).catch(() => { /* 剪贴板不可用时静默 */ });
  };

  const pillCls = (t?: string) =>
    'shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap ' +
    (t === 'vf'
      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
      : t === 'warn'
        ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
        : 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300');

  const tabBtn = (id: string, label: string, n: number) => {
    const active = cat === id;
    return (
      <button
        key={id}
        type="button"
        onClick={() => setCat(id)}
        style={active ? { backgroundColor: theme.primary, borderColor: theme.primary, color: theme.onPrimary } : undefined}
        className={'rounded-full border px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ' +
          (active ? '' : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800')}
      >
        {label} ({n})
      </button>
    );
  };

  const axisSliders = (f: OnlineFontItem) => {
    if (f.type === 'gs-flex') {
      const a = axes['gs-flex'];
      return (
        <div className="grid grid-cols-1 gap-1 rounded-lg bg-slate-50 dark:bg-slate-950/60 p-2">
          <AospExpressiveSlider label="字重 wght" value={a.wght} min={100} max={1000} step={1} size="xs" compact unit="" accentHex={theme.primary} theme={theme} onChange={(v) => setAxis('gs-flex', 'wght', v)} />
          <AospExpressiveSlider label="圆角 ROND" value={a.rond} min={0} max={100} step={1} size="xs" compact unit="" accentHex={theme.primary} theme={theme} onChange={(v) => setAxis('gs-flex', 'rond', v)} />
          <AospExpressiveSlider label="字宽 wdth" value={a.wdth} min={40} max={150} step={1} size="xs" compact unit="" accentHex={theme.primary} theme={theme} onChange={(v) => setAxis('gs-flex', 'wdth', v)} />
        </div>
      );
    }
    if (f.type === 'roboto-flex') {
      const a = axes['roboto-flex'];
      return (
        <div className="grid grid-cols-1 gap-1 rounded-lg bg-slate-50 dark:bg-slate-950/60 p-2">
          <AospExpressiveSlider label="字重 wght" value={a.wght} min={100} max={1000} step={1} size="xs" compact unit="" accentHex={theme.primary} theme={theme} onChange={(v) => setAxis('roboto-flex', 'wght', v)} />
          <AospExpressiveSlider label="字宽 wdth" value={a.wdth} min={35} max={150} step={1} size="xs" compact unit="" accentHex={theme.primary} theme={theme} onChange={(v) => setAxis('roboto-flex', 'wdth', v)} />
          <AospExpressiveSlider label="笔画梯度 GRAD" value={a.grad} min={-200} max={150} step={1} size="xs" compact unit="" accentHex={theme.primary} theme={theme} onChange={(v) => setAxis('roboto-flex', 'grad', v)} />
        </div>
      );
    }
    return null;
  };

  const fontCard = (f: OnlineFontItem) => (
    <article key={f.name} className="flex flex-col gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
      <div className="flex items-start justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{f.name}</div>
          <div className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">{f.en}</div>
        </div>
        <span className={pillCls(f.badgeType)}>{f.badge}</span>
      </div>

      {f.type === 'emoji' ? (
        <div className="flex items-center gap-3 py-2">
          <img src="https://fonts.gstatic.com/s/e/noto3demoji/latest/1f60a/128.png" width={56} height={56} alt="Noto 3D Emoji 示例" />
          <div className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            官方 CDN 3D 渲染示例（约 220MB 位图字体不走全量加载）<br />
            <a href="https://googlefonts.github.io/noto-emoji-files/" target="_blank" rel="noopener noreferrer" style={{ color: theme.primary }} className="font-semibold no-underline">
              打开全量 3D Emoji 在线浏览站 ↗
            </a>
          </div>
        </div>
      ) : (
        <div
          className={'min-h-[76px] break-words leading-relaxed py-1 text-slate-900 dark:text-white ' +
            (f.type === 'code' ? 'rounded-lg bg-slate-50 dark:bg-slate-950/60 px-3 font-mono' : '')}
          style={previewStyle(f)}
        >
          {f.type === 'code' ? CODE_SAMPLE : text}
        </div>
      )}

      {axisSliders(f)}

      <div className="flex items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-2">
        <span className="flex-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">{f.note}</span>
        <button
          type="button"
          onClick={() => copyCss(f)}
          style={{ color: theme.primary, borderColor: theme.primary }}
          className="shrink-0 rounded-full border px-3 py-1 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          {f.type === 'emoji' ? '复制发布页' : '复制 CSS'}
        </button>
      </div>
    </article>
  );

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
      <div className="min-w-0">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          在线字体馆 · 42 项 CDN 字体（第 39 轮融合）
        </h3>
        <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Google 系统新字体、非黑体中文可变字体，以及两批 30 款线上免费艺术与优雅中文字体。
          来源单页存档于 <code className="font-mono">docs/reference/online-fonts/gallery-source.html</code>；
          字体 CSS 按当前分组懒注入，不下载二进制。与上方「本地 fvar 实测多轴实验室」互补：一个求广，一个求准。
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {tabBtn('all', '全部', ONLINE_FONTS.length)}
        {ONLINE_GROUPS.map((g) => tabBtn(g.id, g.title.split('、')[0].replace(/^[一二三四]、/, ''), ONLINE_FONTS.filter((f) => f.group === g.id).length))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="输入任意测试文字（中文/英文/数字混排）..."
          style={{ outlineColor: theme.primary }}
          className="min-w-[240px] flex-[2] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:outline-2"
        />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索字体名或风格..."
          className="min-w-[150px] flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
        />
        <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
          <input type="checkbox" checked={mixFlex} onChange={(e) => setMixFlex(e.target.checked)} />
          英文自动混排 Google Sans Flex
        </label>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1">
        <AospExpressiveSlider label="预览字号" value={size} min={18} max={54} step={1} size="xs" compact unit="px" accentHex={theme.primary} theme={theme} onChange={setSize} />
        <AospExpressiveSlider label="全局字重" value={wght} min={200} max={900} step={10} size="xs" compact unit="" accentHex={theme.primary} theme={theme} onChange={setWght} />
      </div>

      {ONLINE_GROUPS.filter((g) => cat === 'all' || cat === g.id).map((g) => {
        const items = visible.filter((f) => f.group === g.id);
        if (items.length === 0) return null;
        return (
          <div key={g.id} className="space-y-2">
            <div className="flex flex-wrap items-baseline gap-2">
              <h4 className="text-[13px] font-semibold text-slate-800 dark:text-slate-200">{g.title}</h4>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">{g.desc} · 共 {items.length} 项</span>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-3">{items.map(fontCard)}</div>
          </div>
        );
      })}

      {visible.length === 0 && (
        <p className="text-xs text-slate-500 dark:text-slate-400">没有匹配「{query}」的字体，换个关键词试试。</p>
      )}

      <div
        className={'pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900 px-5 py-2.5 text-xs text-white transition-opacity ' +
          (toast ? 'opacity-100' : 'opacity-0')}
      >
        {toast || '已复制 CSS 引入代码'}
      </div>
    </div>
  );
};
