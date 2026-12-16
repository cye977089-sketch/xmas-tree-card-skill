# xmas-tree-card-skill 🎄

一个开源的 AI Agent Skill：填入**收礼人名字**、**祝福语**和**任意一首 mp3**，自动生成专属粒子圣诞树贺卡网页，并发布到 GitHub Pages —— 手机微信点开链接即可观看，**无水印**，链接本身还会带上**名字和祝福语的拼音**。

![preview](docs/preview.png)

![带照片挂饰的预览](docs/preview-photos.png)

## 特性

- **自由定制**：名字、祝福语、英文祝福、背景音乐全部可填
- **丰富的 3D 背景**：礼盒/流星/粒子圣诞树/树顶爱心之外，还有 3D 烟花秀、两侧悬挂的鞭炮串、满屏上升的发光光珠与闪烁光点
- **照片挂饰（可选）**：传入最多 7 张照片，树成形后每秒出现 1 张，带上玫瑰金珍珠边框、缎带蝴蝶结和底部水晶坠饰，最后全部挂在圣诞树上
- **任意 mp3**：把本地 `.mp3` 复制为仓库里的 `music.mp3`，页面内循环播放
- **更稳的音频播放**：支持通过 `--music-url` 传入更快的 mp3 直链并自动回退到 `./music.mp3`；`preload="auto"` 预加载，适配微信 / iOS 自动播放限制，切后台或断线后自动续播
- **链接带名字和祝福**：自动生成 `https://<用户名>.github.io/<名字>-merry-christmas-<祝福语拼音>/`
- **微信直接打开**：纯单文件 HTML + 2D Canvas 粒子动画，手机竖屏自适应，可拖动旋转、缩放
- **无水印**：托管在 GitHub Pages，不经过第三方包装页
- **一键更新**：用相同名字和祝福语再次运行，会覆盖更新同一张贺卡的页面与音乐
- **不依赖 git push**：通过 `gh api`（GitHub REST API）上传文件并开启 Pages，网络只能访问 `api.github.com` 时也能发布

## 环境要求

