"use strict";

const plans = [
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
  }
];

const foundation = [1, 13];
const board = document.getElementById("grow-board");
const planText = document.getElementById("grow-plan");
const stockText = document.getElementById("grow-stock");
const sentence = document.getElementById("grow-sentence");
const statusLine = document.getElementById("grow-status");
const growLeft = document.getElementById("grow-left");
const growRight = document.getElementById("grow-right");
const placeButton = document.getElementById("grow-place");
const undoButton = document.getElementById("grow-undo");
const resetButton = document.getElementById("grow-reset");
const nextButton = document.getElementById("grow-next");

let planIndex = 0;
let placed = [];
let draft = [];
let moveHistory = [];
let stock = 0;

function width(range) {
  return range[1] - range[0] + 1;
}

function supportFits(range, support) {
  return range[0] >= support[0] && range[1] <= support[1] && width(range) < width(support);
}

function covers(range, pin) {
  return pin >= range[0] && pin <= range[1];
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
  growLeft.disabled = growRight.disabled = done || stock === 0;
  placeButton.disabled = done;
  undoButton.disabled = moveHistory.length === 0;
  nextButton.hidden = !done;
  nextButton.textContent = planIndex === plans.length - 1 ? "Посмотреть итоги" : "Следующий раунд";
}

function saveMove() {
  moveHistory.push({ stage: placed.length, draft: draft.slice(), stock });
}

function grow(side) {
  const active = placed.length;
  if (active === plans[planIndex].tiers.length || stock === 0) return;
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
  const plan = plans[planIndex];
  const active = placed.length;
  if (active === plan.tiers.length) return;
  const tier = plan.tiers[active];
  const support = placed[active - 1] || foundation;

  if (!tier.pins.every(pin => covers(draft, pin))) {
    statusLine.textContent = "Сначала накрой обе точки текущего ряда.";
    return;
  }
  if (!supportFits(draft, support)) {
    statusLine.textContent = "Ярус не помещается на опоре. Отмени ход и расширь ярус ниже.";
    return;
  }

  saveMove();
  placed.push(draft);
  const next = plan.tiers[placed.length];
  if (!next) {
    const bonus = Math.min(stock * 10, 30);
    statusLine.textContent = "Башня собрана. Заработано: " + (70 + bonus) + " из 100. Осталось клеток: " + stock + ".";
    towerScore.finish("grow", planIndex, 70 + bonus);
  } else {
    draft = next.seed.slice();
    const required = [Math.min(draft[0], ...next.pins), Math.max(draft[1], ...next.pins)];
    statusLine.textContent = supportFits(required, placed[active])
      ? "Ярус поставлен. Теперь расширяй следующий."
      : "Следующему ярусу не хватает опоры. Отмени установку и расширь ярус ниже.";
  }
  draw();
}

function undo() {
  const last = moveHistory.pop();
  if (!last) return;
  placed.length = last.stage;
  draft = last.draft;
  stock = last.stock;
  statusLine.textContent = "Ход отменён.";
  draw();
}

function start() {
  const plan = plans[planIndex];
  placed = [];
  draft = plan.tiers[0].seed.slice();
  moveHistory = [];
  stock = plan.stock;
  statusLine.textContent = "Начни с нижнего жёлтого ряда. Точки в верхних рядах понадобятся позже.";
  draw();
}

growLeft.onclick = () => grow("left");
growRight.onclick = () => grow("right");
placeButton.onclick = place;
undoButton.onclick = undo;
resetButton.onclick = start;
nextButton.onclick = function () {
  if (planIndex === plans.length - 1) towerScore.transition("grow");
  else {
    planIndex++;
    start();
  }
};

document.addEventListener("keydown", function (event) {
  if (towerScore.isOpen() || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key === "ArrowLeft") {
    event.preventDefault();
    grow("left");
  } else if (event.key === "ArrowRight") {
    event.preventDefault();
    grow("right");
  } else if (event.key === "Backspace") {
    event.preventDefault();
    undo();
  } else if (event.key === "Enter" && !event.target.closest("a, button")) {
    event.preventDefault();
    place();
  }
});

start();
