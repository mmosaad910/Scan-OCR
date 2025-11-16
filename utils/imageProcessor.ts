
import { ScanSettings, Point } from '../types';

/**
 * Processes an image to simulate a document scan effect (CamScanner style).
 * Converts to grayscale, increases contrast, and applies thresholding.
 */
export const processImage = (
  imageSrc: string,
  settings: ScanSettings
): Promise<string> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "Anonymous";
    img.src = imageSrc;

    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');

      if (!ctx) {
        reject(new Error("Could not get canvas context"));
        return;
      }

      canvas.width = img.width;
      canvas.height = img.height;

      ctx.drawImage(img, 0, 0);

      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imageData.data;
      const { threshold, contrast, brightness, grayscale } = settings;

      // Contrast factor
      const contrastFactor = (259 * (contrast + 255)) / (255 * (259 - contrast));

      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];

        // 1. Grayscale (Luma)
        let gray = 0.299 * r + 0.587 * g + 0.114 * b;

        // 2. Brightness
        gray += brightness;

        // 3. Contrast
        gray = contrastFactor * (gray - 128) + 128;

        // 4. Thresholding (Binarization logic for "Doc" look)
        if (grayscale) {
             // Soft thresholding
             if (gray > threshold) {
                 gray = 255;
             } else {
                 // Darken text/shadows slightly but allow some variability for smoothness
                 gray = Math.max(0, gray - 30);
             }
        }

        gray = Math.min(255, Math.max(0, gray));

        if (grayscale) {
            data[i] = gray;
            data[i + 1] = gray;
            data[i + 2] = gray;
        } else {
            // Color boost for non-grayscale
            data[i] = Math.min(255, Math.max(0, contrastFactor * (r - 128) + 128 + brightness));
            data[i+1] = Math.min(255, Math.max(0, contrastFactor * (g - 128) + 128 + brightness));
            data[i+2] = Math.min(255, Math.max(0, contrastFactor * (b - 128) + 128 + brightness));
        }
      }

      ctx.putImageData(imageData, 0, 0);
      resolve(canvas.toDataURL('image/jpeg', 0.9));
    };

    img.onerror = (err) => reject(err);
  });
};

/**
 * Mathematical logic to calculate Homography Matrix and apply Perspective Warp.
 * This flattens the document based on 4 corners.
 */
