const panel = document.getElementById("panel");
const menuWrapper = document.querySelector(".menu-wrapper");
const menuButtons = document.querySelectorAll(".menu-btn[data-action]");
const gameScreen = document.getElementById("gameScreen");
const backToMenuBtn = document.getElementById("backToMenu");
const canvas = document.getElementById("arenaCanvas");
const ctx = canvas.getContext("2d");
ctx.imageSmoothingEnabled = false;
const playerHealthBar = document.getElementById("playerHealth");
const botHealthBar = document.getElementById("botHealth");
const roundText = document.getElementById("roundText");
const arenaMessage = document.getElementById("arenaMessage");
const resultOverlay = document.getElementById("resultOverlay");
const resultTitle = document.getElementById("resultTitle");
const resultSubtitle = document.getElementById("resultSubtitle");
const pauseOverlay = document.getElementById("pauseOverlay");
const pauseContinueBtn = document.getElementById("pauseContinue");
const pauseSettingsBtn = document.getElementById("pauseSettings");
const pauseMainMenuBtn = document.getElementById("pauseMainMenu");
const settingsPanel = document.getElementById("settingsPanel");
const settingsBackBtn = document.getElementById("settingsBack");
const pauseMenuActions = document.getElementById("pauseMenuActions");
const countdownDisplay = document.getElementById("countdownDisplay");

const messages = {
  how: "Besturing: A/D bewegen, Spatie springen, J slaan, K kick, W+K highkick, S+K lowkick, S crouch, B block.",
  credits: "Simple Combat prototype door jou + Copilot.",
};

const keys = {
  left: false,
  right: false,
  highKick: false,
  crouch: false,
  block: false,
};

const SPRITE_FRAME_WIDTH = 92;
const SPRITE_FRAME_HEIGHT = 184;

const playerSprites = {
  idle: loadSprite("Images Simple combat/standing_drilla.png"),
  crouch: loadSprite("Images Simple combat/crouching_drilla.png"),
  block: loadSprite("Images Simple combat/blocking_drilla.png"),
  punchLeft: loadSprite("Images Simple combat/leftpunch_drilla.png"),
  punchRight: loadSprite("Images Simple combat/rightpunch_drilla.png"),
  kickHigh: loadSprite("Images Simple combat/highkick_drilla.png"),
  kickLow: loadSprite("Images Simple combat/lowkick_drilla.png"),
  kickMid: loadSprite("Images Simple combat/middlekick_drilla.png"),
  walkA: loadSprite("Images Simple combat/pixil-frame-0 (15).png"),
  walkB: loadSprite("Images Simple combat/pixil-frame-0 (16).png"),
  walk: [
    loadSprite("Images Simple combat/walking_drilla1.png"),
    loadSprite("Images Simple combat/walking_drilla2 (2).png"),
    loadSprite("Images Simple combat/walking_drilla3.png"),
    loadSprite("Images Simple combat/walking_drilla4.png"),
  ],
};

const arena = {
  width: canvas.width,
  height: canvas.height,
  groundY: canvas.height - 90,
  gravity: 0.8,
};

const arenaBackgroundCache = document.createElement("canvas");
arenaBackgroundCache.width = arena.width;
arenaBackgroundCache.height = arena.height;
const arenaBackgroundCtx = arenaBackgroundCache.getContext("2d");

const COMBO_WINDOW_FRAMES = 18;
const COMBO_MAX_CHAIN = 3;
const FIGHTER_GAP = 26;

let animationId = null;
let roundOver = false;
let lastTime = 0;
let isPaused = false;
let isCountingDown = false;
let countdownTimer = null;
let fightCountdownActive = false;

const player = createFighter({
  name: "Player",
  x: 180,
  color: "#ff8d42",
  controls: true,
});

const bot = createFighter({
  name: "Bot",
  x: 760,
  color: "#ff4f4f",
  controls: false,
});

function preloadSprites() {
  const spritesToPreload = [
    playerSprites.idle,
    playerSprites.crouch,
    playerSprites.block,
    playerSprites.punchLeft,
    playerSprites.punchRight,
    playerSprites.kickHigh,
    playerSprites.kickLow,
    playerSprites.kickMid,
    playerSprites.walkA,
    playerSprites.walkB,
    ...playerSprites.walk,
  ];
  
  return Promise.all(
    spritesToPreload.map(
      (sprite) =>
        new Promise((resolve) => {
          const checkReady = setInterval(() => {
            if (sprite && sprite.ready) {
              clearInterval(checkReady);
              resolve();
            }
          }, 16);
        })
    )
  );
}

