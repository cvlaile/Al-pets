# 宠伴 PetTwin v0.4.0

以原发布包中的白色比熊为首个角色。PWA 可在 iPhone Safari 中添加到主屏幕，完成首次缓存后可离线使用。宠物大小、模式、偏好与抚摸次数存于本机。同源同路径升级会读取原版存储。应用全程无音轨，无照片上传、账号或遥测。

## Windows 开发

在项目根目录打开 PowerShell，安装 Node.js 22 或更新版本（持续集成使用 24）。

```powershell
npm ci
npm run dev
```

打开 http://127.0.0.1:5173/。开发服务器直接提供源码，刷新即可看到改动。离线与更新功能使用生产预览。先按 Ctrl+C 停掉开发服务器，再运行下列命令。

```powershell
npm run build
npm run preview
```

在 http://127.0.0.1:4173/ 打开生产构建。预览仅监听本机，iPhone 上的 localhost 指向手机本身。部署时上传 `dist/` 的**内容**到经授权的 HTTPS 站点，保留文件结构。无需 Node 服务器或后端。关闭预览后执行测试。

```powershell
npm test
npx playwright install chromium webkit
npm run test:e2e
```

截图在 `test-results/`。指定 `--project chromium` 可只运行 Chromium。

## 使用

- 点按宠物抚摸。按住宠物拖动，用两个手指在宠物区域内捏合缩放，或使用大小滑杆。
- 自主模式在待机、散步、休息、睡眠和唤醒之间变化。也可以手动选择散步、待机或休息。暂停后选择任一模式可直接继续。
- 在陪伴设置里调节活跃度、启用安静模式或低动态。安静模式减少自主散步并关闭动态效果。系统“减少动态效果”也会关闭步态、眨眼、呼吸和抚摸动效。姿态和计数仍会更新。
- 页底出现“离线已就绪”后，缓存已可用。出现“更新应用”时，点按可切换到已下载的版本。系统清理站点存储后，需重新联网缓存。

## GitHub Pages 与 iPhone

**部署状态：已部署。实际 URL：https://cvlaile.github.io/Al-pets/**（2026-12-17 首次部署，仓库 `cvlaile/Al-pets` 为公开仓库）。iPhone 真机验收尚待执行。

1. 在 GitHub 创建空的私有仓库 `pettwin-pwa`，根据 GitHub 提示在本机完成登录，然后在本项目目录执行：

   ```powershell
   git add .
   git commit -m "Build PetTwin v0.4.0"
   git branch -M main
   git remote add origin https://github.com/YOUR-ACCOUNT/pettwin-pwa.git
   git push -u origin main
   ```

2. GitHub Free 的 Pages 要求公开仓库。公开仓库会使源代码、提交历史和比熊素材可被任何人获取。即使仓库保持私有，普通 Pages 站点也可能公开，访问者可以下载网页素材。确认允许发布这些内容后，再根据账户计划设置 Pages 或选择授权的 HTTPS 托管。 [GitHub Pages 可用范围](https://docs.github.com/en/pages/getting-started-with-github-pages) · [站点访问控制](https://docs.github.com/en/pages/getting-started-with-github-pages/changing-the-visibility-of-your-github-pages-site)
3. 发布授权后，在仓库 Settings → Pages 将 Source 设为 GitHub Actions，并在 Settings → Secrets and variables → Actions → Variables 创建 `ENABLE_PAGES=true`。在 Actions 运行 **PetTwin PWA**，或推送到默认分支。自动化检查通过后才会部署。实际 URL 以工作流的 `github-pages` 环境输出为准。 [GitHub Pages 工作流说明](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)
4. 在 iPhone 的 Safari 打开部署后的 HTTPS 地址。点菜单或分享按钮 → **添加到主屏幕** → 若看到“作为网页 App 打开”则打开 → **添加**。从主屏幕图标启动，等待“离线已就绪”。开启飞行模式并关闭 Wi-Fi 后，从主屏幕再开一次。 [Apple 的 Safari 安装指南](https://support.apple.com/zh-cn/guide/iphone/iphea86e5236/ios)

如果同路径升级后仍看到 V0.3，联网打开一次以触发 Worker 检查，退出主屏幕网页 App 并关闭同站点 Safari 标签页，再重新打开。后续版本可在页底点按更新。

## 结构

- `index.html` / `styles/` 为界面和布局，`src/` 为资源、行为、动画、指针手势、设置和 PWA 注册。
- `assets/bichon/` 为原始 WebP 和宠物描述。未来宠物按同一数据结构加载。
- `scripts/` 构建静态产物、预览和同步 iOS 资源，`tests/` 为 Node 和 Playwright 测试。
- `ios/` 为 iOS 17+ SwiftUI 应用和 WidgetKit 工程。详见 [iOS 构建和路线](ios/README.md)。

选择原生 JavaScript 模块和 Node 脚本，因为当前界面和状态规模较小。生产构建无框架依赖，无需配置站点前缀；生成的 Service Worker 用内容哈希区分版本并按部署路径隔离缓存。

[原项目审查](docs/01_现有项目审查.md) · [测试报告](docs/02_测试报告.md) · [AI 数据接口与下一版](docs/03_AI数据接口与路线.md) · [版本记录](CHANGELOG.md)


## 照片陪伴 Demo

从首页选择「用自己的照片创建宠物」。网页版可选最多四张照片进行预览，保存一张并命名，支持抚摸、暂停、重开保留和删除。图片经浏览器缩小后保存在当前浏览器，网页端保留照片背景。主图与透明抠图以二进制存入 IndexedDB（数据库 `pettwin-photo`），旧版 localStorage 记录会在首次打开时自动迁移并移除；IndexedDB 不可用时回退到 localStorage。USB 预览属于本地 HTTP，断开电脑后无法重新访问该地址。经 HTTPS 完成缓存的版本可离线打开照片页。

独立 iOS 工程加入本机抠图、命名、替换、删除和暂停。App 和小组件通过已配置的 App Group 共享选中的宠物。请见 [iOS 验收清单](ios/README.md)。当前未配置付款。