export const warpPerspective = (
  imageSrc: string,
  corners: Point[]
): Promise<string> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "Anonymous";
    img.src = imageSrc;

    img.onload = () => {
        // 1. Calculate destination dimensions (Width/Height) based on corners
        const tl = corners[0];
        const tr = corners[1];
        const br = corners[2];
        const bl = corners[3];

        const widthTop = Math.sqrt(Math.pow(tr.x - tl.x, 2) + Math.pow(tr.y - tl.y, 2));
        const widthBottom = Math.sqrt(Math.pow(br.x - bl.x, 2) + Math.pow(br.y - bl.y, 2));
        const maxWidth = Math.max(widthTop, widthBottom);

        const heightLeft = Math.sqrt(Math.pow(tl.x - bl.x, 2) + Math.pow(tl.y - bl.y, 2));
        const heightRight = Math.sqrt(Math.pow(tr.x - br.x, 2) + Math.pow(tr.y - br.y, 2));
        const maxHeight = Math.max(heightLeft, heightRight);

        // 2. Create Destination Canvas
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) { reject("No context"); return; }
        
        canvas.width = maxWidth;
        canvas.height = maxHeight;

        // 3. Compute Homography Matrix
        // CRITICAL FIX: We need the Inverse Homography to map Destination(x,y) -> Source(u,v).
        // So we calculate H that maps DESTINATION points to SOURCE points.
        const src = [tl.x, tl.y, tr.x, tr.y, br.x, br.y, bl.x, bl.y];
        const dst = [0, 0, maxWidth, 0, maxWidth, maxHeight, 0, maxHeight];
        
        // Map Dst -> Src
        const hMatrix = getHomographyMatrix(dst, src);

        // 4. Pixel-by-pixel inverse mapping
        const destImageData = ctx.createImageData(canvas.width, canvas.height);
        const srcCanvas = document.createElement('canvas');
        srcCanvas.width = img.width;
        srcCanvas.height = img.height;
        const srcCtx = srcCanvas.getContext('2d');
        if(!srcCtx) { reject("No src context"); return; }
        srcCtx.drawImage(img, 0, 0);
        const srcImageData = srcCtx.getImageData(0, 0, img.width, img.height);
        const srcData = srcImageData.data;
        const destData = destImageData.data;

        const w = canvas.width;
        const h = canvas.height;
        const srcW = img.width;
        const srcH = img.height;

        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                // Apply homography to find (u, v) in source image
                const val = hMatrix[0] * x + hMatrix[1] * y + hMatrix[2];
                const val2 = hMatrix[3] * x + hMatrix[4] * y + hMatrix[5];
                const wVal = hMatrix[6] * x + hMatrix[7] * y + hMatrix[8];

                const u = val / wVal;
                const v = val2 / wVal;

                // Nearest Neighbor for speed/sharpness
                const srcX = Math.round(u);
                const srcY = Math.round(v);

                if (srcX >= 0 && srcX < srcW && srcY >= 0 && srcY < srcH) {
                    const dstIdx = (y * w + x) * 4;
                    const srcIdx = (srcY * srcW + srcX) * 4;
                    
                    destData[dstIdx] = srcData[srcIdx];
                    destData[dstIdx + 1] = srcData[srcIdx + 1];
                    destData[dstIdx + 2] = srcData[srcIdx + 2];
                    destData[dstIdx + 3] = 255; // Alpha
                }
            }
        }

        ctx.putImageData(destImageData, 0, 0);
        resolve(canvas.toDataURL('image/jpeg', 0.9));
    };
    img.onerror = reject;
  });
};

// Gaussian elimination to solve the linear system for Homography
function getHomographyMatrix(src: number[], dst: number[]) {
    let i = 0;
    let pd = [];
    let A = [];

    for (i = 0; i < 4; i++) {
        pd.push(dst[2 * i]);
        pd.push(dst[2 * i + 1]);
        A.push([src[2 * i], src[2 * i + 1], 1, 0, 0, 0, -src[2 * i] * dst[2 * i], -src[2 * i + 1] * dst[2 * i]]);
        A.push([0, 0, 0, src[2 * i], src[2 * i + 1], 1, -src[2 * i] * dst[2 * i + 1], -src[2 * i + 1] * dst[2 * i + 1]]);
    }

    const B = gaussianElimination(A, pd);
    return [B[0], B[1], B[2], B[3], B[4], B[5], B[6], B[7], 1];
}

function gaussianElimination(A: number[][], b: number[]) {
    const n = A.length;
    for (let i = 0; i < n; i++) {
        let maxEl = Math.abs(A[i][i]);
        let maxRow = i;
        for (let k = i + 1; k < n; k++) {
            if (Math.abs(A[k][i]) > maxEl) {
                maxEl = Math.abs(A[k][i]);
                maxRow = k;
            }
        }

        for (let k = i; k < n; k++) {
            const tmp = A[maxRow][k];
            A[maxRow][k] = A[i][k];
            A[i][k] = tmp;
        }
        const tmp = b[maxRow];
        b[maxRow] = b[i];
        b[i] = tmp;

        for (let k = i + 1; k < n; k++) {
            const c = -A[k][i] / A[i][i];
            for (let j = i; j < n; j++) {
                if (i === j) {
                    A[k][j] = 0;
                } else {
                    A[k][j] += c * A[i][j];
                }
            }
            b[k] += c * b[i];
        }
    }

    const x = new Array(n).fill(0);
    for (let i = n - 1; i > -1; i--) {
        let sum = 0;
        for (let j = i + 1; j < n; j++) {
            sum += A[i][j] * x[j];
        }
        x[i] = (b[i] - sum) / A[i][i];
    }
    return x;
}
