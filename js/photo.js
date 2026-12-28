const SUPPORTED = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 750000;

function encode(canvas, quality) {
  return new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
}

export async function preparePhoto(file) {
  if (!file || !SUPPORTED.includes(file.type) || file.size > 20000000) {
    throw new Error('Elegí una foto JPG, PNG o WebP de hasta 20 MB.');
  }
  let image;
  try {
    image = await createImageBitmap(file);
  } catch {
    throw new Error('No pudimos abrir la foto. Elegí otra imagen.');
  }
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { alpha: false });
  const scale = Math.min(1, 1440 / Math.max(image.width, image.height));
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  for (const quality of [0.82, 0.65, 0.45, 0.25]) {
    const blob = await encode(canvas, quality);
    if (!blob || blob.size > MAX_BYTES) continue;
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.onerror = () => reject(new Error('No pudimos leer la foto.'));
      reader.readAsDataURL(blob);
    });
  }
  throw new Error('No pudimos reducir la foto. Probá con una imagen más chica.');
}