function startFightCountdown() {
  const countdownOverlay = document.getElementById("fightCountdown");
  const countdownText = document.getElementById("countdownText");
  fightCountdownActive = true;
  
  const sequence = [
    { number: "3", duration: 600, className: "is-three" },
    { number: "2", duration: 600, className: "is-two" },
    { number: "1", duration: 600, className: "is-one" },
    { number: "FIGHT!", duration: 800, className: "is-fight" },
  ];
  
  countdownOverlay.classList.add("is-visible");
  countdownOverlay.setAttribute("aria-hidden", "false");
  
  let sequenceIndex = 0;
  let totalDelay = 0;
  
  const showNext = () => {
    if (sequenceIndex >= sequence.length) {
      countdownOverlay.classList.remove("is-visible");
      countdownOverlay.setAttribute("aria-hidden", "true");
      fightCountdownActive = false;
      animationId = requestAnimationFrame(gameLoop);
      return;
    }
    
    const current = sequence[sequenceIndex];
    countdownText.textContent = current.number;
    countdownText.className = "countdown-text " + current.className;
    
    sequenceIndex += 1;
    totalDelay += current.duration;
    setTimeout(showNext, current.duration);
  };
  
  showNext();
}

function createFighter({ name, x, color, controls }) {
  return {
    name,
    x,
    y: arena.groundY - 108,
    w: 92,
    h: 184,
    hitboxW: 30,
    hitboxH: 72,
    hitboxOffsetX: 31,
    hitboxOffsetY: 82,
    vy: 0,
    speed: 4.3,
    jumpPower: -15,
    facing: controls ? 1 : -1,
    color,
    health: 100,
    attackType: "idle",
    attackTimer: 0,
    attackCooldown: 0,
    hasHitThisAttack: false,
    isCrouching: false,
    isBlocking: false,
    hitFlashTimer: 0,
    kickVariant: "mid",
    moving: false,
    comboHits: 0,
    comboTimer: 0,
    comboQueuedAttack: null,
    aiTimer: 0,
    controls,
  };
}

function loadSprite(src) {
  const sprite = {
    image: new Image(),
    frame: null,
    ready: false,
  };

  sprite.image.addEventListener("load", () => {
    const source = sprite.image;
    const scanSize = 256;
    const alphaThreshold = 8;
    const scanCanvas = document.createElement("canvas");
    scanCanvas.width = scanSize;
    scanCanvas.height = scanSize;
    const scanCtx = scanCanvas.getContext("2d", { alpha: true, willReadFrequently: true });
    scanCtx.imageSmoothingEnabled = false;
    scanCtx.clearRect(0, 0, scanSize, scanSize);
    scanCtx.drawImage(source, 0, 0, scanSize, scanSize);

    const scanData = scanCtx.getImageData(0, 0, scanSize, scanSize).data;
    let minX = scanSize;
    let minY = scanSize;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < scanSize; y += 1) {
      for (let x = 0; x < scanSize; x += 1) {
        const alpha = scanData[(y * scanSize + x) * 4 + 3];
        if (alpha > alphaThreshold) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }

    let srcX = 0;
    let srcY = 0;
    let srcW = source.naturalWidth;
    let srcH = source.naturalHeight;

    if (maxX >= minX && maxY >= minY) {
      const pad = 8;
      const left = Math.max(0, minX - pad);
      const top = Math.max(0, minY - pad);
      const right = Math.min(scanSize - 1, maxX + pad);
      const bottom = Math.min(scanSize - 1, maxY + pad);
      const scaleX = source.naturalWidth / scanSize;
      const scaleY = source.naturalHeight / scanSize;

      srcX = Math.floor(left * scaleX);
      srcY = Math.floor(top * scaleY);
      srcW = Math.max(1, Math.ceil((right - left + 1) * scaleX));
      srcH = Math.max(1, Math.ceil((bottom - top + 1) * scaleY));
    }

    const frameCanvas = document.createElement("canvas");
    frameCanvas.width = SPRITE_FRAME_WIDTH;
    frameCanvas.height = SPRITE_FRAME_HEIGHT;

    const frameCtx = frameCanvas.getContext("2d", { alpha: true });
    frameCtx.imageSmoothingEnabled = false;
    frameCtx.clearRect(0, 0, frameCanvas.width, frameCanvas.height);
    frameCtx.drawImage(source, srcX, srcY, srcW, srcH, 0, 0, frameCanvas.width, frameCanvas.height);

    sprite.frame = frameCanvas;
    sprite.ready = true;
  });

  sprite.image.src = src;
  return sprite;
}

