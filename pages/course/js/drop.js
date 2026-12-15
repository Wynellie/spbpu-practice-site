"use strict";

const settings = towerScore.settings();
const sentencePool = [
  ["Маленький", "робот", "нёс", "домой", "чай."],
  ["Голодный", "кот", "нашёл", "вкусный", "пирог."],
  ["Старый", "трактор", "снова", "увидел", "снег."],
  ["Утром", "ветер", "сдул", "лист", "дуба."],
  ["В", "парке", "сова", "нашла", "зонт."],
  ["Тихий", "пёс", "ждёт", "друга", "дома."]
];
const extraWords = ["поезд", "нота", "мел", "план", "груша", "метла"];
const colors = ["#9ab9c5", "#a9c5ad", "#d0b38e", "#c5adc9", "#c3bc92", "#b2bfd2"];
const rain = document.getElementById("drop-rain");
const tower = document.getElementById("drop-tower");
const stack = document.getElementById("drop-stack");
const target = document.getElementById("drop-target");
const sentenceLine = document.getElementById("drop-sentence");
const widthLabel = document.getElementById("drop-width");
const scoreLine = document.getElementById("drop-score");
const statusLine = document.getElementById("drop-status");
const nextButton = document.getElementById("drop-next");
const resetButton = document.getElementById("drop-reset");

let sentences = [];
let round = 0;
let roundDone = false;
let penalty = 0;
let placed = [];
let selected = null;
let drag = null;
let falling = [];
let rainFrame = 0;
let rainTime = 0;
const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
if (still) rain.classList.add("drop-still");

function makeBlock(option, tag) {
  const block = document.createElement(tag);
  const label = document.createElement("span");
  const width = document.createElement("small");
  block.className = "drop-block";
  if (option.size <= 2) block.classList.add("drop-small");
  block.style.setProperty("--size", option.size);
  block.style.setProperty("--color", option.color);
  label.textContent = option.word;
  width.textContent = option.size;
  block.append(label, width);
  return block;
}

function pickOption(option, button) {
  if (!towerScore.isActive() || roundDone) return;
  if (selected) selected.button.setAttribute("aria-pressed", "false");
  selected = { ...option, button };
  button.setAttribute("aria-pressed", "true");
  statusLine.textContent = "Выбрано: «" + option.word + "», ширина " + option.size + ". Донеси до башни или нажми «Поставить сюда».";
}

function turn(button, option, event) {
  if (!towerScore.isActive() || roundDone || drag || event.button !== 0) return;
  button.dataset.dragged = "false";
  const rect = button.getBoundingClientRect();
  drag = {
    button, option, id: event.pointerId,
    x: event.clientX, y: event.clientY,
    offsetX: event.clientX - rect.left,
    offsetY: event.clientY - rect.top,
    width: rect.width,
    ghost: null
  };
  button.setPointerCapture(event.pointerId);
}

function overTower(x, y) {
  const bounds = tower.getBoundingClientRect();
  return x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom;
}

const trail = document.getElementById("drop-trail");

function drawTrail(event) {
  const box = trail.parentElement.getBoundingClientRect();
  const ctx = trail.getContext("2d");
  if (trail.hidden) {
    trail.hidden = false;
    const scale = window.devicePixelRatio || 1;
    trail.width = Math.round(box.width * scale);
    trail.height = Math.round(box.height * scale);
    ctx.scale(scale, scale);
    const x = drag.x - box.left;
    const y = drag.y - box.top;
    ctx.fillStyle = "#305c4b";
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, 2 * Math.PI);
    ctx.fill();
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#305c4b";
    drag.trailX = x;
    drag.trailY = y;
  }
  const x = event.clientX - box.left;
  const y = event.clientY - box.top;
  ctx.beginPath();
  ctx.moveTo(drag.trailX, drag.trailY);
  ctx.lineTo(x, y);
  ctx.stroke();
  ctx.lineDashOffset += Math.hypot(x - drag.trailX, y - drag.trailY);
  drag.trailX = x;
  drag.trailY = y;
}

function move(event) {
  if (!drag || drag.id !== event.pointerId) return;
  if (!drag.ghost) {
    if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5) return;
    drag.ghost = makeBlock(drag.option, "div");
    drag.ghost.classList.add("drop-carried");
    drag.ghost.style.width = drag.width + "px";
    drag.button.dataset.dragged = "true";
    drag.button.classList.add("drop-held");
    document.body.appendChild(drag.ghost);
  }
  drawTrail(event);
  drag.ghost.style.left = event.clientX - drag.offsetX + "px";
  drag.ghost.style.top = event.clientY - drag.offsetY + "px";
  tower.classList.toggle("drop-over", overTower(event.clientX, event.clientY));
}

