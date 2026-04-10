const panel = document.getElementById("panel");
const menuWrapper = document.querySelector(".menu-wrapper");
const menuButtons = document.querySelectorAll(".menu-btn[data-action]");
const gameScreen = document.getElementById("gameScreen");
const backToMenuBtn = document.getElementById("backToMenu");
const canvas = document.getElementById("arenaCanvas");
const ctx = canvas.getContext("2d");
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
  how: "Besturing: A/D bewegen, W of Spatie springen, J slaan, K schoppen.",
  credits: "Simple Combat prototype door jou + Copilot.",
};

const keys = {
  left: false,
  right: false,
};

const arena = {
  width: canvas.width,
  height: canvas.height,
  groundY: canvas.height - 90,
  gravity: 0.8,
};

let animationId = null;
let roundOver = false;
let lastTime = 0;
let isPaused = false;
let isCountingDown = false;
let countdownTimer = null;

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

function createFighter({ name, x, color, controls }) {
  return {
    name,
    x,
    y: arena.groundY,
    w: 54,
    h: 108,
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
    aiTimer: 0,
    controls,
  };
}

function resetRound() {
  player.x = 180;
  bot.x = 760;
  player.health = 100;
  bot.health = 100;
  player.y = arena.groundY;
  bot.y = arena.groundY;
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
  keys.left = false;
  keys.right = false;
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
  animationId = requestAnimationFrame(gameLoop);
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
  if (roundOver || isPaused || isCountingDown) {
    return;
  }
  if (fighter.y >= arena.groundY - 0.1) {
    fighter.vy = fighter.jumpPower;
  }
}

function startAttack(fighter, type) {
  if (fighter.attackCooldown > 0 || fighter.attackTimer > 0 || roundOver || isPaused || isCountingDown) {
    return;
  }
  fighter.attackType = type;
  fighter.attackTimer = type === "kick" ? 20 : 14;
  fighter.attackCooldown = type === "kick" ? 36 : 26;
  fighter.hasHitThisAttack = false;
}

function updateFighter(fighter, enemy) {
  if (isPaused || isCountingDown) {
    return;
  }

  if (!fighter.controls) {
    runBotBrain(fighter, enemy);
  }

  if (fighter.controls && !roundOver) {
    if (keys.left) {
      fighter.x -= fighter.speed;
      fighter.facing = -1;
    }
    if (keys.right) {
      fighter.x += fighter.speed;
      fighter.facing = 1;
    }
  }

  fighter.x = Math.max(20, Math.min(arena.width - fighter.w - 20, fighter.x));

  fighter.vy += arena.gravity;
  fighter.y += fighter.vy;

  if (fighter.y > arena.groundY) {
    fighter.y = arena.groundY;
    fighter.vy = 0;
  }

  if (fighter.attackCooldown > 0) {
    fighter.attackCooldown -= 1;
  }

  if (fighter.attackTimer > 0) {
    fighter.attackTimer -= 1;
    tryDealDamage(fighter, enemy);
    if (fighter.attackTimer <= 0) {
      fighter.attackType = "idle";
      fighter.hasHitThisAttack = false;
    }
  }
}