- Node.js 18+
- GitHub CLI [`gh`](https://cli.github.com/) 且已登录（`gh auth login`）
- 一个 GitHub 账号（用于创建公开仓库并开启 GitHub Pages）

首次运行脚本会自动在 `scripts/` 下安装依赖 `pinyin-pro`。

## 安装为 Skill

把整个仓库放进你的 Agent Skill 目录即可，例如：

```bash
git clone https://github.com/cye977089-sketch/xmas-tree-card-skill.git ~/.agents/skills/xmas-tree-card
```

也可以直接把 `SKILL.md`、`assets/`、`scripts/` 复制到任意支持 `SKILL.md` 的 Agent 技能目录（如 `workspace/.user_skills/xmas-tree-card`）。之后对 Agent 说「做一棵圣诞树送给 Jadiy，祝福语圣诞快乐天天开心，配乐用这首 mp3」即可触发。

## 命令行用法

```bash
node scripts/create_card.mjs \
  --name "Jadiy" \
  --blessing "圣诞快乐，天天开心" \
  --music "C:/Users/me/Desktop/薛之谦 - 认真的雪.mp3" \
  --music-title "认真的雪"
```

输出示例：

```json
{
  "ok": true,
  "url": "https://cye977089-sketch.github.io/jadiy-merry-christmas-sheng-dan-kuai-le-tian-tian-kai-xin/",
  "repo": "cye977089-sketch/jadiy-merry-christmas-sheng-dan-kuai-le-tian-tian-kai-xin",
  "updated": true,
  "built": true,
  "reachable": true,
  "lines": ["Jadiy, Merry Christmas", "圣诞快乐，天天开心"]
}
```

只预览不发布：

```bash
node scripts/create_card.mjs --name "小明" --blessing "新年快乐，万事如意" --music "song.mp3" --dry-run
```

加上最多 7 张照片挂饰（用逗号分隔，建议先裁成方形或主体居中的照片）：

```bash
node scripts/create_card.mjs --name "小明" --blessing "新年快乐，万事如意" --music "song.mp3" \
  --photos "photo1.jpg,photo2.jpg,photo3.jpg"
```

批量裁剪方形照片（可用 `--specs "cx,cy,frac;..."` 指定每张照片的裁剪中心，默认居中裁剪；需要 Pillow）：

```bash
python scripts/crop_photos.py --out ./cropped --specs "0.48,0.36,0.64;0.45,0.60,0.66" photo1.jpg photo2.jpg
```

### 参数

| 参数 | 必填 | 说明 |
| --- | --- | --- |
| `--name` | 是 | 收礼人称呼，显示在第一行开头 `名字, Merry Christmas` |
| `--blessing` | 是 | 祝福语，显示在第二行（太长会自动缩小字号） |
| `--music` | 是 | 本地 `.mp3` 文件路径，任意 mp3，≤ 95 MB |
| `--photos` | 否 | 最多 7 张照片，用英文逗号分隔；页面会每秒出现 1 张挂在圣诞树上，照片内嵌进 HTML（建议单张 ≤ 12 MB，可先压缩/裁剪） |
| `--music-url` | 否 | 更快的 mp3 直链（可用英文逗号传多个）；优先播放该直链，加载失败或超时自动回退到仓库里的 `./music.mp3` |
| `--greeting` | 否 | 第一行英文祝福，默认 `Merry Christmas` |
| `--music-title` | 否 | 声音按钮提示文字，默认取 mp3 文件名 |
| `--repo` | 否 | 自定义仓库名（链接里的路径段），默认 `<名字>-merry-christmas-<祝福语拼音>` |
| `--owner` | 否 | GitHub 用户名/组织，默认取 `gh` 当前登录账号 |
| `--workdir` | 否 | 本地构建目录，默认 `~/.xmas-tree-card` |
| `--dry-run` | 否 | 只在本地生成，不推送 GitHub |

### 链接命名规则

默认仓库名即链接路径：

```
<名字 slug>-merry-christmas-<祝福语 slug>
```

中文自动转小写拼音并用 `-` 连接。例如：

| 名字 | 祝福语 | 链接 |
| --- | --- | --- |
| Jadiy | 圣诞快乐，天天开心 | `https://<user>.github.io/jadiy-merry-christmas-sheng-dan-kuai-le-tian-tian-kai-xin/` |
| 小明 | 新年快乐，万事如意 | `https://<user>.github.io/xiao-ming-merry-christmas-xin-nian-kuai-le-wan-shi-ru-yi/` |

## 目录结构

```
xmas-tree-card-skill/
├── SKILL.md                 # Agent 技能说明（触发条件、工作流、参数）
├── assets/template.html     # 圣诞树贺卡模板（含 __TITLE__ 等占位符）
├── scripts/create_card.mjs  # 生成页面并发布到 GitHub Pages
├── scripts/crop_photos.py   # 可选：把照片批量裁成方形挂饰图
├── scripts/package.json     # 依赖：pinyin-pro
└── docs/preview.png         # 预览截图
```

## 工作原理

1. 读取 `assets/template.html`，替换页面标题、两行祝福文字、链接文案和照片数据（照片会转成 base64 内嵌，无需额外图片文件）
2. 把用户提供的 mp3 复制为 `music.mp3`
3. 用 `gh api` 创建公开仓库（或更新已有同名仓库），上传 `index.html` 与 `music.mp3`
4. 自动开启 GitHub Pages（`main` 分支根目录），轮询构建直到 `built`
5. 验证页面 URL 返回 200 后输出链接

## 注意事项

- 微信内置浏览器禁止网页自动出声，好友打开后点右下角「开启声音」即可播放音乐
- 音乐请使用你本人提供或有权公开使用的 mp3；发布后的仓库是公开的，会包含该音频文件
- 同一 `--repo` 不要用于不同人的贺卡，否则后一次会覆盖前一次
- GitHub Pages 首次生效可能需要几十秒到几分钟

## License

[MIT](LICENSE)