function resetRound() {
  player.x = 180;
  bot.x = 760;
  player.health = 100;
  bot.health = 100;
  player.y = arena.groundY - player.h;
  bot.y = arena.groundY - bot.h;
  player.vy = 0;
  bot.vy = 0;
  player.attackType = "idle";
  bot.attackType = "idle";
  player.attackTimer = 0;
  bot.attackTimer = 0;
  player.attackCooldown = 0;
  bot.attackCooldown = 0;
  player.hasHitThisAttack = false;
  bot.hasHitThisAttack = false;
  player.isCrouching = false;
  bot.isCrouching = false;
  player.isBlocking = false;
  bot.isBlocking = false;
  player.hitFlashTimer = 0;
  bot.hitFlashTimer = 0;
  player.kickVariant = "mid";
  bot.kickVariant = "mid";
  player.moving = false;
  bot.moving = false;
  player.comboHits = 0;
  bot.comboHits = 0;
  player.comboTimer = 0;
  bot.comboTimer = 0;
  player.comboQueuedAttack = null;
  bot.comboQueuedAttack = null;
  keys.left = false;
  keys.right = false;
  keys.highKick = false;
  keys.crouch = false;
  keys.block = false;
  roundOver = false;
  arenaMessage.textContent = "";
  arenaMessage.classList.remove("is-game-over");
  arenaMessage.classList.remove("is-victory");
  arenaMessage.classList.remove("is-visible");
  resultOverlay.classList.remove("is-visible");
  resultOverlay.setAttribute("aria-hidden", "true");
  resultTitle.textContent = "";
  resultTitle.classList.remove("is-game-over", "is-victory");
  resultSubtitle.textContent = "";
  closePauseMenu();
  updateHud();
}

function showMessage(key) {
  const text = messages[key];
  if (!text) {
    return;
  }

  panel.textContent = text;
  panel.classList.add("show");
}

function startFightCountdown() {
  const countdownOverlay = document.getElementById("fightCountdown");
  const countdownText = document.getElementById("countdownText");
  fightCountdownActive = true;
  
  const sequence = [
    { number: "3", duration: 600, className: "is-three" },
    { number: "2", duration: 600, className: "is-two" },
    { number: "1", duration: 600, className: "is-one" },
    { number: "FIGHT!", duration: 800, className: "is-fight" },
  ];
  
  countdownOverlay.classList.add("is-visible");
  countdownOverlay.setAttribute("aria-hidden", "false");
  
  let sequenceIndex = 0;
  
  const showNext = () => {
    if (sequenceIndex >= sequence.length) {
      countdownOverlay.classList.remove("is-visible");
      countdownOverlay.setAttribute("aria-hidden", "true");
      fightCountdownActive = false;
      animationId = requestAnimationFrame(gameLoop);
      return;
    }
    
    const current = sequence[sequenceIndex];
    countdownText.textContent = current.number;
    countdownText.className = "countdown-text " + current.className;
    
    sequenceIndex += 1;
    setTimeout(showNext, current.duration);
  };
  
  showNext();
}

function startBattle() {
  panel.classList.remove("show");
  menuWrapper.style.display = "none";
  gameScreen.classList.add("active");
  roundText.textContent = "Round 1";
  resetRound();
  lastTime = performance.now();
  if (animationId) {
    cancelAnimationFrame(animationId);
  }
  preloadSprites().then(() => {
    startFightCountdown();
  });
}

function returnToMenu() {
  stopCountdown();
  closePauseMenu();
  gameScreen.classList.remove("active");
  menuWrapper.style.display = "block";
  arenaMessage.textContent = "";
  resultOverlay.classList.remove("is-visible");
  resultOverlay.setAttribute("aria-hidden", "true");
  roundOver = true;
  if (animationId) {
    cancelAnimationFrame(animationId);
    animationId = null;
  }
}

function jump(fighter) {
  if (roundOver || isPaused || isCountingDown || fightCountdownActive) {
    return;
  }
  if (fighter.isBlocking) {
    return;
  }
  if (fighter.y >= arena.groundY - fighter.h - 0.1) {
    fighter.vy = fighter.jumpPower;
  }
}

function getHitbox(fighter) {
  return {
    x: fighter.x + fighter.hitboxOffsetX,
    y: fighter.y + fighter.hitboxOffsetY,
    w: fighter.hitboxW,
    h: fighter.hitboxH,
  };
}

