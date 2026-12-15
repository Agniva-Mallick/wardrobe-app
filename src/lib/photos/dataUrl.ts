/** A blob as a data: URL, for previews (nothing to revoke later, so StrictMode-safe). */
export function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read the image'));
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error('Could not read the image'));
    };
    reader.readAsDataURL(blob);
  });
}
