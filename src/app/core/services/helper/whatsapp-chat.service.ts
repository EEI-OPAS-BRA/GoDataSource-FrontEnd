import { Injectable } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { AddressModel } from '../../models/address.model';

/**
 * Record the WhatsApp message is sent to
 */
export interface IWhatsappChatRecipient {
  // record
  id: string;
  type: 'case' | 'contact';
  outbreakId: string;
  outbreakName?: string;

  // used by the message placeholders
  firstName?: string;
  lastName?: string;
  visualId?: string;

  // phone saved on the record ( current address first )
  phoneNumber?: string;
}

/**
 * Opens the floating WhatsApp chat ( app-whatsapp-chat, rendered by the authenticated layout )
 */
@Injectable({
  providedIn: 'root'
})
export class WhatsappChatService {
  // name of the browser tab used for WhatsApp Web ( reused by all messages, so the logged in session is kept in one tab )
  static readonly WHATSAPP_WEB_WINDOW_NAME: string = 'gd-whatsapp-web';

  // default country code used when the saved phone doesn't have one ( Brazil )
  static readonly DEFAULT_COUNTRY_CODE: string = '55';

  // image sent together with the message
  static readonly IMAGE_ACCEPTED_TYPES: string[] = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
  static readonly IMAGE_MAX_FILE_BYTES: number = 10 * 1024 * 1024;
  static readonly IMAGE_MAX_SIZE: number = 1600;
  // keep the saved image well below the api limit ( 5 MB )
  static readonly IMAGE_MAX_DATA_URL_LENGTH: number = 3 * 1024 * 1024;

  // open requests
  private _open$: Subject<IWhatsappChatRecipient> = new Subject<IWhatsappChatRecipient>();

  /**
   * Open requests
   */
  get open$(): Observable<IWhatsappChatRecipient> {
    return this._open$.asObservable();
  }

  /**
   * Determine the phone saved on a case / contact - current address first, then any address that has a phone
   */
  static personPhoneNumber(person: {
    mainAddress?: AddressModel,
    addresses?: AddressModel[]
  }): string {
    // current address
    const mainPhone: string = person?.mainAddress?.phoneNumber;
    if (mainPhone) {
      return mainPhone;
    }

    // any other address
    const address = (person?.addresses || []).find((item) => !!item?.phoneNumber);
    return address?.phoneNumber;
  }

  /**
   * Phone digits used by WhatsApp ( country code + number, no symbols )
   * - numbers without country code ( up to 11 digits ) receive the default country code
   */
  static normalizePhoneNumber(phoneNumber: string): string {
    // keep only digits
    const value: string = (phoneNumber || '').trim();
    let digits: string = value.replace(/\D/g, '');

    // international number ( +CC... / 00CC... ) - already has the country code
    if (value.startsWith('+')) {
      return digits;
    }
    if (digits.startsWith('00')) {
      return digits.substring(2);
    }

    // national trunk prefix ( e.g. 0 61 99999-9999 )
    if (
      digits.startsWith('0') &&
      digits.length >= 11 &&
      digits.length <= 12
    ) {
      digits = digits.substring(1);
    }

    // no country code ( area code + number ) ?
    if (
      digits.length >= 10 &&
      digits.length <= 11
    ) {
      digits = WhatsappChatService.DEFAULT_COUNTRY_CODE + digits;
    }

    // finished
    return digits;
  }

  /**
   * Check if the normalized phone looks valid for WhatsApp
   */
  static isValidPhoneNumber(phoneNumber: string): boolean {
    const digits: string = WhatsappChatService.normalizePhoneNumber(phoneNumber);
    return digits.length >= 10 &&
      digits.length <= 15;
  }

  /**
   * Replace the message placeholders with the record data
   */
  static applyPlaceholders(
    message: string,
    recipient: IWhatsappChatRecipient
  ): string {
    const firstName: string = recipient?.firstName || '';
    const lastName: string = recipient?.lastName || '';
    const values: {
      [placeholder: string]: string
    } = {
      nome: firstName,
      sobrenome: lastName,
      nome_completo: [firstName, lastName].filter((item) => !!item).join(' '),
      id: recipient?.visualId || '',
      surto: recipient?.outbreakName || ''
    };

    return (message || '').replace(
      /\{(nome|sobrenome|nome_completo|id|surto)\}/gi,
      (_match, placeholder: string) => values[placeholder.toLowerCase()]
    );
  }

  /**
   * WhatsApp Web url that opens the conversation with the message ready to be sent
   */
  static whatsappWebUrl(
    phoneNumber: string,
    message: string
  ): string {
    return `https://web.whatsapp.com/send?phone=${WhatsappChatService.normalizePhoneNumber(phoneNumber)}&text=${encodeURIComponent(message || '')}`;
  }

  /**
   * Features of the small WhatsApp Web window, docked on the right side of the screen
   * - applied only when the window is created; next messages reuse the same window ( same size / position )
   */
  static whatsappWindowFeatures(): string {
    const screenData: any = window.screen || {};
    const availWidth: number = screenData.availWidth || window.innerWidth;
    const availHeight: number = screenData.availHeight || window.innerHeight;
    const availLeft: number = screenData.availLeft || 0;
    const availTop: number = screenData.availTop || 0;

    // WhatsApp Web needs ~750px to show the conversation without horizontal scroll
    const width: number = Math.min(760, availWidth);
    const height: number = Math.max(500, availHeight - 40);
    const left: number = availLeft + availWidth - width;
    const top: number = availTop;

    return `popup=yes,width=${width},height=${height},left=${left},top=${top}`;
  }

