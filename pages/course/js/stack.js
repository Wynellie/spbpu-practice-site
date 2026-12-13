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
  const world = document.getElementById("stack-world");
  const layerBox = document.getElementById("stack-layers");
  const excerpt = document.getElementById("stack-text");
  const progress = document.getElementById("stack-progress");
  const currentWord = document.getElementById("stack-word");
  const placeButton = document.getElementById("stack-place");
  const skipButton = document.getElementById("stack-skip");
  const slowButton = document.getElementById("stack-slow");
  const resetButton = document.getElementById("stack-reset");
  const nextButton = document.getElementById("stack-next");
  const eventLabel = document.getElementById("stack-event");
  const message = document.getElementById("stack-message");

  let layers = [];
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
      " · Очки " + roundPoints() + " / 100 · Штраф " + penalty +
      " · Жизни " + lives + " / 3 · Серия " + streak + " / 3 · Тормоз " + brake + " / 1";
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

  function makeBlock(layer, level) {
    const block = document.createElement("div");
    block.className = "stack-platform";
    block.style.left = layer.left + "%";
    block.style.width = layer.width + "%";
    block.style.bottom = level * 29 + "px";
    block.style.backgroundColor = layer.color;
    const label = document.createElement("span");
    label.textContent = layer.word;
    block.appendChild(label);
    return block;
  }

  function fitLayerLabels() {
    currentWord.hidden = true;
    for (const label of layerBox.querySelectorAll(".stack-platform span")) {
      const overflows = label.scrollWidth > label.clientWidth;
      label.style.visibility = overflows ? "hidden" : "";
      if (overflows && label.parentElement.classList.contains("stack-moving")) {
        currentWord.hidden = false;
        currentWord.style.setProperty("--tag-half", currentWord.offsetWidth / 2 + "px");
      }
    }
  }

  function movePlatform() {
    moving.element.style.left = moving.left + "%";
    currentWord.style.setProperty("--word-center", (moving.left + moving.width / 2) + "%");
  }

  function drawScene() {
    layerBox.replaceChildren();
    const visible = layers.slice(-6);
    for (let i = 0; i < visible.length; i++) {
      layerBox.appendChild(makeBlock(visible[i], i));
    }
    if (moving) {
      moving.element = makeBlock(moving, visible.length);
      moving.element.classList.add("stack-moving");
      layerBox.appendChild(moving.element);
      currentWord.style.setProperty("--word-floor", (visible.length * 29 + 76) + "px");
      movePlatform();
    }
    fitLayerLabels();
  }

  function dropEdge(overhang) {
    const piece = makeBlock(overhang, Math.min(layers.length, 6) - 1);
    piece.classList.add("stack-offcut");
    piece.onanimationend = function () { piece.remove(); };
    layerBox.appendChild(piece);
  }

  function animate(time) {
    if (!moving) return;
    const seconds = lastTime ? Math.min((time - lastTime) / 1000, 0.05) : 0;
    if (slowUntil && time >= slowUntil) {
      slowUntil = 0;
      updateHud();
    }
    let speed = (difficulty[chapter].speed + wordIndex * 0.25) * settings.stackSpeed;
    if (slowUntil) speed *= 0.45;
    const edge = 100 - moving.width;
    lastTime = time;
    if (heldBy !== null) {
      moving.left += moving.direction * speed * seconds;
      if (moving.left >= edge || moving.left <= 0) {
        moving.left = Math.max(0, Math.min(edge, moving.left));
        moving.direction = moving.left === 0 ? 1 : -1;
      }
      movePlatform();
    }
    frame = requestAnimationFrame(animate);
  }

  function deal(allowDecoy) {
    const top = layers[layers.length - 1];
    const fake = allowDecoy && Math.random() < difficulty[chapter].decoyChance;
    const fromLeft = Math.random() < 0.5;
    const word = story[wordIndex];
    const plainWord = word.toLowerCase().replace(/^[«"]|[»":,.!?]+$/g, "");
    moving = {
      left: fromLeft ? 0 : 100 - top.width,
      width: top.width,
      direction: fromLeft ? 1 : -1,
      word: fake ? (similar[plainWord] || decoys[Math.floor(Math.random() * decoys.length)]) : word,
      color: colors[wordIndex % colors.length],
      fake: fake
    };
    currentWord.textContent = moving.word;
    drawScene();
    updateHud();
  }

  function stopMotion() {
    cancelHold();
    cancelAnimationFrame(frame);
    frame = 0;
    moving = null;
    currentWord.hidden = true;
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
    message.textContent = text + " Заработано: " + roundPoints() + " из 100." +
      (last ? "" : " Переходим к следующему раунду.");
    if (!last && towerScore.isActive()) nextTimer = setTimeout(advance, won ? 1600 : 2100);
  }

  function loseLife(text) {
    const fine = difficulty[chapter].fine + settings.stackFine;
    penalty += fine;
    lives--;
    streak = 0;
    const note = text + " Штраф: −" + fine + " очков.";
    showExcerpt();
    if (lives === 0) {
      finish(note + " Жизни закончились.");
    } else {
      message.textContent = note;
      deal(false);
    }
  }

  function place() {
    if (!moving) return;
    if (moving.fake) {
      loseLife("Это лишнее слово. Потеряна жизнь.");
      return;
    }

    const top = layers[layers.length - 1];
    const left = Math.max(top.left, moving.left);
    const right = Math.min(top.left + top.width, moving.left + moving.width);
    if (right <= left) {
      const fine = difficulty[chapter].fine + settings.stackFine;
      penalty += fine;
      finish("Промах. Собрано слов: " + wordIndex + ". Штраф: −" + fine + " очков.");
      return;
    }

    const perfect = Math.abs(moving.left - top.left) <= difficulty[chapter].tolerance;
    const overhang = {
      left: moving.left < top.left ? moving.left : right,
      width: moving.width - (right - left),
      word: "",
      color: moving.color
    };
    layers.push({
      left: perfect ? top.left : left,
      width: perfect ? top.width : right - left,
      word: moving.word,
      color: moving.color
    });
    quality += perfect ? 1 : (right - left) / moving.width;
    wordIndex++;
    streak = perfect ? streak + 1 : 0;
    let note = perfect ? "Точное попадание!" : "Слово на башне.";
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
    if (!perfect) dropEdge(overhang);
  }

  function skip() {
    if (!moving) return;
    cancelHold();
    if (!moving.fake) {
      loseLife("Это слово было нужно. Потеряна жизнь.");
      return;
    }
    message.textContent = "Лишнее слово пропущено.";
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
    story = chapters[chapter];
    layers = [{ left: 22, width: 56, word: "", color: "#526584" }];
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
    if (!moving || event.altKey || event.ctrlKey || event.metaKey) return;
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

  new ResizeObserver(fitLayerLabels).observe(world);
  const session = towerScore.enter("stack", {
    stop: stopGame,
    current: () => activeRound ? { round: chapter, points: roundPoints() } : null
  });
  if (session) {
    chapters = towerScore.pick(phrasePool, session.seed, session.variants).map(text => text.split(" "));
    chapter = session.round;
    start();
  }
})();
