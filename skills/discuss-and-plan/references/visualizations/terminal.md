# 终端界面示意

要讨论一个终端或 TUI 的交互时，按它的字符网格来复现。浏览器只是渲染工具，不是设计词汇。下面这些规则适用于终端画面内部；说明用的控件和普通可视化样式放在终端画面之外。

## 从屏幕开始，而不是从网页布局开始

先看用户的截图、输出、录屏或已有 TUI，确定列数 × 行数、重要状态和会用到哪些按键。已知字体、配色、光标和间距时照着匹配；不知道就选一个合理的终端基线，并标明这是提议的示意，不要暗示它是截取到的真实输出。为了一个小草图，不必先做一套完整的终端环境。

分清画面是滚动历史、行内输出，还是有边界的全屏 TUI。需要判断场景时，保留周围的提示符、对话流或底部状态栏；不要把行内视图画成全屏应用。

保持列起点、空行、缩进、换行、截断和底部栏的位置。表格和面板也用同一套字符网格来排。只用等宽 CSS 卡片拼出来、没有网格概念的「终端示意图」不算忠实。

## 选最小而忠实的渲染方式

- 聊天里的静态 TUI 草图：用标记为 `Terminal` 的围栏代码块，按等宽字体渲染。讨论区把围栏代码显示为等宽代码卡片（点击代码区展开等宽源码查看）。
- 需要在浏览器里看渲染效果时：已排好版的单帧用 `<pre>`；少量字段组成的表格可以用表格，但每列宽度要按字符数固定。
- 需要展示按键会怎样改变画面时：做一个可点击的交互预览。只绑定当前讨论涉及的按键，不要顺手做成完整模拟器。
- 要精确显示外观时：截取真实终端画面，并保留产生它的文本或录制。

## 保持字符网格完整

给预览定下明确的行列数，例如 `80 × 24`。用一个等宽字体和同一字号、行高；除非目标本来就使用，否则关闭连字。颜色 span 放在里面不能引入额外 padding、外边距或字距。

有边界的 TUI 中，行数也是预算。按目标的滚动、翻页或裁切习惯处理溢出，不要为了方便让画面无限变高。底部状态、提示符等位置保持稳定。

用 `white-space: pre`，不用 `pre-wrap`。超长行先计算好再渲染：截断、换行或标明可以横向滚动，不要把在终端里会溢出的内容交给 CSS 自动换行或让 flex 项互相挤压。

一个 `ch` 可以用来估算宽度，但不能正确处理所有 Unicode：中文等全角字符占两个单元，组合字符不单独占位。需要精确对齐时，按目标终端的宽度规则处理 grapheme cluster，或者直接用真实终端模拟器；不要用简单的 `.length`、`.slice()`、`.padEnd()` 假装它处理了中文宽度。制表符要按目标终端的 tab stop 展开。示意中的符号用终端里真实可见的字符，不要用彩色图标代替终端字符，除非原界面本来就有图标。

## 构造文本帧或表格

把帧数据（行数组）与渲染分开。由数据生成行，表格则用「行对象 + 每列宽度」生成。外层预览视口要和里面的屏幕分开，以便窗口变窄时外层可以横向滚动，而屏幕本身仍保持原来的列数。

```html
<div class="terminal-viewport">
  <pre class="terminal-screen" aria-label="提议的终端输出"></pre>
</div>
<style>
  .terminal-viewport { max-width: 100%; overflow-x: auto; }
  .terminal-screen {
    --cell-h: 18px;
    margin: 0;
    padding: 0;
    border: 0;
    width: 80ch;
    white-space: pre;
    overflow-wrap: normal;
    word-break: normal;
    tab-size: 8;
    font: 14px/var(--cell-h) ui-monospace, monospace;
    font-variant-ligatures: none;
    font-kerning: none;
    letter-spacing: 0;
  }
</style>
```

把这些样式限定在预览范围内，按目标终端调整颜色和度量。用 `textContent = lines.join("\n")` 填入纯文本。要给某段文字着色时，用文本节点和带样式的 `span` 组合，不要把截取到的输出当作 HTML 注入。只有当文字明确限定为一个单元的 ASCII 等字符时，才可以用 `padEnd` 对齐。

表格需要按行、列构造时，用每行一个 `<tr>`、每格一个 `<td>`；列宽用 `<col>` 固定，表格总宽等于列宽之和。不要用 `width: 100%` 让浏览器重新分配列宽，也不要使用自动布局。

更精确地说，可以用下表：