function startAttack(fighter, type, forcedKickVariant = null) {
  const isLowKickFromCrouch = type === "kick" && forcedKickVariant === "low";

  if (
    fighter.attackCooldown > 0 ||
    fighter.attackTimer > 0 ||
    (fighter.isCrouching && !isLowKickFromCrouch) ||
    fighter.isBlocking ||
    roundOver ||
    isPaused ||
    isCountingDown ||
    fightCountdownActive
  ) {
    return;
  }
  fighter.attackType = type;
  fighter.attackTimer = type === "kick" ? 20 : 14;
  fighter.attackCooldown = type === "kick" ? 36 : 26;
  if (type === "kick") {
    fighter.kickVariant = forcedKickVariant || "mid";
  }
  fighter.hasHitThisAttack = false;
}

function queueAttack(fighter, type, forcedKickVariant = null) {
  if (fighter.attackTimer > 0) {
    fighter.comboQueuedAttack = { type, forcedKickVariant };
    return;
  }

  startAttack(fighter, type, forcedKickVariant);
}

function resolveQueuedAttack(fighter) {
  if (!fighter.comboQueuedAttack || fighter.attackTimer > 0 || fighter.attackCooldown > 0) {
    return;
  }

  const queuedAttack = fighter.comboQueuedAttack;
  fighter.comboQueuedAttack = null;
  startAttack(fighter, queuedAttack.type, queuedAttack.forcedKickVariant);
}

function updateFighter(fighter, enemy) {
  if (isPaused || isCountingDown || fightCountdownActive) {
    return;
  }

  if (!fighter.controls) {
    runBotBrain(fighter, enemy);
  }

  if (fighter.controls) {
    fighter.isCrouching =
      keys.crouch &&
      !roundOver &&
      fighter.y >= arena.groundY - fighter.h - 0.1;

    fighter.isBlocking =
      keys.block &&
      !roundOver &&
      fighter.y >= arena.groundY - fighter.h - 0.1 &&
      fighter.attackTimer <= 0;

    if (fighter.isBlocking) {
      fighter.isCrouching = false;
    }
  } else {
    fighter.isCrouching = false;
    fighter.isBlocking = false;
  }

  const startX = fighter.x;

  if (fighter.controls && !roundOver) {
    if (!fighter.isBlocking && !fighter.isCrouching && keys.left) {
      fighter.x -= fighter.speed;
      fighter.facing = -1;
    }
    if (!fighter.isBlocking && !fighter.isCrouching && keys.right) {
      fighter.x += fighter.speed;
      fighter.facing = 1;
    }
  }

  fighter.x = Math.max(20, Math.min(arena.width - fighter.w - 20, fighter.x));

  fighter.vy += arena.gravity;
  fighter.y += fighter.vy;

  const floorY = arena.groundY - fighter.h;
  if (fighter.y > floorY) {
    fighter.y = floorY;
    fighter.vy = 0;
  }

  if (fighter.attackCooldown > 0) {
    fighter.attackCooldown -= 1;
  }

  if (fighter.hitFlashTimer > 0) {
    fighter.hitFlashTimer -= 1;
  }

  if (fighter.comboTimer > 0) {
    fighter.comboTimer -= 1;
  } else {
    fighter.comboHits = 0;
  }

  if (fighter.attackTimer > 0) {
    fighter.attackTimer -= 1;
    tryDealDamage(fighter, enemy);
    if (fighter.attackTimer <= 0) {
      fighter.attackType = "idle";
      fighter.hasHitThisAttack = false;
      resolveQueuedAttack(fighter);
    }
  }

  fighter.moving = Math.abs(fighter.x - startX) > 0.05;
}

function runBotBrain(fighter, enemy) {
  if (roundOver) {
    return;
  }

  const center = fighter.x + fighter.hitboxOffsetX + fighter.hitboxW / 2;
  const enemyCenter = enemy.x + enemy.hitboxOffsetX + enemy.hitboxW / 2;
  const distance = enemyCenter - center;
  fighter.facing = distance >= 0 ? 1 : -1;

  if (Math.abs(distance) > 90) {
    fighter.x += Math.sign(distance) * (fighter.speed * 0.82);
  }

  fighter.aiTimer -= 1;
  if (fighter.aiTimer > 0) {
    return;
  }

  fighter.aiTimer = 12 + Math.random() * 24;

  if (Math.abs(distance) < 86 && fighter.attackCooldown <= 0) {
    const attackType = Math.random() > 0.55 ? "kick" : "punch";
    startAttack(fighter, attackType);
  }

  if (Math.abs(distance) < 120 && Math.random() > 0.93) {
    jump(fighter);
  }
}

