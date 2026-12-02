// 「收起原文」原地窄条的结构自检（纯 Node，不看渲染效果）：
// 窄条是纯 DOM 行为，没有 jsdom 就跑不了真交互；这里盯的是几条容易改坏的契约：
//   ① 窄条要有独立标记，扫描器必须跳过它（否则它自己会被当成一份 MediaInfo）；
//   ② 配色跟着页面走，不能跟着卡片主题走（浅色站点 + 暗色卡片 = 浅底浅字）；
//   ③ 还原路径（切悬浮 / 收起卡片 / 关选项）必须把窄条一起摘掉，不留孤儿；
//   ④ 关掉开关时「点开过的窄条」要复位。
// 运行：node tests/sourcebar.test.cjs
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', 'mediainfo-card.user.js');
const js = fs.readFileSync(SRC, 'utf8');
const css = (js.match(/const CSS = `([\s\S]*?)`;/) || [])[1] || '';

let fail = 0, pass = 0;
const check = (name, ok, extra) => {
  if (ok) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' → ' + extra : '')); }
};

console.log('窄条结构自检');

// ① 标记与扫描器
check('窄条带 data-mi-srcbar 标记', /setAttribute\('data-mi-srcbar', '1'\)/.test(js));
check('readText 取文字前剔掉窄条', /querySelectorAll\('\.mi-root, \[data-mi-host\], \.mi-fab, \[data-mi-srcbar\]'\)/.test(js));
check('扫描 DFS 跳过窄条', /hasAttribute\('data-mi-host'\) \|\| el\.hasAttribute\('data-mi-srcbar'\)/.test(js));

// ② 配色跟页面
check('窄条配色用页面底色判定（srcBarDark）', /function srcBarDark\(/.test(js) && /if \(srcBarDark\(node\)\)/.test(js));
check('窄条不再直接套卡片主题', !/if \(detectTheme\(\) === 'dark'\) bar\.setAttribute\('data-mi-dark'/.test(js));
check('深色一套变量单独定义', /\.mi-srcbar\[data-mi-dark="1"\]/.test(css));

// ③ 还原路径
check('restoreSources 逐个摘掉窄条', /for \(const h of hiddenSources\) \{[\s\S]{0,200}?removeSrcBar\(h\);/.test(js));
check('restoreSources 之后 hiddenSources 清空', /hiddenSources = \[\];\n    return back;/.test(js));
check('applySourceReplace 末尾同步窄条', /syncSrcBars\(\);\n    return main;/.test(js));

// ④ 开关复位
check('关掉开关时复位「已点开」状态', /if \(!state\.replaceSource\) state\.srcBarOpen = false;/.test(js));
check('三处入口都走 setReplaceSource', (js.match(/setReplaceSource\(/g) || []).length >= 4, (js.match(/setReplaceSource\(/g) || []).length);

// ⑤ 一个洞只留一条（被藏的祖先里再藏一层时不重复插）
check('只给最外层「洞」补窄条', /function srcHoles\(\)[\s\S]{0,400}?!live\.some\(o => o !== h && o\.el\.contains\(h\.el\)\)/.test(js));
check('原本就 display:none 的不算洞', /h\.display !== 'none'/.test(js));

// ⑥ 表格里不能直接把 div 插进 tbody
check('行被收时包一层 tr > td', /node\.tagName === 'TR'[\s\S]{0,600}?td\.colSpan/.test(js));

console.log(fail ? '\n失败 ' + fail + ' 项' : '\n全部通过（' + pass + ' 条）');
process.exit(fail ? 1 : 0);
