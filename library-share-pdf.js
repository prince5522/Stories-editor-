
/* Stories Editor — Share a selected season as a PDF.
   Add this file to the same folder as library.html.
   This is additive: it does not edit or delete saved stories or episodes. */
(() => {
  'use strict';

  const PDF_LIBRARY_URL =
    'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.3/html2pdf.bundle.min.js';

  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function loadPdfLibrary() {
    if (window.html2pdf) return Promise.resolve();
    if (window.__storiesEditorPdfLoading) return window.__storiesEditorPdfLoading;

    window.__storiesEditorPdfLoading = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = PDF_LIBRARY_URL;
      script.async = true;
      script.onload = () => window.html2pdf
        ? resolve()
        : reject(new Error('The PDF library did not load.'));
      script.onerror = () => reject(new Error('Could not load the PDF library. Check your internet connection.'));
      document.head.appendChild(script);
    });

    return window.__storiesEditorPdfLoading;
  }

  function clean(value) {
    return String(value ?? '').trim();
  }

  function normalize(value) {
    return clean(value).toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }

  function firstValue(object, keys, fallback = '') {
    for (const key of keys) {
      const value = object && object[key];
      if (value !== undefined && value !== null && clean(value) !== '') return value;
    }
    return fallback;
  }

  function getSeasonNumber(summaryText) {
    const match = clean(summaryText).match(/season\s*(\d+)/i);
    return match ? Number(match[1]) : null;
  }

  function getEpisodeSeason(episode) {
    const value = firstValue(episode, ['seasonNumber', 'season_number', 'season'], 1);
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : 1;
  }

  function getEpisodeNumber(episode, fallback) {
    const value = firstValue(episode, ['episodeNumber', 'episode_number', 'episodeNo', 'episode'], fallback);
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : fallback;
  }

  function getEpisodeStory(episode, kind) {
    const keys = kind === 'ready'
      ? ['story_title', 'storyTitle', 'storyName', 'story', 'title']
      : ['storyTitle', 'seasonTitle', 'story_title', 'storyName', 'story'];
    return clean(firstValue(episode, keys, ''));
  }

  function getEpisodeContent(episode, kind) {
    return clean(firstValue(
      episode,
      kind === 'ready'
        ? ['episode_text', 'episodeText', 'content', 'text', 'body']
        : ['content', 'episode_text', 'episodeText', 'text', 'body'],
      ''
    ));
  }

  function getEpisodeTitle(episode, number) {
    return clean(firstValue(
      episode,
      ['episodeTitle', 'episode_title', 'title', 'name'],
      `Episode ${number}`
    ));
  }

  function getEpisodeSubtitle(episode) {
    return clean(firstValue(episode, ['subtitle', 'episodeSubtitle', 'episode_subtitle'], ''));
  }

  function getSeasonEpisodes(storyTitle, seasonNumber, kind) {
    if (!window.StudioStore || typeof window.StudioStore.get !== 'function') {
      throw new Error('The app storage is not ready. Refresh the Library and try again.');
    }

    const storageKey = kind === 'ready' ? 'readyMadeEpisodes' : 'episodes';
    const allEpisodes = window.StudioStore.get(storageKey, []);
    if (!Array.isArray(allEpisodes)) {
      throw new Error('The saved episode list could not be read.');
    }

    const wantedStory = normalize(storyTitle);
    const matches = allEpisodes
      .map((episode, index) => ({ episode, index }))
      .filter(({ episode }) => {
        if (!episode || typeof episode !== 'object') return false;
        if (kind !== 'ready' && episode.archived) return false;

        const episodeStory = normalize(getEpisodeStory(episode, kind));
        const seasonMatches = getEpisodeSeason(episode) === seasonNumber;
        const storyMatches = episodeStory === wantedStory;

        return seasonMatches && storyMatches;
      })
      .map(({ episode, index }, order) => ({
        raw: episode,
        originalIndex: index,
        number: getEpisodeNumber(episode, order + 1),
        title: getEpisodeTitle(episode, order + 1),
        subtitle: getEpisodeSubtitle(episode),
        content: getEpisodeContent(episode, kind)
      }))
      .filter((episode) => episode.title || episode.content)
      .sort((a, b) => a.number - b.number || a.originalIndex - b.originalIndex);

    return matches;
  }

  function makePdfDocument(storyTitle, seasonNumber, episodes) {
    const wrapper = document.createElement('article');
    wrapper.style.cssText = [
      'box-sizing:border-box',
      'width:720px',
      'padding:42px 48px',
      'background:#ffffff',
      'color:#202124',
      'font-family:Arial,Helvetica,sans-serif',
      'font-size:14px',
      'line-height:1.65'
    ].join(';');

    const heading = document.createElement('header');
    heading.style.cssText = 'text-align:center;margin:0 0 34px;padding:0 0 22px;border-bottom:2px solid #24845a';

    const appName = document.createElement('div');
    appName.textContent = 'STORIES EDITOR';
    appName.style.cssText = 'font-size:11px;letter-spacing:2px;font-weight:700;color:#24845a;margin-bottom:12px';

    const title = document.createElement('h1');
    title.textContent = storyTitle;
    title.style.cssText = 'font-size:27px;line-height:1.25;margin:0 0 8px;color:#17231d;overflow-wrap:anywhere';

    const season = document.createElement('div');
    season.textContent = `Season ${seasonNumber}`;
    season.style.cssText = 'font-size:17px;font-weight:700;color:#24845a';

    const count = document.createElement('div');
    count.textContent = `${episodes.length} ${episodes.length === 1 ? 'episode' : 'episodes'}`;
    count.style.cssText = 'font-size:12px;color:#68736d;margin-top:5px';

    heading.append(appName, title, season, count);
    wrapper.appendChild(heading);

    episodes.forEach((episode, index) => {
      const section = document.createElement('section');
      section.style.cssText = 'margin:0 0 28px;break-inside:avoid;page-break-inside:avoid';

      const episodeHeading = document.createElement('h2');
      episodeHeading.textContent = `Episode ${episode.number}: ${episode.title}`;
      episodeHeading.style.cssText = 'font-size:18px;line-height:1.35;color:#1e6849;margin:0 0 5px;overflow-wrap:anywhere';

      section.appendChild(episodeHeading);

      if (episode.subtitle) {
        const subtitle = document.createElement('div');
        subtitle.textContent = episode.subtitle;
        subtitle.style.cssText = 'font-size:13px;font-style:italic;color:#68736d;margin:0 0 12px';
        section.appendChild(subtitle);
      }

      const body = document.createElement('div');
      body.textContent = episode.content || '(No episode text was saved.)';
      body.style.cssText = 'white-space:pre-wrap;overflow-wrap:anywhere;font-size:14px;line-height:1.7;color:#303833';
      section.appendChild(body);

      wrapper.appendChild(section);

      if (index < episodes.length - 1) {
        const divider = document.createElement('div');
        divider.style.cssText = 'height:1px;background:#e5ebe7;margin:0 0 24px';
        wrapper.appendChild(divider);
      }
    });

    const footer = document.createElement('footer');
    footer.textContent = 'Created with Stories Editor';
    footer.style.cssText = 'border-top:1px solid #e5ebe7;padding-top:12px;margin-top:30px;text-align:center;font-size:10px;color:#87918b';
    wrapper.appendChild(footer);

    return wrapper;
  }

  function safeFilename(value) {
    return clean(value)
      .replace(/[\\/:*?"<>|]+/g, '-')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 70) || 'Story';
  }

  async function shareSeason(button) {
    const kind = button.dataset.shareKind;
    const seasonNumber = Number(button.dataset.shareSeason);
    const storyTitle = clean(button.dataset.shareStory);

    if (!storyTitle || !Number.isFinite(seasonNumber) || seasonNumber < 1) {
      alert('I could not identify this story season. Please refresh the Library and try again.');
      return;
    }

    const originalLabel = button.textContent;
    button.disabled = true;
    button.textContent = 'Preparing PDF…';

    let documentNode;
    try {
      await loadPdfLibrary();

      const storeReady = window.StudioStore && window.StudioStore.ready;
      if (storeReady && typeof storeReady.then === 'function') await storeReady;

      const episodes = getSeasonEpisodes(storyTitle, seasonNumber, kind);
      if (!episodes.length) {
        throw new Error(`No saved episodes were found for "${storyTitle}", Season ${seasonNumber}. Check that the story and season names match the saved episodes.`);
      }

      documentNode = makePdfDocument(storyTitle, seasonNumber, episodes);
      documentNode.style.position = 'fixed';
      documentNode.style.left = '-10000px';
      documentNode.style.top = '0';
      document.body.appendChild(documentNode);

      const filename = `${safeFilename(storyTitle)}-Season-${seasonNumber}.pdf`;
      const pdfBlob = await window.html2pdf()
        .set({
          margin: [12, 12, 15, 12],
          filename,
          image: { type: 'jpeg', quality: 0.96 },
          html2canvas: {
            scale: 1.7,
            useCORS: true,
            backgroundColor: '#ffffff',
            logging: false
          },
          jsPDF: {
            unit: 'mm',
            format: 'a4',
            orientation: 'portrait',
            compress: true
          },
          pagebreak: { mode: ['css', 'legacy'], avoid: ['section'] }
        })
        .from(documentNode)
        .outputPdf('blob');

      const pdfFile = new File([pdfBlob], filename, { type: 'application/pdf' });

      if (navigator.share && navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
        await navigator.share({
          files: [pdfFile],
          title: `${storyTitle} — Season ${seasonNumber}`,
          text: `${storyTitle}, Season ${seasonNumber}`
        });
      } else {
        const url = URL.createObjectURL(pdfBlob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        await wait(1200);
        URL.revokeObjectURL(url);
        alert('The PDF has been downloaded. Open Downloads and share the PDF using WhatsApp, Gmail or another app.');
      }
    } catch (error) {
      if (error && error.name === 'AbortError') return;
      console.error('[Stories Editor] Season PDF export failed:', error);
      alert(error && error.message ? error.message : 'The season PDF could not be created. Please try again.');
    } finally {
      if (documentNode && documentNode.parentNode) documentNode.remove();
      button.disabled = false;
      button.textContent = originalLabel || '↗ Share Season PDF';
    }
  }

  function addButtons(container, kind) {
    if (!container) return;

    container.querySelectorAll('.library-season').forEach((seasonNode) => {
      const summary = seasonNode.querySelector(':scope > summary');
      if (!summary) return;

      const seasonNumber = getSeasonNumber(summary.textContent);
      if (!seasonNumber) return;

      if (Array.from(seasonNode.children).some((child) => child.matches && child.matches('[data-share-season-button]'))) {
        return;
      }

      const folder = seasonNode.closest('.library-folder');
      const storyTitleNode = folder && folder.querySelector('.folder-heading strong');
      const storyTitle = clean(storyTitleNode && storyTitleNode.textContent);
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

      seasonNode.insertBefore(button, seasonNode.children[1] || null);
    });
  }

  function initialise() {
    const serialContainer = document.getElementById('serialFolders');
    const readyContainer = document.getElementById('readyFolders');

    const bindContainer = (container, kind) => {
      if (!container || container.dataset.seasonPdfBound === 'true') return;
      container.dataset.seasonPdfBound = 'true';

      const refresh = () => addButtons(container, kind);
      refresh();

      const observer = new MutationObserver(refresh);
      observer.observe(container, { childList: true, subtree: true });

      container.addEventListener('click', (event) => {
        const button = event.target.closest('[data-share-season-button]');
        if (!button || !container.contains(button)) return;
        event.preventDefault();
        event.stopPropagation();
        shareSeason(button);
      });
    };

    bindContainer(serialContainer, 'serial');
    bindContainer(readyContainer, 'ready');
  }

  function start() {
    const ready = window.StudioStore && window.StudioStore.ready;
    if (ready && typeof ready.then === 'function') {
      ready.then(initialise).catch((error) => {
        console.error('[Stories Editor] Could not initialise season PDF sharing:', error);
      });
    } else {
      initialise();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();
