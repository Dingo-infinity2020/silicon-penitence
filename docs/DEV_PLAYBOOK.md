# 硅基苦修 · 低成本模型施工规范 (DEV PLAYBOOK)

> 本文档面向后续高性价比/低成本模型的日常扩充开发，目标是以最少文件读取与最小修改面安全新增关卡、敌人、武器、圣物与美术资产。

---

## 1. 模块定位索引（改哪里，只读哪里）

| 目录 / 文件 | 职责边界 | 扩充时何时打开 |
| --- | --- | --- |
| `src/config/constants.ts` | 画布尺寸、调色板 `PALETTE` / `PALETTE_HEX`、基础数值 `PLAYER_TUNING` | 微调手感、跳跃/滑铲速度、全局配色 |
| `src/core/DebugOptions.ts` | URL 参数解析（`?room=&god=&relics=`）与无敌开关 `godMode` | 增加调试开关时 |
| `src/core/GameState.ts` | `RoomId`、血量/算力/圣物持久化存档、伤害与弹反窗口倍率 | 新增圣物属性或房间 ID 时 |
| `src/combat/WeaponProfile.ts` | 武器数据驱动定义（`WeaponProfile` / `AttackSpec` / `GREATSWORD_OVERFIT`） | 新增武器或调招式帧数/伤害 |
| `src/entities/PlayerInput.ts` | 键盘、`event.code`（防输入法丢键）与手柄输入缓冲 | 修改键位映射或手柄按键 |
| `src/entities/Player.ts` | 玩家移动、跳跃、梯子、抓边、连招、弹反与处决状态机 | 仅在调整玩家核心机制时局部编辑 |
| `src/entities/EnemyBase.ts` | 敌人统一基类（血条、僵直、处决标记、受击闪烁） | 新增敌人时参考接口，无需频繁改动 |
| `src/entities/RelicPickup.ts` | 圣物类型 `RelicKind` 与拾取展示配置 `RELIC_META` | 新增圣物 |
| `src/levels/RoomDefinitions.ts` | 纯数据关卡布局（`RoomLayoutSpec`：`NAVE_LAYOUT` / `CRYPT_LAYOUT` / `BELFRY_LAYOUT` 等） | **新增房间或改动平台/梯子/刺坑时优先改这里** |
| `src/levels/RoomRuntime.ts` | 统一实例化地面/单向台/梯子/刺坑（`buildRoomGeometry`）与统一战斗结算（`resolveEnemyCombatStep`） | **所有房间必须复用，不要在 Scene 中手写碰撞循环** |
| `src/graphics/SpriteCanvasUtils.ts` | 像素画画布通用工具（`makePixelTexture` / `applyPixelOutline` / `px` / `dot`） | 新增程序化像素图时 |
| `src/graphics/HeroFallbackSprites.ts` | 主角与基础敌人兜底纹理 | 仅当新增主角动作兜底帧时 |
| `src/graphics/BossAndPropSprites.ts` | 武器斩击 VFX、Boss、敌人、圣物、可破坏物与 NPC 像素纹理 | **新增敌人、圣物或攻击 VFX 时改这里** |
| `src/graphics/EnvironmentSprites.ts` | 神龛、火盆、石砖、梯子、背景廊柱等环境纹理 | 新增环境物件/砖块 |
| `src/graphics/ProceduralSprites.ts` | 纯入口文件，按顺序调用上述三份贴图生成器 | 仅在新增新的贴图分类模块时 |
| `src/scenes/BootScene.ts` | 预加载 `public/assets/art/` 静态贴图、注册 `anim_*` 战斗特效与 `?room=` 直达大世界跳转（加 `?legacy=1` 可进旧单间） | 新增外部 PNG 或新房间路由时 |
| `src/scenes/WorldScene.ts` | 2.0 无缝大世界主场景（`3200×1088`，统一承载四大地层、Boss 封印门及捷径机关） | 扩充大世界交互与生态逻辑时 |
| `src/world/WorldMapData.ts` | 2.0 `100×34` 世界网格、四大地层出生点、神龛、晶壁、敌怪与圣物坐标定义 | 调整地形或增设探索路径时 |
| `src/world/WorldGeometryBuilder.ts` | 将 `WorldGrid` 合并为轻量静态物理碰撞盒与高清瓷砖渲染 | 扩充新瓦片类型时 |
| `src/ui/WorldMapOverlay.ts` | 按 `[Tab]` 呼出的全屏战争迷雾测绘地图 | 调整地图图标与迷雾显示时 |
| `src/scenes/HudScene.ts` | HUD 状态条、小地图、暂停（`Esc`）与胜利面板、`F2`~`F4` 调试快捷键 | 新增圣物卡片或新房间小地图节点 |

---

## 2. 极速 QA 调试（省 Token 黄金流程）

> 每次修改代码后，**不要从标题页一路手打走到测试点**，直接使用 URL 参数或快捷键直达现场：

