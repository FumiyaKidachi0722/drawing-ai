export const MAX_FILE_SIZE = 20 * 1024 * 1024;
export const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
export function validateFile(file: { type: string; size: number }, api = false): string | null {
  const allowed = api
    ? ['image/png', 'image/jpeg', 'image/webp']
    : ['application/pdf', 'image/png', 'image/jpeg'];
  if (!allowed.includes(file.type)) {
    return '未対応のファイル形式です。';
  }
  if (file.size === 0) {
    return '空のファイルは使用できません。';
  }
  if (file.size > (api ? MAX_IMAGE_SIZE : MAX_FILE_SIZE)) {
    return `ファイルサイズは ${api ? 10 : 20} MB 以下にしてください。`;
  }
  return null;
}
export function matchesSignature(bytes: Uint8Array, mime: string) {
  if (mime === 'image/png') {
    return [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v);
  }
  if (mime === 'image/jpeg') {
    return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  }
  if (mime === 'application/pdf') {
    return new TextDecoder().decode(bytes.slice(0, 5)) === '%PDF-';
  }
  if (mime === 'image/webp') {
    return (
      new TextDecoder().decode(bytes.slice(0, 4)) === 'RIFF' &&
      new TextDecoder().decode(bytes.slice(8, 12)) === 'WEBP'
    );
  }
  return false;
}
