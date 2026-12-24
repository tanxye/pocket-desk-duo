// Keep the selected month as the cutoff, even when newer entries exist.
export function spendingHistory(expenses,month) {
  const totals=new Map();
  for(const {date,amount} of expenses) {
    const period=date.slice(0,7);
    if(period<=month)totals.set(period,(totals.get(period)||0)+amount);
  }
  if(!totals.has(month))return [];
  return [...totals.keys()].sort().slice(-6).map(period=>({period,amount:totals.get(period)}));
}

export function nextMonthEstimate(history) {
  if(history.length<2)return null;
  const [year,month]=history.at(-1).period.split("-").map(Number);
  const period=new Date(Date.UTC(year,month,1)).toISOString().slice(0,7);
  const amount=Math.round(history.reduce((sum,row)=>sum+row.amount,0)/history.length);
  return {period,amount};
}
