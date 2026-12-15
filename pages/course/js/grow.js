"use strict";

const settings = towerScore.settings();
const planPool = [
  {
    sentence: "Рыжий кот устроился на крыше.",
    stock: 19,
    tiers: [
      { seed: [5, 7], pins: [3, 8] },
      { seed: [6, 8], pins: [5, 7] },
      { seed: [6, 7], pins: [4, 9] },
      { seed: [7, 8], pins: [6, 9] },
      { seed: [7, 8], pins: [8, 9] }
    ]
  },
  {
    sentence: "Утром робот вышел за кофе.",
    stock: 16,
    tiers: [
      { seed: [5, 7], pins: [4, 9] },
      { seed: [5, 7], pins: [4, 8] },
      { seed: [4, 6], pins: [3, 6] },
      { seed: [4, 5], pins: [2, 5] },
      { seed: [3, 4], pins: [3, 4] }
    ]
  },
  {
    sentence: "Под окном ветер гонял листья.",
    stock: 17,
    tiers: [
      { seed: [6, 8], pins: [4, 10] },
      { seed: [5, 7], pins: [3, 8] },
      { seed: [5, 6], pins: [4, 8] },
      { seed: [4, 5], pins: [4, 7] },
      { seed: [6, 7], pins: [5, 6] }
    ]
  },
  {
    sentence: "Сова спрятала ключ под книгой.",
    stock: 18,
    tiers: [
      { seed: [6, 7], pins: [4, 10] },
      { seed: [6, 8], pins: [3, 9] },
      { seed: [5, 6], pins: [4, 8] },
      { seed: [5, 6], pins: [5, 8] },
      { seed: [6, 7], pins: [6, 7] }
    ]
  },
  {
    sentence: "На столе лежали три яблока.",
    stock: 22,
    tiers: [
      { seed: [3, 5], pins: [2, 8] },
      { seed: [6, 7], pins: [4, 10] },
      { seed: [5, 6], pins: [3, 8] },
      { seed: [4, 5], pins: [5, 7] },
      { seed: [4, 5], pins: [5, 6] }
    ]
  },
  {
    sentence: "Дождь стучал по крыше сарая.",
    stock: 20,
    tiers: [
      { seed: [6, 8], pins: [5, 11] },
      { seed: [5, 7], pins: [4, 9] },
      { seed: [7, 9], pins: [6, 11] },
      { seed: [8, 9], pins: [7, 10] },
      { seed: [8, 9], pins: [8, 10] }
    ]
  }
];

const foundation = [1, 13];
const board = document.getElementById("grow-board");
const planText = document.getElementById("grow-plan");
const stockText = document.getElementById("grow-stock");
const scoreText = document.getElementById("grow-score");
const sentence = document.getElementById("grow-sentence");
const actions = document.querySelector(".grow-actions");
const hint = document.getElementById("grow-hint");
const statusLine = document.getElementById("grow-status");
const growLeft = document.getElementById("grow-left");
const growRight = document.getElementById("grow-right");
const placeButton = document.getElementById("grow-place");
const undoButton = document.getElementById("grow-undo");
const resetButton = document.getElementById("grow-reset");
const nextButton = document.getElementById("grow-next");

let planIndex = 0;
let plans = [];
let placed = [];
let draft = [];
let moveHistory = [];
let stock = 0;
let penalties = 0;

function width(range) {
  return range[1] - range[0] + 1;
}

function supportFits(range, support) {
  return range[0] >= support[0] && range[1] <= support[1] && width(range) < width(support);
}

function covers(range, pin) {
  return pin >= range[0] && pin <= range[1];
}

const guide = document.getElementById("grow-guide");
const warning = document.getElementById("grow-alert");
let problem = null;

function clearWarning() {
  if (!problem) return;
  problem = null;
  guide.hidden = warning.hidden = true;
  showHint(plans[planIndex].tiers, placed.length);
}

function warn(text, from, to, columns) {
  problem = { from, to, columns };
  warning.querySelector("strong").textContent = text;
  guide.hidden = warning.hidden = false;
  if (warning.getBoundingClientRect().top < 0) warning.scrollIntoView({ block: "nearest" });
  hint.parentElement.classList.remove("pins-covered");
  hint.textContent = "← и → — расширить ярус. Backspace — отменить ход. Enter — проверить и поставить.";
  drawGuide();
}

