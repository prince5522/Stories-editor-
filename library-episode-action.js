
/* STORIES EDITOR — INDIVIDUAL EPISODE COPY & SHARE */

(() => {
  'use strict';

  const clean = value => String(value ?? '').trim();

  const normalize = value => clean(value)
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

  const firstValue = (item, keys, fallback = '') => {
    for (const key of keys) {
      const value = item?.[key];
      if (value !== undefined && value !== null && clean(value) !== '') {
        return value;
      }
    }
    return fallback;
  };

  const read = key => {
    try {
      const value = window.StudioStore?.get(key, []);
      return Array.isArray(value) ? value : [];
    } catch (error) {
      console.error('Episode storage error:', error);
      return [];
    }
  };

  function storyTitle(item, kind) {
    return clean(firstValue(item,
      kind === 'ready'
        ? ['story_title', 'storyName', 'storyTitle', 'story', 'title']
        : ['storyTitle', 'seasonTitle', 'story_title', 'storyName', 'story', 'title'],
      'Untitled story'
    ));
  }

  function seasonNumber(item) {
    const n = Number(firstValue(item,
      ['seasonNumber', 'season_number', 'season'], 1));
    return Number.isFinite(n) && n > 0 ? n : 1;
  }

  function episodeNumber(item, fallback = 1) {
    const n = Number(firstValue(item,
      ['episodeNumber', 'episode_number', 'episodeNo', 'episode', 'number'],
      fallback));
    return Number.isFinite(n) && n > 0 ? n : fallback;
  }

  function episodeTitle(item, number) {
    return clean(firstValue(item,
      ['episodeTitle', 'episode_title', 'episode_name', 'episodeName', 'title', 'name'],
      `Episode ${number}`
    ));
  }

  function episodeContent(item, kind) {
    return String(firstValue(item,
      kind === 'ready'
        ? ['episode_text', 'episodeText', 'content', 'text', 'body']
        : ['content', 'episode_text', 'episodeText', 'text', 'body'],
      ''
    ));
  }

  function toast(message) {
    if (typeof window.studioToast === 'function') {
      window.studioToast(message);
    } else {
      alert(message);
    }
  }

  function findEpisode(card, kind) {
    const items = read(kind === 'ready' ? 'readyMadeEpisodes' : 'episodes');
    const id = clean(card.querySelector('[data-library-read]')?.dataset.episodeId);

    if (id) {
      const match = items.find(item => String(item.id) === id);
      if (match) return match;
    }

    // Fallback for older episodes without an ID.
    const folder = card.closest('.library-folder');
    const season = card.closest('.library-season');

    const folderTitle = clean(
      folder?.querySelector('.folder-heading strong')?.textContent
    );

    const seasonText = clean(
      season?.querySelector(':scope > summary')?.textContent
    );

    const heading = clean(card.querySelector('h3')?.textContent);

    const seasonMatch = seasonText.match(/season\s*(\d+)/i);
    const episodeMatch = heading.match(/episode\s*(\d+)/i);

    if (!folderTitle || !seasonMatch || !episodeMatch) return null;

    return items.find(item =>
      normalize(storyTitle(item, kind)) === normalize(folderTitle) &&
      seasonNumber(item) === Number(seasonMatch[1]) &&
      episodeNumber(item) === Number(episodeMatch[1])
    ) || null;
  }

  function makeShareText(item, kind) {
    const number = episodeNumber(item);
    const story = storyTitle(item, kind);
    const season = seasonNumber(item);
    const title = episodeTitle(item, number);

    const subtitle = clean(firstValue(item,
      ['episode_subtitle', 'subtitle', 'episodeSubtitle'], ''));

    const content = episodeContent(item, kind).trim();

    if (!content) {
      throw new Error('This episode has no saved text to copy or share.');
    }

    const text = [
      story,
      `SEASON ${String(season).padStart(2, '0')}`,
      '',
      `EPISODE ${String(number).padStart(2, '0')} — ${title}`,
      ...(subtitle ? [subtitle] : []),
      '',
      content,
      '',
      'Shared from Stories Editor'
    ].join('\n');

    return {
      title: `${story} — Season ${season} — Episode ${number}`,
      text
    };
  }

  async function copyText(text) {
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (error) {
        console.warn('Clipboard API unavailable; trying fallback.', error);
      }
    }

    const field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.left = '-9999px';
    field.style.top = '0';

    document.body.appendChild(field);
    field.focus();
    field.select();
    field.setSelectionRange(0, field.value.length);

    let copied = false;

    try {
      copied = document.execCommand('copy');
    } catch (error) {
      console.warn('Copy fallback failed:', error);
    }

    field.remove();

    if (!copied) {
      window.prompt('Copy the episode text:', text);
    }

    return copied;
  }

  async function shareEpisode(payload) {
    // Use the Android native share sheet in the installed APK.
    if (typeof window.StoriesEditorNative?.shareText === 'function') {
      await window.StoriesEditorNative.shareText(
        payload.text,
        payload.title
      );
      return;
    }

    // Browser fallback.
    if (typeof navigator.share === 'function') {
      await navigator.share({
        title: payload.title,
        text: payload.text
      });
      return;
    }

    const copied = await copyText(payload.text);

    if (copied) {
      toast('Sharing is unavailable. The episode has been copied instead.');
    } else {
      toast('Please copy the episode text from the text box.');
    }
  }

  function styleButton(button, primary) {
    button.type = 'button';
    button.style.cssText = [
      'display:inline-flex',
      'align-items:center',
      'justify-content:center',
      'min-height:38px',
      'padding:8px 13px',
      'margin:6px 8px 4px 0',
      'border:1px solid #24845a',
      'border-radius:8px',
      `background:${primary ? '#176b47' : '#ffffff'}`,
      `color:${primary ? '#ffffff' : '#176b47'}`,
      'font:inherit',
      'font-size:13px',
      'font-weight:700',
      'cursor:pointer'
    ].join(';');
  }

  function addButtons(container) {
    if (!container) return;

    container.querySelectorAll('.library-episode').forEach(card => {
      const readButton = card.querySelector('[data-library-read]');
      const actions = card.querySelector('.library-episode-actions');

      if (!readButton || !actions || card.querySelector('[data-episode-copy]')) {
        return;
      }

      const copy = document.createElement('button');
      copy.dataset.episodeCopy = 'true';
      copy.textContent = '📋 Copy episode';
      styleButton(copy, false);

      const share = document.createElement('button');
      share.dataset.episodeShare = 'true';
      share.textContent = '↗ Share episode';
      styleButton(share, true);

      actions.append(copy, share);
    });
  }

  function bindContainer(container) {
    if (!container || container.dataset.episodeActionsBound === 'true') return;

    container.dataset.episodeActionsBound = 'true';

    const refresh = () => addButtons(container);
    refresh();

    new MutationObserver(refresh).observe(container, {
      childList: true,
      subtree: true
    });

    container.addEventListener('click', async event => {
      const copyButton = event.target.closest('[data-episode-copy]');
      const shareButton = event.target.closest('[data-episode-share]');
      const button = copyButton || shareButton;

      if (!button || !container.contains(button)) return;

      event.preventDefault();
      event.stopPropagation();

      const card = button.closest('.library-episode');
      const kind = card?.querySelector('[data-library-read]')?.dataset.libraryRead;

      if (!card || !kind) {
        toast('Could not identify this episode.');
        return;
      }

      const originalLabel = button.textContent;
      button.disabled = true;
      button.textContent = copyButton ? 'Copying…' : 'Preparing…';

      try {
        const item = findEpisode(card, kind);

        if (!item) {
          throw new Error('Could not find this saved episode. Refresh the Library and try again.');
        }

        const payload = makeShareText(item, kind);

        if (copyButton) {
          const copied = await copyText(payload.text);

          if (copied) {
            button.textContent = '✓ Copied';
            toast('Complete episode copied. You can now paste it anywhere.');
          } else {
            button.textContent = originalLabel;
          }
        } else {
          await shareEpisode(payload);
          button.textContent = '✓ Shared';
        }
      } catch (error) {
        if (error?.name !== 'AbortError') {
          console.error('Episode action failed:', error);
          toast(error?.message || 'Could not process this episode.');
        }
        button.textContent = originalLabel;
      } finally {
        button.disabled = false;

        if (!['✓ Copied', '✓ Shared'].includes(button.textContent)) {
          button.textContent = originalLabel;
        }
      }
    });
  }

  function start() {
    bindContainer(document.getElementById('serialFolders'));
    bindContainer(document.getElementById('readyFolders'));
  }

  function waitForStorage() {
    const ready = window.StudioStore?.ready;

    if (ready && typeof ready.then === 'function') {
      ready.then(start).catch(() => start());
    } else {
      start();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', waitForStorage, { once: true });
  } else {
    waitForStorage();
  }
})();
