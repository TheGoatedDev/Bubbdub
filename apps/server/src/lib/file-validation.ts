// apps/server/src/lib/file-validation.ts

import { fileTypeFromBuffer } from 'file-type';
import sharp from 'sharp';

// Allowed image MIME types per CONTEXT.md
const ALLOWED_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

// Limits per CONTEXT.md
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const MAX_DIMENSION = 4000; // 4000px on either side

/**
 * Custom error class for image validation failures
 * Includes appropriate HTTP status code per CONTEXT.md
 */
export class ImageValidationError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 400
  ) {
    super(message);
    this.name = 'ImageValidationError';
  }
}

/**
 * Validate an image buffer for size, type, and dimensions
 * Throws ImageValidationError with appropriate status code on failure
 *
 * @param buffer - The image file buffer
 * @throws ImageValidationError if validation fails
 */
export async function validateImageBuffer(buffer: Buffer): Promise<void> {
  // 1. Check file size (per CONTEXT.md: 5MB max, HTTP 413)
  if (buffer.length > MAX_FILE_SIZE) {
    const sizeMB = (buffer.length / (1024 * 1024)).toFixed(2);
    throw new ImageValidationError(
      `File exceeds 5MB limit. Size: ${sizeMB}MB`,
      413 // Payload Too Large
    );
  }

  // 2. Validate file type via magic bytes (per CONTEXT.md: HTTP 415)
  const fileType = await fileTypeFromBuffer(buffer);

  if (!fileType) {
    throw new ImageValidationError(
      'Unable to detect file type. File may be corrupted or unsupported.',
      415 // Unsupported Media Type
    );
  }

  if (!ALLOWED_MIME_TYPES.includes(fileType.mime)) {
    throw new ImageValidationError(
      `Invalid file type. Only PNG, JPEG, WebP allowed. Detected: ${fileType.mime}`,
      415 // Unsupported Media Type
    );
  }

  // 3. Validate image dimensions (per CONTEXT.md: 4000px max, HTTP 400)
  // Use sharp.metadata() for fast dimension check without full decode
  try {
    const metadata = await sharp(buffer).metadata();

    if (!metadata.width || !metadata.height) {
      throw new ImageValidationError(
        'Unable to read image dimensions. File may be corrupted.'
      );
    }

    if (metadata.width > MAX_DIMENSION || metadata.height > MAX_DIMENSION) {
      throw new ImageValidationError(
        `Image dimensions exceed ${MAX_DIMENSION}x${MAX_DIMENSION}px limit. ` +
        `Image is ${metadata.width}x${metadata.height}px`
      );
    }
  } catch (error) {
    // Re-throw our errors, wrap others
    if (error instanceof ImageValidationError) {
      throw error;
    }
    throw new ImageValidationError(
      'Failed to parse image metadata. File may be corrupted.'
    );
  }
}
