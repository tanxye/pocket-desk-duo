// GPT-6 Luna Standard USD per 1M tokens, verified 2026-12-23.
// https://developers.openai.com/api/docs/pricing
export const model="gpt-6-luna";
export function usageCost(usage) {
  const input=usage?.input_tokens, output=usage?.output_tokens;
  if(!Number.isSafeInteger(input)||!Number.isSafeInteger(output)||input<0||output<0)return null;
  const details=usage.input_tokens_details||{};
  const reads=details.cached_tokens??0;
  const longWrites=details.cache_write_tokens_details?.ttl_12h_tokens??0;
  const writes=details.cache_write_tokens??((details.cache_write_tokens_details?.ttl_30m_tokens??0)+longWrites);
  if(![reads,writes,longWrites].every(n=>Number.isSafeInteger(n)&&n>=0) ||
     longWrites>writes || reads+writes>input)return null;
  const long=input>272000;
  const charge=(input-reads-writes)*0.10+reads*0.01+(writes-longWrites)*0.125+longWrites*0.25;
  return (charge*(long?2:1)+output*(long?0.75:0.5))/1e6;
}
export function usd(amount) {
  if(amount===null)return "Cost unavailable";
  if(amount===0)return "USD $0";
  return amount<0.000001?"< USD $0.000001":"≈ USD $"+amount.toFixed(6);
}
// Rough planning estimate only. No API request or remote tokenizer.
export function forecast(instructions,messages) {
  const bytes=new TextEncoder().encode(instructions+JSON.stringify(messages)).length;
  return usageCost({input_tokens:Math.ceil(bytes/3.5)+8*messages.length,output_tokens:250});
}
export function meter() {
  let total=0,unpriced=false,requests=0;
  return {
    record(usage) {
      requests++;
      const price=usageCost(usage);
      if(price===null)unpriced=true;
      else total+=price;
    },
    label(attempts) {
      if(!attempts)return "Local · USD $0";
      const incomplete=unpriced||attempts!==requests;
      if(incomplete&&!total)return "Cost unavailable";
      return usd(total)+(incomplete?" · partial":"")+" · "+attempts+" request"+(attempts===1?"":"s");
    }
  };
}