function tryDealDamage(attacker, defender) {
  if (attacker.hasHitThisAttack) {
    return;
  }

  const isKick = attacker.attackType === "kick";
  const range =
    isKick
      ? attacker.kickVariant === "high"
        ? 108
        : attacker.kickVariant === "low"
          ? 90
          : 96
      : 100;
  const damage =
    isKick
      ? attacker.kickVariant === "high"
        ? 12
        : attacker.kickVariant === "low"
          ? 10
          : 11
      : 7;
  const knockback =
    isKick
      ? attacker.kickVariant === "high"
        ? 16
        : attacker.kickVariant === "low"
          ? 10
          : 12
      : 8;
  const attackerBox = getHitbox(attacker);
  const defenderBox = getHitbox(defender);
  const attackerMidX = attackerBox.x + attackerBox.w / 2;
  const defenderMidX = defenderBox.x + defenderBox.w / 2;
  const horizontalDistance = defenderMidX - attackerMidX;
  const verticalDistance = Math.abs((attackerBox.y + attackerBox.h / 2) - (defenderBox.y + defenderBox.h / 2));

  const inFacingDirection =
    (attacker.facing === 1 && horizontalDistance > 0) ||
    (attacker.facing === -1 && horizontalDistance < 0);

  const maxVerticalDistance = isKick && attacker.kickVariant === "low" ? 100 : 80;

  if (inFacingDirection && Math.abs(horizontalDistance) <= range && verticalDistance < maxVerticalDistance) {
    const attackerToDefender = attackerMidX - defenderMidX;
    const defenderFacingAttacker =
      (defender.facing === 1 && attackerToDefender > 0) ||
      (defender.facing === -1 && attackerToDefender < 0);

    if (defender.isBlocking && defenderFacingAttacker) {
      attacker.hasHitThisAttack = true;
      return;
    }

    defender.health = Math.max(0, defender.health - damage);
    defender.x += attacker.facing * knockback;
    defender.x = Math.max(20, Math.min(arena.width - defender.w - 20, defender.x));
    defender.hitFlashTimer = 6;
    defender.attackCooldown = Math.max(defender.attackCooldown, 6);
    defender.comboTimer = COMBO_WINDOW_FRAMES;
    defender.comboHits += 1;
    if (defender.comboHits > COMBO_MAX_CHAIN) {
      defender.comboHits = COMBO_MAX_CHAIN;
    }
    attacker.hasHitThisAttack = true;
    updateHud();
    if (defender.health <= 0) {
      endRound(attacker);
    }
  }
}

function endRound(winner) {
  roundOver = true;
  stopCountdown();
  closePauseMenu();
  arenaMessage.classList.remove("is-game-over");
  arenaMessage.classList.remove("is-victory");
  arenaMessage.classList.remove("is-visible");

  if (winner === bot) {
    arenaMessage.textContent = "GAME OVER - Druk R om opnieuw te spelen.";
    arenaMessage.classList.add("is-game-over");
    resultTitle.textContent = "Game Over";
    resultTitle.classList.add("is-game-over");
    resultSubtitle.textContent = "Druk R om opnieuw te spelen.";
  } else {
    const isFlawless = player.health === 100;
    const victoryText = isFlawless ? "FLAWLESS VICTORY" : "VICTORY";
    arenaMessage.textContent = victoryText + " - Druk R om opnieuw te spelen.";
    arenaMessage.classList.add("is-victory");
    resultTitle.textContent = victoryText;
    resultTitle.classList.add("is-victory");
    resultSubtitle.textContent = "Druk R om opnieuw te spelen.";
  }

  arenaMessage.classList.add("is-visible");
  resultOverlay.classList.add("is-visible");
  resultOverlay.setAttribute("aria-hidden", "false");

  if (animationId) {
    cancelAnimationFrame(animationId);
    animationId = null;
  }
}

function updateHud() {
  playerHealthBar.style.width = `${player.health}%`;
  botHealthBar.style.width = `${bot.health}%`;
}

