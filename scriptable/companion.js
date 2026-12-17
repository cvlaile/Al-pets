// PetTwin · Scriptable 主屏幕小组件
const portraits = /* __PORTRAITS__ */ null;
const now = new Date();
const hour = now.getHours();
const mode = String(args.widgetParameter ?? '').trim().toLowerCase();
const resting = mode === 'rest' || (mode !== 'idle' && (hour < 7 || hour >= 22 || (hour >= 13 && hour < 15)));
const sleeping = resting && (hour < 7 || hour >= 22);
const portrait = Image.fromData(Data.fromBase64String(portraits[resting ? 'rest' : 'idle']));
const medium = !config.runsInWidget || config.widgetFamily === 'medium';
const widget = new ListWidget();
const ink = Color.dynamic(new Color('#254a3a'), new Color('#f0f8ef'));
const muted = Color.dynamic(new Color('#426456'), new Color('#ccddd3'));
const gradient = new LinearGradient();
gradient.colors = [
  Color.dynamic(new Color('#fbfaf0'), new Color('#45685a')),
  Color.dynamic(new Color('#c3deca'), new Color('#22382f'))
];
gradient.locations = [0, 1];
widget.backgroundGradient = gradient;
widget.setPadding(10, 12, 10, 12);

function caption(container) {
  const title = container.addText(medium ? '我的白色比熊' : '宠伴');
  title.font = Font.semiboldSystemFont(medium ? 17 : 12);
  title.textColor = ink;
  title.lineLimit = 1;
  const status = container.addText(sleeping ? '睡着了' : resting ? '正在休息' : '正在陪你');
  status.font = Font.systemFont(medium ? 13 : 10);
  status.textColor = muted;
  status.lineLimit = 1;
}

function showPet(container, maxWidth, maxHeight) {
  const scale = Math.min(maxWidth / portrait.size.width, maxHeight / portrait.size.height);
  const view = container.addImage(portrait);
  view.imageSize = new Size(portrait.size.width * scale, portrait.size.height * scale);
  view.applyFittingContentMode();
  view.centerAlignImage();
}

if (medium) {
  const row = widget.addStack();
  row.centerAlignContent();
  showPet(row, 128, 106);
  row.addSpacer(10);
  const details = row.addStack();
  details.layoutVertically();
  details.spacing = 5;
  caption(details);
  row.addSpacer();
} else {
  widget.addSpacer();
  showPet(widget, 113, 84);
  widget.addSpacer(3);
  caption(widget);
  widget.addSpacer();
}

if (mode !== 'idle' && mode !== 'rest') {
  const boundary = [7, 13, 15, 22, 31].find(value => value > hour);
  const next = new Date(now);
  next.setHours(boundary, 0, 0, 0);
  widget.refreshAfterDate = next;
}

widget.url = URLScheme.forRunningScript();
if (config.runsInWidget) Script.setWidget(widget);
else await widget.presentMedium();
Script.complete();