function clearDrag() {
  if (!drag) return;
  if (drag.ghost) {
    trail.hidden = true;
    drag.ghost.remove();
    const piece = falling.find(item => item.tile === drag.button);
    if (piece && !still) sendUp(piece);
  }
  drag.button.classList.remove("drop-held");
  tower.classList.remove("drop-over");
  drag = null;
}

function finish(event) {
  if (!drag || drag.id !== event.pointerId) return;
  const { ghost, option } = drag;
  clearDrag();
  if (!ghost) return;
  if (overTower(event.clientX, event.clientY)) install(option);
  else statusLine.textContent = "Донеси слово до поля с башней.";
}

function widest() {
  return placed.length ? placed[placed.length - 1].size - 1 : 10;
}

function totalWidth() {
  return placed.reduce((sum, option) => sum + option.size, 0);
}

function roundPoints() {
  return Math.max(0, Math.round(totalWidth() * 100 / 40) - penalty);
}

function penaltyPerError() {
  return 5 + round * 2 + settings.dropFine;
}

function reject(text) {
  const cost = penaltyPerError();
  penalty += cost;
  statusLine.textContent = text + " Штраф: −" + cost + " очков.";
  updateScore();
}

function install(option) {
  if (!towerScore.isActive() || roundDone) return;
  const words = sentences[round];
  const remaining = words.length - placed.length;
  if (option.word !== words[placed.length]) {
    reject("Сейчас нужно слово «" + words[placed.length] + "».");
    return;
  }
  if (option.size > widest()) {
    reject("Блок слишком широкий. Выбери блок поменьше.");
    return;
  }
  if (option.size < remaining) {
    reject("На следующие ярусы не хватит ширины. Возьми вариант пошире.");
    return;
  }
  placed.push(option);
  const tile = makeBlock(option, "li");
  stack.appendChild(tile);
  roundDone = placed.length === words.length;
  render();
  if (roundDone) {
    statusLine.textContent = words.join(" ");
    towerScore.finish("drop", round, roundPoints());
  } else {
    statusLine.textContent = "Ярус поставлен. Лови следующее слово.";
  }
}

function shuffled(items) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function newOptions(words) {
  const width = widest();
  const remaining = words.length - placed.length;
  const alt = width > remaining ? Math.max(remaining, width - 2) : Math.max(1, width - 1);
  const wide = width < 10 ? Math.min(10, width + 2) : 9;
  const word = words[placed.length];
  const sizes = [...new Set([width, alt, wide, 10, 1])].slice(0, 3);
  const fakes = shuffled(extraWords.slice()).slice(0, 3);
  const options = sizes.map(size => ({ word, size }));
  for (const word of fakes) options.push({ word, size: 3 + Math.floor(Math.random() * 8) });
  return shuffled(options);
}

function sendUp(piece) {
  piece.y = null;
  piece.tile.style.visibility = "hidden";
  piece.ready = rainTime + 100 + Math.random() * 650;
}

function overlapTimes(offset, velocity, min, max) {
  if (velocity === 0) return offset > min && offset < max ? [-Infinity, Infinity] : null;
  const first = (min - offset) / velocity;
  const last = (max - offset) / velocity;
  return [Math.min(first, last), Math.max(first, last)];
}

function fitsInRain(piece, x, y, speed, drift, fieldHeight) {
  const gap = 7;
  for (const other of falling) {
    if (other === piece || other.y === null || (drag?.ghost && other.tile === drag.button)) continue;
    const horizontal = overlapTimes(x - other.x, drift - other.drift, -piece.width - gap, other.width + gap);
    if (!horizontal) continue;
    const vertical = overlapTimes(y - other.y, speed - other.speed, -piece.height - gap, other.height + gap);
    if (!vertical) continue;

    const untilExit = Math.min((fieldHeight - y) / speed, (fieldHeight - other.y) / other.speed);
    const first = Math.max(0, horizontal[0], vertical[0]);
    const last = Math.min(untilExit, horizontal[1], vertical[1]);
    if (first < last) return false;
  }
  return true;
}

function positionPiece(piece) {
  piece.tile.style.transform = "translate(" + piece.x + "px, " + piece.y + "px)";
}

function launch(piece, scatter = false) {
  const span = Math.max(0, rain.clientWidth - piece.width - 6);
  const fieldHeight = rain.clientHeight;
  for (let i = 0; i < 32; i++) {
    const x = 3 + Math.random() * span;
    const endX = 3 + Math.random() * span;
    if (Math.abs(endX - x) < Math.min(48, span * 0.3)) continue;
    const y = scatter ? Math.random() * (fieldHeight - piece.height) : -piece.height;
    const speed = (30 + round * 9 + Math.random() * 74) * settings.dropSpeed;
    const drift = (endX - x) * speed / (fieldHeight - y);
    if (!fitsInRain(piece, x, y, speed, drift, fieldHeight)) continue;
    piece.x = x;
    piece.y = y;
    piece.speed = speed;
    piece.drift = drift;
    piece.tile.style.visibility = "";
    positionPiece(piece);
    return;
  }
  piece.ready = rainTime + 100 + Math.random() * 150;
}

