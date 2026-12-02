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
check('applySourceReplace 末尾同步窄条', /syncSrcBars\(\);\n    if \(hiddenSources\.some/.test(js));

// ④ 开关复位
check('关掉开关时复位「已点开」状态', /if \(!state\.replaceSource\) state\.srcBarOpen = false;/.test(js));
check('三处入口都走 setReplaceSource', (js.match(/setReplaceSource\(/g) || []).length >= 4, (js.match(/setReplaceSource\(/g) || []).length);

// ⑤ 一个洞只留一条（被藏的祖先里再藏一层时不重复插）
check('只给最外层「洞」补窄条', /function srcHoles\(\)[\s\S]{0,400}?!live\.some\(o => o !== h && o\.el\.contains\(h\.el\)\)/.test(js));
check('原本就 display:none 的不算洞', /h\.display !== 'none'/.test(js));

// ⑥ 表格里不能直接把 div 插进 tbody
check('行被收时包一层 tr > td', /node\.tagName === 'TR'[\s\S]{0,600}?td\.colSpan/.test(js));

// ⑦ 混排块（说明 + MediaInfo 在同一个引用框里）按段落切
check('有段落切片函数 miTextSeg', /function miTextSeg\(scope, dry\)/.test(js));
check('切片前后有别的字才动（整块就是原文时收整块）', /const outsideBare = outText/.test(js) && js.indexOf('if (outsideBare <= 8) return scope;') > 0 && js.indexOf('if (outside <= 8) return null;') > 0);
check('「引用」「General」这类标签不算别的字', js.indexOf("replace(/引用|引自|代码|quote/gi, '')") > 0);
check('窄条行数按屏幕行算（br / 一块一行也要数对）', /text = textLines\(node\) \|\| readText\(node\)/.test(js));
check('已经切过就沿用，不重新切', /const had = scope\.querySelector && scope\.querySelector\('\[data-mi-seg\]'\);[\s\S]{0,80}?return dry \? scope : had;/.test(js));
check('文本按行切开（div / br / pre 三种排版）', /function miLines\(scope\)/.test(js) && /createTreeWalker\(scope, NodeFilter\.SHOW_TEXT \| NodeFilter\.SHOW_ELEMENT/.test(js));
check('textLines 给块级元素补换行', /querySelectorAll\('div,p,li,tr,td,pre,blockquote,section,article,h1,h2,h3,h4,h5,h6,dd,dt,fieldset'\)/.test(js));
check('切片用 contents，展开时保持原排版', /\.mi-src-seg \{ display: contents !important; \}/.test(css));
check('扫描 DFS 跳过切片节点', /el\.hasAttribute\('data-mi-src'\) \|\| el\.hasAttribute\('data-mi-seg'\)/.test(js));
check('锚点落在切片里时直接沿用那一段', /anchor\.closest\('\[data-mi-seg\]'\)[\s\S]{0,60}?return inSeg;/.test(js));
check('站点面板判定排除「包着锚点」的容器', /if \(n === anchor \|\| n\.contains\(anchor\)\) return;/.test(js));
check('外层比原文多出别的字就不往上收', /replace\(\/\[\\s\\u3000\]\+\/g, ''\)\.length - baseChars > 8/.test(js));

// ⑧ 首屏「该收却没收起」的自愈 + 段头行内前缀
check('有待办判定 collapsePending', /function collapsePending\(\)/.test(js));
check('识别我们插入的节点被站点重绘冲掉', /function ourNodesLost\(\)/.test(js));
check('首屏重试有次数上限', /const COLLAPSE_GAPS = \[180, 600, 1600, 3500\]/.test(js));
check('重试只补收起、不重建卡片', /if \(inline\) \{ try \{ applySourceReplace\(\); \}/.test(js));
check('重试只在开局 20 秒内做', /Date\.now\(\) - START_AT < 20000/.test(js));
check('锚点被换掉时不做指纹跳过', /const staleAnchor = state\.infos\.some\(i => i\.anchor && !i\.anchor\.isConnected\);/.test(js));
check('观察器把「我们的节点丢了」当成真变化', js.indexOf('const lost = state.infos.length > 0 && ourNodesLost();') > 0 && js.indexOf('const gap = lost ? 300') > 0);
check('段头允许压在行中间（引用General）', /const headAt = t =>/.test(js) && /if \(m\.index > 40\) return -1;/.test(js));
check('段头要跟着键值行才算数', js.indexOf('k < Math.min(lines.length, i + 5)') > 0 && js.indexOf('SEG_KV_RE.test(lines[k].text)) kv++') > 0);
check('按字符记下节点位置，供行内定位', /cur\.chars\.push\(\{ node: node, start: k, base: idx, len: 1 \}\)/.test(js));
check('切片里夹着图片时先收回范围，而不是整段放弃', /const mediaIn = \(a, at, b\) => \{/.test(js) && js.indexOf("if (b - start >= 4 && !restText)") > 0);
check('图夹在中间时整段收，图挪到窄条后面', /const liftMediaOut = box => \{/.test(js) && js.indexOf('host.insertBefore(n, box.nextSibling)') > 0);
check('内层块判定改成「说明占比」', /function proseShare\(t\)/.test(js) && /if \(proseShare\(t\) > 0\.25\) return;/.test(js));
check('诊断报出行/段头行/内层块', /function segStats\(scope\)/.test(js) && /\/ 段头行 '/.test(js));

// ⑨ 原盘公告没有 DISC INFO 段头时也要能收（hdwing 841851）
check('段头认 Disc Label / Playlist 这类原盘字段', /const SEG_SIG_RE = /.test(js) && /disc\\s\*\(\?:label\|title\|size\)/.test(js));
check('段头允许压着「引用」这类短前缀', /const sigOff = t => /.test(js) && js.indexOf("replace(/(?:引用|引自|代码)/g, '')") > 0);
check('没有段头时按「键值尾巴」找原文段', /function autoSegSpan\(lines\)/.test(js));
check('兜底段落要有键值占比与招牌字段两道门槛', js.indexOf('kv / body.length < 0.6') > 0 && js.indexOf('if (sig < 4) return false;') > 0);
check('兜底段落不能把整块当原文切走', /if \(a === 0 && b === lines\.length - 1\) return false;/.test(js));
check('BDInfo 紧凑字段也算原文（Disc Label / Playlist / Video）', /function miFieldScore\(text\)/.test(js) && js.indexOf('miFieldScore(body) < 3') > 0);
check('诊断报出「尾部倒推」行数', js.indexOf("'（尾部倒推 '") > 0);

// ⑩ BDInfo 长格式的表格（列名 / 分隔线 / 数据行）不能把原文截成两半（hdwing 843564）
check('表格分隔线与列名行算段内', js.indexOf('// 表格分隔线') > 0 && js.indexOf('// 列名行 / 数据行') > 0);
check('表格行也要避开简介正文', /if \(hasProse\(s\)\) return false;\s+\/\/ 简介正文别当表格吃进来/.test(js));
check('内容格还画着剧照就不收整行', /let media = false;/.test(js) && /if \(paint\.media \|\| paint\.actionable\) return false;/.test(js));

console.log(fail ? '\n失败 ' + fail + ' 项' : '\n全部通过（' + pass + ' 条）');
process.exit(fail ? 1 : 0);
