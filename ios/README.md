# 宠伴 iOS

SwiftUI App 和 WidgetKit 扩展，最低 iOS 17。XcodeGen 的 `project.yml` 是工程源文件。原生工程由它生成，复用 PWA 的原始 WebP 和宠物描述。当前包含宠物主界面、抚摸计数、自主／待机／休息模式、大小两种小组件与小组件跳转 App。自主姿态按本地时间在 07:00、13:00、15:00、22:00 切换。系统决定小组件的实际刷新时间。 [Apple WidgetKit 时间线说明](https://developer.apple.com/documentation/widgetkit/keeping-a-widget-up-to-date/)

## Windows 用户的云构建

将完整源码推到有权访问的私有仓库。在 Actions 手动运行 **PetTwin iOS simulator**。检查任务日志，并下载模拟器 App 构建工件。该任务生成 Xcode 工程、构建模拟器 App 及扩展并检查资源位置。它使用 GitHub 托管的 macOS runner，运行分钟数按仓库计划计入配额。 [GitHub runner 说明](https://docs.github.com/en/actions/how-tos/write-workflows/choose-where-workflows-run/choose-the-runner-for-a-job)

在已有 macOS/Xcode 的环境中，从项目根目录执行：

```bash
brew install xcodegen
node scripts/ios-assets.mjs
xcodegen generate --spec ios/project.yml
xcodebuild -project ios/PetTwin.xcodeproj -scheme PetTwin \
  -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
```

也可打开生成的 `ios/PetTwin.xcodeproj`，选择 PetTwin scheme 和 iPhone 模拟器。模拟器构建不需要付费 Apple Developer Program。当前 Windows 工作区只验证了资源同步和配置，尚未运行 Xcode 构建、安装或小组件 UI 检查。

## App Group 与后续

两个 target 的 App Group entitlement 和 Info.plist 使用同一个 `PETTWIN_APP_GROUP`。有权限的签名环境下，主 App 将当前宠物、模式和各宠物抚摸次数原子写入共享容器，小组件按需读取。切换模式会请求更新时间线。无法取得容器时，App 仍在自身容器保存状态，小组件使用默认配置。 [Apple App Group 配置](https://developer.apple.com/documentation/xcode/configuring-app-groups)

云端构建工件面向模拟器。日后要发布或验证正式签名的 App Group，须将占位 Bundle ID 和 App Group 换成团队已注册的标识，配置 App 与 Widget 的签名，再做真机验证。本项目暂未配置 TestFlight。

下一步验证小、中组件尺寸、时间线刷新、点按回 App 和 App Group 读写。现有目录已按宠物 ID 查找资料和抚摸次数。增加用户宠物后可加入选择界面及可配置小组件，届时再接入 App Intents。

## 独立 App 与上架

App 内的 AnimatedPet 读取原版左右散步和眨眼序列，点按时短暂反馈并记录抚摸次数。退到后台暂停时间线，系统开启减少动态效果时停用逐帧动画。主屏幕组件继续按系统时间线展示姿态。目前 Windows 已验证资源同步，动画尚待 Xcode 编译和 iPhone 真机验证。

准备提交前，先用 macOS/Xcode 编译并验证 App 和组件，再完成签名、TestFlight 测试、隐私说明和 App Store 审核。发布需 Apple Developer Program，费用为每年 99 美元或当地价格。销售付费 App 或提供内购需在 App Store Connect 签署付费协议。数字功能解锁按适用商店规则使用内购。当前未配置付费商品。 [会员费用](https://developer.apple.com/programs/whats-included) · [付费协议](https://developer.apple.com/help/app-store-connect/manage-agreements/sign-and-update-agreements) · [审核指南](https://developer.apple.com/app-store/review/guidelines/)

## 本地照片原型

在 iOS 17+ App 中打开「从照片创建宠物」，选择同一只宠物的 1–4 张清晰照片，等待 Vision 逐张提取单个前景，从成功的结果中选一张确认保存。失败照片会被跳过。未保存的候选只在导入界面保留。PNG 保存在 App 本地容器或可用的 App Group，同一个照片宠物槽位可替换；原始照片不上传。可切回内置比熊。照片宠物在 App 内使用原抠图做轻微呼吸与抚摸回应，主屏幕小组件保留静态姿态。系统开启减少动态效果时仍记录抚摸，停用动效。独立动作生成和内购尚未接入。验收需用真机测试相册选图、失败后重选、重开保留、替换同一宠物及组件刷新。也需检查呼吸、连续抚摸、切到后台再返回和系统减少动态效果。


## Demo 验收顺序

1. 首次打开确认内置比熊可散步、眨眼、响应抚摸，选择暂停后重新打开仍保留设置。
2. 选择多张照片，其中包含一张无法提取的照片，确认其余候选可保存。输入名字，检查回首页和重开后的显示。
3. 替换照片，确认抚摸次数重新计算。切回演示比熊。删除照片宠物并确认重开后不恢复，相册原始照片仍在。
4. 系统开启减少动态效果，确认保留点击计数。锁屏再返回，检查动效恢复。使用小屏和大字检查可达性。
5. 有可用签名和 App Group 时，在真机添加两种尺寸小组件，检查照片、名字、删除后的回退和点按打开。

Windows 只验证源码、资源同步和网页版流程。原生目标最早须经过 macOS/Xcode 编译和签名，再运行上述真机验收。未使用 GitHub 也可把完整源码包带到获授权的 Mac 上按本页命令构建。