1. **URL 直达参数**（通过 `?room=` 启动时不会覆盖用户本地 `localStorage` 正常存档）：
   - `?room=nave`（中殿外廊 `CathedralSliceScene`）
   - `?room=crypt`（冷却地窖 `CoolantCryptScene`）
   - `?room=belfry`（高塔钟楼 `BelfryTowerScene`）
   - `?room=boss`（初火圣堂 `BossSanctumScene`）
   - `&god=1`：开局自动启用无敌状态
   - `&relics=all`：开局自动解锁全 5 枚圣物
   - 示例：`http://localhost:5173/?room=belfry&god=1&relics=all`

2. **游戏内调试快捷键**（先按 `F1` 或 `Esc` 打开 Debug HUD，且未处于暂停弹窗中）：
   - `F2`：回满生命、算力与圣油瓶（`gameState.refillDebugVitals()`）
   - `F3`：开关玩家无敌 `GOD: ON / OFF`（`debugOptions.toggleGodMode()`）
   - `F4`：在 4 个实装房间之间按顺序切换（`GAMEPLAY_SCENE_KEYS`）

3. **提交前必跑检查**：
   ```bash
   npx tsc --noEmit && npm run build
   ```

---

## 3. 五类常见扩充标准 SOP

### SOP-1：新增一个房间 / 区域
1. 在 `src/levels/RoomDefinitions.ts` 定义新的 `export const XXX_LAYOUT: RoomLayoutSpec`（包含 `platforms`、`ladders`、`spikes`、`breakables`）。
2. 在 `src/core/GameState.ts` 的 `RoomId` 联合类型加入新房间 ID。
3. 在 `src/scenes/` 新建场景文件（参考 `BelfryTowerScene.ts` 或 `CoolantCryptScene.ts`），在 `create()` 中调用 `buildRoomGeometry(this, XXX_LAYOUT)`，在固定时间步调用 `resolveEnemyCombatStep(...)` 与 `player.captureInput()`。
4. 在 `src/scenes/BootScene.ts`（`sceneMap`）与 `src/scenes/HudScene.ts`（`GAMEPLAY_SCENE_KEYS` 及小地图节点）完成注册。

### SOP-2：新增一种普通敌人
1. 如需程序化像素图，先在 `src/graphics/BossAndPropSprites.ts` 绘制该敌人的待机/前摇/攻击帧；若使用 PNG，则放入 `public/assets/art/` 并在 `BootScene.ts` `preload()` 加载。
2. 在 `src/entities/` 新建 `<EnemyName>.ts` 继承 `EnemyBase`，实现：
   - 行为状态机 `update(dtMs, playerX, playerY)`
   - 攻击判定盒输出 `getActiveAttack(): EnemyAttackBox | null`
3. 在目标房间场景的 `enemies` 列表中实例化它，并将它加入场景对 `platforms` 的碰撞组即可；玩家的攻击、弹反、处决与祈祷柱会通过 `resolveEnemyCombatStep()` 自动生效。

### SOP-3：新增一把武器
1. 在 `src/combat/WeaponProfile.ts` 中扩展 `WeaponId` 并新增一份 `WeaponProfile` 对象（为 `slash1`, `slash2`, `slash3`, `up`, `down`, `riposte`, `slide_slash` 指定前后摇耗时、伤害、击退、命中框与贴图键）。
2. 如需新的挥砍特效，在 `src/graphics/BossAndPropSprites.ts` 添加对应 `vfx_*` 贴图；如需新的主角攻击姿态 PNG，放入 `public/assets/art/player/` 并在 `BootScene.ts` 预加载。
3. 在 `src/entities/Player.ts` 通过切换 `this.weapon`（或新增切换方法）应用新武器配置，无需重写连招判定逻辑。

### SOP-4：新增一枚圣物
1. 在 `src/entities/RelicPickup.ts` 扩展 `RelicKind` 与 `RELIC_META`。
2. 在 `src/graphics/BossAndPropSprites.ts` 绘制对应圣物图标纹理。
3. 在 `src/core/GameState.ts` 添加存档布尔字段与效果倍率/解锁判定，并在 `unlockDebugAllRelics()` 中一并置为 `true`。
4. 在目标房间放置 `new RelicPickup(...)`，并在 `HudScene.ts` 的暂停面板圣物栏补充展示卡片。

### SOP-5：优化美术与音效（零逻辑风险）
- **贴图替换**：直接替换 `public/assets/art/` 下的同名 PNG，或在 `src/graphics/` 对应子文件微调绘制函数。
- **程序化音效**：仅编辑 `src/audio/ProceduralAudio.ts` 中的波形包络，不改调用方接口。

---

## 4. 低成本模型禁止事项（防返工红线）
1. **禁止整文件重写** `Player.ts`、`HudScene.ts` 或贴图生成器，务必通过局部查找定位后精确修改目标函数。
2. **禁止在场景类中手写另一套平台/刺坑/敌人结算循环**，必须复用 `src/levels/RoomRuntime.ts`。
3. **禁止在修改单个房间时改动无关旧场景与核心手感数值（`PLAYER_TUNING`）**，除非需求明确要求全局调优。
