/* ============================================
   深渊牧光者 · 开屏 → 开场点亮仪式 → 阶段一 · 苏醒 → 阶段二 · 放牧
   场景机：title → diving → ritual → igniting → ignited → awaken(beat 1-3) → herd(选道 → 双缝探索与掠影 → 完成)

   · title    标题页：深海粒子背景 + 鼠标牵引
   · diving   点击 DIVE IN：标题上飘淡出，粒子上浮（下潜感），
              画面沉入阶段一底色 #03080F，火种淡入；同时申请摄像头、
              加载 MediaPipe 手势模型（转场的 3.4s 正好完成初始化）
   · ritual   中央悬浮"将熄未熄"的初光火种，捏合（拇指+食指）点亮
   · igniting 点亮演出：冲顶增亮 + 冲击环 + 暖闪 + 火星迸发
   · ignited  火种稳定燃烧；点亮后缓缓缩小成一小团常明灯火
   · awaken   阶段一 · 苏醒（萤火级微光：光灵与光尘同量级、数量少、运动慢）
              火种即掌心光晕：手入镜时贴手跟随，检测不到手时回归屏幕中心
              beat 1 第一只光灵：试探游来 → 环游两圈 → 安心停留，环游后半段即可唤醒同伴
              beat 2 星散苏醒：张手唤醒沉睡光点（由粒子海转化），握拳退散
              beat 3 首次共鸣：20 只共鸣闪光 + 群体环流一圈 → 无缝滑入阶段二
   · herd     阶段二 · 放牧：4800×3200 世界地图，宽、窄两条曲折长通道。
              入场选择航道；掌心左右控制前进/停留，上下自由探索水道。
              光灵各自游动并受火种牵引，捏合时才收拢；两水道内部随机采尘。
              黑影在双缝途中掠过：捏合防护、张手散开、蓄力后释放诱饵。
              横竖屏共享纹理、世界位置和进度；碰撞取自主礁石 WebP 的透明度。

   交付结构（课程三文件约束）：index.html / style.css / sketch.js
   + gesture_recognizer.task（现有手势模型数据文件，非代码）。
   四阶段 WebP 保存在同级 assets/images/ 文件夹，路线数据内嵌在 sketch.js。
   MediaPipe 运行时为 CDN 库引用（方案 7.2：库引用不占文件数）。

   【临时调试钩子】ritual 场景下点击画面 = 模拟捏合点亮；
   按 R = 重置回标题页；window.__abyss = 自动化测试注入接口。
   ============================================ */

