import { Injectable } from '@nestjs/common';
import { status } from '@grpc/grpc-js';
import { RpcException } from '@nestjs/microservices';
import { createHash } from 'node:crypto';

interface CloudinaryUploadResponse {
  secure_url: string;
  public_id: string;
  format: string;
  bytes: number;
}

@Injectable()
export class CloudinaryService {
  private readonly maxUploadBytes = 3 * 1024 * 1024;
  private readonly allowedMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);

  async uploadProductImage(filename: string, mimetype: string, content: Uint8Array): Promise<CloudinaryUploadResponse> {
    if (!filename?.trim() || !this.allowedMimeTypes.has(mimetype)) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'Only JPEG, PNG, WebP, and AVIF product images are supported' });
    }
    if (!content?.byteLength || content.byteLength > this.maxUploadBytes) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'Image must be between 1 byte and 3 MB' });
    }

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    if (!cloudName || !apiKey || !apiSecret) {
      throw new RpcException({ code: status.UNAVAILABLE, message: 'Cloudinary is not configured' });
    }

    const timestamp = Math.floor(Date.now() / 1000).toString();
    const folder = 'product-images';
    const signature = createHash('sha1')
      .update(`folder=${folder}&timestamp=${timestamp}${apiSecret}`)
      .digest('hex');
    const form = new FormData();
    form.append('file', new Blob([Buffer.from(content)], { type: mimetype }), filename);
    form.append('api_key', apiKey);
    form.append('timestamp', timestamp);
    form.append('folder', folder);
    form.append('signature', signature);

    const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(30_000),
    });
    const payload = await response.json() as CloudinaryUploadResponse | { error?: { message?: string } };
    if (!response.ok || !('secure_url' in payload)) {
      throw new RpcException({
        code: status.UNAVAILABLE,
        message: 'Cloudinary image upload failed' + ('error' in payload && payload.error?.message ? `: ${payload.error.message}` : ''),
      });
    }
    return payload;
  }

  async deleteProductImage(publicId: string): Promise<void> {
    if (!publicId?.startsWith('product-images/')) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'Only product images can be deleted through this operation' });
    }
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    if (!cloudName || !apiKey || !apiSecret) {
      throw new RpcException({ code: status.UNAVAILABLE, message: 'Cloudinary is not configured' });
    }
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const signature = createHash('sha1').update(`public_id=${publicId}&timestamp=${timestamp}${apiSecret}`).digest('hex');
    const form = new FormData();
    form.append('public_id', publicId);
    form.append('api_key', apiKey);
    form.append('timestamp', timestamp);
    form.append('signature', signature);
    const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/destroy`, {
      method: 'POST', body: form, signal: AbortSignal.timeout(30_000),
    });
    const payload = await response.json() as { result?: string; error?: { message?: string } };
    if (!response.ok || payload.result !== 'ok' && payload.result !== 'not found') {
      throw new RpcException({ code: status.UNAVAILABLE, message: payload.error?.message ?? 'Could not delete Cloudinary image' });
    }
  }

  async deleteProductImageByUrl(storagePath: string): Promise<void> {
    let url: URL;
    try {
      url = new URL(storagePath);
    } catch {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'Product image has an invalid storage URL' });
    }
    if (url.hostname !== 'res.cloudinary.com') {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'Product image is not stored in Cloudinary' });
    }
    const segments = url.pathname.split('/').filter(Boolean);
    const uploadIndex = segments.indexOf('upload');
    if (uploadIndex < 0) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'Product image has an invalid Cloudinary URL' });
    }
    const versionIndex = segments.findIndex((segment, index) => index > uploadIndex && /^v\d+$/.test(segment));
    const publicIdSegments = segments.slice(versionIndex >= 0 ? versionIndex + 1 : uploadIndex + 1);
    if (!publicIdSegments.length) {
      throw new RpcException({ code: status.INVALID_ARGUMENT, message: 'Could not read Cloudinary public ID from product image URL' });
    }
    const last = publicIdSegments[publicIdSegments.length - 1];
    publicIdSegments[publicIdSegments.length - 1] = last.replace(/\.[^.]+$/, '');
    await this.deleteProductImage(decodeURIComponent(publicIdSegments.join('/')));
  }
}
