declare module 'qrcode' {
  interface ToDataURLOptions { width?: number; margin?: number; errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H'; color?: { dark?: string; light?: string } }
  const QRCode: {
    toDataURL(text: string, opts?: ToDataURLOptions): Promise<string>
    toString(text: string, opts?: ToDataURLOptions): Promise<string>
  }
  export default QRCode
}
