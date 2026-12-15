"use strict";

const towerScore = (function () {
  const storageKey = "boltushka-campaign";
  const difficulties = {
    easy: { title: "Простой", stackSpeed: 0.78, stackFine: -2, dropSpeed: 0.85, dropFine: -2, growStock: 4 },
    normal: { title: "Средний", stackSpeed: 1, stackFine: 0, dropSpeed: 1, dropFine: 0, growStock: 0 },
    hard: { title: "Сложный", stackSpeed: 1.24, stackFine: 3, dropSpeed: 1.15, dropFine: 3, growStock: -1 }
  };
  const levels = [
    { mode: "stack", file: "stack.html", title: "Поймай строку", limit: 150, pass: 160 },
    { mode: "drop", file: "drop.html", title: "Словопад", limit: 165, pass: 180 },
    { mode: "grow", file: "grow.html", title: "Построй ярус", limit: 210, pass: 180 }
  ];
  const nav = document.querySelector(".mode-nav");
  const section = document.querySelector(".stack-round, .drop-game, .grow-game");
  const totalLine = document.createElement("p");
  const query = new URLSearchParams(location.search);
  const preview = query.get("preview") === "1" && !document.getElementById("player-form");
  const previewLevel = levels.findIndex(level => level.mode === document.body.dataset.mode);
  const previewDifficulty = difficultyKey(query.get("difficulty"));
  const data = preview && section
    ? { players: [], run: { name: "", difficulty: previewDifficulty, level: previewLevel, levelScores: [null, null, null], attempt: null, done: false } }
    : load();
  let active = false;
  let hooks;
  let ticker = 0;
  let clock;
  let quitButton;
  let dialog;
  let demoStarted = 0;
  let countFrame = 0;
  let covered = [];

  totalLine.className = "score-total";
  nav.after(totalLine);
  updateNav();
  updateTotal();

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (saved && Array.isArray(saved.players)) {
        saved.players = saved.players.filter(player => player && typeof player.key === "string" &&
          typeof player.name === "string" && Number.isFinite(player.points));
        if (!validRun(saved.run)) saved.run = null;
        return saved;
      }
    } catch {}
    return { players: [], run: null };
  }

  function validScores(scores) {
    return Array.isArray(scores) && scores.length <= 3 &&
      scores.every(points => Number.isInteger(points) && points >= 0 && points <= 100);
  }

  function validRun(run) {
    if (!run || typeof run.name !== "string" || !run.name.trim() ||
      !Number.isInteger(run.level) || !levels[run.level] || typeof run.done !== "boolean" ||
      !Array.isArray(run.levelScores) || run.levelScores.length !== levels.length ||
      !run.levelScores.every(scores => scores === null || validScores(scores))) return false;
    const attempt = run.attempt;
    if (attempt === null) return true;
    return attempt && Number.isInteger(attempt.seed) && Number.isFinite(attempt.deadline) &&
      validScores(attempt.scores) && (attempt.variants === undefined ||
        (Array.isArray(attempt.variants) && attempt.variants.length <= 3 &&
          attempt.variants.every(index => index === null || (Number.isInteger(index) && index >= 0)))) &&
      ((attempt.result === null && attempt.scores.length < 3) ||
        (attempt.result && typeof attempt.result.passed === "boolean" &&
          Number.isFinite(attempt.result.points) && ["played", "quit", "time"].includes(attempt.result.reason)));
  }

  function save(state = data) {
    if (preview) return true;
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
      return true;
    } catch {
      return false;
    }
  }

  function currentLevel() {
    return levels[data.run.level];
  }

  function difficultyKey(value) {
    return Object.hasOwn(difficulties, value) ? value : "normal";
  }

  function settings() {
    return difficulties[difficultyKey(data.run?.difficulty)];
  }

  function previewUrl(file, difficulty) {
    return file + "?preview=1&difficulty=" + difficultyKey(difficulty);
  }

  function sum(values) {
    return values.reduce((total, points) => total + (points || 0), 0);
  }

  function roundScore(points) {
    return Number.isFinite(points) ? Math.min(100, Math.max(0, Math.round(points))) : 0;
  }

  function currentScores() {
    if (!data.run) return [0, 0, 0];
    const totals = data.run.levelScores.map(scores => sum(scores || []));
    if (data.run.attempt) totals[data.run.level] = sum(data.run.attempt.scores);
    return totals;
  }

  function updateRecord() {
    if (preview) return;
    const run = data.run;
    const scores = currentScores();
    const points = sum(scores);
    const key = run.name.toLocaleLowerCase("ru");
    let player = data.players.find(person => person.key === key);
    if (!player) {
      player = { key, name: run.name, points, scores, difficulty: difficultyKey(run.difficulty) };
      data.players.push(player);
    } else if (points > player.points || (points === player.points && !player.difficulty)) {
      player.difficulty = difficultyKey(run.difficulty);
      player.points = points;
      player.scores = scores;
    }
  }

  function updateNav() {
    for (const link of nav.querySelectorAll("a")) {
      const file = link.getAttribute("href");
      const i = levels.findIndex(level => level.file === file);
      if (preview) {
        if (file === "index.html") {
          link.textContent = "Выйти из просмотра";
          link.href = "index.html?difficulty=" + previewDifficulty;
        } else {
          link.href = previewUrl(file, previewDifficulty);
        }
      } else if (i !== -1 && (!data.run || data.run.done || i !== data.run.level)) {
        link.removeAttribute("href");
        link.setAttribute("aria-disabled", "true");
      }
    }
  }

  function updateTotal() {
    if (preview) {
      if (totalLine.childElementCount) return;
      totalLine.textContent = "Просмотр · Все уровни открыты · Без записи в рейтинг";
      if (!section) return;
      totalLine.classList.add("preview-tools");
      const demo = document.createElement("button");
      demo.type = "button";
      demo.textContent = "Проиграть анимацию победы";
      demo.onclick = previewVictory;
      totalLine.appendChild(demo);
      return;
    }
    totalLine.textContent =
      data.run ? data.run.name + " · Общий счёт: " + sum(currentScores()) + " / 900" : "";
    totalLine.hidden = !preview && (!data.run || Boolean(document.getElementById("player-form")));
  }

  function bindStart() {
    const form = document.getElementById("player-form");
    if (!form) return;
    const input = document.getElementById("player-name");
    const difficulty = document.getElementById("player-difficulty");
    const previews = document.querySelectorAll(".campaign-levels a");
    const savedGame = document.getElementById("saved-game");
    const resume = document.getElementById("resume-game");
    const message = document.getElementById("player-message");
    difficulty.value = difficultyKey(query.get("difficulty") || data.run?.difficulty);
    if (data.run && !data.run.done) {
      const run = data.run;
      const result = run.attempt?.result;
      const expired = run.attempt && run.attempt.deadline <= Date.now();
      const label = result || expired ? "Последняя попытка" : "Сохранённая игра";
      savedGame.querySelector("span").textContent = label + " · " + run.name +
        " · " + (run.level + 1) + ". " + currentLevel().title + " · " + settings().title;
      resume.href = currentLevel().file;
      if (result || expired) resume.textContent = "Результат уровня";
      savedGame.hidden = false;
    }
    difficulty.onchange = function () {
      previews.forEach((link, index) => {
        link.href = previewUrl(levels[index].file, difficulty.value);
      });
    };
    difficulty.onchange();
    form.onsubmit = function (event) {
      event.preventDefault();
      const name = input.value.trim().replace(/\s+/g, " ");
      if (!name) {
        message.textContent = "Введите имя игрока.";
        input.focus();
        return;
      }
      data.run = { name, difficulty: difficultyKey(difficulty.value), level: 0, levelScores: [null, null, null], attempt: null, done: false };
      if (save()) location.href = levels[0].file;
      else message.textContent = "Браузер заблокировал сохранение. Разрешите локальное хранилище для игры.";
    };
  }

  function showLeaderboard() {
    const standing = document.getElementById("score-leaderboard");
    if (!standing) return;
    const players = data.players.slice();
    players.sort((a, b) => b.points - a.points || a.name.localeCompare(b.name, "ru"));
    standing.replaceChildren();
    players.forEach((entry, index) => {
      const row = standing.insertRow();
      row.insertCell().textContent = index + 1;
      row.insertCell().textContent = entry.name;
      row.insertCell().textContent = difficulties[entry.difficulty]?.title || "—";
      row.insertCell().textContent = entry.points;
    });
    const clear = document.getElementById("clear-ranking");
    const message = document.getElementById("ranking-message");
    clear.hidden = preview || players.length === 0;
    message.hidden = players.length > 0 && players.every(entry => difficulties[entry.difficulty]);
    message.textContent = players.length ? "Прочерк означает, что сложность старого результата неизвестна." :
      "Здесь появятся очки после первого раунда игры на результат.";
    clear.onclick = function () {
      if (!window.confirm("Очистить рейтинг? Текущее прохождение сохранится.")) return;
      const cleared = { ...load(), players: [] };
      if (!save(cleared)) {
        message.textContent = "Не удалось очистить рейтинг.";
        message.hidden = false;
        return;
      }
      Object.assign(data, cleared);
      showLeaderboard();
    };

    const progress = document.getElementById("score-progress");
    const breakdown = document.getElementById("score-breakdown");
    breakdown.hidden = preview || !data.run;
    progress.textContent = "";
    if (!breakdown.hidden) {
      const count = data.run.levelScores.filter(Boolean).length;
      progress.textContent = data.run.name + " · Пройдено уровней: " + count + " из 3.";
      currentScores().forEach((total, i) => {
        document.getElementById("score-" + levels[i].mode).textContent = total + " / 300";
      });
    }
  }

  function makeControls() {
    const controls = document.createElement("div");
    const instructions = document.createElement("span");
    quitButton = document.createElement("button");
    controls.className = "level-controls";
    clock = document.createElement("strong");
    clock.setAttribute("role", "timer");
    instructions.textContent = "Сложность: " + settings().title + " · Проходной балл: " + currentLevel().pass + " / 300";
    quitButton.type = "button";
    quitButton.textContent = data.run.attempt.result ? "Результат уровня" : "Завершить досрочно";
    quitButton.onclick = function () {
      if (!active) {
        transition(currentLevel().mode);
        return;
      }
      const note = preview ? "Очки просмотра не сохраняются." :
        "Набранные очки сохранятся, но уровень не будет пройден.";
      if (window.confirm("Завершить уровень досрочно? " + note)) endLevel("quit");
      else if (!updateClock()) endLevel("time");
      else quitButton.blur();
    };
    controls.append(clock, instructions, quitButton);
    section.prepend(controls);
  }

  function updateClock() {
    const seconds = Math.max(0, Math.ceil((data.run.attempt.deadline - Date.now()) / 1000));
    clock.textContent = "Время " + Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
    clock.dataset.urgent = String(seconds <= 15);
    return seconds;
  }

  function enter(mode, actions) {
    if (!data.run) {
      location.replace("index.html");
      return null;
    }
    if (data.run.done) {
      location.replace("scores.html");
      return null;
    }
    const level = currentLevel();
    if (level.mode !== mode) {
      location.replace(level.file);
      return null;
    }

    hooks = actions;
    if (!data.run.attempt) {
      data.run.attempt = { seed: Math.floor(Math.random() * 4294967296), scores: [], deadline: Date.now() + level.limit * 1000, result: null };
      save();
    }
    const attempt = data.run.attempt;
    makeControls();
    const remaining = updateClock();
    if (attempt.result) {
      transition(mode);
      return null;
    }

    active = true;
    if (!remaining) {
      endLevel("time", false);
      return null;
    }
    ticker = setInterval(function () {
      if (!demoStarted && !updateClock()) endLevel("time");
    }, 200);
    return { round: attempt.scores.length, seed: attempt.seed, variants: attempt.variants };
  }

  function pick(items, seed, variants = []) {
    const pool = items.slice();
    for (let i = pool.length - 1; i > 0; i--) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const j = Math.floor(seed / 4294967296 * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, 3).map((item, index) => items[variants?.[index]] ?? item);
  }

  function reroll(items, round) {
    const attempt = data.run?.attempt;
    if (!active || round !== attempt?.scores.length) return null;
    if (!updateClock()) {
      endLevel("time");
      return null;
    }

    const previous = attempt.variants;
    const chosen = pick(items, attempt.seed, previous);
    const alternatives = items.filter(item => !chosen.includes(item));
    if (!alternatives.length) return null;
    const next = alternatives[Math.floor(Math.random() * alternatives.length)];
    attempt.variants = Array.isArray(previous) ? previous.slice() : [];
    attempt.variants[round] = items.indexOf(next);
    if (save()) return next;
    attempt.variants = previous;
    return null;
  }

  function showRoundScore(round, points) {
    const phrase = section.querySelector(".stack-text, .drop-sentence, .grow-sentence");
    const result = document.createElement("span");
    result.className = "round-summary";
    result.style.setProperty("--earned", points + "%");
    result.innerHTML = `
      <span class="round-check" aria-hidden="true">✓</span>
      Раунд ${round + 1} пройден
      <strong><span>0</span> / 100</strong>
    `;
    phrase.replaceChildren(result);
    animateTotal(result.querySelector("strong span"), points, 100);
  }

  function fireworks() {
    if (!demoStarted && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const canvas = document.createElement("canvas");
    canvas.className = "game-fireworks";
    canvas.setAttribute("aria-hidden", "true");
    dialog.prepend(canvas);
    const ctx = canvas.getContext("2d");
    const w = canvas.width = dialog.clientWidth;
    const h = canvas.height = dialog.clientHeight;
    const card = dialog.querySelector(".game-score-card");
    const side = (w - card.offsetWidth) / 2;
    const above = (h - card.offsetHeight) / 2;
    const colors = ["#ffc358", "#63dac8", "#ff8c77", "#a9c5ff", "#fface4"];
    const launches = [];
    const alongSides = side > above;
    const space = Math.max(side, above);
    let delay = 0;
    let far = false;
    for (let i = 0; i < 8; i++) {
      const radius = Math.min(125, space * (.42 + Math.random() * .24));
      const margin = space * (.3 + Math.random() * .4);
      far = i % 2 === 0 ? Math.random() < .5 : !far;
      const x = alongSides ? (far ? w - margin : margin) : w * (.15 + Math.random() * .7);
      const y = alongSides ? h * (.16 + Math.random() * .6) : (far ? h - margin : margin);
      const color = colors[Math.floor(Math.random() * colors.length)];
      launches.push({ x, y, radius, color, delay });
      delay += .16 + Math.random() * .22;
    }
    const start = performance.now();

    function line(x, y, endX, endY, color, size) {
      ctx.strokeStyle = color;
      ctx.lineWidth = size;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(endX, endY);
      ctx.stroke();
    }

    function draw(time) {
      if (!canvas.isConnected) return;
      const elapsed = (time - start) / 1000;
      ctx.clearRect(0, 0, w, h);
      ctx.lineCap = "round";
      for (let i = 0; i < launches.length; i++) {
        const { x, y, radius, color, delay } = launches[i];
        const t = elapsed - delay;
        if (t < 0 || t > 1.5) continue;
        if (t < .25) {
          const rise = 1 - t * 4;
          ctx.globalAlpha = 1 - rise;
          line(x, y + rise * 100, x, y + rise * 128 + 8, color, 2);
          line(x, y + rise * 100, x, y + rise * 100 + 1, "#fff5c9", 5);
          continue;
        }
        const age = (t - .25) / 1.25;
        const distance = radius * (1 - (1 - age) ** 3);
        if (age < .4) {
          ctx.globalAlpha = 1 - age / .4;
          line(x, y, x, y + 1, "#fff6cf", 16);
        }
        const fall = age * age * 74;
        ctx.globalAlpha = 1 - age * age;
        for (let j = 0; j < 36; j++) {
          const angle = j * Math.PI / 18 + i;
          const size = [1, .47, .83, .64][j % 4];
          const dx = Math.cos(angle) * size;
          const dy = Math.sin(angle) * size;
          const tail = Math.max(0, distance - 32 * (1 - age) ** 2);
          const px = x + dx * distance;
          const py = y + dy * distance + fall;
          const spark = j % 2 === 1 ? "#fff2af" : color;
          line(x + dx * tail, y + dy * tail + fall - age * 10, px, py, spark, 2.5);
          line(px, py, px, py + 1, "#fff8d8", 3.5);
          if (j % 2 === 0) {
            const starX = x + dx * distance * .38;
            const starY = y + dy * distance * .38 + fall * .55;
            const dot = 2 + Math.sin(age * 20 + j);
            line(starX, starY, starX, starY + 1, "#ffdd89", dot);
          }
        }
      }
      if (elapsed < delay + 1.5) requestAnimationFrame(draw);
      else canvas.remove();
    }
    requestAnimationFrame(draw);
  }

  function finish(mode, round, points, won = true) {
    if (!active || currentLevel().mode !== mode || round !== data.run.attempt.scores.length) return;
    if (!updateClock()) {
      endLevel("time");
      return;
    }
    const total = roundScore(points);
    data.run.attempt.scores.push(total);
    if (data.run.attempt.scores.length === 3) endLevel("played");
    else {
      if (won) showRoundScore(round, total);
      updateRecord();
      save();
      updateTotal();
    }
  }

  function endLevel(reason, capture = true) {
    if (!active) return;
    const run = data.run;
    const attempt = run.attempt;
    if (reason !== "played" && capture) {
      const partial = hooks.current();
      if (partial && partial.round === attempt.scores.length && partial.round < 3) {
        attempt.scores.push(roundScore(partial.points));
      }
    }
    const points = sum(attempt.scores);
    const passed = reason === "played" && points >= currentLevel().pass;
    attempt.result = { reason, points, passed };
    if (passed) run.levelScores[run.level] = attempt.scores.slice();
    active = false;
    clearInterval(ticker);
    if (capture) hooks.stop();
    quitButton.textContent = "Результат уровня";
    updateRecord();
    save();
    updateTotal();
    transition(currentLevel().mode);
  }

  function makeDialog(host) {
    const panel = document.createElement("dialog");
    panel.className = "game-score-dialog";
    panel.setAttribute("aria-labelledby", "game-score-title");
    panel.innerHTML = `
      <div class="game-score-card">
        <svg class="game-cup" viewBox="0 0 112 82" aria-hidden="true">
          <g fill="none" stroke="#bc7724" stroke-width="5" stroke-linejoin="round">
            <path d="M37 15H20Q20 38 43 39 M75 15H92Q92 38 69 39"/>
          </g>
          <path fill="#d78a28" d="M51 46H61V58L70 63H42L51 58Z"/>
          <path fill="#ffca55" d="M32 9H80Q79 51 56 51T32 9"/>
          <path fill="#eea332" d="M69 9H80Q79 50 56 51Q69 44 69 9"/>
          <path fill="#ffe5a1" d="M37 12H43Q43 30 47 37Q39 32 37 12"/>
          <rect x="29" y="6" width="54" height="7" rx="3" fill="#edaa37"/>
          <path fill="#fff9db" d="M56 18L59 25L67 26L61 32L63 40L56 36L49 40L51 32L45 26L53 25Z"/>
          <rect x="39" y="62" width="34" height="10" rx="2" fill="#466857"/>
          <rect x="35" y="70" width="42" height="6" rx="2" fill="#284c3f"/>
          <path class="cup-stars" fill="#db9225" d="M12 30L15 37L21 40L15 42L12 49L9 42L3 40L9 37Z M97 5L99 11L105 13L99 15L97 21L95 15L89 13L95 11Z M88 43L90 48L95 50L90 52L88 57L86 52L81 50L86 48Z"/>
        </svg>
        <h2 id="game-score-title" tabindex="-1" autofocus></h2>
        <p class="game-score-number">Очки <strong><span>0</span> / 300</strong></p>
        <p class="game-score-note"></p>
        <p class="game-score-next" hidden></p>
        <div class="player-actions">
          <button type="button" class="score-continue"></button>
          <a class="score-leave" href="scores.html">К рейтингу</a>
        </div>
      </div>
    `;
    host.appendChild(panel);
    panel.addEventListener("close", function () {
      if (panel.open) return;
      if (demoStarted) {
        data.run.attempt.deadline += Date.now() - demoStarted;
        demoStarted = 0;
        panel.querySelector(".game-score-number").hidden = false;
        panel.classList.remove("game-demo");
        totalLine.querySelector("button").blur();
      } else {
        cancelAnimationFrame(countFrame);
      }
      panel.querySelector(".game-fireworks")?.remove();
      for (const child of covered) child.inert = false;
      covered = [];
    });
    return panel;
  }

  function animateTotal(number, total, maximum = 300) {
    cancelAnimationFrame(countFrame);
    number.parentElement.setAttribute("aria-label", total + " из " + maximum + " очков");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      number.textContent = total;
      return;
    }
    number.textContent = "0";
    let startTime;
    function count(time) {
      if (!number.isConnected) return;
      if (startTime === undefined) startTime = time;
      const progress = Math.min(1, (time - startTime) / 750);
      number.textContent = Math.round(total * progress);
      if (progress < 1) countFrame = requestAnimationFrame(count);
    }
    countFrame = requestAnimationFrame(count);
  }

  function advance(passed) {
    if (preview) {
      location.reload();
      return;
    }
    const run = data.run;
    run.attempt = null;
    if (passed) {
      if (run.level === levels.length - 1) run.done = true;
      else run.level++;
    }
    save();
    location.href = run.done ? "scores.html" : currentLevel().file;
  }

  function previewVictory() {
    if (!preview || isOpen() || demoStarted) return;
    hooks.pause?.();
    demoStarted = Date.now();
    if (!dialog) dialog = makeDialog(section);
    dialog.classList.add("game-demo");
    dialog.querySelector("h2").textContent = "Победа!";
    dialog.querySelector(".game-score-number").hidden = true;
    dialog.querySelector(".game-score-note").textContent =
      "«" + currentLevel().title + "» — три раунда и не менее " + currentLevel().pass + " очков.";
    dialog.querySelector(".game-score-next").hidden = true;
    dialog.querySelector(".score-leave").hidden = true;
    const close = dialog.querySelector("button");
    close.textContent = "Закрыть";
    close.onclick = () => dialog.close();
    showResult(section, true);
  }

  function transition(mode) {
    if (!section || isOpen() || !data.run || currentLevel().mode !== mode || !data.run.attempt?.result) return;
    if (!dialog) dialog = makeDialog(section);
    const result = data.run.attempt.result;
    const level = currentLevel();
    const following = levels[data.run.level + 1];
    section.querySelector(".game-fireworks")?.remove();
    dialog.querySelector("h2").textContent = level.title;
    const note = dialog.querySelector(".game-score-note");
    note.textContent = result.passed ? "Уровень пройден." :
      result.reason === "time" ? "Время вышло." :
      result.reason === "quit" ? "Уровень завершён досрочно." :
      "Не хватило очков.";
    const requirement = dialog.querySelector(".game-score-next");
    requirement.hidden = preview || result.passed;
    const goal = following ? "Чтобы открыть «" + following.title + "»" : "Чтобы пройти последний уровень";
    requirement.textContent = goal + ", закончи три раунда и набери хотя бы " + level.pass + " очков.";
    const next = dialog.querySelector("button");
    const onward = following ? following.title + " →" : "К рейтингу";
    next.textContent = result.passed && !preview ? onward : "Повторить уровень";
    next.onclick = () => advance(result.passed);
    const leave = dialog.querySelector(".score-leave");
    leave.hidden = result.passed && !preview;
    if (preview) {
      leave.href = following ? previewUrl(following.file, previewDifficulty) : "index.html?difficulty=" + previewDifficulty;
      leave.textContent = following ? onward : "К выбору уровней";
    }
    showResult(section, result.passed);
    animateTotal(dialog.querySelector(".game-score-number span"), result.points);
  }

  function showResult(host, passed) {
    dialog.classList.toggle("game-won", passed);
    dialog.show();
    if (passed) fireworks();
    for (const child of host.children) {
      if (child === dialog || child.inert) continue;
      covered.push(child);
      child.inert = true;
    }
  }

  function isOpen() {
    return Boolean(dialog?.open);
  }

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && isOpen()) {
      event.preventDefault();
      dialog.close();
    }
  });
  window.addEventListener("pageshow", function (event) {
    if (event.persisted) location.reload();
  });
  window.addEventListener("storage", function (event) {
    if (preview || (event.key !== storageKey && event.key !== null)) return;
    const saved = load();
    data.players = saved.players;
    showLeaderboard();
  });
  if (location.hash.startsWith("#score=")) {
    const clean = new URL(location.href);
    clean.hash = "";
    window.history.replaceState(window.history.state, "", clean.href);
  }
  bindStart();
  showLeaderboard();

  return { enter, settings, pick, reroll, finish, transition, isOpen, isActive: () => active };
})();