function drawGuide() {
  if (!problem) return;
  const { from, to, columns } = problem;
  const rows = [...board.querySelectorAll(".grow-row:not(.grow-heading)")].reverse();
  const start = rows[from + 1];
  const end = rows[to + 1];
  const cell = start.clientWidth / foundation[1];
  const scale = window.devicePixelRatio || 1;
  guide.width = Math.round(guide.clientWidth * scale);
  guide.height = Math.round(guide.clientHeight * scale);
  const ctx = guide.getContext("2d");
  ctx.scale(scale, scale);
  ctx.strokeStyle = "#b3321d";
  ctx.fillStyle = "rgba(255, 110, 53, .2)";
  ctx.lineWidth = 2;

  for (const col of columns) {
    const x = start.offsetLeft + (col - 1) * cell;
    const y = end.offsetTop + 2;
    ctx.fillRect(x + 2, y, cell - 4, end.offsetHeight - 4);
    ctx.strokeRect(x + 2, y, cell - 4, end.offsetHeight - 4);
    const middle = x + cell / 2;
    const pin = start.offsetTop + start.offsetHeight - 10;
    if (plans[planIndex].tiers[from].pins.includes(col)) {
      ctx.beginPath();
      ctx.arc(middle, pin, 8, 0, Math.PI * 2);
      ctx.stroke();
    } else if (from !== to) {
      ctx.strokeRect(x + 2, start.offsetTop + 2, cell - 4, start.offsetHeight - 4);
    }
    if (from === to) continue;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(middle, start.offsetTop + start.offsetHeight - 2);
    ctx.lineTo(middle, y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

warning.querySelector("button").onclick = function () {
  clearWarning();
  board.focus({ preventScroll: true });
};
new ResizeObserver(drawGuide).observe(board);

function explainSupport(required, active) {
  for (let i = 0; i < active; i++) {
    const lower = placed[i];
    const outside = required.filter(col => !covers(lower, col));
    const needed = width(required) + active - i;
    if (!outside.length && width(lower) >= needed) continue;

    const steps = 1 + moveHistory.filter(move => move.stage > i).length;
    const target = (i + 1) + "-й ярус";
    const text = outside.length
      ? "Не хватает опоры. Расширь " + target + " до " + (outside.length === 1 ? "клетки " : "клеток ") + outside.join(" и ") + "."
      : "Ярусы должны сужаться. Расширь " + target + ".";
    warn(text + " Назад — Backspace × " + steps + ".", active, i, outside.length ? outside : lower);
    return;
  }

  const support = placed[active - 1] || foundation;
  const extra = draft.filter(col => !covers(support, col));
  const text = extra.length ? "Блок выступает за край опоры." : "Ярусы одинаковой ширины.";
  warn(text + " Отмени лишние ходы клавишей Backspace.", active, active - 1, extra.length ? extra : support);
}

function mirror(plan) {
  const edgeSum = foundation[0] + foundation[1];
  const flip = ([left, right]) => [edgeSum - right, edgeSum - left];
  return {
    ...plan,
    tiers: plan.tiers.map(tier => ({ seed: flip(tier.seed), pins: flip(tier.pins) }))
  };
}

function roundPoints() {
  const tierCount = plans[planIndex].tiers.length;
  const base = Math.floor(70 * placed.length / tierCount);
  const bonus = placed.length === tierCount ? Math.min(stock * (30 / (3 - planIndex)), 30) : 0;
  return Math.max(0, base + bonus - penalties);
}

function stopGame() {
  clearWarning();
  for (const button of [growLeft, growRight, placeButton, undoButton, resetButton]) {
    button.disabled = true;
  }
  nextButton.hidden = true;
}

function canPlayRound() {
  return towerScore.isActive() && plans[planIndex] && placed.length < plans[planIndex].tiers.length;
}

function addPenalty(points, reason) {
  penalties += points;
  statusLine.textContent = reason + " Штраф: −" + points + " очков.";
  draw();
}

function makeRow(boardPart, title, range, pins = [], word = "") {
  const row = document.createElement("div");
  row.className = "grow-row " + boardPart;
  row.setAttribute("role", "img");
  row.setAttribute("aria-label", title + ". Клетки " + range[0] + "–" + range[1] +
    (pins.length ? ". Точки " + pins.join(" и ") : "") + ".");

  const block = document.createElement("span");
  block.className = "grow-block";
  block.style.gridColumn = range[0] + " / " + (range[1] + 1);
  block.textContent = word;
  row.appendChild(block);

  for (const pin of pins) {
    const marker = document.createElement("span");
    marker.className = "grow-pin";
    if (boardPart !== "grow-future" && covers(range, pin)) marker.classList.add("grow-covered");
    marker.style.gridColumn = pin;
    row.appendChild(marker);
  }
  return row;
}

function showHint(tiers, active) {
  if (active === tiers.length) {
    hint.parentElement.classList.remove("pins-covered");
    hint.textContent = planIndex === plans.length - 1 ? "Готово!" : "Башня готова! Нажми Enter для следующего раунда.";
    return;
  }
  const pins = tiers[active].pins;
  const covered = pins.every(pin => covers(draft, pin));
  hint.parentElement.classList.toggle("pins-covered", covered);
  if (!covered) {
    hint.textContent = "Закрой обе точки в жёлтом ряду. Одно нажатие ← или → добавляет клетку.";
  } else {
    hint.textContent = active < tiers.length - 1
      ? "Точки закрыты. Enter — поставить ярус. Каждый ярус должен быть у́же нижнего."
      : "Точки закрыты. Нажми Enter, чтобы завершить башню.";
  }
}

function draw() {
  clearWarning();
  const plan = plans[planIndex];
  const words = plan.sentence.split(" ");
  const active = placed.length;
  const done = active === plan.tiers.length;
  const header = document.createElement("div");
  header.className = "grow-row grow-heading";
  header.setAttribute("aria-hidden", "true");
  for (let column = 1; column <= foundation[1]; column++) {
    const label = document.createElement("span");
    label.textContent = column;
    header.appendChild(label);
  }

  board.replaceChildren(header);
  for (let i = plan.tiers.length - 1; i >= 0; i--) {
    const tier = plan.tiers[i];
    const kind = i < active ? "grow-placed" : i === active ? "grow-active" : "grow-future";
    const range = i < active ? placed[i] : i === active ? draft : tier.seed;
    board.appendChild(makeRow(kind, "Ярус " + (i + 1) + ", " + words[i], range, tier.pins, i <= active ? words[i] : ""));
  }
  board.appendChild(makeRow("grow-foundation", "Основание", foundation));

  sentence.replaceChildren();
  words.forEach((word, i) => {
    if (i > 0) sentence.append(" ");
    if (i === active) {
      const current = document.createElement("mark");
      current.textContent = word;
      sentence.appendChild(current);
    } else {
      sentence.append(word);
    }
  });

  planText.textContent = "Раунд " + (planIndex + 1) + " / " + plans.length +
    " · Ярусы " + active + " из " + plan.tiers.length;
  stockText.textContent = "Запас клеток: " + stock;
  scoreText.textContent = "Очки: " + roundPoints() + " из 100 · штраф: " + penalties;
  showHint(plan.tiers, active);
  const playable = canPlayRound();
  growLeft.disabled = !playable || stock === 0 || draft[0] === foundation[0];
  growRight.disabled = !playable || stock === 0 || draft[1] === foundation[1];
  placeButton.disabled = resetButton.disabled = !playable;
  undoButton.disabled = !playable || moveHistory.length === 0;
  actions.hidden = done;
  nextButton.hidden = !done || !towerScore.isActive();
}

function saveMove() {
  moveHistory.push({ stage: placed.length, draft: draft.slice(), stock });
}

function grow(side) {
  if (!canPlayRound() || (side === "left" ? growLeft.disabled : growRight.disabled)) return;
  saveMove();
  if (side === "left") draft[0]--;
  else draft[1]++;
  stock--;
  statusLine.textContent = "Ширина текущего яруса: " + width(draft) + " кл.";
  draw();
}

function place() {
  if (!canPlayRound()) return;
  const plan = plans[planIndex];
  const active = placed.length;
  const tier = plan.tiers[active];
  const support = placed[active - 1] || foundation;

  const required = [Math.min(tier.seed[0], tier.pins[0]), Math.max(tier.seed[1], tier.pins[1])];
  if (!supportFits(draft, support) || !supportFits(required, support)) {
    addPenalty(4 + planIndex, "Ярус не помещается на опоре.");
    explainSupport(required, active);
    return;
  }
  const missing = tier.pins.filter(pin => !covers(draft, pin));
  if (missing.length) {
    addPenalty(4 + planIndex, "Сначала накрой обе точки текущего ряда.");
    const needed = Math.max(0, draft[0] - tier.pins[0]) + Math.max(0, tier.pins[1] - draft[1]);
    const text = needed > stock ? "Не хватает клеток. Верни лишние в запас клавишей Backspace."
      : "Остались открытые точки. Закрой их блоком в жёлтом ряду.";
    warn(text, active, active, missing);
    return;
  }

  saveMove();
  placed.push(draft);
  const next = plan.tiers[placed.length];
  if (!next) {
    const points = roundPoints();
    statusLine.textContent = plan.sentence;
    draw();
    towerScore.finish("grow", planIndex, points);
    return;
  }
  draft = next.seed.slice();
  statusLine.textContent = "Ярус поставлен. Следующий должен быть уже и не выступать за края.";
  draw();
}

function undo() {
  if (!canPlayRound()) return;
  const last = moveHistory.pop();
  if (!last) return;
  placed.length = last.stage;
  draft = last.draft;
  stock = last.stock;
  addPenalty(2 + planIndex, "Ход отменён.");
}

function start() {
  if (!towerScore.isActive()) return;
  const plan = plans[planIndex];
  placed = [];
  draft = plan.tiers[0].seed.slice();
  moveHistory = [];
  stock = plan.stock - planIndex + settings.growStock;
  penalties = 0;
  statusLine.textContent = "Строй снизу вверх. Каждый ярус должен быть у́же нижнего и не выступать за края.";
  draw();
}

growLeft.onclick = () => grow("left");
growRight.onclick = () => grow("right");
for (const button of [growLeft, growRight, undoButton, resetButton]) {
  button.addEventListener("click", event => {
    if (event.detail) board.focus({ preventScroll: true });
  });
}
placeButton.onclick = place;
undoButton.onclick = undo;
resetButton.onclick = function () {
  const plan = towerScore.reroll(planPool, planIndex);
  if (!plan) return;
  plans[planIndex] = ((session.seed >>> planIndex) & 1) ? mirror(plan) : plan;
  start();
};
nextButton.onclick = function () {
  if (towerScore.isActive() && placed.length === plans[planIndex]?.tiers.length) {
    planIndex++;
    start();
  }
};

document.addEventListener("keydown", function (event) {
  if (!towerScore.isActive() || towerScore.isOpen() || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key === "Escape") clearWarning();
  if (["ArrowLeft", "ArrowRight", "Backspace"].includes(event.key)) {
    event.preventDefault();
    if (event.repeat) return;
    board.focus({ preventScroll: true });
    if (event.key === "Backspace") undo();
    else grow(event.key === "ArrowLeft" ? "left" : "right");
  } else if (event.key === "Enter" && !event.target.closest("a, button")) {
    event.preventDefault();
    if (event.repeat) return;
    if (!nextButton.hidden) nextButton.click();
    else place();
  }
});

const session = towerScore.enter("grow", {
  stop: stopGame,
  current: function () {
    return canPlayRound() ? { round: planIndex, points: roundPoints() } : null;
  }
});
if (session) {
  plans = towerScore.pick(planPool, session.seed, session.variants).map((plan, i) =>
    ((session.seed >>> i) & 1) ? mirror(plan) : plan
  );
  planIndex = session.round;
  start();
} else {
  stopGame();
  nextButton.hidden = true;
}