  /**
   * Ask the user for an image file ( png, jpeg, gif or webp )
   * - resolves with undefined if the user closes the file dialog without choosing a file
   */
  static selectImageFile(): Promise<File | undefined> {
    return new Promise<File | undefined>((resolve) => {
      const input: HTMLInputElement = document.createElement('input');
      input.type = 'file';
      input.accept = WhatsappChatService.IMAGE_ACCEPTED_TYPES.join(',');
      input.addEventListener('change', () => {
        resolve(input.files && input.files.length > 0 ? input.files[0] : undefined);
      });
      input.addEventListener('cancel', () => {
        resolve(undefined);
      });
      input.click();
    });
  }

  /**
   * Reduce an image file and return it as a data url ( saved on the message )
   * - at most IMAGE_MAX_SIZE px on the largest side
   * - png images stay png ( transparency ) unless they get too big, the others become jpeg
   * - rejects if the file isn't a supported image
   */
  static prepareImage(file: File): Promise<string> {
    // supported file ?
    if (
      !file ||
      !WhatsappChatService.IMAGE_ACCEPTED_TYPES.includes(file.type) ||
      file.size > WhatsappChatService.IMAGE_MAX_FILE_BYTES
    ) {
      return Promise.reject(new Error('invalid image'));
    }

    // load & reduce
    const objectUrl: string = URL.createObjectURL(file);
    return WhatsappChatService.loadImage(objectUrl)
      .then((image) => {
        // determine size
        const scale: number = Math.min(
          1,
          WhatsappChatService.IMAGE_MAX_SIZE / Math.max(image.naturalWidth, image.naturalHeight)
        );
        const width: number = Math.max(1, Math.round(image.naturalWidth * scale));
        const height: number = Math.max(1, Math.round(image.naturalHeight * scale));

        // png - keep transparency
        if (file.type === 'image/png') {
          const png: string = WhatsappChatService.drawImage(image, width, height, false).toDataURL('image/png');
          if (png.length <= WhatsappChatService.IMAGE_MAX_DATA_URL_LENGTH) {
            return png;
          }
        }

        // jpeg ( white background instead of transparency )
        return WhatsappChatService.drawImage(image, width, height, true).toDataURL('image/jpeg', 0.85);
      })
      .finally(() => {
        URL.revokeObjectURL(objectUrl);
      });
  }

  /**
   * Convert an image data url to a png blob ( the only image type browsers copy to the clipboard )
   */
  static imageToPngBlob(dataUrl: string): Promise<Blob> {
    return WhatsappChatService.loadImage(dataUrl)
      .then((image) => {
        const canvas: HTMLCanvasElement = WhatsappChatService.drawImage(
          image,
          image.naturalWidth,
          image.naturalHeight,
          false
        );
        return new Promise<Blob>((resolve, reject) => {
          canvas.toBlob((blob) => {
            if (blob) {
              resolve(blob);
            } else {
              reject(new Error('unable to convert image'));
            }
          }, 'image/png');
        });
      });
  }

  /**
   * Copy a png image to the clipboard
   */
  static copyImageToClipboard(pngBlob: Blob): Promise<void> {
    // not supported ?
    const clipboardItemClass: any = (window as any).ClipboardItem;
    if (
      !pngBlob ||
      !clipboardItemClass ||
      !navigator.clipboard ||
      !navigator.clipboard.write
    ) {
      return Promise.reject(new Error('clipboard not supported'));
    }

    // copy
    return navigator.clipboard.write([
      new clipboardItemClass({
        'image/png': pngBlob
      })
    ]);
  }

  /**
   * File name used when downloading the image
   */
  static imageFileName(dataUrl: string): string {
    const match = /^data:image\/(png|jpeg|gif|webp);/.exec(dataUrl || '');
    const extension: string = match ?
      (match[1] === 'jpeg' ? 'jpg' : match[1]) :
      'png';
    return `imagem.${extension}`;
  }

  /**
   * Load an image
   */
  private static loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise<HTMLImageElement>((resolve, reject) => {
      const image: HTMLImageElement = new Image();
      image.onload = () => {
        if (
          image.naturalWidth > 0 &&
          image.naturalHeight > 0
        ) {
          resolve(image);
        } else {
          reject(new Error('invalid image'));
        }
      };
      image.onerror = () => reject(new Error('invalid image'));
      image.src = src;
    });
  }

  /**
   * Draw an image on a new canvas
   */
  private static drawImage(
    image: HTMLImageElement,
    width: number,
    height: number,
    whiteBackground: boolean
  ): HTMLCanvasElement {
    const canvas: HTMLCanvasElement = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context: CanvasRenderingContext2D = canvas.getContext('2d');
    if (whiteBackground) {
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, width, height);
    }
    context.drawImage(image, 0, 0, width, height);
    return canvas;
  }

  /**
   * Open the chat for a record
   */
  open(recipient: IWhatsappChatRecipient): void {
    this._open$.next(recipient);
  }
}
