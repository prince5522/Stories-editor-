
/* =========================================================
   STORIES EDITOR — SEASON PDF EXPORT
   Version 2.1 — ANDROID BLANK PDF FIX

   - Exports selected seasons as PDFs
   - Supports serial and ready-made episodes
   - Uses normal document flow for Android PDF capture
   - Supports native Android save and sharing
   - Browser download fallback
   - Preserves all saved stories and episodes
========================================================= */

(() => {
  'use strict';

  const PDF_LIBRARY_URL =
    'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.3/html2pdf.bundle.min.js';

  let currentPdfUrl = null;
  let currentPdfFile = null;

  function clean(value) {
    return String(value ?? '').trim();
  }

  function normalize(value) {
    return clean(value)
      .normalize('NFKC')
      .toLocaleLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  }

  function firstValue(object, keys, fallback = '') {
    for (const key of keys) {
      const value = object && object[key];

      if (
        value !== undefined &&
        value !== null &&
        clean(value) !== ''
      ) {
        return value;
      }
    }

    return fallback;
  }

  function loadPdfLibrary() {
    if (window.html2pdf) return Promise.resolve();

    if (window.__storiesEditorPdfLoading) {
      return window.__storiesEditorPdfLoading;
    }

    window.__storiesEditorPdfLoading = new Promise((resolve, reject) => {
      const script = document.createElement('script');

      script.src = PDF_LIBRARY_URL;
      script.async = true;

      script.onload = () => {
        if (window.html2pdf) {
          resolve();
        } else {
          reject(new Error('The PDF library failed to initialise.'));
        }
      };

      script.onerror = () => {
        reject(new Error(
          'Could not load the PDF library. Check your internet connection.'
        ));
      };

      document.head.appendChild(script);
    });

    return window.__storiesEditorPdfLoading;
  }

  function getSeasonNumber(text) {
    const match = clean(text).match(/season\s*(\d+)/i);
    return match ? Number(match[1]) : null;
  }

  function getEpisodeSeason(episode) {
    const value = firstValue(
      episode,
      ['seasonNumber', 'season_number', 'season'],
      1
    );

    const number = Number(value);

    return Number.isFinite(number) && number > 0
      ? number
      : 1;
  }

  function getEpisodeNumber(episode, fallback) {
    const value = firstValue(
      episode,
      [
        'episodeNumber',
        'episode_number',
        'episodeNo',
        'episode',
        'number'
      ],
      fallback
    );

    const number = Number(value);

    return Number.isFinite(number) && number > 0
      ? number
      : fallback;
  }

  function getEpisodeStory(episode, kind) {
    const keys = kind === 'ready'
      ? [
          'story_title',
          'storyTitle',
          'storyName',
          'story',
          'title'
        ]
      : [
          'storyTitle',
          'seasonTitle',
          'story_title',
          'storyName',
          'story',
          'title'
        ];

    return clean(firstValue(episode, keys, ''));
  }

  function getEpisodeContent(episode) {
    return clean(firstValue(
      episode,
      [
        'content',
        'episode_text',
        'episodeText',
        'text',
        'body',
        'description'
      ],
      ''
    ));
  }

  function getEpisodeTitle(episode, number) {
    return clean(firstValue(
      episode,
      [
        'episodeTitle',
        'episode_title',
        'episode_name',
        'episodeName',
        'title',
        'name'
      ],
      `Episode ${number}`
    ));
  }

  function getEpisodeSubtitle(episode) {
    return clean(firstValue(
      episode,
      [
        'subtitle',
        'episodeSubtitle',
        'episode_subtitle'
      ],
      ''
    ));
  }

  function getSeasonEpisodes(storyTitle, seasonNumber, kind) {
    if (
      !window.StudioStore ||
      typeof window.StudioStore.get !== 'function'
    ) {
      throw new Error(
        'App storage is not ready. Please refresh the Library.'
      );
    }

    const storageKey = kind === 'ready'
      ? 'readyMadeEpisodes'
      : 'episodes';

    const allEpisodes = window.StudioStore.get(storageKey, []);

    if (!Array.isArray(allEpisodes)) {
      throw new Error('Could not read the saved episodes.');
    }

    const wantedStory = normalize(storyTitle);

    return allEpisodes
      .map((episode, index) => ({ episode, index }))
      .filter(({ episode }) => {
        if (!episode || typeof episode !== 'object') {
          return false;
        }

        if (kind !== 'ready' && episode.archived) {
          return false;
        }

        return (
          normalize(getEpisodeStory(episode, kind)) === wantedStory &&
          getEpisodeSeason(episode) === seasonNumber
        );
      })
      .map(({ episode, index }, order) => ({
        originalIndex: index,
        number: getEpisodeNumber(episode, order + 1),
        title: getEpisodeTitle(episode, order + 1),
        subtitle: getEpisodeSubtitle(episode),
        content: getEpisodeContent(episode)
      }))
      .sort((a, b) =>
        a.number - b.number ||
        a.originalIndex - b.originalIndex
      );
  }

  function safeFilename(value) {
    return clean(value)
      .replace(/[\\/:*?"<>|]+/g, '-')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 70) || 'Story';
  }

  function makePdfDocument(storyTitle, seasonNumber, episodes) {
    const wrapper = document.createElement('article');

    wrapper.style.cssText = [
      'box-sizing:border-box',
      'width:720px',
      'min-height:200px',
      'padding:42px 48px',
      'background:#ffffff',
      'color:#202124',
      'font-family:Arial,Helvetica,sans-serif',
      'font-size:14px',
      'line-height:1.65'
    ].join(';');

    const header = document.createElement('header');

    header.style.cssText =
      'text-align:center;margin:0 0 34px;padding:0 0 22px;border-bottom:2px solid #24845a';

    const brand = document.createElement('div');
    brand.textContent = 'STORIES EDITOR';
    brand.style.cssText =
      'font-size:11px;letter-spacing:2px;font-weight:700;color:#24845a;margin-bottom:12px';

    const title = document.createElement('h1');
    title.textContent = storyTitle;
    title.style.cssText =
      'font-size:27px;line-height:1.25;margin:0 0 8px;color:#17231d;overflow-wrap:anywhere';

    const season = document.createElement('div');
    season.textContent = `Season ${seasonNumber}`;
    season.style.cssText =
      'font-size:17px;font-weight:700;color:#24845a';

    const count = document.createElement('div');
    count.textContent =
      `${episodes.length} ${episodes.length === 1 ? 'episode' : 'episodes'}`;
    count.style.cssText =
      'font-size:12px;color:#68736d;margin-top:5px';

    header.append(brand, title, season, count);
    wrapper.appendChild(header);

    episodes.forEach((episode, index) => {
      const section = document.createElement('section');

      section.style.cssText =
        'margin:0 0 28px;page-break-inside:avoid';

      const heading = document.createElement('h2');

      heading.textContent =
        `Episode ${episode.number}: ${episode.title}`;

      heading.style.cssText =
        'font-size:18px;line-height:1.35;color:#1e6849;margin:0 0 5px;overflow-wrap:anywhere';

      section.appendChild(heading);

      if (episode.subtitle) {
        const subtitle = document.createElement('div');

        subtitle.textContent = episode.subtitle;
        subtitle.style.cssText =
          'font-size:13px;font-style:italic;color:#68736d;margin:0 0 12px';

        section.appendChild(subtitle);
      }

      const body = document.createElement('div');

      body.textContent = episode.content;

      body.style.cssText =
        'white-space:pre-wrap;overflow-wrap:anywhere;font-size:14px;line-height:1.7;color:#303833';

      section.appendChild(body);
      wrapper.appendChild(section);

      if (index < episodes.length - 1) {
        const divider = document.createElement('div');

        divider.style.cssText =
          'height:1px;background:#e5ebe7;margin:0 0 24px';

        wrapper.appendChild(divider);
      }
    });

    const footer = document.createElement('footer');

    footer.textContent = 'Created with Stories Editor';
    footer.style.cssText =
      'border-top:1px solid #e5ebe7;padding-top:12px;margin-top:30px;text-align:center;font-size:10px;color:#87918b';

    wrapper.appendChild(footer);

    return wrapper;
  }

  function removePreviousPdf() {
    if (currentPdfUrl) {
      URL.revokeObjectURL(currentPdfUrl);
      currentPdfUrl = null;
    }

    currentPdfFile = null;
  }

  function closePdfPanel() {
    const panel = document.getElementById('seasonPdfActions');

    if (panel) panel.remove();

    removePreviousPdf();
  }

  function showPdfActions(pdfBlob, filename, storyTitle, seasonNumber) {
    closePdfPanel();

    currentPdfUrl = URL.createObjectURL(pdfBlob);

    currentPdfFile = new File(
      [pdfBlob],
      filename,
      { type: 'application/pdf' }
    );

    const panel = document.createElement('div');
    panel.id = 'seasonPdfActions';

    panel.style.cssText = [
      'position:fixed',
      'inset:0',
      'z-index:999999',
      'background:rgba(0,0,0,.65)',
      'display:flex',
      'align-items:center',
      'justify-content:center',
      'padding:18px',
      'box-sizing:border-box'
    ].join(';');

    const card = document.createElement('div');

    card.style.cssText = [
      'width:100%',
      'max-width:420px',
      'max-height:90vh',
      'overflow:auto',
      'background:#ffffff',
      'color:#202124',
      'border-radius:16px',
      'padding:24px',
      'box-sizing:border-box',
      'font-family:Arial,sans-serif',
      'box-shadow:0 10px 40px rgba(0,0,0,.25)'
    ].join(';');

    const heading = document.createElement('h2');
    heading.textContent = 'Your PDF is ready';
    heading.style.cssText =
      'margin:0 0 8px;font-size:21px;color:#176b47';

    const description = document.createElement('p');
    description.textContent =
      `${storyTitle} — Season ${seasonNumber}`;
    description.style.cssText =
      'margin:0 0 8px;font-size:14px;font-weight:700';

    const filenameText = document.createElement('p');
    filenameText.textContent = filename;
    filenameText.style.cssText =
      'margin:0 0 20px;font-size:12px;color:#68736d;overflow-wrap:anywhere';

    const status = document.createElement('p');
    status.dataset.pdfStatus = 'true';
    status.textContent =
      'Your PDF is ready. Choose Download PDF or Share PDF.';
    status.style.cssText =
      'font-size:12px;color:#68736d;line-height:1.5;margin:8px 0 16px';

    const download = document.createElement('button');

    download.type = 'button';
    download.textContent = 'Download PDF';

    download.style.cssText = [
      'display:block',
      'width:100%',
      'padding:14px',
      'margin-bottom:12px',
      'border:0',
      'border-radius:9px',
      'background:#176b47',
      'color:#ffffff',
      'text-align:center',
      'font-weight:700',
      'font-size:15px'
    ].join(';');

    download.addEventListener('click', async () => {
      if (!currentPdfFile) return;

      const nativeSave = window.StoriesEditorNative?.savePdf;

      if (typeof nativeSave === 'function') {
        download.disabled = true;
        download.textContent = 'Saving PDF...';

        try {
          const saved = await nativeSave(currentPdfFile);

          status.textContent =
            `PDF saved successfully: ${saved.location}. Open your Files app and look in Documents → Stories Editor.`;

          download.textContent = 'PDF Saved';
        } catch (error) {
          console.error('[Stories Editor] Native PDF save failed:', error);

          status.textContent =
            error.message || 'Could not save the PDF. Please try sharing it.';

          download.disabled = false;
          download.textContent = 'Try Download Again';
        }

        return;
      }

      const link = document.createElement('a');

      link.href = currentPdfUrl;
      link.download = filename;
      link.style.display = 'none';

      document.body.appendChild(link);
      link.click();
      link.remove();

      status.textContent =
        'Download requested. Check your Downloads folder.';
    });

    const share = document.createElement('button');

    share.type = 'button';
    share.textContent = 'Share PDF';

    share.style.cssText = [
      'display:block',
      'width:100%',
      'padding:14px',
      'margin-bottom:12px',
      'border:1px solid #176b47',
      'border-radius:9px',
      'background:#ffffff',
      'color:#176b47',
      'font-weight:700',
      'font-size:15px'
    ].join(';');

    share.addEventListener('click', async () => {
      if (!currentPdfFile) return;

      try {
        if (
          navigator.share &&
          navigator.canShare &&
          navigator.canShare({ files: [currentPdfFile] })
        ) {
          await navigator.share({
            files: [currentPdfFile],
            title: `${storyTitle} — Season ${seasonNumber}`,
            text: `${storyTitle}, Season ${seasonNumber}`
          });
        } else {
          status.textContent =
            'File sharing is not supported here. Please use Download PDF.';
        }
      } catch (error) {
        if (error.name !== 'AbortError') {
          console.error('[Stories Editor] PDF sharing failed:', error);
          status.textContent =
            error.message || 'Sharing failed. Please try again.';
        }
      }
    });

    const close = document.createElement('button');

    close.type = 'button';
    close.textContent = 'Close';

    close.style.cssText = [
      'display:block',
      'width:100%',
      'padding:11px',
      'border:0',
      'border-radius:9px',
      'background:#eeeeee',
      'color:#333333',
      'font-weight:700',
      'font-size:14px'
    ].join(';');

    close.addEventListener('click', closePdfPanel);

    card.append(
      heading,
      description,
      filenameText,
      download,
      share,
      status,
      close
    );

    panel.appendChild(card);
    document.body.appendChild(panel);
  }

  async function shareSeason(button) {
    const kind = button.dataset.shareKind;
    const seasonNumber = Number(button.dataset.shareSeason);
    const storyTitle = clean(button.dataset.shareStory);

    if (
      !storyTitle ||
      !Number.isFinite(seasonNumber) ||
      seasonNumber < 1
    ) {
      alert('Could not identify this story season.');
      return;
    }

    const originalLabel = button.textContent;

    button.disabled = true;
    button.textContent = 'Preparing PDF...';

    let documentNode = null;

    try {
      await loadPdfLibrary();

      if (
        window.StudioStore?.ready &&
        typeof window.StudioStore.ready.then === 'function'
      ) {
        await window.StudioStore.ready;
      }

      const episodes = getSeasonEpisodes(
        storyTitle,
        seasonNumber,
        kind
      );

      if (!episodes.length) {
        throw new Error(
          `No saved episodes found for ${storyTitle}, Season ${seasonNumber}.`
        );
      }

      const episodesWithText = episodes.filter(episode =>
        clean(episode.content).length > 0
      );

      if (!episodesWithText.length) {
        throw new Error(
          'No readable episode text was found in this season. The PDF was not created.'
        );
      }

      documentNode = makePdfDocument(
        storyTitle,
        seasonNumber,
        episodes
      );

      /*
       * ANDROID BLANK PDF FIX:
       * Use normal document positioning instead of fixed positioning.
       * This lets html2canvas measure and capture the complete document,
       * including episodes extending beyond the phone screen.
       */
      documentNode.style.position = 'absolute';
      documentNode.style.left = '0';
      documentNode.style.top = '0';
      documentNode.style.zIndex = '2147483000';
      documentNode.style.pointerEvents = 'none';
      documentNode.style.margin = '0';
      documentNode.style.display = 'block';
      documentNode.style.visibility = 'visible';
      documentNode.style.opacity = '1';

      document.body.appendChild(documentNode);

      await new Promise(resolve => requestAnimationFrame(() => {
        requestAnimationFrame(resolve);
      }));

      const filename =
        `${safeFilename(storyTitle)}-Season-${seasonNumber}.pdf`;

      const pdfBlob = await window.html2pdf()
        .set({
          margin: [12, 12, 15, 12],
          filename,
          image: {
            type: 'jpeg',
            quality: 0.96
          },
          html2canvas: {
            scale: 1.7,
            useCORS: true,
            backgroundColor: '#ffffff',
            logging: false,
            scrollX: 0,
            scrollY: 0,
            windowWidth: 820,
            windowHeight: Math.max(
              documentNode.scrollHeight + 100,
              window.innerHeight
            )
          },
          jsPDF: {
            unit: 'mm',
            format: 'a4',
            orientation: 'portrait',
            compress: true
          },
          pagebreak: {
            mode: ['css', 'legacy'],
            avoid: ['section']
          }
        })
        .from(documentNode)
        .outputPdf('blob');

      if (
        !pdfBlob ||
        pdfBlob.size < 100 ||
        pdfBlob.type !== 'application/pdf'
      ) {
        throw new Error(
          'The PDF could not be generated correctly. Please try again.'
        );
      }

      const header = await pdfBlob.slice(0, 5).text();

      if (header !== '%PDF-') {
        throw new Error(
          'The generated file is not a valid PDF. Please try again.'
        );
      }

      showPdfActions(
        pdfBlob,
        filename,
        storyTitle,
        seasonNumber
      );

    } catch (error) {
      console.error(
        '[Stories Editor] PDF creation failed:',
        error
      );

      alert(
        error?.message ||
        'Could not create the PDF. Please try again.'
      );

    } finally {
      if (documentNode?.parentNode) {
        documentNode.remove();
      }

      button.disabled = false;
      button.textContent =
        originalLabel || '↗ Share Season PDF';
    }
  }

  function addButtons(container, kind) {
    if (!container) return;

    container.querySelectorAll('.library-season').forEach(seasonNode => {
      const summary = Array.from(seasonNode.children)
        .find(child => child.tagName === 'SUMMARY');

      if (!summary) return;

      const seasonNumber = getSeasonNumber(summary.textContent);

      if (!seasonNumber) return;

      const alreadyAdded = Array.from(seasonNode.children)
        .some(child =>
          child.matches &&
          child.matches('[data-share-season-button]')
        );

      if (alreadyAdded) return;

      const folder = seasonNode.closest('.library-folder');

      const storyTitleNode = folder &&
        folder.querySelector('.folder-heading strong');

      const storyTitle = clean(
        storyTitleNode && storyTitleNode.textContent
      );

      if (!storyTitle) return;

      const button = document.createElement('button');

      button.type = 'button';
      button.dataset.shareSeasonButton = 'true';
      button.dataset.shareSeason = String(seasonNumber);
      button.dataset.shareStory = storyTitle;
      button.dataset.shareKind = kind;

      button.textContent = '↗ Share Season PDF';

      button.style.cssText = [
        'display:inline-flex',
        'align-items:center',
        'justify-content:center',
        'margin:8px 0 10px',
        'padding:8px 12px',
        'border:1px solid #24845a',
        'border-radius:8px',
        'background:#ffffff',
        'color:#176b47',
        'font-family:inherit',
        'font-size:12px',
        'font-weight:700',
        'cursor:pointer'
      ].join(';');

      seasonNode.insertBefore(
        button,
        summary.nextSibling
      );
    });
  }

  function initialise() {
    const serialContainer =
      document.getElementById('serialFolders');

    const readyContainer =
      document.getElementById('readyFolders');

    function bindContainer(container, kind) {
      if (
        !container ||
        container.dataset.seasonPdfBound === 'true'
      ) {
        return;
      }

      container.dataset.seasonPdfBound = 'true';

      const refresh = () => addButtons(container, kind);

      refresh();

      const observer = new MutationObserver(refresh);

      observer.observe(container, {
        childList: true,
        subtree: true
      });

      container.addEventListener('click', event => {
        const button = event.target.closest(
          '[data-share-season-button]'
        );

        if (!button || !container.contains(button)) return;

        event.preventDefault();
        event.stopPropagation();

        shareSeason(button);
      });
    }

    bindContainer(serialContainer, 'serial');
    bindContainer(readyContainer, 'ready');
  }

  function start() {
    const ready =
      window.StudioStore && window.StudioStore.ready;

    if (ready && typeof ready.then === 'function') {
      ready.then(initialise).catch(error => {
        console.error(
          '[Stories Editor] Library PDF setup failed:',
          error
        );
      });
    } else {
      initialise();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener(
      'DOMContentLoaded',
      start,
      { once: true }
    );
  } else {
    start();
  }
})();
