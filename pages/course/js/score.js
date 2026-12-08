"use strict";

const towerScore = (function () {
  const scoreKey = "boltushka-round-scores";
  const nav = document.querySelector(".mode-nav");
  const totalLine = document.createElement("p");
  const standing = document.getElementById("score-leaderboard");
  const gameSection = document.querySelector(".stack-round, .drop-game, .grow-game");
  const best = new Map();
  const gamePoints = new Map();
  const nextGames = {
    stack: ["Поймай строку", "К «Словопаду»", "drop.html"],
    drop: ["Словопад", "К «Построй ярус»", "grow.html"],
    grow: ["Построй ярус", "Смотреть итоги", "scores.html"]
  };
  let scoreDialog;
  let countFrame = 0;
  let covered = [];

  totalLine.className = "score-total";
  nav.after(totalLine);

  function roundKey(mode, round) {
    return (mode === "stack" ? "stack2" : mode) + "-" + round;
  }

  function readScores(raw) {
    for (const entry of (raw || "").split(",")) {
      const match = /^(stack2|drop|grow)-([0-2]):(\d{1,3})$/.exec(entry);
      if (!match) continue;
      const key = match[1] + "-" + match[2];
      const points = Number(match[3]);
      if (points <= 100) best.set(key, Math.max(best.get(key) || 0, points));
    }
  }

  function serializedScores() {
    return [...best].map(([key, points]) => key + ":" + points).join(",");
  }

  function scoreHash() {
    return best.size ? "#score=" + serializedScores() : "";
  }

  function showLeaderboard(total) {
    const rows = [
      { name: "Попов Григорий (автор)", points: 742 },
      { name: "Вы", points: total }
    ];
    rows.sort((a, b) => b.points - a.points);
    standing.replaceChildren();
    rows.forEach((entry, index) => {
      const row = standing.insertRow();
      row.insertCell().textContent = index + 1;
      row.insertCell().textContent = entry.name;
      row.insertCell().textContent = entry.points + " / 900";
    });
    document.getElementById("score-progress").textContent = "С результатом " + best.size + " из 9 раундов.";
    for (const mode of ["stack", "drop", "grow"]) {
      let sum = 0;
      for (let i = 0; i < 3; i++) sum += best.get(roundKey(mode, i)) || 0;
      document.getElementById("score-" + mode).textContent = sum + " / 300";
    }
  }

  function refresh() {
    const total = [...best.values()].reduce((sum, points) => sum + points, 0);
    totalLine.textContent = "Общий счёт: " + total + " / 900";
    const hash = scoreHash();
    if (hash && location.hash !== hash) window.history.replaceState(window.history.state, "", hash);
    for (const link of nav.querySelectorAll("a")) link.hash = hash;
    try { localStorage.setItem(scoreKey, serializedScores()); } catch {}
    if (standing) showLeaderboard(total);
  }

  function makeDialog() {
    const dialog = document.createElement("dialog");
    dialog.className = "game-score-dialog";
    dialog.setAttribute("aria-labelledby", "game-score-title");
    dialog.innerHTML = `
      <div class="game-score-card">
        <div class="score-bars" aria-hidden="true"><span></span><span></span><span></span></div>
        <h2 id="game-score-title"></h2>
        <p class="game-score-number"><span>0</span> / 300</p>
        <p>Очки за три раунда</p>
        <button type="button" class="score-continue" autofocus></button>
      </div>
    `;
    dialog.addEventListener("close", function () {
      if (dialog.open) return;
      cancelAnimationFrame(countFrame);
      for (const child of covered) child.inert = false;
      covered = [];
    });
    gameSection.classList.add("game-score-host");
    gameSection.appendChild(dialog);
    return dialog;
  }

  function animateTotal(number, total) {
    cancelAnimationFrame(countFrame);
    number.parentElement.setAttribute("aria-label", total + " из 300 очков");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      number.textContent = total;
      return;
    }

    number.textContent = "0";
    let startTime;
    function count(time) {
      if (startTime === undefined) startTime = time;
      const progress = Math.min(1, (time - startTime) / 700);
      number.textContent = Math.round(total * (1 - (1 - progress) ** 2));
      if (progress < 1) countFrame = requestAnimationFrame(count);
    }
    countFrame = requestAnimationFrame(count);
  }

  function transition(mode) {
    if (!gameSection || isOpen()) return;
    if (!scoreDialog) scoreDialog = makeDialog();
    const [title, buttonText, page] = nextGames[mode];
    let total = 0;
    for (let i = 0; i < 3; i++) total += gamePoints.get(roundKey(mode, i)) || 0;
    scoreDialog.querySelector("h2").textContent = title;
    const next = scoreDialog.querySelector("button");
    next.textContent = buttonText;
    next.onclick = function () {
      scoreDialog.close();
      location.href = page + scoreHash();
    };
    scoreDialog.show();
    for (const child of gameSection.children) {
      if (child === scoreDialog || child.inert) continue;
      covered.push(child);
      child.inert = true;
    }
    animateTotal(scoreDialog.querySelector(".game-score-number span"), total);
  }

  function isOpen() {
    return Boolean(scoreDialog?.open);
  }

  function finish(mode, round, points) {
    const key = roundKey(mode, round);
    try { readScores(localStorage.getItem(scoreKey)); } catch {}
    gamePoints.set(key, points);
    best.set(key, Math.max(best.get(key) || 0, points));
    refresh();
    if (round === 2) transition(mode);
  }

  try { readScores(localStorage.getItem(scoreKey)); } catch {}
  if (location.hash.startsWith("#score=")) readScores(location.hash.slice(7));
  window.addEventListener("pageshow", function () {
    try { readScores(localStorage.getItem(scoreKey)); } catch {}
    refresh();
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && isOpen()) {
      event.preventDefault();
      scoreDialog.close();
    }
  });
  refresh();

  return { finish, transition, isOpen };
})();
