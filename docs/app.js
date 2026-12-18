/* 迷宫大挑战 · 本地网页版核心逻辑
   规则与判定复刻自原项目 navigator.py / maps.py / main.py
   地图数据来自 data/maps.js（原 map1.json ~ map17.json） */

(function () {
  'use strict';

  var MAPS = window.MAZE_MAPS || [];
  var REF = { w: 1285, h: 586, cx: 600, cy: 255, step: 100 };
  var STORAGE_KEY = 'maze-challenge-web-v1';
  var DIR = {
    0:   { dx: 1,  dy: 0,  label: '右', arrow: '→' },
    90:  { dx: 0,  dy: -1, label: '上', arrow: '↑' },
    180: { dx: -1, dy: 0,  label: '左', arrow: '←' },
    270: { dx: 0,  dy: 1,  label: '下', arrow: '↓' }
  };
  var ROAD_KINDS = ['straight', 'impasse', 'turn', 'three', 'four', 'floor'];
  var TILE_FILE = {
    straight: 'straight', impasse: 'impasse', turn: 'turn',
    three: 'three', four: 'four', floor: 'floor',
    coin: 'coins/coin_1', start: 'start', end: 'end'
  };

  var el = {
    frame: document.getElementById('gameFrame'),
    world: document.getElementById('gameWorld'),
    nav: document.getElementById('navigator'),
    guidanceLayer: document.getElementById('guidanceLayer'),
    guidanceLine: document.getElementById('guidanceLine'),
    hudLevel: document.getElementById('hudLevel'),
    hudSteps: document.getElementById('hudSteps'),
    hudFacing: document.getElementById('hudFacing'),
    hudCoins: document.getElementById('hudCoins'),
    hint: document.getElementById('gameHint'),
    invalid: document.getElementById('invalidFlash'),
    win: document.getElementById('winOverlay'),
    winTitle: document.getElementById('winTitle'),
    winDesc: document.getElementById('winDesc'),
    nextBtn: document.getElementById('nextLevelBtn'),
    replayBtn: document.getElementById('replayBtn'),
    restartBtn: document.getElementById('restartBtn'),
    guidanceBtn: document.getElementById('guidanceBtn'),
    soundBtn: document.getElementById('soundBtn'),
    fullscreenBtn: document.getElementById('fullscreenBtn'),
    levelChips: document.getElementById('levelChips'),
    levelGrid: document.getElementById('levelGrid')
  };

  var progress = loadProgress();
  var game = null;
  var invalidTimer = null;
  var audio = {
    click: new Audio('assets/click_effect.ogg'),
    win: new Audio('assets/completion.ogg'),
    bg: new Audio('assets/background.ogg')
  };
  audio.click.volume = 0.3;
  audio.win.volume = 0.5;
  audio.bg.volume = 0.12;
  audio.bg.loop = true;
  var bgStarted = false;
  function startBackground() {
    if (bgStarted || !progress.sound) return;
    bgStarted = true;
    try { audio.bg.play().catch(function () {}); } catch (e) {}
  }

  /* ---------- 本地进度 ---------- */
  function defaultProgress() {
    return { unlocked: 1, cleared: [], collected: {}, coins: 0, guidance: false, sound: true };
  }
  function loadProgress() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultProgress();
      var data = JSON.parse(raw);
      var def = defaultProgress();
      return {
        unlocked: Math.min(Math.max(1, Number(data.unlocked) || 1), MAPS.length || 17),
        cleared: Array.isArray(data.cleared) ? data.cleared : [],
        collected: data.collected && typeof data.collected === 'object' ? data.collected : {},
        coins: Number(data.coins) || 0,
        guidance: !!data.guidance,
        sound: data.sound !== false
      };
    } catch (e) {
      return defaultProgress();
    }
  }
  function saveProgress() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(progress)); } catch (e) { /* 隐私模式下忽略 */ }
  }

  /* ---------- 工具 ---------- */
  function mod360(a) { return ((a % 360) + 360) % 360; }
  function pctX(x) { return (x / REF.w * 100).toFixed(5) + '%'; }
  function pctY(y) { return (y / REF.h * 100).toFixed(5) + '%'; }
  function playSound(name) {
    if (!progress.sound || !audio[name]) return;
    try { audio[name].currentTime = 0; audio[name].play().catch(function () {}); } catch (e) {}
  }
  function cellCenter() {
    return { x: REF.cx + game.gx * REF.step, y: REF.cy + game.gy * REF.step };
  }
  function sameCell(tile, center, tol) {
    return Math.abs(tile.x - center.x) <= (tol || 1) && Math.abs(tile.y - center.y) <= (tol || 1);
  }

  /* ---------- 关卡渲染 ---------- */
  function buildWorld(index) {
    var map = MAPS[index];
    el.world.innerHTML = '';
    game.tiles = [];

    function addTile(kind, x, y, ang, extra) {
      extra = extra || {};
      var isHalf = kind === 'coin' || kind === 'arrow' || kind === 'start' || kind === 'end';
      var node = document.createElement('div');
      node.className = 'tile ' + (isHalf ? 'half ' : '') +
        (kind === 'coin' ? 'coin' : kind === 'arrow' ? 'arrow' :
          kind === 'start' || kind === 'end' ? 'marker' : 'road');
      node.style.left = pctX(x);
      node.style.top = pctY(y);

      var transform = 'translate(-50%, -50%)';
      if (ROAD_KINDS.indexOf(kind) !== -1) transform += ' rotate(' + (-ang) + 'deg)';
      if (kind === 'arrow') {
        transform += ' rotate(' + (-ang) + 'deg)';
        if (extra.flip) transform += ' scaleY(-1)';
      }
      node.style.transform = transform;

      var img = document.createElement('img');
      img.src = 'assets/' + (kind === 'arrow' ? extra.type : TILE_FILE[kind]) + '.png';
      img.alt = '';
      img.draggable = false;
      node.appendChild(img);
      el.world.appendChild(node);

      var tile = { kind: kind, x: x, y: y, ang: ang, el: node };
      if (kind === 'coin') { tile.id = extra.id; tile.num = extra.num; }
      if (kind === 'arrow') { tile.type = extra.type; tile.flip = !!extra.flip; }
      game.tiles.push(tile);
      return tile;
    }

    ROAD_KINDS.forEach(function (kind) {
      (map[kind] || []).forEach(function (a) { addTile(kind, a[0], a[1], a[2]); });
    });
    (map.coin || []).forEach(function (a) { addTile('coin', a[0], a[1], 0, { id: a[2], num: a[3] }); });
    (map.arrow || []).forEach(function (a) { addTile('arrow', a[0], a[1], a[2], { type: a[3], flip: !!a[4] }); });
    addTile('start', map.start[0], map.start[1], 0);
    addTile('end', map.end[0], map.end[1], 0);

    game.end = { x: map.end[0], y: map.end[1] };
    game.map = map;
    updateCoinVisibility();
  }

  function updateCoinVisibility() {
    var collected = progress.collected[String(game.level)] || [];
    game.tiles.forEach(function (t) {
      if (t.kind === 'coin') t.el.classList.toggle('collected', collected.indexOf(t.id) !== -1);
    });
  }

  function startLevel(index, scrollIntoView) {
    if (!MAPS[index]) return;
    game = {
      level: index, gx: 0, gy: 0, facing: 90, steps: 0,
      moving: false, tiles: [], end: null, map: null
    };
    buildWorld(index);
    el.win.hidden = true;
    updateView();
    updateHUD();
    var hint = hintFor(index);
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) hint += ' · 可用下方方向键';
    el.hint.textContent = hint;
    renderLevelChips();
    el.frame.focus({ preventScroll: true });
    if (scrollIntoView) document.getElementById('play').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function hintFor(index) {
    var map = MAPS[index];
    if (index === 0) return '尝试在车标右侧点击屏幕，使车标前进 →';
    if (index === 1) return '出发后不能 180° 掉头，先想好方向。';
    if ((map.arrow || []).length) return '注意单向箭头：遇到时必须按箭头直行或转向。';
    if ((map.floor || []).length) return '空白地面没有道路，只能保持当前方向继续前进。';
    return '看清道路开口，规划路线再出发。';
  }

  /* ---------- 视图更新 ---------- */
  function updateView() {
    var tx = -game.gx * REF.step / REF.w * 100;
    var ty = -game.gy * REF.step / REF.h * 100;
    el.world.style.transform = 'translate(' + tx.toFixed(5) + '%, ' + ty.toFixed(5) + '%)';
    el.nav.style.transform = 'translate(-50%, -50%) rotate(' + (90 - game.facing) + 'deg)';
    if (game.end) {
      el.guidanceLine.setAttribute('x2', String(game.end.x - game.gx * REF.step));
      el.guidanceLine.setAttribute('y2', String(game.end.y - game.gy * REF.step));
    }
  }
  function updateHUD() {
    el.hudLevel.textContent = String(game.level + 1);
    el.hudSteps.textContent = String(game.steps);
    el.hudFacing.textContent = DIR[game.facing].arrow + ' ' + DIR[game.facing].label;
    el.hudCoins.textContent = String(progress.coins);
  }
  function flashInvalid() {
    el.invalid.classList.add('show');
    clearTimeout(invalidTimer);
    invalidTimer = setTimeout(function () { el.invalid.classList.remove('show'); }, 900);
  }

  /* ---------- 规则判定（复刻原作 judge_action） ---------- */
  function legalDirections(applyUTurn) {
    var center = cellCenter();
    var allowed = {};
    [0, 90, 180, 270].forEach(function (a) { allowed[a] = false; });

    game.tiles.forEach(function (t) {
      if (ROAD_KINDS.indexOf(t.kind) === -1 || !sameCell(t, center, 1)) return;
      var s = mod360(t.ang);
      if (t.kind === 'straight') {
        allowed[mod360(s + 90)] = true; allowed[mod360(s - 90)] = true;
      } else if (t.kind === 'impasse') {
        allowed[s] = true;
      } else if (t.kind === 'turn') {
        allowed[mod360(s + 180)] = true; allowed[mod360(s - 90)] = true;
      } else if (t.kind === 'three') {
        [0, 90, 180, 270].forEach(function (a) { if (a !== mod360(s + 90)) allowed[a] = true; });
      } else if (t.kind === 'four') {
        [0, 90, 180, 270].forEach(function (a) { allowed[a] = true; });
      } else if (t.kind === 'floor') {
        allowed[game.facing] = true;
      }
    });

    /* 禁止 180° 掉头；开局第一步朝向跟随鼠标，不受此限制 */
    if (applyUTurn) allowed[mod360(game.facing + 180)] = false;

    /* 单向箭头：取当前格上最后一条与朝向一致的箭头（与原作一致） */
    var arrow = null;
    game.tiles.forEach(function (t) {
      if (t.kind === 'arrow' && sameCell(t, center, 10) && mod360(t.ang) === game.facing) arrow = t;
    });
    if (arrow) {
      if (arrow.type.indexOf('straight') !== -1) {
        var forced = mod360(arrow.ang);
        [0, 90, 180, 270].forEach(function (a) { if (a !== forced) allowed[a] = false; });
      } else {
        var turnTo = mod360(arrow.flip ? arrow.ang + 90 : arrow.ang - 90);
        [0, 90, 180, 270].forEach(function (a) { if (a !== turnTo) allowed[a] = false; });
      }
    }
    return allowed;
  }

  function tryMove(target) {
    if (!game || game.moving || !el.win.hidden) return;
    var first = game.steps === 0;
    var previousFacing = game.facing;
    /* 原作开局时 navigator.ang 随鼠标转动，第一步按玩家选择的方向判定 */
    if (first) game.facing = target;
    if (!legalDirections(!first)[target]) {
      game.facing = previousFacing;
      flashInvalid();
      return;
    }

    game.moving = true;
    game.facing = target;
    var d = DIR[target];
    game.gx += d.dx;
    game.gy += d.dy;
    game.steps += 1;
    playSound('click');
    updateView();
    updateHUD();
    collectCoin();

    var center = cellCenter();
    if (center.x === game.end.x && center.y === game.end.y) {
      setTimeout(completeLevel, 320);
    } else {
      setTimeout(function () { game.moving = false; }, 290);
    }
  }

  function collectCoin() {
    var center = cellCenter();
    var key = String(game.level);
    var collected = progress.collected[key] || (progress.collected[key] = []);
    game.tiles.forEach(function (t) {
      if (t.kind !== 'coin' || !sameCell(t, center, 1) || collected.indexOf(t.id) !== -1) return;
      collected.push(t.id);
      progress.coins += t.num;
      t.el.classList.add('collected');
    });
    saveProgress();
    updateHUD();
  }

  function completeLevel() {
    game.moving = false;
    var index = game.level;
    var map = game.map;
    var first = progress.cleared.indexOf(index) === -1;
    var reward = map.info.base_coin;
    if (first) {
      progress.cleared.push(index);
      progress.unlocked = Math.max(progress.unlocked, Math.min(index + 2, MAPS.length));
      reward += map.info.pass_coin;
      if (!progress.guidance) reward += 2;
    }
    progress.coins += reward;
    saveProgress();
    renderLevelChips();
    renderLevelGrid();
    updateHUD();
    playSound('win');

    el.winTitle.textContent = first ? '关卡完成！' : '再次通关！';
    el.winDesc.textContent = '获得金币 +' + reward + (first ? ' · 已解锁后续关卡' : '');
    if (index + 1 < MAPS.length) {
      el.nextBtn.hidden = false;
      el.nextBtn.textContent = '下一关 →';
    } else {
      el.nextBtn.hidden = false;
      el.nextBtn.textContent = '返回关卡一览';
    }
    el.win.hidden = false;
  }

  /* ---------- 交互 ---------- */
  function directionFromEvent(event) {
    var rect = el.frame.getBoundingClientRect();
    var x = (event.clientX - rect.left) / rect.width * REF.w;
    var y = (event.clientY - rect.top) / rect.height * REF.h;
    var dx = x - REF.cx;
    var dy = REF.cy - y;
    if (Math.abs(dx) < 26 && Math.abs(dy) < 26) return null;

    var ang;
    if (dx === 0) ang = dy > 0 ? 90 : 270;
    else if (dx > 0) ang = Math.atan(dy / dx) * 180 / Math.PI;
    else ang = Math.atan(dy / dx) * 180 / Math.PI + 180;
    if (ang < 0) ang += 360;
    if (ang >= 45 && ang < 135) return 90;
    if (ang >= 135 && ang < 225) return 180;
    if (ang >= 225 && ang < 315) return 270;
    return 0;
  }

  document.addEventListener('pointerdown', startBackground);
  document.addEventListener('keydown', startBackground);

  el.frame.addEventListener('click', function (event) {
    var target = directionFromEvent(event);
    if (target !== null) tryMove(target);
  });

  /* 开局车标朝向跟随鼠标，与原作 navigator.update0() 一致 */
  el.frame.addEventListener('mousemove', function (event) {
    if (!game || game.steps !== 0 || game.moving || !el.win.hidden) return;
    var target = directionFromEvent(event);
    if (target !== null && target !== game.facing) {
      game.facing = target;
      updateView();
    }
  });

  document.addEventListener('keydown', function (event) {
    if (!game || !el.win.hidden) return;
    var playRect = document.getElementById('play').getBoundingClientRect();
    if (playRect.top > window.innerHeight * 0.65 || playRect.bottom < window.innerHeight * 0.3) return;
    var map = { ArrowRight: 0, ArrowUp: 90, ArrowLeft: 180, ArrowDown: 270 };
    if (Object.prototype.hasOwnProperty.call(map, event.key)) {
      event.preventDefault();
      tryMove(map[event.key]);
    }
  });

  /* 手机端方向键 */
  var dpadButtons = document.querySelectorAll ? document.querySelectorAll('.dpad-btn') : [];
  Array.prototype.forEach.call(dpadButtons, function (btn) {
    btn.addEventListener('click', function () {
      tryMove(Number(btn.getAttribute('data-dir')));
    });
  });

  /* 全屏体验 */
  el.fullscreenBtn.addEventListener('click', function () {
    if (document.fullscreenElement) {
      if (document.exitFullscreen) document.exitFullscreen().catch(function () {});
    } else if (el.frame.requestFullscreen) {
      el.frame.requestFullscreen().catch(function () {});
    }
  });
  document.addEventListener('fullscreenchange', function () {
    el.fullscreenBtn.textContent = document.fullscreenElement ? '退出全屏 ⛶' : '全屏体验 ⛶';
  });

  el.restartBtn.addEventListener('click', function () { if (game) startLevel(game.level); });
  el.replayBtn.addEventListener('click', function () { if (game) startLevel(game.level); });
  el.nextBtn.addEventListener('click', function () {
    if (!game) return;
    if (game.level + 1 < MAPS.length) startLevel(game.level + 1);
    else { el.win.hidden = true; document.getElementById('levels').scrollIntoView({ behavior: 'smooth' }); }
  });

  el.guidanceBtn.addEventListener('click', function () {
    progress.guidance = !progress.guidance;
    saveProgress();
    syncToggles();
  });
  el.soundBtn.addEventListener('click', function () {
    progress.sound = !progress.sound;
    saveProgress();
    syncToggles();
    if (progress.sound) {
      playSound('click');
      if (bgStarted) { try { audio.bg.play().catch(function () {}); } catch (e) {} }
    } else {
      audio.bg.pause();
    }
  });
  function syncToggles() {
    el.guidanceLayer.classList.toggle('on', progress.guidance);
    el.guidanceBtn.textContent = '方向指引：' + (progress.guidance ? '开' : '关');
    el.guidanceBtn.setAttribute('aria-pressed', String(progress.guidance));
    el.soundBtn.textContent = '音效：' + (progress.sound ? '开' : '关');
    el.soundBtn.setAttribute('aria-pressed', String(progress.sound));
  }

  /* ---------- 关卡列表 ---------- */
  function renderLevelChips() {
    el.levelChips.innerHTML = '';
    MAPS.forEach(function (_, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip' + (game && game.level === i ? ' active' : '');
      btn.textContent = String(i + 1);
      btn.disabled = i + 1 > progress.unlocked;
      btn.title = btn.disabled ? '尚未解锁' : '第 ' + (i + 1) + ' 关';
      btn.addEventListener('click', function () { if (game.level !== i) startLevel(i); });
      el.levelChips.appendChild(btn);
    });
  }

  function renderLevelGrid() {
    el.levelGrid.innerHTML = '';
    MAPS.forEach(function (_, i) {
      var unlocked = i + 1 <= progress.unlocked;
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'level-card';
      card.disabled = !unlocked;
      var img = document.createElement('img');
      img.src = 'assets/level' + (i + 1) + '.png';
      img.alt = '第 ' + (i + 1) + ' 关封面';
      img.loading = 'lazy';
      card.appendChild(img);
      if (!unlocked) {
        var lock = document.createElement('span');
        lock.className = 'level-lock';
        lock.textContent = '🔒 未解锁';
        card.appendChild(lock);
      } else if (progress.cleared.indexOf(i) !== -1) {
        var check = document.createElement('img');
        check.className = 'level-check';
        check.src = 'assets/finished_icon.png';
        check.alt = '已完成';
        card.appendChild(check);
      }
      var label = document.createElement('span');
      label.className = 'level-label';
      label.textContent = '第 ' + (i + 1) + ' 关';
      card.appendChild(label);
      card.addEventListener('click', function () { startLevel(i, true); });
      el.levelGrid.appendChild(card);
    });
  }

  /* ---------- 启动 ---------- */
  if (MAPS.length) {
    var first = 0;
    while (first < progress.unlocked - 1 && progress.cleared.indexOf(first) !== -1) first++;
    syncToggles();
    startLevel(first);
    renderLevelGrid();
  }
})();
