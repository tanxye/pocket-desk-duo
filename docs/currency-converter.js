// Store integers in each currency's minor units, including zero- and three-decimal currencies.
export const currencies=Intl.supportedValuesOf?.("currency") ??
  "AED AUD BRL CAD CHF CNY EUR GBP HKD IDR INR JPY KRW MYR NZD PHP SGD THB TWD USD VND".split(" ");
const precision=new Map();
export function digits(code="SGD") {
  if(!currencies.includes(code))throw Error("Unsupported currency.");
  if(!precision.has(code))precision.set(code,new Intl.NumberFormat("en",{style:"currency",currency:code}).resolvedOptions().maximumFractionDigits);
  return precision.get(code);
}
export function money(amount,code="SGD") {
  const d=digits(code);
  return (amount/10**d).toFixed(d);
}
export const validMinor=n=>Number.isSafeInteger(n) && n>0 && n<=9999999999999;
export function cents(value,code="SGD") {
  const n=Number(value),factor=10**digits(code);
  const result=Math.round(n*factor);
  return validMinor(result) && result/factor===n ? result : 0;
}
export function convert(amount,from,to,rate) {
  if(!validMinor(amount) || !Number.isFinite(rate) || rate<=0)throw Error("Enter a positive amount and exchange rate.");
  const n=amount*rate*(10**digits(to))/(10**digits(from));
  const result=Math.round(n+Number.EPSILON*n);
  if(!validMinor(result))throw Error("Converted amount is too small or too large.");
  return result;
}
export async function rateFor(base,quote,date) {
  const params=new URLSearchParams({base,quotes:quote,date});
  const response=await fetch("https://api.frankfurter.dev/v2/rates?"+params,{
    credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(10000)
  });
  if(!response.ok)throw Error("Rate unavailable.");
  const [row]=await response.json();
  if(!row || row.base!==base || row.quote!==quote || !Number.isFinite(row.rate) || row.rate<=0 ||
     !/^\d{4}-\d{2}-\d{2}$/.test(row.date) || row.date>date)throw Error("Invalid rate.");
  return row;
}
