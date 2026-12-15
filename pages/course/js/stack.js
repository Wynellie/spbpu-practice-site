"use strict";

(function () {
  const settings = towerScore.settings();
  const phrasePool = [
    "Рыжий кот уснул на конспекте.",
    "Утром робот сварил чай и открыл окно.",
    "Старый трактор свернул за угол и исчез в тумане.",
    "Под вечер над парком зажглись фонари.",
    "Пёс утащил варежку и спрятал её в сарае.",
    "Мы нашли старую карту в пустой аудитории.",
    "За окном медленно кружились первые снежинки."
  ];
  const difficulty = [
    { speed: 24, decoyChance: 0.32, precision: 0.5, tolerance: 2, fine: 6 },
    { speed: 30, decoyChance: 0.40, precision: 0.65, tolerance: 1.8, fine: 9 },
    { speed: 36, decoyChance: 0.46, precision: 0.8, tolerance: 1.6, fine: 12 }
  ];
  const decoys = ["турникет", "фонарь", "шуршал", "пятница", "рюкзак", "чайник", "потом", "громко", "прыгал", "сапог", "зелёный", "карман"];
  const similar = {
    рыжий: "рыжего", кот: "коты", уснул: "проснулся", конспекте: "конспекта",
    утром: "вечером", робот: "роботы", сварил: "заварил", чай: "кофе", окно: "окна",
    старый: "новый", трактор: "тракторы", свернул: "вернулся", исчез: "исчезли", тумане: "тумана"
  };
  const colors = ["#81ac9b", "#86a7c3", "#ac9ec7", "#c99ba8", "#c9ad84"];
  const round = document.getElementById("stack-round");
  const canvas = document.getElementById("stack-world");
  const ctx = canvas.getContext("2d");
  const excerpt = document.getElementById("stack-text");
  const progress = document.getElementById("stack-progress");
  const placeButton = document.getElementById("stack-place");
  const skipButton = document.getElementById("stack-skip");
  const slowButton = document.getElementById("stack-slow");
  const brakeCount = document.getElementById("stack-brake");
  const resetButton = document.getElementById("stack-reset");
  const nextButton = document.getElementById("stack-next");
  const eventLabel = document.getElementById("stack-event");
  const message = document.getElementById("stack-message");

  const baseWidth = 84;
  const sizes = document.getElementById("stack-sizes");
  let layers = [];
  let choices = [];
  let choice = 0;
  let wideAt = 0;
  let moving;
  let chapter = 0;
  let chapters = [];
  let story = [];
  let wordIndex = 0;
  let lives = 3;
  let frame = 0;
  let lastTime = 0;
  let nextTimer = 0;
  let streak = 0;
  let brake = 1;
  let slowUntil = 0;
  let heldBy = null;
  let quality = 0;
  let penalty = 0;
  let activeRound = false;

  function roundPoints() {
    if (!story.length) return 0;
    const precision = difficulty[chapter].precision;
    const earned = (wordIndex * (1 - precision) + quality * precision) / story.length * 100;
    return Math.max(0, Math.min(100, Math.round(earned) - penalty));
  }

  function updateHud() {
    progress.textContent = "Раунд " + (chapter + 1) + " / " + chapters.length +
      " · Слова " + wordIndex + " / " + story.length +
      " · Очки " + roundPoints() + " · Жизни " + lives;
    brakeCount.textContent = brake;
    slowButton.disabled = !moving || brake === 0 || slowUntil > 0;
    eventLabel.hidden = !moving || slowUntil === 0;
  }

  function showExcerpt() {
    excerpt.replaceChildren();
    const first = Math.max(0, wordIndex - 4);
    const end = Math.min(story.length, wordIndex + 8);
    if (first > 0) excerpt.append("… ");
    for (let i = first; i < end; i++) {
      if (i > first) excerpt.append(" ");
      if (i === wordIndex) {
        const mark = document.createElement("mark");
        mark.textContent = story[i];
        excerpt.appendChild(mark);
      } else {
        excerpt.append(story[i]);
      }
    }
    if (end < story.length) excerpt.append(" …");
    updateHud();
  }

  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tilt = 0.24;
  let unit, height, depth, airGap, topLimit;
  let landedAt = null;
  let falling = [];

  function resizeScene() {
    const scale = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    unit = Math.min(470, w - 42) / 100;
    height = w < 400 ? 25 : 30;
    depth = w < 400 ? 17 : 24;
    airGap = depth + 10;
    topLimit = unit * 50 * tilt + height + airGap + depth + 33;
    ctx.setTransform(scale, scale * tilt, 0, scale, (w - depth) * scale / 2, 0);
    ctx.font = "bold " + (w < 400 ? 13 : 14) + "px Tahoma, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (layers.length) drawScene();
  }

  function surface(x, y, width, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + depth, y - depth);
    ctx.lineTo(x + width + depth, y - depth);
    ctx.lineTo(x + width, y);
    ctx.fill();
  }

  function drawBlock(block, y) {
    const x = (block.left - 50) * unit;
    const width = block.width * unit;
    const right = x + width;
    ctx.fillStyle = block.color;
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = "#18253236";
    ctx.fillRect(x, y + height - 1, width, 1);
    surface(x, y, width, block.color);
    surface(x, y, width, "#ffffff42");
    ctx.beginPath();
    ctx.moveTo(right, y);
    ctx.lineTo(right + depth, y - depth);
    ctx.lineTo(right + depth, y + height - depth);
    ctx.lineTo(right, y + height);
    ctx.fillStyle = block.color;
    ctx.fill();
    ctx.fillStyle = "#13283745";
    ctx.fill();

    const labelWidth = ctx.measureText(block.word).width + 8;
    ctx.fillStyle = "#102630";
    if (labelWidth <= width) {
      ctx.fillText(block.word, x + width / 2, y + height / 2);
    } else if (block === moving) {
      const bound = (canvas.clientWidth - labelWidth) / 2 - 5;
      const center = Math.max(-bound, Math.min(bound, x + (width + depth) / 2));
      ctx.save();
      ctx.translate(center, y - depth - 13 - tilt * width / 2);
      ctx.transform(1, -tilt, 0, 1, 0, 0);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(-labelWidth / 2, -11, labelWidth, 22);
      ctx.fillStyle = "#102630";
      ctx.fillText(block.word, 0, 0);
      ctx.restore();
    }
  }

  function drawScene() {
    const now = performance.now();
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    ctx.clearRect(-w, -h, w * 2, h * 3);
    const top = layers[layers.length - 1];
    const topY = h * .76 - layers.length * height;
    const base = Math.max(topLimit, topY);
    const t = landedAt === null ? 1 : Math.min(1, (now - landedAt) / 160);
    if (t === 1) landedAt = null;
    const lift = (1 - t * t) * airGap;
    const previousY = Math.max(topLimit, topY + height) - height;
    const y = previousY + (base - previousY) * t;

    layers.forEach((block, i) => {
      const level = layers.length - 1 - i;
      drawBlock(block, y + level * height - (level === 0 ? lift : 0));
    });

    if (moving) {
      const left = Math.max(top.left, moving.left);
      const right = Math.min(top.left + top.width, moving.left + moving.width);
      if (right > left) surface((left - 50) * unit, y - lift, (right - left) * unit, "#11233750");
      ctx.globalAlpha = Math.max(0, 3 * t - 2);
      drawBlock(moving, base - height - airGap);
      ctx.globalAlpha = 1;
    }

    falling = falling.filter(piece => now - piece.time < 650);
    for (const piece of falling) {
      const age = (now - piece.time) / 650;
      const center = (piece.left + piece.width / 2 - 50) * unit;
      ctx.save();
      ctx.translate(center + piece.side * 110 * age, y - height - airGap + age * age * (h + 200));
      ctx.rotate(piece.side * age * 1.15);
      ctx.translate(-center, 0);
      drawBlock(piece, 0);
      ctx.restore();
    }
  }

  function dropBlock() {
    if (still) return;
    const top = layers[layers.length - 1];
    const side = moving.left + moving.width / 2 < top.left + top.width / 2 ? -1 : 1;
    falling.push({ ...moving, side, time: performance.now() });
  }

  function animate(time) {
    const seconds = lastTime ? Math.min((time - lastTime) / 1000, 0.05) : 0;
    lastTime = time;
    if (slowUntil && time >= slowUntil) {
      slowUntil = 0;
      updateHud();
    }
    if (moving && heldBy !== null) {
      let speed = (difficulty[chapter].speed + wordIndex * 0.25) * settings.stackSpeed;
      if (slowUntil) speed *= 0.45;
      const edge = 100 - moving.width;
      moving.left += moving.direction * speed * seconds;
      if (moving.left >= edge || moving.left <= 0) {
        moving.left = Math.max(0, Math.min(edge, moving.left));
        moving.direction = moving.left === 0 ? 1 : -1;
      }
    }
    if (heldBy !== null || landedAt !== null || falling.length) drawScene();
    if (moving || landedAt !== null || falling.length) frame = requestAnimationFrame(animate);
  }

  function prepareBlocks() {
    const step = (baseWidth - 12) / (story.length + 1.5);
    let width = baseWidth;
    return story.map((word, i) => {
      const tooWide = Math.round(width) + 15;
      width -= step * (i === 0 ? 2 : i === 1 ? 1.5 : 1);
      const small = Math.round(width);
      const large = small + 2;
      const plain = word.toLowerCase().replace(/[.,!?]+$/g, "");
      const wrong = similar[plain] || decoys[Math.floor(Math.random() * decoys.length)];
      return [
        { word, width: small },
        { word, width: tooWide },
        { word, width: large },
        { word: wrong, width: small }
      ];
    });
  }

  function deal(first) {
    if (first) {
      choice = Math.random() < 0.5 ? 0 : 2;
      if (wordIndex === wideAt) choice = 1;
      else if (wordIndex > 0 && Math.random() < difficulty[chapter].decoyChance) choice++;
    } else {
      choice = (choice + 1) % choices[wordIndex].length;
    }
    showBlock();
  }

  function showBlock() {
    const block = choices[wordIndex][choice];
    const fromLeft = Math.random() < 0.5;
    moving = {
      left: fromLeft ? 0 : 100 - block.width,
      width: block.width,
      direction: fromLeft ? 1 : -1,
      word: block.word,
      color: colors[wordIndex % colors.length]
    };
    sizes.textContent = "Ширина блока " + moving.width + " · опоры " + layers[layers.length - 1].width;
    canvas.setAttribute("aria-label", "Текущий блок: " + moving.word + ". " + sizes.textContent);
    drawScene();
    updateHud();
  }

  function stopMotion() {
    cancelHold();
    moving = null;
    sizes.textContent = "";
    canvas.setAttribute("aria-label", "Собрано слов: " + wordIndex);
    placeButton.disabled = true;
    skipButton.disabled = true;
    slowUntil = 0;
    drawScene();
    updateHud();
  }

  function stopGame() {
    activeRound = false;
    clearTimeout(nextTimer);
    stopMotion();
    resetButton.hidden = true;
    nextButton.hidden = true;
  }

  function finish(text, won = false) {
    if (!activeRound) return;
    activeRound = false;
    stopMotion();
    const last = chapter === chapters.length - 1;
    nextButton.hidden = last;
    resetButton.hidden = true;
    towerScore.finish("stack", chapter, roundPoints(), won);
    message.textContent = won ? story.join(" ") : text + " Заработано: " + roundPoints() + " из 100.";
    if (!last) message.textContent += " Переходим к следующему раунду.";
    if (!last && towerScore.isActive()) nextTimer = setTimeout(advance, won ? 1600 : 2100);
  }

  function loseLife(text, retry = false) {
    dropBlock();
    const fine = difficulty[chapter].fine + settings.stackFine;
    penalty += fine;
    lives--;
    streak = 0;
    const note = text + " Штраф: −" + fine + ". Всего штрафов за раунд: −" + penalty + ".";
    showExcerpt();
    if (lives === 0) {
      finish(note + " Жизни закончились.");
    } else {
      message.textContent = note;
      if (retry) showBlock();
      else deal(false);
    }
  }

  function place() {
    if (!moving) return;
    const top = layers[layers.length - 1];
    if (moving.word !== story[wordIndex]) {
      loseLife("Лишнее слово.");
      return;
    }
    if (moving.width >= top.width) {
      loseLife("Блок слишком широкий. Такой блок нужно пропускать.");
      return;
    }

    const gap = top.width - moving.width;
    const offset = moving.left - top.left;
    if (offset + moving.width <= 0 || offset >= top.width) {
      dropBlock();
      const fine = difficulty[chapter].fine + settings.stackFine;
      penalty += fine;
      finish("Промах. Собрано слов: " + wordIndex + ". Штраф: −" + fine + " очков.");
      return;
    }
    if (offset < 0 || offset > gap) {
      loseLife("Край выступает за опору. Попробуй ещё раз.", true);
      return;
    }

    const error = Math.abs(offset - gap / 2);
    const perfect = error <= difficulty[chapter].tolerance;
    if (!still) landedAt = performance.now();
    layers.push({
      left: moving.left,
      width: moving.width,
      word: moving.word,
      color: moving.color
    });
    quality += perfect ? 1 : 1 - error / gap;
    wordIndex++;
    streak = perfect ? streak + 1 : 0;
    let note = perfect ? "Точное попадание! Серия " + streak + " из 3." : "Слово на башне.";
    if (streak === 3) {
      brake = 1;
      streak = 0;
      note = "Три точных попадания. Тормоз заряжен.";
    }
    showExcerpt();
    if (wordIndex === story.length) {
      finish("Фраза собрана!", true);
    } else {
      message.textContent = note;
      deal(true);
    }
  }

  function skip() {
    if (!moving) return;
    cancelHold();
    message.textContent = "Блок пропущен.";
    dropBlock();
    deal(false);
  }

  function slowDown() {
    if (!moving || brake === 0 || slowUntil > 0) return;
    brake = 0;
    slowUntil = lastTime + 2500;
    message.textContent = "Платформа замедлилась.";
    updateHud();
  }

  function start() {
    if (!towerScore.isActive()) return;
    cancelAnimationFrame(frame);
    clearTimeout(nextTimer);
    cancelHold();
    falling = [];
    landedAt = null;
    story = chapters[chapter];
    choices = prepareBlocks();
    wideAt = 1 + Math.floor(Math.random() * 2);
    layers = [{ left: (100 - baseWidth) / 2, width: baseWidth, word: "", color: "#526584" }];
    wordIndex = 0;
    quality = 0;
    penalty = 0;
    activeRound = true;
    lives = 3;
    streak = 0;
    brake = 1;
    slowUntil = 0;
    lastTime = 0;
    placeButton.disabled = false;
    skipButton.disabled = false;
    resetButton.hidden = false;
    nextButton.hidden = true;
    message.textContent = "";
    showExcerpt();
    deal(true);
    frame = requestAnimationFrame(animate);
    round.focus({ preventScroll: true });
  }

  function advance() {
    if (!towerScore.isActive()) return;
    chapter++;
    start();
  }

  function hold(source) {
    if (!moving || heldBy !== null) return false;
    heldBy = source;
    placeButton.classList.add("stack-held");
    return true;
  }

  function cancelHold() {
    heldBy = null;
    placeButton.classList.remove("stack-held");
  }

  function release(source) {
    if (heldBy !== source) return;
    cancelHold();
    place();
  }

  placeButton.onpointerdown = function (event) {
    if (event.button === 0 && hold(event.pointerId)) {
      placeButton.setPointerCapture(event.pointerId);
    }
  };
  placeButton.onpointerup = function (event) { release(event.pointerId); };
  placeButton.onlostpointercapture = function (event) {
    if (heldBy === event.pointerId) cancelHold();
  };
  placeButton.onpointercancel = placeButton.onlostpointercapture;
  skipButton.onclick = function () {
    skip();
    round.focus({ preventScroll: true });
  };
  slowButton.onclick = function () {
    slowDown();
    round.focus({ preventScroll: true });
  };
  resetButton.onclick = function () {
    if (!activeRound) return;
    const phrase = towerScore.reroll(phrasePool, chapter);
    if (!phrase) return;
    chapters[chapter] = phrase.split(" ");
    start();
  };
  nextButton.onclick = advance;
  document.addEventListener("keydown", function (event) {
    if (!moving || towerScore.isOpen() || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.code === "Space" && (event.target === placeButton || !event.target.closest("a, button"))) {
      event.preventDefault();
      if (!event.repeat) hold("space");
      return;
    }
    if (event.repeat) return;
    if (event.code === "KeyS") {
      event.preventDefault();
      skip();
    } else if (event.code === "KeyF") {
      event.preventDefault();
      slowDown();
    }
  });
  document.addEventListener("keyup", function (event) {
    if (event.code !== "Space" || heldBy !== "space") return;
    event.preventDefault();
    release("space");
  });
  window.addEventListener("blur", cancelHold);
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) cancelHold();
  });

  resizeScene();
  new ResizeObserver(resizeScene).observe(canvas);
  const session = towerScore.enter("stack", {
    stop: stopGame,
    pause: cancelHold,
    current: () => activeRound ? { round: chapter, points: roundPoints() } : null
  });
  if (session) {
    chapters = towerScore.pick(phrasePool, session.seed, session.variants).map(text => text.split(" "));
    chapter = session.round;
    start();
  }
})();