(function () {
  "use strict";

  var canvas = document.getElementById("sea");
  var ctx0 = canvas.getContext("2d");              // 主画布：环境层（每帧清屏，锐利无残影）
  var ctx = ctx0;                                  // 当前绘制目标（发光体绘制期间切到拖尾层）
  var trailCv = document.createElement("canvas");  // 拖尾光带离屏层：黑底累积发光轨迹
  var tctx = trailCv.getContext("2d");             // 每帧 'lighter' 合成回主画布（方案 5.7）

  /* ---------- 调色板（方案 5.6 · 阶段一 → 阶段二渐变） ---------- */
  var COLOR = {
    abyss: "#03080F",      // 背景：近黑蓝
    emberCore: "#FFF8E7",  // 火种亮芯
    emberWarm: "#FFF3D6",  // 火种暖光（光尘色）
    emberGold: "#F2C14E"   // 点亮瞬间的暖金
  };
  // 阶段二 · 放牧（方案 5.6 表）：底 #06121F，生物青蓝 #4FC3F7，阴影 #02060C
  var COLOR_P2 = { bg: [6, 18, 31], spirit: [79, 195, 247], shadow: [2, 6, 12] };

  // 颜色工具：hex → [r,g,b]，两色插值，rgba 字符串
  function hexRgb(hex) {
    return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
  }
  function mixRgb(a, b, t) {
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  }
  function rgbaStr(c, a) {
    return "rgba(" + Math.round(c[0]) + "," + Math.round(c[1]) + "," + Math.round(c[2]) + "," + a.toFixed(3) + ")";
  }
  function bgColor() {          // 当前深渊底色（随阶段过渡渐变）
    var base = mixRgb(hexRgb(COLOR.abyss), COLOR_P2.bg, morphT);
    if(scene===SCENE.ASCEND)return mixRgb([8,24,38],[26,74,107],easeInOutCubic(P4.blend));
    return scene === SCENE.BLOOM ? mixRgb(base, [8,24,38], bloomMix) : base;
  }

  /* ---------- 场景状态机 ---------- */
  var SCENE = { TITLE: 0, DIVING: 1, RITUAL: 2, IGNITING: 3, IGNITED: 4, AWAKEN: 5, HERD: 6, BLOOM: 7, ASCEND:8 };
  var Journey={startedAt:0,woken:0,completedAt:0};
  var scene = SCENE.TITLE;
  var sceneClock = 0;                 // 当前场景已进行的秒数
  var TIME_SCALE = 1;                 // 调试倍速（__abyss.setTimeScale）
  var morphT = 0;                     // 阶段一 → 阶段二渐变参数 0→1（底色/体色/形态/队形）

  var DIVE_DURATION = 3.4;            // 下潜过渡总时长（秒）
  var EMBER_FADEIN_AT = 2.1;          // 火种开始淡入的时刻
  var IGNITE_DURATION = 1.5;          // 点亮演出时长
  var BEAT1_DELAY = 0.85;             // 点亮演出后稍歇，第一只光灵登场

  var W = 0, H = 0, dpr = 1;
  var particles = [];
  var trailMode = false;              // 拖尾模式（进入阶段一后开启，方案 5.7）

  // 下潜转场参数（由 updateDiving 驱动）
  var riseBias = 0;                   // 粒子上浮速度（像素/秒），模拟下潜相对运动
  var overlayA = 0;                   // 深渊色覆盖层透明度

  // 鼠标位置（EMA 平滑后的牵引中心，仅标题页使用）
  var mouse = { x: 0, y: 0, tx: 0, ty: 0, active: false };
  var GATHER_RADIUS = 200;
  var GATHER_PULL = 26;

  /* ---------- 工具函数 ---------- */
  function rand(min, max) { return min + Math.random() * (max - min); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeInOutCubic(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeInCubic(t) { return t * t * t; }
  function normAngle(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }

  /* ---------- 粒子定义（标题页深海微光，沿用原版） ---------- */
  function createParticle() {
    var isBlue = Math.random() < 0.15;
    return {
      x: Math.random() * W,
      y: Math.random() * H,
      radius: isBlue ? rand(1.3, 2.6) : rand(0.5, 1.4),
      isBlue: isBlue,
      baseAlpha: isBlue ? rand(0.65, 1.0) : rand(0.4, 0.95),
      period: rand(3000, 6000),
      phase: Math.random() * Math.PI * 2,
      vx: rand(-5.5, 5.5),
      vy: rand(-4, 4),
      driftPhase: Math.random() * Math.PI * 2,
      driftPeriod: rand(6000, 12000)
    };
  }

  function resize() {
    if (scene >= SCENE.AWAKEN) { resizePhase2(); return; }
    dpr = window.devicePixelRatio || 1;
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx0.setTransform(dpr, 0, 0, dpr, 0, 0);
    trailCv.width = canvas.width;
    trailCv.height = canvas.height;
    tctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var target = Math.round((W * H) / 12000);
    target = Math.max(60, Math.min(220, target));
    while (particles.length < target) particles.push(createParticle());
    particles.length = target;
  }


  function resizePhase2() {
    var oldW = W, oldH = H, savedTrail = null;
    if (oldW && oldH && trailMode) {
      savedTrail = document.createElement("canvas");
      savedTrail.width = trailCv.width; savedTrail.height = trailCv.height;
      savedTrail.getContext("2d").drawImage(trailCv, 0, 0);
    }
    W = Math.max(1, window.innerWidth); H = Math.max(1, window.innerHeight);
    if(scene===SCENE.BLOOM)P3.exitFrameReady=false;
    dpr = Math.min(window.devicePixelRatio || 1, Math.min(W, H) < 600 ? 1.5 : 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx0.setTransform(dpr, 0, 0, dpr, 0, 0);
    trailCv.width = canvas.width; trailCv.height = canvas.height;
    tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (oldW && oldH) {
      var scale = Math.min(W, H) / Math.min(oldW, oldH);
      function remap(p, velocity) {
        if (!p || p.x == null) return;
        if(scene===SCENE.AWAKEN){p.x*=W/oldW;p.y*=H/oldH;}
        else{
          p.x = W / 2 + (p.x - oldW / 2) * scale;
          p.y = H * .47 + (p.y - oldH * .47) * scale;
        }
        if (velocity) { p.vx *= scale; p.vy *= scale; }
      }
      spirits.forEach(function (s) { remap(s, true); });
      remap(ember, false);
      ember.sparks.concat(ember.burst).forEach(function (s) { remap(s, true); });
      remap(hand.cursor, false);
      hand.cursor.px = hand.cursor.x; hand.cursor.py = hand.cursor.y; hand.cursor.speed = 0;
      if(scene===SCENE.ASCEND)spirits.forEach(projectAscensionSpirit);
      else if (scene === SCENE.BLOOM) spirits.forEach(projectBloomSpirit);
      else if(scene===SCENE.HERD){projectP2Encounter();spirits.forEach(projectHerdSpirit);}
      P2.frameShift.x = 0; P2.frameShift.y = 0;
      particles.forEach(function (p) { p.x *= W / oldW; p.y *= H / oldH; });
      if (savedTrail) {
        tctx.fillStyle = "#000"; tctx.fillRect(0, 0, W, H);
        tctx.drawImage(savedTrail, 0, 0, savedTrail.width, savedTrail.height,
          (W - oldW * scale) / 2, H * .47 - oldH * .47 * scale, oldW * scale, oldH * scale);
      }
    }
    var target = clamp(Math.round(W * H / 15000), 50, 150);
    while (particles.length < target) particles.push(createParticle());
    particles.length = target;
  }

  /* ============================================
     火种（初光火种 · 将熄未熄）
     ============================================ */
  var ember = {
    alpha: 0,          // 淡入程度 0→1
    lit: false,        // 是否已点亮
    gutterAt: 3.5,     // 下一次"气若游丝"的 ritual 场景时刻
    gutterT: -1,       // 濒熄进行中的起始时刻，-1 = 无
    sparks: [],        // 常态上浮的火星
    nextSparkAt: 0,    // 下一颗火星生成时刻
    rings: [],         // 邀请环 / 冲击环
    burst: [],         // 点亮瞬间迸发的火星
    scale: 1,          // 生命周期·缩小：点亮后缓收为小小一团常明灯火
    x: null, y: null,  // 当前位置（阶段一中火种即掌心光晕：跟手走，无手归中心）
    speed: 0           // 移动速度（光灵受惊判定用）
  };

  function emberHome() {
    // "家"：中央略偏上悬浮，避开手机底部安全区
    return { x: W / 2, y: H * 0.47 };
  }

  function emberPos() {
    if (ember.x == null) { var h = emberHome(); ember.x = h.x; ember.y = h.y; }
    return { x: ember.x, y: ember.y };
  }

  // 火种亮度：慢呼吸 + 不规则颤动 + 周期性"濒熄"
  function emberBrightness(nowS) {
    if (ember.lit) {
      // 点亮后：稳定暖光，仅温和呼吸
      return 0.92 + Math.sin(nowS * 1.1) * 0.06;
    }
    var b = 0.62
      + Math.sin(nowS * 1.4) * 0.18        // 慢呼吸
      + Math.sin(nowS * 3.7 + 1.3) * 0.10  // 中速起伏
      + Math.sin(nowS * 9.1 + 4.2) * 0.05; // 高频细颤

    // "气若游丝"：每 3.5–6.5 秒一次，亮度骤然跌落并打冷颤
    if (ember.gutterT < 0 && sceneClock > ember.gutterAt) ember.gutterT = sceneClock;
    if (ember.gutterT >= 0) {
      var g = (sceneClock - ember.gutterT) / 0.9;   // 0.9s 濒熄窗口
      if (g >= 1) {
        ember.gutterT = -1;
        ember.gutterAt = sceneClock + 3.5 + Math.random() * 3;
      } else {
        var env = Math.sin(g * Math.PI);            // 0→1→0 包络
        var shiver = 0.5 + 0.5 * Math.sin(sceneClock * 55);
        b *= 1 - env * (0.72 + 0.22 * shiver);
      }
    }
    return clamp(b, 0.04, 1.6);
  }

  // 火种生命周期与牵引迁移：
  // 缩小 —— 点亮后缓缓收拢成一小团常明灯火（1 → 0.45）
  // 阶段一 —— 火种直接成为掌心光晕：手入镜时贴手跟随，检测不到手时回归屏幕中心
  function updateEmberLife(dt) {
    if(scene===SCENE.ASCEND){
      var ep=ascensionScreen(P4.leader.x,P4.leader.y);
      ember.x=ep.x;ember.y=ep.y;ember.speed=0;
      ember.scale+=(.45-ember.scale)*Math.min(dt,1);
      ember.alpha=P4.beat===4?1-clamp(P4.beatClock/3,0,1):1;return;
    }
    if (scene === SCENE.BLOOM) {
      var pos = bloomScreen(P3.leader.x,P3.leader.y);
      ember.x=pos.x;ember.y=pos.y;ember.scale+=(.45-ember.scale)*Math.min(dt,1);
      ember.speed=0;return;
    }
    if (scene === SCENE.HERD && P2.leader) {
      var worldPos = p2Screen(P2.leader.x, P2.leader.y);
      ember.x = worldPos.x; ember.y = worldPos.y;
      ember.scale += (.45 - ember.scale) * Math.min(dt * .8, 1);
      ember.speed = Math.hypot(P2.scrollVX,P2.leaderVY) * p2Unit();
      return;
    }
    var scaleT = ember.lit ? 0.45 : 1;
    ember.scale += (scaleT - ember.scale) * Math.min(dt * 0.8, 1);

    if (ember.x == null) { var h = emberHome(); ember.x = h.x; ember.y = h.y; }
    var hm = emberHome();
    var tx = hm.x, ty = hm.y;
    if(scene===SCENE.AWAKEN){
      var position=hand.present?hand.cursor:P1.pointer?
        {x:P1.pointer.x*W,y:P1.pointer.y*H}:ember;
      tx=clamp(position.x,W*.08,W*.94);
      ty=clamp(position.y,H*.14,H*.80);
    }
    var kf = Math.min(dt * 4.5, 1);
    var mvx = (tx - ember.x) * kf, mvy = (ty - ember.y) * kf;
    ember.x += mvx;
    ember.y += mvy;
    var instSpd = dt > 0 ? Math.hypot(mvx, mvy) / dt : 0;
    ember.speed = lerp(ember.speed, Math.min(instSpd, 3000), 0.25);
  }

  // 生成一颗常态火星（自火种缓缓升起）
  function spawnSpark(nowS, pos) {
    ember.sparks.push({
      x: pos.x + rand(-4, 4),
      y: pos.y - rand(0, 6),
      vx: rand(-3, 3),
      vy: rand(-14, -26),
      r: rand(0.6, 1.4),
      age: 0,
      life: rand(1.2, 2.2)
    });
    ember.nextSparkAt = nowS + rand(0.4, 1.1);
  }

  // 常态邀请环：一圈极淡的涟漪缓慢扩散，示意"捏我"
  function spawnInviteRing() {
    ember.rings.push({ age: 0, life: 1.7, maxR: Math.min(W, H) * 0.16, alpha: 0.16, width: 1 });
  }

  // 点亮瞬间：冲击环 + 火星迸发
  function spawnIgniteBurst(pos) {
    ember.rings.push({ age: 0, life: 1.1, maxR: Math.min(W, H) * 0.42, alpha: 0.45, width: 2 });
    ember.rings.push({ age: -0.18, life: 1.1, maxR: Math.min(W, H) * 0.42, alpha: 0.30, width: 1.5 });
    for (var i = 0; i < 26; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = rand(40, 190);
      ember.burst.push({
        x: pos.x, y: pos.y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 30,   // 略向上偏
        r: rand(0.8, 2.0),
        age: 0,
        life: rand(0.6, 1.4)
      });
    }
  }

  /* ---------- 火种层绘制（加色混合发光；阶段一中火种即掌心光晕） ---------- */
  // 火种与孵光核共用连续渐变，避免同心圆叠加形成生硬的光圈边缘。
  function drawSoftEmberGlow(dc,x,y,r,color,alpha) {
    if(r<=0||alpha<=0)return;
    var g=dc.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,rgbaStr(color,alpha));
    g.addColorStop(.4,rgbaStr(color,alpha*.35));
    g.addColorStop(1,rgbaStr(color,0));
    dc.fillStyle=g;dc.beginPath();dc.arc(x,y,r,0,Math.PI*2);dc.fill();
  }
  function drawEmberLayer(nowS, dt) {
    var pos = emberPos();
    var awaken = scene === SCENE.AWAKEN || scene === SCENE.HERD || scene === SCENE.BLOOM || scene===SCENE.ASCEND;
    pos.y += Math.sin(nowS * 0.6) * H * (awaken ? 0.002 : 0.006);   // 掌晕几乎不沉浮

    // 点亮演出期间的亮度覆盖：0.35s 冲顶 → 回落到稳态
    var b;
    if (scene === SCENE.IGNITING) {
      var up = easeOutCubic(clamp(sceneClock / 0.35, 0, 1));
      var down = easeInOutCubic(clamp((sceneClock - 0.35) / (IGNITE_DURATION - 0.35), 0, 1));
      b = lerp(lerp(0.7, 2.3, up), 1.0, down);
    } else {
      b = emberBrightness(nowS);
    }

    var master = ember.alpha;
    if (master < 0.01) return;   // 尚未淡入（此时火星/环/迸发不存在）

    var ascensionBlend = scene === SCENE.ASCEND ? easeInOutCubic(P4.blend) : 0;
    var baseR = Math.min(W, H) * 0.011 * lerp(1, 0.86, ascensionBlend);
    var coreR = baseR * (0.85 + 0.35 * b) * ember.alpha * ember.scale;
    var haloR = coreR * (6 + 5 * b);

    ctx.globalCompositeOperation = "lighter";

    if (awaken) {
      // 阶段一：火种 = 掌心光晕 —— 暖色呼吸掌晕贴手而走，捏合时收缩变暖，
      // 常明灯火收在晕心（下方亮芯）
      var pinching = hand.pinch.active || (scene===SCENE.HERD&&P2.ballT>0);
      var br = 0.92 + 0.08 * Math.sin(nowS * 2.2);
      var pr = Math.min(W, H) * (pinching ? 0.026 : 0.042) * br;
      var col = pinching ? [255,226,170] : [255,240,208];
      var pa = master * (pinching ? 0.42 : 0.28);
      drawSoftEmberGlow(ctx,pos.x,pos.y,pr*2.2*lerp(1,.83,ascensionBlend),col,
        pa*lerp(1,.91,ascensionBlend));
    } else if (haloR > 0.5) {
      // 外层暖光晕（仪式 / 点亮演出）
      var g = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, haloR);
      g.addColorStop(0, "rgba(255, 243, 214," + (0.34 * b * master).toFixed(3) + ")");
      g.addColorStop(0.35, "rgba(242, 193, 78," + (0.10 * b * master).toFixed(3) + ")");
      g.addColorStop(1, "rgba(242, 193, 78, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, haloR, 0, Math.PI * 2);
      ctx.fill();
    }

    // 亮芯
    if (coreR > 0.3) {
      ctx.fillStyle = "rgba(255, 248, 231," + (clamp(0.95 * b, 0, 1) * master).toFixed(3) + ")";
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, coreR, 0, Math.PI * 2);
      ctx.fill();
    }

    // 常态火星（未点亮时缓慢升起，亮度随火种呼吸）
    if (scene === SCENE.RITUAL && nowS > ember.nextSparkAt && ember.sparks.length < 8) {
      spawnSpark(nowS, pos);
    }
    updateDrawSparkList(ember.sparks, dt, b * 0.55, true);

    // 邀请环（仅 ritual）
    if (scene === SCENE.RITUAL && sceneClock > 1.2 && ember.rings.length === 0) {
      spawnInviteRing();
    }
    for (var i = ember.rings.length - 1; i >= 0; i--) {
      var rg = ember.rings[i];
      rg.age += dt;
      if (rg.age < 0) continue;
      var q = rg.age / rg.life;
      if (q >= 1) { ember.rings.splice(i, 1); continue; }
      var rr = easeOutCubic(q) * rg.maxR;
      ctx.strokeStyle = "rgba(255, 243, 214," + ((1 - q) * rg.alpha).toFixed(3) + ")";
      ctx.lineWidth = rg.width;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, rr, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 点亮迸发的火星
    updateDrawSparkList(ember.burst, dt, 1.0, false);

    ctx.globalCompositeOperation = "source-over";

    // 点亮演出的全屏暖闪（叠加在最上层）
    if (scene === SCENE.IGNITING) {
      var f = Math.sin(clamp(sceneClock / IGNITE_DURATION, 0, 1) * Math.PI);
      if (f > 0.01) {
        var fr = Math.max(W, H) * 0.75;
        var fg = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, fr);
        fg.addColorStop(0, "rgba(255, 243, 214," + (f * 0.30).toFixed(3) + ")");
        fg.addColorStop(1, "rgba(255, 243, 214, 0)");
        ctx.fillStyle = fg;
        ctx.fillRect(0, 0, W, H);
      }
    }
  }

  function updateDrawSparkList(list, dt, alphaScale, gentle) {
    for (var i = list.length - 1; i >= 0; i--) {
      var s = list[i];
      s.age += dt;
      if (s.age >= s.life) { list.splice(i, 1); continue; }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (gentle) s.x += Math.sin(s.age * 5) * 6 * dt;   // 常态火星轻微摆动
      var k = 1 - s.age / s.life;
      ctx.fillStyle = "rgba(255, 236, 200," + (k * alphaScale).toFixed(3) + ")";
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * (0.5 + 0.5 * k), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /* ============================================
     光灵（阶段一 · 圆点幼体 —— 方案 5.2 / 5.8 / 5.4）

     形态：近白亮芯 + 双层径向光晕（加色混合），低频正弦呼吸，
     运动方向微椭圆摆动（幼体扭动）；冷白单色 #BFD9E8，
     个体差异 = 尺寸 / 亮度 / 呼吸相位。拖尾由帧覆盖法自然形成（5.7）。
     ============================================ */
  var spirits = [];
  var heroSpirit = null;          // 第一只光灵（节拍 1 的主角）

  function makeSpirit(x, y, opts) {
    opts = opts || {};
    return {
      x: x, y: y, vx: 0, vy: 0,
      size: opts.size || rand(0.8, 1.15),     // 尺寸个体差
      bright: opts.bright || rand(0.85, 1.1), // 亮度个体差
      breathePh: Math.random() * Math.PI * 2, // 呼吸相位（群体越大相位差越丰富）
      breatheSpd: rand(1.0, 1.6),
      wanderPh: Math.random() * Math.PI * 2,
      mode: opts.mode || "flock",             // hero = 脚本化主角；flock = 群体成员
      heroState: opts.heroState || null,
      orbitA: rand(0, Math.PI * 2),           // 群体轨道角（黄金角分散在唤醒时指定）
      orbitR: rand(0.7, 1.3),                 // 轨道半径系数
      fleeT: 0,                               // 受惊逃窜剩余时间
      bornT: 0,                               // 出生时长（唤醒脉冲/淡入）
      flash: 0,                               // 共鸣/受惊亮度包络
      lane: 0,                                // 阶段二 ribbon 队形槽位序号
      straggleT: 0,                           // 碰礁掉队剩余时间（>0 时脱队漂移，可收拢）
      hitCd: 0,                               // 碰礁冷却（防止连续弹开）
      shadowDim: 1                            // 掠食者阴影下的暗化系数
    };
  }

  /* ---------- 光灵绘制（加色发光，单层自然衰减光晕 + 亮芯；
     形态演变方案 5.2：阶段一圆点幼体 → 阶段二纺锤身体 + 摆尾，随 morphT 渐变） ---------- */
  function drawSpirit(s, nowS) {
    if(scene===SCENE.ASCEND&&s.ascendAlpha<=.001)return;
    var breathe = 0.72 + 0.28 * Math.sin(nowS * s.breatheSpd + s.breathePh);
    var wake = clamp(s.bornT / 0.9, 0, 1);                       // 唤醒淡入
    var pop = 1 + Math.sin(wake * Math.PI) * 0.45 * (wake < 1 ? 1 : 0); // 唤醒亮度脉冲
    var lit = clamp((0.55 + 0.45 * breathe) * s.bright * wake + s.flash, 0, 2.4) * s.shadowDim;
    if(scene===SCENE.ASCEND)lit*=(s.ascendAlpha==null?1:s.ascendAlpha)*lerp(1,.8,easeInOutCubic(P4.blend));

    var speed = Math.hypot(s.vx, s.vy);
    var formT = morphT;                                          // 形态渐变 0 幼体 → 1 成体
    var stretch = clamp(speed / 320, 0, 0.38) * (1 - formT * 0.5); // 成体后纺锤接管拉伸
    if(scene===SCENE.ASCEND)stretch+=(s.ascendStretch||0)*.9;
    var ang = speed > 4 ? Math.atan2(s.vy, s.vx) : 0;
    var coreR = Math.min(W, H) * 0.0032 * s.size * pop;   // 萤火级：与背景光尘同量级、略大
    var haloR = coreR * (5.5 + 2.0 * breathe + s.flash * 1.2);

    // 体色渐变：冷白（阶段一）→ 青蓝（阶段二，方案 5.6）
    var cHalo0 = mixRgb([214, 236, 252], [150, 215, 252], formT);
    var cHalo1 = mixRgb([191, 217, 232], [79, 195, 247], formT);
    var cHalo2 = mixRgb([150, 195, 235], [36, 110, 170], formT);
    var cCore  = mixRgb([234, 246, 255], [225, 245, 255], formT);
    if((scene===SCENE.BLOOM||scene===SCENE.ASCEND) && s.bloomColor){
      cHalo1=mixRgb(cHalo1,s.bloomColor,bloomMix);
      cHalo0=mixRgb(cHalo0,mixRgb(s.bloomColor,[255,255,255],.45),bloomMix);
      cHalo2=mixRgb(cHalo2,s.bloomColor.map(function(v){return v*.5;}),bloomMix);
      cCore=mixRgb(cCore,mixRgb(s.bloomColor,[255,255,255],.72),bloomMix);
    }

    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(ang);
    ctx.scale(1 + stretch, 1 - stretch * 0.55);

    // 光晕：单层多档近似指数衰减，由芯向外自然消散（无生硬分层）
    var g = ctx.createRadialGradient(0, 0, 0, 0, 0, haloR);
    g.addColorStop(0,    rgbaStr(cHalo0, 0.34 * lit));
    g.addColorStop(0.28, rgbaStr(cHalo1, 0.15 * lit));
    g.addColorStop(0.6,  rgbaStr(cHalo2, 0.045 * lit));
    g.addColorStop(1,    rgbaStr(cHalo2, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, haloR, 0, Math.PI * 2); ctx.fill();

    if (formT > 0.03) {
      // 阶段二成体：纺锤形身体 + 摆动尾鳍（朝向随速度旋转）
      var bl = coreR * (1 + 1.6 * formT);
      var bw = Math.max(coreR * (1 - 0.3 * formT), 0.6);
      var wag = Math.sin(nowS * 9 + s.wanderPh * 4) * bl * 0.45;
      if(scene===SCENE.BLOOM||scene===SCENE.ASCEND){
        ctx.fillStyle=rgbaStr(cHalo1,.22*lit*bloomMix);ctx.beginPath();
        ctx.moveTo(-bl*.5,0);ctx.quadraticCurveTo(-bl*1.5,-bw*2.8+wag*.2,-bl*2.2,-bw*2.1+wag);
        ctx.quadraticCurveTo(-bl*1.6,0,-bl*2.2,bw*2.1+wag);
        ctx.quadraticCurveTo(-bl*1.4,bw*2.8+wag*.2,-bl*.5,0);ctx.fill();
      }
      ctx.strokeStyle = rgbaStr(cHalo1, clamp(0.55 * lit, 0, 1));
      ctx.lineWidth = Math.max(bw * 0.55, 0.5);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-bl * 0.7, 0);
      ctx.quadraticCurveTo(-bl * 1.4, wag * 0.4, -bl * 1.8, wag);
      ctx.stroke();
      ctx.fillStyle = rgbaStr(cCore, clamp(0.95 * lit, 0, 1));
      ctx.beginPath(); ctx.ellipse(0, 0, bl, bw, 0, 0, Math.PI * 2); ctx.fill();
    } else {
      // 阶段一幼体：简单圆点
      ctx.fillStyle = rgbaStr(cCore, clamp(0.95 * lit, 0, 1));
      ctx.beginPath(); ctx.arc(0, 0, coreR, 0, Math.PI * 2); ctx.fill();
    }

    ctx.restore();
  }

  /* ============================================
     阶段一 · 节拍状态机（beat 1-3，方案 3.1）
     ============================================ */
  var P1={};
  var resonanceFlash=0;
  var P1_SITES=[
    {x:.43,y:.54,sourceX:.27,sourceY:.76,count:5},
    {x:.57,y:.32,sourceX:.36,sourceY:.09,count:6},
    {x:.75,y:.49,sourceX:.95,sourceY:.61,count:8}
  ];
  var P1_TOTAL=1+P1_SITES.reduce(function(total,site){return total+site.count;},0);
  var P1_RESONANCE_SECONDS=3.25;
  var P1_WAKE_RADIUS=.11;
  var P1_APPROACH_SPEED=.25;

  function resetPhase1() {
    P1={beat:0,beatClock:0,sites:[],siteIndex:0,pointer:null,scatterCd:0};
  }
  function phase1Target() { return emberPos(); }
  function phase1HasInput() { return hand.present||P1.pointer!==null; }

  function updateHeroSpirit(s,dt,tp) {
    var state=s.heroState,unit=Math.min(W,H);
    state.age+=dt;
    var approach=state.name==='approach';
    var tx=tp.x-unit*(approach?.068:.082)+Math.sin(state.age*1.55)*unit*.024;
    var ty=tp.y+Math.sin(state.age*2.4)*unit*.033;
    var dx=tx-s.x,dy=ty-s.y,distance=Math.hypot(dx,dy);
    var speed=Math.min(distance*(approach?1.85:2.2),clamp(unit*.19,60,185));
    if(approach)speed*=.86+.14*Math.cos(state.age*4.5);
    var follow=1-Math.exp(-dt*(approach?3.1:3.6)),scale=speed/Math.max(1,distance);
    s.vx=lerp(s.vx,dx*scale,follow);
    s.vy=lerp(s.vy,dy*scale,follow);
    s.x+=s.vx*dt;s.y+=s.vy*dt;s.bornT+=dt;
    s.flash=Math.max(0,s.flash-dt*1.25);
    if(approach&&(Math.hypot(s.x-tx,s.y-ty)<unit*.035||state.age>2.6)){
      state.name='stay';s.flash=.35;startBeat2();
    }
  }

  /* ---------- 群体成员各自游动，并在邻居间留出空间 ---------- */
  function updateFlockSpirit(s,dt,tp) {
    s.wanderPh += dt * (.55 + .58 * s.breatheSpd);
    var unit=Math.min(W,H), radius=unit*.155*s.orbitR;
    var a=s.wanderPh, b=s.orbitA, c=s.breathePh;
    if(s.phase1Approaching&&Math.hypot(s.x-tp.x,s.y-tp.y)<unit*.12)s.phase1Approaching=false;
    var together=easeInOutCubic(clamp(s.bornT/1.25,0,1));
    var gx=tp.x+together*radius*(.8*Math.sin(a+b)+.42*Math.sin(a*1.63+c));
    var gy=tp.y+together*radius*(.66*Math.cos(a*.83+c)+.33*Math.sin(a*1.44+b));
    gx=clamp(gx,W*.035,W*.965);
    gy=clamp(gy,H*.055,H*.85);
    var desX = (gx - s.x) * 1.8;
    var desY = (gy - s.y) * 1.8;

    // 分离：与邻居保持个体空间
    var spacing=Math.min(30,unit*.04);
    for (var j = 0; j < spirits.length; j++) {
      var o = spirits[j];
      if (o === s) continue;
      var sx = s.x - o.x, sy = s.y - o.y;
      var d2 = sx * sx + sy * sy;
      if (d2 < spacing*spacing && d2 > 0.01) {
        var d = Math.sqrt(d2);
        desX += sx / d * (spacing - d) * 3;
        desY += sy / d * (spacing - d) * 3;
      }
    }

    var approaching=s.phase1Approaching&&s.fleeT<=0;
    var maxV=s.fleeT>0?420:clamp(unit*.35,115,420);
    var follow=1-Math.exp(-dt*(approaching?2.2:3.4));
    if(approaching){
      var speed=Math.hypot(desX,desY);
      var scale=Math.min(1,unit*P1_APPROACH_SPEED/Math.max(speed,1));
      desX*=scale;desY*=scale;
    }
    s.fleeT=Math.max(0,s.fleeT-dt);
    s.vx=lerp(s.vx,clamp(desX,-maxV,maxV),follow);
    s.vy=lerp(s.vy,clamp(desY,-maxV,maxV),follow);
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.bornT += dt;
    s.flash = Math.max(s.flash - dt * 1.2, 0);
  }

  /* ---------- 阶段一水彩视差：共享 p5 离屏实例，由主 tick 统一绘制 ---------- */
  var P1Art = { images: {}, ready: false, loading: false, error: null,
    runtimeError: null, fade: 0, shade: .39, x: 0, y: 0, visible: false, p5Drawn: false };
  var awakenFx = null;
  var P1_LAYERS = [
    {key:'base',file:'assets/images/p1_ink_water.webp',depth:.05},
    {key:'far',file:'assets/images/p1_ink_far.webp',depth:.18},
    {key:'mid',file:'assets/images/p1_ink_mid.webp',depth:.49},
    {key:'front',file:'assets/images/p1_ink_front.webp',depth:1}
  ];

  function initPhase1Art() {
    if (!P1Art.loading && !P1Art.ready) {
      P1Art.loading = true; P1Art.error = null;
      Promise.all(P1_LAYERS.map(function(layer) {
        return new Promise(function(resolve, reject) {
          var im = new Image();
          im.onload = function() { resolve([layer.key, im]); };
          im.onerror = function() { reject(new Error('无法加载 ' + layer.file)); };
          im.src = layer.file;
        });
      })).then(function(images) {
        images.forEach(function(pair) { P1Art.images[pair[0]] = pair[1]; });
        P1Art.ready = true; P1Art.loading = false;
      }).catch(function(error) {
        P1Art.loading = false; P1Art.error = error;
        console.warn('苏醒背景加载失败', error);
      });
    }
    // 不等待此 Promise 才启动摄像头或推进玩法；库延迟时仍可用 Canvas 显示图层。
    loadBloomRuntime().then(function() { P1Art.runtimeError = null; }).catch(function(error) {
      P1Art.runtimeError = error; console.warn('苏醒背景 p5.js 暂不可用', error);
    });
  }

  function resetPhase1Art() {
    P1Art.fade = 0; P1Art.x = 0; P1Art.y = 0;
    P1Art.shade = .39;
    P1Art.visible = false; P1Art.p5Drawn = false;
    if (awakenFx) { awakenFx.remove(); awakenFx = null; }
  }

  function drawPhase1Environment(dt) {
    P1Art.visible = false; P1Art.p5Drawn = false;
    // 下潜、待捏合、点亮演出与点亮后的短暂停留均保留原有纯深渊环境。
    if (scene !== SCENE.AWAKEN && scene !== SCENE.HERD) return;
    if (!P1Art.ready) return;
    if(scene===SCENE.AWAKEN&&P1.beat===1&&P1.beatClock<.24)return;
    var transition = scene === SCENE.HERD ? 1 - easeInOutCubic(morphT) : 1;
    if (transition < .001) {
      if (awakenFx) { awakenFx.remove(); awakenFx = null; }
      return;
    }
    P1Art.fade = Math.min(1, P1Art.fade + dt / 1.2);
    var opacity = P1Art.fade * transition;
    if (opacity < .001) return;
    var pos=emberPos(),targetX=clamp((pos.x/W-.5)*2,-1,1),targetY=clamp((pos.y/H-.5)*2,-1,1);
    var follow = 1 - Math.exp(-dt * 3);
    P1Art.x = lerp(P1Art.x, targetX, follow); P1Art.y = lerp(P1Art.y, targetY, follow);
    var travel = Math.min(W, H) * .025;
    var p = null;
    if (bloomP5) {
      // 同一 p5 实例承担四阶段绘制；单独的背景图层不写入发光拖尾。
      var scale = Math.min(1, 1500 / Math.max(W, H));
      var fw = Math.max(1, Math.round(W * scale)), fh = Math.max(1, Math.round(H * scale));
      if (!awakenFx || awakenFx.width !== fw || awakenFx.height !== fh) {
        if (awakenFx) awakenFx.remove();
        awakenFx = bloomP5.createGraphics(fw, fh); awakenFx.pixelDensity(1);
      }
      p=awakenFx;p.clear();
    }
    var depthCtx=p?p.drawingContext:ctx;
    depthCtx.save();depthCtx.globalCompositeOperation='source-over';
    if(p)depthCtx.setTransform(p.width/W,0,0,p.height/H,0,0);
    depthCtx.globalAlpha=p?1:opacity;
    P1_LAYERS.forEach(function(layer) {
      var im = P1Art.images[layer.key];
      var zoom = Math.max(W / im.width, H / im.height) * 1.08;
      var width = im.width * zoom, height = im.height * zoom;
      if(layer.key!=='base'&&W/H<1.04){
        width=W*(1.08+layer.depth*.09);height=H*(1.06+layer.depth*.05);
      }
      var x = (W - width) / 2 - P1Art.x * travel * layer.depth;
      var y = (H - height) / 2 - P1Art.y * travel * layer.depth;
      depthCtx.drawImage(im,x,y,width,height);
    });
    var shade=lerp(.39,.20,P1.siteIndex/P1_SITES.length);
    P1Art.shade=lerp(P1Art.shade,shade,1-Math.exp(-dt*1.8));
    depthCtx.fillStyle=rgbaStr([2,9,22],P1Art.shade);depthCtx.fillRect(0,0,W,H);
    depthCtx.restore();
    if (p) {
      ctx.save();ctx.globalAlpha=opacity;
      ctx.drawImage(p.canvas,0,0,W,H);ctx.restore();P1Art.p5Drawn=true;
    }
    P1Art.visible=true;
  }

  /* ---------- 节拍推进 ---------- */
  function startBeat1() {
    scene=SCENE.AWAKEN;sceneClock=0;resetPhase1();P1.beat=1;trailMode=true;
    tctx.fillStyle='#000';tctx.fillRect(0,0,W,H);
    var unit=Math.min(W,H),e=emberPos();
    heroSpirit=makeSpirit(clamp(e.x-unit*.20,W*.10,W*.86),
      clamp(e.y+unit*.055,H*.17,H*.75),{mode:'hero',heroState:{name:'approach',age:0},size:1.15,bright:1.15});
    heroSpirit.lane=0;spirits.push(heroSpirit);
    P1.sites=P1_SITES.map(function(marker){
      var seeds=[];
      for(var i=0;i<marker.count;i++){
        seeds.push({x:rand(-.023,.023),y:rand(-.04,.04)});
      }
      return {x:marker.x,y:marker.y,sourceX:marker.sourceX,sourceY:marker.sourceY,
        seeds:seeds,hold:0,released:0,time:0,active:false,cue:0};
    });
    herdHud.hidden=false;herdHud.dataset.phase='1';herdHud.dataset.beat='1';
    herdHud.classList.remove('quiet');
    herdHud.querySelector('.herd-chapter').textContent='01 / AWAKENING';
    herdTitle.textContent='苏醒';herdProgress.textContent='';
    updatePhase1Hud(e);
  }

  function startBeat2() {
    if(P1.beat!==1)return;
    P1.beat=2;P1.beatClock=0;herdHud.dataset.beat='2';
    initPhase2Art();
  }

  function startBeat3() {
    Journey.woken=Math.max(Journey.woken,spirits.length);
    P1.beat=3;P1.beatClock=0;herdHud.dataset.beat='3';
    herdTitle.textContent='微光共鸣';resonanceFlash=.52;
    if(heroSpirit){heroSpirit.mode='flock';heroSpirit.heroState=null;}
    bloomSound('fusion',0);
  }

  function phase1NearSite(tp,site) {
    return Math.hypot(tp.x-site.x*W,tp.y-site.y*H)<=Math.min(W,H)*P1_WAKE_RADIUS;
  }
  function scatterSpirits(tp) {
    if(P1.scatterCd>0)return;
    P1.scatterCd=.9;
    spirits.forEach(function(s){
      if(s.mode!=='flock')return;
      var dx=s.x-tp.x,dy=s.y-tp.y,d=Math.hypot(dx,dy)||1,velocity=rand(240,400);
      s.vx+=dx/d*velocity;s.vy+=dy/d*velocity;
      s.fleeT=rand(.5,.9);s.flash=.7;
    });
  }
  function updateBeat2(dt,tp) {
    var site=P1.sites[P1.siteIndex];
    if(!site)return;
    P1.scatterCd=Math.max(0,P1.scatterCd-dt);
    var gesture=hand.present?bloomGesture():P1.pointer?'Gather':'Neutral';
    if(gesture==='Disperse'){site.hold=0;scatterSpirits(tp);}
    if(!phase1NearSite(tp,site)){site.hold=0;return;}
    if(!site.active){
      if(gesture==='Gather')site.hold+=dt;
      else site.hold=Math.max(0,site.hold-dt*.72);
      if(site.hold<.28)return;
      site.active=true;bloomSound('pulse',P1.siteIndex);
    }

    site.time+=dt;
    while(site.released<site.seeds.length&&site.time>=site.released*.19){
      var seed=site.seeds[site.released++],unit=Math.min(W,H);
      var spirit=makeSpirit(site.sourceX*W+seed.x*unit,site.sourceY*H+seed.y*unit);
      var dx=tp.x-spirit.x,dy=tp.y-spirit.y,d=Math.hypot(dx,dy)||1;
      spirit.phase1Approaching=true;
      spirit.vx=(dx/d)*unit*.13;spirit.vy=(dy/d)*unit*.13;
      spirits.push(spirit);
    }
    if(site.released===site.seeds.length){
      P1.siteIndex++;
      if(P1.siteIndex===P1.sites.length)startBeat3();
    }
  }
  function updateBeat3() {
    if(P1.beatClock<P1_RESONANCE_SECONDS)return;
    P1.beat=4;
    enterHerd();
  }
  function updatePhase1Hud(tp) {
    var cue='移动掌心，第一只光灵会跟过来';
    if(P1.beat===2){
      var site=P1.sites[P1.siteIndex];
      if(site.active)cue=phase1NearSite(tp,site)?'远处的光灵正循着火种游来':'带火种回到微光旁，唤醒剩下的光灵';
      else if(phase1NearSite(tp,site))cue=hand.present?'张开手掌片刻，唤醒这团微光':'按住片刻，唤醒这团微光';
      else cue=['带着火种靠近左侧遗迹的微光','跟着微光游向稍高处','带着光群靠近右侧的微光'][P1.siteIndex];
    }else if(P1.beat===3){
      cue='光灵聚在一起，深处传来回响';
    }
    if(!phase1HasInput()&&P1.beatClock>.6&&(P1.beat===1||(P1.beat===2&&!P1.sites[P1.siteIndex].active)))
      cue='移动掌心带路，或按住画面拖动火种';
    var progress='唤醒 '+spirits.length+' / '+P1_TOTAL;
    if(herdCue.textContent!==cue)herdCue.textContent=cue;
    if(herdProgress.textContent!==progress)herdProgress.textContent=progress;
  }
  function drawPhase1Waypoints() {
    if(scene!==SCENE.AWAKEN||P1.beat<2)return;
    var unit=Math.min(W,H);
    ctx.save();ctx.globalCompositeOperation='lighter';
    P1.sites.forEach(function(site){
      if(site.cue<.002)return;
      var hold=clamp(site.hold/.28,0,1);
      var x=site.x*W,y=site.y*H;
      var tint=mixRgb([61,175,207],[247,219,160],hold);
      drawSoftEmberGlow(ctx,x,y,unit*(.073+.012*hold),tint,site.cue*(.24+.10*hold));
    });
    ctx.restore();
  }

  /* ============================================
     阶段二 · 放牧（方案 3.2：横向卷轴 · ribbon 队列 · 礁石双缝 · 掠食者两连）
     节拍 1 下潜启程：手速映射群体流速（快则疾行、慢则巡游）
     节拍 2 礁石双缝：宽缝安全 / 窄缝附生光尘（为阶段三攒起始规模），
             碰礁散落掉队，掌晕靠近可收拢；损失过半则光尘飘来补充（失败软处理）
     节拍 3 掠食者两连：巨影掠过（无实体，只有让光灵变暗的阴影）——
             第一次捏合收缩成球避险、过后张手炸开逃逸；
             第二次阴影在边缘徘徊，捏合蓄力 1s 弹出诱饵光球引开它（方案 P1）
     ============================================ */
  /* ============================================
     阶段二 · 放牧：共享水彩世界 / 两道礁缝 / 掠食者两连
     图片从 assets/images/ 加载，路线数据内嵌在本文件。
     光灵仍调用原 drawSpirit()，光晕、亮芯、摆尾、呼吸与拖尾保持原样。
     ============================================ */
  // 阶段二：自由游群、可上下探索的双水道、途中掠影与随机采尘。
  var P2 = {};
  var P2Art = { images: {}, mask: null, backdrop: null, ready: false, failed: false, fade: 0, loading: false };
  var P2_WORLD_W=4800, P2_WORLD_H=3200;
  // x、中心高度、向上开口、向下开口。两条路线各有两处避影湾。
  var P2_CHANNEL_LAYOUT={world:{width:P2_WORLD_W,height:P2_WORLD_H},routes:[
    {id:'wide',name:'回澜长廊',points:makeP2Route([
      [0,1210,205,190],[450,1140,186,180],[800,1060,165,190],
      [980,1050,290,177],[1210,1050,346,183],[1400,1070,285,180],
      [1740,1250,162,160],[2140,1330,205,169],[2480,1210,173,165],
      [2700,1140,180,272],[2900,1135,167,335],[3120,1150,150,277],
      [3450,1270,147,145],[3780,1370,185,169],[4150,1265,192,198],
      [4500,1190,194,172],[4800,1150,210,195]
    ])},
    {id:'narrow',name:'采尘深径',points:makeP2Route([
      [0,2240,147,139],[430,2350,126,113],[770,2440,103,109],
      [990,2450,119,293],[1210,2450,121,345],[1390,2440,106,280],
      [1680,2290,91,98],[1890,2140,97,108],[2170,2270,111,104],
      [2460,2390,107,101],[2710,2350,270,115],[2900,2340,336,103],
      [3110,2290,265,112],[3390,2110,105,118],[3620,2240,102,94],
      [3940,2420,110,133],[4260,2300,122,112],[4570,2170,113,116],[4800,2195,153,140]
    ])}
  ]};
  var P2_ENCOUNTERS=[
    {trigger:860,warning:2.05,spawn:1820,exit:690,duration:5.05,bay:1200,offset:218,rx:157,ry:78,sides:[-1,1]},
    {trigger:2630,warning:2.15,spawn:3620,turn:2960,exit:3960,duration:6.35,bay:2880,offset:218,rx:145,ry:75,sides:[1,-1]}
  ];
  var herdHud = document.getElementById("herd-hud");
  var herdTitle = document.getElementById("herd-title");
  var herdCue = document.getElementById("herd-cue");
  var herdProgress = document.getElementById("herd-progress");

  function resetPhase2() {
    P2 = { beat: 0, beatClock: 0, scrollVX: 0, leaderVY: 0, distance: 0, travel: 0,
      passedGaps: 0, dustBonus: 0, lost:0, shieldTime:0, shadow: null, shadowCount: 0, shadowWarning:null, lureUsed:false,
      pinchHold: 0, prevPinch: false, lure: null, ballT: 0, contracting:false, burstDone: false, icon: null,
      camera: { x: 0, y: 0 }, frameShift: { x: 0, y: 0 }, leader: null,
      route: 0, routeLocked: false, routeChoice: -1, preview: false,
      completion: 0, cueClock: 0, assetWait: 0, progress: 0, blocked: false,
      dust: [], dustReady: false, dustFx: [], entrySlide:0, exitAge:0, exitSlide:0 };
    if (herdHud) herdHud.hidden = true;
    if (herdProgress) herdProgress.textContent = "0%";
  }

  function p2Unit() { return Math.min(W, H) / 900; }
  function p2CompactGesture() {
    var gesture=currentGesture();
    // 握拳在放牧阶段表示护住光群；其他阶段仍使用各自的手势含义。
    return hand.present&&(hand.pinch.active||gesture==='Disperse'||gesture==='Closed_Fist');
  }
  function p2Screen(x, y) {
    var u = p2Unit();
    return { x: W / 2 + (x - P2.camera.x) * u, y: H * .47 + (y - P2.camera.y) * u };
  }
  function makeP2Route(anchors) {
    var points=[],segment=0;
    for(var x=0;x<=P2_WORLD_W;x+=12){
      while(segment<anchors.length-2&&x>anchors[segment+1][0])segment++;
      var a=anchors[segment],b=anchors[segment+1];
      var t=(x-a[0])/(b[0]-a[0]);t=t*t*(3-2*t);
      var y=lerp(a[1],b[1],t),up=lerp(a[2],b[2],t),down=lerp(a[3],b[3],t);
      var texture=Math.sin(x*.049+y*.008)*6+Math.sin(x*.16)*4;
      points.push({x:x,y:y,top:y-up+texture,bottom:y+down+Math.sin(x*.065)*8-texture*.4,
        safeRadius:Math.min(up,down)-12});
    }
    return points;
  }
  function p2SampleRoute(points, x) {
    if (x <= 0) return points[0];
    if (x >= points[points.length - 1].x) return points[points.length - 1];
    var lo = 0, hi = points.length - 1;
    while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (points[mid].x <= x) lo = mid; else hi = mid; }
    var a = points[lo], b = points[hi], t = (x - a.x) / (b.x - a.x);
    return { x: x, y: lerp(a.y, b.y, t), top: lerp(a.top, b.top, t),
      bottom: lerp(a.bottom, b.bottom, t), safeRadius: Math.min(a.safeRadius, b.safeRadius) };
  }
  function p2RouteAt(x, routeIndex) {
    return p2SampleRoute(P2_CHANNEL_LAYOUT.routes[routeIndex == null ? P2.route : routeIndex].points, x);
  }
  function traceP2Bank(path,points,key,reverse,offset) {
    for(var i=0;i<points.length;i++){
      var p=points[reverse?points.length-1-i:i];
      path.lineTo(p.x,p[key]+offset);
    }
  }

  function buildP2Terrain(image) {
    var upper=P2_CHANNEL_LAYOUT.routes[0].points,lower=P2_CHANNEL_LAYOUT.routes[1].points;
    var land=new Path2D();
    land.moveTo(0,0);land.lineTo(P2_WORLD_W,0);traceP2Bank(land,upper,'top',true,0);land.closePath();
    land.moveTo(0,upper[0].bottom);traceP2Bank(land,upper,'bottom',false,0);traceP2Bank(land,lower,'top',true,0);land.closePath();
    land.moveTo(0,P2_WORLD_H);traceP2Bank(land,lower,'bottom',false,0);land.lineTo(P2_WORLD_W,P2_WORLD_H);land.closePath();
    var c = document.createElement("canvas"); c.width = 1920; c.height = 1280;
    var mc = c.getContext("2d", { willReadFrequently: true });
    mc.scale(c.width/P2_WORLD_W,c.height/P2_WORLD_H);
    mc.save();
    mc.clip(land);
    mc.fillStyle='#081322';mc.fillRect(0,0,P2_WORLD_W,P2_WORLD_H);
    mc.globalAlpha=.83;mc.drawImage(image,0,0,P2_WORLD_W,P2_WORLD_H);mc.globalAlpha=1;
    // 只在固体一侧描绘水彩边缘；岩壁透明区同时作为碰撞依据。
    [[upper,'top',-1],[upper,'bottom',1],[lower,'top',-1],[lower,'bottom',1]].forEach(function(bank){
      var points=bank[0],key=bank[1],normal=bank[2];
      [[18,54,'#52799424'],[3,16,'#a4bed246']].forEach(function(edge){
        var line=new Path2D();line.moveTo(0,points[0][key]+edge[0]*normal);
        traceP2Bank(line,points,key,false,edge[0]*normal);
        mc.lineWidth=edge[1];mc.strokeStyle=edge[2];mc.stroke(line);
      });
      // 断续的干笔纹理沿岩壁生长，让岩层在靠水处显出深浅。
      for(var i=4;i<points.length-4;i+=3+i%5){
        var p=points[i],end=points[i+2+i%3],offset=(13+i%27)*normal;
        mc.lineWidth=2+i%5;mc.strokeStyle=i%3===0?'#acc7ce43':'#7a9bae2d';
        mc.beginPath();mc.moveTo(p.x,p[key]+offset);
        mc.quadraticCurveTo((p.x+end.x)*.5,(p[key]+end[key])*.5+offset*1.16,end.x,end[key]+offset*.65);mc.stroke();
      }
    });
    mc.restore();
    var rgba = mc.getImageData(0, 0, c.width, c.height).data, alpha = new Uint8Array(c.width * c.height);
    for (var i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3];
    P2Art.images.reef = c;
    P2Art.mask = { width: c.width, height: c.height, alpha: alpha };
  }

  function prepareP2Silhouette(image,tint,detail,footTint) {
    // 用着色表示距离。实体内部接近不透明，水彩边缘仍然保留柔和的透明度。
    var plate=document.createElement('canvas');plate.width=image.width;plate.height=image.height;
    var dc=plate.getContext('2d',{willReadFrequently:true});dc.drawImage(image,0,0);
    var pixels=dc.getImageData(0,0,plate.width,plate.height),data=pixels.data;
    var width=plate.width,height=plate.height,feet=null;
    if(footTint){
      // 找各柱脚本来的高度，免得水雾在同一水平线上截断高低不一的轮廓。
      feet=new Uint16Array(width);
      for(var x=0;x<width;x++){
        for(var y=height-1;y>=height*.67;y--){
          if(data[(y*width+x)*4+3]>=128){feet[x]=y;break;}
        }
      }
    }
    for(var row=0;row<height;row++)for(var col=0;col<width;col++){
      var i=(row*width+col)*4,alpha=data[i+3];
      if(!alpha)continue;
      var fog=0;
      if(feet&&feet[col]){
        var depth=height*(.17+.026*Math.sin(col*.012));
        fog=easeInOutCubic(clamp((row-feet[col]+depth)/depth,0,1));
      }
      for(var channel=0;channel<3;channel++){
        var ink=lerp(tint[channel],data[i+channel],detail);
        data[i+channel]=footTint?lerp(ink,footTint[channel],fog*.82):ink;
      }
      var opacity=clamp((alpha-8)/183,0,1);
      data[i+3]=255*opacity*opacity*(3-2*opacity)*(1-fog*.98);
    }
    dc.putImageData(pixels,0,0);return plate;
  }

  function initPhase2Art() {
    if (P2Art.loading || P2Art.ready) return;
    P2Art.loading = true; P2Art.failed = false;
    Promise.all(Object.keys(P2_IMAGE_FILES).map(function (key) {
      return new Promise(function (resolve, reject) {
        var image = new Image();
        image.onload = function () {
          try {
            if(key==='reef')buildP2Terrain(image);
            else if(key==='far')P2Art.images[key]=prepareP2Silhouette(image,[8,28,47],.57,[5,19,36]);
            else if(key==='arches')P2Art.images[key]=prepareP2Silhouette(image,[13,46,65],.68,[5,25,43]);
            else if(key==='front')P2Art.images[key]=prepareP2Silhouette(image,[5,14,29],.69);
            else P2Art.images[key]=image;
            resolve();
          } catch (error) { reject(error); }
        };
        image.onerror = function () { reject(new Error("无法加载阶段二图层：" + P2_IMAGE_FILES[key])); };
        image.src = P2_IMAGE_FILES[key];
      });
    })).then(function () { P2Art.ready = true; }).catch(function (error) {
      P2Art.failed = true; console.warn(error);
    }).finally(function () {
      P2Art.loading = false;
    });
  }

  function enterHerd() {
    initPhase2Art(); resetPhase2();
    herdHud.dataset.phase="2";document.querySelector(".herd-chapter").textContent="02 / THE DESCENT";
    scene = SCENE.HERD; sceneClock = 0;
    var u = p2Unit(), pos = emberPos();
    // 通道在右侧等待；保留阶段一火种的屏幕位置，不将它拉回画面中央。
    var edge=Math.max(W*.78,pos.x+W*.16);
    P2.camera.x=(W/2-edge)/u;
    P2.leader = { x: P2.camera.x+(pos.x-W/2)/u, y: p2RouteAt(0).y };
    P2.camera.y = P2.leader.y - (pos.y - H * .47) / u;
    P2.entrySlide=Math.max(0,(W+40-edge)/u);
    spirits.forEach(function (s, i) {
      s.lane = i; s.straggleT = 0; s.shadowDim = 1;
      s.wx = P2.camera.x + (s.x - W / 2) / u;
      s.wy = P2.camera.y + (s.y - H * .47) / u;
      s.wvx = s.vx / u; s.wvy = s.vy / u;
      s.swimClock = rand(.3, 1.6); s.swimX = rand(-125, 110); s.swimY = rand(-125, 125);
      s.swimTX = s.swimX; s.swimTY = s.swimY; s.dustTarget = null;
    });
    resizePhase2();
    if (herdHud) herdHud.hidden = false;
    setHerdBeat(0);
  }

  function setHerdBeat(beat) {
    P2.beat = beat; P2.beatClock = 0; P2.cueClock = 0;
    if(beat===4){P2.shadowWarning=null;P2.exitAge=0;P2.exitSlide=Math.max(0,p2Screen(4800,0).x/p2Unit())+100;}
    if (herdTitle) herdTitle.textContent = beat === 2 ? (P2.route ? "采尘深径" : "回澜长廊") : beat === 4 ? "微光仍在" : beat === 1 ? "选择航道" : "放牧";
    if (herdCue) herdCue.textContent = beat === 4 ? "光群穿过了海沟，你守住了这片微光" : "上方宽缝易避险，下方窄缝光尘多；选好后向右游";
    if (herdHud) herdHud.dataset.beat = String(beat);
  }

  function p2RockOffset() {
    return (P2.entrySlide*(1-easeInOutCubic(morphT))-
      P2.exitSlide*easeInOutCubic(clamp(P2.exitAge/3.6,0,1)))*p2Unit();
  }

  function drawP2Plate(image,depth,verticalAnchor,fitPortrait) {
    var u=p2Unit(),scale=Math.max((W+P2_WORLD_W*depth*u)/image.width,(H+P2_WORLD_H*depth*u*.4)/image.height);
    if(fitPortrait&&W/H<.8){
      // 石柱分布在画幅两侧。竖屏保留两侧构图，水体仍铺满整屏。
      scale=Math.min(scale,W*(1.17+depth)/image.width);
      var sw=image.width*scale,sh=image.height*scale;
      var sx=(W-sw)*.5-(P2.camera.x-P2_WORLD_W*.5)*u*depth;
      var sy=H*.53-sh*verticalAnchor-(P2.camera.y-P2_WORLD_H*.5)*u*depth*.3;
      ctx.drawImage(image,clamp(sx,W-sw,0),sy,sw,sh);
      return;
    }
    var w=image.width*scale,h=image.height*scale;
    var x=(W-w)*.5-(P2.camera.x-P2_WORLD_W*.5)*u*depth;
    var y=(H-h)*verticalAnchor-(P2.camera.y-P2_WORLD_H*.5)*u*depth*.4;
    // 背景画幅始终盖住画面，尤其是岩壁还在画面外的选道时刻。
    ctx.drawImage(image,clamp(x,W-w,0),clamp(y,H-h,0),w,h);
  }
  function paintP2Backdrop() {
    var u=p2Unit();
    ctx.save();ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
    drawP2Plate(P2Art.images.base,.012,.52);
    var water=ctx.createLinearGradient(0,0,W*.23,H);
    water.addColorStop(0,'rgba(6,35,53,.08)');
    water.addColorStop(.43,'rgba(4,25,49,.07)');
    water.addColorStop(.77,'rgba(6,19,37,.22)');
    water.addColorStop(1,'rgba(4,13,27,.43)');
    ctx.fillStyle=water;ctx.fillRect(0,0,W,H);
    // 水雾在遗迹之后，石拱与珊瑚的实体颜色不会透出后方形状。
    var x=W*.39-(P2.camera.x-2100)*u*.055,y=H*.44-(P2.camera.y-1600)*u*.026;
    var mist=ctx.createRadialGradient(x,y,0,x,y,Math.max(W,H)*.66);
    mist.addColorStop(0,'rgba(21,123,155,.18)');mist.addColorStop(.6,'rgba(15,77,116,.065)');mist.addColorStop(1,'rgba(15,77,116,0)');
    ctx.fillStyle=mist;ctx.fillRect(0,0,W,H);
    drawP2Plate(P2Art.images.far,.035,.92,true);
    // 遗迹之间几束窄光随相机错开，给大面积深色留白补一点纵深。
    var thread=ctx.createLinearGradient(0,0,0,H);
    thread.addColorStop(0,'rgba(59,179,212,0)');thread.addColorStop(.28,'rgba(72,184,215,.16)');
    thread.addColorStop(.67,'rgba(38,129,173,.07)');thread.addColorStop(1,'rgba(38,129,173,0)');
    ctx.fillStyle=thread;
    for(var k=0;k<10;k++){
      var lane=((k*.381966+.17)%1)*W-(P2.camera.x-2400)*u*.035;
      if(lane<0||lane>W)continue;
      var top=H*(.04+(k%5)*.083),length=H*(.37+(k%4)*.115);
      ctx.fillRect(lane,top,Math.max(.65,u*(1+(k%3)*.65)),length);
    }
    drawP2Plate(P2Art.images.arches,.065,.70,true);
    var floor=ctx.createLinearGradient(0,H*.59,0,H);
    floor.addColorStop(0,'rgba(6,25,44,0)');floor.addColorStop(.48,'rgba(6,25,44,.09)');
    floor.addColorStop(1,'rgba(5,17,31,.35)');
    ctx.fillStyle=floor;ctx.fillRect(0,H*.59,W,H*.41);
    drawP2Plate(P2Art.images.front,.09,.84);
    // 独立水中微粒，画在岩壁之后。它们和金色可拾取光尘容易区分。
    ctx.globalAlpha=.44;
    for(var i=0;i<38;i++){
      var mx=(W+36)*((i*.61803399)%1)-(P2.camera.x-2400)*u*.16;
      var my=(H+36)*((i*.41237)%1)-(P2.camera.y-1600)*u*.10+Math.sin(sceneClock*.32+i)*12;
      mx=((mx%(W+36))+(W+36))%(W+36)-18;my=((my%(H+36))+(H+36))%(H+36)-18;
      ctx.fillStyle=i%5===0?'#85aac6':'#426780';ctx.beginPath();ctx.arc(mx,my,i%5===0?1.65:.75,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
  }
  function drawFarReefs() {
    if(scene!==SCENE.HERD||!P2Art.ready||morphT<.001)return;
    var fade=easeInOutCubic(morphT)*P2Art.fade;
    if(fade>=.999){paintP2Backdrop();return;}
    // 入场时先按正常遮挡关系合成，再统一淡入。
    var backdrop=P2Art.backdrop||(P2Art.backdrop=document.createElement('canvas'));
    var width=Math.ceil(W),height=Math.ceil(H);
    if(backdrop.width!==width||backdrop.height!==height){backdrop.width=width;backdrop.height=height;}
    var destination=ctx;
    ctx=backdrop.getContext('2d');paintP2Backdrop();ctx=destination;
    ctx.save();ctx.globalAlpha=fade;ctx.drawImage(backdrop,0,0,W,H);ctx.restore();
  }

  // 从主礁石透明度直接建立碰撞，禁止把水道再近似成竖直矩形。
  function p2Solid(x, y) {
    if (x < 0 || x >= 4800) return false;
    if (y < 0 || y >= 3200) return true;
    var mask = P2Art.mask;
    if (!mask) return true; // 素材未就绪时暂停进入地图。
    var mx = Math.floor(x / 4800 * mask.width), my = Math.floor(y / 3200 * mask.height);
    return mask.alpha[my * mask.width + mx] >= 96;
  }
  function p2Blocked(x, y, radius) {
    if (p2Solid(x, y)) return true;
    for (var i = 0; i < 8; i++) {
      var a = i * Math.PI / 4;
      if (p2Solid(x + Math.cos(a) * radius, y + Math.sin(a) * radius)) return true;
    }
    return false;
  }
  function p2Move(body, dx, dy, radius) {
    var count = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 6)), blocked = false;
    dx /= count; dy /= count;
    for (var i = 0; i < count; i++) {
      if (!p2Blocked(body.x + dx, body.y + dy, radius)) { body.x += dx; body.y += dy; }
      else {
        blocked = true;
        if (!p2Blocked(body.x + dx, body.y, radius)) body.x += dx;
        if (!p2Blocked(body.x, body.y + dy, radius)) body.y += dy;
      }
    }
    return blocked;
  }



  function p2SeedDust() {
    P2.dust = [];
    [20, 52].forEach(function (count, ri) {
      for (var i = 0; i < count; i++) {
        for (var trial = 0; trial < 36; trial++) {
          var x = 100 + (i + rand(.1, .9)) / count * 4600, section = p2RouteAt(x, ri);
          if(x>2550&&x<3730)break; // 第二次遭遇的护盾集中在巡游线上。
          var y = rand(section.top + 40, section.bottom - 40);
          if (!p2Blocked(x, y, 20)) {
            P2.dust.push({ x: x, y: y, route: ri, taken: false, phase: rand(0, Math.PI * 2) });
            break;
          }
        }
      }
      var clusterSize=ri?7:4;
      for(var j=0;j<clusterSize;j++){
        var cx=3250+j*(ri?26:46),cy=p2RouteAt(cx,ri).y+Math.sin(j*1.7)*37;
        P2.dust.push({x:cx,y:cy,route:ri,taken:false,phase:j*.85,risk:true});
      }
    });
    P2.dustReady = true;
  }

  function p2Shelter(pass,route) {
    if(route==null)route=P2.route;
    var encounter=P2_ENCOUNTERS[pass-1];
    return {x:encounter.bay,y:p2RouteAt(encounter.bay,route).y+encounter.offset*encounter.sides[route],
      rx:encounter.rx,ry:encounter.ry};
  }
  function p2InsideShelter(x,y,bay) {
    return Math.pow((x-bay.x)/bay.rx,2)+Math.pow((y-bay.y)/bay.ry,2)<1;
  }

  function p2LineClear(x, y, tx, ty, radius) {
    var n = Math.max(1, Math.ceil(Math.hypot(tx - x, ty - y) / 24));
    for (var i = 1; i <= n; i++) if (p2Blocked(lerp(x, tx, i / n), lerp(y, ty, i / n), radius)) return false;
    return true;
  }

  function herdSwimTarget(s, dt, nowS) {
    s.swimClock -= dt;
    if (s.swimClock <= 0) {
      s.swimClock = rand(.8, 2.6);
      var a = rand(0, Math.PI * 2), r = Math.sqrt(Math.random());
      s.swimTX = Math.cos(a) * r * 155; s.swimTY = Math.sin(a) * r * 170;
    }
    s.swimX = lerp(s.swimX, s.swimTX, Math.min(dt * 1.5, 1));
    s.swimY = lerp(s.swimY, s.swimTY, Math.min(dt * 1.5, 1));
    var compact = P2.ballT > 0;
    var x = P2.leader.x + s.swimX * (compact ? .1 : 1);
    var y = P2.leader.y + s.swimY * (compact ? .1 : 1) + Math.sin(nowS * 1.1 + s.wanderPh) * (compact ? 1.5 : 14);
    var encounter=P2.shadow||P2.shadowWarning;
    if(encounter&&encounter.route===P2.route){
      var bay=p2Shelter(encounter.pass,encounter.route);
      if(p2InsideShelter(P2.leader.x,P2.leader.y,bay)){
        x=lerp(bay.x,P2.leader.x,.55)+s.swimX*(compact?.1:.32);
        y=lerp(bay.y,P2.leader.y,.55)+s.swimY*(compact?.1:.22);
      }
    }
    if(!P2.routeLocked)x=Math.min(x,-30);
    s.dustTarget = null;
    if (!compact && !P2.shadow && !P2.shadowWarning && P2.routeLocked) {
      var best = 180 * 180;
      P2.dust.forEach(function (dust) {
        if (dust.taken || dust.risk || dust.route !== P2.route || Math.hypot(dust.x - P2.leader.x, dust.y - P2.leader.y) > 350) return;
        var d = (dust.x - s.wx) * (dust.x - s.wx) + (dust.y - s.wy) * (dust.y - s.wy);
        if (d < best && p2LineClear(s.wx, s.wy, dust.x, dust.y, 8)) { best = d; s.dustTarget = dust; }
      });
      if (s.dustTarget) { x = s.dustTarget.x; y = s.dustTarget.y; }
    }
    if (x > 0 && x < 4800) {
      var section = p2RouteAt(x);
      y = clamp(y, section.top + 38, section.bottom - 38);
    }
    if (P2.routeLocked && !p2LineClear(s.wx, s.wy, x, y, 10)) {
      // 只在岩壁挡住直线时沿弯道找近处的引导点，平时不分配队列槽位。
      x = s.wx + clamp(x - s.wx, -65, 65);
      var here = p2RouteAt(x);
      y = here.y + clamp(y - p2RouteAt(P2.leader.x).y, -(here.bottom - here.top) * .2, (here.bottom - here.top) * .2);
    }
    return { x: x, y: y };
  }

  function projectHerdSpirit(s) {
    var p = p2Screen(s.wx, s.wy), u = p2Unit();
    s.x = p.x; s.y = p.y; s.vx = s.wvx * u; s.vy = s.wvy * u;
  }
  function updateHerdSpirit(s, dt, nowS) {
    var target = herdSwimTarget(s, dt, nowS), body = { x: s.wx, y: s.wy };
    s.hitCd = Math.max(0, s.hitCd - dt); s.straggleT = Math.max(0, s.straggleT - dt);
    s.fleeT = Math.max(0, s.fleeT - dt);
    var compact=P2.ballT>0,pull=compact?5.5:2.3;
    var desX = (target.x-s.wx)*pull+P2.scrollVX*.9;
    var desY = (target.y-s.wy)*pull+P2.leaderVY*.9;
    if(P2.contracting)s.fleeT=0; // 再次握拳立即接管，松手时仍保留短暂的释放演出。
    var alignedX = 0, alignedY = 0, neighbors = 0;
    for (var i = 0; i < spirits.length; i++) {
      var other = spirits[i]; if (other === s) continue;
      var dx = s.wx - other.wx, dy = s.wy - other.wy, d = Math.hypot(dx, dy);
      var space = compact ? 10 : 38, separation=compact?1.6:3;
      if (d > .01 && d < space) { desX += dx / d * (space - d) * separation; desY += dy / d * (space - d) * separation; }
      if (d < 115) { alignedX += other.wvx; alignedY += other.wvy; neighbors++; }
    }
    if (neighbors) { desX += (alignedX / neighbors - s.wvx) * .12; desY += (alignedY / neighbors - s.wvy) * .12; }
    // 探到岩壁时提前轻推，真正碰撞仍由同一张地形遮罩处理。
    for (var k = 0; k < 8; k++) {
      var a = k * Math.PI / 4, ax = Math.cos(a), ay = Math.sin(a);
      if (p2Solid(s.wx + ax * 32, s.wy + ay * 32)) { desX -= ax * 90; desY -= ay * 90; }
    }
    var maxSpeed = compact ? 720 : 560;
    var speed = Math.hypot(desX, desY);
    if (speed > maxSpeed) { desX *= maxSpeed / speed; desY *= maxSpeed / speed; }
    if (s.fleeT <= 0) {
      var follow=1-Math.exp(-dt*(compact?10:4.8));
      s.wvx = lerp(s.wvx, desX, follow);
      s.wvy = lerp(s.wvy, desY, follow);
    }
    var hit = p2Move(body, s.wvx * dt, s.wvy * dt, 8);
    s.wx = body.x; s.wy = body.y;
    if (hit) {
      s.wvx *= .65; s.wvy *= .65;
      if (s.hitCd <= 0) { s.flash = .3; s.hitCd = .8; s.straggleT = .8; }
    }
    s.bornT += dt; s.flash = Math.max(0, s.flash - dt * 1.2);
    projectHerdSpirit(s);
    var dim = 1, sh = P2.shadow;
    if (sh) {
      var d = Math.pow((s.wx - sh.wx) / sh.wrx, 2) + Math.pow((s.wy - sh.wy) / sh.wry, 2);
      if (d < 1) dim = P2.ballT > 0 ? .7 : .25 + d * .3;
    }
    s.shadowDim += (dim - s.shadowDim) * Math.min(dt * 5, 1);
  }

  function spawnShadow(pass,route) {
    if(route==null)route=P2.route;
    var encounter=P2_ENCOUNTERS[pass-1],x=encounter.spawn;
    P2.shadow = { wx:x, wy:p2RouteAt(x,route).y, wrx:pass===1?248:285, wry:pass===1?113:142,
      x:0,y:0,rx:0,ry:0,state:'sweep',pass:pass,route:route,age:0,chaseAge:0,facing:-1,pitch:0 };
    P2.burstDone=false;P2.cueClock=0;
  }
  function updateHerdPopulation(dt,active) {
    P2.shieldTime=Math.max(0,P2.shieldTime-dt);
    if(!active||dt<=0)return;
    P2.dust.forEach(function(dust){
      if(dust.taken||dust.route!==P2.route||!spirits.length)return;
      var reached=Math.hypot(P2.leader.x-dust.x,P2.leader.y-dust.y)<(dust.risk?51:32)||
        (!dust.risk&&spirits.some(function(s){return Math.hypot(s.wx-dust.x,s.wy-dust.y)<26;}));
      if(!reached)return;
      dust.taken=true;P2.dustBonus++;
      P2.shieldTime=2;
      P2.dustFx.push({x:dust.x,y:dust.y,age:0,life:.6});
    });
    var sh=P2.shadow;
    if(!sh||P2.shieldTime>0)return;
    var bay=p2Shelter(sh.pass,sh.route);
    spirits=spirits.filter(function(s){
      if(p2InsideShelter(s.wx,s.wy,bay))return true;
      // 只有实体腹部接触造成死亡，外围柔暗影不作为致死范围。
      var hit=Math.pow((s.wx-sh.wx)/(sh.wrx*.55),2)+Math.pow((s.wy-sh.wy)/(sh.wry*.5),2)<1;
      if(hit){P2.lost++;P2.dustFx.push({x:s.wx,y:s.wy,age:0,life:.6});}
      return !hit;
    });
  }
  function projectP2Encounter() {
    var u = p2Unit();
    if (P2.shadow) {
      var sh = P2.shadow, p = p2Screen(sh.wx, sh.wy);
      sh.x = p.x; sh.y = p.y; sh.rx = sh.wrx * u; sh.ry = sh.wry * u;
    }
    if (P2.lure) { var p = p2Screen(P2.lure.wx, P2.lure.wy); P2.lure.x = p.x; P2.lure.y = p.y; }
  }
  function retireP2Shadow(sh,direction) {
    sh.state='retreat';sh.exitDir=direction;
    P2.icon=null;P2.pinchHold=0;P2.prevPinch=false;P2.cueClock=0;
  }

  function advanceP2Retreat(sh,dt) {
    sh.age+=dt;
    sh.wx+=sh.exitDir*580*dt;
    var targetY=p2RouteAt(sh.wx,sh.route).y+Math.sin(sh.age*1.9)*19;
    sh.wy+=(targetY-sh.wy)*Math.min(dt*3,1);
    sh.facing+=(sh.exitDir-sh.facing)*(1-Math.exp(-dt*6));
    sh.pitch*=Math.exp(-dt*3);
    var screenX=p2Screen(sh.wx,sh.wy).x,reach=sh.wrx*p2Unit()*1.75+32;
    if(sh.exitDir<0?screenX+reach<0:screenX-reach>W){
      P2.shadow=null;P2.lure=null;P2.shadowCount++;P2.cueClock=0;
    }
    projectP2Encounter();
  }

  function moveP2Lure(dt) {
    var lure=P2.lure;if(!lure)return;
    var dx=435*dt,body={x:lure.wx,y:lure.wy};
    lure.age+=dt;lure.life-=dt;
    var target=p2RouteAt(lure.wx+dx),ty=target.y-P2_ENCOUNTERS[1].sides[P2.route]*55;
    p2Move(body,dx,clamp(ty-lure.wy,-420*dt,420*dt),4);
    lure.wx=body.x;lure.wy=body.y;
    if(lure.life<=0)P2.lure=null;
  }

  function updateShadow(dt) {
    var sh=P2.shadow;
    if(sh&&sh.state==='retreat'){moveP2Lure(dt);advanceP2Retreat(sh,dt);return;}
    if(P2.beat===2&&!sh&&!P2.shadowWarning&&P2.shadowCount<P2_ENCOUNTERS.length&&P2.leader.x>=P2_ENCOUNTERS[P2.shadowCount].trigger){
      P2.shadowWarning={age:0,pass:P2.shadowCount+1,route:P2.route};P2.cueClock=0;P2.pinchHold=0;P2.prevPinch=false;
    }
    if(P2.shadowWarning){
      P2.shadowWarning.age+=dt;
      var pass=P2.shadowWarning.pass;
      if(P2.shadowWarning.age>=P2_ENCOUNTERS[pass-1].warning){
        spawnShadow(pass,P2.shadowWarning.route);P2.shadowWarning=null;sh=P2.shadow;
      }
    }
    if(!sh&&!P2.shadowWarning){projectP2Encounter();return;}
    var current=sh||P2.shadowWarning;
    var pinching=P2.contracting&&current.route===P2.route,second=current.pass===2;
    if(pinching)P2.pinchHold+=dt;
    else{
      if(hand.present&&P2.prevPinch&&P2.pinchHold>=.9&&second&&current.route===P2.route&&!P2.lureUsed){
        var lead=P2.leader;
        P2.lure={wx:lead.x,wy:lead.y,x:0,y:0,life:5,age:0};
        P2.lureUsed=true;P2.cueClock=0;
      }
      if(sh&&sh.pass===1&&hand.present&&P2.prevPinch&&!P2.burstDone){
        P2.burstDone = true;
        spirits.forEach(function (s) {
          var a = Math.atan2(s.wy - P2.leader.y, s.wx - P2.leader.x);
          s.wvx += Math.cos(a) * 110; s.wvy += Math.sin(a) * 110; s.fleeT = .35; s.flash = .6;
        });
      }
      P2.pinchHold = 0;
    }
    P2.prevPinch=pinching;P2.icon='disperse';
    moveP2Lure(dt);
    if(sh){
      var encounter=P2_ENCOUNTERS[sh.pass-1];
      var oldX=sh.wx,oldY=sh.wy;
      sh.age+=dt;
      if(sh.pass===2&&P2.lure&&P2.lure.age>.22)sh.state='chase';
      if(sh.state==='chase'){
        sh.chaseAge+=dt;
        if(P2.lure){
          sh.wx+=clamp(P2.lure.wx-sh.wx,-490*dt,555*dt);
          sh.wy+=(P2.lure.wy-sh.wy)*Math.min(1,dt*3);
        }
        if(sh.chaseAge>=1.95)retireP2Shadow(sh,1);
      }else{
        var progress=sh.age/encounter.duration;
        sh.wx=sh.pass===1?lerp(encounter.spawn,encounter.exit,clamp(progress,0,1)):
          progress<.48?lerp(encounter.spawn,encounter.turn,clamp(progress/.48,0,1)):
          lerp(encounter.turn,encounter.exit,clamp((progress-.48)/.52,0,1));
        sh.wy=p2RouteAt(sh.wx,sh.route).y+Math.sin(sh.age*1.6)*(sh.pass===1?13:31);
        if(progress>=1)retireP2Shadow(sh,sh.pass===1?-1:1);
      }
      var dx=sh.wx-oldX,dy=sh.wy-oldY;
      if(Math.abs(dx)>.05)sh.facing+=(Math.sign(dx)-sh.facing)*(1-Math.exp(-dt*6));
      var pitch=clamp(dy/Math.max(10,Math.abs(dx)),-.55,.55);
      sh.pitch+=(pitch-sh.pitch)*(1-Math.exp(-dt*4));
    }
    projectP2Encounter();
  }

  function p2PlayerCue(active) {
    if(!active)return '请将手掌放回画面，旅程会在原处继续';
    if(!P2.routeLocked)return '上方宽缝易避险，下方窄缝光尘多；选好后向右游';
    if(!spirits.length)return '火种还亮着，继续穿过水道，去海盆孕育新的微光';
    var encounter=P2.shadow||P2.shadowWarning;
    if(encounter&&encounter.route===P2.route&&encounter.state!=='retreat'){
      if(P2.shadow&&P2.shadow.state==='chase')return '黑影被诱饵引开了，带光群穿过金色光尘';
      var bay=p2Shelter(encounter.pass,encounter.route),inside=p2InsideShelter(P2.leader.x,P2.leader.y,bay);
      if(encounter.pass===2&&P2.contracting&&!P2.lureUsed)
        return P2.pinchHold>=.9?'现在张手，放出诱饵引开黑影':'继续握拳，给诱饵蓄光';
      if(inside)return encounter.pass===1?'已进入避影湾，握拳收拢掉队的光灵':
        '可以在湾内等黑影离开，也可以握拳蓄力，张手放诱饵';
      var direction=P2_ENCOUNTERS[encounter.pass-1].sides[P2.route]<0?'上':'下';
      return encounter.pass===1?'黑影从右侧接近，握拳聚拢，向'+direction+'游进岩壁的凹湾':
        '可以向'+direction+'游进岩壁凹湾等待，或放诱饵去取金色光尘';
    }
    if(P2.blocked)return '岩壁就在身旁，轻移掌心回到水中';
    return P2.shadowCount===1&&P2.leader.x<2680?'黑影游走了，沿弯道向前。第二道巡游线有一簇金色光尘':
      '移动掌心带领光群，握拳聚拢；金色光尘可短暂保护光群';
  }

  function updatePhase2(dt, nowS) {
    P2.beatClock += dt; P2.cueClock += dt; P2.assetWait += dt;
    if (P2Art.ready) { morphT = Math.min(1, morphT + dt / 4.5); P2Art.fade = Math.min(1, P2Art.fade + dt / 2); }
    var oldCX = P2.camera.x, oldCY = P2.camera.y, entryShiftX=0, entryShiftY=0;
    P2.frameShift.x = 0; P2.frameShift.y = 0;
    if (!P2Art.ready) {
      if (herdCue) herdCue.textContent = P2Art.failed ? "海沟素材未能加载，请刷新后重试" : "水彩海沟正在浮现…";
      return;
    }
    if (!P2.dustReady) p2SeedDust();
    if (P2.beat === 0 && morphT >= 1) setHerdBeat(1);
    var active = hand.present || P2.preview, beforeX = P2.leader.x, beforeY = P2.leader.y;
    if(P2.beat===4)P2.exitAge+=dt;
    P2.scrollVX = 0; P2.leaderVY = 0; P2.blocked = false;
    P2.contracting=p2CompactGesture();
    P2.ballT = P2.contracting ? .28 : Math.max(0, P2.ballT - dt);
    if (active && P2.beat <= 2) {
      if (!P2.routeLocked) {
        var palmY=hand.cursor.y/H;
        // 中线留出缓冲，避免手部识别的小幅抖动让两条航道反复切换。
        var choice=P2.preview?P2.route:(P2.route===1?(palmY<.49?0:1):(palmY>.59?1:0));
        P2.route = choice;
        if (choice !== P2.routeChoice) {
          P2.routeChoice = choice; P2.cueClock = 0;
          if (herdTitle) herdTitle.textContent = choice ? "窄缝 · 采尘深径" : "宽缝 · 回澜长廊";
        }
      }
      if(!P2.routeLocked){
        // 入场及候选区沿用掌心的位置跟随；只在真正靠近所选水道入口后接管镜头。
        var entry=p2RouteAt(0),follow=1-Math.exp(-dt*4.5);
        var entryY=H*(P2.route ? .66 : .36);
        var previousX=P2.camera.x,previousY=P2.camera.y;
        P2.camera.x+=((W/2-W*.78)/p2Unit()-P2.camera.x)*(1-Math.exp(-dt*1.25));
        P2.camera.y+=(entry.y-(entryY-H*.47)/p2Unit()-P2.camera.y)*(1-Math.exp(-dt*1.25));
        entryShiftX=P2.camera.x-previousX;entryShiftY=P2.camera.y-previousY;
        // 镜头选道时平移自由水域的世界坐标，火种与光群在屏幕上保持连续。
        P2.leader.x+=entryShiftX;P2.leader.y+=entryShiftY;
        spirits.forEach(function(s){s.wx+=entryShiftX;s.wy+=entryShiftY;});
        var tx=P2.preview?-16:P2.camera.x+(clamp(hand.cursor.x,W*.06,W*.94)-W/2)/p2Unit();
        var ty=P2.preview?entry.y:P2.camera.y+(clamp(hand.cursor.y,H*.1,H*.86)-H*.47)/p2Unit();
        tx=Math.min(tx,morphT<1?-160:-16);
        P2.leader.x+=(tx-P2.leader.x)*follow;
        P2.leader.y+=(ty-P2.leader.y)*follow;
        var entryRadius=Math.max(45,(entry.bottom-entry.top)/2-30);
        if(morphT>=1&&P2.leader.x>=-32&&Math.abs(P2.leader.y-entry.y)<entryRadius){
          P2.routeLocked=true;setHerdBeat(2);
        }
      }else{
        var dx,dy;
        if(P2.preview){
          // 开发预览仍自动沿航道行进，正式交互使用掌心的二维位置。
          dx=160*dt;dy=p2RouteAt(P2.leader.x+dx).y-p2RouteAt(P2.leader.x).y;
        }else{
          var targetX=P2.camera.x+(clamp(hand.cursor.x,W*.06,W*.94)-W/2)/p2Unit();
          var targetY=P2.camera.y+(clamp(hand.cursor.y,H*.08,H*.9)-H*.47)/p2Unit();
          var vx=clamp((targetX-P2.leader.x)*6,-340,380);
          var vy=clamp((targetY-P2.leader.y)*7.5,-500,500);
          var speed=Math.hypot(vx,vy),limit=P2.contracting?390:520;
          if(speed>limit){vx*=limit/speed;vy*=limit/speed;}
          dx=vx*dt;dy=vy*dt;
        }
        // 碰撞继续依据同一张岩壁透明度遮罩，不能隔着岩壁追赶掌心。
        P2.blocked = p2Move(P2.leader, dx, dy, 16);
        if (P2.leader.x < -220 && P2.routeLocked) { P2.routeLocked = false; setHerdBeat(1); }
      }
      P2.travel = Math.max(P2.travel, P2.leader.x); P2.distance = P2.travel;
      P2.progress = clamp(P2.travel / 4800, 0, 1); P2.passedGaps = P2.progress >= 1 ? 2 : P2.progress >= .5 ? 1 : 0;
      if (P2.leader.x > 5030) {
        // 掠影是通道中的事件，出口直接收束，不再切换到独立掠食者关卡。
        if(P2.shadow&&P2.shadow.state!=='retreat')retireP2Shadow(P2.shadow,1);
        P2.lure=null;P2.icon=null;setHerdBeat(4);P2.completion=1;
        spirits.forEach(function (s) { s.flash = .7; });
      }
    }
    P2.scrollVX = dt > 0 ? (P2.leader.x-beforeX-entryShiftX)/dt : 0;
    P2.leaderVY = dt > 0 ? (P2.leader.y-beforeY-entryShiftY)/dt : 0;
    var k=1-Math.exp(-dt/.5);
    if(active&&P2.routeLocked&&P2.beat===2){
      // 中间区域让火种自由移动，越过活动区后镜头再平滑跟进。
      var deltaX=P2.leader.x-P2.camera.x,deadX=W/p2Unit()*.2;
      var deltaY=P2.leader.y-P2.camera.y,deadY=H/p2Unit()*.2;
      if(Math.abs(deltaX)>deadX)P2.camera.x+=clamp((deltaX-Math.sign(deltaX)*deadX)*k,-420*dt,420*dt);
      if(Math.abs(deltaY)>deadY)P2.camera.y+=clamp((deltaY-Math.sign(deltaY)*deadY)*k,-500*dt,500*dt);
    }
    var u = p2Unit();
    P2.frameShift.x = (oldCX-P2.camera.x+entryShiftX)*u;
    P2.frameShift.y = (oldCY-P2.camera.y+entryShiftY)*u;
    if ((active&&P2.beat===2)||(P2.shadow&&P2.shadow.state==='retreat'))updateShadow(dt);
    else if (!active) { P2.prevPinch = false; P2.pinchHold = 0; }
    projectP2Encounter();
    spirits.forEach(function (s) { updateHerdSpirit(s, dt, nowS); });
    if(P2.beat<=2)updateHerdPopulation(dt,active);
    P2.dustFx.forEach(function (fx) { fx.age += dt; });
    P2.dustFx = P2.dustFx.filter(function (fx) { return fx.age < fx.life; });
    if (herdProgress) herdProgress.textContent = (P2.route ? "窄缝 " : "宽缝 ") + Math.round(P2.progress * 100) + "% · 光灵 " + spirits.length+(P2.beat<=2&&P2.shieldTime>0?' · 光尘护佑中':'');
    if(P2.beat>=1&&P2.beat<=2&&herdCue)herdCue.textContent=p2PlayerCue(active);
    if(P2.progress>.55 && !P3Art.error && !bloomRuntimeError) initPhase3Art();
    if(P2.beat===4){
      if(P3Art.ready && bloomP5 && !P2.shadow && P2.beatClock>1.2){enterBloom();return;}
      if(!P3Art.error && !bloomRuntimeError)initPhase3Art();
      if(herdCue)herdCue.textContent=P3Art.error||bloomRuntimeError?"海盆尚未浮现，请重试加载旅程素材":"狭缝渐远，前方的海盆正在浮现…";
      document.getElementById("journey-status").hidden=!(P3Art.error||bloomRuntimeError);
    }
    P2.completion = Math.max(0, P2.completion - dt * .25);
    if (herdHud) herdHud.classList.toggle("quiet", active && !P2.shadow && !P2.shadowWarning && !P2.blocked && P2.cueClock > 12);
  }

  function drawReefs(nowS) {
    if (scene !== SCENE.HERD || !P2Art.ready || morphT < .02) return;
    var u = p2Unit(), origin = p2Screen(0, 0);
    ctx.save(); ctx.globalAlpha = .94 * P2Art.fade;
    ctx.translate(p2RockOffset(),0);
    var reef=P2Art.images.reef,reefWidth=P2_WORLD_W*u,reefHeight=P2_WORLD_H*u;
    ctx.drawImage(reef,origin.x,origin.y,reefWidth,reefHeight);
    if(origin.y>0||origin.y+reefHeight<H){
      // 竖屏可能看见地图的上下边缘，在可视边界外接续岩层。
      var above=origin.y>0,strip=Math.round(reef.height*.08);
      var cover=Math.max(above?origin.y:H-origin.y-reefHeight,reefHeight*.08);
      ctx.save();ctx.translate(origin.x,above?origin.y:origin.y+reefHeight);ctx.scale(1,-1);
      ctx.drawImage(reef,0,above?0:reef.height-strip,reef.width,strip,0,above?0:-cover,reefWidth,cover);ctx.restore();
    }
    ctx.globalCompositeOperation = "lighter";
    P2.dust.forEach(function (dust) {
      if (dust.taken) return;
      var p = p2Screen(dust.x, dust.y); if (p.x < -20 || p.x > W + 20 || p.y < -20 || p.y > H + 20) return;
      var tw = .5 + .5 * Math.sin(nowS * 2.4 + dust.phase), r = (dust.risk?3.9+tw:2.5+tw) * u;
      var glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 4);
      glow.addColorStop(0, "rgba(242,213,140,.32)"); glow.addColorStop(1, "rgba(242,213,140,0)");
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(p.x, p.y, r * 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,229,170," + (.55 + .35 * tw) + ")";
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
    });
    P2.dustFx.forEach(function (fx) {
      var p = p2Screen(fx.x, fx.y), t = fx.age / fx.life;
      ctx.strokeStyle = "rgba(255,226,156," + ((1 - t) * .8) + ")"; ctx.lineWidth = 1.4 * u;
      ctx.beginPath(); ctx.arc(p.x, p.y, (5 + t * 23) * u, 0, Math.PI * 2); ctx.stroke();
    });
    if(P2.beat<=2&&P2.shieldTime>0&&P2.leader){
      var shield=p2Screen(P2.leader.x,P2.leader.y);
      ctx.strokeStyle='rgba(255,226,156,'+(.7*Math.min(P2.shieldTime*2,1))+')';
      ctx.lineWidth=1.5*u;
      ctx.beginPath();ctx.arc(shield.x,shield.y,30*u,0,Math.PI*2);ctx.stroke();
    }
    ctx.restore();
  }
  function drawPredatorWarning() {
    if(scene!==SCENE.HERD||!P2.shadowWarning)return;
    var warning=P2.shadowWarning,alpha=.35+.65*Math.pow(Math.sin(warning.age*Math.PI*3),2);
    var x=W-26,y=clamp(ember.y||H*.47,H*.25,H*.72);
    ctx.save();ctx.globalAlpha=alpha;ctx.strokeStyle='#f5cf8c';ctx.fillStyle='rgba(24,34,43,.8)';ctx.lineWidth=1.5;
    ctx.beginPath();ctx.moveTo(x,y-15);ctx.lineTo(x-14,y+12);ctx.lineTo(x+14,y+12);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.fillStyle='#ffe2a6';ctx.font='bold 17px Microsoft YaHei';ctx.textAlign='center';ctx.fillText('!',x,y+7);
    ctx.restore();
  }
  function drawP2InkCloud(x,y,rx,ry,opacity) {
    ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
    var wash=ctx.createRadialGradient(0,0,0,0,0,1);
    wash.addColorStop(0,'rgba(2,7,16,'+opacity+')');
    wash.addColorStop(.38,'rgba(3,9,20,'+(opacity*.82)+')');
    wash.addColorStop(.72,'rgba(6,14,26,'+(opacity*.3)+')');
    wash.addColorStop(1,'rgba(6,14,26,0)');
    ctx.fillStyle=wash;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }

  function drawShadow(nowS) {
    var sh=P2.shadow;if(!sh)return;
    var beat=nowS*5.6+Math.sin(nowS*.83)*.6,side=sh.facing<0?-1:1;
    var fin=Math.sin(beat),bend=Math.sin(beat-1.35)*.14,tail=Math.sin(beat-2.3)*.31;
    var turn=.28+.72*Math.abs(sh.facing);
    ctx.save();ctx.translate(sh.x,sh.y+Math.sin(beat*.5)*sh.ry*.035);
    ctx.rotate(side*(sh.pitch*.37+Math.sin(beat-.8)*.035));ctx.scale(sh.rx*side*turn,sh.ry);

    // 黑雾绕身体和尾部错开摆动，每团墨晕在边缘完整衰减。
    drawP2InkCloud(.04,0,1.45,1.42,.65);
    drawP2InkCloud(-.56+tail*.14,.02+tail*.37,.91,.91,.33);
    drawP2InkCloud(.54,-.12+fin*.09,.70,1.02,.30);

    ctx.save();
    ctx.filter='blur('+Math.max(.8,sh.rx*.033)+'px)';
    ctx.fillStyle='rgba(7,16,28,.54)';ctx.beginPath();ctx.moveTo(.45,-.20);
    ctx.bezierCurveTo(.20,-.47,-.18,-.89-fin*.19,-.51,-.75-fin*.28);
    ctx.bezierCurveTo(-.40,-.47-fin*.16,-.31,-.24,-.29,-.08);ctx.fill();

    var body=ctx.createLinearGradient(0,-.47,0,.48);
    body.addColorStop(0,'rgba(18,35,51,.67)');body.addColorStop(.46,'rgba(6,15,26,.88)');body.addColorStop(1,'rgba(4,11,22,.66)');
    ctx.fillStyle=body;ctx.beginPath();ctx.moveTo(.78,-.04);
    ctx.bezierCurveTo(.63,-.43,.34,-.49,-.02,-.33);
    ctx.bezierCurveTo(-.33,-.28+bend,-.58,-.17+bend,-.76,-.13+tail*.45);
    ctx.bezierCurveTo(-.93,-.31+tail,-1.08,-.39+tail,-1.24,-.44+tail);
    ctx.bezierCurveTo(-1.14,-.08+tail,-1.11,.03+tail,-1.27,.31+tail);
    ctx.bezierCurveTo(-1.08,.24+tail,-.89,.20+tail,-.76,.09+tail*.45);
    ctx.bezierCurveTo(-.43,.07+bend,-.28,.31+bend,.02,.35);
    ctx.bezierCurveTo(.36,.44,.68,.32,.78,-.04);ctx.fill();

    var finInk=ctx.createLinearGradient(0,0,-.56,.73);
    finInk.addColorStop(0,'rgba(8,18,31,.76)');finInk.addColorStop(1,'rgba(8,19,31,.41)');
    ctx.fillStyle=finInk;ctx.beginPath();ctx.moveTo(.42,.15);
    ctx.bezierCurveTo(.14,.31,-.04,.64+fin*.16,-.47,.76+fin*.27);
    ctx.bezierCurveTo(-.37,.51+fin*.12,-.23,.23+bend,-.43,.16+bend);ctx.fill();

    ctx.restore();
    drawP2InkCloud(.03,.29+fin*.12,1.01,.81,.24);
    ctx.restore();
  }

  function drawLure(nowS) {
    var l = P2.lure; if (!l) return;
    var r = Math.min(W, H) * .012 * (.9 + .1 * Math.sin(nowS * 6));
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    var g = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, r * 5);
    g.addColorStop(0, "rgba(242,193,78,.5)"); g.addColorStop(1, "rgba(242,193,78,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(l.x, l.y, r * 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff8e7"; ctx.beginPath(); ctx.arc(l.x, l.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }


  /* ============================================
     阶段三 · 繁衍：采尘蓄光 → 分合共鸣 → 三枚种子绽放。
     p5 实例负责光尘、漩涡流线、脉冲涟漪；既有 Canvas 保留光灵视觉。
     只有主 tick 推进模拟，p5.noLoop 避免双重动画时钟。
     ============================================ */
  var P3 = {}, P3Art = { images: {}, ready: false, loading: false, error: null };
  var bloomMix = 0, bloomBackdrop = null, bloomExitRocks = null;
  var bloomP5 = null, bloomFx = null, bloomRuntime = null, bloomRuntimeError = null;
  var bloomAudio = null, bloomAudioEnabled = true;
  var BLOOM_CHARGE_SECONDS = 27, BLOOM_DUST_LIMIT = 24, BLOOM_DUST_PER_SPIRIT = 3;
  var BLOOM_DUST_INTERVAL = .8;
  var BLOOM_ASSIST_INTERVAL = .62;
  var BLOOM_WAVE_TIMES=[4.8,9,13.6,18,22.5];
  var BLOOM_WAVE_TAIL=2.6;
  var BLOOM_CHARGE_COLOR=[174,246,221];
  var BLOOM_SEED_BASE = 3, BLOOM_SEED_INTERVAL = 1.15, BLOOM_EXIT_SECONDS = 6.5;
  var P3_PALETTE = [[79,195,247], [155,126,222], [242,193,78], [106,224,174]];
  function bloomAddColor(a,b) {
    var sum=a.map(function(v,i){return v+b[i];}), peak=Math.max.apply(Math,sum);
    return sum.map(function(v){return Math.round(v/peak*255);});
  }
  var P3_FILES = { base: 'assets/images/p3_tide_water.webp', far: 'assets/images/p3_tide_far.webp',
    basin: 'assets/images/p3_tide_shelf.webp', front: 'assets/images/p3_tide_frame.webp' };

  function resetPhase3() {
    P3={beat:0,clock:0,beatClock:0,collected:0,dust:[],rings:[],current:null,chargeMarks:[],
      followingDust:[],caughtDust:[],assistPalm:null,assistCooldown:0,seaSnow:[],schools:[],
      leader:{x:900,y:560},camera:{x:900,y:560},frameShift:{x:0,y:0},
      vortex:0,turn:0,path:[],inputLast:null,inputSpeed:0,returnPeak:0,
      split:0,splitReady:false,mergeHold:0,lastSide:0,splitAt:0,separated:false,
      splitAnchor:null,splitHold:0,dualHold:0,splitMode:'single',inputMissingFor:0,
      merging:false,mergeStyle:'gentle',fusion:null,prevSpacing:null,wasCentered:false,
      pulse:0,hatch:null,startCount:0,hatchedCount:0,
      complete:false,completion:0,exitFrame:null,exitFrameReady:false,
      births:[],birthTimer:0,chargeTime:0,eatCooldown:0,bonusHatched:0,
      seeds:[{mature:false,progress:0,pulse:0,age:0},{mature:false,progress:0,pulse:0,age:0},{mature:false,progress:0,pulse:0,age:0}]};
    bloomMix=0;bloomBackdrop=null;bloomExitRocks=null;
    var sound=document.getElementById('bloom-sound');if(sound)sound.hidden=true;
  }

  function prepareBloomAudio(forMicrophone) {
    // 入渊时解锁共用的音频上下文，麦克风在阶段四入场时启动。
    if (!bloomAudioEnabled && !forMicrophone) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!bloomAudio && AC) bloomAudio = new AC();
      if (bloomAudio && bloomAudio.state === 'suspended') bloomAudio.resume().catch(function(){});
    } catch (_) { bloomAudio = null; }
  }
  function bloomSound(kind,index) {
    if(!bloomAudioEnabled||!bloomAudio||bloomAudio.state!=='running')return;
    var time=bloomAudio.currentTime;
    if(kind==='dust'){
      if(time-(P3.lastDustSound||-1)<.1)return;P3.lastDustSound=time;
    }
    var pitches=kind==='dust'?[[523.25,587.33,659.25,783.99,880][index%5]]:
      kind==='pulse'?[index%2===0?392:261.63]:kind==='hatch'?[261.63,329.63,392]:
      kind==='seed'?[392,523.25,659.25]:[261.63,329.63,392];
    pitches.forEach(function(hz,i){
      var osc=bloomAudio.createOscillator(),gain=bloomAudio.createGain();
      var at=time+(kind==='fusion'?0:i*.065),duration=kind==='dust'?.18:kind==='fusion'?.8:.42;
      osc.type='sine';osc.frequency.value=hz;
      gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(kind==='dust'?.012:.018/pitches.length,at+.015);
      gain.gain.exponentialRampToValueAtTime(.0001,at+duration);
      osc.connect(gain);gain.connect(bloomAudio.destination);osc.start(at);osc.stop(at+duration+.03);
      osc.onended=function(){osc.disconnect();gain.disconnect();};
    });
  }

  function loadBloomRuntime() {
    if (bloomRuntime) return bloomRuntime;
    bloomRuntimeError = null;
    bloomRuntime = new Promise(function(resolve,reject){
      var sources = ['https://cdn.jsdelivr.net/npm/p5@1.11.11/lib/p5.min.js',
        'https://unpkg.com/p5@1.11.11/lib/p5.min.js'];
      function start() {
        try {
          new window.p5(function(p){
            p.setup = function(){p.noCanvas();p.noLoop();bloomP5=p;resolve(p);};
          });
        } catch(e){reject(e);}
      }
      function attempt(index) {
        if (window.p5) {start();return;}
        if (index >= sources.length) {reject(new Error('p5.js 未能加载'));return;}
        var script=document.createElement('script'), settled=false;
        var timer=setTimeout(failed,12000);
        function failed(){if(settled)return;settled=true;clearTimeout(timer);script.remove();attempt(index+1);}
        script.src=sources[index];script.async=true;script.onerror=failed;
        script.onload=function(){if(settled)return;settled=true;clearTimeout(timer);if(window.p5)start();else attempt(index+1);};
        document.head.appendChild(script);
      }
      attempt(0);
    }).catch(function(e){bloomRuntime=null;bloomRuntimeError=e;throw e;});
    return bloomRuntime;
  }
  function initPhase3Art() {
    if (P3Art.loading || (P3Art.ready && bloomP5)) return;
    P3Art.loading=true; P3Art.error=null;
    var images = Promise.all(Object.keys(P3_FILES).map(function(key){
      return new Promise(function(resolve,reject){
        var im=new Image();
        im.onload=function(){resolve([key,im]);};
        im.onerror=function(){reject(new Error('无法加载 '+P3_FILES[key]));};
        im.src=P3_FILES[key];
      });
    }));
    Promise.all([images,loadBloomRuntime()]).then(function(results){
      results[0].forEach(function(pair){
        var key=pair[0],image=pair[1];
        if(key==='far')image=prepareP2Silhouette(image,[40,70,106],.66,[32,77,110]);
        else if(key==='basin')image=prepareP2Silhouette(image,[27,73,94],.79,[26,73,103]);
        else if(key==='front')image=prepareP2Silhouette(image,[9,27,47],.83);
        P3Art.images[key]=image;
      });
      P3Art.ready=true;P3Art.loading=false;P3Art.error=null;
      document.getElementById('journey-status').hidden=true;
    }).catch(function(error){
      P3Art.ready=false;P3Art.loading=false;P3Art.error=error;
      console.warn('繁衍资源加载失败',error);
    });
  }
  function bloomScreen(x,y) {
    return {x:W/2+(x-P3.camera.x)*p2Unit(),y:H*.47+(y-P3.camera.y)*p2Unit()};
  }
  function projectBloomSpirit(s) {
    var pos=bloomScreen(s.wx,s.wy);s.x=pos.x;s.y=pos.y;
    s.vx=s.wvx*p2Unit();s.vy=s.wvy*p2Unit();
  }
  function bloomBounds() {
    return {x:Math.min(670,W/p2Unit()*.42),y:Math.min(390,H/p2Unit()*.34)};
  }
  function seedBloomDust(topOnly,edible) {
    var b=bloomBounds();
    var x=900+rand(-b.x*.9,b.x*.9),y=topOnly?560-b.y-20:560+rand(-b.y*.85,b.y*.8);
    return {x:x,y:y,vx:rand(-5,5),vy:rand(8,17),phase:rand(0,Math.PI*2),size:edible?rand(1.4,2.3):rand(.7,1.2),edible:edible,value:1,wave:null,flow:null,opacity:1};
  }
  function seedBloomScenery() {
    for(var i=0;i<128;i++){
      P3.seaSnow.push({x:rand(0,1),y:rand(0,1),speed:rand(.011,.027),
        size:rand(.55,1.65),opacity:rand(.16,.49),phase:rand(0,Math.PI*2)});
    }
    P3.schools=[{height:.26,phase:-.95,period:33,depth:.58},{height:.68,phase:.8,period:42,depth:.84}];
    P3.schools.forEach(function(school,i){
      school.fish=[];
      for(var j=0;j<(i?17:22);j++){
        var angle=rand(0,Math.PI*2),spread=Math.sqrt(rand(0,1));
        school.fish.push({x:Math.cos(angle)*spread*130,y:Math.sin(angle)*spread*40,
          length:rand(7,15),phase:rand(0,Math.PI*2),depth:rand(.64,1.12)});
      }
    });
  }

  function enterBloom() {
    if (scene===SCENE.BLOOM || !P3Art.ready || !bloomP5) return;
    var u=p2Unit(), ep=emberPos();
    // 水体交融与岩壁滑出分层，岩壁继续沿阶段二的退场进度向左移动。
    var old=document.createElement('canvas');old.width=canvas.width;old.height=canvas.height;
    var previousContext=ctx;ctx=old.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.fillStyle='#06121f';ctx.fillRect(0,0,W,H);drawFarReefs();
    var rocks=document.createElement('canvas');rocks.width=canvas.width;rocks.height=canvas.height;
    ctx=rocks.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);
    drawReefs(performance.now()/1000);ctx=previousContext;
    resetPhase3();bloomBackdrop=old;
    if(P2.exitAge<3.6)bloomExitRocks={image:rocks,age:P2.exitAge,
      from:easeInOutCubic(clamp(P2.exitAge/3.6,0,1)),slide:P2.exitSlide};
    P3.leader={x:900+(ep.x-W/2)/u,y:560+(ep.y-H*.47)/u};
    P3.startCount=spirits.length;morphT=1;
    spirits.forEach(function(s,i){
      s.wx=900+(s.x-W/2)/u;s.wy=560+(s.y-H*.47)/u;
      s.wvx=s.vx/u;s.wvy=s.vy/u;s.group=i%2;s.bloomColor=COLOR_P2.spirit.slice();
      s.colorIndex=i%4;s.sizeGoal=rand(.7,1.3);s.shadowDim=1;s.straggleT=0;
    });
    var bounds=bloomBounds();
    for(var i=0;i<86;i++){
      var dust=seedBloomDust(false,i<28);
      if(i<5){
        var orbit=i*2.39996,radius=66+i*15;
        dust.x=clamp(P3.leader.x+Math.cos(orbit)*radius,900-bounds.x*.88,900+bounds.x*.88);
        dust.y=clamp(P3.leader.y+Math.sin(orbit)*radius,560-bounds.y*.78,560+bounds.y*.75);
      }
      P3.dust.push(dust);
    }
    seedBloomScenery();
    P2.scrollVX=0;P2.frameShift={x:0,y:0};P2.shadow=null;P2.lure=null;
    scene=SCENE.BLOOM;sceneClock=0;
    hand.secondary=null;
    if(hand.recognizer && !hand.debugLock){
      // 摄像头视频源不变，阶段三与阶段四共用双手识别及单手替代。
      Promise.resolve(hand.recognizer.setOptions({numHands:2})).catch(function(){/* 单手替代始终可用 */});
    }
    setBloomBeat(1);
    document.getElementById('bloom-sound').hidden=false;
    document.getElementById('bloom-sound').textContent=bloomAudioEnabled?'旅程声音：开':'旅程声音：关';
    document.getElementById('journey-status').hidden=true;
    if(P2.previewAscension){P3.complete=true;setBloomBeat(4);initPhase4Art();}
  }
  function setBloomBeat(beat) {
    P3.beat=beat;P3.beatClock=0;P3.path=[];P3.vortex=0;
    herdHud.hidden=false;herdHud.dataset.phase='3';herdHud.dataset.beat=String(beat);
    herdHud.classList.remove('quiet');
    document.querySelector('.herd-chapter').textContent='03 / BLOOM';
    herdTitle.textContent=['','采尘蓄光','分合共鸣','种子绽放','繁光初成'][beat];
    if(beat===2){
      P3.lastSide=0;P3.splitHold=0;P3.dualHold=0;P3.splitAnchor=null;
      P3.splitMode='single';P3.returnPeak=0;P3.inputLast=null;P3.inputSpeed=0;
      P3.prevSpacing=null;P3.wasCentered=false;
    }
    if(beat===3){
      P3.hatch={steps:0,stable:0,elapsed:0,nextSeed:0};
    }
  }
  function bloomBirth(seedIndex,extra) {
    var seedPos=bloomSeedPosition(seedIndex),position=bloomScreen(seedPos.x,seedPos.y);
    var s=makeSpirit(position.x,position.y,{size:rand(.7,1.3),bright:rand(.8,1.2)});
    s.wx=seedPos.x+rand(-16,16);s.wy=seedPos.y+rand(-16,16);
    s.birthX=s.wx;s.birthY=s.wy;s.wvx=rand(-35,35);s.wvy=rand(-35,35);
    s.group=spirits.length%2;s.colorIndex=spirits.length%4;s.sizeGoal=s.size;
    s.bloomColor=P3.mixedColor.slice();s.bloomBornAt=P3.clock;
    projectBloomSpirit(s);spirits.push(s);P3.hatchedCount++;
    if(extra){s.flash=.48;P3.bonusHatched++;bloomRing(seedPos.x,seedPos.y,BLOOM_CHARGE_COLOR,'seed');}
  }
  function updateBloomBirths(dt) {
    if(!P3.births.length){P3.birthTimer=0;return;}
    P3.birthTimer-=dt;
    while(P3.birthTimer<=0 && P3.births.length){
      var job=P3.births[0];
      var extra=job.remaining<=job.bonus;
      if(extra&&job.marks.length)job.marks.shift().spent=true;
      bloomBirth(job.seedIndex,extra);
      job.remaining--;P3.birthTimer+=.16;
      if(job.remaining<=0)P3.births.shift();
    }
  }
  function bloomRing(x,y,color,style) {
    P3.rings.push({x:x,y:y,age:0,color:color||[191,217,232],style:style||'soft'});
  }
  function bloomSeedPosition(index) {
    var a=-Math.PI/2+index*Math.PI*2/3;
    return {x:P3.leader.x+Math.cos(a)*120,y:P3.leader.y+Math.sin(a)*95};
  }
  function bloomLightCenter(index) {
    var side=index?1:-1, distance=Math.min(260,bloomBounds().x*.6);
    return {x:900+side*P3.split*distance,y:560+side*P3.split*25};
  }
  function bloomCentroids() {
    if(P3.startCount<2)return [bloomLightCenter(0),bloomLightCenter(1)];
    var c=[{x:0,y:0,n:0,vx:0,vy:0},{x:0,y:0,n:0,vx:0,vy:0}];
    spirits.forEach(function(s){var t=c[s.group];t.x+=s.wx;t.y+=s.wy;t.vx+=s.wvx;t.vy+=s.wvy;t.n++;});
    c.forEach(function(t){if(t.n){t.x/=t.n;t.y/=t.n;t.vx/=t.n;t.vy/=t.n;}});return c;
  }
  function bloomSecondaryPalm() {
    var palm=hand.secondary;
    return hand.present&&palm&&performance.now()/1000-palm.at<.3?palm:null;
  }
  function updateBloomInput(dt) {
    if(P3.beat===4 || P3.merging || dt<=0)return;
    // 分群以进入这一拍后的掌心位置为起点，避免宽屏需要大幅横扫。
    if(P3.beat===2&&!P3.splitAnchor)P3.splitAnchor={x:hand.cursor.x/W,y:hand.cursor.y/H};
    var b=bloomBounds(),wx=P3.camera.x+(hand.cursor.x-W/2)/p2Unit();
    var wy=P3.camera.y+(hand.cursor.y-H*.47)/p2Unit();
    wx=clamp(wx,900-b.x,900+b.x);wy=clamp(wy,560-b.y,560+b.y*.8);
    var follow=1-Math.exp(-dt*4);
    P3.leader.x+=(wx-P3.leader.x)*follow;
    P3.leader.y+=(wy-P3.leader.y)*follow;
    if(P3.beat===3 || P3.fusion)return;
    var previous=P3.inputLast;
    if(previous){
      var speed=clamp(Math.hypot(wx-previous.x,wy-previous.y)/dt,0,1000);
      P3.inputSpeed+=(speed-P3.inputSpeed)*(1-Math.exp(-dt*8));
      P3.returnPeak*=Math.exp(-dt*1.2);
      var home=P3.beat===2&&P3.splitAnchor?P3.splitAnchor.x:.5;
      if(Math.abs(hand.cursor.x/W-home)<Math.abs(previous.sx-home)-.001)
        P3.returnPeak=Math.max(P3.returnPeak,P3.inputSpeed);
    }
    P3.inputLast={x:wx,y:wy,sx:hand.cursor.x/W};
    var path=P3.path,prev=path[path.length-1];
    if(!prev || Math.hypot(wx-prev.x,wy-prev.y)>8){
      path.push({x:wx,y:wy,t:P3.clock});
      while(path.length>40 || (path.length && P3.clock-path[0].t>2.4))path.shift();
      var turn=0,length=0;
      for(var i=2;i<path.length;i++){
        var a=path[i-2],c=path[i-1],d=path[i];
        turn+=normAngle(Math.atan2(d.y-c.y,d.x-c.x)-Math.atan2(c.y-a.y,c.x-a.x));
        length+=Math.hypot(d.x-c.x,d.y-c.y);
      }
      if(Math.abs(turn)>2.1 && length>100){
        P3.vortex=Math.min(1,P3.vortex+dt*5+.1);P3.turn=Math.sign(turn);
      }
    }
    if(P3.beat!==2)return;
    var shortSide=Math.min(W,H),offset=hand.cursor.x-P3.splitAnchor.x*W;
    var side=Math.abs(offset)>shortSide*.13?Math.sign(offset):0;
    var second=bloomSecondaryPalm();
    var spacing=second?Math.abs(second.x-hand.cursor.x)/W:0;
    if(second && P3.prevSpacing!=null && spacing<P3.prevSpacing){
      P3.returnPeak=Math.max(P3.returnPeak,clamp((P3.prevSpacing-spacing)*W/p2Unit()/dt*.5,0,900));
    }
    P3.prevSpacing=second?spacing:null;
    P3.dualHold=second&&spacing>.30?P3.dualHold+dt:0;
    var twoApart=P3.dualHold>.18;
    if(side){
      P3.splitHold=side===P3.lastSide?P3.splitHold+dt:dt;
      P3.lastSide=side;
    }else{P3.splitHold=0;P3.lastSide=0;}
    // 任意一侧的小幅位移并停留片刻即可锁定分群，无须限时横跨左右两端。
    if(twoApart || P3.splitHold>.16){
      if(!P3.splitReady){P3.splitAt=P3.clock;P3.separated=false;P3.returnPeak=0;P3.arrivalStyle=null;}
      P3.splitReady=true;
      if(twoApart)P3.splitMode='dual';
    }
    var together=second?spacing<.2:P3.splitMode==='dual'?
      Math.abs(hand.cursor.x/W-.5)<.13:Math.abs(offset)<shortSide*.075;
    if(P3.splitReady){
      P3.split+=(1-P3.split)*(1-Math.exp(-dt*2.8));
      if(together && !P3.wasCentered)P3.arrivalStyle=P3.returnPeak>320?'surge':'gentle';
      if(together && P3.separated && P3.clock-P3.splitAt>.9)P3.mergeHold+=dt;else P3.mergeHold=0;
      if(P3.mergeHold>.35){
        P3.mergeStyle=P3.arrivalStyle||'gentle';P3.splitReady=false;P3.lastSide=0;P3.mergeHold=0;
        P3.merging=true;P3.mergeStarted=P3.clock;
      }
    }else{
      // 完成手势前也给出轻微游开反馈，方便判断掌心移动已被识别。
      var preview=clamp((Math.abs(offset)/shortSide-.035)/.095,0,1)*.24;
      P3.split+=(preview-P3.split)*(1-Math.exp(-dt*5));
    }
    P3.wasCentered=together;
  }
  function updateBloomSpirit(s,dt) {
    var b=bloomBounds(),pinched=hand.present&&hand.pinch.active;
    var radius=pinched?30:(P3.beat===4?100:125),gx=P3.leader.x,gy=P3.leader.y;
    var angle=s.orbitA+P3.clock*((s.group?.21:.28)+P3.vortex*.65)*(P3.turn||1);
    if(P3.beat===2){
      radius=P3.merging?30+(P3.split*65):pinched?30:95;
      var center=bloomLightCenter(s.group);gx=center.x;gy=center.y;
      angle=s.orbitA+P3.clock*.43*(s.group?1:-1);
      var second=P3.splitReady&&bloomSecondaryPalm();
      if(second){
        var palms=[hand.cursor,second].sort(function(a,b){return a.x-b.x;});
        var palm=palms[s.group];
        gx=clamp(P3.camera.x+(palm.x-W/2)/p2Unit(),900-b.x*.8,900+b.x*.8);
        gy=clamp(P3.camera.y+(palm.y-H*.47)/p2Unit(),560-b.y*.7,560+b.y*.65);
      }
    }
    if(P3.beat===3)radius=pinched?30:140*(1+P3.pulse*.18);
    if(P3.beat===4){gx=900;gy=560+b.y*.62;}
    var age=P3.clock-(s.bloomBornAt==null?-100:s.bloomBornAt);
    if(age<1.5){gx=lerp(s.birthX,gx,clamp(age/1.5,0,1));gy=lerp(s.birthY,gy,clamp(age/1.5,0,1));radius*=clamp(age/1.5,.25,1);}
    var tx=gx+Math.cos(angle+s.wanderPh)*radius*s.orbitR;
    var ty=gy+Math.sin(angle*1.15+s.wanderPh)*radius*.7;
    var ax=(tx-s.wx)*1.5,ay=(ty-s.wy)*1.5;
    for(var i=0;i<spirits.length;i++){
      var other=spirits[i];if(other===s)continue;
      var dx=s.wx-other.wx,dy=s.wy-other.wy,d2=dx*dx+dy*dy;
      if(d2>1&&d2<34*34){ax+=dx/d2*260;ay+=dy/d2*260;}
    }
    if(P3.beat===1 && P3.vortex>.08){
      var rx=s.wx-P3.leader.x,ry=s.wy-P3.leader.y;
      ax+=(-ry*.9*(P3.turn||1)-rx*.25)*P3.vortex;
      ay+=(rx*.9*(P3.turn||1)-ry*.25)*P3.vortex;
    }
    s.wvx=(s.wvx+ax*dt)*Math.exp(-dt*1.3);s.wvy=(s.wvy+ay*dt)*Math.exp(-dt*1.3);
    var speed=Math.hypot(s.wvx,s.wvy),limit=P3.beat===2&&P3.merging&&P3.mergeStyle==='surge'?330:240;
    if(speed>limit){s.wvx*=limit/speed;s.wvy*=limit/speed;}
    s.wx=clamp(s.wx+s.wvx*dt,900-b.x,900+b.x);s.wy=clamp(s.wy+s.wvy*dt,560-b.y,560+b.y);
    s.bornT+=dt;s.flash=Math.max(0,s.flash-dt*1.3);s.shadowDim=1;
    s.size+=(s.sizeGoal-s.size)*Math.min(1,dt*.35);
    var breathTarget=(s.group?.95:1.5)+Math.sin(s.wanderPh)*.12;
    s.breatheSpd+=(breathTarget-s.breatheSpd)*Math.min(1,dt*.5);
    var groupColor=s.group?P3_PALETTE[2]:P3_PALETTE[0],color=groupColor;
    s.bloomColor=mixRgb(s.bloomColor,color,Math.min(1,dt*1.5));
    s.bright+=( (s.group?.92:1.03)-s.bright)*Math.min(1,dt*.08);
    projectBloomSpirit(s);
  }

  function seedBloomFoam(collectible) {
    return {delay:collectible?rand(.15,1.4):rand(0,3.5),life:rand(7.7,10.4),
      cross:rand(-.78,.78),scatter:rand(-1,1),turn:rand(0,Math.PI*2),
      roll:rand(.73,1.29),drift:rand(-.14,.14),
      size:rand(.72,2.1),opacity:rand(.16,.61)};
  }
  function spawnBloomWave(current,index) {
    var wave={start:BLOOM_WAVE_TIMES[index],side:current.side,
      lift:[.02,-.23,.21,-.12,.15][index],lean:rand(-.4,.34),
      curl:rand(.8,1.22),phase:rand(0,Math.PI*2),foam:[]};
    for(var i=0;i<340;i++){
      var foam=seedBloomFoam(false);
      if(i<110){
        foam.cross*=.34;foam.delay=rand(.44,2.68);foam.life=rand(8.2,9.75);
      }else if(i<230){foam.cross*=.63;}
      wave.foam.push(foam);
    }
    for(var j=0;j<6;j++){
      var dust=seedBloomDust(false,true);
      dust.value=2;dust.size=2.65;dust.wave=wave;dust.flow=seedBloomFoam(true);
      dust.flow.delay=j*.21+rand(.12,.46);dust.opacity=0;
      P3.dust.push(dust);
    }
    current.waves.push(wave);
  }
  function bloomWavePoint(wave,particle,age,bounds,point) {
    var t=clamp(age/particle.life,0,1);
    var roll=particle.turn+t*6.7*particle.roll;
    var swell=Math.sin(Math.PI*t);
    var breaking=easeInOutCubic(clamp((t-.43)/.49,0,1));
    var elapsed=age+particle.delay;
    var rise=Math.sin(Math.PI*clamp((elapsed-.85)/9.5,0,1));
    var shoulder=(particle.delay-1.27)*1.03+(particle.life-9)*.26;
    var crest=rise*Math.exp(-shoulder*shoulder)*wave.curl;
    var curl=(1-breaking*.57)*swell*wave.curl;
    // 浪头聚拢抬高，经过水盆后回卷，细沫沿原来的速度向周围散开。
    var x=lerp(-1.23,1.24,t)+(Math.cos(roll)*.13+particle.drift)*curl+particle.scatter*breaking*.17+
      crest*(.12+.09*Math.sin(roll));
    var y=wave.lift+wave.lean*(t-.5)-swell*.18-crest*.67+Math.sin(t*6.6+wave.phase)*.10+
      particle.cross*(.15+swell*.30+breaking*.38)+Math.sin(roll)*curl*.17+particle.scatter*breaking*.30;
    point.x=900+wave.side*x*bounds.x;
    point.y=560+y*bounds.y;
  }
  function updateBloomCurrent(dt) {
    if(!P3.current&&P3.chargeTime>=BLOOM_WAVE_TIMES[0]){
      P3.current={side:P3.leader.x<900?1:-1,next:0,time:0,tail:0,waves:[]};
    }
    if(!P3.current)return;
    var current=P3.current;
    if(P3.beat!==1)current.tail=Math.min(BLOOM_WAVE_TAIL,current.tail+dt);
    current.time=P3.chargeTime+current.tail;
    while(current.next<BLOOM_WAVE_TIMES.length&&current.time>=BLOOM_WAVE_TIMES[current.next]){
      spawnBloomWave(current,current.next++);
    }
    while(current.waves.length&&current.time-current.waves[0].start>14)current.waves.shift();
  }
  function collectBloomDust(d) {
    var before=Math.floor(P3.collected/BLOOM_DUST_PER_SPIRIT);
    P3.collected=Math.min(BLOOM_DUST_LIMIT,P3.collected+d.value);
    var stored=Math.floor(P3.collected/BLOOM_DUST_PER_SPIRIT)>before;
    var turn=rand(0,Math.PI*2),kick=rand(32,73);
    var mote={x:d.x,y:d.y,vx:Math.cos(turn)*kick,vy:Math.sin(turn)*kick,
      phase:turn,speed:rand(.47,1.62),radius:rand(64,142),age:0,life:rand(2.2,3.9),
      bright:d.value===2,stored:stored,seedIndex:null,spent:false,wake:[],wakeAge:0};
    P3.followingDust.push(mote);
    if(stored)P3.chargeMarks.push(mote);
    P3.pulse=.75;
    bloomSound('dust',P3.collected);
  }
  function trackBloomDustWake(mote,dt) {
    mote.wakeAge+=dt;
    if(mote.wakeAge<.067)return;
    mote.wake.unshift({x:mote.x,y:mote.y});
    if(mote.wake.length>3)mote.wake.pop();
    mote.wakeAge=0;
  }
  function catchBloomDust(d,palm) {
    var dx=P3.leader.x-palm.x,dy=P3.leader.y-palm.y,distance=Math.hypot(dx,dy);
    var bend=Math.min(95,distance*.27)*Math.sign(Math.sin(d.phase));
    P3.caughtDust.push({x:d.x,y:d.y,fromX:d.x,fromY:d.y,palmX:palm.x,palmY:palm.y,
      bendX:-dy/Math.max(1,distance)*bend,bendY:dx/Math.max(1,distance)*bend,
      age:0,duration:clamp(distance/650,.38,.94),value:d.value,wake:[],wakeAge:0});
    P3.assistCooldown=BLOOM_ASSIST_INTERVAL;
  }
  function updateBloomCaughtDust(dt) {
    var gatherTime=.18;
    for(var i=P3.caughtDust.length-1;i>=0;i--){
      var mote=P3.caughtDust[i];
      mote.age+=dt;
      trackBloomDustWake(mote,dt);
      if(mote.age<gatherTime){
        var intake=easeInOutCubic(mote.age/gatherTime);
        mote.x=lerp(mote.fromX,mote.palmX,intake);
        mote.y=lerp(mote.fromY,mote.palmY,intake);
        continue;
      }
      var t=easeInOutCubic(clamp((mote.age-gatherTime)/mote.duration,0,1));
      var arc=Math.sin(Math.PI*t);
      mote.x=lerp(mote.palmX,P3.leader.x,t)+mote.bendX*arc;
      mote.y=lerp(mote.palmY,P3.leader.y,t)+mote.bendY*arc;
      if(t>=1){
        collectBloomDust(mote);
        P3.caughtDust.splice(i,1);
      }
    }
  }
  function updateBloomFollowingDust(dt) {
    if(dt<=0)return;
    for(var i=P3.followingDust.length-1;i>=0;i--){
      var mote=P3.followingDust[i];
      mote.age+=dt;
      if(mote.spent||(!mote.stored&&mote.age>=mote.life)){
        P3.followingDust.splice(i,1);continue;
      }
      trackBloomDustWake(mote,dt);
      if(mote.seedIndex!==null){
        var target=bloomSeedPosition(mote.seedIndex);
        var t=easeInOutCubic(clamp((P3.clock-mote.seedAt)/.41,0,1));
        var bend=Math.sin(t*Math.PI)*Math.sin(mote.phase)*25;
        mote.x=lerp(mote.seedFromX,target.x,t)+bend;
        mote.y=lerp(mote.seedFromY,target.y,t)-Math.sin(t*Math.PI)*18;
      }else{
        var swim=mote.phase+mote.age*mote.speed;
        var spread=mote.radius*(.83+.22*Math.sin(mote.age*.94+mote.phase));
        var tx=P3.leader.x+spread*(Math.cos(swim)+.28*Math.sin(swim*1.71+.4));
        var ty=P3.leader.y+spread*(.61*Math.sin(swim*1.28)+.25*Math.cos(mote.age*1.16-mote.phase));
        var damping=Math.exp(-dt*2.65);
        mote.vx=clamp((mote.vx+(tx-mote.x)*dt*6.4)*damping,-320,320);
        mote.vy=clamp((mote.vy+(ty-mote.y)*dt*6.4)*damping,-280,280);
        mote.x+=mote.vx*dt;mote.y+=mote.vy*dt;
      }
    }
  }
  function updateBloomDust(dt,active,g) {
    var b=bloomBounds(),point={};P3.eatCooldown=Math.max(0,P3.eatCooldown-dt);
    P3.assistCooldown=Math.max(0,P3.assistCooldown-dt);
    var second=active&&bloomSecondaryPalm();
    if(second){
      var x=P3.camera.x+(second.x-W/2)/p2Unit(),y=P3.camera.y+(second.y-H*.47)/p2Unit();
      if(!P3.assistPalm)P3.assistPalm={x:x,y:y};
      var follow=1-Math.exp(-dt*11);
      P3.assistPalm.x=lerp(P3.assistPalm.x,x,follow);
      P3.assistPalm.y=lerp(P3.assistPalm.y,y,follow);
    }else P3.assistPalm=null;
    var palm=P3.assistPalm;
    // 水流光尘追加在末尾，优先于普通光尘使用本次吸收机会。
    for(var i=P3.dust.length-1;i>=0;i--){
      var d=P3.dust[i];
      var inCurrent=d.wave!==null;
      if(inCurrent){
        var age=P3.current.time-d.wave.start-d.flow.delay;
        if(age>=d.flow.life||P3.current.tail>=BLOOM_WAVE_TAIL){P3.dust.splice(i,1);continue;}
        if(age<=0)continue;
        bloomWavePoint(d.wave,d.flow,age,b,point);
        if(d.flowX==null){d.x=point.x;d.y=point.y;}
        else{
          d.x+=point.x-d.flowX+(point.x-d.x)*dt*.62;
          d.y+=point.y-d.flowY+(point.y-d.y)*dt*.62;
        }
        d.flowX=point.x;d.flowY=point.y;
        d.opacity=clamp(age/.8,0,1)*clamp((d.flow.life-age)/1.05,0,1)*
          (1-P3.current.tail/BLOOM_WAVE_TAIL);
      }else{
        d.x+=(d.vx+Math.sin(P3.clock+d.phase)*5)*dt;d.y+=d.vy*dt;
      }
      if(active&&d.edible&&d.opacity>.36){
        var reach=inCurrent?132:103;
        var nearest=Math.hypot(P3.leader.x-d.x,P3.leader.y-d.y);
        var eater=nearest<reach?{wx:P3.leader.x,wy:P3.leader.y}:null,flameTakes=true;
        nearest=Math.min(nearest,reach);
        if(!inCurrent)spirits.forEach(function(body){
          var distance=Math.hypot(body.wx-d.x,body.wy-d.y);
          if(distance<54&&distance<nearest){nearest=distance;eater=body;flameTakes=false;}
        });
        var caught=false;
        if(palm&&P3.assistCooldown<=0){
          var palmDistance=Math.hypot(palm.x-d.x,palm.y-d.y);
          if(palmDistance<(inCurrent?94:76)&&palmDistance<nearest){
            catchBloomDust(d,palm);
            caught=true;
          }
        }
        if(!caught&&eater){
          var pull=g==='Gather'?3.5:2.2;
          d.x+=(eater.wx-d.x)*pull*dt;d.y+=(eater.wy-d.y)*pull*dt;
          var entry=flameTakes?(inCurrent?83:62):19;
          if(Math.hypot(eater.wx-d.x,eater.wy-d.y)<entry&&P3.eatCooldown<=0){
            collectBloomDust(d);
            P3.eatCooldown=BLOOM_DUST_INTERVAL;
            caught=true;
          }
        }
        if(caught){
          if(inCurrent){P3.dust.splice(i,1);continue;}
          Object.assign(d,seedBloomDust(true,true));
        }
      }
      if(!inCurrent&&(d.y>560+b.y+35||d.x<900-b.x-50||d.x>900+b.x+50))
        Object.assign(d,seedBloomDust(true,d.edible));
    }
  }

  function beginBloomFusion(centers) {
    P3.merging=false;P3.splitReady=false;
    P3.mixedColor=[191,217,232]; // 共振光色，不再改变光灵体色。
    P3.fusion={x:(centers[0].x+centers[1].x)/2,y:(centers[0].y+centers[1].y)/2,
      style:P3.mergeStyle,age:0};
    P3.pulse=.8;bloomSound('fusion',0);
    if(P3.mergeStyle==='surge'){
      spirits.forEach(function(s){var a=Math.atan2(s.wy-P3.fusion.y,s.wx-P3.fusion.x);s.wvx+=Math.cos(a)*70;s.wvy+=Math.sin(a)*70;});
    }
  }
  function matureBloomSeed(index) {
    var seed=P3.seeds[index],pos=bloomSeedPosition(index),seedCount=P3.seeds.length;
    seed.mature=true;seed.age=0;seed.progress=1;seed.pulse=1;
    var bonus=Math.floor(P3.collected/BLOOM_DUST_PER_SPIRIT);
    var extra=Math.floor(bonus/seedCount)+(index<bonus%seedCount?1:0);
    var marks=P3.chargeMarks.filter(function(mark){return mark.seedIndex===null;}).slice(0,extra);
    marks.forEach(function(mark){
      mark.seedFromX=mark.x;mark.seedFromY=mark.y;mark.seedIndex=index;mark.seedAt=P3.clock;
    });
    P3.births.push({remaining:BLOOM_SEED_BASE+extra,seedIndex:index,bonus:extra,marks:marks});
    bloomRing(pos.x,pos.y,P3.mixedColor,'seed');bloomSound('seed',index);P3.pulse=1;
  }
  function updateBloomHatch(dt,active,gesture) {
    var hatch=P3.hatch;
    P3.seeds.forEach(function(s){if(s.mature)s.age+=dt;});
    if(hatch.steps<2){
      var expected=hatch.steps===0?'Gather':'Disperse';
      hatch.stable=active&&gesture===expected?hatch.stable+dt:0;
      if(hatch.stable>=.12){
        hatch.steps++;hatch.stable=0;P3.pulse=1;
        P3.seeds.forEach(function(seed){seed.progress=hatch.steps*.4;});
        bloomSound('pulse',hatch.steps-1);
      }
      return;
    }
    hatch.elapsed+=dt;
    while(hatch.nextSeed<P3.seeds.length&&hatch.elapsed>=.4+hatch.nextSeed*BLOOM_SEED_INTERVAL){
      matureBloomSeed(hatch.nextSeed++);
    }
  }
  function updatePhase3(dt) {
    if(P3.exitFrameReady){enterAscension();return;}
    P3.clock+=dt;P3.beatClock+=dt;bloomMix=clamp(bloomMix+dt/5.5,0,1);
    if(bloomMix===1)bloomBackdrop=null;
    if(bloomExitRocks){
      bloomExitRocks.age+=dt;
      if(bloomExitRocks.age>=3.6)bloomExitRocks=null;
    }
    var active=dt>0&&hand.present&&bloomMix>.85,g=active?bloomGesture():'Neutral';
    if(active){P3.inputMissingFor=0;updateBloomInput(dt);}
    else{
      P3.inputMissingFor+=dt;P3.path=[];P3.inputLast=null;P3.inputSpeed=0;P3.returnPeak=0;
      // 短暂丢帧暂停输入，保留分群起点和已完成的游开；重新入镜后继续。
      if(P3.inputMissingFor>.7){
        P3.lastSide=0;P3.splitHold=0;P3.dualHold=0;P3.mergeHold=0;P3.wasCentered=false;
      }
    }
    P3.vortex=Math.max(0,P3.vortex-dt*.25);
    if(P3.beat===4){
      if(P4Art.ready&&!P3.exitFrame)prepareAscensionBackdrop();
      P3.leader.x+=(900-P3.leader.x)*(1-Math.exp(-dt*.6));
      P3.leader.y+=(560+bloomBounds().y*.62-P3.leader.y)*(1-Math.exp(-dt*.6));
      P3.completion=Math.min(1,P3.completion+dt/BLOOM_EXIT_SECONDS);
    }
    var oldX=P3.camera.x,oldY=P3.camera.y,follow=easeInOutCubic(clamp((bloomMix-.65)/.35,0,1));
    var tx=900+(P3.leader.x-900)*.22*follow,ty=560+(P3.leader.y-560)*.17*follow;
    P3.camera.x+=(tx-P3.camera.x)*(1-Math.exp(-dt*.8));P3.camera.y+=(ty-P3.camera.y)*(1-Math.exp(-dt*.8));
    P3.frameShift={x:(oldX-P3.camera.x)*p2Unit(),y:(oldY-P3.camera.y)*p2Unit()};

    if(P3.beat===1&&active)P3.chargeTime=Math.min(BLOOM_CHARGE_SECONDS,P3.chargeTime+dt);
    updateBloomCurrent(dt);
    if(dt>0)updateBloomCaughtDust(dt);
    updateBloomDust(dt,P3.beat===1&&active,g);
    updateBloomFollowingDust(dt);
    if(P3.merging)P3.split=Math.max(0,P3.split-dt*(P3.mergeStyle==='surge'?1.2:.75));
    spirits.forEach(function(s){updateBloomSpirit(s,dt);});
    var centers=bloomCentroids(),separation=Math.hypot(centers[0].x-centers[1].x,centers[0].y-centers[1].y);
    P3.separation=separation;P3.centers=centers;
    if(P3.beat===2&&P3.split>.6&&separation>150&&!P3.separated){
      P3.separated=true;
      centers.forEach(function(center,index){bloomRing(center.x,center.y,P3_PALETTE[index?2:0]);});
    }
    if(P3.merging&&P3.split<.12&&(separation<130||P3.clock-P3.mergeStarted>2))beginBloomFusion(centers);
    if(P3.fusion && P3.beat===2){
      P3.fusion.age+=dt;
      if(P3.fusion.age>=3.2)setBloomBeat(3);
    }
    if(P3.beat===3)updateBloomHatch(dt,active,g);
    updateBloomBirths(dt);
    if(active&&P3.beat===1&&P3.chargeTime>=BLOOM_CHARGE_SECONDS)setBloomBeat(2);
    if(P3.beat===3&&P3.hatch.nextSeed===P3.seeds.length&&!P3.births.length){
      P3.complete=true;setBloomBeat(4);P3.pulse=1;
    }
    P3.pulse=Math.max(0,P3.pulse-dt*1.8);
    P3.seeds.forEach(function(s){s.pulse=Math.max(0,s.pulse-dt*1.7);});
    P3.rings.forEach(function(r){r.age+=dt;});P3.rings=P3.rings.filter(function(r){return r.age<2;}).slice(-9);
    updateBloomHud(active);
    if(P3.beat>=2&&!P4Art.ready&&!P4Art.loading&&!P4Art.error)initPhase4Art();
    if(P3.beat===4&&P3.completion>=1){
      if(P4Art.ready&&bloomP5)return;
      herdCue.textContent=P4Art.error?'海面尚未展开，光群会在此等候':'前方的海水正在变亮，微光正在准备上升…';
      if(P4Art.error){
        document.getElementById('journey-message').textContent='终章素材未能加载，光群和繁衍进度已保留。';
        document.getElementById('journey-status').hidden=false;
      }
    }
  }
  function updateBloomHud(active) {
    var cue='',progress='';
    if(P3.beat===1){
      cue=P3.assistPalm?
        (P3.collected>=BLOOM_DUST_LIMIT?'蓄光已满，双手仍可随浪接光':'一手带火种，另一手接光尘 · 亮青色算两份'):
        P3.collected>=BLOOM_DUST_LIMIT?'蓄光已满，还可以随浪接光':
        P3.current?'跟着浪花收集光尘，亮青色算两份':'带火种靠近浅蓝光尘，张开手掌可加快吸收';
      progress='蓄光 '+P3.collected+' / '+BLOOM_DUST_LIMIT+' · 余 '+Math.ceil(Math.max(0,BLOOM_CHARGE_SECONDS-P3.chargeTime))+' 秒';
    }else if(P3.beat===2){
      var lights=P3.startCount<2?'两道光带':'两群微光';
      cue=P3.fusion?'共振种子正在成形':P3.merging?'合拢成功，'+lights+'正在交汇':
        !P3.splitReady?(bloomSecondaryPalm()?
          '像接光尘时一样拉开双手，让'+lights+'分开':'把手掌向一侧移，让'+lights+'分开；也可以把双手分开'):
        !P3.separated?'稍等，'+lights+'正在分开':
        P3.splitMode==='dual'?'把双手靠近，让'+lights+'合拢':'把手掌往回移，让'+lights+'合拢';
    }else if(P3.beat===3){
      cue=P3.hatch.steps===0?'张开手掌，唤醒种子':P3.hatch.steps===1?'轻轻握拳，种子会依次绽放':'种子依次绽放，新光灵正在加入';
      progress='绽放 '+P3.hatch.nextSeed+' / '+P3.seeds.length;
    }else{
      cue=P3.completion>.5?'上方的水光亮起，光群准备上升':'新生的微光正与光群汇合';
      progress='带回 '+P3.startCount+' 只 · 孵化 '+P3.hatchedCount+' 只';
      if(P3.bonusHatched)progress+='（蓄光额外孵化 '+P3.bonusHatched+' 只）';
    }
    if(bloomMix<.85)cue='海盆渐渐展开，带着火种游向飘落的光尘';
    else if(!active&&(P3.beat===1||(P3.beat===2&&!P3.merging&&!P3.fusion)||(P3.beat===3&&P3.hatch.steps<2)))
      cue='请将手掌放回画面，进度会保留';
    herdCue.textContent=cue;herdProgress.textContent=progress;
    herdHud.classList.toggle('quiet',P3.beat===4&&P3.beatClock>8);
  }


  function prepareAscensionBackdrop() {
    if(!P3.exitFrame)P3.exitFrame=document.createElement('canvas');
    var frame=P3.exitFrame,scale=Math.min(1,1600/Math.max(W,H));
    var width=Math.max(1,Math.round(W*scale)),height=Math.max(1,Math.round(H*scale));
    if(frame.width!==width||frame.height!==height){frame.width=width;frame.height=height;}
    return frame;
  }
  function drawBloomFrame() {
    if(scene!==SCENE.BLOOM)return;
    if(P3.completion<1||!P4Art.ready||!bloomP5){drawBloomEnvironment();return;}
    // 最后一帧的环境直接进入交叠淡出，切换时沿用正在游动的光群与拖尾。
    var frame=prepareAscensionBackdrop(),previous=ctx;
    ctx=frame.getContext('2d');
    ctx.setTransform(frame.width/W,0,0,frame.height/H,0,0);
    try{drawBloomEnvironment();}finally{ctx=previous;}
    ctx.drawImage(frame,0,0,W,H);
    P3.exitFrameReady=true;
  }
  function drawBloomEnvironment() {
    if(scene!==SCENE.BLOOM)return;
    var t=easeInOutCubic(bloomMix),u=p2Unit(),portrait=W/H<.8;
    var keys=['base','far','basin','front'],depth=[0,.19,.47,.89];
    keys.forEach(function(key,i){
      var d=depth[i],art=P3Art.images[key];
      var cover=Math.max(W/art.width,H/art.height);
      var w=art.width*cover,h=art.height*cover;
      if(i){
        var margin=1.04+d*.08;
        w=W*margin;h=H*margin;
        if(portrait){
          h=H*(key==='far'?1.03:.72);
          if(key!=='far')w=Math.max(w,h*art.width/art.height*.66);
        }else if(W/H>2.2){h=Math.max(h,w/2.2);}
      }
      var dx=-(P3.camera.x-900)*u*d,dy=-(P3.camera.y-560)*u*d;
      ctx.drawImage(art,W/2-w/2+dx,i?H-h+H*.025+dy:H/2-h/2,w,h);
      if(!i){
        var wash=ctx.createLinearGradient(0,0,0,H);
        wash.addColorStop(0,'rgba(16,50,79,.13)');
        wash.addColorStop(.38,'rgba(16,65,108,.34)');
        wash.addColorStop(.76,'rgba(12,46,80,.37)');
        wash.addColorStop(1,'rgba(8,21,49,.50)');
        ctx.fillStyle=wash;ctx.fillRect(0,0,W,H);
        drawBloomSchools(u);
      }
    });
    if(P3.beat===4&&P3.completion>0)drawBloomExitLight();
    if(bloomBackdrop){ctx.save();ctx.globalAlpha=1-t;ctx.drawImage(bloomBackdrop,0,0,W,H);ctx.restore();}
    if(bloomExitRocks){
      var exit=bloomExitRocks,shift=-exit.slide*u*(easeInOutCubic(clamp(exit.age/3.6,0,1))-exit.from);
      ctx.save();ctx.drawImage(exit.image,shift,0,W,H);ctx.restore();
    }
  }
  function drawBloomSchools(u) {
    var shiftX=(900-P3.camera.x)*u*.09,shiftY=(560-P3.camera.y)*u*.09;
    ctx.save();ctx.fillStyle='#264662';
    P3.schools.forEach(function(school){
      var turn=P3.clock/school.period*2*Math.PI+school.phase;
      var heading=Math.cos(turn),facing=heading>=0?1:-1;
      var width=.25+.75*clamp(Math.abs(heading)/.55,0,1);
      var distance=.84+.16*Math.cos(turn*2+.8);
      var x=W*(.5+.43*Math.sin(turn))+shiftX;
      var y=H*(school.height+.064*Math.sin(turn*1.18))+shiftY;
      school.fish.forEach(function(fish){
        var swim=P3.clock*(2.8+fish.depth*.8)+fish.phase;
        var size=fish.length*u*school.depth*fish.depth*distance;
        var tail=Math.sin(swim)*.18;
        ctx.save();
        ctx.globalAlpha=(.23+.16*(fish.depth-.64))*school.depth*distance;
        ctx.translate(x+(fish.x*width+Math.sin(swim*.71)*9)*u,
          y+(fish.y+Math.cos(swim*.66)*8)*u);
        ctx.rotate(.15*Math.cos(turn*1.18)+.12*Math.sin(swim*.7));
        ctx.scale(facing*size*width,size);
        ctx.beginPath();
        ctx.moveTo(.54,0);
        ctx.bezierCurveTo(.25,-.24,-.14,-.20,-.37,-.047);
        ctx.quadraticCurveTo(-.58,tail*.3,-.68,-.17+tail);
        ctx.lineTo(-.62,.008+tail);ctx.lineTo(-.72,.17+tail);
        ctx.quadraticCurveTo(-.56,.11,-.37,.054);
        ctx.bezierCurveTo(-.18,.18,.27,.20,.54,0);
        ctx.fill();ctx.restore();
      });
    });
    ctx.restore();
  }
  function drawBloomExitLight() {
    var glow=bloomScreen(900,560+bloomBounds().y*.62);
    var strength=easeInOutCubic(P3.completion),u=p2Unit();
    ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=strength;
    ctx.translate(glow.x,glow.y*.21);ctx.scale(145*u,glow.y*.89);
    var column=ctx.createRadialGradient(0,0,0,0,0,1);
    column.addColorStop(0,'rgba(219,250,255,.43)');
    column.addColorStop(.11,'rgba(173,234,255,.22)');
    column.addColorStop(.35,'rgba(155,224,254,.09)');
    column.addColorStop(1,'rgba(155,224,254,0)');
    ctx.fillStyle=column;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  function drawBloomAura(p,x,y,r,color,alpha) {
    p.noStroke();
    for(var layer=4;layer>=1;layer--){
      p.fill(color[0],color[1],color[2],alpha*(layer===1?.45:.035));
      p.circle(x,y,r*layer);
    }
  }
  function drawBloomMote(p,x,y,r,a,bright) {
    p.noStroke();
    p.fill(111,220,bright?209:255,13*a);p.circle(x,y,5.2*r);
    p.fill(145,226,bright?211:255,32*a);p.circle(x,y,2.75*r);
    p.fill(189,bright?252:230,bright?224:255,220*a);p.circle(x,y,1.7*r);
    p.fill(238,255,248,198*a);p.circle(x,y,.82*r);
  }
  function drawBloomDustWake(p,mote,r,opacity) {
    p.noStroke();
    mote.wake.forEach(function(old,i){
      var s=bloomScreen(old.x,old.y);
      p.fill(151,230,221,82*opacity/(i+1));
      p.circle(s.x,s.y,r*(1.24-i*.27));
    });
  }
  function drawBloomFollowingDust(p,u,fade) {
    P3.followingDust.forEach(function(mote){
      if(mote.spent)return;
      var timeFade=mote.stored?1:clamp((mote.life-mote.age)/.74,0,1);
      var opacity=fade*timeFade*(.74+.16*Math.sin(P3.clock*3+mote.phase));
      var q=bloomScreen(mote.x,mote.y),bright=mote.bright||mote.stored;
      var r=Math.max(1.65,u*(bright?3.3:2.7));
      drawBloomDustWake(p,mote,r,opacity);
      drawBloomMote(p,q.x,q.y,r,opacity,bright);
    });
    P3.caughtDust.forEach(function(mote){
      var q=bloomScreen(mote.x,mote.y),bright=mote.value===2;
      var r=Math.max(1.65,u*(bright?3.7:2.8));
      drawBloomDustWake(p,mote,r,fade);
      drawBloomMote(p,q.x,q.y,r,fade,bright);
    });
  }
  function drawBloomWater(p,u,fade) {
    var water=p.drawingContext,clock=P3.clock,current=P3.current;
    var wind=current?current.side*Math.max(0,current.time-BLOOM_WAVE_TIMES[0])*.012:0;
    var cameraX=(900-P3.camera.x)*u*.21,cameraY=(560-P3.camera.y)*u*.21;
    water.save();water.fillStyle='#b0ddef';
    P3.seaSnow.forEach(function(mote){
      var x=(mote.x+clock*.007+wind+Math.sin(clock*.55+mote.phase)*.022+2)%1;
      var y=(mote.y+clock*mote.speed+Math.sin(clock*.83+mote.phase)*.027+2)%1;
      var edge=clamp(Math.min(x,1-x,y,1-y)*13,0,1);
      water.globalAlpha=fade*mote.opacity*edge;
      water.beginPath();water.arc(x*W+cameraX,y*H+cameraY,Math.max(.53,mote.size*u),0,Math.PI*2);water.fill();
    });
    if(current&&current.tail<BLOOM_WAVE_TAIL){
      var strength=fade*(1-easeInOutCubic(current.tail/BLOOM_WAVE_TAIL)),b=bloomBounds(),point={};
      var center=bloomScreen(900,560);
      water.fillStyle='#c0e9f6';
      current.waves.forEach(function(wave){
        wave.foam.forEach(function(mote){
          var age=current.time-wave.start-mote.delay;
          if(age<=0||age>=mote.life)return;
          bloomWavePoint(wave,mote,age,b,point);
          var x=center.x+(point.x-900)*u,y=center.y+(point.y-560)*u;
          var life=clamp(age/.85,0,1)*clamp((mote.life-age)/1.75,0,1);
          water.globalAlpha=strength*mote.opacity*life;
          water.beginPath();water.arc(x,y,Math.max(.59,mote.size*u),0,Math.PI*2);water.fill();
        });
      });
    }
    water.restore();
  }

  function drawBloomEffects() {
    if(scene!==SCENE.BLOOM || !bloomP5)return;
    var scale=Math.min(1,1100/Math.max(W,H)),fw=Math.max(1,Math.round(W*scale)),fh=Math.max(1,Math.round(H*scale));
    if(!bloomFx || bloomFx.width!==fw || bloomFx.height!==fh){
      if(bloomFx)bloomFx.remove();bloomFx=bloomP5.createGraphics(fw,fh);bloomFx.pixelDensity(1);
    }
    var p=bloomFx;p.clear();p.push();p.scale(scale);p.blendMode(bloomP5.ADD);
    var fade=easeInOutCubic(bloomMix),u=p2Unit(),dustFade=fade*(P3.beat===4?1-P3.completion:1);
    drawBloomWater(p,u,dustFade);
    P3.dust.forEach(function(d){
      if(d.opacity<=0)return;
      var s=bloomScreen(d.x,d.y),r=d.size*Math.max(.6,u);
      if(d.edible&&(P3.beat===1||d.wave)){
        var bright=d.value===2,glow=(.76+.24*Math.sin(P3.clock*2+d.phase))*dustFade*d.opacity;
        drawBloomMote(p,s.x,s.y,bright?Math.max(2.25,r*1.7):Math.max(1.1,r*.91),glow,bright);
        return;
      }
      var a=(.55+.45*Math.sin(P3.clock*1.3+d.phase))*dustFade*(d.edible&&P3.beat===1?1:.35);
      p.noStroke();p.fill(166,222,255,15*a);p.circle(s.x,s.y,r*7);
      p.fill(160,d.edible?224:192,245,155*a);p.circle(s.x,s.y,r*(d.edible?1.75:1.5));
    });

    var center=bloomScreen(P3.leader.x,P3.leader.y);
    if(P3.assistPalm){
      var palm=bloomScreen(P3.assistPalm.x,P3.assistPalm.y);
      var ready=1-P3.assistCooldown/BLOOM_ASSIST_INTERVAL;
      drawBloomAura(p,palm.x,palm.y,28*u,BLOOM_CHARGE_COLOR,fade*lerp(11,22,ready));
    }
    drawBloomFollowingDust(p,u,fade);
    if(P3.beat===2&&!P3.fusion&&P3.centers&&P3.startCount<2){
      P3.centers.forEach(function(c,i){
        var q=bloomScreen(c.x,c.y),color=P3_PALETTE[i?2:0],side=i?1:-1;
        var glow=(.45+P3.split*.55)*fade;
        p.noFill();p.strokeWeight(Math.max(1,2.5*u));p.stroke(color[0],color[1],color[2],145*glow);
        p.beginShape();
        for(var j=0;j<=22;j++){
          var t=j/22;
          p.vertex(lerp(center.x,q.x,t),lerp(center.y,q.y,t)+side*Math.sin(t*Math.PI)*(14+28*P3.split)*u);
        }
        p.endShape();p.noStroke();p.fill(color[0],color[1],color[2],190*glow);p.circle(q.x,q.y,7*u);
      });
    }else if(P3.beat===2&&P3.split>.1&&!P3.fusion&&P3.centers){
      P3.centers.forEach(function(c,i){
        var q=bloomScreen(c.x,c.y),color=i?P3_PALETTE[2]:P3_PALETTE[0];
        p.noFill();p.stroke(color[0],color[1],color[2],35*P3.split*fade);p.strokeWeight(Math.max(.6,u));
        p.beginShape();for(var j=0;j<=40;j++){
          var a=j/40*Math.PI*1.6+P3.clock*.3*(i?1:-1),r=(80+j*.6)*u;
          p.vertex(q.x+Math.cos(a)*r,q.y+Math.sin(a)*r*.67);
        }p.endShape();
      });
    }
    if(P3.fusion&&P3.beat===2){
      var f=P3.fusion,q=bloomScreen(f.x,f.y),color=P3.mixedColor;
      var env=Math.sin(clamp(f.age/3.2,0,1)*Math.PI)*fade;
      drawBloomAura(p,q.x,q.y,(22+f.age*7)*u,color,env*70);
      p.noFill();p.strokeWeight(Math.max(.75,u));
      if(f.style==='surge'){
        for(var k=0;k<3;k++){
          p.stroke(color[0],color[1],color[2],70*env);p.beginShape();
          for(var j=0;j<=44;j++){
            var a=j/44*Math.PI*2+f.age*1.4+k*Math.PI*2/3;
            var r=(15+j*2.6+f.age*22)*u;
            p.vertex(q.x+Math.cos(a)*r,q.y+Math.sin(a)*r*.75);
          }p.endShape();
        }
      }else{
        [-1,1].forEach(function(side){
          p.stroke(color[0],color[1],color[2],65*env);
          p.ellipse(q.x+side*(45-f.age*8)*u,q.y,(120+f.age*30)*u,(85+f.age*16)*u);
        });
      }
    }
    var seedFade=P3.beat===2&&P3.fusion?clamp((P3.fusion.age-1.6)/1.6,0,1):P3.beat===3?1:0;
    if(seedFade>0)P3.seeds.forEach(function(seed,i){
      var pos=bloomSeedPosition(i),q=bloomScreen(pos.x,pos.y),color=P3.mixedColor;
      var breathe=.8+.2*Math.sin(P3.clock*1.5+i*2),opening=seed.mature?clamp(seed.age/1.5,0,1):0;
      var a=seedFade*fade*(seed.mature?1-opening*.75:1);
      drawBloomAura(p,q.x,q.y,(18+seed.progress*7+seed.pulse*6)*u,color,(65+seed.progress*55)*a*breathe);
      p.noFill();p.stroke(color[0],color[1],color[2],155*a);p.strokeWeight(Math.max(.7,u));
      p.ellipse(q.x,q.y,(20+opening*25)*u,(32+opening*30)*u);
      p.noStroke();p.fill(240,250,245,145*a);p.circle(q.x,q.y,(5+seed.progress*2)*u);
    });
    p.noFill();P3.rings.forEach(function(r){
      var q=bloomScreen(r.x,r.y),a=(1-r.age/2)*fade;
      p.stroke(r.color[0],r.color[1],r.color[2],55*a);p.strokeWeight(Math.max(.6,u));
      p.ellipse(q.x,q.y,(25+r.age*130)*u,(25+r.age*130)*u*.78);
    });
    p.pop();ctx.save();ctx.globalCompositeOperation='lighter';ctx.drawImage(p.canvas,0,0,W,H);ctx.restore();
  }


  /* ============================================
     阶段四 · 点亮深渊：上举蓄势 → 四次推送 → 终闪与回响。
     保留阶段三的世界坐标、光灵对象与体色；p5 绘制星环及竖向光河。
     ============================================ */
  var P4={},P4Art={images:{},ready:false,loading:false,error:null};
  var ascensionBackdrop=null;
  var P4_FILES={base:'assets/images/p4_dawn_water.webp',far:'assets/images/p4_dawn_far.webp',
    mid:'assets/images/p4_dawn_mid.webp',front:'assets/images/p3_tide_frame.webp',surface:'assets/images/p4_dawn_surface.webp'};
  var ascentMic={token:0,status:'off',stream:null,context:null,source:null,analyser:null,
    samples:null,noise:.003,lastClap:-10};
  var P4_PALM_HOLD=.85;
  var P4_INPUT_BLEND=.22, P4_TRACK_FRESH=.46;
  var P4_WAVES=[
    {landing:.40,bend:-.13,spread:31,duration:2.4,color:[174,231,254]},
    {landing:.64,bend:.19,spread:54,duration:2.9,color:[173,249,226]},
    {landing:.27,bend:.24,spread:75,duration:3.45,color:[205,212,255]},
    {landing:.76,bend:-.09,spread:99,duration:3.9,color:[255,224,178]}
  ];
  var ascensionAction=document.getElementById('ascension-action');
  var ascensionContinue=document.getElementById('ascension-continue');
  var ascensionHold=document.getElementById('ascension-hold');
  var ascensionInkTargets=[herdHud.querySelector('.herd-heading'),herdProgress,herdCue,
    document.getElementById('mic-feedback'),document.getElementById('ascension-mic'),ascensionAction];
  var ascensionInkSample=null,nextAscensionInkAt=0,ascensionInkReadBlocked=false;

  function resetPhase4() {
    P4={beat:0,clock:0,beatClock:0,blend:0,charge:0,palm:null,palmAt:-1,hands:[],
      waves:0,arrived:0,packets:[],motes:[],armed:false,cooldown:0,missingFor:0,
      ascent:0,surface:0,finalHold:0,lastHigh:-10,finishReason:null,stats:null,
      camera:{x:900,y:560},startCamera:{x:900,y:560},nest:{x:900,y:800},
      startNest:{x:900,y:800},leader:{x:900,y:800},frameShift:{x:0,y:0}};
    ascensionBackdrop=null;
    document.getElementById('journey-ending').hidden=true;
    document.getElementById('journey-ending').style.opacity='';
    document.getElementById('ascension-mic').hidden=true;
    ascensionAction.hidden=true;ascensionHold.hidden=true;ascensionHold.value=0;
    nextAscensionInkAt=0;
    ascensionInkTargets.forEach(function(target){delete target.dataset.ascensionInk;});
    document.body.dataset.ending='false';
  }
  function initPhase4Art(force) {
    if(P4Art.loading||(P4Art.ready&&bloomP5))return;
    if(P4Art.error&&!force)return;
    P4Art.loading=true;P4Art.error=null;
    var images=Promise.all(Object.keys(P4_FILES).map(function(key){
      return new Promise(function(resolve,reject){
        var image=new Image();image.onload=function(){resolve([key,image]);};
        image.onerror=function(){reject(new Error('无法加载 '+P4_FILES[key]));};image.src=P4_FILES[key];
      });
    }));
    Promise.all([images,loadBloomRuntime()]).then(function(results){
      results[0].forEach(function(row){
        var key=row[0],image=row[1];
        if(key==='far')image=prepareP2Silhouette(image,[141,165,199],.82,[154,193,216]);
        else if(key==='mid')image=prepareP2Silhouette(image,[85,127,165],.91);
        P4Art.images[key]=image;
      });
      P4Art.ready=true;P4Art.loading=false;P4Art.error=null;
      if(scene===SCENE.BLOOM&&P3.beat===4)document.getElementById('journey-status').hidden=true;
    }).catch(function(error){P4Art.loading=false;P4Art.error=error;console.warn('终章素材加载失败',error);});
  }
  function ascensionScreen(x,y) {
    return {x:W/2+(x-P4.camera.x)*p2Unit(),y:H*.47+(y-P4.camera.y)*p2Unit()};
  }
  function projectAscensionSpirit(s) {
    var point=ascensionScreen(s.wx,s.wy);s.x=point.x;s.y=point.y;
    s.vx=s.wvx*p2Unit();s.vy=s.wvy*p2Unit();
  }
  function setAscensionBeat(beat) {
    P4.beat=beat;P4.beatClock=0;P4.finalHold=0;
    herdHud.dataset.beat=String(beat);
    herdTitle.textContent=['','送光回家','送光回家','点亮海面','牧光者回响'][beat];
    if(beat===3){P4.lastHigh=-10;P4.pendingClapUntil=0;}
  }
  function enterAscension() {
    if(scene!==SCENE.BLOOM||!P4Art.ready||!bloomP5||!P3.exitFrameReady)return;
    resetPhase4();ascensionBackdrop=P3.exitFrame;
    P3.exitFrame=null;P3.exitFrameReady=false;
    P4.camera={x:P3.camera.x,y:P3.camera.y};P4.startCamera={x:P3.camera.x,y:P3.camera.y};
    P4.nest={x:P3.leader.x,y:P3.leader.y};P4.startNest={x:P3.leader.x,y:P3.leader.y};
    P4.leader={x:P3.leader.x,y:P3.leader.y};
    spirits.forEach(function(s){
      s.ascendWave=null;s.ascentAge=0;s.ascended=false;s.ascendAlpha=1;s.ascendStretch=0;
      s.ascendWarm=s.bloomBornAt!=null;
      s.shadowDim=1;projectAscensionSpirit(s);
    });
    for(var i=0;i<215;i++)P4.motes.push({x:rand(0,1),y:rand(0,1),rate:rand(.046,.14),
      phase:rand(0,Math.PI*2),size:rand(.65,2.05),alpha:rand(.17,.63)});
    bloomBackdrop=null;bloomExitRocks=null;P2.scrollVX=0;
    scene=SCENE.ASCEND;sceneClock=0;
    herdHud.hidden=false;herdHud.dataset.phase='4';herdHud.classList.remove('quiet');
    document.querySelector('.herd-chapter').textContent='04 / ASCENSION';
    document.getElementById('journey-status').hidden=true;
    document.getElementById('ascension-mic').hidden=false;
    document.getElementById('bloom-sound').textContent=bloomAudioEnabled?'旅程声音：开':'旅程声音：关';
    setAscensionBeat(1);
    updateAscensionHud(false);
    var entry=P4;
    setTimeout(function(){if(scene===SCENE.ASCEND&&P4===entry)enableAscensionMic();},0);
  }
  function ascensionPalmDistance(track,palm) {
    return Math.hypot((track.x-palm.x)*2,track.y-palm.y);
  }
  function ascensionHands(now) {
    var tracks=P4.hands.filter(function(track){return now-track.at<=.94;});
    var primary=P4.palm;
    if(primary&&now-primary.at<=P4_TRACK_FRESH&&primary.at!==P4.palmAt){
      P4.palmAt=primary.at;
      var palms=[primary],secondary=hand.secondary;
      if(secondary&&Math.abs(primary.at-secondary.at)<.1)
        palms.push({x:secondary.x/W,y:secondary.y/H,size:secondary.size,at:primary.at});
      // 两只手各自累积动作。检测顺序改变时，按最近的位置重新对应。
      if(tracks.length===2){
        var direct=ascensionPalmDistance(tracks[0],palms[0]);
        var swapped=ascensionPalmDistance(tracks[1],palms[0]);
        if(palms[1]){direct+=ascensionPalmDistance(tracks[1],palms[1]);swapped+=ascensionPalmDistance(tracks[0],palms[1]);}
        if(swapped<direct)tracks.reverse();
      }else if(tracks.length===1&&palms[1]&&ascensionPalmDistance(tracks[0],palms[1])<ascensionPalmDistance(tracks[0],palms[0])){
        tracks.unshift(null);
      }
      palms.forEach(function(palm,i){
        var track=tracks[i];
        if(!track||ascensionPalmDistance(track,palm)>.68){
          track={x:palm.x,y:palm.y,chargeBase:palm.y,topY:palm.y,lowY:palm.y,pushAt:null,
            checkedAt:-1,highFor:0,needsReturn:false};
        }
        track.x=palm.x;track.y=lerp(track.y,palm.y,.76);track.at=palm.at;
        track.size=lerp(track.size||palm.size||.085,palm.size||.085,.30);
        track.chargeBase=Math.max(track.chargeBase,track.y);
        tracks[i]=track;
      });
    }
    P4.hands=tracks;
    return tracks.filter(function(track){return now-track.at<=P4_TRACK_FRESH;});
  }
  function resetAscensionPush() {
    P4.armed=false;
    P4.hands.forEach(function(track){
      track.topY=track.y;track.lowY=track.y;track.pushAt=null;track.checkedAt=track.at;
      track.needsReturn=true;track.highFor=0;
    });
  }
  function updateAscensionPush(tracks,dt,now) {
    var first=P4.waves===0;
    P4.armed=false;
    for(var i=0;i<tracks.length;i++){
      var track=tracks[i];
      var liftNeeded=clamp(track.size*.43,.032,.049);
      var canSend=P4.cooldown<=0&&P4.blend>=P4_INPUT_BLEND;
      if(first&&track.y<=.56&&now-track.at<=.19)track.highFor+=dt;
      else if(track.y>.59)track.highFor=0;
      if(track.checkedAt!==track.at){
        track.checkedAt=track.at;
        if(track.needsReturn){
          track.topY=Math.min(track.topY,track.y);
          if(track.y-track.topY>=Math.max(.019,liftNeeded*.55)){
            track.needsReturn=false;track.lowY=track.y;
          }
        }
        if(!track.needsReturn){
          track.lowY=Math.max(track.lowY,track.y);
          var lift=track.lowY-track.y;
          if(lift>=liftNeeded&&track.pushAt===null)track.pushAt=track.at;
          else if(lift<liftNeeded*.59)track.pushAt=null;
        }
      }
      var lifted=track.pushAt!==null&&now-track.at<=.21&&
        (now-track.pushAt>=.07||track.lowY-track.y>=liftNeeded*1.66);
      if(canSend&&(lifted||(first&&track.highFor>=.39))){launchAscensionWave();return;}
      P4.armed=P4.armed||!track.needsReturn;
    }
  }
  function ascensionTide() {
    if(P4.waves!==1&&P4.waves!==2)return 0;
    var age=P4.clock-P4.packets[P4.waves-1].sentAt;
    return Math.pow(.5-.5*Math.cos(age*2*Math.PI/3.2),1.55);
  }
  function ascensionSound(index,finale,boosted) {
    if(!bloomAudioEnabled||!bloomAudio||bloomAudio.state!=='running')return;
    var base=[261.63,329.63,392,523.25][index%4],time=bloomAudio.currentTime;
    var chord=boosted?[1,1.25,1.5,2,2.5,3]:[1,1.25,1.5,2];
    chord.forEach(function(ratio,i){
      var osc=bloomAudio.createOscillator(),gain=bloomAudio.createGain(),at=time+i*.11;
      osc.type='sine';osc.frequency.value=base*ratio;
      gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(finale?.018:.012,at+.04);
      gain.gain.exponentialRampToValueAtTime(.0001,at+(finale?2.1:.9));
      osc.connect(gain);gain.connect(bloomAudio.destination);osc.start(at);osc.stop(at+(finale?2.2:1));
      osc.onended=function(){osc.disconnect();gain.disconnect();};
    });
  }
  function launchAscensionWave() {
    if(P4.beat>2||P4.waves>=4||P4.cooldown>0||P4.blend<P4_INPUT_BLEND)return;
    var index=P4.waves,profile=P4_WAVES[index],boosted=ascensionTide()>=.76;
    var waiting=spirits.filter(function(s){return s.ascendWave==null;});
    var count=index===0?Math.ceil(waiting.length*.16):Math.ceil(waiting.length/(4-index));
    var packet={sentAt:P4.clock,remaining:count,arrivedAt:null,boosted:boosted,warm:0};
    waiting.slice(0,count).forEach(function(s,i){
      s.ascendWave=index;s.ascentAge=0;s.flash=.51;
      s.ascendFromX=s.wx;s.ascendFromY=s.wy;s.ascendOffset=rand(-1,1);
      s.ascendDelay=i===0?0:rand(.05,index===3?.9:.44)*(boosted?.63:1);
      s.ascendDuration=profile.duration*rand(.9,1.13)*(boosted?.81:1);
      if(s.ascendWarm)packet.warm++;
    });
    P4.packets.push(packet);P4.waves++;resetAscensionPush();P4.cooldown=.47;
    if(index===0)setAscensionBeat(2);
    ascensionSound(index,false,boosted);
  }
  function ascensionHorizon() { return H*lerp(.21,.48,P4.ascent); }
  function updateAscensionSpirit(s,dt) {
    if(s.ascended){projectAscensionSpirit(s);return;}
    if(s.ascendWarm)s.bloomColor=mixRgb(s.bloomColor,[255,207,137],1-Math.exp(-dt*.8));
    if(s.ascendWave!=null&&s.ascentAge>=s.ascendDelay){
      s.ascentAge+=dt;
      var packet=P4.packets[s.ascendWave],profile=P4_WAVES[s.ascendWave],u=p2Unit();
      var t=clamp((s.ascentAge-s.ascendDelay)/s.ascendDuration,0,1);
      var rise=t*t*(2-t),arc=Math.sin(t*Math.PI),travel=Math.min(W/u,1200);
      var targetX=P4.camera.x+(profile.landing-.5)*W/u+s.ascendOffset*profile.spread*.31;
      var targetY=P4.camera.y+(ascensionHorizon()-H*.47)/u;
      var spread=profile.spread*(packet.boosted?.55:1)*arc;
      var nx=lerp(s.ascendFromX,targetX,rise)+(profile.bend*travel+spread*s.ascendOffset)*arc+
        Math.sin(t*7+s.wanderPh)*14*arc;
      var ny=lerp(s.ascendFromY,targetY,rise)-Math.sin(s.ascendOffset*2)*spread*.27;
      if(dt>0){
        s.wvx=(nx-s.wx)/dt;s.wvy=(ny-s.wy)/dt;
        s.wx=nx;s.wy=ny;
      }
      s.ascendStretch=.3+.66*arc;s.ascendAlpha=1-clamp((t-.91)/.09,0,1);
      if(t>=1){s.ascended=true;s.ascendAlpha=0;packet.remaining--;}
    }else{
      if(s.ascendWave!=null)s.ascentAge+=dt;
      var radius=(139+P4.charge*38)*s.orbitR,angle=s.orbitA+P4.clock*(.35+P4.charge*.85);
      var tx=P4.nest.x+Math.cos(angle+s.wanderPh)*radius;
      var ty=P4.nest.y+Math.sin(angle+s.wanderPh)*radius*.42+Math.sin(P4.clock*.9+s.wanderPh)*14;
      var vx=(tx-s.wx)*2,vy=(ty-s.wy)*2;
      var depthLight=(.83+P4.charge*.16)*(1+Math.sin(angle+s.wanderPh)*.15);
      s.bright+=(depthLight-s.bright)*(1-Math.exp(-dt*2));
      var follow=1-Math.exp(-dt*1.6);
      s.wvx+=(vx-s.wvx)*follow;s.wvy+=(vy-s.wvy)*follow;
      s.wx+=s.wvx*dt;s.wy+=s.wvy*dt;
      if(s.ascendWave!=null){s.ascendFromX=s.wx;s.ascendFromY=s.wy;}
    }
    s.bornT+=dt;s.flash=Math.max(0,s.flash-dt*1.1);
    projectAscensionSpirit(s);
  }
  function finishAscension(reason) {
    if(P4.beat!==3)return;
    Journey.completedAt=performance.now()/1000;
    var elapsed=Journey.startedAt?Math.max(0,Math.round(Journey.completedAt-Journey.startedAt)):0;
    P4.stats={awakened:Journey.woken,gaps:P2.passedGaps,shadows:P2.shadowCount,survivors:P3.startCount,hatched:P3.hatchedCount,
      population:spirits.length,seconds:elapsed,narrow:P2.route===1};
    P4.finishReason=reason;P4.finaleSurface=P4.surface;setAscensionBeat(4);
    ascensionSound(3,true);stopAscensionMic();
    herdHud.hidden=true;document.getElementById('ascension-mic').hidden=true;
    ascensionAction.hidden=true;ascensionHold.hidden=true;
    document.getElementById('ending-awakened').textContent=P4.stats.awakened+' 只';
    document.getElementById('ending-gaps').textContent=P4.stats.gaps+' 道';
    document.getElementById('ending-shadows').textContent=P4.stats.shadows+' 次';
    document.getElementById('ending-population').textContent=P4.stats.population+' 只';
    document.getElementById('ending-breakdown').textContent='带回 '+P4.stats.survivors+' 只 ＋ 孵化 '+P4.stats.hatched+' 只';
    document.getElementById('ending-duration').textContent='这一程 · '+Math.floor(elapsed/60)+' 分 '+elapsed%60+' 秒';
    document.getElementById('ending-badge').hidden=!P4.stats.narrow;
  }
  function updatePhase4(dt) {
    P4.clock+=dt;P4.beatClock+=dt;P4.blend=Math.min(1,P4.blend+dt/4.8);
    if(P4.blend===1)ascensionBackdrop=null;
    var now=performance.now()/1000;
    var palms=ascensionHands(now),active=palms.length>0;
    P4.missingFor=active?0:P4.missingFor+dt;
    P4.cooldown=Math.max(0,P4.cooldown-dt);
    if(P4.beat<=2&&P4.waves<4&&dt>0){
      updateAscensionPush(palms,dt,now);
      P4.charge+=( (P4.armed?.48+ascensionTide()*.52:0)-P4.charge)*(1-Math.exp(-dt*4.5));
    }else if(P4.beat===3&&dt>0){
      var high=palms.some(function(palm){
        var holding=P4.finalHold>0;
        return now-palm.at<=.24&&(palm.y<=(holding?.62:.58)||
          palm.chargeBase-palm.y>=clamp(palm.size*(holding?.44:.60),.041,.069));
      });
      if(high){P4.lastHigh=P4.clock;P4.finalHold+=dt;}
      else if(P4.clock-P4.lastHigh>.32)P4.finalHold=Math.max(0,P4.finalHold-dt*1.35);
      if(P4.finalHold>=P4_PALM_HOLD)finishAscension('hands');
    }
    var oldX=P4.camera.x,oldY=P4.camera.y,latest=P4.packets[P4.waves-1];
    var rise=latest?easeOutCubic(clamp((P4.clock-latest.sentAt)/P4_WAVES[P4.waves-1].duration,0,1)):0;
    var height=latest?(P4.waves-1+rise)/4:0;
    P4.ascent+=(height-P4.ascent)*(1-Math.exp(-dt*.83));
    P4.camera.x+=(900-P4.camera.x)*(1-Math.exp(-dt*.5));
    P4.camera.y+=(P4.startCamera.y-P4.ascent*520-P4.camera.y)*(1-Math.exp(-dt*.7));
    P4.nest.x+=(900-P4.nest.x)*(1-Math.exp(-dt*.8));
    P4.nest.y=P4.startNest.y+(P4.camera.y-P4.startCamera.y);
    var seaGlow=P4.camera.y+(ascensionHorizon()-H*.47)/p2Unit()-18;
    var focusY=P4.beat>=3?seaGlow:P4.nest.y-P4.charge*16;
    P4.leader.x=P4.nest.x;P4.leader.y+=(focusY-P4.leader.y)*(1-Math.exp(-dt*3.2));
    P4.frameShift={x:(oldX-P4.camera.x)*p2Unit(),y:(oldY-P4.camera.y)*p2Unit()+dt*P4.ascent*9*p2Unit()};
    spirits.forEach(function(s){updateAscensionSpirit(s,dt);});
    P4.packets.forEach(function(packet,index){
      if(packet.arrivedAt===null&&packet.remaining===0&&P4.clock-packet.sentAt>=P4_WAVES[index].duration*.76){
        packet.arrivedAt=P4.clock;P4.arrived++;
      }
    });
    if(P4.beat===2&&P4.arrived===4)setAscensionBeat(3);
    sampleAscensionMic();
    if(P4.beat===3&&P4.pendingClapUntil>performance.now()/1000&&P4.beatClock>.3)finishAscension('clap');
    if(P4.beat<4)P4.surface=.44*easeInOutCubic(clamp((P4.ascent-.36)/.64,0,1));
    if(P4.beat===4){
      P4.surface=lerp(P4.finaleSurface,1,easeInOutCubic(clamp(P4.beatClock/3.6,0,1)));
      if(P4.beatClock>4.2){
        document.getElementById('journey-ending').hidden=false;
        document.getElementById('bloom-sound').hidden=true;document.body.dataset.ending='true';
      }
      if(P4.beatClock>28){resetAll();return;}
    }else updateAscensionHud(active);
  }
  function updateAscensionHud(active) {
    var cue,progress='送出 '+P4.waves+' / 4 · 抵达 '+P4.arrived+' / 4';
    var ready=P4.blend>=P4_INPUT_BLEND;
    if(P4.beat===1){cue=active?'已看到掌心，轻轻抬手送光':'轻轻抬起一只手，送第一群光灵回家';}
    else if(P4.beat===2){
      var tide=P4.waves===1||P4.waves===2,last=P4.packets[P4.waves-1];
      cue=P4.waves===4?'看最后一群光灵游向海面':
        !P4.armed?'把手放松一点，再轻轻向上送':
        tide?(ascensionTide()>=.76?'浪头到了，轻轻上推':'轻轻上推送光，也可以等浪头抬起'):
        '轻轻上推，送最后一群光灵回家';
      if(P4.clock-last.sentAt<.75)
        cue=last.boosted?'赶上浪头，光群借潮上升':['','第一波微光已送出','第二波微光已送出','第三波微光已送出','最后一波微光已送出'][P4.waves];
    }else{
      cue=ascentMic.status==='ready'?'举掌停留片刻，或拍一下手，点亮海面':'举起一只手，停留片刻点亮海面';
    }
    if(!ready)cue='微光随余浪向上，海水渐渐明亮';
    else if(!active&&P4.missingFor>.72&&P4.waves<4)cue='让掌心进入摄像头范围，或点击送出微光';
    if(herdCue.textContent!==cue)herdCue.textContent=cue;
    if(herdProgress.textContent!==progress)herdProgress.textContent=progress;
    var sinceSend=P4.waves?P4.clock-P4.packets[P4.waves-1].sentAt:P4.clock;
    ascensionAction.hidden=P4.beat!==3&&!(ready&&P4.waves<4&&(P4.missingFor>.72||sinceSend>2.8));
    ascensionHold.hidden=P4.beat!==3;
    ascensionHold.value=clamp(P4.finalHold/P4_PALM_HOLD,0,1);
    var action=P4.beat===3?'点亮海面':'送出微光';
    if(ascensionContinue.textContent!==action)ascensionContinue.textContent=action;
  }

  function drawAscensionPlate(key,opacity,depth) {
    if(opacity<=.001)return;
    var image=P4Art.images[key],u=p2Unit(),horizon=ascensionHorizon();
    var scale=Math.max(W/image.width,H/image.height),w=image.width*scale,h=image.height*scale;
    var y=(H-h)*.26;
    if(key==='surface'){
      // Anchor the painted waterline to the same horizon used by arriving spirits.
      var line=.504;
      scale=Math.max(scale,horizon/(image.height*line),(H-horizon)/(image.height*(1-line)));
      w=image.width*scale;h=image.height*scale;y=horizon-h*line;
    }else if(depth){
      w=W*(1.05+depth*.12);h=H*(1.05+depth*.1);
      if(W/H<.81&&key!=='far'){
        h=H*.78;
        w=Math.max(w,h*image.width/image.height*.61);
      }
      y=H-h+H*.015;
    }
    var dx=-(P4.camera.x-P4.startCamera.x)*u*depth;
    var dy=(P4.startCamera.y-P4.camera.y)*u*depth*(key==='far'?1.1:2.05);
    ctx.save();ctx.globalAlpha=opacity;ctx.drawImage(image,(W-w)/2+dx,y+dy,w,h);ctx.restore();
  }
  function drawAscensionEnvironment() {
    if(scene!==SCENE.ASCEND||!P4Art.ready)return;
    if(ascensionBackdrop&&P4.blend===0){ctx.drawImage(ascensionBackdrop,0,0,W,H);return;}
    drawAscensionPlate('base',1,0);
    var wash=ctx.createLinearGradient(0,0,0,H);
    wash.addColorStop(0,'rgba(76,115,173,.05)');
    wash.addColorStop(.55,'rgba(45,95,151,.24)');
    wash.addColorStop(1,'rgba(35,76,135,.46)');
    ctx.fillStyle=wash;ctx.fillRect(0,0,W,H);
    drawAscensionPlate('far',1-P4.ascent*.72,.22);
    drawAscensionPlate('mid',1-P4.ascent*.44,.57);
    drawAscensionPlate('front',1-P4.ascent,.87);
    drawAscensionPlate('surface',P4.surface,0);
    if(ascensionBackdrop){
      var blend=easeInOutCubic(P4.blend),zoom=1+blend*.05;
      ctx.save();ctx.globalAlpha=1-blend;
      ctx.drawImage(ascensionBackdrop,W*(1-zoom)/2,H*(1-zoom)*.25,W*zoom,H*zoom);ctx.restore();
    }
  }
  function updateAscensionInk(now) {
    if(P4.beat===4||now<nextAscensionInkAt)return;
    nextAscensionInkAt=now+180;
    var columns=80,rows=48,pixels=null,bounds=canvas.getBoundingClientRect();
    if(!bounds.width||!bounds.height)return;
    if(!ascensionInkReadBlocked){
      if(!ascensionInkSample){
        var sample=document.createElement('canvas');sample.width=columns;sample.height=rows;
        ascensionInkSample=sample.getContext('2d',{willReadFrequently:true});
      }
      try{
        var previous=ctx;
        ctx=ascensionInkSample;ctx.setTransform(columns/W,0,0,rows/H,0,0);
        try{drawAscensionEnvironment();}finally{ctx=previous;}
        pixels=ascensionInkSample.getImageData(0,0,columns,rows).data;
      }catch(_){ascensionInkReadBlocked=true;}
    }
    function linear(value){
      var srgb=value/255;
      return srgb<=.04045?srgb/12.92:Math.pow((srgb+.055)/1.055,2.4);
    }
    ascensionInkTargets.forEach(function(target){
      var rect=target.getBoundingClientRect();
      if(!rect.width||!rect.height)return;
      var light;
      if(pixels){
        var x0=clamp(Math.floor((rect.left-bounds.left)*columns/bounds.width),0,columns-1);
        var y0=clamp(Math.floor((rect.top-bounds.top)*rows/bounds.height),0,rows-1);
        var x1=clamp(Math.ceil((rect.right-bounds.left)*columns/bounds.width),x0+1,columns);
        var y1=clamp(Math.ceil((rect.bottom-bounds.top)*rows/bounds.height),y0+1,rows);
        var luminance=0;
        for(var y=y0;y<y1;y++)for(var x=x0;x<x1;x++){
          var i=(y*columns+x)*4;
          luminance+=.2126*linear(pixels[i])+.7152*linear(pixels[i+1])+.0722*linear(pixels[i+2]);
        }
        // 两个阈值留出缓冲，避免视差经过明暗交界时文字反复跳色。
        var threshold=target.dataset.ascensionInk==='light'?.225:.185;
        light=luminance/((x1-x0)*(y1-y0))<threshold;
      }else{
        var atBottom=rect.top>=bounds.top+bounds.height*.65;
        light=atBottom&&(P4.blend<.48||(rect.left<bounds.left+bounds.width*.15&&P4.ascent<.5));
      }
      var ink=light?'light':'dark';
      if(target.dataset.ascensionInk!==ink)target.dataset.ascensionInk=ink;
    });
  }
  function drawAscensionReflections(p,fade) {
    var surface=p.drawingContext,y=ascensionHorizon(),u=p2Unit();
    surface.save();
    P4.packets.forEach(function(packet,index){
      if(packet.arrivedAt===null)return;
      var profile=P4_WAVES[index],x=W*profile.landing,age=P4.clock-packet.arrivedAt;
      var awake=clamp(age/.55,0,1),pulse=Math.sin(Math.min(1,age/1.4)*Math.PI);
      var span=(.058+index*.012)*W*(.82+awake*.18);
      var tint=packet.warm?mixRgb(profile.color,[255,221,166],.54):profile.color;
      if(!awake)return;
      surface.save();surface.translate(x,y+6*u);surface.scale(span,Math.max(8,(15+index*4)*u));
      var reflection=surface.createRadialGradient(0,0,0,0,0,1);
      reflection.addColorStop(0,rgbaStr(tint,.71));
      reflection.addColorStop(.28,rgbaStr(tint,.44));
      reflection.addColorStop(1,rgbaStr(tint,0));
      surface.fillStyle=reflection;surface.globalAlpha=fade*awake*(.68+.32*pulse);
      surface.fillRect(-1,-1,2,2);surface.restore();
      for(var i=0;i<17;i++){
        var sway=Math.sin(i*13.37+index),drift=.46+.20*Math.sin(i*2.13+P4.clock);
        var dotX=x+sway*span*drift,dotY=y+u*(3+i%5*(2.35+Math.sin(P4.clock+i)));
        surface.fillStyle=rgbaStr(tint,1);
        surface.globalAlpha=awake*fade*(.28+.45*(.5+.5*Math.sin(P4.clock*3+i)));
        surface.beginPath();surface.arc(dotX,dotY,(i%4===0?2.1:1.15)*Math.max(.55,u),0,Math.PI*2);surface.fill();
      }
    });
    surface.restore();
  }
  function drawAscensionEffects() {
    if(scene!==SCENE.ASCEND||!bloomP5)return;
    var scale=Math.min(1,1100/Math.max(W,H)),fw=Math.max(1,Math.round(W*scale)),fh=Math.max(1,Math.round(H*scale));
    if(!bloomFx||bloomFx.width!==fw||bloomFx.height!==fh){
      if(bloomFx)bloomFx.remove();bloomFx=bloomP5.createGraphics(fw,fh);bloomFx.pixelDensity(1);
    }
    var p=bloomFx,u=p2Unit(),fade=easeInOutCubic(P4.blend);
    var center=ascensionScreen(P4.nest.x,P4.nest.y),tide=ascensionTide();
    p.clear();p.push();p.scale(scale);p.blendMode(bloomP5.ADD);
    var water=p.drawingContext,time=P4.clock,vertical=clamp(P4.blend*1.6,0,1);
    water.save();water.fillStyle='#e8fbff';
    P4.motes.forEach(function(mote,i){
      var travel=(mote.y+time*mote.rate*(1+P4.ascent*.35))%1;
      var xFlow=(mote.x+time*.038)%1;
      var x=lerp(xFlow,mote.x,vertical)*W+Math.sin(travel*6.3+time*.8+mote.phase)*(16+tide*24)*u;
      var y=H*(1-travel)+Math.sin(mote.phase+time*.73)*19*u;
      var edge=clamp(Math.min(travel,1-travel)*8,0,1);
      water.globalAlpha=mote.alpha*edge*fade*(1-P4.surface*.53);
      water.beginPath();water.arc(x,y,Math.max(.53,mote.size*u),0,Math.PI*2);water.fill();
      if(P4.beat<=2&&P4.waves<4&&P4.armed&&i<75){
        var travelUp=(mote.y+time*(.24+.24*tide))%1;
        var gatherX=center.x+(mote.x-.5)*(100+tide*36)*u*(1-travelUp*.56)+Math.sin(mote.phase+time*2)*11*u;
        var gatherY=center.y+(35-travelUp*(68+tide*106))*u;
        water.globalAlpha=fade*mote.alpha*Math.sin(travelUp*Math.PI)*(.62+.38*tide);
        water.beginPath();water.arc(gatherX,gatherY,Math.max(.64,mote.size*u*1.07),0,Math.PI*2);water.fill();
      }
    });
    water.restore();
    drawAscensionReflections(p,fade);
    if(P4.beat<=2&&P4.waves<4&&P4.blend>=P4_INPUT_BLEND){
      var now=performance.now()/1000;
      water.save();water.globalCompositeOperation='source-over';
      P4.hands.forEach(function(palm){
        var opacity=clamp(1-(now-palm.at)/P4_TRACK_FRESH,0,1);
        if(opacity===0)return;
        var x=clamp(palm.x,.025,.975)*W,y=clamp(palm.y,.035,.965)*H,r=Math.max(5,8*u);
        water.globalAlpha=.56*opacity;water.strokeStyle='#255172';
        water.lineWidth=Math.max(1,1.4*u);water.beginPath();water.arc(x,y,r,0,Math.PI*2);water.stroke();
        water.fillStyle=palm.needsReturn?'#daeaf3':'#e6fff2';
        water.beginPath();water.arc(x,y,r*.36,0,Math.PI*2);water.fill();
      });
      water.restore();
    }
    if(P4.beat===3){
      var t=clamp(P4.finalHold/P4_PALM_HOLD,0,1),x=W/2,y=ascensionHorizon()-19*u;
      drawBloomAura(p,x,y,(15+t*48)*u,[255,226,177],(38+t*80)*fade);
      p.noStroke();p.fill(255,233,191,110*fade);
      for(var i=0;i<Math.floor(t*16);i++){
        var angle=-Math.PI/2+i/16*Math.PI*2;
        p.circle(x+Math.cos(angle)*32*u,y+Math.sin(angle)*24*u,3.7*u);
      }
    }
    if(P4.beat===4&&P4.beatClock<3){
      var age=P4.beatClock,burst=Math.sin(clamp(age/3,0,1)*Math.PI);
      p.noFill();p.stroke(255,240,207,94*burst);p.strokeWeight(Math.max(.7,u));
      p.ellipse(W/2,ascensionHorizon(),(44+age*440)*u,(10+age*33)*u);
    }
    p.pop();ctx.save();ctx.drawImage(bloomFx.canvas,0,0,W,H);ctx.restore();
  }
  function drawAscensionFinalOverlay() {
    if(scene!==SCENE.ASCEND||P4.beat!==4)return;
    var age=P4.beatClock,flash=Math.pow(Math.sin(clamp(age/2.2,0,1)*Math.PI),2)*.21;
    if(flash>.001){ctx.save();ctx.fillStyle=rgbaStr([255,248,231],flash);ctx.fillRect(0,0,W,H);ctx.restore();}
    if(age>25){
      var fade=easeInOutCubic(clamp((age-25)/3,0,1));
      ctx.save();ctx.fillStyle=rgbaStr([3,8,15],fade);ctx.fillRect(0,0,W,H);ctx.restore();
      document.getElementById('journey-ending').style.opacity=String(1-fade);
    }
  }
  function stopAscensionMic() {
    ascentMic.token++;
    if(ascentMic.stream)ascentMic.stream.getTracks().forEach(function(track){track.stop();});
    if(ascentMic.source){try{ascentMic.source.disconnect();}catch(_){} }
    if(ascentMic.analyser){try{ascentMic.analyser.disconnect();}catch(_){} }
    ascentMic.stream=null;ascentMic.context=null;ascentMic.source=null;ascentMic.analyser=null;ascentMic.samples=null;
    ascentMic.status='off';ascentMic.noise=.003;ascentMic.edgeNoise=.001;
    ascentMic.lastClap=-10;ascentMic.calibratedUntil=0;ascentMic.lastSampleAt=-10;ascentMic.feedbackUntil=0;
    document.getElementById('mic-feedback').hidden=true;
    var button=document.getElementById('ascension-mic');button.textContent='启用拍手';button.setAttribute('aria-pressed','false');
  }
  function showAscensionMicError() {
    stopAscensionMic();ascentMic.status='error';
    var button=document.getElementById('ascension-mic'),feedback=document.getElementById('mic-feedback');
    button.hidden=false;button.textContent='重试麦克风';
    feedback.hidden=false;feedback.textContent='麦克风未能启动，可用举掌或按钮点亮';
  }
  async function enableAscensionMic() {
    if(scene!==SCENE.ASCEND||P4.beat===4||ascentMic.status==='loading')return;
    if(ascentMic.status==='ready'){
      var activeContext=ascentMic.context;
      if(activeContext.state!=='running'){
        try{await activeContext.resume();}catch(_){}
      }
      if(ascentMic.context===activeContext)document.getElementById('ascension-mic').hidden=activeContext.state==='running';
      return;
    }
    var token=++ascentMic.token,button=document.getElementById('ascension-mic');
    ascentMic.status='loading';button.textContent='正在启用拍手…';
    button.hidden=true;document.getElementById('mic-feedback').hidden=false;
    document.getElementById('mic-feedback').textContent='请允许麦克风权限，启用拍手点亮';
    var audioContext=null,stream=null;
    try{
      prepareBloomAudio(true);
      if(!bloomAudio||!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)throw new Error('麦克风不可用');
      audioContext=bloomAudio;
      stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:false,autoGainControl:false},video:false});
      if(token!==ascentMic.token||scene!==SCENE.ASCEND||P4.beat===4){
        stream.getTracks().forEach(function(track){track.stop();});return;
      }
      audioContext.resume().catch(function(){});
      var analyser=audioContext.createAnalyser();
      analyser.fftSize=audioContext.sampleRate>128000?32768:audioContext.sampleRate>64000?16384:8192;
      var source=audioContext.createMediaStreamSource(stream);source.connect(analyser);
      ascentMic.stream=stream;ascentMic.context=audioContext;ascentMic.source=source;
      ascentMic.analyser=analyser;ascentMic.samples=new Float32Array(analyser.fftSize);
      ascentMic.status='ready';button.textContent='拍手终闪：开';button.setAttribute('aria-pressed','true');
      button.hidden=audioContext.state==='running';
      ascentMic.noise=.003;ascentMic.edgeNoise=.001;ascentMic.lastClap=-10;ascentMic.lastSampleAt=-10;
      ascentMic.sampleRate=audioContext.sampleRate;
      ascentMic.calibratedUntil=performance.now()/1000+.55;ascentMic.feedbackUntil=0;
      document.getElementById('mic-feedback').hidden=false;
      stream.getTracks().forEach(function(track){
        track.addEventListener('ended',function(){
          if(token===ascentMic.token)showAscensionMicError();
        },{once:true});
      });
    }catch(error){
      if(stream)stream.getTracks().forEach(function(track){track.stop();});
      if(token===ascentMic.token)showAscensionMicError();
    }
  }
  function detectClapTransient(samples,state,now) {
    // 重叠短窗保留拍手的峰值，用前后包络和高频能量区分瞬态与持续背景声。
    var rate=state.sampleRate||48000;
    var block=Math.round(rate*.005),step=Math.max(1,Math.floor(block/2));
    var edgeScale=Math.sqrt(rate/48000);
    var frames=[];
    for(var i=0;i+block<=samples.length;i+=step){
      var power=0,changes=0,localPeak=0;
      for(var j=i;j<i+block;j++){
        var value=samples[j],change=j>i?value-samples[j-1]:0;
        power+=value*value;changes+=change*change;localPeak=Math.max(localPeak,Math.abs(value));
      }
      frames.push({rms:Math.sqrt(power/block),edge:Math.sqrt(changes/block)*edgeScale,peak:localPeak});
    }
    if(frames.length<24)return false;
    var levels=frames.map(function(frame){return frame.rms;}).sort(function(a,b){return a-b;});
    var edges=frames.map(function(frame){return frame.edge;}).sort(function(a,b){return a-b;});
    var median=Math.floor(frames.length*.5),sceneNoise=levels[median],sceneEdge=edges[median];
    var edgeNoise=state.edgeNoise||.001;
    var calibrating=now<state.calibratedUntil;
    var floor=Math.max(.0009,lerp(state.noise,sceneNoise,.62));
    var edgeFloor=Math.max(.0006,lerp(edgeNoise,sceneEdge,.58));
    var detected=false;
    if(!calibrating&&now-state.lastClap>.62){
      for(var k=9;k<frames.length-12;k++){
        var pulse=frames[k],lead=0,tail=0;
        if(pulse.peak<Math.max(.0095,floor*2.85,pulse.rms*1.65)||
           pulse.edge<Math.max(.0016,edgeFloor*1.52,pulse.rms*.37))continue;
        for(var n=4;n<=9;n++)lead+=frames[k-n].rms/6;
        for(var n=6;n<=12;n++)tail+=frames[k+n].edge/7;
        if(pulse.rms>=Math.max(.0023,lead*1.37+.0004,floor*1.22)&&
           pulse.edge>=tail*1.44+.0004){detected=true;break;}
      }
    }
    state.noise=clamp(lerp(state.noise,sceneNoise,calibrating||sceneNoise>state.noise?.3:.12),.0008,.20);
    state.edgeNoise=clamp(lerp(edgeNoise,sceneEdge,calibrating||sceneEdge>edgeNoise?.3:.12),.0004,.22);
    if(detected)state.lastClap=now;
    return detected;
  }
  function sampleAscensionMic() {
    if(ascentMic.status!=='ready'||!ascentMic.analyser||P4.beat===4)return;
    var now=performance.now()/1000;
    if(now-ascentMic.lastSampleAt<.045)return;
    ascentMic.lastSampleAt=now;
    var feedback=document.getElementById('mic-feedback'),button=document.getElementById('ascension-mic');
    if(ascentMic.context.state!=='running'){
      feedback.textContent='浏览器暂停了麦克风，可点击恢复';button.textContent='恢复麦克风';button.hidden=false;return;
    }
    button.hidden=true;
    ascentMic.analyser.getFloatTimeDomainData(ascentMic.samples);
    if(detectClapTransient(ascentMic.samples,ascentMic,now)){
      ascentMic.feedbackUntil=now+1.5;
      if(P4.beat===3)P4.pendingClapUntil=now+2;
    }
    if(now<ascentMic.calibratedUntil)feedback.textContent='正在适应环境声，请稍等片刻';
    else if(now<ascentMic.feedbackUntil)feedback.textContent=P4.beat===3?'已识别拍手，正在点亮海面':'已识别拍手 · 四波抵达后可点亮海面';
    else feedback.textContent=P4.beat===3?'拍手已启用 · 拍一下点亮海面':'拍手已启用 · 光灵抵达后可点亮海面';
  }

  function updatePhase1(dt) {
    P1.beatClock += dt;
    var tp = phase1Target();
    for (var i = 0; i < spirits.length; i++) {
      var s = spirits[i];
      if (s.mode === "hero" && s.heroState) updateHeroSpirit(s,dt,tp);
      else updateFlockSpirit(s,dt,tp);
    }
    if (P1.beat === 2) updateBeat2(dt, tp);
    else if (P1.beat === 3) updateBeat3();
    var site=P1.sites[P1.siteIndex],follow=1-Math.exp(-dt*2.7);
    P1.sites.forEach(function(entry,i){
      var target=0;
      if(P1.beat===2&&entry===site)target=entry.active?.45:1;
      else if(site&&i===P1.siteIndex+1&&site.active&&site.time>.32)target=.48;
      entry.cue=lerp(entry.cue,target,follow);
    });
    if(scene===SCENE.AWAKEN)updatePhase1Hud(tp);
  }

  /* ---------- 角落极简手势图标（无文字教学，方案 4.3） ---------- */
  function drawGestureIcon(nowS) {
    var icon=P2.icon;
    if (!icon) return;
    var x = 44, y = H - 56, r = 13;
    var pulse = 0.28 + 0.16 * Math.sin(nowS * 3);
    ctx.save();
    ctx.strokeStyle = "rgba(191, 217, 232," + pulse.toFixed(3) + ")";
    ctx.fillStyle = "rgba(191, 217, 232," + pulse.toFixed(3) + ")";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    if (icon === "gather") {
      for (var i = -2; i <= 2; i++) {          // 张开的手：五指放射 + 掌弧
        var a = -Math.PI / 2 + i * 0.38;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * 5.5, y + Math.sin(a) * 5.5);
        ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(x, y + 4.5, 5, 0, Math.PI); ctx.stroke();
    } else if (icon === "pinch") {
      // 捏合：拇指与食指两弧相对（掠食者教学）
      var gap2 = 4 + Math.sin(nowS * 3) * 1.5;               // 一开一合的提示动效
      ctx.beginPath(); ctx.arc(x - gap2, y, 5, -Math.PI / 2, Math.PI / 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(x + gap2, y, 5, Math.PI / 2, Math.PI * 1.5); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill();  // 握拳：实心点
    }
    ctx.restore();
  }

  /* ============================================
     手势识别（MediaPipe GestureRecognizer · CDN 库引用）

     运行时通过 CDN 动态 import 引入（库引用不占三文件约束，方案 7.2），
     模型文件 gesture_recognizer.task 为本地数据文件，与三文件并列放置。
     多 CDN 依次回退，防演示现场单一 CDN 被墙/抽风。

     捏合判定（方案 4.1 / 4.2）：
       距离比 = 拇指尖(4)与食指尖(8)距离 ÷ 手尺度（腕0 → 中指根9），尺度无关；
       双阈值迟滞——进入 < 0.32、退出 > 0.48，临界不抖动；
       保持 ≥ 0.22 秒才触发一次"捏合"意图，松开后才可再次触发。
     光晕光标（方案 4.3）：
       掌心 = 腕(0)与四指根(5/9/13/17)均值；前置摄像头镜像翻转 x（方案 8.3）；
       EMA 平滑，速度快时弱平滑、慢时强平滑（方案 4.2）。
     ============================================ */
  var MP_VERSION = "0.10.14";
  var MP_CDNS = [
    "https://unpkg.com/@mediapipe/tasks-vision@" + MP_VERSION,
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@" + MP_VERSION
  ];
  var hand = {
    status: "idle",        // idle | loading | ready | error
    recognizer: null,
    video: null,
    lastDetectAt: 0,       // 上次检测时刻（毫秒，用于节流）
    lastSeenAt: -10,       // 上次看到手的时刻（秒，真实时钟）
    present: false,        // 当前是否有手在画面中
    category: "Neutral",   // 分类器稳定输出（Gather/Disperse/…）
    catPending: "Neutral", // 类别稳定滤波的候选值
    catCount: 0,
    debugCategory: null,   // 调试注入的手势类别（__abyss.setCategory）
    debugLock: false,      // 调试锁定：合成注入接管，忽略真实检测结果（__abyss.lock）
    cursor: { x: 0, y: 0, alpha: 0, seen: false, speed: 0, px: 0, py: 0 },
    pinch: { active: false, since: 0, ratio: 1, fired: false }
  };
  var PINCH_ENTER = 0.32;      // 捏合进入阈值（距离比）
  var PINCH_EXIT = 0.48;       // 捏合退出阈值（迟滞）
  var PINCH_HOLD = 0.22;       // 捏合保持时长（秒）
  var DETECT_INTERVAL = 66;    // 检测节流 ~15fps（方案 7.5），渲染层平滑补足流畅度
  var HAND_LOST_AFTER = 0.25;  // 手消失判定宽限（秒），避免单帧丢失就打断捏合

  // 依次尝试各 CDN，返回第一个可用的 MediaPipe vision 模块与 wasm 文件集
  function loadVision() {
    var chain = Promise.reject();
    MP_CDNS.forEach(function (base) {
      chain = chain.catch(function () {
        return import(base + "/vision_bundle.mjs").then(function (vision) {
          return vision.FilesetResolver.forVisionTasks(base + "/wasm").then(function (fileset) {
            return { vision: vision, fileset: fileset };
          });
        });
      });
    });
    return chain;
  }

  function initHandTracking() {
    if (hand.status !== "idle") return;
    hand.status = "loading";
    (async function () {
      var mp = await loadVision();
      var vision = mp.vision, fileset = mp.fileset;

      // 优先 GPU，失败自动回退 CPU（老机器 / 无显卡环境）
      var options = {
        runningMode: "VIDEO",
        numHands: 1              // 开场仪式单手即可；阶段三入场后调为双手
      };
      try {
        hand.recognizer = await vision.GestureRecognizer.createFromOptions(fileset, Object.assign({
          baseOptions: { modelAssetPath: "gesture_recognizer.task", delegate: "GPU" }
        }, options));
      } catch (e) {
        hand.recognizer = await vision.GestureRecognizer.createFromOptions(fileset, Object.assign({
          baseOptions: { modelAssetPath: "gesture_recognizer.task" }
        }, options));
      }

      // 低分辨率检测流 320×240（方案 7.3）
      var stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 320, height: 240, facingMode: "user" },
        audio: false
      });
      var v = document.createElement("video");
      v.muted = true;
      v.playsInline = true;
      v.srcObject = stream;
      await v.play();
      hand.video = v;
      hand.status = "ready";
      document.getElementById("camera-status").hidden = true;
    })().catch(function (err) {
      hand.status = "error";
      document.getElementById("camera-message").textContent = "摄像头启动未完成：" + err.name + " · " + err.message;
      document.getElementById("camera-retry").hidden = false;
      document.getElementById("camera-status").hidden = false;
      console.warn("手势识别不可用，降级为点击点亮：", err);
      if (hintEl) hintEl.textContent = "摄像头不可用 · 点击画面点亮火种";
    });
  }

  function handLandmarkCenter(lm) {
    return {x:1-(lm[0].x+lm[5].x+lm[9].x+lm[13].x+lm[17].x)/5,
      y:(lm[0].y+lm[5].y+lm[9].y+lm[13].y+lm[17].y)/5};
  }

  // 每帧调用（内部节流）：把视频帧喂给识别器
  function detectHand(nowMs) {
    if (hand.status !== "ready") return;
    if (hand.debugLock) return;   // 【临时调试】合成注入接管期间忽略真实检测结果
    var v = hand.video;
    if (!v || v.readyState < 2 || v.videoWidth === 0) return;
    if (nowMs - hand.lastDetectAt < (scene===SCENE.ASCEND?45:DETECT_INTERVAL)) return;
    if(scene===SCENE.ASCEND&&v.currentTime===hand.lastVideoStamp)return;
    hand.lastDetectAt = nowMs;
    hand.lastVideoStamp=v.currentTime;

    var res;
    try {
      res = hand.recognizer.recognizeForVideo(v, Math.round(nowMs));
    } catch (e) { return; }

    if (res.landmarks && res.landmarks.length > 0) {
      var primary=0,nowS=nowMs/1000,charging=scene===SCENE.BLOOM&&P3.beat===1;
      var dualScene=scene===SCENE.BLOOM||scene===SCENE.ASCEND;
      var palms=dualScene?res.landmarks.map(handLandmarkCenter):[];
      if(palms.length>1&&hand.cursor.seen){
        var distances=palms.map(function(palm){
          return Math.hypot(palm.x*W-hand.cursor.x,palm.y*H-hand.cursor.y);
        });
        if(distances[1]<distances[0])primary=1;
      }
      if(charging&&palms.length===1&&bloomSecondaryPalm()){
        var x=palms[0].x*W,y=palms[0].y*H,second=hand.secondary;
        var distance=Math.hypot(x-second.x,y-second.y);
        if(distance<Math.min(W,H)*.15&&distance<Math.hypot(x-hand.cursor.x,y-hand.cursor.y)){
          // 主手漏检一两帧时，保住火种位置；主手确实离开后才回到单手。
          if(nowS-hand.lastSeenAt<.23){
            second.x=x;second.y=y;second.at=nowS;
            return;
          }
          hand.secondary=null;
        }
      }
      if (res.gestures && res.gestures[primary] && res.gestures[primary][0]) {
        // 类别稳定滤波：连续 2 次一致才采纳，防止单帧跳变（方案 4.2 防抖）
        var cat = res.gestures[primary][0].categoryName;         // Gather / Disperse / …
        if (cat === hand.catPending) hand.catCount++;
        else { hand.catPending = cat; hand.catCount = 1; }
        if (hand.catCount >= 2) hand.category = cat;
      }
      processLandmarks(res.landmarks[primary],nowS);
      if(palms.length>1){
        var landmarks=res.landmarks[1-primary],center=palms[1-primary];
        hand.secondary={x:center.x*W,y:center.y*H,at:hand.lastSeenAt,
          size:Math.hypot(landmarks[0].x-landmarks[9].x,landmarks[0].y-landmarks[9].y)};
      }else if(!charging)hand.secondary=null;
    }
    // （手离开的清理由 tick 按真实时钟统一执行，真实/合成注入一致）
  }

  // 节拍层读取当前手势意图：调试注入优先，其次分类器稳定输出
  function currentGesture() {
    if (hand.debugCategory) return hand.debugCategory;
    return hand.present ? hand.category : "Neutral";
  }

  function normalizeBloomGesture(category) {
    if(category==='Gather'||category==='Open_Palm')return 'Gather';
    if(category==='Disperse'||category==='Closed_Fist')return 'Disperse';
    return 'Neutral';
  }
  function palmGestureFromLandmarks(lm) {
    if(!lm||lm.length<21)return 'Neutral';
    function distance(a,b){return Math.hypot(lm[a].x-lm[b].x,lm[a].y-lm[b].y,(lm[a].z||0)-(lm[b].z||0));}
    var open=0,closed=0;
    // 不依赖拇指位置，左右手、旋转手掌均使用指尖到腕部的相对距离。
    [[5,6,8],[9,10,12],[13,14,16],[17,18,20]].forEach(function(f){
      var tip=distance(f[2],0),joint=distance(f[1],0);
      if(tip>joint*1.16&&distance(f[2],f[0])>distance(f[1],f[0])*1.35)open++;
      else if(tip<joint*1.08)closed++;
    });
    return open>=3?'Gather':closed>=3?'Disperse':'Neutral';
  }
  function bloomGesture() {
    if(hand.debugCategory)return normalizeBloomGesture(hand.debugCategory);
    if(!hand.present)return 'Neutral';
    if(hand.poseCount>=2&&performance.now()/1000-hand.poseAt<.25&&hand.poseGesture!=='Neutral')return hand.poseGesture;
    return normalizeBloomGesture(hand.category);
  }

  // 关键点处理：光晕光标跟随 + 捏合状态机（真实检测与调试注入共用）
  function processLandmarks(lm, nowS) {
    hand.present = true;
    hand.lastSeenAt = (typeof performance !== "undefined" ? performance.now() : Date.now()) / 1000;
    var pose=palmGestureFromLandmarks(lm);
    hand.poseCount=pose===hand.poseGesture&&hand.lastSeenAt-(hand.poseAt||0)<.25?(hand.poseCount||0)+1:1;
    hand.poseGesture=pose;hand.poseAt=hand.lastSeenAt;

    // 掌心位置（镜像翻转），EMA 平滑
    var palm=handLandmarkCenter(lm);
    var tx=palm.x*W,ty=palm.y*H;
    var c = hand.cursor;
    if (!c.seen) { c.x = tx; c.y = ty; c.seen = true; }
    var dx = tx - c.x, dy = ty - c.y;
    var k = Math.sqrt(dx * dx + dy * dy) > 60 ? 0.55 : 0.30;   // 快动作弱平滑
    c.x += dx * k;
    c.y += dy * k;
    c.alpha = Math.min(c.alpha + 0.08, 1);

    // 捏合距离比（尺度无关）
    var scale = Math.hypot(lm[0].x - lm[9].x, lm[0].y - lm[9].y) || 1e-6;
    if(scene===SCENE.ASCEND)P4.palm={x:palm.x,y:palm.y,size:scale,at:hand.lastSeenAt};
    var ratio = Math.hypot(lm[4].x - lm[8].x, lm[4].y - lm[8].y) / scale;
    var p = hand.pinch;
    p.ratio = ratio;
    if (!p.active && ratio < PINCH_ENTER) {
      p.active = true;
      p.since = nowS;
      p.fired = false;
    } else if (p.active && ratio > PINCH_EXIT) {
      p.active = false;
    }
    // 保持足够时长 → 触发一次捏合意图（本节拍用于点亮火种）
    if (p.active && !p.fired && nowS - p.since >= PINCH_HOLD) {
      p.fired = true;
      onPinch();
    }
  }

  var pendingIgnite = false;   // 下潜期间的捏合先记一笔，进入仪式场景即补点亮

  function onPinch() {
    if (scene === SCENE.RITUAL) ignite();
    else if (scene === SCENE.DIVING) pendingIgnite = true;
    // 后续节拍在这里扩展：捏合收缩避险 / 捏合蓄力弹出诱饵光球
  }

  /* 光晕光标绘制：手 = 一团呼吸的光晕；捏合时收缩变暖，并显示保持进度弧。
     阶段一/二中不绘制——火种已直接成为掌心光晕（drawEmberLayer 承担）。 */
  function drawHandCursor(nowS) {
    if (scene === SCENE.AWAKEN || scene === SCENE.HERD || scene === SCENE.BLOOM || scene===SCENE.ASCEND) return;
    var c = hand.cursor;
    if (c.alpha < 0.02) return;
    var pinching = hand.pinch.active;
    var breathe = 0.5 + 0.5 * Math.sin(nowS * 2.2);
    var r = Math.min(W, H) * (pinching ? 0.026 : 0.042) * (0.92 + 0.08 * breathe);
    var a = c.alpha * (pinching ? 0.5 : 0.3);
    var col = pinching ? "255, 243, 214" : "190, 220, 248";   // 捏合时由冷转暖（即时确认）

    ctx.globalCompositeOperation = "lighter";
    var g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r * 2.2);
    g.addColorStop(0, "rgba(" + col + "," + a.toFixed(3) + ")");
    g.addColorStop(0.4, "rgba(" + col + "," + (a * 0.35).toFixed(3) + ")");
    g.addColorStop(1, "rgba(" + col + ",0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(c.x, c.y, r * 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(" + col + "," + Math.min(a * 1.6, 1).toFixed(3) + ")";
    ctx.beginPath();
    ctx.arc(c.x, c.y, r * 0.32, 0, Math.PI * 2);
    ctx.fill();

    // 捏合保持进度弧：转满一圈即触发
    if (pinching) {
      var prog = clamp((nowS - hand.pinch.since) / PINCH_HOLD, 0, 1);
      ctx.strokeStyle = "rgba(255, 243, 214," + (0.75 * c.alpha).toFixed(3) + ")";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(c.x, c.y, r * 1.15, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = "source-over";
  }

  /* ============================================
     场景推进
     ============================================ */
  var diveBtn = document.getElementById("dive-btn");
  var screenEl = document.querySelector(".screen");
  var hintEl = document.getElementById("pinch-hint");
  var hintShown = false;

  /* 背景音乐：首次点击 DIVE IN 时解锁，独立于阶段三的合成节拍声音。 */
  var bgm = document.getElementById("bgm");
  var bgmToggle = document.getElementById("bgm-toggle");
  var bgmEnabled = true;
  var bgmActivated = false;
  bgm.loop = true;
  bgm.volume = .32;
  try { bgmEnabled = localStorage.getItem("keeper-of-the-abyss:bgm") !== "off"; } catch (_) {}

  function syncBackgroundMusicButton() {
    bgmToggle.textContent = bgmEnabled ? "背景音乐：开" : "背景音乐：关";
    bgmToggle.setAttribute("aria-pressed", String(bgmEnabled));
    bgmToggle.setAttribute("aria-label", bgmEnabled ? "关闭背景音乐" : "开启背景音乐");
  }
  function playBackgroundMusic() {
    bgmActivated = true;
    if (!bgmEnabled || document.hidden) return;
    var attempt = bgm.play();
    if (attempt && attempt.catch) attempt.catch(function () { /* 下一次点击可重试，不中断游戏。 */ });
  }
  bgmToggle.addEventListener("click", function (event) {
    event.stopPropagation();
    bgmEnabled = !bgmEnabled;
    try { localStorage.setItem("keeper-of-the-abyss:bgm", bgmEnabled ? "on" : "off"); } catch (_) {}
    if (bgmEnabled) playBackgroundMusic(); else bgm.pause();
    syncBackgroundMusicButton();
  });
  diveBtn.addEventListener("click", playBackgroundMusic);
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) bgm.pause();
    else if (bgmActivated && bgmEnabled) playBackgroundMusic();
  });
  window.addEventListener("pagehide", function () { bgm.pause(); });
  window.addEventListener("pageshow", function () {
    if (bgmActivated && bgmEnabled) playBackgroundMusic();
  });
  syncBackgroundMusicButton();

  function startDive() {
    if (scene !== SCENE.TITLE) return;
    prepareBloomAudio(true);
    Journey.startedAt=performance.now()/1000;
    screenEl.classList.remove('returning');
    scene = SCENE.DIVING;
    sceneClock = 0;
    screenEl.classList.add("leaving");           // 标题组上飘淡出（CSS 动画）
    setTimeout(function () { screenEl.style.display = "none"; }, 2000);
    initHandTracking();                          // 借这次点击申请摄像头并加载模型（下潜的 3.4s 正好完成初始化）
    initPhase1Art();                             // 与摄像头并行加载，沿用现有 p5 实例。
    initPhase2Art();                             // 在下潜时准备地图，避开唤醒和转场动画。
  }

  function enterRitual() {
    scene = SCENE.RITUAL;
    sceneClock = 0;
    ember.alpha = 1;
    ember.gutterAt = 3.5 + Math.random() * 2;
    if (pendingIgnite) { pendingIgnite = false; ignite(); }   // 补点：下潜中已捏合
  }

  // 点亮（正式版由捏合手势触发；当前为调试点击触发）
  function ignite() {
    if (scene !== SCENE.RITUAL) return;
    scene = SCENE.IGNITING;
    sceneClock = 0;
    ember.lit = true;
    ember.sparks.length = 0;
    spawnIgniteBurst(emberPos());
    if (hintEl) hintEl.classList.remove("show");
  }

  // 调试重置：回到标题页
  function resetAll() {
    var wasEnding=scene===SCENE.ASCEND;
    stopAscensionMic();resetPhase4();Journey={startedAt:0,woken:0,completedAt:0};
    scene = SCENE.TITLE;
    sceneClock = 0;
    riseBias = 0;
    overlayA = 0;
    trailMode = false;
    morphT = 0;
    resetPhase1Art();
    ember.alpha = 0;
    ember.lit = false;
    ember.gutterT = -1;
    ember.scale = 1;
    ember.x = W / 2;
    ember.y = H * 0.47;
    ember.speed = 0;
    ember.sparks.length = 0;
    ember.rings.length = 0;
    ember.burst.length = 0;
    // 阶段一状态复位
    spirits.length = 0;
    heroSpirit = null;
    resetPhase1();
    resonanceFlash = 0;
    hand.debugCategory = null;
    pendingIgnite = false;
    // 阶段二状态复位，保留已解码纹理以便再次游玩。
    resetPhase2();resetPhase3();hand.secondary=null;
    document.getElementById("journey-status").hidden=true;
    document.getElementById('journey-message').textContent='旅程素材尚未加载完成，光群会在原处等候。';
    if(hand.recognizer)Promise.resolve(hand.recognizer.setOptions({numHands:1})).catch(function(){});
    // 沉睡光点补满（节拍 2 唤醒会消耗粒子）
    particles.length = 0;
    resize();
    hintShown = false;
    if (hintEl) hintEl.classList.remove("show");
    screenEl.classList.remove("leaving");
    screenEl.classList.toggle('returning',wasEnding);
    screenEl.style.display = "";
  }

  function updateDiving() {
    var p = clamp(sceneClock / DIVE_DURATION, 0, 1);
    var e = easeInOutCubic(p);
    overlayA = e * 0.94;                                  // 沉入近黑蓝
    riseBias = easeInCubic(clamp(p * 1.6, 0, 1)) * 170;   // 粒子上浮加速
    ember.alpha = clamp((sceneClock - EMBER_FADEIN_AT) / (DIVE_DURATION - EMBER_FADEIN_AT), 0, 1);
    if (p >= 1) enterRitual();
  }

  function updateRitual(dt) {
    // 上浮速度缓回 0，光点归于静谧（沉睡的光点）
    riseBias += (0 - riseBias) * Math.min(dt * 2, 1);
    // 1.4s 后显示捏合提示（开发期教学提示，接入手势后可删）
    if (!hintShown && sceneClock > 1.4 && hintEl) {
      hintEl.classList.add("show");
      hintShown = true;
    }
  }

  function updateIgniting() {
    if (sceneClock >= IGNITE_DURATION) {
      scene = SCENE.IGNITED;
      sceneClock = 0;
    }
  }

  /* ============================================
     主循环
     ============================================ */
  var last = 0;

  function drawTrailMask(x, y, radius, innerRatio) {
    if (radius <= 0 || x + radius < 0 || x - radius > W || y + radius < 0 || y - radius > H) return;
    var edge = ctx0.createRadialGradient(x, y, radius * innerRatio, x, y, radius);
    edge.addColorStop(0, "#fff");
    edge.addColorStop(1, "rgba(255,255,255,0)");
    ctx0.fillStyle = edge;
    ctx0.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  function limitTrailHistory(nowS) {
    // 主画布此时尚未绘制环境，可以暂时用来给旧拖尾做柔边遮罩。
    ctx0.save();
    ctx0.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);
    ctx0.globalCompositeOperation = "source-over";
    var shortSide = Math.min(W, H);
    if (ember.alpha >= .01) {
      var pos = emberPos();
      drawTrailMask(pos.x, pos.y + Math.sin(nowS * .6) * H * .002, shortSide * .092, .64);
    }
    for (var i = 0; i < spirits.length; i++) {
      var s = spirits[i];
      if (scene === SCENE.ASCEND && s.ascendAlpha <= .001) continue;
      var wake = clamp(s.bornT / .9, 0, 1);
      var pop = 1 + Math.sin(wake * Math.PI) * .45;
      var stretch = 1.38 + (scene === SCENE.ASCEND ? (s.ascendStretch || 0) * .9 : 0);
      var radius = shortSide * .0032 * s.size * pop * (12 + s.flash * 1.2) * stretch;
      drawTrailMask(s.x, s.y, radius, .66);
    }
    if (P2.lure) drawTrailMask(P2.lure.x, P2.lure.y, shortSide * .068, .72);
    ctx0.restore();

    tctx.save();
    tctx.globalCompositeOperation = "destination-in";
    tctx.drawImage(canvas, 0, 0, canvas.width / dpr, canvas.height / dpr);
    tctx.restore();
    ctx0.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);
  }

  function tick(now) {
    var dt = Math.min((now - last) / 1000, 0.05) * TIME_SCALE;
    last = now;
    sceneClock += dt;
    var nowS = now / 1000;

    if (scene === SCENE.DIVING) updateDiving();
    else if (scene === SCENE.RITUAL) updateRitual(dt);
    else if (scene === SCENE.IGNITING) updateIgniting();
    else if (scene === SCENE.IGNITED) {
      if (sceneClock > BEAT1_DELAY) startBeat1();     // 点亮稍歇，第一只光灵登场
    }
    else if (scene === SCENE.AWAKEN) updatePhase1(dt);
    else if (scene === SCENE.HERD) updatePhase2(dt, nowS);
    else if (scene === SCENE.BLOOM) updatePhase3(dt, nowS);
    else if(scene===SCENE.ASCEND)updatePhase4(dt);

    updateEmberLife(dt);   // 火种生命周期：缩小成灯芯 / 掌晕跟手与归中

    // 保留原有的发光累积和衰减，只软裁远离角色的旧光晕。
    if (trailMode) {
      var shift = scene===SCENE.ASCEND?P4.frameShift:scene === SCENE.BLOOM ? P3.frameShift : scene === SCENE.HERD ? P2.frameShift : { x: 0, y: 0 };
      if (Math.abs(shift.x) + Math.abs(shift.y) > .01) {
        tctx.drawImage(trailCv, 0, 0, trailCv.width, trailCv.height, shift.x, shift.y, W, H);
      }
      tctx.fillStyle = "rgba(0, 0, 0, 0.14)";
      tctx.fillRect(0, 0, W, H);
      if (resonanceFlash <= .01) limitTrailHistory(nowS);
    } else {
      tctx.clearRect(0, 0, W, H);
    }

    ctx = ctx0;
    ctx.clearRect(0, 0, W, H);                  // 标题页保持透明（露出 CSS 深海渐变）
    if (trailMode) {                            // 拖尾场景铺当前阶段底色
      var bgc = bgColor();
      ctx.fillStyle = "rgb(" + Math.round(bgc[0]) + "," + Math.round(bgc[1]) + "," + Math.round(bgc[2]) + ")";
      ctx.fillRect(0, 0, W, H);
    }

    // 牵引中心平滑跟随（标题页）
    if (mouse.active && scene === SCENE.TITLE) {
      mouse.x += (mouse.tx - mouse.x) * Math.min(dt * 6, 1);
      mouse.y += (mouse.ty - mouse.y) * Math.min(dt * 6, 1);
    }

    // 远景礁石海沟剪影（最底层视差，方案 5.5）
    drawPhase1Environment(dt);
    drawFarReefs();
    drawBloomFrame();
    drawAscensionEnvironment();
    if(scene===SCENE.ASCEND)updateAscensionInk(now);

    // 粒子层（沉睡光点 = 中景尘埃；阶段一中被逐个唤醒转化为光灵；
    // 阶段二随世界流速视差滚动，提供空间纵深参照）
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      var sway = (now / p.driftPeriod) * Math.PI * 2 + p.driftPhase;
      p.x += (p.vx + Math.cos(sway) * 3.0 - P2.scrollVX * p2Unit() * 0.45 * morphT) * dt;
      p.y += (p.vy - riseBias + Math.sin(sway) * 2.4) * dt + (scene === SCENE.HERD ? P2.frameShift.y * .45 : 0);

      if (mouse.active && scene === SCENE.TITLE) {
        var dx = mouse.x - p.x;
        var dy = mouse.y - p.y;
        var dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > 1 && dist < GATHER_RADIUS) {
          var pull = GATHER_PULL * (1 - dist / GATHER_RADIUS);
          pull *= pull / GATHER_PULL;
          p.x += (dx / dist) * pull * dt;
          p.y += (dy / dist) * pull * dt;
        }
      }

      if (p.x < -8) p.x = W + 8; else if (p.x > W + 8) p.x = -8;
      if (p.y < -8) p.y = H + 8; else if (p.y > H + 8) p.y = -8;

      // 水彩背景显现后，深渊覆盖仅用于压暗尘埃，避免把整幅背景盖黑。
      ctx.save();
      if (P1Art.visible && !trailMode) ctx.globalAlpha *= 1 - overlayA;
      drawParticle(p, now);
      ctx.restore();
    }

    // 深渊色覆盖层（仅转场期间；拖尾模式下底色由覆盖法收敛）
    if (!trailMode && !P1Art.visible && overlayA > 0.001) {
      ctx.fillStyle = rgbaStr(bgColor(), overlayA);
      ctx.fillRect(0, 0, W, H);
    }

    // 礁石实体与掠食者阴影（环境层，主画布锐利绘制）
    drawShadow(nowS);  // 黑影在岩壁后、水道内掠过。
    drawPhase1Waypoints();
    drawReefs(nowS);

    drawBloomEffects(nowS);
    drawAscensionEffects();

    // ===== 发光体层：切换到拖尾离屏层绘制（加色发光累积成光带） =====
    ctx = tctx;

    // 光灵层（加色发光）
    if (spirits.length > 0) {
      ctx.globalCompositeOperation = "lighter";
      for (var si = 0; si < spirits.length; si++) drawSpirit(spirits[si], nowS);
      ctx.globalCompositeOperation = "source-over";
    }

    // 火种层
    if (ember.alpha > 0.001) drawEmberLayer(nowS, dt);

    // 诱饵光球（最上层发光体）
    drawLure(nowS);

    // 首次共鸣：全屏冷白径向闪光（自牵引目标扩散）
    if (resonanceFlash > 0.01) {
      var tp0 = phase1Target();
      var fr0 = Math.max(W, H) * 0.8;
      var fg0 = ctx.createRadialGradient(tp0.x, tp0.y, 0, tp0.x, tp0.y, fr0);
      fg0.addColorStop(0, "rgba(232, 244, 255," + (resonanceFlash * 0.4).toFixed(3) + ")");
      fg0.addColorStop(1, "rgba(232, 244, 255, 0)");
      ctx.fillStyle = fg0;
      ctx.fillRect(0, 0, W, H);
      resonanceFlash = Math.max(resonanceFlash - dt * 0.7, 0);
    }

    // 光晕光标层（手部位置的角色化表达）
    drawHandCursor(nowS);

    // 拖尾层合成回主画布（黑底加色：只叠加光，不改变底色与环境）
    ctx = ctx0;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(trailCv, 0, 0, trailCv.width, trailCv.height, 0, 0, W, H);
    ctx.restore();

    // 角落极简手势图标（节拍 2 教学提示；阶段二掠食者捏合教学）
    drawPredatorWarning();
    drawAscensionFinalOverlay();
    if(scene===SCENE.HERD)drawGestureIcon(nowS);

    // 手势检测（内部节流 ~15fps）
    detectHand(now);

    // 采尘和分群均需兼容双手模式的检测间隔。
    var lostAfter=(scene===SCENE.BLOOM&&P3.beat<=2)||scene===SCENE.ASCEND ? .45 : HAND_LOST_AFTER;
    if (hand.present && now / 1000 - hand.lastSeenAt > lostAfter) {
      hand.present = false;
      hand.pinch.active = false;
      hand.pinch.fired = false;
      hand.category = "Neutral";
    }

    // 手不在画面时，光晕光标淡出；光标速度跟踪（受惊判定用）
    var hc = hand.cursor;
    if (!hand.present && hc.alpha > 0) hc.alpha = Math.max(hc.alpha - dt * 1.5, 0);
    var instV = dt > 0 ? Math.hypot(hc.x - hc.px, hc.y - hc.py) / dt : 0;
    hc.speed = lerp(hc.speed || 0, Math.min(instV, 3000), 0.25);
    hc.px = hc.x;
    hc.py = hc.y;

    requestAnimationFrame(tick);
  }

  function drawParticle(p, now) {
    var wave = 0.5 + 0.5 * Math.sin((now / p.period) * Math.PI * 2 + p.phase);
    var alpha = p.baseAlpha * (0.25 + 0.75 * wave);
    // 渲染管线拆分后背景光尘不再留拖尾，恢复全亮度（深海微光氛围）

    if (p.isBlue) {
      var haloR = p.radius * 4.5;
      var g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, haloR);
      g.addColorStop(0, "rgba(150, 205, 245," + (alpha * 0.28).toFixed(3) + ")");
      g.addColorStop(0.4, "rgba(150, 205, 245," + (alpha * 0.09).toFixed(3) + ")");
      g.addColorStop(1, "rgba(150, 205, 245, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, haloR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(190, 225, 250," + alpha.toFixed(3) + ")";
    } else {
      ctx.fillStyle = "rgba(226, 238, 250," + alpha.toFixed(3) + ")";
    }
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  /* ============================================
     事件
     ============================================ */
  window.addEventListener("resize", resize);

  window.addEventListener("mousemove", function (e) {
    mouse.tx = e.clientX;
    mouse.ty = e.clientY;
    if (!mouse.active) {
      mouse.x = mouse.tx;
      mouse.y = mouse.ty;
      mouse.active = true;
    }
  });
  document.addEventListener("mouseleave", function () { mouse.active = false; });
  function steerAwakening(event) {
    P1.pointer={id:event.pointerId,x:clamp(event.clientX/W,0,1),y:clamp(event.clientY/H,0,1)};
  }
  canvas.addEventListener('pointerdown',function(event){
    if(scene===SCENE.AWAKEN&&!hand.present&&event.button===0){
      steerAwakening(event);canvas.setPointerCapture(event.pointerId);
    }
  });
  canvas.addEventListener('pointermove',function(event){
    if(scene===SCENE.AWAKEN&&P1.pointer&&P1.pointer.id===event.pointerId)steerAwakening(event);
  });
  canvas.addEventListener('lostpointercapture',function(event){
    if(P1.pointer&&P1.pointer.id===event.pointerId)P1.pointer=null;
  });

  document.getElementById("camera-retry").addEventListener("click", function (event) {
    event.stopPropagation();
    if (hand.status !== "error") return;
    if (hand.recognizer) { try { hand.recognizer.close(); } catch (error) {} }
    hand.recognizer = null; hand.status = "idle";
    document.getElementById("camera-status").hidden = true;
    initHandTracking();
  });

  diveBtn.addEventListener("click", function (e) {
    e.stopPropagation();
    startDive();
  });

  // 【临时调试】ritual 场景点击画面 = 模拟捏合点亮；R = 重置
  window.addEventListener("click", function () {
    if (scene === SCENE.RITUAL) ignite();
  });
  window.addEventListener("keydown", function (e) {
    if (e.key === "r" || e.key === "R") resetAll();
  });

  /* 【临时调试】自动化测试用：注入合成关键点 / 查询内部状态。
     与真实识别共用 processLandmarks 处理管线，交付前可整体删除。 */
  document.getElementById("journey-retry").addEventListener("click",function(){
    prepareBloomAudio();bloomRuntimeError=null;
    if(scene>=SCENE.DIVING&&scene<=SCENE.AWAKEN)initPhase1Art();
    else if((scene===SCENE.BLOOM&&P3.beat===4)||scene===SCENE.ASCEND)initPhase4Art(true);
    else initPhase3Art();
    document.getElementById("journey-status").hidden=true;
  });
  document.getElementById("bloom-sound").addEventListener("click",function(){
    bloomAudioEnabled=!bloomAudioEnabled;if(bloomAudioEnabled)prepareBloomAudio();
    this.textContent='旅程声音：'+(bloomAudioEnabled?'开':'关');
    this.setAttribute("aria-pressed",String(bloomAudioEnabled));
  });
  document.getElementById('ascension-mic').addEventListener('click',enableAscensionMic);
  ascensionContinue.addEventListener('click',function(){
    if(scene!==SCENE.ASCEND)return;
    prepareBloomAudio();
    if(P4.beat===3)finishAscension('button');
    else launchAscensionWave();
  });
  document.getElementById('ending-replay').addEventListener('click',resetAll);
  window.addEventListener('pagehide',stopAscensionMic);
  window.__abyss = {
    hand: hand,
    scene: function () { return scene; },
    beat: function () { return P1.beat; },
    spirits: function () { return spirits.length; },
    hero: function () { return heroSpirit && heroSpirit.heroState ? heroSpirit.heroState.name : null; },
    ember: function () { return { scale: ember.scale, alpha: ember.alpha, x: ember.x, y: ember.y }; },
    morph: function () { return morphT; },
    p1: function() { return { assetsReady: P1Art.ready, assetsError: P1Art.error && String(P1Art.error),
      p5Ready: !!bloomP5, p5Drawn: P1Art.p5Drawn, visible: P1Art.visible, fade: P1Art.fade,
      x:P1Art.x,y:P1Art.y,layers:P1_LAYERS.length,site:P1.siteIndex }; },
    previewPhase1: function() {
      resetAll(); screenEl.style.display = 'none';
      ember.lit = true; ember.alpha = 1; ember.scale = .45;
      startBeat1(); initPhase1Art();
    },
    p2: function () {
      return { beat: P2.beat, route: P2.route ? "narrow" : "wide", routeLocked: P2.routeLocked,
        shadowState:P2.shadow&&P2.shadow.state,
        progress: P2.progress, gaps: P2.passedGaps, dust: P2.dustBonus,
        leader: P2.leader && { x: P2.leader.x, y: P2.leader.y },
        camera: { x: P2.camera.x, y: P2.camera.y }, blocked: P2.blocked,
        shadows: P2.shadowCount, shadowPass: P2.shadow ? P2.shadow.pass : 0, shieldTime:P2.shieldTime, lost:P2.lost,
        assetsReady: P2Art.ready, assetsFailed: P2Art.failed,
        spriteCount: Object.keys(P2Art.images).length, world: P2_CHANNEL_LAYOUT.world,
        dustByRoute: [0, 1].map(function (ri) { return P2.dust.filter(function (d) { return d.route === ri && !d.taken; }).length; }),
        motion: "free-swimming", shadowInChannel: !!P2.shadow && P2.beat === 2 };
    },
    inject: function (lm, tSec, category) {
      if (category) hand.debugCategory = category;
      processLandmarks(lm, tSec == null ? performance.now() / 1000 : tSec);
    },
    setCategory: function (c) { hand.debugCategory = c; },
    lock: function (v) { hand.debugLock = !!v; },
    setTimeScale: function (k) { TIME_SCALE = clamp(k, 0, 12); },
    p3: function(){return {beat:P3.beat,collected:P3.collected,split:P3.split,
      vortex:P3.vortex,complete:P3.complete,
      count:spirits.length,clock:P3.clock,blend:bloomMix,assetsReady:P3Art.ready,
      p5Ready:!!bloomP5,p5Drawn:!!bloomFx,leader:{x:P3.leader.x,y:P3.leader.y},
      camera:{x:P3.camera.x,y:P3.camera.y},colors:spirits.map(function(s){return s.bloomColor;}),
      dustCount:P3.dust.length,version:8,chargeTime:P3.chargeTime,chargeDuration:BLOOM_CHARGE_SECONDS,chargeLimit:BLOOM_DUST_LIMIT,
      startCount:P3.startCount,hatchedCount:P3.hatchedCount,
      pending:P3.births.reduce(function(sum,b){return sum+b.remaining;},0),
      seeds:P3.seeds.map(function(s){return {mature:s.mature,progress:s.progress};}),
      separation:P3.separation||0,separated:P3.separated,mergeStyle:P3.mergeStyle,
      splitReady:P3.splitReady,splitMode:P3.splitMode,splitHold:P3.splitHold,
      splitAnchor:P3.splitAnchor&&{x:P3.splitAnchor.x,y:P3.splitAnchor.y},
      fusion:P3.fusion&&{style:P3.fusion.style,age:P3.fusion.age},
      hatch:P3.hatch&&{steps:P3.hatch.steps,opened:P3.hatch.nextSeed}};},
    bloomBodies: function(){return spirits.map(function(s){return {x:s.wx,y:s.wy};});},
    p4:function(){return {beat:P4.beat,blend:P4.blend,charge:P4.charge,waves:P4.waves,arrived:P4.arrived,
      boosted:P4.packets.map(function(packet){return packet.boosted;}),
      armed:P4.armed,ascent:P4.ascent,finalHold:P4.finalHold,surface:P4.surface,
      count:spirits.length,departed:spirits.filter(function(s){return s.ascended;}).length,
      waiting:spirits.filter(function(s){return s.ascendWave==null;}).length,
      assetsReady:P4Art.ready,assetsError:P4Art.error&&String(P4Art.error),
      p5Drawn:!!bloomFx,microphone:ascentMic.status,finishReason:P4.finishReason,stats:P4.stats,
      camera:{x:P4.camera.x,y:P4.camera.y},nest:{x:P4.nest.x,y:P4.nest.y}};},
    previewPhase4:function(){this.previewPhase3();P2.previewAscension=true;initPhase4Art();},
    previewPhase3: function(){
      this.previewPhase2("wide");P2.progress=1;P2.travel=5100;P2.leader.x=5100;
      P2.leader.y=p2RouteAt(4800).y;setHerdBeat(4);initPhase3Art();
    },
    // 开发预览：不申请摄像头、不改变正式开场路径。
    previewPhase2: function (route) {
      resetAll(); screenEl.style.display = "none";
      trailMode = true; ember.lit = true; ember.alpha = 1; ember.scale = .45;
      for (var i = 0; i < 24; i++) {
        var s = makeSpirit(W / 2 + rand(-80, 30) * p2Unit(), H * .47 + rand(-55, 55) * p2Unit());
        s.bornT = 2; spirits.push(s);
      }
      enterHerd();
      P2.preview = true; P2.route = route === "narrow" ? 1 : 0;
    }
  };

  /* 阶段二美术：共享 assets/images/ 素材，横竖屏使用相同图片与路线数据。 */
  var P2_IMAGE_FILES = {
    base:'assets/images/p2_azure_water.webp', far:'assets/images/p2_azure_far.webp',
    arches:'assets/images/p2_azure_relic.webp', reef:'assets/images/p2_veil_rock.webp',
    front:'assets/images/p2_azure_near.webp'
  };

  resetPhase1();
  resetPhase2();resetPhase3();resetPhase4();
  resize();
  requestAnimationFrame(function (now) {
    last = now;
    requestAnimationFrame(tick);
  });
})();
