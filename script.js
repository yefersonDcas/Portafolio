(() => {
  const root = document.getElementById('ascii-terminal-portfolio');
  const page = document.documentElement;
  const preferenceKey = 'yeferson-portfolio-preferences';
  const terminal = root.querySelector('.terminal');
  const structure = root.querySelector('.terminal-structure');
  const panelWindow = root.querySelector('.terminal-panel-window');
  const track = root.querySelector('.terminal-track');
  const panels = Array.from(track.children);
  const sectionLinks = Array.from(root.querySelectorAll('.terminal-header a[href^="#"]'));
  const sectionStatus = root.querySelector('.terminal-panel-status');
  const sweep = root.querySelector('.terminal-transition');
  const field = root.querySelector('.terminal-field');
  const waterCanvas = root.querySelector('.terminal-water');
  const waterContext = waterCanvas.getContext('2d');
  const fishing = root.querySelector('.terminal-fishing');
  const fishingStatus = root.querySelector('.terminal-fishing-status');
  const measure = root.querySelector('.terminal-measure');
  const languageButton = root.querySelector('#ascii-language');
  const themeButton = root.querySelector('#ascii-theme');
  const toolbar = root.querySelector('.demo-toolbar');
  const button = toolbar.querySelector('button');
  const status = toolbar.querySelector('[role="status"]');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const duration = 2500;
  const assemblyStart = 1480;
  const rippleLife = 550;
  const haloExit = 220;
  const jumpTime = 980;
  const castGap = 1200;
  const holdTime = 3000;
  const scatterTime = 650;
  const panelDuration = 880;
  const wakeSpacing = 20;
  const wakeLife = 830;
  const fishArt = '><(((o>';
  const symbols = '.:+*/-#@';
  const messages = {
    es: {
      language: 'Idioma',
      switchLanguage: 'Cambiar a inglés',
      theme: 'Tema',
      dark: 'Oscuro',
      light: 'Claro',
      switchDark: 'Cambiar a tema oscuro',
      switchLight: 'Cambiar a tema claro',
      watch: 'Ver la entrada · 2,5 s',
      skip: 'Saltar la entrada',
      replay: 'Repetir la entrada · 2,5 s',
      ready: 'Portafolio visible.',
      caught: 'Pez pescado.',
      cast: count => `Lanzamiento ${count} de 5.`
    },
    en: {
      language: 'Language',
      switchLanguage: 'Switch to Spanish',
      theme: 'Theme',
      dark: 'Dark',
      light: 'Light',
      switchDark: 'Switch to dark theme',
      switchLight: 'Switch to light theme',
      watch: 'Play intro · 2.5 s',
      skip: 'Skip intro',
      replay: 'Replay intro · 2.5 s',
      ready: 'Portfolio visible.',
      caught: 'Fish caught.',
      cast: count => `Cast ${count} of 5.`
    }
  };
  let language = 'es';
  let introButtonLabel = 'watch';
  let activePanel = -1;
  let wheelTravel = 0;
  let lastWheelAt = -Infinity;
  let nextWheelAt = 0;
  let touchStart = null;
  let sweepAnimation;
  let panelDecode = null;
  let panelClarity = [];
  const canObserveVisibility = 'IntersectionObserver' in window;
  let inView = !canObserveVisibility;
  let introPlayed = reducedMotion.matches;
  let introStarted = null;
  let swellStarted = performance.now();
  let pointer = null;
  let fish = null;
  let castCount = 0;
  let lastCast = -Infinity;
  let fishTimer = 0;
  let frame = 0;
  let lastPaint = -Infinity;
  let lastTexture = '';
  let grid = null;

  const labels = Array.from(root.querySelectorAll('[data-decode]'), (cell, index) => {
    const copy = document.createElement('span');
    copy.className = 'terminal-copy';
    copy.textContent = cell.textContent;
    const decoding = document.createElement('span');
    decoding.className = 'terminal-decoding';
    decoding.setAttribute('aria-hidden', 'true');
    cell.replaceChildren(copy, decoding);
    return { copy, decoding, seed: (index + 1) * 131 };
  });
  const panelLabels = panels.map(panel => labels.filter(label => panel.contains(label.copy)));
  const translations = Array.from(root.querySelectorAll('[data-en]'), element => {
    const node = element.querySelector('.terminal-copy') || element;
    return { node, es: node.textContent, en: element.dataset.en };
  });
  const ariaTranslations = Array.from(root.querySelectorAll('[data-en-label]'), node => ({
    node,
    es: node.getAttribute('aria-label'),
    en: node.dataset.enLabel
  }));

  function setIntroLabel(key) {
    introButtonLabel = key;
    button.textContent = messages[language][key];
  }

  function applyPreferences(requestedLanguage, requestedTheme) {
    language = requestedLanguage === 'en' ? 'en' : 'es';
    const theme = requestedTheme === 'light' ? 'light' : 'dark';
    const strings = messages[language];
    page.lang = language;
    page.dataset.theme = theme;
    document.title = language === 'en'
      ? 'Yeferson David Casso Ruiz | Portfolio'
      : 'Yeferson David Casso Ruiz | Portafolio';
    languageButton.textContent = `${strings.language} [${language.toUpperCase()}]`;
    languageButton.setAttribute('aria-label', `${languageButton.textContent}. ${strings.switchLanguage}`);
    themeButton.textContent = `${strings.theme} [${strings[theme]}]`;
    const switchTheme = theme === 'dark' ? strings.switchLight : strings.switchDark;
    themeButton.setAttribute('aria-label', `${themeButton.textContent}. ${switchTheme}`);
    for (const entry of translations) entry.node.textContent = entry[language];
    for (const entry of ariaTranslations) entry.node.setAttribute('aria-label', entry[language]);
    setIntroLabel(introButtonLabel);
    if (status.textContent) status.textContent = messages[language].ready;
    if (fishingStatus.textContent) {
      fishingStatus.textContent = castCount ? messages[language].cast(castCount) : messages[language].caught;
    }
    fitField();
  }

  function restorePreferences() {
    let preferences;
    try {
      preferences = JSON.parse(window.localStorage.getItem(preferenceKey));
    } catch {
      // Preferences can be unavailable when opening a local file.
    }
    applyPreferences(preferences?.language, preferences?.theme);
  }

  function changePreferences(nextLanguage, nextTheme) {
    applyPreferences(nextLanguage, nextTheme);
    try {
      window.localStorage.setItem(preferenceKey, JSON.stringify({ language, theme: page.dataset.theme }));
    } catch {
      // The selected preferences still apply in this tab.
    }
  }

  function fraction(seed) {
    const hash = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b);
    return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
  }

  function glyph(seed) {
    return symbols[Math.floor(fraction(seed) * symbols.length)];
  }

  function decodeLabels(items, clarity, variation = 0) {
    for (const { copy, decoding, seed } of items) {
      const text = copy.textContent.replace(/\S/g, (original, index) => {
        const position = seed + index * 19;
        return fraction(position * 5) <= clarity ? original : glyph(position + variation);
      });
      if (decoding.textContent !== text) decoding.textContent = text;
    }
  }

  function finishPanelDecode() {
    panelDecode = null;
    track.classList.remove('is-decoding-panels');
  }

  function paintPanelDecode(now) {
    if (!panelDecode) return;
    const progress = Math.max(0, (now - panelDecode.started) / panelDuration);
    if (progress >= 1 || reducedMotion.matches) {
      finishPanelDecode();
      return;
    }

    const dissolve = Math.min(1, progress / .52);
    const reveal = Math.max(0, (progress - .27) / .73);
    const fade = dissolve * dissolve * (3 - 2 * dissolve);
    const rebuild = reveal * reveal * (3 - 2 * reveal);
    panelLabels.forEach((items, position) => {
      const initial = panelDecode.initial[position];
      const clarity = position === activePanel
        ? initial + (1 - initial) * rebuild
        : initial * (1 - fade);
      panelClarity[position] = clarity;
      panels[position].style.setProperty('--decoded-opacity', .69 + .31 * clarity);
      decodeLabels(items, clarity);
    });
  }

  function animateSweep(direction) {
    sweepAnimation?.cancel();
    if (!grid || reducedMotion.matches || !sweep.animate) return;

    const columns = Math.ceil(panelWindow.clientWidth * .58 / grid.cellWidth);
    const rows = Math.ceil(panelWindow.clientHeight / grid.cellHeight);
    const pattern = Array.from({ length: rows }, (_, row) =>
      Array.from({ length: columns }, (_, column) => {
        const seed = (row + 1) * 151 + (column + 1) * 61 + activePanel * 17;
        return fraction(seed) < .75 ? glyph(seed * 7) : ' ';
      }).join('')
    ).join('\n');
    sweep.textContent = pattern;
    const from = direction > 0 ? '178%' : '-108%';
    const to = direction > 0 ? '-108%' : '178%';
    sweepAnimation = sweep.animate([
      { transform: `translateX(${from})`, opacity: 0 },
      { opacity: .34, offset: .28 },
      { opacity: .27, offset: .68 },
      { transform: `translateX(${to})`, opacity: 0 }
    ], { duration: panelDuration, easing: 'ease-in-out' });
  }

  function showPanel(index, animate = true) {
    if (index < 0 || index >= panels.length || index === activePanel) return false;

    const previous = activePanel;
    const focusWasInPanel = panels[previous]?.contains(document.activeElement);
    activePanel = index;
    track.style.setProperty('--panel-index', index);
    panels.forEach((panel, position) => {
      panel.inert = position !== index;
    });
    const destination = '#' + panels[index].id;
    for (const link of sectionLinks) {
      if (link.getAttribute('href') === destination) {
        link.setAttribute('aria-current', 'location');
        if (focusWasInPanel) link.focus({ preventScroll: true });
        if (previous >= 0 && animate) {
          sectionStatus.textContent = link.getAttribute('aria-label') || link.querySelector('.terminal-copy').textContent;
        }
      } else {
        link.removeAttribute('aria-current');
      }
    }
    if (previous >= 0 && animate && !reducedMotion.matches) {
      const initial = panelDecode
        ? panelClarity.slice()
        : panels.map((_, position) => Number(position === previous));
      panelDecode = { started: performance.now(), initial };
      track.classList.add('is-decoding-panels');
      paintPanelDecode(panelDecode.started);
      if (grid?.water) measureWakeLines(grid.water.wake);
      animateSweep(Math.sign(index - previous));
      syncAnimation();
    } else if (panelDecode) {
      sweepAnimation?.cancel();
      finishPanelDecode();
    }
    return true;
  }

  function scrollPanels(event) {
    if (introStarted !== null || event.ctrlKey || event.metaKey) return;
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (!delta) return;
    const direction = Math.sign(delta);
    const next = activePanel + direction;
    if (next < 0 || next >= panels.length) return;

    event.preventDefault();
    const now = performance.now();
    if (now - lastWheelAt > 160 || Math.sign(wheelTravel) !== direction) wheelTravel = 0;
    lastWheelAt = now;
    if (now < nextWheelAt) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? panelWindow.clientHeight : 1;
    wheelTravel += delta * unit;
    if (Math.abs(wheelTravel) < 54) return;
    wheelTravel = 0;
    if (showPanel(next)) nextWheelAt = now + (reducedMotion.matches ? 190 : panelDuration + 70);
  }

  function contour(height, grain) {
    const band = ((height % 5.35) + 5.35) % 5.35;
    if (band < .32) return grain < .32 ? '+' : ':';
    if (band < .83) return grain < .45 ? ':' : '.';
    if (band < 1.7 || band > 4.93) return grain < .55 ? '.' : ' ';
    return grain < .07 ? '.' : ' ';
  }

  function fitWater({ width, height }, cellWidth) {
    if (!waterContext) return null;

    const pixelScale = Math.min(window.devicePixelRatio || 1, 2);
    waterCanvas.width = Math.ceil(width * pixelScale);
    waterCanvas.height = Math.ceil(height * pixelScale);
    waterContext.setTransform(waterCanvas.width / width, 0, 0, waterCanvas.height / height, 0, 0);
    const type = window.getComputedStyle(measure);
    waterContext.font = `${type.fontSize} ${type.fontFamily}`;
    waterContext.textAlign = 'center';
    waterContext.textBaseline = 'middle';
    const ink = type.getPropertyValue('--wave-ink').trim();
    const sky = type.getPropertyValue('--wave-sky').trim();
    const fishInk = type.getPropertyValue('--ink').trim();
    const hookInk = type.getPropertyValue('--signal').trim();

    const bands = [];
    const spacing = cellWidth * 1.23;
    const count = Math.ceil(width / spacing) + 3;
    const marks = '..:--~~.';
    for (let y = -10; y < height + 25;) {
      const band = bands.length;
      const depth = Math.max(0, Math.min(1, y / height));
      const points = Array.from({ length: count }, (_, column) => {
        const seed = (band + 1) * 691 + (column + 1) * 103;
        const grain = fraction(seed);
        return {
          x: (column - .8) * spacing,
          mark: grain < .72 ? marks[Math.floor(fraction(seed * 5) * marks.length)] : '',
          foam: fraction(seed * 11) < .29
        };
      });
      bands.push({ y, phase: band * .87, amplitude: 3.2 + 6.8 * depth ** 1.25, points });
      y += 25 + 23 * depth;
    }
    const columns = Math.ceil(width / wakeSpacing) + 3;
    const rows = Math.ceil(height / wakeSpacing) + 3;
    const wake = {
      columns,
      rows,
      heights: new Float32Array(columns * rows),
      speeds: new Float32Array(columns * rows),
      lines: [],
      left: 0,
      updatedAt: performance.now(),
      activeUntil: 0
    };
    return { width, height, bands, ink, sky, fishInk, hookInk, wake };
  }

  function measureWakeLines(wake) {
    const bounds = terminal.getBoundingClientRect();
    const trackLeft = track.getBoundingClientRect().left;
    const range = document.createRange();
    wake.left = trackLeft - bounds.left;
    wake.lines = panelLabels.flatMap(items => items.flatMap(({ copy }) => {
      range.selectNodeContents(copy);
      return Array.from(range.getClientRects())
        .filter(line => line.width > 5)
        .map(line => ({
          left: line.left - trackLeft,
          right: line.right - trackLeft,
          y: line.top - bounds.top + line.height * .68
        }));
    }));
  }

  function pushWater(water, travel) {
    const { wake, width, height } = water;
    const direction = Math.sign(travel);
    const force = Math.min(1, Math.abs(travel) / 13) * 2.8;
    const stirred = new Set();
    for (const line of wake.lines) {
      const left = Math.max(0, line.left + wake.left);
      const right = Math.min(width, line.right + wake.left);
      if (right - left < 9 || line.y < 0 || line.y > height) continue;

      const row = Math.round(line.y / wakeSpacing) + 1;
      const front = direction < 0 ? left - 9 : right + 9;
      for (const point of [front, (left + right) / 2]) {
        const col = Math.max(1, Math.min(wake.columns - 2, Math.round(point / wakeSpacing) + 1));
        const index = row * wake.columns + col;
        if (stirred.has(index)) continue;
        stirred.add(index);
        wake.speeds[index] = Math.min(4, wake.speeds[index] + force);
        const behind = col - direction;
        if (behind > 0 && behind < wake.columns - 1) {
          wake.speeds[index - direction] = Math.max(-4, wake.speeds[index - direction] - force * .88);
        }
      }
    }
    return stirred.size > 0;
  }

  function advanceWake(now) {
    const water = grid?.water;
    if (!water || reducedMotion.matches) return;
    const { wake } = water;
    const dt = Math.min(2, (now - wake.updatedAt) / (1000 / 60));
    if (dt < .4) return;
    wake.updatedAt = now;
    const { columns, rows, heights, speeds } = wake;

    if (wake.activeUntil && now >= wake.activeUntil) {
      heights.fill(0);
      speeds.fill(0);
      wake.activeUntil = 0;
    }
    if (panelDecode && wake.lines.length) {
      const left = track.getBoundingClientRect().left - terminal.getBoundingClientRect().left;
      const travel = left - wake.left;
      wake.left = left;
      if (Math.abs(travel) > .3 && pushWater(water, travel)) wake.activeUntil = now + wakeLife;
    }
    if (!wake.activeUntil) return;

    const damping = .88 ** dt;
    // Update momentum first so each cell sees the same surface.
    for (let row = 1; row < rows - 1; row++) {
      for (let col = 1; col < columns - 1; col++) {
        const index = row * columns + col;
        const slope = heights[index - 1] + heights[index + 1]
          + heights[index - columns] + heights[index + columns] - 4 * heights[index];
        speeds[index] = (speeds[index] + slope * .105 * dt) * damping;
      }
    }
    const decay = .986 ** dt;
    for (let index = 0; index < heights.length; index++) {
      heights[index] = Math.max(-14, Math.min(14, (heights[index] + speeds[index] * dt) * decay));
    }
  }

  function wakeHeight(wake, x, y) {
    const col = Math.max(0, Math.min(wake.columns - 1.001, x / wakeSpacing + 1));
    const row = Math.max(0, Math.min(wake.rows - 1.001, y / wakeSpacing + 1));
    const left = Math.floor(col);
    const top = Math.floor(row);
    const across = col - left;
    const down = row - top;
    const first = top * wake.columns + left;
    const second = first + wake.columns;
    const upper = wake.heights[first] * (1 - across) + wake.heights[first + 1] * across;
    const lower = wake.heights[second] * (1 - across) + wake.heights[second + 1] * across;
    return upper * (1 - down) + lower * down;
  }

  function paintHalo(water, now, strength) {
    if (!pointer) return;

    const { x, y, touch, leftAt } = pointer;
    const opacity = touch ? strength : leftAt === null ? 1 : 1 - (now - leftAt) / haloExit;
    if (opacity <= 0) return;

    const radius = grid.radius;
    const gradient = waterContext.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, `rgb(${water.sky})`);
    gradient.addColorStop(.38, `rgb(${water.sky})`);
    gradient.addColorStop(1, `rgb(${water.sky} / 0)`);
    waterContext.save();
    // Tint only the pixels that already belong to a glyph.
    waterContext.globalCompositeOperation = 'source-atop';
    waterContext.globalAlpha = Math.min(1, opacity);
    waterContext.fillStyle = gradient;
    waterContext.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    waterContext.restore();
  }

  function paintWater(water, now, strength) {
    const elapsed = reducedMotion.matches ? 0 : Math.max(0, now - swellStarted) / 1000;
    const wakeVisible = !reducedMotion.matches && now < water.wake.activeUntil;
    waterContext.clearRect(0, 0, water.width, water.height);
    waterContext.fillStyle = `rgb(${water.ink})`;

    for (const band of water.bands) {
      for (const point of band.points) {
        if (!point.mark && !point.foam) continue;
        const phase = point.x * .018 + band.phase - elapsed * .49;
        const crossWave = Math.sin(point.x * .010 - band.phase * .66 + elapsed * .27);
        const crest = Math.cos(phase);
        let x = point.x + Math.sin(phase) * band.amplitude * .19;
        let y = band.y - band.amplitude * (crest + .18 * Math.cos(phase * 2) + .25 * crossWave);
        const displacement = wakeVisible ? wakeHeight(water.wake, x, y) : 0;
        x += displacement * .38;
        y += displacement;
        let lift = 0;
        if (strength > 0) {
          const dx = x - pointer.x;
          const dy = y - pointer.y;
          const distance = Math.hypot(dx, dy);
          if (distance < grid.radius) {
            lift = strength * (1 - distance / grid.radius);
            const pulse = Math.cos(distance * .205 - now * .017) * lift;
            x += pulse * dx * .08;
            y += pulse * 4;
          }
        }
        if (point.mark) {
          const wakeFoam = Math.min(.16, Math.abs(displacement) * .022);
          waterContext.globalAlpha = Math.min(1, .42 + .24 * (crest * .5 + .5) + lift * .29 + wakeFoam);
          waterContext.fillText(point.mark, x, y);
        }
        if (point.foam) {
          waterContext.globalAlpha = .25 + .11 * (crest * .5 + .5);
          waterContext.fillText('.', x + 3, y + 8 + crossWave * 2);
        }
      }
    }

    paintHalo(water, now, strength);
    if (strength > 0) {
      const age = 1 - Math.max(0, (rippleLife - (now - pointer.at)) / rippleLife);
      const radius = grid.radius * (.2 + .8 * age);
      waterContext.fillStyle = `rgb(${water.sky})`;
      waterContext.globalAlpha = strength * .42;
      for (let step = 0; step < 10; step++) {
        const angle = step * Math.PI / 5;
        waterContext.fillText(step % 3 === 0 ? ':' : '.', pointer.x + Math.cos(angle) * radius,
          pointer.y + Math.sin(angle) * radius);
      }
    }
    paintFish(water, now);
  }

  function jumpProgress(now) {
    return Math.max(0, Math.min(1, (now - fish.jumpedAt) / jumpTime));
  }

  function jumpHeight(progress) {
    return 192 * progress * (1 - progress);
  }

  function paintFish(water, now) {
    if (!fish) return;
    const caught = fish.caughtAt !== null;
    const age = now - (caught ? fish.caughtAt : fish.jumpedAt);
    if (age >= (caught ? holdTime + scatterTime : jumpTime)) {
      fish = null;
      return;
    }

    const reduced = reducedMotion.matches;
    const progress = jumpProgress(now);
    const caughtLift = Math.min(1, age / 220);
    const lift = caught
      ? fish.lift + (48 - fish.lift) * (1 - (1 - caughtLift) ** 2)
      : jumpHeight(progress);
    const x = Math.max(42, Math.min(water.width - 42, fish.x));
    const waterline = Math.max(75, Math.min(water.height - 18, fish.y));
    const y = waterline - (reduced ? 48 : lift);

    waterContext.save();
    if (caught && age >= holdTime) {
      const scatter = reduced ? 0 : (age - holdTime) / scatterTime;
      const marks = '.:+*';
      waterContext.globalAlpha = 1 - scatter;
      for (let i = 0; i < 20; i++) {
        const angle = i * 2.4;
        const dx = (i % 9 - 4) * grid.cellWidth * .74;
        const dy = (Math.floor(i / 7) - 1) * grid.cellHeight * .76;
        waterContext.fillStyle = i % 3 === 0 ? water.hookInk : water.fishInk;
        waterContext.fillText(marks[i % marks.length],
          x + dx + Math.cos(angle) * scatter * 30,
          y + dy + (Math.sin(angle) * 21 - 10) * scatter);
      }
    } else {
      waterContext.globalAlpha = caught || reduced ? 1 : Math.min(1, progress * 12, (1 - progress) * 8);
      if (caught) {
        const hookX = x + grid.cellWidth * 2;
        waterContext.fillStyle = water.hookInk;
        for (let lineY = Math.max(8, y - 48); lineY < y - 12; lineY += grid.cellHeight * .84) {
          waterContext.fillText('|', hookX, lineY);
        }
        waterContext.fillText('J', hookX, y - 9);
      }
      waterContext.fillStyle = water.fishInk;
      waterContext.fillText(fishArt, x, y);
    }
    waterContext.restore();
  }

  function refreshFish() {
    window.clearTimeout(fishTimer);
    const now = performance.now();
    paint(now);
    if (!fish || !reducedMotion.matches) return;

    const jumpEnd = fish.jumpedAt + jumpTime;
    const holdEnd = fish.caughtAt + holdTime;
    const nextChange = fish.caughtAt === null ? jumpEnd : now < holdEnd ? holdEnd : holdEnd + scatterTime;
    fishTimer = window.setTimeout(refreshFish, Math.max(1, nextChange - now));
  }

  function castLine(event) {
    if (introStarted !== null || !grid?.water) return;
    const now = performance.now();
    if (fish?.caughtAt != null && now - fish.caughtAt < holdTime + scatterTime) return;

    castCount = now - lastCast <= castGap ? castCount + 1 : 1;
    lastCast = now;
    if (!fish || fish.caughtAt !== null || now - fish.jumpedAt >= jumpTime) {
      const bounds = terminal.getBoundingClientRect();
      fish = {
        x: event.detail ? event.clientX - bounds.left : bounds.width * .65,
        y: event.detail ? event.clientY - bounds.top : bounds.height * .68,
        jumpedAt: now,
        caughtAt: null
      };
    }
    if (castCount === 5) {
      fish.lift = jumpHeight(jumpProgress(now));
      fish.caughtAt = now;
      castCount = 0;
      lastCast = -Infinity;
      fishingStatus.textContent = messages[language].caught;
    } else {
      fishingStatus.textContent = messages[language].cast(castCount);
    }
    refreshFish();
  }

  function fitField() {
    const bounds = terminal.getBoundingClientRect();
    const size = measure.getBoundingClientRect();
    const cellWidth = size.width / 10;
    const cellHeight = size.height;
    if (!bounds.width || !bounds.height || !cellWidth || !cellHeight) return;

    const columns = Math.ceil(bounds.width / cellWidth);
    const rows = Math.ceil(bounds.height / cellHeight);
    const cells = Array.from({ length: rows }, (_, row) =>
      Array.from({ length: columns }, (_, column) => {
        const seed = (row + 1) * 1579 + (column + 1) * 73;
        const height = row * .6 + 3.7 * Math.sin(column * .105 + row * .021)
          + 2.2 * Math.cos(column * .047 - row * .095);
        const grain = fraction(seed * 3);
        return { seed, height, grain, threshold: fraction(seed * 11), mark: contour(height, grain) };
      })
    );

    grid = {
      cells,
      cellWidth,
      cellHeight,
      radius: Math.min(42, Math.max(28, bounds.width * .085)),
      water: fitWater(bounds, cellWidth),
      still: cells.map(row => row.map(cell => cell.mark).join('')).join('\n')
    };
    if (panelDecode && grid.water) measureWakeLines(grid.water.wake);
    paint(performance.now());
    syncAnimation();
  }

  function rippleMark(cell, x, y, strength, now) {
    const squaredDistance = (x - pointer.x) ** 2 + (y - pointer.y) ** 2;
    if (squaredDistance >= grid.radius ** 2) return cell.mark;

    const distance = Math.sqrt(squaredDistance);
    const localStrength = strength * (1 - distance / grid.radius);
    const wave = Math.cos(distance * .205 - now * .017);
    if (localStrength > .27 && wave > .8) return cell.grain < .34 ? '+' : ':';
    return contour(cell.height + wave * localStrength * 4, cell.grain);
  }

  function paint(now) {
    advanceWake(now);
    const elapsed = introStarted === null ? duration : now - introStarted;
    const progress = Math.max(0, Math.min(1, (elapsed - assemblyStart) / (duration - assemblyStart)));
    const beat = Math.floor(elapsed / 145);
    if (introStarted !== null) {
      structure.style.setProperty('--assembly', Math.min(1, progress * 1.75));
      decodeLabels(labels, progress, beat * 43);
    }
    paintPanelDecode(now);

    if (!grid) return;
    const remaining = pointer && !reducedMotion.matches ? rippleLife - (now - pointer.at) : 0;
    const strength = Math.max(0, Math.min(1, remaining / 380));
    const waterMix = grid.water ? progress ** 1.5 : 0;
    if (waterCanvas.style.opacity !== String(waterMix)) {
      waterCanvas.style.opacity = waterMix;
      field.style.opacity = 1 - waterMix;
    }
    if (waterMix > 0) paintWater(grid.water, now, strength);
    lastPaint = now;
    if (waterMix === 1) return;

    const texture = progress === 1 && strength === 0 ? grid.still
      : grid.cells.map((row, y) => row.map((cell, x) => {
        if (progress < cell.threshold) {
          const phase = cell.seed % 7 === beat % 7 ? beat * 47 : 0;
          return fraction(cell.seed + phase) < .38 ? glyph(cell.seed * 7 + phase) : ' ';
        }
        if (strength > 0) {
          return rippleMark(cell, (x + .5) * grid.cellWidth, (y + .5) * grid.cellHeight, strength, now);
        }
        return cell.mark;
      }).join('')).join('\n');
    if (texture !== lastTexture) {
      field.textContent = texture;
      lastTexture = texture;
    }
  }

  function syncAnimation() {
    const active = inView && !document.hidden && !reducedMotion.matches
      && (introStarted !== null || panelDecode || pointer || grid?.water);
    if (active && !frame) frame = window.requestAnimationFrame(update);
    else if (!active && frame) {
      window.cancelAnimationFrame(frame);
      frame = 0;
    }
  }

  function update(now) {
    frame = 0;
    if (introStarted !== null && now - introStarted >= duration) {
      finishIntro();
      return;
    }
    const haloExpired = pointer?.leftAt != null && now - pointer.leftAt >= haloExit;
    const pulseExpired = pointer && (pointer.touch || !grid?.water) && now - pointer.at >= rippleLife;
    if (haloExpired || pulseExpired) {
      pointer = null;
      paint(now);
    } else if (now - lastPaint >= (introStarted === null ? 15 : 32)) {
      paint(now);
    }
    syncAnimation();
  }

  function playIntro() {
    introPlayed = true;
    pointer = null;
    fish = null;
    castCount = 0;
    lastCast = -Infinity;
    window.clearTimeout(fishTimer);
    fishingStatus.textContent = '';
    fishing.disabled = true;
    introStarted = performance.now();
    swellStarted = introStarted + assemblyStart;
    terminal.classList.add('is-assembling');
    sweepAnimation?.cancel();
    finishPanelDecode();
    showPanel(0, false);
    structure.inert = true;
    setIntroLabel('skip');
    status.textContent = '';
    paint(introStarted);
    syncAnimation();
  }

  function finishIntro() {
    const now = performance.now();
    const wasPlaying = introStarted !== null;
    introStarted = null;
    pointer = null;
    if (frame) window.cancelAnimationFrame(frame);
    frame = 0;
    terminal.classList.remove('is-assembling');
    structure.inert = false;
    fishing.disabled = !waterContext;
    structure.style.removeProperty('--assembly');
    if (wasPlaying) {
      setIntroLabel('replay');
      status.textContent = messages[language].ready;
    }
    swellStarted = Math.min(swellStarted, now);
    paint(now);
    syncAnimation();
  }

  function followPointer(event) {
    if (introStarted !== null || !grid) return;
    const touch = event.pointerType === 'touch';
    if (touch && (event.type === 'pointermove' || reducedMotion.matches)) return;
    const bounds = terminal.getBoundingClientRect();
    const now = performance.now();
    pointer = {
      x: event.clientX - bounds.left,
      y: event.clientY - bounds.top,
      at: now,
      touch,
      leftAt: null
    };
    if (reducedMotion.matches) paint(now);
    else syncAnimation();
  }

  function releasePointer() {
    if (!pointer || pointer.touch) return;
    const now = performance.now();
    if (reducedMotion.matches) {
      pointer = null;
      paint(now);
    } else {
      pointer.leftAt = now;
    }
  }

  if (canObserveVisibility) {
    new IntersectionObserver(entries => {
      const entry = entries[entries.length - 1];
      inView = entry.isIntersecting;
      if (inView && entry.intersectionRatio >= .35 && !introPlayed && !reducedMotion.matches) playIntro();
      syncAnimation();
    }, { threshold: [0, .35] }).observe(terminal);
  }

  button.addEventListener('click', () => {
    if (introStarted !== null) finishIntro();
    else if (!reducedMotion.matches) playIntro();
  });
  languageButton.addEventListener('click', () => {
    changePreferences(language === 'es' ? 'en' : 'es', page.dataset.theme);
  });
  themeButton.addEventListener('click', () => {
    changePreferences(language, page.dataset.theme === 'dark' ? 'light' : 'dark');
  });
  sectionLinks.forEach(link => {
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const index = panels.findIndex(panel => '#' + panel.id === link.getAttribute('href'));
      showPanel(index);
    });
  });
  terminal.addEventListener('wheel', scrollPanels, { passive: false });
  terminal.addEventListener('keydown', event => {
    if (introStarted !== null || event.altKey || event.ctrlKey || event.metaKey) return;
    const direction = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (direction && showPanel(activePanel + direction)) event.preventDefault();
  });
  terminal.addEventListener('touchstart', event => {
    touchStart = event.touches.length === 1
      ? { x: event.touches[0].clientX, y: event.touches[0].clientY }
      : null;
  }, { passive: true });
  terminal.addEventListener('touchend', event => {
    const start = touchStart;
    touchStart = null;
    if (!start || introStarted !== null) return;
    const touch = event.changedTouches[0];
    const x = touch.clientX - start.x;
    const y = touch.clientY - start.y;
    if (Math.abs(x) > 48 && Math.abs(x) > Math.abs(y) * 1.3) {
      if (showPanel(activePanel - Math.sign(x))) event.preventDefault();
    }
  }, { passive: false });
  terminal.addEventListener('touchcancel', () => { touchStart = null; }, { passive: true });
  fishing.addEventListener('click', castLine);
  terminal.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'touch') followPointer(event);
  }, { passive: true });
  terminal.addEventListener('pointerleave', releasePointer);
  terminal.addEventListener('pointermove', followPointer, { passive: true });
  terminal.addEventListener('pointerdown', followPointer, { passive: true });
  reducedMotion.addEventListener('change', () => {
    toolbar.hidden = reducedMotion.matches;
    if (reducedMotion.matches) {
      sweepAnimation?.cancel();
      finishPanelDecode();
      finishIntro();
      if (fish) refreshFish();
    }
    else {
      window.clearTimeout(fishTimer);
      swellStarted = performance.now();
      syncAnimation();
    }
  });
  document.addEventListener('visibilitychange', syncAnimation);

  toolbar.hidden = reducedMotion.matches;
  fishing.disabled = !waterContext;
  panelWindow.dataset.horizontal = '';
  track.style.setProperty('--panel-duration', `${panelDuration}ms`);
  sweep.hidden = false;
  showPanel(0, false);
  restorePreferences();
  if ('ResizeObserver' in window) new ResizeObserver(fitField).observe(terminal);
  else window.addEventListener('resize', fitField);
})();
