import { toCanvas } from 'html-to-image';

export const REPORT_PHOTO_CUTOUT = [
  [5, 12], [16, 5], [34, 9], [48, 3], [68, 8], [82, 4], [95, 12],
  [91, 31], [98, 47], [92, 64], [96, 81], [84, 94], [66, 89],
  [49, 97], [29, 91], [12, 95], [4, 81], [8, 62], [2, 46], [9, 27],
];

export const REPORT_STORY_SHADE = [[0, 0.04], [0.28, 0.14], [1, 0.32]];

function relativeRect(element, origin) {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { x: left - origin.left, y: top - origin.top, width, height };
}

function drawFittedImage(context, image, { x, y, width, height }, fit) {
  if (!image.naturalWidth || !image.naturalHeight || !width || !height) return;

  const scale = fit(width / image.naturalWidth, height / image.naturalHeight);
  const imageWidth = image.naturalWidth * scale;
  const imageHeight = image.naturalHeight * scale;
  context.drawImage(image, x + (width - imageWidth) / 2, y + (height - imageHeight) / 2, imageWidth, imageHeight);
}

function tracePhotoFrame(context, { x, y, width, height }, frame) {
  context.beginPath();
  if (frame.hasAttribute('data-story-cutout')) {
    for (const [horizontal, vertical] of REPORT_PHOTO_CUTOUT) {
      context.lineTo(x + width * horizontal / 100, y + height * vertical / 100);
    }
    context.closePath();
  } else {
    const radius = Number.parseFloat(frame.style.borderRadius) || 0;
    if (context.roundRect) context.roundRect(x, y, width, height, radius);
    else context.rect(x, y, width, height);
  }
}

export async function renderReportStoryPng(node, { width, height, backgroundColor, backgroundImage }) {
  const foregroundImages = [...node.querySelectorAll('img[data-story-layer="foreground"]')];
  const photo = node.querySelector('img[data-story-layer="photo"]');
  const images = photo ? [...foregroundImages, photo] : foregroundImages;
  const background = backgroundImage ? new Image() : null;
  if (background) background.src = backgroundImage;

  await Promise.all([
    document.fonts.ready,
    ...images.map(image => image.alt ? image.decode() : image.decode().catch(() => {})),
    background?.decode().catch(() => {}),
  ]);

  const origin = node.getBoundingClientRect();
  const foreground = foregroundImages.map(image => ({ image, rect: relativeRect(image, origin) }));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  const card = { x: 0, y: 0, width, height };
  context.fillStyle = backgroundColor;
  context.fillRect(0, 0, width, height);
  if (background?.naturalWidth) drawFittedImage(context, background, card, Math.max);

  const shade = context.createLinearGradient(0, 0, 0, height);
  for (const [position, opacity] of REPORT_STORY_SHADE) shade.addColorStop(position, `rgba(0,0,0,${opacity})`);
  context.fillStyle = shade;
  context.fillRect(0, 0, width, height);

  if (photo) {
    const frame = photo.parentElement;
    context.save();
    tracePhotoFrame(context, relativeRect(frame, origin), frame);
    if (frame.hasAttribute('data-story-cutout')) {
      context.save();
      context.shadowColor = 'rgba(0,0,0,0.35)';
      context.shadowBlur = 24;
      context.shadowOffsetY = 14;
      context.fillStyle = '#111';
      context.fill();
      context.restore();
    }
    context.clip();
    if ('filter' in context) context.filter = photo.style.filter || 'none';
    drawFittedImage(context, photo, relativeRect(photo, origin), Math.max);
    context.restore();
  }

  // O WebKit pode descartar bitmaps dentro do SVG usado pelo html-to-image.
  // O DOM fornece texto, sombras e geometria. O canvas recebe as imagens decodificadas.
  const artwork = await toCanvas(node, {
    width,
    height,
    pixelRatio: 1,
    style: { backgroundColor: 'transparent', backgroundImage: 'none' },
    filter: element => !element.hasAttribute?.('data-story-layer'),
  });
  context.drawImage(artwork, 0, 0);
  for (const { image, rect } of foreground) {
    drawFittedImage(context, image, rect, Math.min);
  }

  return canvas.toDataURL('image/png');
}
