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

export async function downloadTicket(event: EventResponse, p: Payment) {
  if (p.state !== "CONFIRMED") return;
  const {PDFDocument} = await import("pdf-lib");
  const canvas = document.createElement("canvas");
  canvas.width = 1400;
  canvas.height = 2100;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0,0,1400,2100);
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
    seats(event,p), p.breakdown, "Total  " + money(p.total), "Reference  " + p.paymentId, "For testing only. No admission or real charge."];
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
  const pdf = await PDFDocument.create();
  const image = await pdf.embedPng(canvas.toDataURL());
  pdf.addPage([560,840]).drawImage(image,{x:0,y:0,width:560,height:840});
  const url = URL.createObjectURL(new Blob([new Uint8Array(await pdf.save())],{type:"application/pdf"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = "BookIt-" + p.bookingId + ".pdf";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),30000);
}
