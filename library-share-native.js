import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

(() => {
  'use strict';

  // Native sharing is only enabled inside the Android/iOS app.
  if (
    !Capacitor.isNativePlatform() ||
    Capacitor.getPlatform() !== 'android'
  ) {
    return;
  }

  const originalShare = navigator.share
    ? navigator.share.bind(navigator)
    : null;

  const originalCanShare = navigator.canShare
    ? navigator.canShare.bind(navigator)
    : null;

  function isPdfFile(file) {
    return (
      file instanceof File &&
      file.type === 'application/pdf'
    );
  }

  function readFileAsBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = () => {
        const result = String(reader.result || '');
        const comma = result.indexOf(',');

        if (comma === -1) {
          reject(new Error('Could not read the PDF file.'));
          return;
        }

        resolve(result.slice(comma + 1));
      };

      reader.onerror = () => {
        reject(new Error('Could not read the PDF file.'));
      };

      reader.readAsDataURL(file);
    });
  }

  function safeFilename(name) {
    return String(name || 'Stories-Editor-Season.pdf')
      .replace(/[\\/:*?"<>|]+/g, '-')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-');
  }

  async function sharePdf(data) {
    const files = Array.isArray(data.files)
      ? data.files
      : [];

    if (!files.length || !files.every(isPdfFile)) {
      if (originalShare) {
        return originalShare(data);
      }

      throw new Error('Please select a PDF file to share.');
    }

    const sharedUris = [];

    for (const file of files) {
      const base64 = await readFileAsBase64(file);

      const filename = safeFilename(file.name);

      const saved = await Filesystem.writeFile({
        path: `stories-editor/${filename}`,
        data: base64,
        directory: Directory.Cache,
        recursive: true
      });

      sharedUris.push(saved.uri);
    }

    return Share.share({
      title: data.title || 'Stories Editor PDF',
      text: data.text || 'A season shared from Stories Editor.',
      files: sharedUris,
      dialogTitle: 'Share season PDF'
    });
  }

  // Tell the existing PDF-sharing code that Android can share PDFs.
  Object.defineProperty(navigator, 'canShare', {
    configurable: true,
    value(data) {
      if (
        data &&
        Array.isArray(data.files) &&
        data.files.length > 0 &&
        data.files.every(isPdfFile)
      ) {
        return true;
      }

      return originalCanShare
        ? originalCanShare(data)
        : false;
    }
  });

  // Send the generated PDF to Android's native sharing menu.
  Object.defineProperty(navigator, 'share', {
    configurable: true,
    value(data) {
      return sharePdf(data);
    }
  });

  console.log('[Stories Editor] Native PDF sharing is ready.');
})();