function animateRain(time) {
  if (!towerScore.isActive()) return;
  if (towerScore.isOpen()) {
    rainFrame = requestAnimationFrame(animateRain);
    return;
  }
  const seconds = rainTime ? Math.min((time - rainTime) / 1000, 0.05) : 0;
  rainTime = time;
  for (const piece of falling) {
    if (piece.y === null || (drag?.ghost && piece.tile === drag.button)) continue;
    piece.x += piece.drift * seconds;
    piece.y += piece.speed * seconds;
    if (piece.y >= rain.clientHeight) sendUp(piece);
    else positionPiece(piece);
  }
  for (const piece of falling) {
    if (piece.y === null && time >= piece.ready) launch(piece);
  }
  rainFrame = requestAnimationFrame(animateRain);
}

function seedRain() {
  cancelAnimationFrame(rainFrame);
  rainTime = 0;
  if (still || falling.length === 0 || !towerScore.isActive()) return;
  clearDrag();
  for (const piece of falling) {
    piece.width = piece.tile.offsetWidth;
    piece.height = piece.tile.offsetHeight;
    sendUp(piece);
  }
  for (const piece of falling) launch(piece, true);
  rainFrame = requestAnimationFrame(animateRain);
}

function showRain(words) {
  newOptions(words).forEach((option, i) => {
    option.color = colors[i];
    const tile = makeBlock(option, "button");
    tile.type = "button";
    tile.classList.add("drop-falling");
    tile.setAttribute("aria-label", option.word + ", ширина " + option.size);
    tile.setAttribute("aria-pressed", "false");
    tile.title = option.word;
    tile.onpointerdown = event => turn(tile, option, event);
    tile.onpointermove = move;
    tile.onpointerup = finish;
    tile.onpointercancel = clearDrag;
    tile.onlostpointercapture = clearDrag;
    tile.onclick = event => {
      if (event.detail === 0 || tile.dataset.dragged !== "true") pickOption(option, tile);
    };
    rain.appendChild(tile);
    falling.push({ tile, x: 0, y: null, width: 0, height: 0, speed: 0, drift: 0, ready: 0 });
  });
  seedRain();
}

function updateScore() {
  const length = sentences[round].length;
  scoreLine.textContent = "Раунд " + (round + 1) + " / " + sentences.length +
    " · Ярусы: " + placed.length + " / " + length +
    " · Очки: " + roundPoints() + " / 100 · Штраф: " + penalty;
}

function render() {
  const words = sentences[round];
  selected = null;
  sentenceLine.replaceChildren();
  words.forEach((word, i) => {
    if (i) sentenceLine.append(" ");
    if (i === placed.length) {
      const mark = document.createElement("mark");
      mark.textContent = word;
      sentenceLine.appendChild(mark);
    } else {
      sentenceLine.append(word);
    }
  });
  updateScore();
  const min = words.length - placed.length;
  const max = widest();
  widthLabel.textContent = roundDone ? "Готово!" : "Ширина " + (min === max ? min : min + "–" + max);
  target.disabled = roundDone;
  target.hidden = roundDone;
  nextButton.hidden = !roundDone;
  resetButton.disabled = roundDone;
  cancelAnimationFrame(rainFrame);
  falling = [];
  rain.replaceChildren();
  if (!roundDone) showRain(words);
}

function restart() {
  if (!towerScore.isActive()) return;
  clearDrag();
  roundDone = false;
  penalty = 0;
  placed = [];
  stack.replaceChildren();
  statusLine.textContent = "Число под словом — ширина блока. За ошибку −" + penaltyPerError() + " очков.";
  render();
}

function stopGame() {
  cancelAnimationFrame(rainFrame);
  if (drag) {
    const { button, id } = drag;
    clearDrag();
    if (button.hasPointerCapture(id)) button.releasePointerCapture(id);
  }
  for (const piece of falling) piece.tile.disabled = true;
  target.disabled = true;
  resetButton.disabled = true;
  nextButton.hidden = true;
}

target.onclick = function () {
  if (!towerScore.isActive() || roundDone) return;
  if (selected) install(selected);
  else statusLine.textContent = "Сначала выбери падающее слово.";
};

resetButton.onclick = function () {
  if (roundDone) return;
  const words = towerScore.reroll(sentencePool, round);
  if (!words) return;
  sentences[round] = words;
  restart();
};
nextButton.onclick = function () {
  if (!roundDone || !towerScore.isActive()) return;
  round++;
  restart();
};
const session = towerScore.enter("drop", {
  stop: stopGame,
  pause: clearDrag,
  current: () => roundDone ? null : { round, points: roundPoints() }
});
if (session) {
  round = session.round;
  sentences = towerScore.pick(sentencePool, session.seed, session.variants);
  new ResizeObserver(seedRain).observe(rain);
  restart();
}
