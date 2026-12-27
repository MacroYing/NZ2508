# Sarasa Gothic SC 字体子集

- 字族：Sarasa Gothic SC（更纱黑体 SC）
- 字重：400 Regular / 600 SemiBold / 700 Bold
- 覆盖：GB2312 6763 字 +《通用规范汉字表》8105 字，以及站点源码中用到的字符。
- 切分：拉丁与符号 1 片/字重，常用 CJK 每 1024 个 Unicode 码位一片，生僻字合并为 cjk-rare，共 75 个 WOFF2 文件，浏览器按 unicode-range 按需加载。
- 完整常用汉字与生僻姓名用字可用；极少数未收录字符回退到系统字体。
- 许可证：SIL Open Font License 1.1，见同目录 OFL.txt。
- 重新生成：`python3 scripts/build-fonts.py --src /path/to/SarasaGothicSC-ttf`。
