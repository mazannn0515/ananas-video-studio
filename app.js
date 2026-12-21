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

  // --- Shared Watermark Image ---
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
    } else if (pos === 'top-left') {
      x = pad;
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

  // --- Tab 1: AI Video Generator ---
  const promptInput = document.getElementById('promptInput');
  const modelRadios = document.querySelectorAll('input[name="aiModel"]');
  const modelOptions = document.querySelectorAll('.model-option');
  const hfHelperBox = document.getElementById('hfHelperBox');
  const resolutionSelect = document.getElementById('resolutionSelect');
  const sceneCountSelect = document.getElementById('sceneCountSelect');
  const motionSelect = document.getElementById('motionSelect');
  const captionToggle = document.getElementById('captionToggle');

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
  const sceneStrip = document.getElementById('sceneStrip');
  const downloadBtn = document.getElementById('downloadBtn');

  // Prompt chips
  document.querySelectorAll('.chip-btn').forEach((chip) => {
    chip.addEventListener('click', () => {
      promptInput.value = chip.dataset.prompt;
    });
  });

  const puterModelBox = document.getElementById('puterModelBox');
  const puterModelSelect = document.getElementById('puterModelSelect');
  const hfTokenBox = document.getElementById('hfTokenBox');

  // Model radio styling & helper boxes
  modelRadios.forEach((radio) => {
    radio.addEventListener('change', () => {
      modelOptions.forEach((opt) => {
        opt.classList.toggle('selected', opt.querySelector('input').checked);
      });
      const val = document.querySelector('input[name="aiModel"]:checked').value;
      if (puterModelBox) puterModelBox.style.display = val === 'puter' ? 'block' : 'none';
      if (hfTokenBox) hfTokenBox.style.display = val === 'ltx' ? 'block' : 'none';
      hfHelperBox.classList.toggle('visible', val === 'wan');
    });
  });

  wmSize.addEventListener('input', () => {
    wmSizeVal.textContent = `${wmSize.value}%`;
  });

  wmOpacity.addEventListener('input', () => {
    wmOpacityVal.textContent = `${wmOpacity.value}%`;
  });

  function setProgress(text, pct) {
    progressWrap.classList.add('visible');
    progressText.textContent = text;
    progressPct.textContent = `${Math.round(pct)}%`;
    progressFill.style.width = `${Math.min(100, Math.max(0, pct))}%`;
  }

  const hfTokenInput = document.getElementById('hfTokenInput');
  if (hfTokenInput) {
    hfTokenInput.value = localStorage.getItem('ananas_hf_token') || '';
    hfTokenInput.addEventListener('input', () => {
      localStorage.setItem('ananas_hf_token', hfTokenInput.value.trim());
    });
  }

  async function applyWatermarkToVideoUrl(videoUrl) {
    const tmpVideo = document.createElement('video');
    tmpVideo.crossOrigin = 'anonymous';
    tmpVideo.muted = true;
    tmpVideo.playsInline = true;
    tmpVideo.src = videoUrl;

    await new Promise((resolve, reject) => {
      tmpVideo.onloadeddata = resolve;
      tmpVideo.onerror = () => reject(new Error('Не удалось загрузить видео для ватермарки'));
    });

    const vw = tmpVideo.videoWidth || 704;
    const vh = tmpVideo.videoHeight || 512;
    renderCanvas.width = vw;
    renderCanvas.height = vh;
    const ctx = renderCanvas.getContext('2d');

    const stream = renderCanvas.captureStream(24);
    const mimeType = getSupportedMimeType();
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 4_000_000,
    });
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
      const pct = tmpVideo.duration ? 75 + (tmpVideo.currentTime / tmpVideo.duration) * 25 : 85;
      setProgress('Наложение ватермарки ananas-bot на видео...', pct);
      requestAnimationFrame(drawFrame);
    }
    requestAnimationFrame(drawFrame);

    return await donePromise;
  }

  async function runLtxVideoGeneration(rawPrompt, targetW, targetH) {
    setProgress('Подключение к LTX-Video (Hugging Face ZeroGPU $0)...', 10);
    const hfToken = hfTokenInput ? hfTokenInput.value.trim() : '';

    const { Client } = await import('https://cdn.jsdelivr.net/npm/@gradio/client/+esm');
    setProgress('Отправка задачи в очередь бесплатного GPU (обычно 15–40 сек)...', 25);

    const client = await Client.connect(
      'Lightricks/ltx-video-distilled',
      hfToken ? { token: hfToken } : {}
    );

    // LTX-Video works best at multiples of 32 between 256 and 1024
    let w = 704;
    let h = 512;
    if (targetH > targetW) {
      w = 512;
      h = 704;
    } else if (targetW === targetH) {
      w = 512;
      h = 512;
    }

    const result = await client.predict('/text_to_video', {
      prompt: rawPrompt,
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
    if (!remoteUrl) {
      throw new Error('Модель не вернула ссылку на видео.');
    }

    setProgress('ИИ-видео сгенерировано! Накладываем ватермарку ananas-bot...', 75);

    if (wmEnabled.checked) {
      try {
        const wmBlob = await applyWatermarkToVideoUrl(remoteUrl);
        return { url: URL.createObjectURL(wmBlob), ext: 'webm' };
      } catch {
        // Fallback if browser blocks cross-origin canvas readback
        return { url: remoteUrl, ext: 'mp4' };
      }
    }
    return { url: remoteUrl, ext: 'mp4' };
  }

  // Generate fallback procedural scene if network/API is unavailable
  function createFallbackSceneCanvas(prompt, index, w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');

    const palettes = [
      ['#1a0b12', '#7f1d1d', '#f59e0b'],
      ['#091526', '#1e3a8a', '#38bdf8'],
      ['#13111c', '#3b0764', '#f43f5e'],
      ['#0a1f1c', '#065f46', '#fbbf24'],
    ];
    const pal = palettes[index % palettes.length];
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, pal[0]);
    grad.addColorStop(0.55, pal[1]);
    grad.addColorStop(1, pal[2]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle geometric light orbs
    for (let i = 0; i < 18; i++) {
      const rx = ((Math.sin(index * 17 + i * 31) + 1) / 2) * w;
      const ry = ((Math.cos(index * 23 + i * 19) + 1) / 2) * h;
      const r = 30 + ((i * 29) % 140);
      ctx.beginPath();
      ctx.arc(rx, ry, r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${0.03 + (i % 4) * 0.02})`;
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = `600 ${Math.round(w * 0.032)}px "Space Grotesk", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(`Сцена ${index + 1}`, w / 2, h / 2 - 14);
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.font = `400 ${Math.round(w * 0.02)}px "Inter", sans-serif`;
    ctx.fillText(prompt.slice(0, 64), w / 2, h / 2 + 22);
    return c;
  }

  function loadAISceneImage(prompt, index, w, h) {
    return new Promise((resolve) => {
      const variations = [
        'cinematic wide establishing shot, dramatic lighting',
        'dynamic medium shot, volumetric fog, ultra detailed',
        'close-up angle, rich colors, depth of field',
        'epic atmospheric finale, golden hour glow',
        'motion blur action frame, sharp focus',
        'panoramic view, 8k concept art'
      ];
      const fullPrompt = `${prompt}, ${variations[index % variations.length]}`;
      const seed = Math.floor(Math.random() * 999999) + index * 101;
      const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(fullPrompt)}?width=${w}&height=${h}&nologo=true&seed=${seed}`;

      const img = new Image();
      img.crossOrigin = 'anonymous';
      let settled = false;

      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve(createFallbackSceneCanvas(prompt, index, w, h));
        }
      }, 14000);

      img.onload = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(img);
        }
      };

      img.onerror = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(createFallbackSceneCanvas(prompt, index, w, h));
        }
      };

      img.src = url;
    });
  }

  function drawSceneFrame(ctx, source, w, h, progress, motionType, index) {
    let scale = 1.0;
    let offsetX = 0;
    let offsetY = 0;

    const mode =
      motionType === 'dynamic'
        ? ['zoom-in', 'zoom-out', 'pan', 'zoom-in'][index % 4]
        : motionType;

    if (mode === 'zoom-in') {
      scale = 1.0 + progress * 0.14;
    } else if (mode === 'zoom-out') {
      scale = 1.14 - progress * 0.14;
    } else if (mode === 'pan') {
      scale = 1.12;
      const dir = index % 2 === 0 ? 1 : -1;
      offsetX = dir * (progress - 0.5) * (w * 0.08);
    }

    const drawW = w * scale;
    const drawH = h * scale;
    const dx = (w - drawW) / 2 + offsetX;
    const dy = (h - drawH) / 2 + offsetY;

    ctx.drawImage(source, dx, dy, drawW, drawH);
  }

  function getSupportedMimeType() {
    const types = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
    ];
    return types.find((t) => MediaRecorder.isTypeSupported(t)) || 'video/webm';
  }

  generateBtn.addEventListener('click', async () => {
    const prompt = promptInput.value.trim() || 'A cyberpunk pineapple robot with glowing red laser eyes in neon rain';
    const selectedModel = document.querySelector('input[name="aiModel"]:checked').value;
    const [w, h] = resolutionSelect.value.split('x').map(Number);
    const sceneCount = parseInt(sceneCountSelect.value, 10);
    const motionType = motionSelect.value;
    const showCaptions = captionToggle.value === 'on';

    renderCanvas.width = w;
    renderCanvas.height = h;
    renderCanvas.style.display = 'block';
    outputVideo.style.display = 'none';
    stagePlaceholder.style.display = 'none';
    downloadBtn.style.display = 'none';
    sceneStrip.innerHTML = '';

    generateBtn.disabled = true;
    statusBadge.textContent = 'Генерация ИИ...';

    if (selectedModel === 'puter') {
      try {
        if (typeof puter === 'undefined' || !puter?.ai?.txt2vid) {
          throw new Error('Puter SDK не загрузился. Проверьте интернет или отключите блокировщик.');
        }
        const puterModel = puterModelSelect ? puterModelSelect.value : 'wan-ai/wan2.7-t2v';
        setProgress(`Подключение к Puter AI (${puterModel})... При первом запуске войдите в бесплатный аккаунт Puter.`, 15);

        let elapsed = 0;
        const ticker = setInterval(() => {
          elapsed += 2;
          const pct = Math.min(72, 20 + elapsed * 0.8);
          setProgress(`Генерация видео в ${puterModel} (${elapsed} сек)...`, pct);
        }, 2000);

        let videoEl;
        try {
          videoEl = await puter.ai.txt2vid(prompt, {
            model: puterModel,
            seconds: 4,
          });
        } finally {
          clearInterval(ticker);
        }

        const remoteUrl = videoEl?.src || String(videoEl);
        if (!remoteUrl) throw new Error('Провайдер не вернул видео.');

        setProgress('Видео готово! Накладываем ватермарку ananas-bot...', 78);
        let finalUrl = remoteUrl;
        let ext = 'mp4';

        if (wmEnabled.checked) {
          try {
            const wmBlob = await applyWatermarkToVideoUrl(remoteUrl);
            finalUrl = URL.createObjectURL(wmBlob);
            ext = 'webm';
          } catch {
            finalUrl = remoteUrl;
          }
        }

        outputVideo.src = finalUrl;
        outputVideo.style.display = 'block';
        renderCanvas.style.display = 'none';
        downloadBtn.href = finalUrl;
        downloadBtn.download = `ananas-bot-ai-video.${ext}`;
        downloadBtn.style.display = 'inline-flex';
        setProgress('Готово! Настоящее ИИ-видео с ватермаркой ananas-bot создано.', 100);
        statusBadge.textContent = 'Готово';
      } catch (err) {
        console.error(err);
        statusBadge.textContent = 'Ошибка провайдера';
        setProgress(
          `Puter AI: ${err?.message || err?.code || 'не удалось сгенерировать видео (проверьте вход в бесплатный аккаунт Puter или баланс бесплатных кредитов)'}.`,
          0
        );
      } finally {
        generateBtn.disabled = false;
      }
      return;
    }

    if (selectedModel === 'ltx' || selectedModel === 'wan') {
      try {
        const res = await runLtxVideoGeneration(prompt, w, h);
        outputVideo.src = res.url;
        outputVideo.style.display = 'block';
        renderCanvas.style.display = 'none';
        downloadBtn.href = res.url;
        downloadBtn.download = `ananas-bot-ai-video.${res.ext}`;
        downloadBtn.style.display = 'inline-flex';
        setProgress('Готово! Реальное ИИ-видео с ватермаркой ananas-bot создано.', 100);
        statusBadge.textContent = 'Готово';
      } catch (err) {
        console.error(err);
        statusBadge.textContent = 'Очередь GPU';
        setProgress(
          `Бесплатная очередь ZeroGPU временно занята (${err?.message || 'лимит запросов'}). Откройте Wan 2.1 / LTX напрямую или выберите «Слайд-шоу ИИ + Motion».`,
          0
        );
        hfHelperBox.classList.add('visible');
      } finally {
        generateBtn.disabled = false;
      }
      return;
    }

    const scenes = [];
    for (let i = 0; i < sceneCount; i++) {
      setProgress(`Генерация ИИ-сцены ${i + 1} из ${sceneCount} (Pollinations $0)...`, (i / sceneCount) * 45);
      const sceneSource = await loadAISceneImage(prompt, i, w, h);
      scenes.push(sceneSource);

      // Show thumbnail in strip
      if (sceneSource instanceof HTMLImageElement) {
        const thumb = document.createElement('img');
        thumb.src = sceneSource.src;
        thumb.className = 'scene-thumb';
        thumb.alt = `Сцена ${i + 1}`;
        sceneStrip.appendChild(thumb);
      }
    }

    // Render to video via Canvas + MediaRecorder
    statusBadge.textContent = 'Рендеринг видео...';
    const ctx = renderCanvas.getContext('2d');
    const fps = 30;
    const secPerScene = 3;
    const totalFrames = sceneCount * secPerScene * fps;

    const stream = renderCanvas.captureStream(fps);
    const mimeType = getSupportedMimeType();
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 3_500_000,
    });

    const chunks = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    const recordingDone = new Promise((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    });

    recorder.start(100);

    let frame = 0;
    const frameIntervalMs = 1000 / fps;

    await new Promise((resolveRender) => {
      function step() {
        if (frame >= totalFrames) {
          resolveRender();
          return;
        }

        const framesPerScene = secPerScene * fps;
        const sceneIdx = Math.min(sceneCount - 1, Math.floor(frame / framesPerScene));
        const localFrame = frame % framesPerScene;
        const sceneProgress = localFrame / framesPerScene;

        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, w, h);

        drawSceneFrame(ctx, scenes[sceneIdx], w, h, sceneProgress, motionType, sceneIdx);

        // Crossfade into next scene during last 0.5s
        const fadeFrames = Math.round(fps * 0.5);
        if (sceneIdx < sceneCount - 1 && localFrame > framesPerScene - fadeFrames) {
          const alpha = (localFrame - (framesPerScene - fadeFrames)) / fadeFrames;
          ctx.save();
          ctx.globalAlpha = alpha;
          drawSceneFrame(ctx, scenes[sceneIdx + 1], w, h, 0, motionType, sceneIdx + 1);
          ctx.restore();
        }

        // Optional caption
        if (showCaptions) {
          ctx.save();
          ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
          const barH = Math.round(h * 0.1);
          ctx.fillRect(0, h - barH, w, barH);
          ctx.fillStyle = '#ffffff';
          ctx.font = `500 ${Math.round(h * 0.036)}px "Inter", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(prompt.slice(0, 72), w / 2, h - barH / 2);
          ctx.restore();
        }

        // Watermark
        if (wmEnabled.checked) {
          drawWatermark(
            ctx,
            w,
            h,
            getActiveWmImage(false),
            wmPosition.value,
            parseInt(wmSize.value, 10),
            parseInt(wmOpacity.value, 10)
          );
        }

        const pct = 45 + (frame / totalFrames) * 55;
        if (frame % 6 === 0) {
          setProgress(`Рендеринг видео и ватермарки (${frame}/${totalFrames} кадров)...`, pct);
        }

        frame++;
        setTimeout(step, frameIntervalMs);
      }
      step();
    });

    recorder.stop();
    const videoBlob = await recordingDone;
    const videoUrl = URL.createObjectURL(videoBlob);

    outputVideo.src = videoUrl;
    outputVideo.style.display = 'block';
    renderCanvas.style.display = 'none';
    downloadBtn.href = videoUrl;
    downloadBtn.style.display = 'inline-flex';

    setProgress('Готово! Видео с ватермаркой ananas-bot создано.', 100);
    statusBadge.textContent = 'Готово';
    generateBtn.disabled = false;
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
      wmStatusBadge.textContent = `Загружено: ${file.name}`;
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
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_000_000 });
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

  // --- Tab 3: Free Servers 24/7 & Night-Sleep Config ---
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
        ? "'*/10 5-21 * * *'  # Работает днём (07:00-23:00), ночью сервер спит (экономия лимитов!)"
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