function separateFighters() {
  const playerBox = getHitbox(player);
  const botBox = getHitbox(bot);
  const minDistance = playerBox.w + botBox.w + FIGHTER_GAP;
  const playerCenter = playerBox.x + playerBox.w / 2;
  const botCenter = botBox.x + botBox.w / 2;

  const distance = botCenter - playerCenter;
  const overlap = minDistance - Math.abs(distance);

  if (overlap <= 0) {
    return;
  }

  const push = overlap / 2;
  player.x -= push;
  bot.x += push;

  player.x = Math.max(20, Math.min(arena.width - player.w - 20, player.x));
  bot.x = Math.max(20, Math.min(arena.width - bot.w - 20, bot.x));
}
function openPauseMenu() {
  if (roundOver || !gameScreen.classList.contains("active")) {
    return;
  }

  stopCountdown();
  isPaused = true;
  settingsPanel.classList.remove("active");
  pauseMenuActions.style.display = "grid";
  countdownDisplay.textContent = "";
  pauseOverlay.classList.add("active");
  pauseOverlay.setAttribute("aria-hidden", "false");
}

function closePauseMenu() {
  isPaused = false;
  isCountingDown = false;
  settingsPanel.classList.remove("active");
  pauseMenuActions.style.display = "grid";
  countdownDisplay.textContent = "";
  pauseOverlay.classList.remove("active");
  pauseOverlay.setAttribute("aria-hidden", "true");
}

function stopCountdown() {
  if (countdownTimer) {
    window.clearInterval(countdownTimer);
    countdownTimer = null;
  }
  isCountingDown = false;
}

function continueWithCountdown() {
  if (!isPaused || isCountingDown) {
    return;
  }

  settingsPanel.classList.remove("active");
  pauseMenuActions.style.display = "none";
  isCountingDown = true;

  let count = 3;
  countdownDisplay.textContent = String(count);

  countdownTimer = window.setInterval(() => {
    count -= 1;
    countdownDisplay.textContent = String(count);

    if (count <= 0) {
      stopCountdown();
      closePauseMenu();
    }
  }, 650);
}

function rebuildArenaBackgroundCache() {
  const bg = arenaBackgroundCtx;

  const skyGradient = bg.createLinearGradient(0, 0, 0, arena.height);
  skyGradient.addColorStop(0, "#d9f2ff");
  skyGradient.addColorStop(0.52, "#7fc8ff");
  skyGradient.addColorStop(1, "#2d6fb6");
  bg.fillStyle = skyGradient;
  bg.fillRect(0, 0, arena.width, arena.height);

  for (let i = 0; i < 36; i += 1) {
    const sx = (i * 149) % arena.width;
    const sy = 18 + ((i * 53) % 140);
    bg.fillStyle = i % 2 === 0 ? "rgba(255, 255, 255, 0.88)" : "rgba(164, 221, 255, 0.9)";
    bg.fillRect(sx, sy, 2, 2);
  }

  bg.fillStyle = "rgba(255, 255, 255, 0.55)";
  bg.fillRect(95, 46, 120, 12);
  bg.fillStyle = "rgba(210, 238, 255, 0.6)";
  bg.fillRect(arena.width - 220, 70, 140, 10);

  const buildings = [
    { x: 0, w: 92, h: 186, c: "#4b89c9" },
    { x: 86, w: 84, h: 230, c: "#6aa6dd" },
    { x: 166, w: 112, h: 204, c: "#3776b8" },
    { x: 270, w: 78, h: 250, c: "#86c6f3" },
    { x: 344, w: 130, h: 212, c: "#4e8fcd" },
    { x: 468, w: 88, h: 266, c: "#a8d9ff" },
    { x: 550, w: 106, h: 226, c: "#5b9ad9" },
    { x: 648, w: 92, h: 244, c: "#72b5ea" },
    { x: 736, w: 112, h: 194, c: "#3d7fc0" },
    { x: 842, w: 118, h: 236, c: "#8fcdf7" },
  ];

  for (const b of buildings) {
    const topY = arena.height - 90 - b.h;
    bg.fillStyle = b.c;
    bg.fillRect(b.x, topY, b.w, b.h);

    for (let wx = b.x + 8; wx <= b.x + b.w - 14; wx += 18) {
      for (let wy = topY + 10; wy <= topY + b.h - 14; wy += 18) {
        const seed = Math.abs((wx * 31 + wy * 17 + b.x * 13) % 100);
        if (seed < 42) {
          bg.fillStyle = seed % 2 === 0 ? "rgba(255, 255, 255, 0.86)" : "rgba(203, 235, 255, 0.86)";
          bg.fillRect(wx, wy, 8, 8);
        }
      }
    }

    bg.fillStyle = "rgba(0, 0, 0, 0.25)";
    bg.fillRect(b.x + b.w - 6, topY, 6, b.h);
  }

  bg.fillStyle = "#5fa3df";
  bg.fillRect(0, arena.height - 130, arena.width, 40);
  bg.fillStyle = "rgba(255, 255, 255, 0.7)";
  bg.fillRect(0, arena.height - 120, arena.width, 4);
  bg.fillStyle = "rgba(196, 228, 255, 0.95)";
  bg.fillRect(0, arena.height - 108, arena.width, 3);

  bg.fillStyle = "#4f8cc5";
  bg.fillRect(0, arena.height - 90, arena.width, 90);

  for (let i = 0; i < arena.width; i += 48) {
    bg.fillStyle = i % 96 === 0 ? "#ffffff" : "#bfdfff";
    bg.fillRect(i, arena.height - 90, 48, 90);
    bg.fillStyle = "rgba(91, 160, 221, 0.18)";
    bg.fillRect(i + 2, arena.height - 88, 44, 4);
  }

  for (let i = 10; i < arena.width; i += 64) {
    bg.fillStyle = "rgba(255, 255, 255, 0.55)";
    bg.fillRect(i, arena.height - 44, 34, 3);
    bg.fillStyle = "rgba(190, 225, 255, 0.7)";
    bg.fillRect(i + 16, arena.height - 30, 26, 3);
  }

  bg.fillStyle = "rgba(33, 83, 138, 0.3)";
  bg.fillRect(0, arena.height - 16, arena.width, 16);

  for (let i = 0; i < arena.width; i += 160) {
    bg.fillStyle = "#7bb9ea";
    bg.fillRect(i + 8, arena.height - 164, 72, 28);
    bg.fillStyle = "rgba(255, 255, 255, 0.84)";
    bg.fillRect(i + 12, arena.height - 158, 64, 16);
    bg.fillStyle = "rgba(92, 155, 214, 0.45)";
    bg.fillRect(i + 16, arena.height - 153, 32, 3);
  }

  const reflection = bg.createLinearGradient(0, arena.height - 90, 0, arena.height);
  reflection.addColorStop(0, "rgba(255, 255, 255, 0.2)");
  reflection.addColorStop(0.55, "rgba(173, 220, 255, 0.14)");
  reflection.addColorStop(1, "rgba(0, 0, 0, 0)");
  bg.fillStyle = reflection;
  bg.fillRect(0, arena.height - 90, arena.width, 90);
}

