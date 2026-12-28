// URL HTTPS del despliegue de Apps Script que termina en /exec.
export const appsScriptUrl = 'https://script.google.com/macros/s/AKfycbxzE6kNbwrEkItR9HSl_IM41qc7A3LPl2-HeOeaNB-HYw1dawcGpQRk63vQ227-vWs/exec';

const isLoopback = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
export const apiUrl = isLoopback ? '/api' : appsScriptUrl;
