import { entryApi } from "./api";
import { drawPass, passMessages } from "./entry";
import type { EventResponse, Payment } from "./types";
import { formatPrice, formatEventDate } from "./format";
import { ticketLabels, venueLayout } from "./venue";

export const money = (paise: number) => formatPrice(paise / 100);
export const seats = (event: EventResponse, p: Payment) => ticketLabels(venueLayout(event), p.numbers, event.totalSeats);
export const status = {
  CONFIRMED: "Booking confirmed", PENDING: "Payment pending", DRAFT: "Seats reserved",
  FAILED: "Payment failed", EXPIRED: "Reservation expired", REFUNDED: "Refunded",
  REFUND_REQUIRED: "Refund required", PARTIAL_REFUND: "Partial refund", CANCELLED: "Cancelled",
};

type Result = {razorpay_payment_id: string; razorpay_signature: string};
type WindowWithCheckout = Window & {Razorpay?: new (options: object) => {open(): void}};
export async function openGateway(p: Payment, event: EventResponse) {
  const browser = window as WindowWithCheckout;
  if (!browser.Razorpay) {
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("Could not load Razorpay. Retry when connected."));
      document.head.appendChild(script);
    });
  }
  const Checkout = browser.Razorpay;
  if (!Checkout) throw new Error("Razorpay unavailable");
  return new Promise<Result | null>(resolve => {
    new Checkout({key:p.key, order_id:p.orderId, amount:p.total, currency:"INR",
      name:"BookIt", description:event.title, handler:resolve,
      modal:{ondismiss:() => resolve(null)}, theme:{color:"#e11d48"}}).open();
  });
}

export async function downloadTicket(event: EventResponse, p: Payment, token: string) {
  if (p.state !== "CONFIRMED" || !p.bookingId) return;
  const pass = await entryApi.pass(p.bookingId, token);
  if (!pass.code) throw new Error(passMessages[pass.state]);
  const qr = document.createElement("canvas");
  drawPass(qr, pass.code, 12);
  const {PDFDocument} = await import("pdf-lib");
  const canvas = document.createElement("canvas");
  canvas.width = 1400;
  canvas.height = 3000;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0,0,1400,canvas.height);
  ctx.fillStyle = "#101829";
  ctx.fillRect(0,0,1400,320);
  ctx.fillStyle = "#fff";
  ctx.font = "bold 68px sans-serif";
  ctx.fillText("BookIt    /    Test ticket", 94,145);
  ctx.font = "42px sans-serif";
  ctx.fillText("Booking #" + p.bookingId,94,240);
  let y = 460;
  const details = [event.title, formatEventDate(event.eventDate), event.venue,
    event.screening && [event.screening.auditorium,event.screening.language,event.screening.projection].join(" · "),
    seats(event,p), p.breakdown, "Total  " + money(p.total), "Reference  " + p.paymentId, "Demo entry only · No real charge."];
  for (const value of details) {
    if (!value) continue;
    ctx.fillStyle = "#101829";
    ctx.font = value === event.title ? "bold 56px sans-serif" : "40px sans-serif";
    let line = "";
    for (const word of value.split(" ")) {
      if (line && ctx.measureText(line + word).width > 1210) {
        ctx.fillText(line,94,y,1210);
        y += 62;
        line = "";
      }
      line += word + " ";
    }
    ctx.fillText(line,94,y,1210);
    y += 112;
  }
  ctx.drawImage(qr, (canvas.width - qr.width) / 2, y);
  y += qr.height + 50;
  ctx.textAlign = "center";
  ctx.fillText(p.numbers.length === 1 ? "Single entry · 1 guest" : "One scan checks in all " + p.numbers.length + " guests", 700, y);
  const height = Math.max(2100, y + 90);
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([560, height / 2.5]);
  const image = await pdf.embedPng(canvas.toDataURL());
  page.drawImage(image, {x:0, y:(height - canvas.height) / 2.5, width:560, height:canvas.height / 2.5});
  const url = URL.createObjectURL(new Blob([new Uint8Array(await pdf.save())],{type:"application/pdf"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = "BookIt-" + p.bookingId + ".pdf";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),30000);
}