function drawArenaBackground() {
  ctx.drawImage(arenaBackgroundCache, 0, 0);
}

rebuildArenaBackgroundCache();

function drawFighter(fighter) {
  const isJumping = fighter.y < arena.groundY - fighter.h - 0.2;

  if (fighter.controls) {
    drawPlayerSprite(fighter, isJumping);
    drawHitFlash(fighter);
    return;
  }

  drawFallbackFighter(fighter, isJumping);
  drawHitFlash(fighter);
}

function drawHitFlash(fighter) {
  if (fighter.hitFlashTimer <= 0) {
    return;
  }

  const intensity = fighter.hitFlashTimer / 6;
  ctx.fillStyle = `rgba(0, 0, 0, ${(0.18 + intensity * 0.12).toFixed(3)})`;
  ctx.fillRect(fighter.x, fighter.y, fighter.w, fighter.h);
}

function drawPlayerSprite(fighter, isJumping) {
  ctx.fillStyle = "#0000001f";
  ctx.fillRect(fighter.x + 18, arena.groundY - 2, fighter.w - 36, 6);

  let sprite = playerSprites.idle;
  if (fighter.attackType === "punch") {
    sprite = fighter.facing === 1 ? playerSprites.punchRight : playerSprites.punchLeft;
  } else if (fighter.attackType === "kick") {
    if (fighter.kickVariant === "high") {
      sprite = playerSprites.kickHigh;
    } else if (fighter.kickVariant === "low") {
      sprite = playerSprites.kickLow;
    } else {
      sprite = playerSprites.kickMid;
    }
  } else if (fighter.isBlocking) {
    sprite = playerSprites.block;
  } else if (fighter.isCrouching) {
    sprite = playerSprites.crouch;
  } else if (!isJumping && fighter.moving) {
    const walkFrame = Math.floor(performance.now() / 100) % 4;
    sprite = playerSprites.walk[walkFrame];
  }

  if (!sprite || !sprite.ready || !sprite.frame) {
    drawFallbackFighter(fighter, isJumping);
    return;
  }

  const drawX = fighter.x;
  const drawY = fighter.y;
  const drawW = fighter.w;
  const drawH = fighter.h;

  ctx.save();
  if (fighter.facing === -1) {
    ctx.translate(drawX + drawW, 0);
    ctx.scale(-1, 1);
  }
  
  ctx.drawImage(sprite.frame, drawX, drawY, drawW, drawH);
  ctx.restore();
}