```html
<table class="terminal-screen terminal-table" aria-label="提议的终端菜单">
  <colgroup>
    <col style="width: 2ch" />
    <col style="width: 18ch" />
    <col style="width: 24ch" />
  </colgroup>
  <tbody>
    <tr>
      <td><span class="terminal-run">› </span></td>
      <td><span class="terminal-run">文件列表</span></td>
      <td><span class="terminal-run"> 23 项</span></td>
    </tr>
  </tbody>
</table>
<style>
  .terminal-table {
    width: 44ch; table-layout: fixed; border-collapse: collapse; border-spacing: 0;
  }
  .terminal-table th, .terminal-table td {
    padding: 0; border: 0; font: inherit; text-align: left; vertical-align: top;
  }
  .terminal-table .terminal-run {
    display: block; height: var(--cell-h); line-height: var(--cell-h);
    white-space: pre; overflow: hidden;
  }
</style>
```

注意：表格里的文字宽度按约定处理；这里为了示例对齐写了 44ch，但真实内容应按实际字符宽度重新排。

## 让框线字符接得上

零 padding 和正常间距不一定能让制表符看起来连在一起，不同字体的字形可能没有贴到格子边缘。给示意选一个覆盖所有字符的字体，并匹配字符宽度和行高；不要用 `line-height: 1` 当万能方案。

框线字符本身也占格。表格的边框应该由字符而不是额外 CSS 边框来画：

```Terminal
┌────┬────┐
│    │    │
├────┼────┤
│    │    │
└────┴────┘
```

字体加载完成后，按实际显示比例检查连接处。必要时用带约定字形或字宽的字体，或直接截取真实终端的图片，而不是让线条带着缝隙。颜色变化不应改变任何字符的位置或宽度。

## 窄预览不是终端缩放

窗口变窄时，终端画面应该保持原本的列数。可以给外层视口横向滚动、按比例缩小，或提供完整尺寸的图片；不要重排文本。要展示终端自身的 resize 行为时，就真的改变它的 cols/rows，并把新尺寸标出来。

## 模拟行为，而不是网页行为

界面的导航、选择、滚动和按键提示，都要和讨论中的终端一致。只有当终端本身支持鼠标时，才添加悬停或点击；别给终端凭空加上气泡卡片、圆角输入框、平滑过渡或可点击按钮。按键只在预览获得焦点时生效，不要劫持周围页面的键盘操作。

可以保存几帧并按顺序切换，以展示一个状态变化；更复杂的画面可以按场景切换。解释用的播放、重置、尺寸控件放在终端画面外。每个画面都要有等价的文字描述，方便不使用交互预览的人理解。

要保留当前焦点和选择状态；重新绘制或切换状态后，如果操作者正在终端里，焦点要落回可操作的位置。不要静默把焦点丢到页面的 body。变化结束后，用户还能继续按下一个键。不可交互的状态不必伪装成可输入；但如果承诺可点击或可按键，就要真的在真实焦点下验证。

## 当来源是终端输出流时

录制的终端输出可能包含回车、光标移动、清行、滚动区域和备用屏幕。只在字符串里按 ANSI 颜色上色，不等于重放了终端。需要真实还原时，用终端模拟器（例如 xterm.js）回放原始 PTY 字节；把录制的 `\r\n` 保留为原样，不要擅自转换成 `\n`（除非是明确构造的文本）。注意 emulator 的版本、字体和列宽；截图前等待写入完成和字体重排。若所在环境无法运行它，就渲染成图片并说明是静态画面。

## 展示前的检查清单

- 和参照画面比较，保持相同的列数、行数。
- 检查表格/框线的连接、列起点、超长行、选中行和光标。
- 查看窄窗口下是否仍保持原始网格，且内容可以通过滚动看到。
- 进行「导航 → 打开 → 返回 → 再导航」这样的真实按键序列，确认焦点、选中项和状态变化都符合终端的行为。
- 检查所有你声称支持的控件确实可用，而不只是鼠标点一下看起来变了。

把商定的版本连同可编辑来源（文本帧数组或 HTML）保存在工作区，并在草稿中与它支持的说明放在一起。不要把探索时的废稿或说明用的控件混进最终示意，除非它们本身也是方案的一部分。

## 技术参考

- [CSS 空白处理](https://www.w3.org/TR/css-text-3/#white-space-property)与 [`ch` 单位](https://www.w3.org/TR/css-values-3/#lengths)
- [CSS 表格尺寸](https://www.w3.org/TR/CSS22/tables.html#fixed-table-layout)与[行盒度量](https://www.w3.org/TR/css-inline-3/#line-box)
- [Unicode 东亚宽度](https://www.unicode.org/reports/tr11/)：东亚宽度类别只是近似，不是完整的终端字符宽度算法。
- [xterm.js 字符宽度](https://xtermjs.org/docs/guides/unicode-composition/)与[终端 API](https://xtermjs.org/docs/api/terminal/classes/terminal/)
- [xterm.js 特殊绘制字符](https://xtermjs.org/docs/api/terminal/classes/terminal/#registercharacterjoiner)仅作参考，核心是保持网格一致。
- [asciicast v3](https://docs.asciinema.org/manual/asciicast/v3/)：原始终端录制的格式之一。
