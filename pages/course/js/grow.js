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
  const support = placed[active - 1] || foundation;
  const required = [Math.min(draft[0], ...pins), Math.max(draft[1], ...pins)];
  const covered = pins.every(pin => covers(draft, pin));
  hint.parentElement.classList.toggle("pins-covered", covered && supportFits(draft, support));
  if (!supportFits(required, support)) {
    hint.textContent = "Ярусу не хватает опоры. Нажми Backspace, чтобы отменить ход.";
  } else if (width(required) - width(draft) > stock) {
    hint.textContent = "Не хватает клеток. Нажми Backspace, чтобы вернуть их в запас.";
  } else if (!covered) {
    hint.textContent = "Закрой обе точки в жёлтом ряду. Одно нажатие ← или → добавляет клетку.";
  } else {
    hint.textContent = active < tiers.length - 1
      ? "Точки закрыты. Ярусы выше не должны выступать за края. Enter — поставить."
      : "Точки закрыты. Нажми Enter, чтобы завершить башню.";
  }
}

function draw() {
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
  growLeft.disabled = growRight.disabled = !playable || stock === 0;
  placeButton.disabled = resetButton.disabled = !playable;
  undoButton.disabled = !playable || moveHistory.length === 0;
  actions.hidden = done;
  nextButton.hidden = !done || !towerScore.isActive();
}

function saveMove() {
  moveHistory.push({ stage: placed.length, draft: draft.slice(), stock });
}

function grow(side) {
  if (!canPlayRound() || stock === 0) return;
  const active = placed.length;
  const support = placed[active - 1] || foundation;
  const enlarged = draft.slice();
  if (side === "left") enlarged[0]--;
  else enlarged[1]++;

  if (!supportFits(enlarged, support)) {
    statusLine.textContent = "Дальше расти нельзя. Ярус должен оставаться уже опоры и не выходить за её край.";
    return;
  }

  saveMove();
  draft = enlarged;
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

  if (!tier.pins.every(pin => covers(draft, pin))) {
    addPenalty(4 + planIndex, "Сначала накрой обе точки текущего ряда.");
    return;
  }
  if (!supportFits(draft, support)) {
    addPenalty(4 + planIndex, "Ярус не помещается на опоре. Отмени ход клавишей Backspace.");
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