function drawFallbackFighter(fighter, isJumping) {
  ctx.fillStyle = "#0000001f";
  ctx.fillRect(fighter.x + 18, arena.groundY - 2, fighter.w - 36, 6);

  ctx.fillStyle = fighter.color;
  ctx.fillRect(fighter.x, fighter.y, fighter.w, fighter.h);

  const attackOffset = fighter.facing === 1 ? fighter.w : -16;
  if (fighter.attackType === "punch") {
    ctx.fillStyle = "#ffe0b2";
    ctx.fillRect(fighter.x + attackOffset, fighter.y + 40, 16, 14);
  }
  if (fighter.attackType === "kick") {
    ctx.fillStyle = "#ffd07c";
    ctx.fillRect(fighter.x + attackOffset, fighter.y + 75, 24, 12);
  }

  ctx.fillStyle = "#1d1f26";
  ctx.fillRect(fighter.x + 12, fighter.y + 12, fighter.w - 24, 20);

  if (fighter.isBlocking) {
    const shieldX = fighter.facing === 1 ? fighter.x + fighter.w + 2 : fighter.x - 10;
    ctx.fillStyle = "rgba(65, 230, 255, 0.7)";
    ctx.fillRect(shieldX, fighter.y + 32, 8, 46);
  }

  if (isJumping) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(fighter.x + 18, fighter.y + 38, fighter.w - 36, 6);
  }
}

function gameLoop(now) {
  const delta = now - lastTime;
  lastTime = now;
  if (delta > 60) {
    // Keep simulation stable when tab was inactive.
    lastTime = now;
  }

  updateFighter(player, bot);
  updateFighter(bot, player);
  separateFighters();

  drawArenaBackground();
  drawFighter(player);
  drawFighter(bot);

  if (roundOver) {
    animationId = null;
    return;
  }

  if (gameScreen.classList.contains("active")) {
    animationId = requestAnimationFrame(gameLoop);
  }
}

menuButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const action = button.dataset.action;
    if (action === "start") {
      startBattle();
      return;
    }
    showMessage(action);
  });
});

backToMenuBtn.addEventListener("click", returnToMenu);
pauseContinueBtn.addEventListener("click", continueWithCountdown);
pauseSettingsBtn.addEventListener("click", () => {
  settingsPanel.classList.add("active");
  pauseMenuActions.style.display = "none";
  countdownDisplay.textContent = "";
});
settingsBackBtn.addEventListener("click", () => {
  settingsPanel.classList.remove("active");
  pauseMenuActions.style.display = "grid";
});
pauseMainMenuBtn.addEventListener("click", returnToMenu);

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();

  if (key === "escape" && gameScreen.classList.contains("active") && !roundOver) {
    event.preventDefault();
    if (!isPaused && !isCountingDown) {
      openPauseMenu();
    }
    return;
  }

  if (isPaused || isCountingDown) {
    return;
  }

  if (key === "a") {
    keys.left = true;
  }
  if (key === "d") {
    keys.right = true;
  }
  if (event.code === "Space") {
    jump(player);
  }
  if (key === "w") {
    keys.highKick = true;
  }
  if (key === "s") {
    keys.crouch = true;
  }
  if (key === "k") {
    const kickVariant = keys.highKick ? "high" : keys.crouch ? "low" : "mid";
    queueAttack(player, "kick", kickVariant);
  }
  if (key === "b") {
    keys.block = true;
  }
  if (key === "j") {
    queueAttack(player, "punch");
  }

  if (roundOver && (key === "r" || key === "enter") && gameScreen.classList.contains("active")) {
    resetRound();
    lastTime = performance.now();
    if (!animationId) {
      animationId = requestAnimationFrame(gameLoop);
    }
    return;
  }
});

window.addEventListener("keyup", (event) => {
  if (isPaused || isCountingDown) {
    return;
  }

  const key = event.key.toLowerCase();
  if (key === "a") {
    keys.left = false;
  }
  if (key === "d") {
    keys.right = false;
  }
  if (key === "w") {
    keys.highKick = false;
  }
  if (key === "s") {
    keys.crouch = false;
  }
  if (key === "b") {
    keys.block = false;
  }
});
