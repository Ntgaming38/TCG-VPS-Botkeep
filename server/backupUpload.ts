import { getHeapStatistics } from "node:v8";
import { dataBackupRestoreSchema, RESTORE_CHUNK_LENGTH } from "../shared/dataBackupRestore";

type Upload = { id: string; chunks: string[]; length: number; expires: NodeJS.Timeout };
const uploads = new Map<number, Upload>();

export function discardUpload(userId: number, id: string) {
  const upload = uploads.get(userId);
  if (upload?.id !== id) return;
  clearTimeout(upload.expires);
  uploads.delete(userId);
}

export function stageBackupChunk(userId: number, id: string, index: number, chunk: string) {
  let upload = uploads.get(userId);
  if (!upload || upload.id !== id) {
    if (index !== 0) throw new Error("Phiên tải đã hết hạn. Vui lòng chọn lại tệp.");
    if (upload) discardUpload(userId, upload.id);
    const expires = setTimeout(() => discardUpload(userId, id), 5 * 60_000);
    expires.unref();
    upload = { id, length: 0, chunks: [], expires };
    uploads.set(userId, upload);
  }
  if (index < upload.chunks.length && upload.chunks[index] === chunk) return;
  if (index !== upload.chunks.length || !chunk.length || chunk.length > RESTORE_CHUNK_LENGTH)
    throw new Error("Phần sao lưu không hợp lệ.");
  // Leave headroom for joining, parsing and validating the pending JSON documents.
  const pending = Array.from(uploads.values()).reduce((sum, item) => sum + item.length, chunk.length);
  if (pending * 12 > getHeapStatistics().total_available_size) {
    discardUpload(userId, id);
    throw new Error("Máy chủ hiện không đủ bộ nhớ để khôi phục tệp.");
  }
  upload.chunks.push(chunk);
  upload.length += chunk.length;
  upload.expires.refresh();
}

export function consumeBackupUpload(userId: number, id: string, count: number) {
  const upload = uploads.get(userId);
  if (!upload || upload.id !== id || upload.chunks.length !== count)
    throw new Error("Bản sao lưu chưa được tải đầy đủ.");
  discardUpload(userId, id);
  return dataBackupRestoreSchema.parse(JSON.parse(upload.chunks.join("")));
}
