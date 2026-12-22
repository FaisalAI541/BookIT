import qrcode from "qrcode-generator";

const prefix = "bookit:entry:1:";

export function entryCode(value: string) {
  if (!value.startsWith(prefix)) return null;
  const code = value.slice(prefix.length);
  return /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(code) ? code : null;
}

export function drawPass(canvas: HTMLCanvasElement, code: string, scale = 8) {
  const qr = qrcode(0, "Q");
  qr.addData(prefix + code);
  qr.make();
  const n = qr.getModuleCount();
  canvas.width = canvas.height = (n + 8) * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#000";
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (qr.isDark(y, x)) ctx.fillRect((x + 4) * scale, (y + 4) * scale, scale, scale);
    }
  }
}

export const passMessages = {
  CANCELLED: "This booking was cancelled.",
  EXPIRED: "Entry has closed for this event.",
  ALREADY_USED: "This group has already checked in.",
  PAYMENT_REVIEW: "Payment needs review. Contact the organizer.",
  VALID: "The ticket could not be loaded. Please retry.",
};
