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
    const top = Math.min(layers.length, 5);
    const shift = layers.length - top;
    for (let i = 0; i < layers.length; i++) {
      layerBox.appendChild(makeBlock(layers[i], i - shift));
    }
    if (moving) {
      moving.element = makeBlock(moving, top);
      moving.element.classList.add("stack-moving");
      layerBox.appendChild(moving.element);
      currentWord.style.setProperty("--word-floor", (top * 29 + 76) + "px");
      movePlatform();
    }
    fitLayerLabels();
  }

  function dropBlock() {
    const piece = moving.element;
    piece.className = "stack-platform stack-falling";
    piece.onanimationend = function () { piece.remove(); };
    world.appendChild(piece);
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
    currentWord.textContent = moving.word;
    drawScene();
    updateHud();
  }

  function stopMotion() {
    cancelHold();
    cancelAnimationFrame(frame);
    frame = 0;
    moving = null;
    sizes.textContent = "";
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

  const landing = document.getElementById("stack-landing");

  function drawLanding(top) {
    landing.hidden = false;
    const ctx = landing.getContext("2d");
    ctx.clearRect(0, 0, landing.width, landing.height);
    ctx.fillStyle = "#344951";
    ctx.font = "bold 22px Tahoma, sans-serif";
    ctx.fillText("Последний ход", 16, 29);

    const scale = (landing.width - 32) / 100;
    const x = 16 + moving.left * scale;
    const left = 16 + top.left * scale;
    const right = left + top.width * scale;
    const end = x + moving.width * scale;
    ctx.fillStyle = "#526584";
    ctx.fillRect(left, 61, right - left, 16);
    ctx.fillStyle = "#b63e27";
    ctx.fillRect(x, 41, end - x, 16);
    const overlap = Math.min(end, right) - Math.max(x, left);
    if (overlap > 0) {
      ctx.fillStyle = "#348063";
      ctx.fillRect(Math.max(x, left), 41, overlap, 16);
    }
    ctx.fillStyle = "#fff";
    ctx.fillRect((left + right) / 2 - 1, 61, 2, 16);
    ctx.fillRect((x + end) / 2 - 1, 41, 2, 16);
  }

  function place() {
    if (!moving) return;
    const top = layers[layers.length - 1];
    if (moving.word !== story[wordIndex]) {
      loseLife("Лишнее слово.");
      return;
    }
    drawLanding(top);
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
    landing.hidden = true;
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
    landing.hidden = true;
    if (!towerScore.isActive()) return;
    cancelAnimationFrame(frame);
    clearTimeout(nextTimer);
    cancelHold();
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
    landing.hidden = true;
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

  new ResizeObserver(fitLayerLabels).observe(world);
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