function runBotBrain(fighter, enemy) {
  if (roundOver) {
    return;
  }

  const center = fighter.x + fighter.w / 2;
  const enemyCenter = enemy.x + enemy.w / 2;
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

  const range = attacker.attackType === "kick" ? 96 : 76;
  const damage = attacker.attackType === "kick" ? 11 : 7;
  const attackerMidX = attacker.x + attacker.w / 2;
  const defenderMidX = defender.x + defender.w / 2;
  const horizontalDistance = defenderMidX - attackerMidX;
  const verticalDistance = Math.abs((attacker.y + attacker.h / 2) - (defender.y + defender.h / 2));

  const inFacingDirection =
    (attacker.facing === 1 && horizontalDistance > 0) ||
    (attacker.facing === -1 && horizontalDistance < 0);

  if (inFacingDirection && Math.abs(horizontalDistance) <= range && verticalDistance < 80) {
    defender.health = Math.max(0, defender.health - damage);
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
    arenaMessage.textContent = "VICTORY - Druk R om opnieuw te spelen.";
    arenaMessage.classList.add("is-victory");
    resultTitle.textContent = "Victory";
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

function drawArenaBackground() {
  const t = performance.now() * 0.004;

  const skyGradient = ctx.createLinearGradient(0, 0, 0, arena.height);
  skyGradient.addColorStop(0, "#070816");
  skyGradient.addColorStop(0.55, "#120f2f");
  skyGradient.addColorStop(1, "#26154a");
  ctx.fillStyle = skyGradient;
  ctx.fillRect(0, 0, arena.width, arena.height);

  for (let i = 0; i < 70; i += 1) {
    const sx = (i * 149) % arena.width;
    const sy = 18 + ((i * 53) % 140);
    const twinkle = 0.65 + 0.35 * Math.sin(t + i);
    ctx.fillStyle = `rgba(190, 220, 255, ${twinkle.toFixed(3)})`;
    ctx.fillRect(sx, sy, 2, 2);
  }

  const glowA = 0.25 + 0.2 * Math.sin(t * 1.4);
  const glowB = 0.24 + 0.2 * Math.sin(t * 1.7 + 1.2);
  ctx.fillStyle = `rgba(0, 255, 245, ${glowA.toFixed(3)})`;
  ctx.fillRect(95, 46, 120, 12);
  ctx.fillStyle = `rgba(255, 40, 210, ${glowB.toFixed(3)})`;
  ctx.fillRect(arena.width - 220, 70, 140, 10);

  const buildings = [
    { x: 0, w: 92, h: 186, c: "#1f2842" },
    { x: 86, w: 84, h: 230, c: "#2a224e" },
    { x: 166, w: 112, h: 204, c: "#1f3352" },
    { x: 270, w: 78, h: 250, c: "#2e244f" },
    { x: 344, w: 130, h: 212, c: "#1f2d49" },
    { x: 468, w: 88, h: 266, c: "#322259" },
    { x: 550, w: 106, h: 226, c: "#1b3252" },
    { x: 648, w: 92, h: 244, c: "#2f2354" },
    { x: 736, w: 112, h: 194, c: "#203955" },
    { x: 842, w: 118, h: 236, c: "#2e2450" },
  ];

  for (const b of buildings) {
    const topY = arena.height - 90 - b.h;
    ctx.fillStyle = b.c;
    ctx.fillRect(b.x, topY, b.w, b.h);

    for (let wx = b.x + 8; wx <= b.x + b.w - 14; wx += 14) {
      for (let wy = topY + 10; wy <= topY + b.h - 14; wy += 14) {
        const seed = Math.abs((wx * 31 + wy * 17 + b.x * 13) % 100);
        if (seed < 42) {
          const pulse = 0.62 + 0.38 * Math.sin(t * 2 + wx * 0.03 + wy * 0.02);
          const cyan = `rgba(66, 248, 255, ${pulse.toFixed(3)})`;
          const pink = `rgba(255, 65, 212, ${(pulse * 0.8).toFixed(3)})`;
          ctx.fillStyle = seed % 2 === 0 ? cyan : pink;
          ctx.fillRect(wx, wy, 8, 8);
        }
      }
    }

    ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
    ctx.fillRect(b.x + b.w - 6, topY, 6, b.h);
  }

  ctx.fillStyle = "#38284a";
  ctx.fillRect(0, arena.height - 130, arena.width, 40);
  ctx.fillStyle = "rgba(255, 40, 210, 0.45)";
  ctx.fillRect(0, arena.height - 120, arena.width, 4);
  ctx.fillStyle = "rgba(0, 255, 245, 0.35)";
  ctx.fillRect(0, arena.height - 108, arena.width, 3);

  ctx.fillStyle = "#2a2636";
  ctx.fillRect(0, arena.height - 90, arena.width, 90);

  for (let i = 0; i < arena.width; i += 48) {
    ctx.fillStyle = i % 96 === 0 ? "#3a3448" : "#342f43";
    ctx.fillRect(i, arena.height - 90, 48, 90);
    ctx.fillStyle = "rgba(255, 255, 255, 0.07)";
    ctx.fillRect(i + 2, arena.height - 88, 44, 4);
  }

  for (let i = 10; i < arena.width; i += 64) {
    ctx.fillStyle = "rgba(66, 248, 255, 0.18)";
    ctx.fillRect(i, arena.height - 44, 34, 3);
    ctx.fillStyle = "rgba(255, 65, 212, 0.15)";
    ctx.fillRect(i + 16, arena.height - 30, 26, 3);
  }

  ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
  ctx.fillRect(0, arena.height - 16, arena.width, 16);

  for (let i = 0; i < arena.width; i += 160) {
    const barPulse = 0.28 + 0.2 * Math.sin(t * 2.1 + i * 0.02);
    ctx.fillStyle = "#1e2230";
    ctx.fillRect(i + 8, arena.height - 164, 72, 28);
    ctx.fillStyle = `rgba(255, 65, 212, ${barPulse.toFixed(3)})`;
    ctx.fillRect(i + 12, arena.height - 158, 64, 16);
    ctx.fillStyle = "rgba(240, 240, 245, 0.75)";
    ctx.fillRect(i + 16, arena.height - 153, 32, 3);
  }

  const reflection = ctx.createLinearGradient(0, arena.height - 90, 0, arena.height);
  reflection.addColorStop(0, "rgba(255, 65, 212, 0.16)");
  reflection.addColorStop(0.55, "rgba(66, 248, 255, 0.13)");
  reflection.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = reflection;
  ctx.fillRect(0, arena.height - 90, arena.width, 90);
}

function drawFighter(fighter) {
  const isJumping = fighter.y < arena.groundY - 0.2;

  ctx.fillStyle = "#0000001f";
  ctx.fillRect(fighter.x + 8, arena.groundY + fighter.h - 2, fighter.w - 16, 6);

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
  if (key === "w" || event.code === "Space") {
    jump(player);
  }
  if (key === "j") {
    startAttack(player, "punch");
  }
  if (key === "k") {
    startAttack(player, "kick");
  }

  if (roundOver && (key === "r" || key === "enter") && gameScreen.classList.contains("active")) {
    resetRound();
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
});
