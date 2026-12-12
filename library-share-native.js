
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

(() => {
  'use strict';

  // Native file handling is enabled only in the Android APK.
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
      typeof File !== 'undefined' &&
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

        if (comma < 0) {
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
    let filename = String(name || 'Stories-Editor-Season.pdf')
      .replace(/[\\/:*?"<>|]+/g, '-')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');

    if (!filename.toLowerCase().endsWith('.pdf')) {
      filename += '.pdf';
    }

    return filename || 'Stories-Editor-Season.pdf';
  }

  async function writePdf(file, directory, folder) {
    if (!isPdfFile(file) || file.size < 100) {
      throw new Error('The PDF is empty or invalid. Please generate it again.');
    }

    const base64 = await readFileAsBase64(file);
    const filename = safeFilename(file.name);

    const saved = await Filesystem.writeFile({
      path: `${folder}/${filename}`,
      data: base64,
      directory,
      recursive: true
    });

    return {
      uri: saved.uri,
      filename,
      location: `${folder}/${filename}`
    };
  }

  // Save a PDF into the device's Documents directory.
  async function savePdf(file) {
    const saved = await writePdf(
      file,
      Directory.Documents,
      'Stories Editor'
    );

    return {
      uri: saved.uri,
      filename: saved.filename,
      location: `Documents/${saved.location}`
    };
  }

  // Share a temporary copy through Android's native share sheet.
  async function sharePdf(data) {
    const files = Array.isArray(data.files)
      ? data.files
      : [];

    if (!files.length || !files.every(isPdfFile)) {
      if (originalShare) {
        return originalShare(data);
      }

      throw new Error('Please select a valid PDF file to share.');
    }

    const sharedUris = [];

    for (const file of files) {
      const saved = await writePdf(
        file,
        Directory.Cache,
        'stories-editor-share'
      );

      sharedUris.push(saved.uri);
    }

    return Share.share({
      title: data.title || 'Stories Editor PDF',
      text: data.text || 'A season shared from Stories Editor.',
      files: sharedUris,
      dialogTitle: 'Share season PDF'
    });
  }

  // Make the existing PDF interface recognise Android PDF sharing.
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

  Object.defineProperty(navigator, 'share', {
    configurable: true,
    value(data) {
      return sharePdf(data);
    }
  });

  // The PDF generator calls this when the user taps Download PDF.
  window.StoriesEditorNative = {
    savePdf
  };

  console.log('[Stories Editor] Native PDF save and sharing are ready.');
})();
