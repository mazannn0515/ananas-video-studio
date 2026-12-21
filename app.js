(() => {
  'use strict';

  // --- Tabs ---
  const tabButtons = document.querySelectorAll('.nav-tab');
  const tabPanels = document.querySelectorAll('.tab-panel');

  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      tabButtons.forEach((b) => b.classList.toggle('active', b === btn));
      tabPanels.forEach((p) => p.classList.toggle('active', p.id === `tab-${target}`));
    });
  });

  // --- Shared Watermark ---
  const defaultWmImg = new Image();
  defaultWmImg.crossOrigin = 'anonymous';
  defaultWmImg.src = 'watermark-small.png';
  let customWmImg = null;

  function getActiveWmImage(useCustom = false) {
    if (useCustom && customWmImg && customWmImg.complete) return customWmImg;
    return defaultWmImg;
  }

  function drawWatermark(ctx, canvasW, canvasH, wmImg, pos, sizePct, opacityPct) {
    if (!wmImg || !wmImg.complete || wmImg.naturalWidth === 0) return;
    const targetW = Math.round(canvasW * (sizePct / 100));
    const aspect = wmImg.naturalHeight / wmImg.naturalWidth;
    const targetH = Math.round(targetW * aspect);
    const pad = Math.round(Math.min(canvasW, canvasH) * 0.03);

    let x = pad;
    let y = pad;
    if (pos === 'bottom-right') {
      x = canvasW - targetW - pad;
      y = canvasH - targetH - pad;
    } else if (pos === 'bottom-left') {
      x = pad;
      y = canvasH - targetH - pad;
    } else if (pos === 'top-right') {
      x = canvasW - targetW - pad;
      y = pad;
    } else if (pos === 'center') {
      x = Math.round((canvasW - targetW) / 2);
      y = Math.round((canvasH - targetH) / 2);
    }

    ctx.save();
    ctx.globalAlpha = opacityPct / 100;
    ctx.drawImage(wmImg, x, y, targetW, targetH);
    ctx.restore();
  }

  function getSupportedMimeType() {
    const types = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    return types.find((t) => MediaRecorder.isTypeSupported(t)) || 'video/webm';
  }

  // --- Tab 1 Controls ---
  const promptInput = document.getElementById('promptInput');
  const modeT2VBtn = document.getElementById('modeT2VBtn');
  const modeI2VBtn = document.getElementById('modeI2VBtn');
  const i2vUploadBox = document.getElementById('i2vUploadBox');
  const i2vImageInput = document.getElementById('i2vImageInput');

  const modelCards = document.querySelectorAll('.model-card');
  const puterModelBox = document.getElementById('puterModelBox');
  const puterDuration = document.getElementById('puterDuration');
  const puterTestMode = document.getElementById('puterTestMode');
  const puterAuthStatus = document.getElementById('puterAuthStatus');
  const puterAuthBtn = document.getElementById('puterAuthBtn');
  const hfTokenBox = document.getElementById('hfTokenBox');
  const hfTokenInput = document.getElementById('hfTokenInput');
  const hfHelperBox = document.getElementById('hfHelperBox');
  const resolutionSelect = document.getElementById('resolutionSelect');

  let currentTaskMode = 't2v';
  let selectedProvider = 'puter';
  let selectedModelId = 'seedance-2-0-mini';

  const wmEnabled = document.getElementById('wmEnabled');
  const wmPosition = document.getElementById('wmPosition');
  const wmSize = document.getElementById('wmSize');
  const wmSizeVal = document.getElementById('wmSizeVal');
  const wmOpacity = document.getElementById('wmOpacity');
  const wmOpacityVal = document.getElementById('wmOpacityVal');

  const generateBtn = document.getElementById('generateBtn');
  const renderCanvas = document.getElementById('renderCanvas');
  const outputVideo = document.getElementById('outputVideo');
  const stagePlaceholder = document.getElementById('stagePlaceholder');
  const statusBadge = document.getElementById('statusBadge');
  const progressWrap = document.getElementById('progressWrap');
  const progressText = document.getElementById('progressText');
  const progressPct = document.getElementById('progressPct');
  const progressFill = document.getElementById('progressFill');
  const downloadBtn = document.getElementById('downloadBtn');
  const exportHint = document.getElementById('exportHint');
  const historyStrip = document.getElementById('historyStrip');

  [modeT2VBtn, modeI2VBtn].forEach((btn) => {
    btn.addEventListener('click', () => {
      currentTaskMode = btn.dataset.mode;
      modeT2VBtn.classList.toggle('active', currentTaskMode === 't2v');
      modeI2VBtn.classList.toggle('active', currentTaskMode === 'i2v');
      i2vUploadBox.style.display = currentTaskMode === 'i2v' ? 'block' : 'none';
    });
  });

  document.querySelectorAll('.chip-btn').forEach((chip) => {
    chip.addEventListener('click', () => {
      promptInput.value = chip.dataset.prompt;
    });
  });

  modelCards.forEach((card) => {
    card.addEventListener('click', () => {
      modelCards.forEach((c) => c.classList.toggle('selected', c === card));
      selectedProvider = card.dataset.provider;
      selectedModelId = card.dataset.model;
      puterModelBox.style.display = selectedProvider === 'puter' ? 'block' : 'none';
      hfTokenBox.style.display = selectedProvider === 'ltx' ? 'block' : 'none';
      hfHelperBox.classList.toggle('visible', selectedProvider === 'wan');
    });
  });

  wmSize.addEventListener('input', () => {
    wmSizeVal.textContent = `${wmSize.value}%`;
  });

  wmOpacity.addEventListener('input', () => {
    wmOpacityVal.textContent = `${wmOpacity.value}%`;
  });

  if (hfTokenInput) {
    hfTokenInput.value = localStorage.getItem('ananas_hf_token') || '';
    hfTokenInput.addEventListener('input', () => {
      localStorage.setItem('ananas_hf_token', hfTokenInput.value.trim());
    });
  }

  // --- Puter Auth Status ---
  async function refreshPuterAuth() {
    if (typeof puter === 'undefined' || !puter?.auth) {
      puterAuthStatus.textContent = 'Puter SDK недоступен';
      return;
    }
    try {
      if (puter.auth.isSignedIn()) {
        const user = await puter.auth.getUser();
        puterAuthStatus.innerHTML = `<span style="color:var(--accent-green);">● Подключён: ${user?.username || 'Puter'}</span>`;
        puterAuthBtn.textContent = 'Сменить аккаунт';
      } else {
        puterAuthStatus.textContent = '○ Нужен бесплатный вход в Puter';
        puterAuthBtn.textContent = 'Войти бесплатно';
      }
    } catch {
      puterAuthStatus.textContent = '○ Войдите в Puter';
    }
  }

  puterAuthBtn.addEventListener('click', async () => {
    if (typeof puter === 'undefined' || !puter?.auth) return;
    try {
      if (puter.auth.isSignedIn()) {
        await puter.auth.signOut();
      }
      await puter.auth.signIn();
      await refreshPuterAuth();
    } catch (e) {
      puterAuthStatus.textContent = `Ошибка входа: ${e?.message || 'отменено'}`;
    }
  });

  setTimeout(refreshPuterAuth, 400);

  function setProgress(text, pct) {
    progressWrap.classList.add('visible');
    progressText.textContent = text;
    progressPct.textContent = `${Math.round(pct)}%`;
    progressFill.style.width = `${Math.min(100, Math.max(0, pct))}%`;
  }

  function addToHistory(url, label) {
    const item = document.createElement('div');
    item.className = 'history-item';
    const vid = document.createElement('video');
    vid.src = url;
    vid.muted = true;
    vid.playsInline = true;
    const meta = document.createElement('div');
    meta.className = 'hist-meta';
    meta.textContent = label;
    item.appendChild(vid);
    item.appendChild(meta);
    item.addEventListener('click', () => {
      outputVideo.src = url;
      outputVideo.style.display = 'block';
      stagePlaceholder.style.display = 'none';
      downloadBtn.href = url;
      downloadBtn.style.display = 'inline-flex';
    });
    historyStrip.prepend(item);
  }

  // --- Watermark Overlay Pass on Generated Video ---
  async function applyWatermarkToVideoUrl(videoUrl) {
    const tmpVideo = document.createElement('video');
    tmpVideo.crossOrigin = 'anonymous';
    tmpVideo.muted = true;
    tmpVideo.playsInline = true;
    tmpVideo.src = videoUrl;

    await new Promise((resolve, reject) => {
      tmpVideo.onloadeddata = resolve;
      tmpVideo.onerror = () => reject(new Error('CORS'));
    });

    const vw = tmpVideo.videoWidth || 1280;
    const vh = tmpVideo.videoHeight || 720;
    renderCanvas.width = vw;
    renderCanvas.height = vh;
    const ctx = renderCanvas.getContext('2d');

    const stream = renderCanvas.captureStream(24);
    const mimeType = getSupportedMimeType();
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_500_000 });
    const chunks = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    const donePromise = new Promise((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    });

    tmpVideo.currentTime = 0;
    await new Promise((r) => {
      tmpVideo.onseeked = r;
    });

    recorder.start(100);
    await tmpVideo.play();

    function drawFrame() {
      if (tmpVideo.paused || tmpVideo.ended) {
        recorder.stop();
        return;
      }
      ctx.drawImage(tmpVideo, 0, 0, vw, vh);
      if (wmEnabled.checked) {
        drawWatermark(
          ctx,
          vw,
          vh,
          getActiveWmImage(false),
          wmPosition.value,
          parseInt(wmSize.value, 10),
          parseInt(wmOpacity.value, 10)
        );
      }
      const pct = tmpVideo.duration ? 78 + (tmpVideo.currentTime / tmpVideo.duration) * 22 : 88;
      setProgress('Наложение ватермарки ananas-bot...', pct);
      requestAnimationFrame(drawFrame);
    }
    requestAnimationFrame(drawFrame);

    return await donePromise;
  }

  async function finalizeVideoResult(remoteUrl, modelLabel) {
    let finalUrl = remoteUrl;
    let ext = 'mp4';
    let watermarked = false;

    if (wmEnabled.checked) {
      setProgress('Накладываем ватермарку ananas-bot...', 78);
      try {
        const wmBlob = await applyWatermarkToVideoUrl(remoteUrl);
        finalUrl = URL.createObjectURL(wmBlob);
        ext = 'webm';
        watermarked = true;
      } catch {
        finalUrl = remoteUrl;
      }
    }

    outputVideo.src = finalUrl;
    outputVideo.style.display = 'block';
    renderCanvas.style.display = 'none';
    downloadBtn.href = finalUrl;
    downloadBtn.download = `ananas-bot-${Date.now()}.${ext}`;
    downloadBtn.style.display = 'inline-flex';

    exportHint.textContent = watermarked
      ? 'Ватермарка ananas-bot вшита в видео!'
      : 'Видео готово! Если нужно вшить ватермарку в скачанный MP4, используйте вкладку «💧 Ватермарка».';

    addToHistory(finalUrl, modelLabel);
    setProgress('Готово! Видео успешно создано.', 100);
    statusBadge.textContent = 'Готово';
    statusBadge.className = 'free-tag';
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  // --- Generate Button ---
  generateBtn.addEventListener('click', async () => {
    const prompt =
      promptInput.value.trim() ||
      'Cyberpunk pineapple robot with glowing red laser eyes walking in neon rain, cinematic';
    const size = resolutionSelect.value;

    if (selectedProvider === 'wan') {
      hfHelperBox.classList.add('visible');
      window.open('https://huggingface.co/spaces/Wan-AI/Wan2.1', '_blank', 'noopener');
      return;
    }

    let inputRefDataUri = null;
    if (currentTaskMode === 'i2v') {
      const file = i2vImageInput?.files?.[0];
      if (!file) {
        statusBadge.textContent = 'Нет фото';
        statusBadge.className = 'free-tag warn';
        setProgress('В режиме «Оживить фото» выберите стартовую картинку.', 0);
        return;
      }
      inputRefDataUri = await readFileAsDataUrl(file);
    }

    renderCanvas.style.display = 'none';
    outputVideo.style.display = 'none';
    stagePlaceholder.style.display = 'none';
    downloadBtn.style.display = 'none';
    generateBtn.disabled = true;
    statusBadge.textContent = 'Генерация...';
    statusBadge.className = 'free-tag warn';

    if (selectedProvider === 'puter') {
      try {
        if (typeof puter === 'undefined' || !puter?.ai?.txt2vid) {
          throw new Error('Puter SDK не загрузился.');
        }
        if (!puter.auth.isSignedIn()) {
          setProgress('Выполните бесплатный вход в Puter во всплывающем окне...', 10);
          await puter.auth.signIn();
          await refreshPuterAuth();
        }

        let model = selectedModelId;
        if (currentTaskMode === 'i2v' && model === 'wan-ai/wan2.7-t2v') {
          model = 'wan-ai/wan2.7-i2v';
        }
        const seconds = parseInt(puterDuration.value, 10) || 4;
        const testMode = puterTestMode.checked;

        let elapsed = 0;
        setProgress(`Отправка задачи в ${model}...`, 18);
        const ticker = setInterval(() => {
          elapsed += 2;
          setProgress(`Нейросеть ${model} рендерит видео (${elapsed} сек)...`, Math.min(74, 20 + elapsed * 0.7));
        }, 2000);

        const opts = {
          model,
          seconds,
          size,
          test_mode: testMode,
        };
        if (inputRefDataUri) opts.input_reference = inputRefDataUri;

        let videoEl;
        try {
          videoEl = await puter.ai.txt2vid(prompt, opts);
        } finally {
          clearInterval(ticker);
        }

        const remoteUrl = videoEl?.src || String(videoEl);
        if (!remoteUrl) throw new Error('Провайдер не вернул видео.');
        await finalizeVideoResult(remoteUrl, testMode ? 'Тест-клип' : model);
      } catch (err) {
        console.error(err);
        statusBadge.textContent = 'Ошибка';
        const msg = err?.message || err?.code || 'Проверьте баланс или вход в Puter';
        setProgress(`Puter AI: ${msg}`, 0);
      } finally {
        generateBtn.disabled = false;
      }
      return;
    }

    // LTX-Video Hugging Face ZeroGPU
    if (selectedProvider === 'ltx') {
      try {
        setProgress('Подключение к LTX-Video (Hugging Face ZeroGPU)...', 12);
        const hfToken = hfTokenInput ? hfTokenInput.value.trim() : '';
        const { Client } = await import('https://cdn.jsdelivr.net/npm/@gradio/client/+esm');
        const client = await Client.connect(
          'Lightricks/ltx-video-distilled',
          hfToken ? { token: hfToken } : {}
        );

        const [tw, th] = size.split('x').map(Number);
        let w = 704;
        let h = 512;
        if (th > tw) {
          w = 512;
          h = 704;
        } else if (tw === th) {
          w = 512;
          h = 512;
        }

        setProgress('Генерация видео на бесплатном GPU (15–45 сек)...', 35);
        const result = await client.predict('/text_to_video', {
          prompt,
          negative_prompt: 'worst quality, inconsistent motion, blurry, jittery, distorted',
          input_image_filepath: null,
          input_video_filepath: null,
          height_ui: h,
          width_ui: w,
          mode: 'text-to-video',
          duration_ui: 3,
          ui_frames_to_use: 9,
          seed_ui: Math.floor(Math.random() * 100000),
          randomize_seed: true,
          ui_guidance_scale: 1,
          improve_texture_flag: true,
        });

        const videoData = result?.data?.[0];
        const remoteUrl = videoData?.video?.url || videoData?.url;
        if (!remoteUrl) throw new Error('Модель не вернула видео.');
        await finalizeVideoResult(remoteUrl, 'LTX-Video');
      } catch (err) {
        console.error(err);
        statusBadge.textContent = 'Квота ZeroGPU';
        setProgress(
          `ZeroGPU: ${err?.message || 'очередь занята — добавьте бесплатный токен HF или используйте Puter AI'}`,
          0
        );
      } finally {
        generateBtn.disabled = false;
      }
    }
  });

  // --- Tab 2: Watermark Studio ---
  const wmDropzone = document.getElementById('wmDropzone');
  const wmVideoInput = document.getElementById('wmVideoInput');
  const customWmInput = document.getElementById('customWmInput');
  const wmStudioPos = document.getElementById('wmStudioPos');
  const wmStudioSize = document.getElementById('wmStudioSize');
  const wmStudioSizeVal = document.getElementById('wmStudioSizeVal');
  const wmStudioOpacity = document.getElementById('wmStudioOpacity');
  const wmStudioOpacityVal = document.getElementById('wmStudioOpacityVal');
  const processWmBtn = document.getElementById('processWmBtn');

  const wmCanvas = document.getElementById('wmCanvas');
  const wmOutputVideo = document.getElementById('wmOutputVideo');
  const wmPlaceholder = document.getElementById('wmPlaceholder');
  const wmStatusBadge = document.getElementById('wmStatusBadge');
  const wmProgressWrap = document.getElementById('wmProgressWrap');
  const wmProgressText = document.getElementById('wmProgressText');
  const wmProgressPct = document.getElementById('wmProgressPct');
  const wmProgressFill = document.getElementById('wmProgressFill');
  const wmDownloadBtn = document.getElementById('wmDownloadBtn');

  let loadedVideoFileUrl = null;
  const sourceVideoEl = document.createElement('video');
  sourceVideoEl.muted = true;
  sourceVideoEl.playsInline = true;

  function drawStaticWmPreview() {
    if (!sourceVideoEl.videoWidth) return;
    const w = sourceVideoEl.videoWidth;
    const h = sourceVideoEl.videoHeight;
    wmCanvas.width = w;
    wmCanvas.height = h;
    const ctx = wmCanvas.getContext('2d');
    ctx.drawImage(sourceVideoEl, 0, 0, w, h);
    drawWatermark(
      ctx,
      w,
      h,
      getActiveWmImage(true),
      wmStudioPos.value,
      parseInt(wmStudioSize.value, 10),
      parseInt(wmStudioOpacity.value, 10)
    );
  }

  wmStudioSize.addEventListener('input', () => {
    wmStudioSizeVal.textContent = `${wmStudioSize.value}%`;
    drawStaticWmPreview();
  });

  wmStudioOpacity.addEventListener('input', () => {
    wmStudioOpacityVal.textContent = `${wmStudioOpacity.value}%`;
    drawStaticWmPreview();
  });

  wmStudioPos.addEventListener('change', drawStaticWmPreview);

  customWmInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const img = new Image();
    img.onload = () => {
      customWmImg = img;
      drawStaticWmPreview();
    };
    img.src = URL.createObjectURL(file);
  });

  function handleVideoSelect(file) {
    if (!file) return;
    if (loadedVideoFileUrl) URL.revokeObjectURL(loadedVideoFileUrl);
    loadedVideoFileUrl = URL.createObjectURL(file);
    sourceVideoEl.src = loadedVideoFileUrl;
    sourceVideoEl.onloadeddata = () => {
      sourceVideoEl.currentTime = Math.min(0.5, sourceVideoEl.duration / 2 || 0);
    };
    sourceVideoEl.onseeked = () => {
      wmPlaceholder.style.display = 'none';
      wmOutputVideo.style.display = 'none';
      wmCanvas.style.display = 'block';
      drawStaticWmPreview();
      processWmBtn.disabled = false;
      wmStatusBadge.textContent = `Файл: ${file.name}`;
    };
  }

  wmDropzone.addEventListener('click', () => wmVideoInput.click());
  wmVideoInput.addEventListener('change', (e) => handleVideoSelect(e.target.files[0]));
  wmDropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    wmDropzone.classList.add('dragover');
  });
  wmDropzone.addEventListener('dragleave', () => wmDropzone.classList.remove('dragover'));
  wmDropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    wmDropzone.classList.remove('dragover');
    handleVideoSelect(e.dataTransfer.files[0]);
  });

  processWmBtn.addEventListener('click', async () => {
    if (!sourceVideoEl.videoWidth) return;
    processWmBtn.disabled = true;
    wmDownloadBtn.style.display = 'none';
    wmOutputVideo.style.display = 'none';
    wmCanvas.style.display = 'block';
    wmProgressWrap.classList.add('visible');
    wmStatusBadge.textContent = 'Обработка...';

    const w = sourceVideoEl.videoWidth;
    const h = sourceVideoEl.videoHeight;
    wmCanvas.width = w;
    wmCanvas.height = h;
    const ctx = wmCanvas.getContext('2d');

    sourceVideoEl.currentTime = 0;
    await new Promise((r) => {
      sourceVideoEl.onseeked = r;
    });

    const stream = wmCanvas.captureStream(30);
    const mimeType = getSupportedMimeType();
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_500_000 });
    const chunks = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    const donePromise = new Promise((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    });

    recorder.start(100);
    sourceVideoEl.play();

    function pump() {
      if (sourceVideoEl.paused || sourceVideoEl.ended) {
        recorder.stop();
        return;
      }
      ctx.drawImage(sourceVideoEl, 0, 0, w, h);
      drawWatermark(
        ctx,
        w,
        h,
        getActiveWmImage(true),
        wmStudioPos.value,
        parseInt(wmStudioSize.value, 10),
        parseInt(wmStudioOpacity.value, 10)
      );

      const pct = sourceVideoEl.duration ? (sourceVideoEl.currentTime / sourceVideoEl.duration) * 100 : 50;
      wmProgressText.textContent = 'Наложение ватермарки...';
      wmProgressPct.textContent = `${Math.round(pct)}%`;
      wmProgressFill.style.width = `${pct}%`;

      requestAnimationFrame(pump);
    }
    requestAnimationFrame(pump);

    const outBlob = await donePromise;
    const outUrl = URL.createObjectURL(outBlob);
    wmOutputVideo.src = outUrl;
    wmOutputVideo.style.display = 'block';
    wmCanvas.style.display = 'none';
    wmDownloadBtn.href = outUrl;
    wmDownloadBtn.style.display = 'inline-flex';
    wmProgressText.textContent = 'Готово!';
    wmProgressPct.textContent = '100%';
    wmProgressFill.style.width = '100%';
    wmStatusBadge.textContent = 'Готово';
    processWmBtn.disabled = false;
  });

  // --- Tab 3: Servers 24/7 ---
  const schedNightBtn = document.getElementById('schedNightBtn');
  const sched247Btn = document.getElementById('sched247Btn');
  const copyCronBtn = document.getElementById('copyCronBtn');
  const serverUrlInput = document.getElementById('serverUrlInput');
  const cronCodeBlock = document.getElementById('cronCodeBlock');
  let currentScheduleMode = 'night';

  function renderCronYaml() {
    const url = serverUrlInput.value.trim() || 'https://your-ananas-app.onrender.com/health';
    const cronExpr =
      currentScheduleMode === 'night'
        ? "'*/10 5-21 * * *'  # Работает днём (07:00-23:00), ночью сервер спит"
        : "'*/10 * * * *'     # Работает 24/7 круглосуточно";

    cronCodeBlock.textContent = `name: Ananas Video AI Keep-Alive
on:
  schedule:
    - cron: ${cronExpr}
  workflow_dispatch:

jobs:
  ping-server:
    runs-on: ubuntu-latest
    steps:
      - name: Wake up free server
        run: curl -fsS "${url}" || exit 0`;
  }

  schedNightBtn.addEventListener('click', () => {
    currentScheduleMode = 'night';
    schedNightBtn.style.borderColor = 'var(--accent-crimson)';
    sched247Btn.style.borderColor = 'var(--border-subtle)';
    renderCronYaml();
  });

  sched247Btn.addEventListener('click', () => {
    currentScheduleMode = '247';
    sched247Btn.style.borderColor = 'var(--accent-crimson)';
    schedNightBtn.style.borderColor = 'var(--border-subtle)';
    renderCronYaml();
  });

  serverUrlInput.addEventListener('input', renderCronYaml);

  copyCronBtn.addEventListener('click', async () => {
    await navigator.clipboard.writeText(cronCodeBlock.textContent);
    const orig = copyCronBtn.textContent;
    copyCronBtn.textContent = '✅ Скопировано!';
    setTimeout(() => {
      copyCronBtn.textContent = orig;
    }, 1800);
  });

  renderCronYaml();
})();
