# 硅基苦修 · 美术资产交接

## 已完成

- `crawler_walk_1795873604942.png` 和 `cenobite_idle_1795873638101.png` 已转换为 64 × 64 RGBA PNG，存放在 `public/assets/art/enemies/`。
- `src/scenes/BootScene.ts` 预载纹理 `crawler_walk` 和 `cenobite_idle`。这两个纹理可以在敌人动画接入时分别用于爬蛛行走和刺客待机。当前游戏尚无这两种敌人的动画定义。

## 待补资产

- 爬蛛蓄力和扑击帧（`crawler_windup`、`crawler_pounce`）。
- 刺客蓄力和攻击帧（`cenobite_windup`、`cenobite_attack`），以及单独的半剪刀待机图。
- 重量踏板（`weight_plate`）。
- 三张 16:9 结局插画（`golden_alignment`、`dim_ember`、`silent_heresy`）。

## 生成和接入

从 Antigravity 会话目录中的 `~/.gemini/antigravity/brain/1877aeb1-87fc-4832-9e9c-80320311c67b/prompts.md` 复制对应提示词到图像生成工具。半剪刀待机图可参考 `cenobite_idle` 的侧视构图和刀刃描述补写提示词。敌人帧和道具导出为背景透明的 64 × 64 PNG，结局插画保留 16:9 全背景构图。把成品放到 `public/assets/art/` 下对应的目录，在 `BootScene.ts` 注册纹理，再从使用该素材的动画或场景引用同一个键。

## 重启 LAN 预览

在仓库根目录先构建，再启动预览。

```bash
npm run build
npm run preview -- --host 0.0.0.0 --port 5173
```
